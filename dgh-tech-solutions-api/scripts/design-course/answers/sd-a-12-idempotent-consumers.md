# Idempotent consumers: model answer

## 1. Clarify the problem and scope

**What we are designing:** the consumers that handle shipping and refund messages from a queue. The queue delivers each message **at least once**, so after a crash some messages arrive twice. Customers got two shipping emails and some refunds were paid twice. We need each message to have its effect **once**, even when it is delivered more than once.

**Users and main use cases**

- Services publish jobs (send a shipping email, pay a refund).
- Workers process them; customers get one email and one refund.

**Facts from the question:** 1,000 messages (writes)/s, p99 of 100 ms or less.

**Assumptions**

- Every message has a unique `message_id` assigned by the publisher *(assumption)*.
- The queue redelivers unacknowledged messages for up to 7 days *(assumption)*.
- The refund provider supports idempotency keys (most payment providers do) *(assumption)*.

**Out of scope:** the refund decision itself (who is eligible).

## 2. Define requirements

**Functional requirements**

1. Accept jobs and queue them.
2. Process each job: record it, update the database, call the refund provider when needed.
3. A message delivered twice has the same effect as once.
4. A refund retried after a timeout is never paid twice.

**Non-functional requirements**

- **Scale:** 1,000 messages/s *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept a job *(from the question)*.
- **Correctness:** duplicates never cause a second email or payment *(from the scenario)*.
- **Durability:** an accepted job is never lost *(assumption)*.
- **Availability:** a worker crash delays jobs but doesn't lose or double them *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Workers | 1,000 ÷ (25 × 50 jobs/s) | 80% | 25 workers drain 1,250/s. |
| Queue | 1,000 ÷ 5,000 | 20% | One partition is enough. |
| Database writes | 1,000 ÷ 1,000 writes/s on the primary | 100% (busy) | At its limit. See section 9: batch, or plan a bigger primary. |
| Processed-ids table | 1,000 × 86,400 × 7 days | ≈ 600 million rows (≈ 30 GB) | Keep 7 days (longer than redelivery), then delete in daily partitions. |
| Refund provider | 1,000 ÷ 5,000 | 20% | Within its limit. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept a job | LB 2 + app 20 + enqueue 5 | 27 ms, under 100 ms |

Processing happens in the background, off the user's path.

**What this tells us:** delivery is at least once, so duplicates are certain, not rare: every worker crash between doing the work and acknowledging it produces one. Recording each processed message id costs one database write, and at 1,000 messages a second that puts the primary at 100%. Deduplication is correct but not free; the database needs batching or a bigger primary. Keeping ids 7 days costs about 30 GB.

## 4. Identify the main flows

1. **Request a refund or email.** The app queues a message with a unique `message_id` and returns 202.
2. **Process.** A worker inserts the message id into `processed_messages` and makes the database change in one transaction; then calls the refund provider with the message id as idempotency key.
3. **Acknowledge** the message once done.

**Edge cases**

- **Message delivered twice:** the unique key makes the second insert fail; the worker acknowledges and stops.
- **Crash after the transaction, before the refund call:** the redelivered message finds the refund `pending` and calls again with the same key; the provider pays once.
- **Refund call times out:** retry with the same key.
- **Message older than the provider's key window:** reconciled by checking the provider's refund list first.

## 5. Define APIs or system interfaces

```
POST /refunds
{ "orderId": "o-551", "amountCents": 2599, "reason": "damaged" }
202 { "messageId": "m-7c1e…" }

Queue message:
{ "messageId": "m-7c1e…", "type": "refund", "orderId": "o-551", "amountCents": 2599 }

Worker → refund provider:
POST /v1/refunds
Idempotency-Key: m-7c1e…
{ "charge": "ch_88…", "amount": 2599 }
200 { "refundId": "re_31…" }         (the same answer for a repeat with the same key)
```

## 6. Define the data model

```sql
processed_messages (
  message_id    text PRIMARY KEY,      -- the unique constraint does the deduplication
  processed_at  timestamptz NOT NULL,
  result        jsonb                  -- e.g. the provider's refundId
)  PARTITION BY RANGE (processed_at);  -- drop a day at a time after 7 days

refunds (id, order_id, amount_cents, status, provider_refund_id, message_id UNIQUE)
```

**Access patterns**

- Process: in one transaction, `INSERT INTO processed_messages (message_id)` and insert the refund as `pending`; a unique violation means "already done".
- Provider call: `POST` with `Idempotency-Key: message_id`; then `UPDATE refunds SET status, provider_refund_id`.
- Clean-up: drop `processed_messages` partitions older than 7 days.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** accept shipping and refund jobs and assign each a `message_id`.
- **Queue:** delivers each message at least once and redelivers after a crash.
- **Workers × 25:** record the message as processed in the same transaction as the change, then call the provider.
- **SQL database (primary + failover replica):** `processed_messages`, whose unique key does the deduplication, plus the refunds.
- **Refund provider:** pays refunds; its idempotency key stops a repeated call from paying twice.

**Accept:** Client → Load balancer → App → **Queue**. The app assigns `message_id` and returns 202.

**Process (worker):**

1. Take a message.
2. In **one database transaction**: insert into `processed_messages` and make the change (for example insert the refund row as `pending`). If the insert hits the unique constraint, the message was already processed: acknowledge it and stop.
3. Call the refund provider with `Idempotency-Key: message_id`.
4. Save the provider's result and acknowledge the message.

## 8. Deep-dive into the hardest parts

**Why can't the queue guarantee exactly-once delivery?** A worker processes a message, then sends the acknowledgement. If it crashes after the work but before the ack (or the ack is lost in the network), the queue can't tell whether the work happened. Its only safe choice is to deliver again. So delivery is **at least once**; the **effect** becomes exactly once only when processing is **idempotent** (a repeat changes nothing).

**In what order: record "processed" or do the work first?**

- *Work first, then record:* a crash between them repeats the work. Unsafe.
- *Record first, then work, in separate steps:* a crash between them skips the work forever. Unsafe.
- *Record and change in the same transaction:* both commit or neither does. This covers everything inside our database.

The external refund call can't join our transaction, so we make it idempotent on the provider's side: the same `message_id` as the key means a repeated call returns the first result instead of paying again. If the worker crashes after the transaction but before the call, the redelivered message finds the record; the worker sees the refund is still `pending` and makes the call again, safely, with the same key.

**Alternatives:** dedupe in a cache with a TTL (fast, but a cache can lose keys); rely on business keys only (one refund per order) where the domain allows it.

**Alternative considered:** keep processed ids in a cache with a TTL. It is fast and takes load off the database, but a cache can lose keys (a restart, an eviction), and losing one means paying a refund twice. For money, the deduplication record belongs in the same transaction as the change.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Unique constraint in the database:** simple and exact, but every message costs a database write. The primary is at 100% on the canvas. Options: batch several messages per transaction, keep the processed-ids table on a separate database, or move to a larger primary.
- **Idempotency keys:** depend on the provider supporting them and keeping keys long enough (often 24 hours; retries must happen within that window).
- **Keeping ids 7 days:** storage (≈ 30 GB) in exchange for catching late redeliveries.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Worker crashes before commit | Job delayed | Redelivered; processed normally. |
| Worker crashes after commit, before ack | Nothing | Redelivered; unique constraint skips it. |
| Refund call times out | Refund pending a little longer | Retry with the same key; the provider pays once. |
| Database primary fails | Jobs wait in the queue | Failover to the replica; workers resume. |
| Provider down | Refunds delayed | Retries with backoff; messages wait in the queue. |

**Availability:** no availability number is given; the requirement is that a crash delays jobs but never loses or doubles them. Jobs wait safely in the queue while workers or the database are down, and the primary fails over to its replica. The provider being down only delays refunds, which are retried with backoff.

**Security, privacy and abuse protections**

- **Refund requests need an authorized user** and a limit per order (never more than was paid).
- **The provider's key** is only on the workers.
- **Every refund is logged** for audit and fraud review.

## 10. Cover operations and validate the design

**What to watch**

- Duplicates skipped per minute (a spike means crashes or redelivery problems).
- Refunds stuck in `pending`.
- Queue age.
- Database write load (100% today) and provider errors.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Accept jobs | App → queue, 202. |
| Effect once per message | `processed_messages` unique key in the same transaction as the change. |
| Refund paid once | `Idempotency-Key: message_id` on Worker → Refund provider. |
| 1,000 messages/s | Queue 20%, workers 80%, provider 20%; database 100% (needs headroom). |
| p99 ≤ 100 ms | Canvas estimate: 27 ms to accept. |

**Summary:** accept that delivery is at least once and make processing idempotent: a unique processed-message record committed with the change, and an idempotency key on every external call.

**Next improvement:** relieve the database (batching or a larger primary) so it runs below 80%.

**Limitations:** the database is at its write limit.

**If requirements grow:** batch processed-id inserts, move them to a separate store, and partition the queue.
