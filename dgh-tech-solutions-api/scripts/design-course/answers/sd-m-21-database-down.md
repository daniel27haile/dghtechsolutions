# When the database becomes unavailable: model answer

## 1. Clarify the problem and scope

**What we are designing:** a web service that survives a database primary failure. Last month the primary failed and the whole site returned errors for 20 minutes. The business now wants 99.95% availability, and reads should keep working even during a failover.

**Users and main use cases**

- Visitors browse (reads, the vast majority).
- Signed-in users save changes (writes).

**Facts from the question:** 4,000 reads/s, 200 writes/s, p99 of 100 ms or less, 99.95% availability, failover takes about 30 seconds.

**Assumptions**

- About 80% of reads can be served from a cache *(assumption)*.
- Showing data up to a minute old during a failover is acceptable for browsing *(assumption)*.
- Replication to the standby is asynchronous, so a failover can lose the last second or so of writes unless synchronous replication is used *(assumption; discussed in section 8)*.

**Out of scope:** a full regional disaster (a second region is the next step).

## 2. Define requirements

**Functional requirements**

1. Serve reads, including during a database failover.
2. Accept writes normally; during failover, fail them clearly and let users retry.

**Non-functional requirements**

- **Availability:** at least 99.95% *(from the question)*. That allows 525,600 minutes × 0.0005 ≈ **263 minutes of downtime a year**, about **22 minutes a month**; last month's single 20-minute outage used almost a whole month's budget.
- **No single point of failure** *(from the task)*.
- **Scale:** 4,000 reads/s and 200 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Durability:** acknowledged writes should survive a failover *(assumption; section 8 explains the cost)*.
- **Security:** failover credentials and promotion run automatically, not by people logging in under pressure *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Downtime budget | 525,600 min × 0.0005 | ≈ 263 min/year ≈ 22 min/month | One 20-minute outage uses almost a whole month; a second one misses the target. |
| Reads reaching the database | 4,000 × (1 − 0.8) | 800/s | The cache takes 3,200/s. |
| Database load | 800 ÷ (3 × 3,000) + 200 ÷ 1,000 | 9% + 20% ≈ 29% | Primary + two replicas with failover. |
| Cache load | 4,200 ÷ (2 × 50,000) | ≈ 4% | Two nodes, for availability. |
| App servers | 4,200 ÷ 6,000 | 70% | Six instances. |
| Writes lost per failover (async) | 200/s × ~1 s lag | up to ~200 writes | Why synchronous replication matters for important data. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read, average | 2 + 20 + 1 + 20% × 10 | 25 ms |
| Read, p99 (a miss) | 2 + 20 + 1 + 10 | 33 ms, under 100 ms |
| Write | 2 + 20 + 1 + 10 | 33 ms |
| Availability (canvas) | 6 app servers, 2 cache nodes, database with failover | reads ≈ 99.99%, writes ≈ 99.98% (target 99.95%) |

**What this tells us:** the load is low (database 29%, cache 4%), so this is purely an availability problem. 99.95% allows about 22 minutes of downtime a month, and last month's single 20-minute outage used almost all of it. A failover that takes about 30 s, plus a cache that keeps serving reads during it, brings the canvas estimate to about 99.99% for reads and 99.98% for writes.

## 4. Identify the main flows

1. **Read.** The app reads from the cache; on a miss, from a replica.
2. **Write.** The app writes to the primary, then deletes the cache entry.
3. **Primary fails.** The database detects it within seconds and promotes a replica (about 30 seconds); reads continue from the cache and other replicas.

**Edge cases**

- **Writes during failover:** they fail fast with a clear message ("saving is briefly unavailable, try again"); the client retries with an idempotency key.
- **Replica lag at the moment of failover:** the last few writes may be missing on the new primary; synchronous replication to one replica avoids this at a latency cost.
- **Old primary comes back:** it is fenced (not allowed to accept writes) and rejoins as a replica.
- **Cache also cold:** replicas must handle the full read load for a while.

## 5. Define APIs or system interfaces

The API doesn't change. During a failover:

```
GET  /items/42     → 200 (from the cache; header  Age: 37  shows it may be slightly old)
POST /items/42/... → 503 { "error": "temporarily_read_only", "retryAfter": 30 }
                     Retry-After: 30
```

Writes carry an `Idempotency-Key`, so the client's automatic retry after the failover can't apply a change twice. Each app server exposes `GET /health` for the load balancer.

## 6. Define the data model

The data model is unchanged. What matters is **where data lives**:

- **SQL primary:** all writes.
- **Two replicas:** copies of the primary; one is the **standby** promoted on failure, and both serve reads.
- **Cache:** `item:{id}` with a TTL of 60 s. During failover, entries may be served past their TTL (**serve-stale**) for up to 5 minutes, rather than missing.

**Access patterns**

- Read: cache `item:{id}`; on a miss, a replica, then fill the cache with a 60 s TTL.
- During a failover: serve a cache entry past its TTL (up to 5 minutes) instead of missing.
- Write: primary only, then delete `item:{id}`; while the primary is unavailable, return `503` with `Retry-After`.
- A repeated write with the same `Idempotency-Key` returns the first result.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** sends traffic only to app servers whose `/health` check passes.
- **App servers × 6:** read through the cache, send writes to the primary, and switch to read-only mode during a failover.
- **Cache (two nodes):** answers 80% of reads and can serve slightly old data while the database recovers.
- **SQL primary:** takes all writes.
- **Two replicas:** serve reads; one is the standby that is promoted automatically when the primary fails.

Client → Load balancer → 6 App servers → a **two-node cache** and a SQL database with **two replicas and automatic failover**.

**Normal reads:** cache first (80% hits), then a replica. **Writes:** primary, then delete the cache key.

**Failover (about 30 s):**

1. Health checks detect the dead primary (about 10 s).
2. A replica is promoted; the database endpoint (DNS or proxy) points to it (about 20 s).
3. App servers' connection pools reconnect.

During those 30 s, reads keep working from the cache and the surviving replica, and writes return `503` with `Retry-After`.

## 8. Deep-dive into the hardest parts

**What should users see during the 30 seconds?**

- **Reads:** served normally from the cache (and from the replica that isn't being promoted). If an entry has expired, serve the stale copy rather than an error. Most users won't notice anything.
- **Writes:** a clear, friendly message ("Saving is paused for a moment, we'll retry automatically"), with the client retrying after 30 s with the same idempotency key. A spinning page that times out is the worst option.
- **A read-only mode** switch in the app makes this explicit: the UI disables "Save" buttons while the primary is unavailable.

**What's acceptable: stale data, read-only, or an error?** It depends on the data:

- Product pages, articles, profiles: stale for a minute is fine, so serve stale.
- Account balance or stock at checkout: never show a guess. Show "temporarily unavailable" for those parts only.
- Writes: read-only mode with automatic retry is better than errors.

**Losing writes in a failover.** With asynchronous replication, the promoted replica may be about a second behind, so writes acknowledged in that second are lost. For important data, use **synchronous replication** to the standby: the primary waits for the standby to confirm each commit (adds a few ms per write). Then an acknowledged write is on two machines before the user sees "saved".

**Alternative considered:** a bigger, more reliable single database server. It lowers the chance of a crash but does nothing when it does happen: the site would still be down for as long as a repair takes, and one more 20-minute outage misses the target.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Two replicas + failover:** extra machines, in exchange for surviving a primary failure in about 30 s instead of 20 minutes.
- **Serve-stale cache:** reads keep working, possibly showing data up to a few minutes old during incidents.
- **Synchronous standby:** no lost writes, slightly slower writes.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Primary down | Reads fine; writes paused about 30 s | Automatic failover; clients retry with idempotency keys. |
| A replica down | Nothing | Other copies serve reads (load rises to about 33%). |
| One cache node down | Slightly more database reads (it has room) | Second node; refill. |
| One app server down | Nothing | Five others at 84%; add one for headroom. |
| Failover itself fails | Writes down longer | Practice failovers regularly (game days); alert immediately. |

**Availability:** six app servers, two cache nodes and a database with two replicas and automatic failover give about **99.99% for reads** and **99.98% for writes** on the canvas, above the 99.95% target. A failover now costs about 30 s of paused writes instead of 20 minutes of errors.

**Security, privacy and abuse protections**

- **Failover permissions** are automated and limited; manual promotion requires two people.
- **Backups and replicas encrypted.**
- **Connection credentials** rotate without downtime.

## 10. Cover operations and validate the design

**What to watch**

- Failover count and duration.
- Replication lag (alert above 5 s).
- Write error rate during a failover; cache hit rate and stale-serve count.
- Availability (error budget used) per month.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Reads during failover | Cache with serve-stale; surviving replica. |
| Writes fail clearly and retry | `503` + `Retry-After`; idempotency keys; read-only mode. |
| 99.95% availability | Failover in about 30 s; canvas ≈ 99.98%+. |
| No single point of failure | 6 app servers, 2 cache nodes, 3 database copies. |
| 4,000 reads/s, 200 writes/s | DB 29%, cache 4%, app 70%. |
| p99 ≤ 100 ms | Canvas estimate: about 33 ms. |

**Summary:** automatic failover cuts a primary failure from 20 minutes to about 30 seconds, and a serve-stale cache plus a read-only mode keep the site usable during those seconds.

**Next improvement:** synchronous replication to the standby, regular failover drills, and a second region for disasters.

**Limitations:** about 30 seconds without writes on failover; one region.

**If requirements grow:** a second region with its own replica, and queueing writes during failover for features that can wait.
