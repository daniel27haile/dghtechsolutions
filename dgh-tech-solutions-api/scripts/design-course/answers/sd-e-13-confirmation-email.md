# Send a confirmation email: model answer

## 1. Clarify the problem and scope

**What we are designing:** sign-up that sends a confirmation email without making the user wait for, or depend on, the email provider.

**Users and main use cases**

- A new user signs up and immediately sees "Check your inbox".
- The user receives the confirmation email shortly after and clicks its link.

**Facts from the question:** the app currently calls the email provider during the sign-up request, so sign-up takes almost 2 seconds and fails whenever the provider is down. There are 200 sign-ups (writes) a second, and each worker sends 50 emails a second.

**Assumptions**

- The email provider takes about 1.5 s per send and is occasionally down *(from the question, "almost 2 seconds")*.
- The email may arrive up to a minute later, normally within seconds *(assumption)*.

**Out of scope:** the email's content and design, bounce handling, marketing emails.

## 2. Define requirements

**Functional requirements**

1. Create the account and respond to the user.
2. Send exactly one confirmation email per sign-up (resending is a separate user action).
3. If the provider is down, send the email once it's back; never drop it.

**Non-functional requirements**

- **Scale:** 200 sign-ups/s *(from the question)*.
- **Latency:** p99 of 200 ms or less for sign-up *(from the question)*.
- **Independence:** sign-up must work when the email provider is down *(from the question)*.
- **Throughput:** the email backlog must not grow *(from the task: workers keep up)*.
- **Availability:** sign-up keeps working when email fails; an email may arrive late but is not lost *(assumption)*.
- **Security:** the confirmation link carries a single-use, expiring token *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Workers needed | 200 emails/s ÷ 50 per worker | 4 at 100% | No room for spikes or retries. |
| Workers chosen | 200 ÷ (5 × 50) | **5 workers at 80%** | Can drain 250/s, so a backlog shrinks. |
| Queue | 200 messages/s ÷ 5,000 per partition | 4% | One partition. |
| Sign-up latency (p99 estimate) | LB 2 + app 20 + database 10 + enqueue 5 | **37 ms** | Down from about 1,500+ ms, and meets 200 ms. |
| Backlog after a 10-minute outage | 200/s × 600 s | 120,000 emails | Drains at the spare 50/s → 40 minutes; scale workers temporarily to drain faster. |
| App servers | 200 ÷ 2,000 | 10% | Two for redundancy. |

Capacities and latencies are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** sending email is slow and depends on another company, so it must not sit inside the sign-up request. With a queue, sign-up takes about 37 ms whatever the provider does, and five workers at 80% keep up with 200 emails/s with spare capacity to clear a backlog.

## 4. Identify the main flows

1. **Sign up.** The app server creates the account in the database, puts a "send confirmation" job on the queue, and responds right away.
2. **Send the email.** A worker takes the job, calls the email provider, and marks the email sent.
3. **Confirm.** The user clicks the link; the app server checks the token and activates the account.

**Edge cases**

- **Email provider down:** the job stays in the queue and is retried with backoff until it succeeds; the user can also press "resend".
- **Job delivered twice:** the worker records "sent" per sign-up and uses an idempotency key, so the user gets one email.
- **Link clicked twice or after expiry:** the second click shows "already confirmed"; an expired link offers a new one.
- **Typo in the email address:** the user can change it and resend from the account page.

## 5. Define APIs or system interfaces

**HTTP:**

```
POST /signup { "email": "sam@example.com", "password": "…" }
201 { "userId": 4410, "message": "Check your inbox to confirm your email." }
409 { "error": "email_taken" }
```

**Queue message (event):**

```
topic: send-confirmation
{ "messageId": "c0f3…", "userId": 4410, "email": "sam@example.com", "token": "…", "createdAt": "…" }
```

**Worker → email provider:** `send(to, template="confirm", data={ link })`, passing `messageId` as the provider's idempotency key where supported.

**Ordering** doesn't matter: each email is independent.

## 6. Define the data model

```
users(id PK, email UNIQUE, password_hash, confirmed_at NULL, created_at)
confirmation_tokens(token PK, user_id, expires_at)
sent_emails(message_id PK, user_id, sent_at)        -- for exactly-once sending
```

- `sent_emails.message_id` is the **idempotency** record: before sending, a worker checks it; after sending, it inserts it. The primary key stops two workers recording the same message.
- The queue holds pending messages durably until a worker acknowledges them.

**Access patterns**

- Sign up: one transaction inserts `users` and `confirmation_tokens`, then a message goes on the queue.
- Before sending, a worker looks up `sent_emails` by `message_id` (primary key); after sending, it inserts that row.
- Confirm: find the token by primary key, check `expires_at`, set `users.confirmed_at`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads sign-ups over the app servers.
- **App servers:** create the user and token, put a "send confirmation" message on the queue and reply at once.
- **SQL database:** stores users, tokens and the record of sent emails.
- **Queue:** holds the messages until a worker is free, and keeps them safe while the email provider is down.
- **Workers × 5:** send the emails through the provider, about 50 per second each, and retry failures.

**Sign-up flow (the user waits only for this)**

1. `POST /signup` → load balancer → app server.
2. The app server creates the user and the token in the database (10 ms).
3. It puts a "send confirmation" message on the queue (5 ms) and responds `201`. Total about 37 ms.

**Email flow (in the background)**

1. A worker takes the message from the queue.
2. It checks `sent_emails` for the `messageId`; if present, it just acknowledges the message (already sent).
3. Otherwise it calls the email provider (about 1.5 s; the user isn't waiting).
4. On success, it records `sent_emails` and **acknowledges** the message, so the queue deletes it.
5. On failure, it doesn't acknowledge: the queue makes the message visible again later, with growing delays between retries (*backoff*).

The dashed line App server → Message queue on the diagram means the app doesn't wait for the email to be sent.

## 8. Deep-dive into the hardest parts

**When the provider is down for 10 minutes**

- Sign-ups keep working (37 ms): the app only talks to the queue.
- Workers fail their sends and the messages stay in the queue, retried with backoff (for example 10 s, 30 s, 1 min, 5 min…), so we don't hammer a struggling provider.
- About 120,000 messages build up. When the provider recovers, 5 workers drain the backlog at their spare 50/s (about 40 minutes), or we add workers for a while to drain it in minutes. Users get their emails late, but they all arrive.
- After many failed attempts (for example 24 hours), a message moves to a *dead-letter queue* for a person to look at.

**Avoiding duplicate emails**

Queues deliver *at least once*: if a worker crashes after sending but before acknowledging, the message is delivered again. Defences:

1. **Idempotency record:** check `sent_emails` before sending and insert after. This narrows the gap to the moment between "provider accepted" and "recorded".
2. **Provider idempotency key:** many providers drop a second send with the same key, which closes the remaining gap.

Exactly-once sending is impossible to guarantee across two systems; *effectively once* (at-least-once delivery plus idempotency) is the practical goal.

**Alternative considered:** sending the email inside the sign-up request. The user would wait for the provider (often hundreds of ms), and when the provider is down, sign-up would fail. With a queue, sign-up takes about 37 ms and emails are only delayed, never lost.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Asynchronous sending:** fast, reliable sign-up, but the email can be delayed and the user isn't told immediately if it fails (show "Didn't get it? Resend").
- **More parts:** queue, workers, dead-letter queue and their monitoring.
- **5 workers instead of 4:** 25% more cost for headroom to drain backlogs.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Email provider down | Sign-up works; email arrives late | Retries with backoff; drain the backlog. |
| A worker crashes mid-send | Usually nothing; rarely a duplicate email | Message redelivered; idempotency record and key. |
| Queue unavailable | Sign-up can't enqueue | Managed queue (99.99%); the app can save the message in the database and retry (an *outbox*, Advanced level). |
| Database down | Sign-up fails | The database is a single point of failure in this design (no availability target); next step: failover. |

**Availability:** the question sets no availability target. The email provider being down no longer breaks sign-up: messages wait in the queue (about 120,000 after a 10-minute outage); the five workers then clear them at their spare 50 per second, in about 40 minutes, or faster if we add workers for a while. The database is still a single point of failure for sign-up; the next step is a replica with failover.

**Security, privacy and abuse protections**

- **Confirmation tokens** are random, single-use and expire (for example after 24 hours).
- **Rate limit sign-ups and resends** per IP and per address, so the system can't be used to spam people.
- **The email provider's API key** lives only on the workers, in a secret store.

## 10. Cover operations and validate the design

**What to watch**

- Queue depth and the age of the oldest message; alert if the oldest is older than 5 minutes.
- Worker send rate and error rate.
- Dead-letter queue size; alert above 0.
- Sign-up p99 (alert above 200 ms).
- Logs: message id and result per send; never the email body.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Create account and respond | Database insert + enqueue, then `201`. |
| One email per sign-up | Idempotency record + provider idempotency key. |
| Never drop an email | Durable queue, retries, dead-letter queue. |
| 200 sign-ups/s | Queue 4%, 5 workers at 80% (drain 250/s). |
| p99 ≤ 200 ms | Canvas estimate: about 37 ms. |
| Works when the provider is down | Sign-up doesn't call the provider. |

**Summary:** moving the slow, unreliable call off the request path (App server → Queue → Workers → Email provider) cuts sign-up from about 2 s to 37 ms and makes it immune to provider outages.

**Next improvement:** give the database a failover replica, and autoscale workers on queue depth so backlogs drain quickly.

**Limitations:** one queue and a few workers; no tracking of bounces.

**If requirements grow:** more workers, bounce and complaint handling, and the same pipeline for all transactional emails.
