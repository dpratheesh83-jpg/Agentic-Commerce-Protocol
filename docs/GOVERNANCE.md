# Governance and audit model

## Policy states

| State | Meaning | Next action |
| --- | --- | --- |
| `approved` | Amount and reason passed autonomous policy | Consume token to create a test link |
| `needs_human_confirmation` | Amount exceeds autonomous threshold | Human approve or reject |
| `denied` | Amount exceeds hard ceiling | No payment action |

The default thresholds are ₹35,000 for autonomous approval and ₹50,000 as an absolute per-transaction ceiling. Tax is included when the order total is checked.

## Token rules

- A token is bound to one order and one exact amount.
- It expires after 30 minutes by default.
- Creating a payment link consumes it atomically within the in-memory store.
- Reusing, guessing, or substituting a token is rejected.
- A payment cannot be simulated before a payment link exists.

## Hash chain

Each audit entry contains `previousHash`. The first entry points to `GENESIS`; later entries point to the preceding entry's SHA-256 hash. The verification endpoint reconstructs each entry in a stable field order and checks both the hash and sequence.

This is tamper-evident application-level design, not a substitute for a blockchain or an externally anchored ledger. In a production system, the ledger should be durable and access-controlled.

## Deliberate demo cases

- **Nova Pro Headphones**: ordinary autonomous purchase.
- **Studio Camera Kit**: human step-up approval.
- **Studio Lighting Ceiling**: hard-ceiling denial.
- **Simulate failure**: a failed test payment with a structured failure reason; no funds are captured.
