# Acme · Agentic Commerce Protocol

A self-contained TypeScript prototype for governed, agent-assisted commerce. It was built after reviewing the [reference Agentic Commerce Protocol repository](https://github.com/Amar-7778/Agentic-Commerce-Protocol), with an original, smaller implementation of the same core ideas.

The demo includes a React storefront, an Express API, deterministic agent chat, an MCP-compatible JSON-RPC endpoint, policy-gated checkout, simulated test payments, and a hash-chained audit ledger. It runs locally without a database, LLM key, Razorpay key, or any other credential.

## Quick start

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

- Web app: [http://localhost:5173](http://localhost:5173)
- API: [http://localhost:5000/api/health](http://localhost:5000/api/health)

The Vite server proxies `/api` to the Express server, so browser code uses relative URLs. Both servers bind to `0.0.0.0` for local preview environments.

Optional configuration can be copied from `server/.env.example` to `server/.env`. The defaults are intentionally safe for a demo.

## What is included

### Storefront and agent chat

- Search and filter a normalized catalog across electronics, food, workspaces, learning, and services.
- Add items to a cart and create an order with server-side price and stock validation.
- Ask the deterministic shopper agent for product recommendations, budget searches, order status, or policy help.
- Inspect the agent trace to see the ShopperAgent → CatalogAgent/PaymentAgent handoff.

### Governance gate

- Money is represented as integer **paise**, avoiding floating-point totals.
- Orders up to ₹35,000 can receive an autonomous, single-use authorization.
- Orders above that threshold require human step-up approval.
- Orders above the ₹50,000 hard ceiling are denied and cannot be paid.
- A payment link requires a valid, unexpired, unused authorization for the same order and amount.
- Payment success and failure are explicit simulations; no real funds move.

### MCP and A2A-style interfaces

- `POST /api/a2a/chat` returns a natural-language response, matching catalog items, recent orders, and an agent trace.
- `POST /api/a2a/checkout` is an alias for order creation.
- `GET /api/mcp/tools` lists the available tools.
- `POST /api/mcp/jsonrpc` supports `initialize`, `ping`, `tools/list`, and `tools/call` using JSON-RPC 2.0.
- `POST /api/mcp/call` is a convenient HTTP wrapper for direct tool invocation.

### Audit ledger

Every domain event is appended with an actor, action, reason/metadata, timestamp, previous hash, and SHA-256 hash. There are no audit update or delete routes. `GET /api/audit/verify` recomputes the chain and reports the first broken entry, if any.

## Demo walkthrough

1. Open **Catalog**, search for `headphones`, and add an item.
2. Open the cart and select **Create order**.
3. In **Orders**, select the new order and choose **Request authorization**.
4. For a low-value order, choose **Create test payment link**, then **Simulate success** or **Simulate failure**.
5. To see step-up approval, add **Studio Camera Kit** to the cart. Its total is above the autonomous threshold but below the hard ceiling.
6. To see a policy denial, try **Studio Lighting Ceiling**, which is above the hard ceiling.
7. Open **Governance** to inspect the event trail and verify the hash chain.

The in-memory store resets when the API restarts. This is deliberate: the project is a runnable prototype, not a production payment or identity system.

## Project layout

```text
client/                 React + TypeScript + Vite storefront
  src/components/       Catalog, chat, cart, orders, and governance views
server/
  src/app.ts            Express routes and error handling
  src/agent.ts          Deterministic offline agent router
  src/mcp.ts            MCP tool definitions and JSON-RPC adapter
  src/store.ts          Catalog, orders, authorizations, payments, audit chain
  src/store.test.ts     Domain tests
  src/data.ts           Demo catalog fixtures
docs/                   Architecture and protocol notes
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and Vite app together |
| `npm run build` | Typecheck and build both workspaces |
| `npm run typecheck` | Typecheck server and client |
| `npm test` | Run server domain tests |
| `npm start` | Run the compiled API (run `npm run build` first) |

## API overview

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service and store statistics |
| GET | `/api/catalog` | Search/filter catalog items |
| GET | `/api/catalog/:id` | Get one item |
| POST | `/api/a2a/chat` | Run deterministic agent chat |
| POST | `/api/orders` | Create a pending order |
| GET | `/api/orders` | List orders |
| GET | `/api/orders/:id` | Get order, authorization, and order audit |
| POST | `/api/orders/:id/authorize` | Request an autonomous or step-up decision |
| POST | `/api/orders/:id/approve` | Approve a pending step-up request |
| POST | `/api/orders/:id/reject` | Reject a pending step-up request |
| POST | `/api/payments/link` | Consume authorization and create a test link |
| POST | `/api/payments/simulate` | Simulate a successful or failed test payment |
| GET | `/api/audit` | Read the global audit trail |
| GET | `/api/audit/verify` | Verify the hash chain |
| GET/POST | `/api/mcp/*` | Discover and invoke MCP tools |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/GOVERNANCE.md](docs/GOVERNANCE.md) for the design notes.

## Safety and production limitations

- Payments are simulated and no Razorpay request is made.
- The agent is deterministic and offline; it does not call an LLM.
- Data is held in memory and is not durable across restarts.
- There is no user authentication or production authorization layer.
- CORS is open for local/preview development; restrict it before deploying.
- A production version should add durable transactional storage, authenticated actors, signed payment webhooks, secret management, rate limits, and a real payment-provider integration.
