import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import DemoFlow from './components/DemoFlow.jsx';
import MeshDevices from './components/MeshDevices.jsx';
import Accounts from './components/Accounts.jsx';
import Ledger from './components/Ledger.jsx';
import ActivityLog from './components/ActivityLog.jsx';

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export default function App() {
  const [accounts, setAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [devices, setDevices] = useState([]);
  const [idempotencyCacheSize, setIdempotencyCacheSize] = useState(0);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const logId = useRef(0);

  const addLog = useCallback((text, kind = 'info') => {
    logId.current += 1;
    setLog((l) => [
      { id: logId.current, time: new Date().toLocaleTimeString(), text, kind },
      ...l,
    ].slice(0, 50));
  }, []);

  const refresh = useCallback(async () => {
    const [a, t, m] = await Promise.all([api.accounts(), api.transactions(), api.meshState()]);
    setAccounts(a || []);
    setTransactions(t || []);
    setDevices(m?.devices || []);
    setIdempotencyCacheSize(m?.idempotencyCacheSize ?? 0);
  }, []);

  useEffect(() => {
    refresh().catch((e) => addLog(`Cannot reach the server: ${e.message}`, 'bad'));
  }, [refresh, addLog]);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } catch (e) {
      addLog(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  const onSend = (form) =>
    run(async () => {
      const r = await api.send(form);
      addLog(
        `${rupees(form.amount)} from ${form.senderVpa} to ${form.receiverVpa} encrypted and handed to ${r.injectedInto} (TTL ${r.ttl}).`,
        'good'
      );
    });

  const onGossip = () =>
    run(async () => {
      const r = await api.gossip();
      addLog(`Gossip round: ${r.transfers} new packet cop${r.transfers === 1 ? 'y' : 'ies'} passed between phones.`);
    });

  const onFlush = () =>
    run(async () => {
      const r = await api.flush();
      if (r.uploaded === 0) {
        return addLog('Bridge has nothing to upload. Inject a packet and gossip first.', 'warn');
      }
      r.results.forEach((x) =>
        addLog(
          `${x.bridgeNodeId} uploaded ${x.packetId.slice(0, 8)}… → ${x.outcome}${x.reason ? ` (${x.reason})` : ''}`,
          x.outcome === 'SETTLED' ? 'good' : x.outcome === 'DUPLICATE_DROPPED' ? 'warn' : 'bad'
        )
      );
    });

  const onReset = () =>
    run(async () => {
      await api.resetMesh();
      addLog('Mesh and idempotency cache cleared.', 'info');
    });

  return (
    <div className="app-container">
      <header className="header-section">
        <div className="title-row">
          <span className="header-icon">📡</span>
          <h1 className="header-title">UPI Offline Mesh — Live Demo</h1>
        </div>
        <p className="header-subtitle">
          Send money in a basement with zero internet. Encrypted packets gossip from phone to phone until one with 4G reaches the backend.
        </p>
      </header>

      <main className="main-content">
        {/* Section 1: Demo Flow */}
        <DemoFlow
          accounts={accounts}
          busy={busy}
          onSend={onSend}
          onGossip={onGossip}
          onFlush={onFlush}
          onReset={onReset}
        />

        {/* Section 2: Two Columns for Mesh Devices & Account Balances */}
        <div className="two-col-grid">
          <MeshDevices devices={devices} />
          <Accounts accounts={accounts} idempotencyCacheSize={idempotencyCacheSize} />
        </div>

        {/* Section 3: Transaction Ledger */}
        <Ledger transactions={transactions} />

        {/* Section 4: Activity Log */}
        <ActivityLog log={log} />
      </main>
    </div>
  );
}
