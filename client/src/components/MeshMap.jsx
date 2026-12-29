// Offline phones sit inside the dashed "basement"; the bridge phone is outside, with signal.
const W = 600;
const H = 320;
const POSITIONS = {
  'phone-alice': [80, 160],
  'phone-stranger1': [200, 70],
  'phone-stranger2': [200, 250],
  'phone-stranger3': [320, 160],
  'phone-bridge': [500, 160],
};

export default function MeshMap({ devices }) {
  if (devices.length === 0) return <p className="empty">Connecting to the mesh…</p>;

  const placed = devices.map((d, i) => ({
    ...d,
    pos: POSITIONS[d.deviceId] ?? [60 + i * 90, 40],
  }));

  return (
    <div className="mesh-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Phones in the mesh and how many packets each holds">
        <rect x="14" y="14" width="400" height="292" rx="14" className="basement" />
        <text x="30" y="40" className="zone">Basement, no signal</text>
        <text x="440" y="40" className="zone">Outside, 4G</text>

        {placed.flatMap((a, i) =>
          placed.slice(i + 1).map((b) => (
            <line key={`${a.deviceId}-${b.deviceId}`} x1={a.pos[0]} y1={a.pos[1]} x2={b.pos[0]} y2={b.pos[1]} className="link" />
          ))
        )}

        {placed.map((d) => {
          const [x, y] = d.pos;
          const holding = d.packetCount > 0;
          return (
            <g key={d.deviceId}>
              <circle cx={x} cy={y} r="26" className={`node ${d.hasInternet ? 'bridge' : ''} ${holding ? 'holding' : ''}`} />
              <text x={x} y={y + 5} textAnchor="middle" className="count">{d.packetCount}</text>
              <text x={x} y={y + 48} textAnchor="middle" className="name">{d.deviceId.replace('phone-', '')}</text>
            </g>
          );
        })}
      </svg>
      <p className="legend">
        The number inside each phone is how many packets it carries. Amber means it is carrying one. The
        teal phone is the only one with internet.
      </p>
    </div>
  );
}
