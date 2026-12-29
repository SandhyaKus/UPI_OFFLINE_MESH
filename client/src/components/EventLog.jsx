export default function EventLog({ log }) {
  if (log.length === 0) return <p className="empty">Actions you take will appear here.</p>;
  return (
    <ul className="log">
      {log.map((e) => (
        <li key={e.id} className={e.kind}>
          <time>{e.time}</time>
          <span>{e.text}</span>
        </li>
      ))}
    </ul>
  );
}
