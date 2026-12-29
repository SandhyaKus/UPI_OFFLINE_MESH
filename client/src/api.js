async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  accounts: () => request('GET', '/accounts'),
  transactions: () => request('GET', '/transactions'),
  meshState: () => request('GET', '/mesh/state'),
  send: (payload) => request('POST', '/demo/send', payload),
  gossip: () => request('POST', '/mesh/gossip'),
  flush: () => request('POST', '/mesh/flush'),
  resetMesh: () => request('POST', '/mesh/reset'),
  resetAccounts: () => request('POST', '/demo/reset-accounts'),
};
