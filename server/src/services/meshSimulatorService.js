import { env } from '../config/env.js';
import { VirtualDevice } from './virtualDevice.js';
import { idempotencyService } from './idempotencyService.js';
import { ingest } from './bridgeIngestionService.js';

const DEFAULT_SEED = [
  ['phone-alice', false],
  ['phone-stranger1', false],
  ['phone-stranger2', false],
  ['phone-stranger3', false],
  ['phone-bridge', true], // the only phone that "walks outside and gets 4G"
];

const devices = new Map();
const seed = () => {
  devices.clear();
  for (const [id, hasInternet] of DEFAULT_SEED) devices.set(id, new VirtualDevice(id, hasInternet));
};
seed();

export const meshSimulatorService = {
  getDevices: () => [...devices.values()],

  inject(deviceId, packet) {
    const device = devices.get(deviceId);
    if (!device) throw Object.assign(new Error(`Unknown device: ${deviceId}`), { status: 404 });
    device.receive(packet);
    return device;
  },

  /**
   * One gossip round: every device broadcasts every packet it held at the START of the round
   * to every other device in range (everyone, in the simulator). TTL drops by one per hop,
   * and a packet with ttl 0 is no longer forwarded.
   */
  gossipRound() {
    const snapshot = [...devices.values()].map((d) => ({ device: d, packets: d.heldPackets() }));
    let transfers = 0;
    for (const { device: from, packets } of snapshot) {
      for (const packet of packets) {
        if (packet.ttl <= 0) continue;
        for (const to of devices.values()) {
          if (to === from) continue;
          if (to.receive({ ...packet, ttl: packet.ttl - 1 })) transfers += 1;
        }
      }
    }
    return { transfers };
  },

  /** Every internet-connected device uploads everything it holds, all at once (in parallel). */
  async flushBridges() {
    const jobs = [];
    for (const device of devices.values()) {
      if (!device.hasInternet) continue;
      for (const packet of device.heldPackets()) {
        jobs.push(
          ingest(packet, {
            bridgeNodeId: device.deviceId,
            hopCount: Math.max(0, env.packetTtl - packet.ttl),
          }).then((r) => ({ bridgeNodeId: device.deviceId, packetId: packet.packetId, ...r }))
        );
      }
    }
    return Promise.all(jobs);
  },

  /** Clears the mesh AND the idempotency cache. */
  reset() {
    seed();
    idempotencyService.clear();
  },
};
