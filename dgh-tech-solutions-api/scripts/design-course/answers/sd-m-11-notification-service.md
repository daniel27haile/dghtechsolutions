# A notification service that drains a backlog: model answer

## 1. Clarify the problem and scope

**What we are designing:** the company-wide service that sends push and email messages for other teams: up to 4,000 a second at peak, and marketing campaigns can add big backlogs. Today the queue grows all evening.

**Users and main use cases**

- Internal services request a notification (password reset, order shipped, campaign message).
- The service delivers it through push and email providers, retrying failures.

**Facts from the question:** 4,000 notification requests/s at peak, p99 of 100 ms or less for accepting a request, and each worker sends 200 messages/s.

**Assumptions**

- The providers accept up to 10,000 sends/s and take about 300 ms per send *(assumption; set on the canvas)*.
- Transactional messages (password resets, security alerts) must arrive within seconds; campaigns can take minutes *(assumption)*.
- About 1% of sends fail temporarily *(assumption)*.

**Out of scope:** user preference storage (see the preferences exercise), message templates, in-app notifications.

## 2. Define requirements

**Functional requirements**

1. Accept a notification request and return quickly.
2. Deliver it by push or email, retrying temporary failures.
3. Move messages that keep failing to a **dead-letter queue** (a separate queue for messages that couldn't be processed, kept for inspection).
4. Remove device tokens that no longer exist.

**Non-functional requirements**

- **Scale:** 4,000 requests/s at peak, plus campaign bursts *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept a request *(from the question)*.
- **Throughput:** the backlog must drain, not grow *(from the task)*.
- **Priority:** campaigns never delay transactional messages *(from the question)*.
- **Delivery:** at-least-once with duplicate protection; a lost password-reset email is worse than a rare duplicate *(assumption)*.
- **Security:** only internal services with credentials can send *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Workers needed | 4,000 ÷ 200 per worker | 20 minimum | |
| Workers chosen | 25 × 200 = 5,000/s | 80% busy | Drains 1,000/s faster than peak arrival. |
| Concurrent sends per worker | 200/s × 0.3 s | ≈ 60 in flight | Each worker sends asynchronously, not one at a time. |
| Queue | 4,000 ÷ (2 partitions × 5,000) | 40% | Two partitions. |
| Providers | 4,000 ÷ 10,000 | 40% | Within their limit. |
| App servers | 4,000 ÷ 5,000 | 80% | Five instances. |
| Draining a 1-million campaign backlog | 1,000,000 ÷ (5,000 − 4,000 arriving) | ≈ 17 minutes at peak | Faster off-peak; more workers if campaigns must finish sooner. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept a request | 2 + 20 + 5 (enqueue) | 27 ms, under 100 ms |

Delivery time is separate: queue wait + about 300 ms per send.

**What this tells us:** to keep up at peak, the workers need at least 20; 25 run at 80% and can send 5,000/s, so a backlog shrinks by 1,000/s even at peak (a 1-million campaign clears in about 17 minutes). The queue and the providers are at 40%. The other problem is not capacity but priority: campaigns must not delay password resets.

## 4. Identify the main flows

1. **A team requests a notification.** The API validates it and puts it on the queue; it returns 202 at once.
2. **Deliver.** Workers take messages and call the push or email provider; temporary failures are retried with backoff.
3. **Give up.** After the last retry, the message moves to the dead-letter queue for inspection.
4. **Clean up tokens.** When the push provider says a device token no longer exists, the worker removes it.

**Edge cases**

- **Campaign burst:** marketing sends many messages at once; they go to a lower-priority queue so password resets aren't delayed.
- **Duplicate requests:** each notification has an id; workers skip ids already sent.
- **Provider rate limits:** workers slow down when they get 429s.
- **User opted out:** preferences are checked before sending.

## 5. Define APIs or system interfaces

```
POST /notifications
Idempotency-Key: order-7781-shipped
{ "userId": 81, "channel": "push", "template": "order_shipped", "data": { ... },
  "priority": "transactional" }
202 { "notificationId": "n_9f2…" }
400 unknown template; 401 unknown caller; 429 caller over its quota
```

`202 Accepted` means "queued", not "delivered". Campaign tools send `"priority": "bulk"`.

**Queue message:** `{ notificationId, userId, channel, template, data, attempts }`.

## 6. Define the data model

```
notifications(id PK, idempotency_key UNIQUE, user_id, channel, priority,
              status, attempts, last_error, created_at, sent_at)
devices(id PK, user_id, push_token UNIQUE, platform, active boolean, last_seen_at)
```

- `idempotency_key UNIQUE` stops a caller's retry from creating a second notification.
- Status values: `queued → sending → sent | failed | dead_lettered`.

**Access patterns**

- Accept: `INSERT` into `notifications`; the unique `idempotency_key` turns a caller's retry into "already accepted".
- Send: a worker reads the user's active `devices` (push) or email, sends, then updates `status`, `attempts` and `sent_at` by `id`.
- A provider says a token is invalid: set `devices.active = false` for that `push_token`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 5:** accept requests from other teams, check them, record them and queue them.
- **Queue (2 partitions + dead-letter queue):** a high-priority lane for transactional messages and a low-priority lane for campaigns; messages that keep failing go to the dead-letter queue.
- **Workers × 25:** send through the providers with about 60 sends in flight each, retrying with backoff.
- **Push & email providers:** deliver the messages.
- **SQL database:** notification records, device tokens and status.

Client (internal services) → Load balancer → 5 App servers → **Queue** (2 partitions, with a dead-letter queue) → 25 Workers → Push & email providers.

**Flow**

1. The app validates the request, records it, puts it on the queue and returns `202`.
2. A worker takes the message, renders the template, and sends it.
3. **Success:** mark it sent and acknowledge.
4. **Temporary failure** (timeout, 5xx, rate limited by the provider): retry with **exponential backoff** (waits of 1 s, 4 s, 16 s… plus random jitter).
5. **After 5 attempts, or a permanent error:** move it to the dead-letter queue and mark it `dead_lettered`.

## 8. Deep-dive into the hardest parts

**Keeping campaigns from delaying password resets.** With one queue, a million campaign messages sit in front of a password reset: about 17 minutes of waiting. Fixes:

- **Separate queues (or partitions) per priority:** `transactional` and `bulk`.
- **Dedicated workers:** some workers only read the transactional queue; others read bulk. Or every worker always checks transactional first.
- **Rate-limit bulk** so campaigns never use more than, say, 70% of provider capacity, leaving room for transactional traffic.

The canvas models one queue; in production the transactional queue is small and drains in seconds regardless of campaign size.

**A device that no longer exists.** Push providers reply with a permanent error ("unregistered token") when an app was uninstalled. Retrying is pointless:

- Treat it as **permanent**: don't retry, don't dead-letter.
- Mark `devices.active = false` so we stop sending to it.
- The same applies to email hard bounces: mark the address undeliverable.

The dead-letter queue is for *unexpected* failures (bad template data, a bug) that someone needs to look at, not for normal permanent errors.

**Duplicates.** If a worker sends and crashes before acknowledging, the message is redelivered and sent again. Use the `notificationId` as the provider's idempotency key where supported, and check `status = sent` before sending. This is at-least-once with duplicate checks: duplicates become rare but not impossible.

**Alternative considered:** one shared queue and simply more workers. It would drain campaigns faster, but a password reset arriving behind a million campaign messages would still wait for all of them. Separate priority lanes guarantee transactional messages go first.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async (202):** callers are fast and isolated from provider slowness; they don't learn the delivery result in the response (use a status endpoint or callback).
- **Retries with backoff:** recover from temporary failures without hammering a struggling provider; messages can be delayed.
- **At-least-once:** no lost messages, rare duplicates.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Provider outage | Notifications delayed | Retries with backoff; queue holds the backlog; a circuit breaker pauses sends to a failing provider. |
| Worker crash | Nothing | Unacknowledged messages are redelivered. |
| Poison message (always fails) | That message isn't sent | Dead-letter queue after 5 attempts; alert; fix and replay. |
| Campaign burst | Bulk messages delayed | Priority queues keep transactional messages fast. |
| Queue partition down | Half the messages wait | Managed queue replicates partitions. |

**Availability:** the question sets no availability target. Accepting requests needs the app servers, the database and the queue; sending can pause without losing anything, because messages wait in the queue during a provider outage. The database is a single point of failure for accepting requests; next step: failover.

**Security, privacy and abuse protections**

- **Only internal services** with credentials can call the API; each team has its own quota.
- **Templates are reviewed** so messages can't be used for phishing; links are tracked through our domain.
- **Respect opt-outs and quiet hours** (legal requirements for marketing).

## 10. Cover operations and validate the design

**What to watch**

- Queue depth and oldest message age per priority; alert if a transactional message waits more than 30 s.
- Send rate compared with arrival rate.
- Provider error rates by error code.
- Dead-letter queue size (alert above 0) and duplicate rate.
- Inactive device tokens per day.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Accept quickly | Enqueue and return `202`. |
| Deliver with retries | Workers with exponential backoff and jitter. |
| Dead-letter queue | After 5 attempts or unexpected permanent errors. |
| Remove dead devices | Mark tokens inactive on "unregistered". |
| Backlog drains | 25 workers × 200 = 5,000/s > 4,000/s arriving. |
| Transactional not delayed | Separate priority queue and workers. |
| p99 ≤ 100 ms (accept) | Canvas estimate: about 27 ms. |

**Summary:** accept fast, queue by priority, size workers above peak (5,000/s against 4,000/s), retry with backoff, and dead-letter what keeps failing.

**Next improvement:** autoscale workers on queue age, and add a second email provider for failover.

**Limitations:** order is not guaranteed between messages.

**If requirements grow:** more partitions and workers, per-channel queues, and SMS as a new channel.
