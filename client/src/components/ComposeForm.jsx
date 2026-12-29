import { useEffect, useState } from 'react';

export default function ComposeForm({ accounts, busy, onSend }) {
  const [senderVpa, setSender] = useState('');
  const [receiverVpa, setReceiver] = useState('');
  const [amount, setAmount] = useState('500');
  const [pin, setPin] = useState('1234');

  // Pick sensible defaults once accounts have loaded.
  useEffect(() => {
    if (accounts.length >= 2 && !senderVpa && !receiverVpa) {
      setSender(accounts[0].vpa);
      setReceiver(accounts[1].vpa);
    }
  }, [accounts, senderVpa, receiverVpa]);

  const valid =
    senderVpa && receiverVpa && senderVpa !== receiverVpa && Number(amount) > 0 && pin.length > 0;

  const submit = (e) => {
    e.preventDefault();
    if (valid) onSend({ senderVpa, receiverVpa, amount: Number(amount), pin });
  };

  const options = accounts.map((a) => (
    <option key={a.vpa} value={a.vpa}>
      {a.name} ({a.vpa})
    </option>
  ));

  return (
    <form onSubmit={submit} className="form">
      <label>
        Sender
        <select value={senderVpa} onChange={(e) => setSender(e.target.value)}>{options}</select>
      </label>
      <label>
        Receiver
        <select value={receiverVpa} onChange={(e) => setReceiver(e.target.value)}>{options}</select>
      </label>
      <label>
        Amount (₹)
        <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label>
        UPI PIN
        <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} />
      </label>
      {senderVpa && senderVpa === receiverVpa && <p className="hint bad">Pick two different accounts.</p>}
      <button type="submit" className="primary" disabled={busy || !valid}>Inject into mesh</button>
    </form>
  );
}
