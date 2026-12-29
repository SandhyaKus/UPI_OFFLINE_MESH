# UPI Offline Mesh (MERN port)

MERN port of [perryvegehan/UPI_Without_Internet](https://github.com/perryvegehan/UPI_Without_Internet).
Offline UPI payments are encrypted on the sender's phone, gossiped across a (simulated) mesh of phones,
and settled exactly once when any phone with internet uploads them.

**Stack:** MongoDB + Mongoose, Express (Node 18+), React 18 (Vite), Node `crypto`.

## Run it

Prerequisites: Node 18+ and a running MongoDB (local `mongod`, Docker, or an Atlas URI).

```bash
npm run install:all
cp server/.env.example server/.env      # edit MONGO_URI if needed

# Development: API on :8080, React dev server on :5173 (open this one)
npm run dev

# Production-style: build React, Express serves it at http://localhost:8080
npm run build && npm start
```

Docker one-liner for MongoDB: `docker run -d -p 27017:27017 --name mongo mongo:7`

## Demo flow
1. **Compose** a payment and click *Inject into mesh* (server plays the sender's phone).
2. **Run gossip round** twice: every phone ends up holding the packet.
3. **Bridges upload to backend**: `phone-bridge` (the only phone with internet) uploads; balances move.
4. Click upload again: the same packet comes back `DUPLICATE_DROPPED`. Money moves once.

## API
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/server-key` | Server RSA public key (base64 SPKI) |
| GET | `/api/accounts` | Accounts and balances |
| GET | `/api/transactions` | Last 20 ledger rows |
| GET | `/api/mesh/state` | Every virtual device and its packets |
| POST | `/api/demo/send` | Simulate sender phone: encrypt and inject |
| POST | `/api/mesh/gossip` | One gossip round |
| POST | `/api/mesh/flush` | Internet-connected devices upload (in parallel) |
| POST | `/api/mesh/reset` | Clear mesh and idempotency cache |
| POST | `/api/demo/reset-accounts` | Restore demo balances *(new: the DB is persistent)* |
| POST | `/api/bridge/ingest` | The real bridge endpoint. Headers: `X-Bridge-Node-Id`, `X-Hop-Count` |

`/api/bridge/ingest` body: `{ packetId, ttl, createdAt, ciphertext }`.
Response: `{ outcome: SETTLED | DUPLICATE_DROPPED | REJECTED | INVALID | ERROR, packetHash, reason, transactionId }`.

## Java to MERN mapping
| Java / Spring | Here |
|---|---|
| `HybridCryptoService` (RSA-OAEP + AES-256-GCM) | `server/src/crypto/hybridCrypto.js` (same wire layout: 256B wrapped key, 12B IV, ciphertext+16B tag) |
| `ServerKeyHolder` | `server/src/crypto/serverKeyHolder.js` |
| `IdempotencyService` (`ConcurrentHashMap.putIfAbsent`) | `idempotencyService.js` (`Map`; atomic because `claim()` has no `await`) |
| `BridgeIngestionService` | `bridgeIngestionService.js` (hash, claim, decrypt, freshness, settle) |
| `SettlementService` (`@Transactional`, `@Version`) | `settlementService.js` (see below) |
| `MeshSimulatorService`, `VirtualDevice`, `DemoService` | same names in `services/` |
| JPA entities + H2 | Mongoose models + MongoDB |
| Thymeleaf `dashboard.html` | React dashboard in `client/` |

## Design notes
- **Money is integer paise** in the DB, so there is no floating-point drift.
- **Settlement without multi-document transactions** (works on standalone MongoDB):
  1. insert the ledger row first. The unique index on `packetHash` lets only one caller proceed;
  2. debit with a conditional atomic update (`balance >= amount`) so balances never go negative;
  3. credit; if anything fails between debit and credit the debit is refunded and the ledger row removed.
  If the process is killed in the middle of step 2/3 a `PENDING` row can remain. For production use a replica set and
  wrap the three writes in `session.withTransaction()`.
- **Idempotency** is two layers: in-memory cache (swap for Redis `SET NX EX` when running several instances) and the unique DB index.
- Replay protection: `signedAt` must be within 24 h (configurable) and not more than 5 min in the future; the nonce makes
  two genuine identical payments differ.
- Demo-only, as in the original: RSA key regenerated on each start, no PIN verification, no auth on the bridge endpoint.

## Tests
Needs a running MongoDB (uses database `upimesh_test`; override with `MONGO_URI_TEST`).
```bash
npm test
```
Covers: crypto round trip, tamper detection (RSA block, IV, body, tag), three bridges delivering one packet,
DB-level duplicate guard, replay, identical-but-distinct payments, insufficient funds, overdraw race,
expiry, malformed payloads, TTL behaviour, and the full HTTP flow.
`SKIP_ATOMICITY_TEST=1 npm test` skips the overdraw race test (needed only for Mongo emulators such as FerretDB).

## Honest limitations of the concept
Same as the original: the receiver cannot verify funds offline, a malicious sender can double-spend across basements
(first packet to reach the backend wins), and real BLE mesh networking is far harder than this simulation.
