# Like and view counters at scale: model answer

## 1. Clarify the problem and scope

**What we are designing:** like and view counters. Today every like and view runs `UPDATE posts SET likes = likes + 1` in SQL: 20,000 increments a second, mostly on a few popular posts. Those rows are locked constantly and the database falls over.

**Users and main use cases**

- Users like posts (once each) and view posts (counted every time).
- Everyone sees counts on posts.

**Facts from the question:** 20,000 count reads/s, 20,000 increments/s (mostly on a few posts), p99 of 100 ms or less.

**Assumptions**

- Counts may lag a few seconds and show rounded values for big numbers ("12.4K") *(assumption)*.
- View counts can be approximate; like counts must be correct per user (no double likes) *(assumption)*.
- Each worker can apply about 2,000 increments/s *(assumption; set on the canvas)*.

**Out of scope:** ranking and recommendations based on counts.

## 2. Define requirements

**Functional requirements**

1. Record likes (one per user per post; unlike allowed) and views.
2. Show each post's like and view counts.

**Non-functional requirements**

- **Scale:** 20,000 increments/s and 20,000 reads/s, concentrated on hot posts *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Freshness:** counts within about 5 seconds *(assumption)*.
- **Accuracy:** likes exact per user eventually; views approximately right *(assumption)*.
- **Durability:** a like, once accepted, is not lost *(assumption)*.
- **Security:** likes require a signed-in user; views are rate-limited per client to stop inflation *(assumption)*.
- **Availability:** no target in the question; the design has no single point of failure *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Hot post in SQL | e.g. 5,000 increments/s on one row | One row lock, one at a time | Each update waits for the previous one: the cause of the outage. |
| Queue | 20,000 ÷ (5 partitions × 5,000) | 80% | Five partitions. |
| Workers | 20,000 ÷ (12 × 2,000) | ≈ 83% (busy) | 12 workers drain 24,000/s; a 13th adds headroom. |
| Counter store (canvas) | (1,000 reads + 20,000 writes × 3 copies) ÷ (8 × 10,000) | ≈ 76% | The canvas counts every increment as a write. |
| With 1-second batching | one write per (post, shard) per second | far fewer writes | Batching is what really keeps the store calm (section 8). |
| Count reads reaching the store | 20,000 × (1 − 0.95) | 1,000/s | The cache takes the rest. |
| App servers | 40,000 ÷ 50,000 | 80% | 50 instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read count, average | 2 + 20 + 1 + 5% × 5 | ≈ 23 ms |
| Read count, p99 (a miss) | 2 + 20 + 1 + 5 | 28 ms |
| Like or view | 2 + 20 + 1 + 5 (enqueue) | 28 ms, under 100 ms |

**What this tells us:** the trouble is concentration, not total volume: thousands of increments a second on one row means one row lock taken one at a time. Moving increments through a queue to workers that batch them each second, and spreading each post's count over 16 shard items, removes the contention. The workers are the busiest part at about 83%. A like still takes about 28 ms because it only waits for the enqueue.

## 4. Identify the main flows

1. **Like a post.** The app inserts (post, user) into likes; only if the row is new does it queue a +1 event.
2. **View a post.** A view event is queued (no uniqueness check).
3. **Count.** Workers collect events for about a second, add them up per post, and add the totals to one of the post's counter shards.
4. **Show counts.** The app reads cached totals; on a miss it sums the post's shards.

**Edge cases**

- **Double-tap like:** the second insert hits the unique key; nothing is queued.
- **Unlike:** delete the like row and queue a −1.
- **Event delivered twice:** the worker's batch has an id; a repeated batch is ignored, so totals stay exact.
- **Counts briefly behind:** about a second, which users don't notice.

## 5. Define APIs or system interfaces

```
PUT    /posts/{id}/like         → 204    (idempotent: liking twice changes nothing)
DELETE /posts/{id}/like         → 204
POST   /posts/{id}/views        → 202    (rate-limited per client)
GET    /posts/{id}/counts       → 200 { likes: 12408, views: 1930221, asOf }
```

Errors: `401` liking without signing in; `404` unknown post; `429` too many view events.

**Increment event (queue message):** `{ postId, kind: "view" | "like" | "unlike", delta: +1/-1, at }`.

## 6. Define the data model

**Who liked what (the source of truth for likes):**

```
likes(post_id, user_id, created_at, PRIMARY KEY (post_id, user_id))   -- NoSQL or SQL
```

**Sharded counters (NoSQL):**

```
key:   {post_id}#{shard}         shard = 0..15, chosen at random per batch
value: { likes: 812, views: 120331 }
```

A post's total is the sum of its 16 shard items. Splitting one post's count over 16 items spreads its writes over 16 partitions instead of one.

**Cache:** `counts:{post_id}` → `{ likes, views }`, TTL 5 s.

**Access patterns**

- Like: `INSERT INTO likes (post_id, user_id)`; only a new row enqueues `+1`. Unlike: delete the row; only an existing row enqueues `−1`.
- Worker: every second, add up events per post and write one increment to `{post_id}#{random shard 0..15}`.
- Read counts: cache `counts:{post_id}` (TTL 5 s); on a miss, read and sum the post's 16 shard items.
- Nightly: recount likes from `likes` and correct the counters.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 50:** record likes, enqueue increments and serve counts.
- **Queue (5 partitions):** absorbs 20,000 increments a second, so bursts never reach the store directly.
- **Workers × 12:** batch a second of events and write one increment per post.
- **Counter store (NoSQL, 8 nodes):** counts split into 16 items per post, spreading a hot post over 16 partitions.
- **Cache:** summed counts for 5 s, answering 95% of reads.
- **Likes table:** who liked what; the source of truth for like counts.

- **Increments:** Client → Load balancer → App → **Queue** → **Workers** → **Counter store** (keys `post_id#shard`).
- **Reads:** App → **Cache** (95% hits) → on a miss, read and sum the post's shard items.

**Like flow**

1. The app writes `likes(post_id, user_id)`.
2. If the row is new, it enqueues `+1` and returns, about 28 ms; a repeat tap enqueues nothing.
3. The client updates the number on screen straight away.

**Worker flow**

1. A worker buffers events for about 1 second.
2. It adds them up per post.
3. It writes one increment per post to a random shard item.

## 8. Deep-dive into the hardest parts

**Batching and sharding: why this fixes the hot row.**

- **Batching:** a hot post with 5,000 views/s becomes one `+5000` write per second from each worker that saw its events, instead of 5,000 writes.
- **Sharding the key:** even batched writes for one post spread over 16 items (`post_id#0 … #15`), so no single partition takes all of them.
- **Reading:** summing 16 small items is cheap, and the 5-second cache means it happens rarely.

Workers acknowledge queue messages only after their batch is written, so a crash means the batch is redelivered. A redelivered batch could be applied twice. For views, an occasional over-count is acceptable. For likes, the `likes` table is the truth, and a nightly job recounts likes per post and corrects the counter.

**Does a like count need to be exact and instant?** No. Nobody can tell 12,408 from 12,411, and big numbers show as "12.4K". What matters is that **your own** like shows immediately: the client updates the number locally on tap. Counts within a few seconds and correct over time is the right target, and it's what makes the queue and batching acceptable.

**Preventing one user liking twice.** The primary key `(post_id, user_id)` on `likes` allows one row per user per post. `PUT` is idempotent: the second like finds the row already there and enqueues nothing. Only a new row produces `+1`, so counts can't be inflated by repeated taps or retries.

**Alternative considered:** keep `UPDATE posts SET likes = likes + 1` but add a cache in front of reads. Reads get faster, but the writes, which are what lock the hot row, are unchanged, so popular posts still bring the database down.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async counting:** counts lag a few seconds, in exchange for removing row-lock contention entirely.
- **Sharded counters:** writes spread out; reads must sum 16 items (cached).
- **At-least-once batches:** possible rare over-counting of views; likes corrected from the `likes` table.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Workers fall behind | Counts lag longer | Queue buffers; add workers (12 at 83%). |
| Worker crash | Nothing (counts catch up) | Batch redelivered; nightly like recount. |
| Cache node down | Slightly more store reads | Second node. |
| Counter store node down | Nothing | 3 copies per item. |
| Queue down | Likes still recorded in `likes`; counts pause | Recount from `likes`; views during the outage may be lost (acceptable). |

**Availability:** the question sets no availability target, and the design has no single point of failure. If the workers or the queue are down, likes are still recorded in `likes` and the counts catch up (or are recounted) later; only views during a queue outage may be lost, which is acceptable.

**Security, privacy and abuse protections**

- **Likes need a signed-in user;** rate limits and bot detection stop fake likes.
- **Views counted with simple deduplication** (same user and post within a few minutes) to resist inflation.
- **Counter store is internal only.**

## 10. Cover operations and validate the design

**What to watch**

- Queue backlog and event age.
- Worker batch size and write rate.
- Counter store load per partition (shards should be even).
- Difference between counters and nightly recounts; view rate per client (abuse).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Record likes and views | Likes table + queue → workers → counters. |
| One like per user | `PRIMARY KEY (post_id, user_id)`; only new rows count. |
| Show counts | Cache → sum of shard items. |
| 20,000 increments/s and reads/s | Queue 80%, workers 83%, store 76% (canvas), cache 40%, app 80%. |
| p99 ≤ 100 ms | Canvas estimate: about 28 ms. |

**Summary:** stop updating one hot row: record likes as unique rows, send increments through a queue, let workers batch them into a counter split over 16 items, and read counts from a short-lived cache.

**Next improvement:** a 13th worker, adaptive sharding (more shards only for hot posts), and approximate unique-viewer counts with HyperLogLog.

**Limitations:** counts are eventually consistent (about a second).

**If requirements grow:** more queue partitions and workers, more shards per hot post, and approximate unique-viewer counts (HyperLogLog).
