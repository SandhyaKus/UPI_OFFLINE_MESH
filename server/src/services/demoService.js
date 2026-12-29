import crypto from 'node:crypto';
import { env } from '../config/env.js';
import Account from '../models/Account.js';
import { serverPublicKey } from '../crypto/serverKeyHolder.js';
import { encrypt } from '../crypto/hybridCrypto.js';
import { meshSimulatorService } from './meshSimulatorService.js';

export const DEMO_ACCOUNTS = [
  { vpa: 'alice@demo', name: 'Alice', balancePaise: 500000 },
  { vpa: 'bob@demo', name: 'Bob', balancePaise: 100000 },
  { vpa: 'carol@demo', name: 'Carol', balancePaise: 250000 },
  { vpa: 'dave@demo', name: 'Dave', balancePaise: 50000 },
];

/** Seed demo accounts if the collection is empty. */
export async function seedAccounts() {
  if ((await Account.estimatedDocumentCount()) === 0) await resetAccounts();
}

/** Restore the demo balances (the DB is persistent, unlike H2 in-memory). */
export async function resetAccounts() {
  await Account.bulkWrite(
    DEMO_ACCOUNTS.map((a) => ({
      updateOne: { filter: { vpa: a.vpa }, update: { $set: a }, upsert: true },
    }))
  );
}

/**
 * Pretend to be the sender's phone: build the PaymentInstruction, encrypt it with the
 * server public key and wrap it in a MeshPacket. In the real system this runs on the phone.
 */
export function createPacket({ senderVpa, receiverVpa, amount, pin }) {
  const instruction = {
    senderVpa: senderVpa.toLowerCase(),
    receiverVpa: receiverVpa.toLowerCase(),
    amount,
    pinHash: crypto.createHash('sha256').update(String(pin)).digest('hex'),
    nonce: crypto.randomUUID(),
    signedAt: Date.now(),
  };
  return {
    packetId: crypto.randomUUID(),
    ttl: env.packetTtl,
    createdAt: Date.now(),
    ciphertext: encrypt(instruction, serverPublicKey),
  };
}

export function sendFromPhone(input, deviceId = 'phone-alice') {
  const packet = createPacket(input);
  meshSimulatorService.inject(deviceId, packet);
  return packet;
}
