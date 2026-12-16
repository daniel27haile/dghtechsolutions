# Investigate a slow search endpoint: model answer

## 1. Clarify the problem and scope

**What we are designing:** not a new system but a way to **find and fix** a slow product-search endpoint. Nobody knows whether the time goes to the API code, the query, a missing index or the network, because there is no monitoring.

**Users and main use cases**

- Shoppers search products.
- Engineers need to see where each request spends its time.

**Facts from the question:** 1,500 searches/s, 50 writes/s, p99 of 100 ms or less, no monitoring today.

**Assumptions**

- The search query filters products by category and name *(assumption)*.
- Tracing a sample of requests (for example 10%) gives enough data *(assumption)*.

**Out of scope:** replacing SQL with a search engine; that is a later option if queries get more complex.

## 2. Define requirements

**Functional requirements**

1. Search returns matching products, as today.
2. Monitoring collects **distributed traces** from the app servers and the database *(from the task)*.
3. Find the slow part and fix it *(from the task)*.

**Non-functional requirements**

- **Scale:** 1,500 reads/s and 50 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Low overhead:** monitoring must not noticeably slow requests *(assumption)*.
- **Security:** traces must not record personal data or full query parameters with secrets *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Database, no index | 1,500 ÷ 150 reads/s (canvas capacity without an index, 200 ms each) | 1,000% | Ten times over capacity: requests queue and time out. |
| Database, with index | 1,500 ÷ 3,000 + 50 ÷ 1,000 | 50% + 5% = 55% | Comfortable. |
| App servers | 1,550 ÷ 3,000 | ≈ 52% | The app was never the problem. |
| Trace volume | 1,500 × 10% sampled × ~5 spans | 750 spans/s | Small for a tracing system. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Search before (no index) | 2 + 20 + 200 (+ queueing at 1,000%) | 222 ms+, and failing |
| Search after | 2 + 20 + 10 | 32 ms, under 100 ms |

**What this tells us:** the time goes to the database: without an index each search takes 200 ms of database time and the database is ten times over capacity, so requests queue and fail. With the index it is 55% busy and a search takes about 32 ms. The numbers point at one fix, but only measurement proves it, which is why monitoring comes first.

## 4. Identify the main flows

1. **A search request (traced).** The load balancer starts a trace id; each app server span and database query records its time under that id.
2. **Investigate.** The engineer opens slow traces (p99), sees which span takes the time (here the database query), and runs EXPLAIN on it.
3. **Fix and confirm.** Add the missing index or rewrite the query, deploy, and compare p99 before and after.

**Edge cases**

- **Slowness only for some queries** (long search terms, big categories): traces are sampled with all slow requests kept, so rare slow cases are not missed.
- **The time is between spans** (network, waiting for a connection): the trace shows the gap; check connection pools.
- **Fixing one query makes another slower:** compare traces for all search types after the change.
- **Tracing overhead:** sampling keeps it to a few percent.

## 5. Define APIs or system interfaces

The public API is unchanged:

```
GET /products/search?category=shoes&q=trail   → 200 { results: [...], nextCursor }
400 empty query; 429 too many requests
```

**Telemetry interfaces:**

- Each service sends **spans** (timed steps: "HTTP handler", "SQL query", "call to X") with a shared **trace id**, using a standard such as OpenTelemetry.
- The trace id travels between services in a header (`traceparent`), so one request's spans join into one trace.
- The database reports slow-query logs and metrics (CPU, rows examined) to the same monitoring system.

## 6. Define the data model

**The products table and the fix:**

```
products(id PK, category_id, name, price, ...)

-- the slow query
SELECT id, name, price FROM products
WHERE category_id = ? AND name ILIKE 'trail%'
ORDER BY name LIMIT 20

-- the fix
CREATE INDEX products_category_name ON products (category_id, lower(name));
```

(The query then filters on `lower(name) LIKE 'trail%'` so the index applies.)

**Trace data:** `trace(trace_id)`, `span(trace_id, span_id, parent_id, name, start, duration, attributes)`, kept for about 7 days *(assumption)*.

**Access patterns**

- The slow search: `products WHERE category_id = ? AND lower(name) LIKE 'trail%' ORDER BY name LIMIT 20` (1,500/s).
- After the fix, the `(category_id, lower(name))` index finds the 20 rows directly.
- Product changes (50/s) update the index automatically.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads searches over the app servers.
- **App servers × 3:** run the search and send traces and metrics.
- **SQL database:** stores products; the new index is the fix.
- **Monitoring:** collects metrics, logs and sampled traces in the background, so we can see where each request's time goes.

Client → Load balancer → 3 App servers → SQL database, with the app servers and the database sending telemetry to **Monitoring**. Telemetry is sent asynchronously and in batches, so it doesn't add to request time.

**Investigation flow**

1. Turn on tracing. Each traced search shows a waterfall: total 230 ms = handler 3 ms + **SQL 210 ms** + serialization 2 ms + network 15 ms (illustrative).
2. The database span dominates. Run `EXPLAIN ANALYZE` on that query: it shows a **sequential scan** (reading every row) of the products table.
3. Add the index (built online so the table stays usable).
4. Compare p99 before and after.

## 8. Deep-dive into the hardest parts

**Which measurements tell you where the time goes?**

- **Per-span timings** in traces: which step is slow (API, query, external call, network).
- **Query plans** (`EXPLAIN ANALYZE`): *why* the query is slow (sequential scan, sort on disk, wrong index).
- **Database metrics:** CPU, rows examined per query, lock waits, connection pool waiting time. A full pool looks like "slow database" in traces but is really "too few connections".
- **Percentiles, not averages:** p50 and p99 separately. A 30 ms average can hide a 2 s p99.

Guessing without these leads to the classic mistakes: adding app servers (the app was at 52%) or a cache (hiding a missing index instead of fixing it).

**Confirming the fix worked**

1. Before/after p99 for the search endpoint, over the same time of day.
2. Traces show the SQL span at a few milliseconds.
3. `EXPLAIN` shows an index scan; rows examined drop from the whole table to about 20.
4. Database CPU falls sharply.
5. Keep an **alert** on search p99 above 100 ms, so the next regression is caught in minutes, not by users.

**Alternative considered:** adding a cache in front of search without investigating. It might hide the problem for popular searches, but the long tail would still hit a database that is 10 times overloaded. Measure first, then fix the cause.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Tracing overhead:** a little CPU and network per request. **Sampling** (keep 10% of traces, plus all slow and failed ones) keeps it small.
- **The index:** makes writes slightly slower (50/s, negligible) and uses disk, in exchange for a 1,000% → 55% drop in database load.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Monitoring down | Nothing: telemetry is sent asynchronously and dropped if it can't be delivered | Requests never wait on monitoring. |
| Index build locks the table | Search pauses during build | Build concurrently/online. |
| Database down | Search fails | Single point of failure (no availability target); next step: replica with failover. |
| One app server down | Others at about 78% | Fine. |

**Availability:** the question sets no availability target. The database is a single point of failure; once it is no longer overloaded, its biggest risk is a crash, so a replica with failover is the next step. Monitoring being down does not affect searches.

**Security, privacy and abuse protections**

- **Traces and logs must not contain personal data** or secrets: search terms may be kept, but user ids are hashed.
- **Access to the tracing tool** is limited to engineers and logged.
- **Retention** of 7–14 days, then deleted.

## 10. Cover operations and validate the design

**What to watch**

- Search p50 and p99; alert if p99 is above 100 ms for 5 minutes.
- Error rate.
- Database CPU and the slow-query log; rows examined per query.
- Connection pool wait time (requests waiting for a database connection).
- A dashboard per endpoint, built from traces.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Search works | Same API. |
| Distributed traces from app and database | Monitoring block with traces; both send telemetry. |
| Find and fix the slow part | Trace → SQL span → `EXPLAIN` → index. |
| 1,500 reads/s, 50 writes/s | Database 55%, app 52%. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms, confirmed by before/after p99. |

**Summary:** measure first: traces point to the database, the query plan shows a scan, and one index brings the database from 1,000% to 55%.

**Next improvement:** keep the alerts and traces permanently, add a slow-query report to every release, and add a database replica with failover.

**Limitations:** tracing shows where time goes, not why the code is slow inside a span; that needs profiling.

**If requirements grow:** a search index instead of SQL LIKE queries, alerts on p99 per endpoint, and continuous profiling.
