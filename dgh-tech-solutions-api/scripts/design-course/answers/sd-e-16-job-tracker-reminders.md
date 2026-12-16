# Job applications with follow-up reminders: model answer

## 1. Clarify the problem and scope

**What we are designing:** a job-search tracker where users log applications and interview dates and get an email reminder to follow up at the right time.

**Users and main use cases**

- A user adds an application (company, role, stage) and sets a follow-up date.
- A user views and updates their applications.
- The system emails a reminder when a follow-up is due.

**Facts from the question:** 400 reads/s, 80 writes/s, and 30 reminder jobs/s due all day long.

**Assumptions**

- Reminders are accurate to the minute *(assumption)*.
- The email provider takes about 800 ms per send *(assumption, typical)*.
- Each worker sends about 50 emails/s *(the canvas's default)*.

**Out of scope:** calendar integration, push notifications, recurring reminders.

## 2. Define requirements

**Functional requirements**

1. Create, view and update applications and follow-up dates.
2. Send one reminder email per due follow-up, at (about) the right time.
3. Never send reminders from the app servers *(from the task)*.

**Non-functional requirements**

- **Scale:** 400 reads/s, 80 writes/s, 30 reminders/s *(from the question)*.
- **Latency:** p99 of 150 ms or less for the app *(from the question)*.
- **Timeliness:** a reminder goes out within a couple of minutes of its due time *(assumption)*.
- **No duplicates:** a reminder is sent once even if a job runs twice *(from the question's prompt)*; section 8 explains how close we can get.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** a reminder that is due is never silently dropped *(assumption)*.
- **Security:** users see only their own applications *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Reminders per day | 30/s × 86,400 | ≈ 2.6 million | Steady stream; a batch once a day would be a huge spike. |
| Reminders per minute | 30 × 60 | 1,800 | One scheduler run per minute enqueues about 1,800 jobs. |
| Workers | 30 ÷ (2 × 50) | 30% busy | Two workers keep up (drain 100/s) and survive one failing. |
| Queue | 30 ÷ 5,000 | 0.6% | One partition. |
| Database | 400 reads ÷ 3,000 + (80 + 30 "sent" updates) ÷ 1,000 | 13% + 11% ≈ 24% | One database. |
| App servers | 480 ÷ 2,000 | 24% | Two instances. |
| App latency (p99 estimate) | 2 + 20 + 10 | 32 ms | Meets 150 ms. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** reminders are steady, not huge: about 1,800 a minute. Two workers at 30% and a queue at under 1% are plenty. The hard part is not capacity but timing and duplicates: each reminder must go out once, close to its due time.

## 4. Identify the main flows

1. **Log an application.** The user saves the job, company and a follow-up date; the app server writes it to the database.
2. **Due reminders found.** Every minute, the scheduler finds follow-ups that are due and not yet sent, and puts one job per reminder on the queue.
3. **Reminder sent.** A worker takes a job, sends the email through the provider, and marks the reminder sent.

**Edge cases**

- **The scheduler runs twice** (two copies, or a restart): each reminder is claimed by setting `status = queued` in the same update, so only one run enqueues it.
- **A worker crashes after sending:** the job returns; the "sent" mark and the provider's idempotency key stop a second email.
- **The user changes the date** after the job is queued: the worker re-checks the date before sending.
- **User deletes the application:** its reminder is cancelled.

## 5. Define APIs or system interfaces

```
GET   /applications?stage=interview&cursor=…   → 200 { applications: [...], nextCursor }
POST  /applications { company, role, stage, appliedAt, followUpAt }   → 201 { id }
PATCH /applications/{id} { stage, followUpAt }                         → 200
```

**Scheduler job (every minute):** `enqueue_due_reminders(now)`.

**Queue message:**

```
{ "reminderId": 55120, "userId": 81, "applicationId": 9012, "dueAt": "2026-12-11T14:00:00Z" }
```

The `reminderId` is the idempotency key all the way through.

Errors: `400` follow-up date in the past or missing fields, `404` unknown application, `403` someone else's application.

## 6. Define the data model

```
applications(id PK, user_id, company, role, stage, applied_at, updated_at)
INDEX applications_user ON applications (user_id, updated_at DESC)

reminders(
  id              bigint PRIMARY KEY,
  application_id  bigint NOT NULL,
  user_id         bigint NOT NULL,
  due_at          timestamp NOT NULL,
  enqueued_at     timestamp NULL,
  sent_at         timestamp NULL
)
INDEX reminders_due ON reminders (sent_at, due_at)   -- or a partial index WHERE sent_at IS NULL
```

**The scheduler's query:**

```
SELECT id, user_id, application_id FROM reminders
WHERE sent_at IS NULL AND enqueued_at IS NULL AND due_at <= now()
ORDER BY due_at LIMIT 5000
```

The index on `(sent_at, due_at)` (or a *partial index* containing only unsent reminders) lets the database find "unsent and due" without scanning millions of old, sent reminders.

**Access patterns**

- The tracker: `applications WHERE user_id = ? ORDER BY updated_at DESC`, served by the `applications_user` index.
- Every minute the scheduler claims due reminders: `UPDATE reminders SET enqueued_at = now() WHERE sent_at IS NULL AND due_at <= now() AND enqueued_at IS NULL`, using the `reminders_due` index.
- A worker marks a reminder sent: `UPDATE reminders SET sent_at = now() WHERE id = ? AND sent_at IS NULL`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** the tracker itself (applications, stages, dates); they never call the email provider.
- **SQL database:** applications and reminders, with the due time of each reminder.
- **Scheduler:** wakes up every minute and puts due reminders on the queue.
- **Queue:** holds reminders until a worker is free, and through provider outages.
- **Workers × 2:** send the emails and mark each reminder sent.

**Interactive path:** Client → Load balancer → App servers → SQL database. The app servers only read and write the tracker; they never call the email provider.

**Reminder path:** Scheduler → Queue → Workers → Email provider, with workers updating the database.

**Reminder flow**

1. Every minute, the **scheduler** (a managed service that starts jobs on a timetable, like cron) runs the due-reminders job.
2. The job selects due, not-yet-enqueued reminders, puts one message per reminder on the **queue**, and sets `enqueued_at`.
3. A **worker** takes a message, checks `sent_at` is still empty, calls the email provider (about 800 ms), then sets `sent_at` and acknowledges the message.
4. If the send fails, the message returns to the queue and is retried with backoff.

## 8. Deep-dive into the hardest parts

**What if the scheduler runs twice for the same minute?**

It can happen: a slow run overlaps the next, or a retry after a timeout. Defences, in layers:

1. **Claim before enqueueing:** `UPDATE reminders SET enqueued_at = now() WHERE id = ? AND enqueued_at IS NULL`. Only one run's update succeeds for each reminder; only that run enqueues it.
2. **Workers check `sent_at`** before sending, and set it with `WHERE sent_at IS NULL` afterwards.
3. **Provider idempotency key** = `reminderId`, where the provider supports it.

So a double run or a duplicate message results in one email. One gap remains: a worker that crashes *after* the provider accepted the email but *before* saving `sent_at` will send again on redelivery. The provider idempotency key closes that gap where the provider supports it; otherwise a rare duplicate is the accepted cost. This is **effectively once** (at-least-once delivery plus duplicate checks), not a strict exactly-once guarantee, which is impossible across two separate systems.

**What if a claimed reminder is never sent** (the job crashed after setting `enqueued_at` but before enqueueing)? A sweep re-enqueues reminders with `enqueued_at` older than 10 minutes and `sent_at` still empty. The worker's `sent_at` check keeps that safe.

**Why not send from the app servers or the scheduler directly?** An 800 ms external call per email, 30 times a second, would tie up request-serving capacity, and a provider outage would cause failures there. The queue isolates the slow, unreliable part and lets retries happen calmly.

**Alternative considered:** a timer per reminder kept in an app server's memory. A restart or deploy would lose every pending timer. Storing reminders in the database and claiming them every minute survives restarts and is easy to inspect.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Minute granularity:** a reminder may go out up to about a minute after its time: fine for follow-ups.
- **More parts** (scheduler, queue, workers), in exchange for reliability and isolation.
- **Database used by the scheduler and workers too:** simple, but couples them to its availability.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Email provider down | Reminders arrive late | Messages wait in the queue with backoff retries; all are sent later. |
| A worker crashes | Nothing (the other worker continues) | Unacknowledged messages are redelivered; `sent_at` prevents duplicates. |
| Scheduler misses a run | Reminders a minute later | The next run picks up everything with `due_at <= now()`, so nothing is skipped. |
| Database down | App and reminders stop | Single point of failure here (no availability target); next step: replica with failover. |

**Availability:** the question sets no availability target. The email path tolerates outages: if the provider is down, reminders wait in the queue and go out late but not lost. The database is a single point of failure for both the app and reminders; the next step is a replica with failover.

**Security, privacy and abuse protections**

- **Users see only their own applications.**
- **Unsubscribe link** in every reminder; honour it immediately.
- **The provider's API key** is only on the workers.

## 10. Cover operations and validate the design

**What to watch**

- Reminder lateness: send time minus `due_at`; alert above 5 minutes.
- Queue depth and the age of the oldest message.
- Worker error rate, and reminders due but not sent.
- App p99 (alert above 200 ms).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Manage applications | Three endpoints, indexed by user. |
| Reminder at the right time | Scheduler every minute → queue → workers. |
| Never from the app servers | App servers only touch the database. |
| Once only | Effectively once: claim with `enqueued_at`, `sent_at` check, provider idempotency key (section 8 names the one remaining gap). |
| 400 reads/s, 80 writes/s, 30 reminders/s | App 24%, database 24%, 2 workers 30%, queue 0.6%. |
| p99 ≤ 150 ms | Canvas estimate: about 32 ms. |

**Summary:** a scheduler finds due reminders with an indexed query, a queue and workers send them in the background, and claim-and-check steps keep every reminder to one email.

**Next improvement:** a database replica with failover, and a dead-letter queue with an alert for reminders that keep failing.

**Limitations:** reminders are accurate to about a minute; email only.

**If requirements grow:** more workers and a partitioned queue; SMS or push reminders; time-zone aware schedules.
