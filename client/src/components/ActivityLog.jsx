import React from 'react';

export default function ActivityLog({ log }) {
  return (
    <div className="card activity-log-card">
      <div className="section-title text-blue">
        <span className="icon">🪵</span>
        <span>Activity Log</span>
      </div>

      <div className="log-terminal">
        {log.length === 0 ? (
          <div className="log-placeholder">
            Actions you take will appear here...
          </div>
        ) : (
          <div className="log-entries">
            {log.map((item) => (
              <div key={item.id} className={`log-line log-${item.kind || 'info'}`}>
                <span className="log-time">[{item.time}]</span>
                <span className="log-text">{item.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
