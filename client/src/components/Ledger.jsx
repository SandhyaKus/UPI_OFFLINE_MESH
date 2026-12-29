import React from 'react';

export default function Ledger({ transactions }) {
  return (
    <div className="card ledger-card">
      <div className="section-title text-blue">
        <span className="icon">📜</span>
        <span>Transaction Ledger</span>
      </div>

      <div className="table-responsive">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>FROM</th>
              <th>TO</th>
              <th>AMOUNT</th>
              <th>STATUS</th>
              <th>BRIDGE</th>
              <th>HOPS</th>
              <th>SETTLED</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan="8" className="empty-cell">
                  Nothing settled yet. Send a payment, run gossip, then upload from the bridge.
                </td>
              </tr>
            ) : (
              transactions.map((t) => (
                <tr key={t.id}>
                  <td className="td-id" title={t.id}>
                    {t.id.length > 8 ? `${t.id.slice(0, 6)}…` : t.id}
                  </td>
                  <td>{t.senderVpa}</td>
                  <td>{t.receiverVpa}</td>
                  <td className="td-amount">
                    ₹{Number(t.amount).toFixed(2)}
                  </td>
                  <td>
                    <span className={`status-badge status-${t.status.toLowerCase()}`}>
                      {t.status}
                    </span>
                  </td>
                  <td>{t.bridgeNodeId || '-'}</td>
                  <td>{t.hopCount ?? '-'}</td>
                  <td className="td-settled">
                    {t.settledAt
                      ? new Date(t.settledAt).toLocaleTimeString()
                      : t.createdAt
                      ? new Date(t.createdAt).toLocaleTimeString()
                      : '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
