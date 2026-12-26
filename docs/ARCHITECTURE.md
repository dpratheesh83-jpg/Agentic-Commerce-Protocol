# Architecture

## Goals

The prototype explores how an AI shopper can discover and buy products without losing accountability. It favors a small, observable vertical slice over a large agent framework.

```text
Browser (React)
   │  relative /api requests
   ▼
Express API
   ├── deterministic agent router (A2A-style trace)
   ├── catalog and order domain
   ├── governance gateway
   ├── simulated payment rail
   └── MCP JSON-RPC adapter
   │
   ▼
In-memory domain store
   ├── normalized catalog
   ├── orders and cart lines
   ├── single-use authorizations
   └── hash-chained audit entries
```

## Request flow

1. The client sends a cart to `POST /api/orders`.
2. The store validates item IDs, quantities, stock, and server-side prices. Tax and totals are calculated in paise.
3. `POST /api/orders/:id/authorize` invokes the governance gateway with an explanatory reason.
4. The gateway returns one of three decisions:
   - `approved`: issue a single-use token;
   - `needs_human_confirmation`: wait for a supervisor;
   - `denied`: stop because the hard ceiling was crossed.
5. `POST /api/payments/link` checks the token, order state, amount, expiry, and single-use flag before consuming it.
6. The client explicitly simulates a payment result. A paid order decrements demo stock and appends a capture event.
7. Every transition appends a new audit entry; previous entries are never mutated.

## Agent boundary

`server/src/agent.ts` is a deterministic router, not a hidden LLM call. It makes the demo reproducible and lets tests assert behavior. The returned trace is intentionally visible in the UI. Replacing it with an LLM should preserve the same tool boundary: the model may propose an action, but the store and governance gateway remain the authority.

## MCP boundary

The MCP HTTP adapter exposes a small set of tools: catalog search, order creation, preauthorization, payment-link creation, and audit retrieval. JSON-RPC errors and tool-level errors are kept distinct. No tool bypasses the domain store.

## Data boundary

The current store is in memory for easy setup and tests. A production implementation should move the same domain operations into a transactional database, with optimistic concurrency or row locks around authorization consumption and payment state transitions.
