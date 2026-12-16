# One hot key: model answer

## 1. Clarify the problem and scope

**What we are designing:** protection against a **hot key**, one item read far more than any other. A celebrity's post goes viral: 30,000 reads/s for one key. All copies of a key live on the same partition, which handles about 10,000 reads/s, so adding nodes doesn't help.

**Users and main use cases**

- Millions of people open the viral post.
- The author (or counters) occasionally update it.

**Facts from the question:** 30,000 reads/s (almost all for one key), 100 writes/s, p99 of 50 ms or less, one partition handles about 10,000 reads/s.

**Assumptions**

- Showing the post up to 30 seconds old is fine (likes and comment counts can lag) *(assumption)*.
- The cache can hold the hot item on every cache node *(assumption, as in the task)*.

**Out of scope:** the like/comment counters themselves (see the counters exercise).

## 2. Define requirements

**Functional requirements**

1. Read a post by id.
2. Update a post (edits, counts).

**Non-functional requirements**

- **Scale:** 30,000 reads/s, mostly one key; 100 writes/s *(from the question)*.
- **Partition limit:** reads reaching the store for that key stay under 10,000/s *(from the task)*.
- **Latency:** p99 of 50 ms or less *(from the question)*.
- **Freshness:** at most 30 s stale *(assumption)*.
- **Durability:** the store remains the source of truth; caches can be lost *(assumption)*.
- **Availability:** no target in the question; the design has no single point of failure *(see section 9)*.
- **Security:** unchanged by this design *(nothing new is exposed)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Without a cache | 30,000 reads on one partition ÷ 10,000 | 300% | That partition melts down; more nodes don't help. |
| Reads reaching the store | 30,000 × (1 − 0.95) | 1,500/s | 15% of one partition: safe. |
| Store load overall | (1,500 + 100 × 3) ÷ (10 × 10,000) | ≈ 2% | Ten nodes are mostly idle. |
| Cache | 30,100 ÷ (2 × 50,000) | ≈ 30% | Two nodes, each holding the hot item. |
| App servers | 30,100 ÷ 40,000 | ≈ 75% | 40 instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read, average | 2 + 20 + 1 + 5% × 5 | ≈ 23 ms |
| Read, p99 (a miss) | 2 + 20 + 1 + 5 | 28 ms, under 50 ms |

**What this tells us:** one key at 30,000 reads a second would run its partition at 300%, and adding nodes does nothing because all copies of a key live on the same partition. A cache with 95% hits brings the partition down to 1,500 reads a second (15%). Copying the hot item to every cache node keeps any one cache node from becoming the new hot spot. The app servers are the busiest part at about 75%.

## 4. Identify the main flows

1. **Read a post.** The app checks its cache; for known hot keys it also keeps a copy in its own memory for a second or two; on a miss, one request refills the cache from the store.
2. **Update a post.** The app writes to the store and then writes the new value into the cache (refresh, not delete).
3. **A post becomes hot.** Request counts per key reveal it; it gets replicated cache copies (`post:{id}#1..#N`) and a local copy on each app server.

**Edge cases**

- **Cache entry expires under 30,000 reads/s:** without protection every request would miss at once (a stampede). One request refills while the others get the slightly old value.
- **Counts on a viral post** (likes) change constantly: show a value refreshed every second rather than exact.
- **A hot key that cools down:** its extra copies expire normally.
- **Edit visibility:** local copies live 1–2 seconds, so an edit is visible everywhere within that time.

## 5. Define APIs or system interfaces

```
GET   /posts/{id}            → 200 { id, author, text, likeCount, commentCount, updatedAt }
                               Cache-Control: public, max-age=10
PATCH /posts/{id} { text }   → 200        403 not the author
```

`404` unknown post. Short browser and CDN caching (`max-age=10`) cuts traffic further for anonymous viewers.

## 6. Define the data model

**Store (NoSQL, partitioned by `post_id`):** `post_id → { author_id, text, like_count, comment_count, updated_at }`.

**Cache:** `post:{id}` → post JSON, **TTL 30 s**. The hot item is **replicated to every cache node** (not just the one its hash maps to), so reads for it spread across all nodes instead of hitting one.

**Access patterns**

- Read a post: cache `post:{id}` (TTL 30 s, the hot item on every cache node); on a miss, one coalesced read of the store, then refill.
- Update a post: write the store, then overwrite (not delete) the cached copy.
- Hot-key detection: count requests per key in each app server and report the top keys every few seconds.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 40:** serve reads, coalesce refills and keep a short local cache for the hottest keys.
- **Cache (two nodes):** answers 95% of reads; the hot item is copied to both nodes.
- **NoSQL store (10 nodes, 3 copies):** the source of truth for posts; only misses and writes reach it.

Client → Load balancer → 40 App servers → **two-node cache** (95% hits) → NoSQL store (10 nodes, 3 copies).

**Read flow**

1. The app reads `post:{id}` from the cache (95% hits).
2. On a miss, one request per key refills it from the store (request coalescing); the others wait for that result.
3. About 23 ms on average, 28 ms on a miss.

**Write flow**

1. The app updates the post in the store.
2. It refreshes the cached copy instead of deleting it, so a hot key never causes a burst of misses.

## 8. Deep-dive into the hardest parts

**Detecting a hot key before it causes an outage.**

- **Per-key request counts:** sample requests in the app (for example 1 in 100) and keep a top-K list of keys over the last minute. Alert when one key exceeds, say, 30% of a partition's capacity.
- **Partition metrics:** one node's load climbing while others stay flat is the classic signature.
- **Cache tools:** many caches can report their hottest keys.
- **Product signals:** trending posts and celebrity accounts are predictable; mark them hot in advance.

**Other fixes, and when to use them.**

| Fix | How it works | Trade-off |
| --- | --- | --- |
| **Shared cache, replicated hot item** (chosen) | Every cache node holds the hot item | Simple; staleness up to TTL. |
| **Local in-process cache** | Each app server keeps the hot item in memory for 1–5 s | Removes even the cache round trip; 40 servers × 1 refresh every few seconds is negligible load. Many copies, each possibly a few seconds stale. |
| **Key splitting** | Store copies as `post#1 … post#10` on different partitions; readers pick one at random | Spreads reads across 10 partitions; writes must update all 10 copies. |
| **CDN / browser caching** | Cache public responses at the edge | Removes traffic before it reaches us; harder to personalize. |

For a viral read-mostly item, the local cache plus the shared cache is usually enough. Key splitting suits keys that are hot for writes or can't be cached.

**Write-hot keys** (counters going up 30,000 times a second) are a different problem: split the counter into sub-counters and add them up on read (see the counters exercise).

**Alternative considered:** split the hot key into copies in the store (`post:42#1` … `post:42#10`) and read a random one. It spreads the load over partitions, but every write must update all copies, and it only helps once you know which key is hot, so it is a second step after caching, not a replacement.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Caching the hot item:** removes 95% of partition reads, but viewers may see data up to 30 s old.
- **Refresh instead of delete on write:** avoids miss storms; writes do slightly more work.
- **Replicating the item to all cache nodes:** uses a little more memory, in exchange for no single hot cache node.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One cache node down | The other serves everything (60% load) | Two nodes; local in-process cache as a third layer. |
| Cached item expires | One refill (coalesced) | Request coalescing and early refresh. |
| Store partition slow | Misses slower | Only 5% of reads reach it; serve stale from cache. |
| New key becomes hot suddenly | Partition load rises | Hot-key detection promotes it to replicated/local caching automatically. |

**Availability:** the question sets no availability target, and the design has no single point of failure. If one cache node fails, the other takes everything at about 60%. If the store's partition is slow, only 5% of reads reach it and the cache can serve the last copy.

**Security, privacy and abuse protections**

- **Cache keys come from validated ids,** so clients can't create arbitrary hot keys to attack the cache.
- **Rate limits per client** on reads stop a single scraper from creating a hot spot.
- **The cache is private and authenticated.**

## 10. Cover operations and validate the design

**What to watch**

- Top keys by request rate.
- Per-partition load (alert on one node above 70% while the others are low).
- Cache hit rate for hot keys and coalesced refills.
- p99 (alert above 50 ms).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Read and update posts | Cache-aside reads; refresh on write. |
| Hot key under one partition's limit | 1,500/s reach the store (15% of a partition). |
| Cache ≥ 95% hits, ≥ 2 nodes | Two nodes, hot item on both. |
| 30,000 reads/s | Cache 30%, app 75%, store 2%. |
| p99 ≤ 50 ms | Canvas estimate: about 28 ms. |

**Summary:** a hot key can't be fixed by adding nodes; serve it from a replicated cache (plus a local in-process cache), coalesce refills, and detect hot keys early.

**Next improvement:** add a 2-second local cache in each app server, and automatic hot-key detection that turns on extra caching or key splitting.

**Limitations:** hot posts can be up to a couple of seconds stale.

**If requirements grow:** a CDN for public post pages, automatic hot-key detection in the cache client, and more replicas per hot key.
