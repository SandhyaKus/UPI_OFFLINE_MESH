import Account from '../models/Account.js';
import Transaction from '../models/Transaction.js';
import { serverPublicKeyBase64 } from '../crypto/serverKeyHolder.js';
import { meshSimulatorService } from '../services/meshSimulatorService.js';
import { ingest } from '../services/bridgeIngestionService.js';
import { resetAccounts, sendFromPhone } from '../services/demoService.js';
import { idempotencyService } from '../services/idempotencyService.js';

const httpError = (status, message) => Object.assign(new Error(message), { status });

const accountView = (a) => ({ vpa: a.vpa, name: a.name, balance: a.balancePaise / 100 });
const txView = (t) => ({
  id: String(t._id),
  packetHash: t.packetHash,
  senderVpa: t.senderVpa,
  receiverVpa: t.receiverVpa,
  amount: t.amountPaise / 100,
  status: t.status,
  reason: t.reason,
  bridgeNodeId: t.bridgeNodeId,
  hopCount: t.hopCount,
  signedAt: t.signedAt,
  settledAt: t.settledAt,
  createdAt: t.createdAt,
});

export const getServerKey = (req, res) =>
  res.json({ algorithm: 'RSA-2048 / OAEP-SHA256 + AES-256-GCM', publicKey: serverPublicKeyBase64 });

export const getAccounts = async (req, res) => {
  const accounts = await Account.find().sort({ vpa: 1 }).lean();
  res.json(accounts.map(accountView));
};

export const getTransactions = async (req, res) => {
  const txs = await Transaction.find().sort({ createdAt: -1, _id: -1 }).limit(20).lean();
  res.json(txs.map(txView));
};

export const getMeshState = (req, res) => {
  res.json({
    devices: meshSimulatorService.getDevices().map((d) => d.toJSON()),
    idempotencyCacheSize: idempotencyService.size(),
  });
};

export const demoSend = async (req, res) => {
  const { senderVpa, receiverVpa, amount, pin, deviceId } = req.body ?? {};
  const amt = Number(amount);

  if (typeof senderVpa !== 'string' || typeof receiverVpa !== 'string') {
    throw httpError(400, 'senderVpa and receiverVpa are required');
  }
  if (senderVpa.toLowerCase() === receiverVpa.toLowerCase()) {
    throw httpError(400, 'Sender and receiver must be different');
  }
  if (!Number.isFinite(amt) || amt <= 0 || Math.round(amt * 100) < 1) {
    throw httpError(400, 'amount must be a positive number');
  }
  if (pin === undefined || pin === null || String(pin).length === 0) {
    throw httpError(400, 'pin is required');
  }
  const known = await Account.countDocuments({
    vpa: { $in: [senderVpa.toLowerCase(), receiverVpa.toLowerCase()] },
  });
  if (known !== 2) throw httpError(400, 'Unknown sender or receiver VPA');

  const packet = sendFromPhone(
    { senderVpa, receiverVpa, amount: amt, pin },
    typeof deviceId === 'string' && deviceId ? deviceId : 'phone-alice'
  );
  res.status(201).json({
    packetId: packet.packetId,
    ttl: packet.ttl,
    injectedInto: typeof deviceId === 'string' && deviceId ? deviceId : 'phone-alice',
    message: 'Packet encrypted and injected into the mesh',
  });
};

export const meshGossip = (req, res) => {
  res.json({ ...meshSimulatorService.gossipRound(), devices: meshSimulatorService.getDevices() });
};

export const meshFlush = async (req, res) => {
  const results = await meshSimulatorService.flushBridges();
  res.json({ uploaded: results.length, results });
};

export const meshReset = (req, res) => {
  meshSimulatorService.reset();
  res.json({ message: 'Mesh and idempotency cache cleared' });
};

export const demoResetAccounts = async (req, res) => {
  await resetAccounts();
  res.json({ message: 'Demo account balances restored' });
};

/** The production endpoint: real bridge nodes POST here. */
export const bridgeIngest = async (req, res) => {
  const bridgeNodeId = req.get('X-Bridge-Node-Id') || 'unknown-bridge';
  const hop = Number.parseInt(req.get('X-Hop-Count') ?? '', 10);
  const result = await ingest(req.body, {
    bridgeNodeId,
    hopCount: Number.isFinite(hop) ? hop : null,
  });
  res.json(result);
};
