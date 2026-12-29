/** One simulated phone in the mesh. */
export class VirtualDevice {
  constructor(deviceId, hasInternet = false) {
    this.deviceId = deviceId;
    this.hasInternet = hasInternet;
    this.packets = new Map(); // packetId -> packet
  }

  hasPacket(packetId) {
    return this.packets.has(packetId);
  }

  /** @returns {boolean} true if the packet was new to this device */
  receive(packet) {
    if (this.packets.has(packet.packetId)) return false;
    this.packets.set(packet.packetId, { ...packet });
    return true;
  }

  heldPackets() {
    return [...this.packets.values()];
  }

  clear() {
    this.packets.clear();
  }

  toJSON() {
    return {
      deviceId: this.deviceId,
      hasInternet: this.hasInternet,
      packetCount: this.packets.size,
      packets: this.heldPackets().map((p) => ({
        packetId: p.packetId,
        ttl: p.ttl,
        createdAt: p.createdAt,
        ciphertextPreview: p.ciphertext.slice(0, 24) + '…',
      })),
    };
  }
}
