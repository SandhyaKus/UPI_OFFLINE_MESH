import React from 'react';

const ORDER = ['phone-bridge', 'phone-alice', 'phone-stranger2', 'phone-stranger1', 'phone-stranger3'];

export default function MeshDevices({ devices }) {
  const sortedDevices = [...devices].sort((a, b) => {
    const idxA = ORDER.indexOf(a.deviceId);
    const idxB = ORDER.indexOf(b.deviceId);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.deviceId.localeCompare(b.deviceId);
  });

  return (
    <div className="card mesh-devices-card">
      <div className="section-title text-blue">
        <span className="icon">📱</span>
        <span>Mesh Devices</span>
      </div>

      <div className="device-list">
        {sortedDevices.map((d) => (
          <div
            key={d.deviceId}
            className={`device-row ${d.hasInternet ? 'device-bridge' : 'device-offline'}`}
          >
            <span className="device-name">{d.deviceId}</span>
            {d.hasInternet ? (
              <span className="badge badge-4g">
                <span className="badge-icon">🌐</span> 4G
              </span>
            ) : (
              <span className="badge badge-offline">
                <span className="badge-icon">🚫</span> OFFLINE
              </span>
            )}
            <span className="packet-count">
              holding {d.packetCount ?? d.packets?.length ?? 0} packet(s)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
