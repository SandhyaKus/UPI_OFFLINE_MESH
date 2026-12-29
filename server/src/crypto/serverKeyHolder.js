import crypto from 'node:crypto';

// RSA-2048 keypair generated fresh on every startup (demo only).
// Production: keep the private key in an HSM / KMS and ship the public key to devices.
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

export const serverPublicKey = publicKey;
export const serverPrivateKey = privateKey;
export const serverPublicKeyBase64 = publicKey
  .export({ type: 'spki', format: 'der' })
  .toString('base64');
