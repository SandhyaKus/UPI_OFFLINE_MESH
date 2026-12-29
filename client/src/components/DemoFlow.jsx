import React, { useEffect, useState } from 'react';

export default function DemoFlow({ accounts, busy, onSend, onGossip, onFlush, onReset }) {
  const [senderVpa, setSenderVpa] = useState('alice@demo');
  const [receiverVpa, setReceiverVpa] = useState('bob@demo');
  const [amount, setAmount] = useState('500');
  const [pin, setPin] = useState('1234');

  useEffect(() => {
    if (accounts.length >= 2) {
      if (!senderVpa || !accounts.some((a) => a.vpa === senderVpa)) {
        setSenderVpa(accounts[0].vpa);
      }
      if (!receiverVpa || !accounts.some((a) => a.vpa === receiverVpa)) {
        setReceiverVpa(accounts[1].vpa);
      }
    }
  }, [accounts, senderVpa, receiverVpa]);

  const handleSend = (e) => {
    e.preventDefault();
    if (senderVpa && receiverVpa && senderVpa !== receiverVpa && Number(amount) > 0 && pin) {
      onSend({ senderVpa, receiverVpa, amount: Number(amount), pin });
    }
  };

  return (
    <div className="card demo-flow-card">
      <div className="section-title text-white">
        <span className="icon">🎬</span>
        <span>Demo Flow</span>
      </div>

      <div className="flow-steps">
        {/* Step 1 */}
        <div className="flow-step">
          <div className="step-header">
            <span className="step-number">1</span>
            <span className="step-title">Compose payment (simulates sender phone)</span>
          </div>

          <form onSubmit={handleSend} className="compose-row">
            <div className="select-wrapper">
              <select
                value={senderVpa}
                onChange={(e) => setSenderVpa(e.target.value)}
                disabled={busy}
                className="dropdown-input"
              >
                {accounts.map((a) => (
                  <option key={a.vpa} value={a.vpa}>
                    {a.vpa}
                  </option>
                ))}
              </select>
            </div>

            <span className="arrow-separator">→</span>

            <div className="select-wrapper">
              <select
                value={receiverVpa}
                onChange={(e) => setReceiverVpa(e.target.value)}
                disabled={busy}
                className="dropdown-input"
              >
                {accounts.map((a) => (
                  <option key={a.vpa} value={a.vpa}>
                    {a.vpa}
                  </option>
                ))}
              </select>
            </div>

            <div className="amount-input-group">
              <span className="currency-prefix">₹</span>
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={busy}
                className="amount-input"
              />
            </div>

            <div className="pin-input-group">
              <span className="pin-label">PIN</span>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                disabled={busy}
                className="pin-input"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !senderVpa || !receiverVpa || senderVpa === receiverVpa}
              className="btn btn-green"
            >
              <span className="btn-icon">📳</span> Inject into Mesh
            </button>
          </form>
        </div>

        {/* Step 2 */}
        <div className="flow-step">
          <div className="step-inline-row">
            <div className="step-header">
              <span className="step-number">2</span>
              <span className="step-title">Gossip — packets hop device-to-device</span>
            </div>
            <button
              type="button"
              onClick={onGossip}
              disabled={busy}
              className="btn btn-blue"
            >
              <span className="btn-icon">🔄</span> Run Gossip Round
            </button>
          </div>
        </div>

        {/* Step 3 */}
        <div className="flow-step">
          <div className="step-inline-row">
            <div className="step-header">
              <span className="step-number">3</span>
              <span className="step-title">Bridge node walks outside, hits 4G</span>
            </div>
            <button
              type="button"
              onClick={onFlush}
              disabled={busy}
              className="btn btn-blue"
            >
              <span className="btn-icon">📥</span> Bridges Upload to Backend
            </button>
            <span className="step-annotation">
              (parallel — exercises idempotency)
            </span>
          </div>
        </div>

        {/* Reset Mesh Button */}
        <div className="flow-reset-row">
          <button
            type="button"
            onClick={onReset}
            disabled={busy}
            className="btn btn-red"
          >
            <span className="btn-icon">🗑️</span> Reset Mesh + Cache
          </button>
        </div>
      </div>
    </div>
  );
}
