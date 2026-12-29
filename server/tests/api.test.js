import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDb, cleanDb, teardownDb } from './helpers.js';
import { createApp } from '../src/app.js';
import { createPacket } from '../src/services/demoService.js';
import { meshSimulatorService } from '../src/services/meshSimulatorService.js';

let server;
let base;
before(async () => {
  await setupDb();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
beforeEach(async () => {
  await cleanDb();
  meshSimulatorService.reset();
});
after(async () => {
  await new Promise((r) => server.close(r));
  await teardownDb();
});

const call = async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
};

test('full demo flow: send -> gossip x2 -> flush -> balances + ledger; 2nd flush is all duplicates', async () => {
  let r = await call('POST', '/demo/send', {
    senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 500, pin: '1234',
  });
  assert.equal(r.status, 201);

  r = await call('GET', '/mesh/state');
  const alice = r.json.devices.find((d) => d.deviceId === 'phone-alice');
  assert.equal(alice.packetCount, 1);
  assert.equal(r.json.devices.length, 5);

  await call('POST', '/mesh/gossip');
  await call('POST', '/mesh/gossip');
  r = await call('GET', '/mesh/state');
  assert.ok(r.json.devices.every((d) => d.packetCount === 1), 'every device holds the packet');

  r = await call('POST', '/mesh/flush');
  assert.equal(r.json.uploaded, 1);
  assert.equal(r.json.results[0].outcome, 'SETTLED');

  r = await call('GET', '/accounts');
  const bal = Object.fromEntries(r.json.map((a) => [a.vpa, a.balance]));
  assert.equal(bal['alice@demo'], 4500);
  assert.equal(bal['bob@demo'], 1500);

  r = await call('GET', '/transactions');
  assert.equal(r.json.length, 1);
  assert.equal(r.json[0].status, 'SETTLED');
  assert.equal(r.json[0].bridgeNodeId, 'phone-bridge');

  r = await call('POST', '/mesh/flush');
  assert.equal(r.json.results[0].outcome, 'DUPLICATE_DROPPED');
});

test('TTL: a packet with ttl 1 reaches everyone but is not forwarded further', async () => {
  const p = createPacket({ senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 1, pin: '1' });
  meshSimulatorService.inject('phone-alice', { ...p, ttl: 1 });
  meshSimulatorService.gossipRound();
  const ttls = meshSimulatorService.getDevices().map((d) => d.heldPackets()[0].ttl);
  assert.deepEqual(ttls, [1, 0, 0, 0, 0]);
  assert.equal(meshSimulatorService.gossipRound().transfers, 0);
});

test('/bridge/ingest endpoint with headers', async () => {
  const packet = createPacket({ senderVpa: 'alice@demo', receiverVpa: 'carol@demo', amount: 40, pin: '1' });
  let r = await call('POST', '/bridge/ingest', packet, { 'X-Bridge-Node-Id': 'phone-bridge-42', 'X-Hop-Count': '3' });
  assert.equal(r.status, 200);
  assert.equal(r.json.outcome, 'SETTLED');
  assert.ok(r.json.transactionId);
  r = await call('POST', '/bridge/ingest', packet);
  assert.equal(r.json.outcome, 'DUPLICATE_DROPPED');
  r = await call('GET', '/transactions');
  assert.equal(r.json[0].bridgeNodeId, 'phone-bridge-42');
  assert.equal(r.json[0].hopCount, 3);
});

test('validation errors and misc endpoints', async () => {
  const bad = (b) => call('POST', '/demo/send', b);
  assert.equal((await bad({})).status, 400);
  assert.equal((await bad({ senderVpa: 'alice@demo', receiverVpa: 'alice@demo', amount: 5, pin: '1' })).status, 400);
  assert.equal((await bad({ senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: -5, pin: '1' })).status, 400);
  assert.equal((await bad({ senderVpa: 'alice@demo', receiverVpa: 'bob@demo', amount: 5 })).status, 400);
  assert.equal((await bad({ senderVpa: 'alice@demo', receiverVpa: 'nobody@demo', amount: 5, pin: '1' })).status, 400);
  assert.equal((await call('POST', '/bridge/ingest', '{bad json')).status, 400);
  assert.equal((await call('GET', '/nope')).status, 404);
  const key = await call('GET', '/server-key');
  assert.ok(key.json.publicKey.length > 300);
  assert.equal((await call('POST', '/mesh/reset')).status, 200);
});
