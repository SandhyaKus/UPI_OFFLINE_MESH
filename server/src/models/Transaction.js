import mongoose from 'mongoose';

// Ledger of every packet the backend has decided on. The UNIQUE index on
// packetHash is the defence-in-depth idempotency guard: even if the in-memory
// cache fails, the database refuses a second row for the same ciphertext.
const transactionSchema = new mongoose.Schema(
  {
    packetHash: { type: String, required: true, unique: true },
    senderVpa: { type: String, required: true },
    receiverVpa: { type: String, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['PENDING', 'SETTLED', 'REJECTED'], default: 'PENDING' },
    reason: { type: String, default: null },
    nonce: { type: String, required: true },
    signedAt: { type: Date, required: true },
    settledAt: { type: Date, default: null },
    bridgeNodeId: { type: String, default: null },
    hopCount: { type: Number, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
