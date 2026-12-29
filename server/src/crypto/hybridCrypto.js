import crypto from 'node:crypto';

// Wire layout: [256 bytes RSA-OAEP(aesKey)] [12 bytes IV] [AES-256-GCM ciphertext || 16 byte tag]
export const RSA_BLOCK_LEN = 256; // RSA-2048
export const IV_LEN = 12;
export const TAG_LEN = 16;
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };

/** Encrypt a JSON-serialisable payload for the server. Returns a base64 string. */
export function encrypt(payload, serverPublicKey) {
  const aesKey = crypto.randomBytes(32); // fresh key per packet
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv, { authTagLength: TAG_LEN });
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const wrappedKey = crypto.publicEncrypt({ key: serverPublicKey, ...OAEP }, aesKey);
  return Buffer.concat([wrappedKey, iv, body, tag]).toString('base64');
}

/**
 * Decrypt and authenticate. Throws if the blob is malformed OR if a single bit
 * was altered anywhere (RSA-OAEP integrity check or GCM tag mismatch).
 */
export function decrypt(ciphertextB64, serverPrivateKey) {
  const blob = Buffer.from(ciphertextB64, 'base64');
  if (blob.length < RSA_BLOCK_LEN + IV_LEN + TAG_LEN) {
    throw new Error('Ciphertext too short');
  }
  const wrappedKey = blob.subarray(0, RSA_BLOCK_LEN);
  const iv = blob.subarray(RSA_BLOCK_LEN, RSA_BLOCK_LEN + IV_LEN);
  const body = blob.subarray(RSA_BLOCK_LEN + IV_LEN, blob.length - TAG_LEN);
  const tag = blob.subarray(blob.length - TAG_LEN);

  const aesKey = crypto.privateDecrypt({ key: serverPrivateKey, ...OAEP }, wrappedKey);
  if (aesKey.length !== 32) throw new Error('Bad AES key length');

  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv, { authTagLength: TAG_LEN });
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(body), decipher.final()]); // final() throws on bad tag
  return JSON.parse(plain.toString('utf8'));
}

/** SHA-256 (hex) of the raw ciphertext bytes. This is the idempotency key. */
export function hashCiphertext(ciphertextB64) {
  return crypto.createHash('sha256').update(Buffer.from(ciphertextB64, 'base64')).digest('hex');
}
