# Delivering webhooks: model answer

## 1. Clarify the problem and scope

**What we are designing:** webhook delivery for a platform. When something happens (a payment succeeds, an order ships), we send an HTTP POST to the customer's server. Some customer endpoints are slow or down for hours, and when we retry, some customers process the same event twice.

**Users and main use cases**

- Internal services publish events.
- Customers' servers receive each event and act on it.
- Customers replay events they missed.

**Facts from the question:** 2,000 events/s to deliver, p99 of 100 ms or less to accept an event, each worker delivers 100/s.

**Assumptions**

- Customer endpoints respond in about 500 ms and are up 95% of the time *(assumption; set on the canvas)*.
- We keep retrying for 3 days *(assumption, a common choice)*.
- Events are kept for 30 days for replay *(assumption)*.

**Out of scope:** the customer-facing UI for configuring endpoints (beyond what replay needs).

## 2. Define requirements

**Functional requirements**

1. Accept events from internal services quickly.
2. Deliver each event to each subscribed endpoint, retrying failures.
3. Let receivers detect duplicates (an event id).
4. Let receivers verify the webhook came from us (a signature).
5. Keep exhausted events in a dead-letter queue, and let customers replay missed events.

**Non-functional requirements**

- **Scale:** 2,000 deliveries/s *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept an event *(from the question)*; delivery typically within seconds.
- **Isolation:** one slow or dead customer endpoint must not delay others *(implied by the question)*.
- **Delivery:** at-least-once; receivers deduplicate by event id *(from the task)*.
- **Security:** signed payloads, HTTPS only, timestamp in the signature to stop replays *(assumption)*.
- **Durability:** an accepted event is stored until delivered or for 30 days *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Workers | 2,000 ÷ (25 × 100) | 80% | 25 workers drain 2,500/s. |
| Requests in flight | 2,000/s × 0.5 s | ≈ 1,000 | Each worker keeps about 40 deliveries in flight (asynchronous HTTP). |
| Queue | 2,000 ÷ 5,000 | 40% | One partition (more if we split per customer, section 8). |
| App servers | 2,000 ÷ 4,000 | 50% | Four instances. |
| Retry traffic | 5% of endpoints down × 2,000 | ≈ 100/s failing at first | Backoff and circuit breakers keep retries from multiplying. |
| Events kept 30 days | 2,000 × 86,400 × 30 × 1 kB | ≈ 5 TB | Store in a log or object storage, not the hot database. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept event | 2 + 20 + 5 (enqueue) | 27 ms, under 100 ms |

**What this tells us:** the platform accepts events fast (about 27 ms), but delivery is slow and unreliable because it depends on customer servers. About 1,000 requests are in flight at once and the workers run at 80%, so a few slow or dead endpoints could take over the worker pool. That's why the design needs per-endpoint circuit breakers and backoff, not just more workers. Keeping 30 days of events (about 5 TB) makes replay possible.

## 4. Identify the main flows

1. **An internal event happens.** The service publishes it; we store it and queue one delivery per subscribed endpoint.
2. **Deliver.** A worker signs the payload and POSTs it with the event id; a 2xx response marks it delivered.
3. **Retry.** Failures are retried with growing delays for up to a day or so; then the delivery goes to the dead-letter queue.
4. **Replay.** Customers can ask to resend events from a time range.

**Edge cases**

- **The receiver processes it but our request times out:** we retry, so the receiver sees the event twice; the event id lets them ignore it.
- **One endpoint down for hours:** its deliveries wait in its own queue so other customers aren't delayed.
- **Endpoint very slow:** a short timeout (for example 10 s) frees the worker.
- **Order of events:** not guaranteed; each event includes a timestamp and the object's version.

## 5. Define APIs or system interfaces

**What the customer receives:**

```
POST https://customer.example/webhooks
Content-Type: application/json
Webhook-Id: evt_01JF3K9W…              (the idempotency key)
Webhook-Timestamp: 1765461802
Webhook-Signature: v1=3f9a…            (HMAC-SHA256 of id.timestamp.body with the customer's secret)

{ "id": "evt_01JF3K9W…", "type": "payment.succeeded", "createdAt": "…", "data": { ... } }
```

The receiver returns any `2xx` to acknowledge. `4xx/5xx`, a timeout (10 s) or a connection error count as failure and are retried. `410 Gone` means "stop sending to this endpoint".

**Replay API (for customers):**

```
GET  /webhook-events?since=2026-12-10T00:00Z&status=failed   → 200 { events: [...], nextCursor }
POST /webhook-events/{id}/redeliver                            → 202
```

**Internal publish:** `POST /internal/events { type, customerId, data }` → `202 { eventId }`.

## 6. Define the data model

```
endpoints(id PK, customer_id, url, secret, status, failing_since NULL)
events(id PK, customer_id, type, payload, created_at)             -- kept 30 days
deliveries(event_id, endpoint_id, attempts, status, next_attempt_at, last_error,
           PRIMARY KEY (event_id, endpoint_id))
```

`status` is one of `pending`, `delivered`, `retrying` or `dead`.

**Access patterns**

- Accept an event: `INSERT INTO events`, then one `deliveries` row (`pending`) and one queue job per subscribed endpoint.
- Worker: read the event and the endpoint's `url` and `secret`, POST, then `UPDATE deliveries SET status, attempts, next_attempt_at, last_error WHERE event_id = ? AND endpoint_id = ?`.
- Replay: `deliveries WHERE endpoint_id = ? AND status <> 'delivered' AND created_at > ?`, re-enqueued.
- Customer dashboard: recent deliveries for an endpoint, newest first.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 4:** accept events from internal services, store them and enqueue deliveries.
- **Queue (with a dead-letter queue):** buffers delivery jobs and holds retries until their time; deliveries that run out of retries go to the dead-letter queue.
- **Workers × 25:** sign each payload, POST it with a 10 s timeout, and apply backoff and the circuit breaker per endpoint.
- **Database:** endpoints, events (30 days) and the status of every delivery.
- **Customer endpoints:** outside our control; they verify the signature and use the event id to skip duplicates.

Internal services → Load balancer → 4 App servers → **Queue** (with a dead-letter queue) → 25 **Workers** → Customer endpoints. The worker → endpoint connection has **retries with backoff**, a **circuit breaker** and an **idempotency key** (the event id).

**Delivery flow**

1. The app stores the event, puts a delivery job per endpoint on the queue, and returns `202`.
2. A worker signs the payload and POSTs it with a 10 s timeout.
3. `2xx` → mark delivered.
4. Failure → schedule a retry with exponential backoff and jitter: 1 min, 5 min, 30 min, 2 h, 6 h… for up to 3 days.
5. Out of retries → dead-letter queue; email the customer; the event stays available for replay.

## 8. Deep-dive into the hardest parts

**One dead endpoint must not slow everyone.** If a customer's endpoint hangs for 10 s on every call, workers spend their time waiting on it. Protections:

- **Timeouts** (10 s) and asynchronous HTTP, so a slow call holds a connection but not a whole worker.
- **Circuit breaker per endpoint:** after, say, 20 consecutive failures, stop calling that endpoint for a while ("open"), and send one trial request every few minutes ("half-open"). Its events wait in retry storage instead of using worker capacity.
- **Per-customer fairness:** limit each endpoint's share of in-flight requests, or give large customers their own partitions, so a backlog for one customer doesn't sit in front of others.

**How long to retry, and how to replay?** Retry for about 3 days with growing gaps. That covers a weekend outage without hammering anyone. After that, the event is "dead" but still stored for 30 days. Customers can list failed events since a time and redeliver them, or fetch them with the events API directly. This also covers receivers who lost data on their side.

**Duplicates and verification.**

- **Duplicates:** at-least-once delivery means a receiver may get an event twice (for example our request succeeded but the response was lost). The `Webhook-Id` lets them store processed ids and skip repeats. We document this clearly.
- **Verification:** the receiver recomputes the HMAC of `id.timestamp.body` with the shared secret and compares it in constant time. It rejects timestamps older than 5 minutes, so a captured request can't be replayed later. Secrets can be rotated with two valid at once.

**Alternative considered:** deliver directly from the app server during the original request. It is simple, but one slow customer endpoint holds up the internal service that raised the event, and a failure is simply lost because nothing remembers to retry.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **At-least-once:** no lost events; receivers must deduplicate. Exactly-once across two companies' systems isn't possible.
- **Long retries:** recover from long outages, but keep more state and can deliver events out of order. Include `createdAt` so receivers can ignore older updates.
- **Circuit breakers:** protect workers, but delay delivery to an endpoint that has recovered until the next trial request.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Customer endpoint down for hours | Their events wait | Backoff retries + circuit breaker; delivered when it recovers; replay afterwards. |
| Response lost after success | Receiver gets a duplicate | `Webhook-Id` deduplication. |
| Worker crash | Nothing | Job redelivered. |
| Retries exhausted | Event marked dead; customer emailed | Dead-letter queue; replay API. |
| Queue backlog after an outage | Delivery delays | Workers at 80% have 500/s spare to catch up; autoscale. |

**Availability:** the question sets no availability target. Accepting events depends on the app servers, the queue and the database; delivery can fall behind without losing anything, because events stay in the database and the queue. The database is the single point of failure; a replica with failover is the next step. A customer endpoint being down only affects that customer, thanks to the circuit breaker.

**Security, privacy and abuse protections**

- **HMAC signature with a per-customer secret** and a timestamp, so receivers can verify us and reject replays.
- **Block private addresses** (localhost, internal IPs) as endpoints, to stop requests into our own network (SSRF).
- **HTTPS only;** secrets can be rotated with an overlap period.

## 10. Cover operations and validate the design

**What to watch**

- Delivery success rate per endpoint, and open circuit breakers.
- Queue depth and oldest job age; per-customer backlog.
- Retries per event and dead-letter count.
- p99 accept time (alert above 100 ms).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Accept quickly | Enqueue and `202`. |
| Deliver with retries | Workers, backoff for 3 days. |
| Detect duplicates | `Webhook-Id` = event id. |
| Verify sender | HMAC signature with timestamp. |
| Dead-letter and replay | DLQ + 30-day events API + redeliver. |
| Slow endpoints don't hurt others | Timeouts, per-endpoint circuit breaker, fairness. |
| 2,000/s, backlog drains | 25 workers × 100 = 2,500/s. |
| p99 ≤ 100 ms (accept) | Canvas estimate: about 27 ms. |

**Summary:** queue every delivery, send signed requests from workers with backoff and per-endpoint circuit breakers, include the event id for deduplication, and keep events for replay.

**Next improvement:** per-customer queues for fairness, autoscaling on backlog, and a dashboard where customers see their delivery history.

**Limitations:** delivery is at least once, not in order.

**If requirements grow:** per-customer queues and rate limits, a delivery log in the dashboard, and more workers.
