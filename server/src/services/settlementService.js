import Account from '../models/Account.js';
import Transaction from '../models/Transaction.js';

const DUPLICATE_KEY = 11000;

/**
 * Debit sender, credit receiver, write ledger row - exactly once per packetHash.
 *
 * Standalone MongoDB has no multi-document transactions, so correctness comes from:
 *  1. Inserting the ledger row FIRST. Its unique packetHash index is the gate: only one
 *     concurrent caller can ever get past this line for a given packet.
 *  2. A conditional atomic debit  (balance >= amount)  so balances can never go negative.
 *  3. Compensation (refund) if anything fails between debit and credit.
 *
 * Throws an Error with `retryable = true` when everything was rolled back and the caller
 * may safely retry the same packet.
 */
export async function settle(instruction, packetHash, meta = {}) {
  const amountPaise = Math.round(instruction.amount * 100);
  const sender = instruction.senderVpa.toLowerCase();
  const receiver = instruction.receiverVpa.toLowerCase();

  let tx;
  try {
    tx = await Transaction.create({
      packetHash,
      senderVpa: sender,
      receiverVpa: receiver,
      amountPaise,
      status: 'PENDING',
      nonce: instruction.nonce,
      signedAt: new Date(instruction.signedAt),
      bridgeNodeId: meta.bridgeNodeId ?? null,
      hopCount: meta.hopCount ?? null,
    });
  } catch (err) {
    if (err?.code === DUPLICATE_KEY) {
      return { outcome: 'DUPLICATE_DROPPED', reason: 'Already settled (database guard)' };
    }
    throw retryable(err);
  }

  const reject = async (reason) => {
    tx.status = 'REJECTED';
    tx.reason = reason;
    await tx.save();
    return { outcome: 'REJECTED', reason, transactionId: String(tx._id) };
  };

  let debited = false;
  let credited = false;
  try {
    if (sender === receiver) return await reject('Sender and receiver are the same');

    const [senderExists, receiverExists] = await Promise.all([
      Account.exists({ vpa: sender }),
      Account.exists({ vpa: receiver }),
    ]);
    if (!senderExists) return await reject(`Unknown sender: ${sender}`);
    if (!receiverExists) return await reject(`Unknown receiver: ${receiver}`);

    const debit = await Account.findOneAndUpdate(
      { vpa: sender, balancePaise: { $gte: amountPaise } },
      { $inc: { balancePaise: -amountPaise } }
    );
    if (!debit) return await reject('Insufficient balance');
    debited = true;

    const credit = await Account.findOneAndUpdate(
      { vpa: receiver },
      { $inc: { balancePaise: amountPaise } }
    );
    if (!credit) throw new Error('Receiver account disappeared');
    credited = true;

    tx.status = 'SETTLED';
    tx.settledAt = new Date();
    await tx.save();
    return { outcome: 'SETTLED', transactionId: String(tx._id) };
  } catch (err) {
    if (credited) {
      // Money has moved correctly; only the ledger status write failed. Do NOT roll back
      // and do NOT allow a retry (it would be dropped as a duplicate, which is correct).
      await Transaction.updateOne(
        { _id: tx._id },
        { status: 'SETTLED', settledAt: new Date() }
      ).catch(() => {});
      return { outcome: 'SETTLED', transactionId: String(tx._id) };
    }
    if (debited) {
      await Account.updateOne({ vpa: sender }, { $inc: { balancePaise: amountPaise } });
    }
    await Transaction.deleteOne({ _id: tx._id }).catch(() => {});
    throw retryable(err);
  }
}

function retryable(err) {
  err.retryable = true;
  return err;
}
