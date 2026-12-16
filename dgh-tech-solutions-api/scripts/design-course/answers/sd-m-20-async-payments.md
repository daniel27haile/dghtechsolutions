# Asynchronous payments with a visible status: model answer

## 1. Clarify the problem and scope

**What we are designing:** a payment flow where the provider takes up to 3 seconds. Today users stare at a spinner, and when the page times out they pay again.

**Users and main use cases**

- A user pays and immediately sees "processing".
- They see the final result (succeeded or failed) a few seconds later.

**Facts from the question:** 200 payment requests/s, 2,000 status reads/s, p99 of 150 ms or less, provider up to 3 seconds.

**Assumptions**

- The provider supports idempotency keys and a "look up payment by key" API *(assumption; major providers do)*.
- Clients poll the status every 1–2 seconds (or receive a push) *(assumption)*.
- Each worker handles about 50 payments/s with many calls in flight *(the canvas's default)*.

**Out of scope:** refunds, disputes, storing card details (the provider holds them; we store a token).

## 2. Define requirements

**Functional requirements**

1. Create a payment and respond at once with its id and `pending` status.
2. Charge through the provider in the background.
3. Show the payment's status.
4. Never charge twice for one payment, even with retries or crashes.
5. Detect payments the provider completed but we didn't record.

**Non-functional requirements**

- **Scale:** 200 writes/s and 2,000 reads/s *(from the question)*.
- **Latency:** p99 of 150 ms or less for creating and reading payments *(from the question)*.
- **Correctness:** exactly one charge per payment, as seen by the customer *(from the question)*.
- **Durability:** a created payment is never lost *(assumption)*.
- **Security:** card data goes only to the provider; status is visible only to the payer *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Provider calls in flight | 200/s × 3 s | ≈ 600 | Workers call asynchronously (about 50 per worker in flight). |
| Workers | 200 ÷ (12 × 50) | ≈ 33% | Twelve workers: lots of room for retries and catch-up. |
| Provider | 200 ÷ 1,000 | 20% | Within its limit. |
| Database | 2,000 ÷ (3 × 3,000) + (200 + 200 results) ÷ 1,000 | 22% + 40% ≈ 62% | Primary + two read replicas. |
| Status polls | 200 payments/s × ~3 s × 1 poll/s | ≈ 600/s of the 2,000 reads | The rest is history and receipts. |
| App servers | 2,200 ÷ 3,000 | ≈ 73% | Three instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Create payment | 2 + 20 + 10 + 5 (enqueue) | 37 ms, under 150 ms |
| Read status | 2 + 20 + 10 | 32 ms |
| Old design | … + provider up to 3,000 ms | 3,000 ms+ and timeouts |

**What this tells us:** the slow part is the provider (up to 3 s), not our own system. Keeping 600 provider calls in flight inside web requests is what causes timeouts and double payments. Moving the call to workers makes creating a payment about 37 ms. The database is the busiest part at about 62%, and status polling (about 600 reads/s) is easily absorbed by the replicas.

## 4. Identify the main flows

1. **Pay.** The app creates the payment as `pending` with the client's idempotency key, queues it, and returns 202 with the payment id.
2. **Charge.** A worker calls the provider with the payment id as idempotency key and records the result.
3. **Show status.** The page polls the payment (or gets a push) until it is `succeeded` or `failed`.
4. **Reconcile.** A daily job compares the provider's records with ours and fixes any payment we missed.

**Edge cases**

- **The user presses Pay again** after a timeout: the same client key returns the existing payment.
- **The provider charged but our worker crashed before saving:** the retry uses the same key, so the provider returns the original charge; reconciliation catches anything left.
- **Provider down:** payments stay pending and are retried; the page says "processing".
- **Card declined:** `failed` with the reason; the user can try another card (a new payment).

## 5. Define APIs or system interfaces

```
POST /payments
Idempotency-Key: 2c7e…            (created by the page once per checkout)
{ orderId, amount, currency, paymentMethodToken }
202 { paymentId: "pay_771", status: "pending" }
400 invalid amount; 409 order already paid

GET /payments/pay_771
200 { paymentId: "pay_771", status: "succeeded", providerRef: "ch_9f…", updatedAt }
```

Repeating `POST` with the same `Idempotency-Key` returns the same payment. Paying again after a timeout no longer creates a second payment.

**Worker → provider:** `POST /charges` with `Idempotency-Key: pay_771`; retries 2, with exponential backoff.

## 6. Define the data model

```
payments(
  id               text PRIMARY KEY,
  order_id         bigint NOT NULL,
  idempotency_key  text NOT NULL UNIQUE,
  amount           numeric(10,2) NOT NULL,
  currency         char(3) NOT NULL,
  status           text NOT NULL,     -- pending | processing | succeeded | failed | needs_review
  provider_ref     text NULL,
  attempts         int NOT NULL DEFAULT 0,
  created_at, updated_at
)
UNIQUE INDEX one_success_per_order ON payments (order_id) WHERE status = 'succeeded'
```

**Access patterns**

- Create: `INSERT INTO payments (status = 'pending')`; a repeated `idempotency_key` hits the UNIQUE index and the existing payment is returned instead.
- Worker claim: `UPDATE payments SET status = 'processing' WHERE id = ? AND status = 'pending'`; 0 rows means another worker already has it.
- Result: `UPDATE payments SET status = 'succeeded', provider_ref = ?` (the partial unique index allows one success per order), or `failed` with the reason.
- Status poll: `payments WHERE id = ?` from a read replica.
- Reconciliation: `payments WHERE status = 'processing' AND updated_at < now() - interval '5 minutes'`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 3:** record the payment as pending, enqueue it and return `202` in about 37 ms.
- **SQL database (primary + two read replicas):** the payments and their state machine; replicas serve status polls.
- **Queue:** hands payments to workers and keeps them safe if a worker crashes.
- **Workers × 12:** call the provider with the payment id as the idempotency key, retry with backoff and save the result.
- **Payment provider:** charges the card; outside our control and up to 3 s per call.

- **Fast path:** Client → Load balancer → App servers → Database (`pending`) → Queue; respond `202`.
- **Slow path:** Queue → Workers → Payment provider (idempotency key, retries, backoff) → Database (result).
- **Status:** the page polls `GET /payments/{id}` (served by read replicas), or gets a push when the status changes.

**Worker flow**

1. Conditionally move `pending → processing`; skip if it's already past that.
2. Call the provider with `Idempotency-Key: {paymentId}`.
3. Save `succeeded` + `provider_ref`, or `failed` + reason.
4. On timeout or 5xx: retry with backoff. The idempotency key makes the retry safe.

## 8. Deep-dive into the hardest parts

**Which states, and which transitions?**

```
pending → processing → succeeded
                     → failed
                     → needs_review   (retries exhausted, outcome unknown)
needs_review → succeeded | failed      (after reconciliation)
```

- Only these transitions are allowed. Every update is conditional: `UPDATE payments SET status = 'succeeded' WHERE id = ? AND status = 'processing'`. A duplicate or late message can't move a payment backwards (for example from `succeeded` to `failed`).
- `succeeded` and `failed` are final.
- The customer sees "Processing…", "Paid", "Payment failed: try another card", or "We're confirming your payment" (`needs_review`).

**The provider charged the card but the worker crashed before saving.** The payment sits in `processing` while the customer was actually charged. Three ways we find out:

1. **Redelivery:** the queue redelivers the unacknowledged message; the worker calls the provider again with the **same idempotency key**. The provider returns the original successful charge instead of charging again, and we save it.
2. **Provider webhooks:** the provider calls us when a charge succeeds. We match it by key and update the status.
3. **Reconciliation job:** every few minutes, find payments in `processing` for more than 5 minutes and ask the provider "what happened to key `pay_771`?". Daily, compare the provider's settlement report with our table.

Together these guarantee the stuck payment is resolved without a second charge.

**Alternative considered:** keep the synchronous call but raise the page timeout to 10 seconds. Users still stare at a spinner, every in-flight call ties up a server connection, and a user who gives up and pays again still creates a second charge, because nothing makes the request idempotent.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async:** fast responses and no timeout-driven double payments, but the UI must handle a status that changes later.
- **Polling:** simple; costs about 600 reads/s, which replicas absorb. Push (WebSocket or server-sent events) would cut that.
- **Read replicas for status:** spread reads, but a just-updated status might lag by a moment. The page keeps polling, so it catches up.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Provider timeout | "Processing" a bit longer | Retry with the same key. |
| Provider down | Payments stay processing | Retries, then `needs_review`; reconciliation; customer told "confirming". |
| Worker crash after charge | Nothing visible | Redelivery + same key; webhooks; reconciliation. |
| User clicks pay twice | One payment | `Idempotency-Key` UNIQUE + one success per order. |
| Primary database down | New payments fail; status reads continue from replicas | Single point of failure for writes; next step: failover. |

**Availability:** the question sets no availability target. While the provider is down, payments wait in `processing` and are retried, so nothing is lost. Status reads keep working from the replicas if the primary fails, but new payments can't be created: the primary is the single point of failure for writes, and failover is the next step.

**Security, privacy and abuse protections**

- **No card numbers stored;** the provider's tokens are used.
- **Amounts and currency set by the server.**
- **Fraud and velocity checks,** and webhooks from the provider verified by signature.

## 10. Cover operations and validate the design

**What to watch**

- Payments by status and age (alert on `processing` older than 5 minutes).
- Provider latency, error and timeout rates; retries.
- `needs_review` count and reconciliation mismatches (alert above 0).
- Duplicate-key hits.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Create and respond at once | Save `pending`, enqueue, `202`. |
| Charge in the background | Workers call the provider. |
| Show status | `GET /payments/{id}` from replicas; polling or push. |
| Never charge twice | Request idempotency key + provider idempotency key + state machine. |
| Detect unrecorded charges | Redelivery, webhooks, reconciliation. |
| 2,000 reads/s, 200 writes/s | DB 62%, app 73%, workers 33%, provider 20%. |
| p99 ≤ 150 ms | Canvas estimates: 37 ms create, 32 ms status. |

**Summary:** record the payment as pending and respond; workers charge with an idempotency key under a strict state machine, and webhooks and reconciliation catch anything a crash left behind.

**Next improvement:** push status updates instead of polling, and database failover for writes.

**Limitations:** users wait a few seconds for the final status.

**If requirements grow:** provider webhooks instead of polling, several providers with routing, and partitioned queues.
