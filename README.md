# UPI Offline Mesh

A full-stack MERN application demonstrating how offline UPI payments can be encrypted on a sender's device, relayed across a simulated peer-to-peer mesh network, and settled **exactly once** when any internet-connected bridge device uploads them to the backend.

## Tech Stack

- **MongoDB & Mongoose** – Persistent accounts ledger and unique `packetHash` idempotency guard
- **Express.js (Node.js 18+)** – REST API, bridge ingestion endpoint, mesh simulator, and settlement engine
- **React 18 & Vite** – Interactive dashboard for composing payments, visualizing mesh hops, inspecting balances/ledger, and viewing activity logs
- **Node.js `crypto`** – Hybrid RSA-OAEP + AES-256-GCM packet encryption and SHA-256 packet hashing

## Features

- **End-to-end hybrid encryption:** Payment payloads are encrypted with a fresh AES-256-GCM key wrapped using the server's RSA public key (wire format: `256B wrapped key | 12B IV | ciphertext + 16B auth tag`).
- **Simulated mesh gossip protocol:** Virtual phones (`phone-alice`, `phone-stranger1..3`, and `phone-bridge`) exchange encrypted packets round by round while decrementing TTL on each hop.
- **Exactly-once settlement:** Two-layer idempotency (fast in-memory claim cache + unique MongoDB index on `packetHash`) ensures duplicate uploads from multiple bridges never double-charge.
- **Replay & tamper protection:** Enforces packet freshness (`signedAt` window + nonce) and rejects any modified RSA block, IV, ciphertext, or authentication tag.
- **Standalone MongoDB safety:** Balances are stored as integer paise and debited via conditional atomic updates (`balancePaise >= amount`) so accounts never go negative.
- **Interactive dashboard:** Compose payments, step through gossip rounds, flush bridges in parallel, inspect the mesh topology and live event log, and reset accounts or mesh state.

## Project Structure

```text
upi-offline-mesh-mern/
├── client/                  # React 18 + Vite frontend
│   ├── src/
│   │   ├── components/      # Accounts, ActivityLog, ComposeForm, DemoFlow, EventLog, Ledger, MeshDevices, MeshMap
│   │   ├── api.js           # Backend API client
│   │   ├── App.jsx          # Main dashboard layout
│   │   └── styles.css       # Application styles
│   └── vite.config.js
├── server/                  # Express + Mongoose backend
│   ├── src/
│   │   ├── config/          # Environment loading & MongoDB connection
│   │   ├── controllers/     # Route handlers
│   │   ├── crypto/          # Hybrid RSA/AES crypto & server key holder
│   │   ├── models/          # Mongoose schemas (Account, Transaction)
│   │   ├── routes/          # Express API router
│   │   ├── services/        # Mesh simulator, virtual device, bridge ingestion, idempotency, settlement, demo helpers
│   │   ├── app.js           # Express app setup
│   │   └── server.js        # Server entrypoint
│   ├── tests/               # Node test runner suite (idempotency & API integration tests)
│   └── .env.example
└── package.json             # Root scripts for installing, running, building, and testing
```

## Getting Started

### Prerequisites

- **Node.js 18+**
- **MongoDB** (local `mongod`, Docker container, or MongoDB Atlas URI)

Docker one-liner for a local MongoDB instance:

```bash
docker run -d -p 27017:27017 --name mongo mongo:7
```

### Installation & Setup

```bash
npm run install:all
cp server/.env.example server/.env      # edit MONGO_URI if needed
```

### Environment Variables (`server/.env`)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | Port for the Express API server |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/upimesh` | MongoDB connection string |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for the React dev server |
| `PACKET_TTL` | `5` | Initial hop TTL stamped on every new mesh packet |
| `MAX_PACKET_AGE_HOURS` | `24` | Maximum allowed age of `signedAt` for replay protection |

### Running the App

```bash
# Development: API on :8080, React dev server on :5173 (open http://localhost:5173)
npm run dev

# Production-style: build React bundle and serve it from Express at http://localhost:8080
npm run build && npm start
```

## Demo Flow

1. **Compose** a payment in the dashboard and click **Inject into mesh** (the server acts as the sender's phone, encrypting the packet and placing it on the sender device).
2. **Run gossip round** twice until every virtual phone holds a copy of the encrypted packet.
3. **Bridges upload to backend**: `phone-bridge` (the only simulated phone with internet connectivity) uploads the packet, verifies and decrypts it, and settles the transfer.
4. Click upload again: the duplicate packet is returned as `DUPLICATE_DROPPED` and account balances do not change.

## API Reference

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/server-key` | Server RSA public key (base64 SPKI) |
| `GET` | `/api/accounts` | Accounts and current balances |
| `GET` | `/api/transactions` | Latest 20 ledger entries |
| `GET` | `/api/mesh/state` | Every virtual device and its buffered packets |
| `POST` | `/api/demo/send` | Simulate sender phone: encrypt payload and inject into mesh |
| `POST` | `/api/mesh/gossip` | Execute one gossip round across all virtual devices |
| `POST` | `/api/mesh/flush` | Upload packets from all internet-connected bridge devices in parallel |
| `POST` | `/api/mesh/reset` | Clear the mesh buffers and in-memory idempotency cache |
| `POST` | `/api/demo/reset-accounts` | Restore demo account balances in MongoDB |
| `POST` | `/api/bridge/ingest` | Bridge ingestion endpoint (Headers: `X-Bridge-Node-Id`, `X-Hop-Count`) |

### `POST /api/bridge/ingest`

**Request body:**

```json
{
  "packetId": "string",
  "ttl": 5,
  "createdAt": "ISO-8601 timestamp",
  "ciphertext": "base64-encoded hybrid ciphertext"
}
```

**Response body:**

```json
{
  "outcome": "SETTLED | DUPLICATE_DROPPED | REJECTED | INVALID | ERROR",
  "packetHash": "sha256 hex",
  "reason": "optional detail",
  "transactionId": "ledger id when settled"
}
```

## Architecture & Design Notes

- **Integer currency storage:** Money is stored as integer paise (`balancePaise`) in MongoDB to avoid floating-point rounding drift.
- **Standalone MongoDB settlement:** Works without requiring a replica set:
  1. Insert the ledger document first — the unique index on `packetHash` guarantees only one caller proceeds.
  2. Debit the sender with a conditional atomic update (`balancePaise >= amount`) so balances can never go negative.
  3. Credit the receiver. If an error occurs between debit and credit, the debit is refunded and the ledger row is removed.
  *(For production deployments on a replica set, wrap these three writes inside `session.withTransaction()` to eliminate any risk of a leftover `PENDING` row on process crash.)*
- **Two-layer idempotency:** An in-memory `Map` cache (`claim()` runs synchronously with no `await`, making it atomic per Node.js process; swap for Redis `SET NX EX` in multi-instance setups) backed by MongoDB's unique index on `packetHash`.
- **Replay protection:** `signedAt` must fall within `MAX_PACKET_AGE_HOURS` (default 24 h) and no more than 5 minutes in the future. Each payment includes a unique nonce so two genuine identical transfers produce distinct packets.
- **Demo-mode trade-offs:** For simplicity in local exploration, the RSA key pair is generated on each server startup, UPI PIN verification is omitted, and `/api/bridge/ingest` is unauthenticated.

## Testing

Requires a running MongoDB instance (defaults to database `upimesh_test`; override via `MONGO_URI_TEST`).

```bash
npm test
```

The test suite covers:
- Hybrid crypto round trips and tamper detection (RSA block, IV, ciphertext, auth tag)
- Parallel duplicate delivery from three bridges
- Database-level duplicate guard and overdraw race prevention
- Replay rejection, expiry, and identical-but-distinct payments with unique nonces
- Insufficient funds, malformed payloads, TTL decay, and end-to-end HTTP routes

To skip the concurrent overdraw race test (e.g., on emulators such as FerretDB):

```bash
SKIP_ATOMICITY_TEST=1 npm test
```

## Known Limitations

- Receivers cannot cryptographically verify a sender's available funds while offline.
- A malicious sender could attempt to double-spend while disconnected; the first valid packet to reach the backend wins and subsequent conflicting packets are rejected.
- Real Bluetooth Low Energy (BLE) / Wi-Fi Direct mesh networking introduces hardware, discovery, battery, and OS background limits beyond the scope of this simulator.
