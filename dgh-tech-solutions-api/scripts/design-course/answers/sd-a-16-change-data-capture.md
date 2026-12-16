# Keeping search in sync with change data capture: model answer

## 1. Clarify the problem and scope

**What we are designing:** how product changes reach the search index. Today the app writes each product to SQL and then to the search index; when the second write fails, search shows deleted products or misses new ones, and nobody notices for days.

**Users and main use cases**

- Shoppers search products (reads from the search index).
- Staff create, edit and remove products (writes to the database).

**Facts from the question:** 4,000 searches/s, 400 product writes/s, p99 of 100 ms or less.

**Assumptions**

- About 2 million products, 2 kB each in the index *(assumption)*.
- Search may lag the database by a second or two, not more *(assumption)*.
- The database exposes its change log to a CDC connector *(assumption)*.

**Out of scope:** search ranking and the search UI.

## 2. Define requirements

**Functional requirements**

1. Staff write products to the database only.
2. Every committed change (create, update, delete) reaches the search index.
3. Shoppers search the index.
4. The index can be rebuilt from scratch without downtime.

**Non-functional requirements**

- **Scale:** 4,000 reads/s and 400 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Consistency:** search follows the database within about a second; never permanently wrong *(assumption)*.
- **Durability:** the database is the source of truth; the index can always be rebuilt from it *(assumption)*.
- **Availability:** the database should fail over; the graded design has no replica (see step 9).

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Search index | (4,000 reads + 400 writes) ÷ (3 × 2,000) | 73% | Three search nodes are enough. |
| Database | 400 writes ÷ 1,000 | 40% | Fine; no reads go to it. |
| Change events | 400/s | One per committed change | One queue partition (8%). |
| Workers | 400 ÷ (10 × 50) | 80% | Ten workers. |
| App servers | 4,400 ÷ (5 × 1,000) | 88% (busy) | Five, as graded; **six** (73%) recommended. |
| Full rebuild | 2,000,000 ÷ 2,000 docs/s | ≈ 17 minutes | Rebuilding is cheap enough to rehearse. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Search | LB 2 + app 20 × 2 (busy) + search 15 | 57 ms, under 100 ms |
| Write a product | 2 + 40 + SQL 10 | 52 ms |
| With six app servers | search 37 ms, write 32 ms | |

**What this tells us:** the volumes are modest: 400 changes a second, and a full rebuild of 2 million documents takes about 17 minutes. So the problem is not throughput but agreement between two stores. Reading the database's change feed instead of writing twice removes the disagreement completely. The app servers are the busiest part at 88%; a sixth one brings search to about 37 ms.

## 4. Identify the main flows

1. **Staff save a product.** The app writes it to the database and responds. That's all the app does.
2. **The change travels.** The CDC connector reads the committed change from the database log and puts it on the queue.
3. **The index is updated.** A worker takes the change and upserts (or deletes) the product document in the search index, using the row's version.
4. **A shopper searches.** The app queries the search index and returns results.

**Edge cases**

- **Two quick edits to the same product:** they arrive in log order; the version check stops an older change overwriting a newer one if they are ever reordered.
- **A deleted product:** a delete event removes the document; a later stray update with an older version is ignored.
- **Worker crash:** the change is redelivered; upserts by id and version are idempotent.
- **Search index down:** changes wait in the queue; search falls back to "temporarily unavailable" or a simple database query.

## 5. Define APIs or system interfaces

```
PUT /products/{id}            (staff)    { name, price, category, … }    200 | 400 | 409 version conflict
DELETE /products/{id}         (staff)    204
GET /search?q=lamp&category=home&cursor=…   200 { items, nextCursor }

Change event (CDC → queue):
{ "table": "products", "op": "update", "id": 812, "version": 14, "lsn": "0/7A1C", "after": { … } }
```

## 6. Define the data model

**Database:** `products(id PK, name, description, price, category, status, version, updated_at)`.

**Search document:** `{ id, name, description, category, price, version }`, indexed for full text on name and description, filterable by category. The worker writes it with **external versioning**: the index accepts a write only if its `version` is higher than the stored one.

**Index alias:** searches use `products` (an alias) that points to the current physical index (`products_v7`), so a rebuild can swap it.

**Access patterns**

- Write a product: `UPDATE products SET ..., version = version + 1` in SQL only.
- Change feed: every committed change, in commit order, goes to the queue keyed by product id.
- Worker: write the search document with external versioning (only if `version` is higher); a delete removes the document.
- Search: full-text query on the `products` alias.
- Rebuild: copy all products into `products_v8` while CDC keeps flowing, then switch the alias.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 5:** write products to SQL and run searches against the index (a sixth server is recommended).
- **SQL database:** the source of truth for products.
- **Queue (the change feed):** every committed change from the database log, in order.
- **Workers × 10:** turn changes into search documents and drop drafts and internal fields.
- **Search index (3 nodes):** full-text search, behind an alias so it can be rebuilt and swapped.

- **Write path:** Client → LB → App → **SQL database** (writes only).
- **Sync path:** Database → **Queue** (the change feed) → **Workers** → **Search index**.
- **Read path:** Client → LB → App → **Search index** (reads only).

The app never writes to the search index, so the two can no longer disagree because one of two writes failed.

**Change flow**

1. The app commits the product change to SQL, about 52 ms (32 ms with six app servers).
2. The CDC connector reads the change from the database log and puts it on the queue.
3. A worker builds the search document and writes it with the row's `version`; an older version is ignored.
4. Search shows the change, usually within a second.

## 8. Deep-dive into the hardest parts

**Why CDC fixes the dual-write problem.** With dual writes, the app does two writes to two systems with no shared transaction: if the second fails (or the app crashes between them), they differ and nothing remembers it. CDC reads the database's own log, which contains every committed change, in commit order, exactly as stored. If the database committed it, it will reach the index; if it rolled back, it never appears. Failures become **delays** that recover automatically, not permanent differences.

**How long can search lag, and how to measure it.** Normally under a second. Measure **lag = now − commit time of the last change applied to the index**, per partition, and alert above (say) 30 seconds. Also check correctness: a nightly job compares counts and a sample of documents between the database and the index.

**Rebuilding the index from scratch.**

1. Create a new index (`products_v8`).
2. Note the current log position, then bulk-load a snapshot of the table into the new index (about 17 minutes).
3. Replay changes from the noted position until the new index is caught up.
4. Switch the alias `products` to `products_v8`; delete the old one later.

Searches keep using the old index until the switch, so there is no downtime.

**Alternatives:** a transactional outbox (the app writes an event row in the same transaction; a relay publishes it), which gives business-level events instead of row changes; or polling `updated_at`, which is simpler but misses deletes and adds load.

**Alternative considered:** polling: a job reads `products WHERE updated_at > last_run` every minute. It needs no CDC connector, but it misses deleted rows, adds query load, and can skip changes whose clocks or transactions overlap the boundary.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **CDC:** never misses a committed change, but search is eventually consistent (about a second behind) and the CDC connector is one more system to run.
- **Row-level events:** easy and complete, but tied to the table layout; a schema change needs the worker updated.
- **Single database (as graded):** a single point of failure; write availability is about 99.89% on the canvas. Add a replica with failover.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Search index node down | Slightly slower search | Replicas in the index cluster. |
| Whole index unavailable | Search errors or a simple fallback | Changes wait in the queue; applied when back. |
| CDC connector stops | Search goes stale | Restarts from its last log position; lag alert. |
| Worker bug corrupts documents | Wrong results | Fix, then rebuild the index (17 minutes). |
| Database primary down | Product edits fail | Add failover (currently none). |

**Availability:** the question sets no availability target. If the search index is down, changes wait in the queue and are applied when it returns. The database is the single point of failure: as graded it has no replica, so write availability is about 99.89% on the canvas. Adding a replica with failover is the first fix.

**Security, privacy and abuse protections**

- **Only published products** and public fields are copied to the index; the worker filters drafts and internal fields (cost price).
- **The CDC connector** has read-only access to the log; workers have write access only to the index.
- **Search input** is length-limited and escaped; per-IP rate limits stop scraping.

## 10. Cover operations and validate the design

**What to watch**

- CDC lag in seconds (alert above 30 s).
- Queue depth and age; worker errors.
- Index document count vs database count.
- Search p99 and app load (88%).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| App writes only to the database | App → DB (writes); App → search (reads only). |
| Every change reaches search | DB → Queue → Workers → Search index, from the log. |
| Search reads | App → search index, 73% busy. |
| Rebuild without downtime | New index + replay + alias swap. |
| 4,000 reads/s, 400 writes/s | Search 73%, DB 40%, workers 80%. |
| p99 ≤ 100 ms | Canvas estimates: 57 ms search, 52 ms write (37 and 32 with six app servers). |

**Summary:** stop dual writes. The app writes only to the database; the database's change feed goes through a queue to workers that update the index idempotently, with lag monitored and a rehearsed rebuild.

**Next improvement:** a replica with failover for the database, a sixth app server, and the nightly comparison job turned into an alert.

**Limitations:** search is about a second behind; the database is still a single point of failure; app servers are busy.

**If requirements grow:** database failover, a sixth app server, more queue partitions keyed by product id, and the same change feed reused for caches and analytics.
