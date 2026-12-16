# Isolating third-party failures with bulkheads: model answer

## 1. Clarify the problem and scope

**What we are designing:** how notifications are sent through an SMS provider and an email provider. Today one worker pool handles both; when the SMS provider slowed to 10 seconds per call, every worker got stuck waiting on SMS, and emails stopped too. We want a problem with one provider to affect only that provider's messages.

**Users and main use cases**

- Other services ask us to send SMS and email notifications.
- Customers receive them (codes, receipts, alerts).

**Facts from the question:** 1,000 messages/s for each provider, p99 of 100 ms or less to accept a request.

**Assumptions**

- Normal provider latency: SMS about 300 ms, email about 200 ms at p99 *(assumption)*.
- Each request asks for one SMS and one email *(as on the canvas: 1,000/s reach each queue)*.
- Each worker handles about 50 messages/s *(the canvas setting)*.

**Out of scope:** push notifications (a third bulkhead, same pattern).

## 2. Define requirements

**Functional requirements**

1. Accept notification requests quickly.
2. Send SMS and email through separate queues and worker pools.
3. Give every provider call a timeout and a circuit breaker.
4. Move messages that keep failing to a dead-letter queue for later replay.

**Non-functional requirements**

- **Isolation:** a slow or failing provider affects only its own messages *(from the scenario)*.
- **Scale:** 1,000 messages/s per provider *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept a request *(from the question)*.
- **Durability:** no message lost while a provider is down *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Workers per provider | 1,000 ÷ (25 × 50) | 80% | 25 SMS workers, 25 email workers. |
| Queues | 1,000 ÷ 5,000 | 20% each | One partition each, plus a dead-letter queue. |
| Providers | 1,000 ÷ 5,000 | 20% each | |
| App servers | 1,000 ÷ 2,000 | 50% | |
| Why one shared pool failed | 50 workers × 1 call per 10 s | 5 messages/s in total | When SMS took 10 s, all workers were waiting on SMS. |
| SMS backlog if the provider is down for 30 min | 1,000 × 1,800 | 1.8 million messages | Fits in the SMS queue; email unaffected. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept a request (enqueue SMS and email) | LB 2 + app 20 + enqueue 5 + enqueue 5 | 32 ms, under 100 ms |

**What this tells us:** with one shared pool, a 10-second SMS provider made 50 workers send only 5 messages a second in total, so email stopped too. Separate lanes give each provider 25 workers at 80% and its own queue at 20%. If SMS goes down for 30 minutes, its queue holds about 1.8 million messages while email keeps flowing. Accepting a request stays around 32 ms.

## 4. Identify the main flows

1. **Request a notification.** The app validates it and puts the SMS on the SMS queue and the email on the email queue; it returns 202.
2. **Send SMS.** SMS workers take messages and call the SMS provider (timeout 1 s, circuit breaker).
3. **Send email.** Email workers, separately, call the email provider (timeout 1 s, circuit breaker).
4. **Provider failing.** Its breaker opens; its workers pause calling and its messages wait in its queue; the other provider keeps sending normally.
5. **Give up.** After several retries, a message goes to its dead-letter queue; it can be replayed later.

**Edge cases**

- **A message sent twice** (a worker crashed after the provider accepted it): each message has an id passed as the provider's idempotency key, or deduplicated by us.
- **Time-sensitive SMS (login codes) waiting during an outage:** codes expire; skip them when they're too old and let the user request a new one.
- **Provider slow, not failing:** the 1-second timeout turns it into failures the breaker can count, so workers aren't tied up for 10 seconds each.
- **Breaker half-open:** a few trial calls test recovery before full traffic resumes.

## 5. Define APIs or system interfaces

```
POST /notifications
{ "id": "n-77", "userId": "u-5", "sms": { "to": "+44…", "text": "…" }, "email": { "to": "…", "template": "receipt", "data": {…} } }
202 Accepted   |   400 invalid   |   429 caller over its quota

Queue messages: sms-outbound { id, to, text, expiresAt }   email-outbound { id, to, template, data }
Worker → provider: timeout 1 s, Idempotency-Key: <message id>, circuit breaker per provider
Operator: replay --dlq=sms-outbound-dlq --since=…
```

## 6. Define the data model

- **Two queues**, `sms-outbound` and `email-outbound`, each with its own dead-letter queue and retention of a few days.
- **Message:** `id, channel, recipient, content or template, createdAt, expiresAt, attempts`.
- **Delivery log** (optional): `message_id, channel, status, provider_id, at`, for support and deduplication.

**Access patterns**

- Accept: put one message on the SMS queue and/or one on the email queue, each with an idempotency key.
- SMS worker: call the SMS provider with a short timeout; skip messages that have expired (old login codes).
- Email worker: the same against the email provider.
- After retries: move the message to that lane's dead-letter queue.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** accept notification requests and enqueue them by channel.
- **SMS queue (with DLQ) and SMS workers × 25:** send SMS only; a slow SMS provider can fill only this lane.
- **Email queue (with DLQ) and email workers × 25:** send email only, unaffected by SMS problems.
- **SMS and email providers:** each called with its own timeout and circuit breaker.

Client → LB → App → two independent lanes:

- **SMS queue** (with DLQ) → **SMS workers** → **SMS provider** (timeout, circuit breaker).
- **Email queue** (with DLQ) → **Email workers** → **Email provider** (timeout, circuit breaker).

Like the watertight compartments (bulkheads) in a ship, a leak in one lane can't flood the other.

**When the SMS provider slows to 10 seconds**

1. SMS calls hit their timeout, and the circuit breaker opens.
2. SMS messages wait in the SMS queue; expired ones are skipped later.
3. Email workers never touch SMS, so emails keep going at the normal rate.
4. When SMS recovers, trial calls close the breaker and the SMS lane drains its backlog.

## 8. Deep-dive into the hardest parts

**Choosing timeouts per provider.** A timeout should be longer than nearly all normal calls and much shorter than "stuck":

- Start from the provider's normal p99 (SMS 300 ms, email 200 ms) and add a margin: about 1 second.
- Check what the timeout costs: with 25 workers and a 1 s timeout, a fully failing provider still lets each worker try once a second, and the breaker opens within seconds.
- Review timeouts when providers change, using measured latency, not guesses. A 30-second default (common in HTTP clients) is what let SMS block everything.

**Where else bulkheads apply.**

- **Connection pools per dependency** inside one service: a slow database for reports can't use up the connections the checkout needs.
- **Thread pools per downstream call** (or limits on concurrent calls per dependency).
- **Per-tenant limits:** one customer's huge campaign gets its own quota so others' messages aren't delayed.
- **Separate queues by priority:** login codes in a fast lane, marketing in a slow lane.
- **Separate deployments** for critical and non-critical features.

**Alternative considered:** keep one pool but add a timeout and more workers. It helps, but the slow provider can still take most of the shared workers during an outage, so email still suffers; only separate pools guarantee that one provider can't starve the other.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Separate pools:** isolation, but capacity can't be shared: idle email workers can't help SMS.
- **Short timeouts:** protect workers, but occasionally cut off a call that would have succeeded slowly (it is retried).
- **Dead-letter queues:** nothing is lost, but someone must look at them and replay.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| SMS provider slow | SMS delayed; email normal | Timeout and breaker; SMS queue absorbs the backlog. |
| SMS provider down | SMS delayed; expired codes skipped | Breaker; resume when healthy; replay DLQ. |
| Email provider down | Emails delayed; SMS normal | Same, for email. |
| Worker crashes | Nothing | Redelivery; idempotency key prevents duplicates. |
| A message always fails (bad number) | That message isn't sent | Dead-letter queue after retries. |

**Availability:** the question sets no availability target. The point of the design is isolation: either provider can be slow or down without affecting the other channel, and messages wait safely in their own queue. Worker crashes are covered by redelivery with idempotency keys.

**Security, privacy and abuse protections**

- **Per-caller quotas** so one internal service can't flood a provider (and run up costs).
- **SMS pumping fraud** (attackers triggering SMS to premium numbers): rate limits per phone number and country, and verification before sending codes.
- **Provider credentials** only on that provider's workers (one more bulkhead: a leak exposes only one key).
- **Message content** (codes, personal data) isn't logged in full.

## 10. Cover operations and validate the design

**What to watch**

- Per lane: queue depth and age, send rate, provider latency and errors, breaker state.
- Dead-letter queue size per lane.
- Worker utilisation (80%).
- Expired messages skipped.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Own queue and pool per provider | SMS lane and email lane. |
| Timeout and circuit breaker | On both provider calls. |
| Dead-letter queues | On both queues. |
| 1,000 messages/s each | Workers 80%, queues 20%, providers 20%. |
| SMS trouble doesn't stop email | Separate queues, workers and breakers. |
| p99 ≤ 100 ms | Canvas estimate: 32 ms to accept. |

**Summary:** give each provider its own queue, worker pool, timeout, circuit breaker and dead-letter queue, so a slow provider fills only its own queue while everything else keeps flowing.

**Next improvement:** per-tenant or per-message-type lanes for the most important traffic (login codes), and automatic scaling of each lane's workers.

**Limitations:** spare capacity in one lane can't help the other; very long outages create large backlogs to drain.

**If requirements grow:** a second provider per channel with automatic failover, priority lanes for login codes, and autoscaling workers per lane on queue age.
