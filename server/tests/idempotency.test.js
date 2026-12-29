import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDb, cleanDb, teardownDb, balanceOf } from './helpers.js';
import { createPacket } from '../src/services/demoService.js';
import { ingest } from '../src/services/bridgeIngestionService.js';
import { settle } from '../src/services/settlementService.js';
import { encrypt, decrypt, hashCiphertext } from '../src/crypto/hybridCrypto.js';
import { serverPrivateKey, serverPublicKey } from '../src/crypto/serverKeyHolder.js';
import Transaction from '../src/models/Transaction.js';

before(setupDb);
beforeEach(cleanDb);
after(teardownDb);

const pay = (amount = 500, extra = {}) =>
  createPacket({ senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount, pin: '1234', ...extra });

test('encryptDecryptRoundTrip', () => {
  const payload = { a: 1, text: 'ünïcödé ₹500' };
  const ct = encrypt(payload, serverPublicKey);
  assert.deepEqual(decrypt(ct, serverPrivateKey), payload);
  // same payload encrypts differently every time (fresh AES key + IV)
  assert.notEqual(ct, encrypt(payload, serverPublicKey));
});

test('tamperedCiphertextIsRejected (RSA part, IV, body and tag)', async () => {
  for (const offset of [5, 256 + 3, 256 + 12 + 2, -1]) {
    const packet = pay(100);
    const blob = Buffer.from(packet.ciphertext, 'base64');
    const i = offset < 0 ? blob.length + offset : offset;
    blob[i] ^= 0x01;
    const r = await ingest({ ...packet, ciphertext: blob.toString('base64') });
    assert.equal(r.outcome, 'INVALID', `byte ${i}`);
  }
  assert.equal(await balanceOf('alice@demo'), 5000);
  assert.equal(await Transaction.countDocuments(), 0);
});

test('garbage / missing ciphertext is INVALID, never throws', async () => {
  assert.equal((await ingest(null)).outcome, 'INVALID');
  assert.equal((await ingest({})).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: 'not-base64!!' })).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: Buffer.alloc(400).toString('base64') })).outcome, 'INVALID');
});

test('singlePacketDeliveredByThreeBridgesSettlesExactlyOnce', async () => {
  const packet = pay(500);
  const results = await Promise.all(
    ['bridge-1', 'bridge-2', 'bridge-3'].map((id) => ingest(packet, { bridgeNodeId: id }))
  );
  const count = (o) => results.filter((r) => r.outcome === o).length;
  assert.equal(count('SETTLED'), 1);
  assert.equal(count('DUPLICATE_DROPPED'), 2);
  assert.equal(await balanceOf('alice@demo'), 4500);
  assert.equal(await balanceOf('bob@demo'), 1500);
  assert.equal(await Transaction.countDocuments(), 1);
});

test('database unique index alone also prevents double settlement (cache bypassed)', async () => {
  const packet = pay(700);
  const hash = hashCiphertext(packet.ciphertext);
  const instruction = decrypt(packet.ciphertext, serverPrivateKey);
  const results = await Promise.all([1, 2, 3, 4, 5].map(() => settle(instruction, hash)));
  assert.equal(results.filter((r) => r.outcome === 'SETTLED').length, 1);
  assert.equal(results.filter((r) => r.outcome === 'DUPLICATE_DROPPED').length, 4);
  assert.equal(await balanceOf('alice@demo'), 4300);
  assert.equal(await balanceOf('bob@demo'), 1700);
});

test('replaying a settled packet later is dropped', async () => {
  const packet = pay(250);
  assert.equal((await ingest(packet)).outcome, 'SETTLED');
  assert.equal((await ingest(packet)).outcome, 'DUPLICATE_DROPPED');
  assert.equal(await balanceOf('alice@demo'), 4750);
});

test('two legitimate identical payments (different nonces) both settle', async () => {
  const [a, b] = [pay(100), pay(100)];
  assert.equal((await ingest(a)).outcome, 'SETTLED');
  assert.equal((await ingest(b)).outcome, 'SETTLED');
  assert.equal(await balanceOf('alice@demo'), 4800);
  assert.equal(await balanceOf('bob@demo'), 1200);
});

test('insufficient funds is REJECTED and moves no money', async () => {
  const r = await ingest(pay(99999));
  assert.equal(r.outcome, 'REJECTED');
  assert.match(r.reason, /Insufficient/);
  assert.equal(await balanceOf('alice@demo'), 5000);
  assert.equal(await balanceOf('bob@demo'), 1000);
  assert.equal((await Transaction.findOne({ packetHash: r.packetHash })).status, 'REJECTED');
});

// Needs a REAL MongoDB: relies on atomic single-document conditional updates.
// Emulators such as FerretDB 1.x do not implement that; skip there with SKIP_ATOMICITY_TEST=1.
test('concurrent different packets cannot overdraw the sender', { skip: !!process.env.SKIP_ATOMICITY_TEST }, async () => {
  // Dave has 500. Five packets of 200 each: only two may succeed.
  const packets = Array.from({ length: 5 }, () =>
    createPacket({ senderVpa: 'dave@demo', receiverVpa: 'bob@demo', amount: 200, pin: '1' })
  );
  const results = await Promise.all(packets.map((p) => ingest(p)));
  assert.equal(results.filter((r) => r.outcome === 'SETTLED').length, 2);
  assert.equal(results.filter((r) => r.outcome === 'REJECTED').length, 3);
  assert.equal(await balanceOf('dave@demo'), 100);
  assert.equal(await balanceOf('bob@demo'), 1400);
});

test('expired and future-dated packets are INVALID', async () => {
  const old = encrypt(
    { senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 10, pinHash: 'x', nonce: 'n1',
      signedAt: Date.now() - 25 * 3600 * 1000 },
    serverPublicKey
  );
  const future = encrypt(
    { senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 10, pinHash: 'x', nonce: 'n2',
      signedAt: Date.now() + 3600 * 1000 },
    serverPublicKey
  );
  assert.equal((await ingest({ ciphertext: old })).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: future })).outcome, 'INVALID');
  assert.equal(await balanceOf('alice@demo'), 5000);
});

test('bad payloads are INVALID; unknown accounts are REJECTED', async () => {
  const mk = (over) =>
    encrypt({ senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 10, pinHash: 'x',
      nonce: Math.random().toString(), signedAt: Date.now(), ...over }, serverPublicKey);
  assert.equal((await ingest({ ciphertext: mk({ amount: -5 }) })).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: mk({ amount: 'ten' }) })).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: mk({ amount: 0.001 }) })).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: mk({ senderVpa: undefined }) })).outcome, 'INVALID');
  assert.equal((await ingest({ ciphertext: mk({ receiverVpa: 'ghost@demo' }) })).outcome, 'REJECTED');
  assert.equal((await ingest({ ciphertext: mk({ receiverVpa: 'alice@demo' }) })).outcome, 'REJECTED');
  assert.equal(await balanceOf('alice@demo'), 5000);
});

test('paise arithmetic stays exact', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await ingest(pay(0.1))).outcome, 'SETTLED');
  assert.equal(await balanceOf('alice@demo'), 4999.7);
  assert.equal(await balanceOf('bob@demo'), 1000.3);
});
