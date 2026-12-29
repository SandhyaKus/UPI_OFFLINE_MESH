import React from 'react';

export default function Accounts({ accounts, idempotencyCacheSize = 0 }) {
  return (
    <div className="card accounts-card">
      <div className="section-title text-blue">
        <span className="icon">🏛️</span>
        <span>Account Balances</span>
      </div>

      <table className="accounts-table">
        <thead>
          <tr>
            <th className="th-vpa">VPA</th>
            <th className="th-holder">HOLDER</th>
            <th className="th-balance">BALANCE</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.vpa}>
              <td className="td-vpa">{a.vpa}</td>
              <td className="td-holder">{a.name}</td>
              <td className="td-balance">
                ₹{Number(a.balance).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="idempotency-stat">
        Idempotency cache size: {idempotencyCacheSize}
      </div>
    </div>
  );
}
