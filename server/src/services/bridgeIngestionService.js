import { env } from '../config/env.js';
import { serverPrivateKey } from '../crypto/serverKeyHolder.js';
import { decrypt, hashCiphertext } from '../crypto/hybridCrypto.js';
import { idempotencyService } from './idempotencyService.js';
import { settle } from './settlementService.js';

/**
 * THE pipeline:  hash -> claim -> decrypt -> validate -> freshness -> settle
 * @returns {{outcome:'SETTLED'|'DUPLICATE_DROPPED'|'REJECTED'|'INVALID'|'ERROR',
 *            packetHash:string|null, reason:string|null, transactionId:string|null}}
 */
export async function ingest(packet, meta = {}) {
  const result = (outcome, packetHash, reason = null, transactionId = null) => ({
    outcome,
    packetHash,
    reason,
    transactionId,
  });

  if (!packet || typeof packet.ciphertext !== 'string' || packet.ciphertext.length === 0) {
    return result('INVALID', null, 'Missing ciphertext');
  }

  // [1] Hash the ciphertext (cheap, done before any RSA work)
  const packetHash = hashCiphertext(packet.ciphertext);

  // [2] Atomic claim. Duplicates die here.
  if (!idempotencyService.claim(packetHash)) {
    return result('DUPLICATE_DROPPED', packetHash, 'Duplicate delivery');
  }

  // [3] Decrypt + authenticate (GCM tag => tampering throws)
  let payload;
  try {
    payload = decrypt(packet.ciphertext, serverPrivateKey);
  } catch {
    return result('INVALID', packetHash, 'Decryption failed: packet is tampered or malformed');
  }

  // [4] Payload shape + freshness
  const problem = validatePayload(payload);
  if (problem) return result('INVALID', packetHash, problem);

  const age = Date.now() - payload.signedAt;
  if (age > env.maxPacketAgeMs) {
    return result('INVALID', packetHash, 'Packet expired (signed more than 24 hours ago)');
  }
  if (age < -env.clockSkewMs) {
    return result('INVALID', packetHash, 'Packet signed in the future');
  }

  // [5] Settle
  try {
    const settled = await settle(payload, packetHash, meta);
    return result(
      settled.outcome,
      packetHash,
      settled.reason ?? null,
      settled.transactionId ?? null
    );
  } catch (err) {
    if (err.retryable) idempotencyService.release(packetHash); // fully rolled back: allow retry
    return result('ERROR', packetHash, 'Settlement failed, please retry');
  }
}

function validatePayload(p) {
  if (!p || typeof p !== 'object') return 'Payload is not an object';
  if (typeof p.senderVpa !== 'string' || !p.senderVpa) return 'Missing senderVpa';
  if (typeof p.receiverVpa !== 'string' || !p.receiverVpa) return 'Missing receiverVpa';
  if (typeof p.nonce !== 'string' || !p.nonce) return 'Missing nonce';
  if (!Number.isFinite(p.signedAt)) return 'Missing signedAt';
  if (typeof p.amount !== 'number' || !Number.isFinite(p.amount) || p.amount <= 0) {
    return 'Amount must be a positive number';
  }
  if (!Number.isInteger(Math.round(p.amount * 100)) || Math.round(p.amount * 100) < 1) {
    return 'Amount is below 1 paisa';
  }
  return null;
}
