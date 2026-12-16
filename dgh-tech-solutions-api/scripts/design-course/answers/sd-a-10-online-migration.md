# Migrating to a new database with no downtime: model answer

## 1. Clarify the problem and scope

**What we are designing:** a way to move one busy table from the old SQL database to a new NoSQL store while the site keeps running. At every step we must be able to go back to the old database if the new store misbehaves.

**Users and main use cases**

- Customers keep reading and writing as usual; they should never notice the move.
- Engineers move the traffic step by step and can roll back at any step.

**Facts from the question:** 3,000 reads/s, 300 writes/s, p99 of 100 ms or less.

**Assumptions**

- The table holds about 200 million rows, about 1 kB each, so about 200 GB *(assumption)*.
- The old database has a change log (the write-ahead log or binlog) that a change-data-capture tool can read *(assumption, true for PostgreSQL and MySQL)*.
- The new store's data model (keys, item shape) has already been designed *(assumption)*.

**Out of scope:** migrating more than one table at once, and changing the application's features during the move.

## 2. Define requirements

**Functional requirements**

1. Copy all existing rows to the new store (the **backfill**).
2. Keep the new store up to date with every change made while the move is in progress (**change data capture**).
3. Compare the two copies before trusting the new one.
4. Move reads, then writes, to the new store gradually.
5. Roll back at any step.

**Non-functional requirements**

- **Scale:** 3,000 reads/s and 300 writes/s throughout *(from the question)*.
- **Latency:** p99 of 100 ms or less, before, during and after the move *(from the question)*.
- **Availability:** no planned downtime *(from the question)*.
- **Durability:** the old database can be restored to any point in time during the move *(from the task: continuous backups)*.
- **Consistency:** the new store may lag the old one by seconds during the move, never more *(assumption)*.
- **Safety of the rollout:** each code change reaches a small share of servers first *(from the task: canary or blue-green)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Old database load | 3,000 reads ÷ (2 copies × 3,000) + 300 writes ÷ 1,000 | 50% + 30% = 80% | At the edge of comfortable. The backfill must be throttled so it doesn't push it over. |
| New store load (CDC only) | 300 writes × 3 copies ÷ (3 nodes × 10,000) | 3% | Plenty of room for the backfill and, later, all the reads. |
| New store after the switch | (3,000 + 300 × 3) ÷ 30,000 | 13% | Three nodes are enough. |
| App servers | 3,300 ÷ (4 × 1,000) | 82.5% (busy) | Four, as graded; above 80% the canvas doubles app time. Five (66%) recommended. |
| Backfill time | 200 million rows ÷ 2,000 rows/s | ≈ 28 hours | Throttled to a rate the old database can bear; runs in the background. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write (old database) | LB 2 + app 20 × 2 (busy) + SQL 10 | 52 ms, under 100 ms |
| Same with five app servers | 2 + 20 + 10 | 32 ms |

**What this tells us:** the old database is already at 80%, so the backfill must be throttled; at 2,000 rows a second, copying 200 million rows takes about 28 hours. The new store has plenty of room (13% after the switch). The app servers at 82.5% are the other busy part: a fifth one keeps reads around 32 ms throughout the move.

## 4. Identify the main flows

1. **Normal traffic during the move.** Reads and writes keep going to the old database; change data capture copies each change to the new store.
2. **Backfill.** A background job copies existing rows, skipping any that CDC already updated with a newer change.
3. **Shadow reads.** For a sample of reads, the app also reads the new store and logs differences.
4. **Switch reads, then writes,** step by step behind flags.
5. **Roll back.** Flip the flag back at any step.

**Edge cases**

- **A row changes while the backfill copies it:** the log position stored with each item makes the newer change win.
- **CDC connector stops:** it resumes from its last position; lag alerts fire.
- **The new store returns a different answer:** found in the shadow phase, before users see it.
- **Write switch with rollback:** reverse CDC keeps the old database current.

## 5. Define APIs or system interfaces

Customers' API doesn't change. The interfaces that matter are internal:

```
Change stream (CDC → new store), one event per committed row change:
{ "op": "update", "table": "orders", "key": 81234, "lsn": "0/3A1F2C8", "after": { ...row... } }

Feature flags read by the app (changed without a deploy):
orders.read_source   = "old" | "shadow" | "new"   with a percentage, e.g. new for 10%
orders.write_target  = "old" | "new"
```

`lsn` is the position in the old database's log. The writer applies an event only if its `lsn` is newer than the one stored with the item, so replaying events after a crash is harmless.

## 6. Define the data model

**Old (SQL):** `orders(id PK, customer_id, status, total, updated_at, …)` with its existing indexes.

**New (NoSQL):**

```
partition key: order_id
fields:        customer_id, status, total, updated_at, source_lsn
secondary index: customer_id → order_ids   (for "my orders")
```

`source_lsn` records which change produced the item, so older events never overwrite newer ones. The NoSQL store was chosen (by the question) because simple lookups by key are the main access pattern and it scales by adding nodes.

**Access patterns**

- CDC: read the old database's change log in commit order; upsert each change into the new store with its `lsn`.
- Backfill: read `orders` in key order in throttled pages; skip an item whose stored `source_lsn` is newer.
- Shadow read: for a sample of requests, read both stores and log differences.
- After the switch: `order_id` lookups, and "my orders" through the `customer_id` secondary index.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 4:** serve traffic and read the `read_source` / `write_source` flags (a fifth is recommended).
- **Old SQL database (primary + replica):** the source of truth until writes switch; continuous backups allow a restore to any moment.
- **CDC connector:** copies every committed change to the new store, and later runs in reverse.
- **Backfill job:** copies existing rows at a rate the old database can bear.
- **New NoSQL store (3 nodes):** the destination; serves reads and then writes behind the flags.

**The phases**

1. **Start change data capture first.** A CDC connector reads the old database's log and writes every change to the new store. Starting it before the backfill means no change made during the backfill is missed.
2. **Backfill.** A background job copies existing rows in key order, throttled (for example 2,000 rows/s). If a row was already written by CDC with a newer `lsn`, the backfill copy is skipped.
3. **Catch up.** When the backfill finishes, CDC keeps the new store a few seconds behind the old one.
4. **Shadow reads and compare.** The app still answers from the old database, but also reads the new store for a sample of requests and logs any difference. Fix the mapping until the difference rate is zero.
5. **Switch reads.** Behind the flag: 1%, then 10%, 50%, 100% of reads come from the new store. Roll back by setting the flag to "old".
6. **Switch writes.** Writes go to the new store; a reverse CDC (new → old) keeps the old database current, so rollback is still possible.
7. **Retire.** After a few weeks with no rollback, stop the reverse stream and drop the old table.

The code that reads the flags is shipped with **canary** deploys: one of the four app servers first, then all.

## 8. Deep-dive into the hardest parts

**How do you know the copies match before switching?**

- **Shadow reads:** for a sample (say 5%) of real reads, fetch from both stores and compare the fields that matter. Record mismatches with the key.
- **Bulk checksums:** for each key range (for example 10,000 ids), compute a hash over the rows on both sides and compare. A mismatch narrows down to the bad range quickly.
- **Row counts** per day of `updated_at`, which catch whole missing batches.

Switch reads only when mismatches stay at zero for a few days, excluding changes made in the last few seconds (CDC lag).

**Why CDC instead of having the app write to both stores (dual writes)?** With dual writes, a crash between the two writes leaves them different, and there is no record of which one is right. CDC reads the old database's own log, so the new store gets exactly what was committed, in commit order, and it can resume from the last `lsn` after a crash.

**Alternatives:** a "big bang" copy during a maintenance window (simplest, but the question forbids downtime); dual writes with a nightly reconciliation job (no CDC tool needed, but drift is found late).

**Alternative considered:** a "big bang" copy during a maintenance window: stop writes, copy, switch. It is the simplest, but the question forbids downtime, and if the new store misbehaves after the switch, going back means losing everything written since.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Many small phases:** each step is reversible, but the move takes weeks and the team runs two stores meanwhile.
- **CDC:** exact and ordered, but adds a connector to operate and a few seconds of lag.
- **Throttled backfill:** protects the old database (already at 80%), but takes about a day.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| New store returns wrong or slow data | Nothing after the flag flips back | Set `read_source = old`; reads go back to the old database in seconds. |
| CDC connector stops | Nothing (reads still old) | It resumes from its last `lsn`; the lag alert fires if it is behind. |
| Bad mapping corrupts data in the new store | Nothing (shadow phase) | Fix the code; re-run the backfill for affected keys. |
| Old database corrupted during the move | Possible errors | Continuous backups: restore to the moment before the fault. |
| Bad deploy of the flag code | One canary server misbehaves | Canary is rolled back before it reaches the others. |

**Availability:** the question sets no availability target but forbids planned downtime, and the design has none: every phase runs while the site serves traffic, and every switch is a flag that can be set back in seconds. The old database remains the single point of failure during the move; continuous backups protect its data.

**Security, privacy and abuse protections**

- **The CDC connector has read-only access** to the change log and write access only to the new store.
- **Data in transit and in both stores is encrypted;** the old copy is deleted securely at the end.
- **Comparison logs** contain keys, not personal field values.

## 10. Cover operations and validate the design

**What to watch**

- CDC lag (seconds behind the old log).
- Backfill progress and rate.
- Shadow mismatch rate (must reach zero before switching).
- p99 per store, old database load (80% today) and error rate by flag value.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Copy existing rows | Throttled backfill, skipping rows CDC already updated. |
| Keep up to date | CDC from the old database's log (SQL database → NoSQL store). |
| Compare | Shadow reads, range checksums, counts. |
| Gradual switch | Flags for reads, then writes; canary deploys for the code. |
| Roll back | Flags flip back; reverse CDC after the write switch; continuous backups. |
| 3,000 reads/s, 300 writes/s | Old database 80%, new store 3% (13% after the switch), app 82.5%. |
| p99 ≤ 100 ms | Canvas estimate: 52 ms (32 ms with five app servers). |

**Summary:** start change data capture, backfill behind it, prove the copies match with shadow reads, then move reads and writes one flag step at a time, with backups and reverse replication keeping every step reversible.

**Next improvement:** a fifth app server for headroom, and an automated comparison job that blocks the next flag step while mismatches are above zero.

**Limitations:** the move takes weeks and runs two stores meanwhile.

**If requirements grow:** reuse the same pipeline (CDC, backfill, shadow, flags) for each remaining table.
