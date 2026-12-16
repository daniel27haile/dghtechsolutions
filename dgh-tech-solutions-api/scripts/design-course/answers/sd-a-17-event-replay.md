# Rebuilding a view by replaying events: model answer

## 1. Clarify the problem and scope

**What we are designing:** account events (deposits, withdrawals, fees) flow through a queue, and a **projection** (a consumer that builds a read-friendly view) keeps account summaries up to date. A projection bug ran for 4 days, but events are kept only 24 hours, so the summaries can't be rebuilt. We need to be able to replay history.

**Users and main use cases**

- Services publish account events.
- Customers and staff read account summaries.
- Engineers rebuild a view after a bug, or build a new view from old events.

**Facts from the question:** 3,000 events/s, p99 of 100 ms or less; a 4-day-old bug; 24-hour retention today.

**Assumptions**

- Events are about 500 bytes *(assumption)*.
- Events are the source of truth; summaries can always be recomputed from them *(assumption, the point of the design)*.
- History must be kept for years for audits *(assumption)*.

**Out of scope:** the API that reads summaries (a simple key lookup).

## 2. Define requirements

**Functional requirements**

1. Accept and store account events.
2. Build account summaries from events.
3. Keep events at least 7 days in the queue for quick replays.
4. Archive every event permanently for full replays.
5. Rebuild a view without taking the current one offline.

**Non-functional requirements**

- **Scale:** 3,000 events/s *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept an event *(from the question)*.
- **Durability:** no event is ever lost; the archive is the long-term record *(assumption)*.
- **Correctness:** rebuilding gives exactly the same result every time *(from the task: deterministic)*.
- **Cost:** long history goes to cheap object storage, not the queue *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Events per day | 3,000 × 86,400 | ≈ 260 million (≈ 130 GB) | |
| Queue retention, 7 days | 130 GB × 7 | ≈ 900 GB (× replicas) | Fine for a log-based queue. |
| Archive per year | 130 GB × 365 | ≈ 47 TB (less compressed) | Object storage is cheap at this size. |
| Projection workers | 3,000 ÷ (40 × 100) | 75% | Each consumer group reads **every** event. |
| Archiver | 3,000 ÷ (4 × 1,000) | 75% | Batches events into files. |
| Summaries store | 3,000 × 3 copies ÷ 30,000 | 30% | |
| Replay 4 days | 1 billion events ÷ (catch-up rate 8,000/s) | ≈ 36 hours | Scale workers up during a rebuild. |

The canvas splits the queue's traffic between its two consumers (it shows 1,500/s each). In a real log-based queue, each **consumer group** reads all 3,000 events/s, so both are sized for the full rate above.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept an event | LB 2 + app 20 + enqueue 5 | 27 ms, under 100 ms |

**What this tells us:** 260 million events a day is about 130 GB, so a week in the queue (about 900 GB) is practical, while years of history (about 47 TB a year) belong in cheap object storage. Each consumer group reads every event, so the projection and archiver each need their own capacity (both about 75%). Replaying 4 days takes about 36 hours at 8,000 events a second, which is why rebuilds run side by side instead of replacing the live view.

## 4. Identify the main flows

1. **An event happens.** A service sends it; the app puts it on the queue (keyed by account) and returns 202.
2. **Update the view.** The projection consumer group applies each event to the account's summary.
3. **Archive.** A separate archiver group writes events to object storage in batches (one file per partition per few minutes, organized by date).
4. **Rebuild after a bug.** Fix the projection, build a new summaries table by replaying from the archive (and then the queue), catch up to live, then switch reads.

**Edge cases**

- **An event applied twice** (redelivery): the summary stores the last applied event's sequence per account and skips anything older.
- **Events out of order for one account:** prevented by keying the queue by account id.
- **A bad event** that crashes the projection: sent to a dead-letter queue after retries, so the view keeps moving; investigated by hand.
- **Archive file written twice:** files are named by partition and offset range, so a rewrite replaces the same file.

## 5. Define APIs or system interfaces

```
POST /events
{ "eventId": "ev-9", "accountId": "a-12", "seq": 418, "type": "deposit", "amountCents": 5000, "at": "…" }
202 Accepted

GET /accounts/a-12/summary  →  200 { balanceCents, deposits30d, lastEventSeq, asOf }

Operator: rebuild a view
replay --projection=account-summary-v2 --from=archive:2026-12-01 --then=queue
switch-view --name=account-summary --to=v2
```

## 6. Define the data model

**Event (immutable):** `eventId, accountId, seq, type, amountCents, at`.

**Archive layout (object storage):** `events/date=2026-12-11/partition=3/offset-1200000-1250000.jsonl.gz`, so a replay can read any day range in order per partition.

**Summary (NoSQL, one per account and version):**

```
partition key: account_id
fields: balance_cents, deposits_30d, last_event_seq, projection_version
```

Each projection version writes to its own table (`summaries_v1`, `summaries_v2`); readers use whichever is "current".

**Access patterns**

- Accept: append `{eventId, accountId, seq, type, amountCents}` to the queue keyed by `account_id`.
- Projection: apply each event to `summaries_vN[account_id]` only if `seq > last_event_seq`.
- Archiver: batch events into gzip files per day, partition and offset range in object storage.
- Replay: read the archive for old days, then the queue for the last 7 days, into a new `summaries_v(N+1)`.
- Read: `summaries_<current version>[account_id]`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** accept account events and serve summaries.
- **Queue (7-day retention):** the recent events, read by two independent consumer groups.
- **Projection workers × 40:** build account summaries; deterministic and idempotent, so they can be rerun.
- **Account summaries (NoSQL):** one table per projection version.
- **Archiver × 4:** copies every event to the archive.
- **Event archive (object storage):** every event forever, append-only.

- **Ingest:** Client → LB → App → **Queue** (retention **7 days**).
- **Projection:** Queue → **Projection workers** → **Account summaries** (NoSQL).
- **Archive:** Queue → **Archiver** → **Event archive** (object storage), every event forever.

Two independent consumer groups read the same events: a bug in one doesn't affect the other.

**Rebuild flow (after a projection bug)**

1. Fix the projection and give it a new version, writing to `summaries_v2`.
2. Replay from the archive for the old days, then from the queue for the last 7, in order per account.
3. Once v2 has caught up, compare it with v1 on a sample of accounts.
4. Switch readers to v2; keep v1 for a while in case of rollback.

## 8. Deep-dive into the hardest parts

**What makes a projection safe to rebuild.**

- **Deterministic:** the same events in the same order always give the same result. No calls to "now", random numbers, or external services inside the projection; anything needed (an exchange rate) must be in the event.
- **Idempotent:** applying an event twice changes nothing (skip `seq <= last_event_seq`).
- **Ordered per key:** events for one account are applied in sequence.
- **Versioned:** the projection's code version is recorded, so you know which view came from which logic.

**Rebuilding without taking the current view offline.**

1. Deploy the fixed projection as a **new consumer group** writing to `summaries_v2`.
2. Replay old days from the archive in order, then continue from the queue's oldest retained offset (7 days covers the overlap).
3. When v2 is caught up to live, compare it with v1 for accounts not affected by the bug.
4. Switch reads to v2; keep v1 for a while, then delete it.

Readers use v1 the whole time, so there is no downtime.

**Alternatives:** keep everything in the queue forever (simple, but costly for years of data and slow to scan); take periodic snapshots of the view (faster rebuilds, but a snapshot made during the bug is itself wrong).

**Alternative considered:** keep every event in the queue forever. It removes the archiver, but storing years of data on queue brokers is expensive, and scanning it for a replay is slower than reading compressed files from object storage.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Events as the source of truth:** any view can be rebuilt or added later, but views are eventually consistent and projections must be written carefully.
- **7 days in the queue plus a permanent archive:** fast recent replays and cheap long history, but two places to read from during a long replay.
- **Separate consumer groups:** isolation, but each one reads every event (double the read traffic on the queue).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Projection bug | Wrong summaries | Fix and rebuild into a new version; switch. |
| Projection workers down | Summaries stale | Catch up from the queue (7 days of room). |
| Archiver down | Nothing | Catches up from the queue; alert if it falls a day behind. |
| Summaries store node down | Nothing | Three copies. |

**Availability:** no availability number is given; the requirement is that no event is lost. If the projection workers stop, summaries go stale and catch up from the queue (7 days of room); if the archiver stops, it catches up too, with an alert if it falls a day behind. The queue and the store keep replicas, so there is no single point of failure for accepting events.

**Security, privacy and abuse protections**

- **The archive is append-only** (object lock) and encrypted, so history can't be altered.
- **Financial events are personal data:** access to the archive is restricted and logged; deletion requests may require crypto-shredding (deleting a per-customer key) because events are immutable.
- **Only trusted services** can publish account events.

## 10. Cover operations and validate the design

**What to watch**

- Consumer lag per group.
- Archiver lag (age of the last archived event).
- Dead-letter queue size.
- Replay progress during rebuilds, and differences found when comparing versions.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Accept events | App → queue, 27 ms. |
| Build summaries | Projection group → NoSQL. |
| Keep 7 days | Queue retention 168 hours. |
| Archive everything | Archiver group → object storage. |
| Rebuild without downtime | New version table, replay, compare, switch. |
| 3,000 events/s | Each group sized for 3,000/s (75%); store 30%. |

**Summary:** treat events as the source of truth: keep a week in the queue, archive everything to object storage, and write projections that are deterministic and idempotent so any view can be rebuilt side by side and switched in.

**Next improvement:** periodic, verified snapshots of each projection to shorten replays, and scaling projection workers automatically during a rebuild.

**Limitations:** a full replay of months takes hours to days; the archive grows by tens of terabytes a year.

**If requirements grow:** periodic verified snapshots to shorten replays, more partitions for faster parallel replays, and moving old archive files to colder storage.
