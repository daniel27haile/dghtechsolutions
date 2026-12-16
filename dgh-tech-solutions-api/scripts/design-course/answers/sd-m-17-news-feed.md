# A social news feed: model answer

## 1. Clarify the problem and scope

**What we are designing:** the home feed of a social app: the recent posts of everyone you follow, newest first. Today the feed is built on every request with a big SQL join across `follows` and `posts`, and the database can't keep up.

**Users and main use cases**

- A user posts.
- A user opens their feed (far more often than they post).

**Facts from the question:** 45,000 feed opens/s, 1,000 posts/s, p99 of 100 ms or less.

**Assumptions**

- The average user has about 200 followers; a few celebrities have millions *(assumption)*.
- A feed keeps the latest 500 post ids per user *(assumption)*.
- A new post may take a few seconds to appear in followers' feeds *(assumption)*.
- A cache hit rate of about 95% for feeds *(assumption: active users reopen their feed often)*.

**Out of scope:** ranking by relevance (we use time order), ads, comments.

## 2. Define requirements

**Functional requirements**

1. Create a post.
2. Show a user's feed: recent posts from accounts they follow, newest first, with paging.
3. New posts appear in followers' feeds.

**Non-functional requirements**

- **Scale:** 45,000 reads/s and 1,000 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less for opening a feed *(from the question)*.
- **Isolation:** feed reads don't touch the SQL database *(from the task)*.
- **Freshness:** posts reach feeds within about 5 seconds *(assumption)*.
- **Durability:** posts are stored in SQL; feeds can be rebuilt from posts and follows *(assumption)*.
- **Security:** private accounts' posts go only to approved followers *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Feed reads reaching the feed store | 45,000 × (1 − 0.95) | 2,250/s | The cache takes the rest. |
| Cache load | 46,000 ÷ (2 × 50,000) | 46% | Two nodes. |
| App servers | 46,000 ÷ 64,000 | ≈ 72% | 64 instances. |
| Real fan-out | 1,000 posts/s × 200 followers | ≈ 200,000 feed inserts/s | The true cost of fan-out on write. |
| Canvas fan-out | 1 batched write per post | 1,000/s; feed store 17.5% | The canvas counts each post's fan-out as one batched write. |
| Feed store at real fan-out | 200,000 × 3 copies ÷ 10,000 per node | ≈ 60 nodes | Plan capacity for the real number, not the canvas's. |
| Workers | 1,000 ÷ (25 × 50) | 80% | 25 workers drain 1,250 posts/s. |
| SQL (posts only) | 1,000 ÷ 1,000 | 100% (busy) | At the limit; see section 9. |
| Load balancer | 46,000 ÷ 50,000 | 92% (busy) | A managed load balancer scales out in practice. |
| Feed memory | 100 M users × 500 ids × 8 B | ≈ 400 GB | Spread across the feed store; only active users' feeds in cache. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Feed open, average | LB 2 × 2 (busy) + 20 + 1 + 5% × 5 | ≈ 25 ms |
| Feed open, p99 (a miss) | 4 + 20 + 1 + 5 | 30 ms, under 100 ms |
| Post | 4 + 20 + 1 + 10 × 2 (busy DB) + 5 | 50 ms |

**What this tells us:** reads dominate: 45,000 feed opens a second against 1,000 posts a second. Building each feed with a join at read time is what overloads the database today. Doing the work once at write time (fan-out) and serving feeds from a cache (95% hits) keeps the feed open around 25 ms. Fan-out at real scale is about 200,000 inserts a second, which is why it runs in the background and why accounts with millions of followers need special handling.

## 4. Identify the main flows

1. **Create a post.** The app saves it and queues a fan-out job.
2. **Fan out.** Workers add the post id to each follower's feed list.
3. **Read the feed.** The app reads the user's feed from the cache (or the feed store on a miss), then fetches the posts.
4. **Celebrity posts.** Accounts with millions of followers are not fanned out; their posts are merged in when the feed is read.

**Edge cases**

- **Unfollow:** that account's posts are filtered out when reading, and removed from the feed list later.
- **A deleted post:** fetching posts skips missing ones.
- **New user with an empty feed:** fill it with recent posts from the people they follow (or suggestions).
- **Fan-out job delivered twice:** adding the same post id to a feed list again is a no-op.

## 5. Define APIs or system interfaces

```
POST /posts { text, media? }                 → 201 { postId, createdAt }
GET  /feed?cursor=…&limit=20                 → 200 { posts: [ { id, author, text, createdAt } ], nextCursor }
```

Errors: `400` empty or too long post; `401` not signed in; `429` posting too fast.

**Fan-out job (queue message):** `{ "postId": 99120, "authorId": 81, "createdAt": "…" }`.

## 6. Define the data model

**SQL (source of truth):**

```
posts(id PK, author_id, text, created_at)      INDEX (author_id, created_at DESC)
follows(follower_id, followee_id, PRIMARY KEY (follower_id, followee_id), INDEX (followee_id))
```

**Feed store (NoSQL, partitioned by `user_id`):**

```
partition key: user_id
sort key:      created_at DESC, post_id
value:         post_id, author_id          (ids only; post bodies come from a post cache)
```

Keeping only ids makes fan-out writes tiny; trim each feed to the latest 500.

**Cache:** `feed:{userId}` → the first page of post ids; `post:{id}` → post body.

**Access patterns**

- Post: `INSERT INTO posts`, then enqueue a fan-out job.
- Fan-out worker: `follows WHERE followee_id = ?` in pages, then append the post id to each follower's feed partition in batches.
- Feed open: cache `feed:{userId}`; on a miss, the feed partition for `user_id` sorted by `created_at DESC`, first 50 ids; post bodies come from the post cache.
- Follow or unfollow: change `follows`; a new follow backfills a few recent posts into the feed.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** accept posts and serve feed pages.
- **Cache:** first pages of feeds and post bodies, answering 95% of feed opens.
- **SQL database:** the source of truth for posts and follows; only on the write path.
- **Queue and workers:** the fan-out, so a post returns quickly even when the author has many followers.
- **Feed store (NoSQL, partitioned by user):** every user's precomputed list of post ids.

The work moves from read time (45,000 joins/s) to write time (1,000 posts/s, fanned out in the background), which suits a read-heavy app.

**Post flow**

1. The client sends the post; the app inserts it into SQL `posts`.
2. The app enqueues a fan-out job and returns, about 50 ms.
3. A worker reads the author's followers in pages and appends the post id to each follower's feed partition.
4. It updates or invalidates the cached first page for those followers.

**Feed flow**

1. The app reads `feed:{userId}` from the cache (95% hits).
2. On a miss it reads the feed partition from the NoSQL store.
3. It fetches post bodies from the post cache and returns the page, about 25 ms on average.

## 8. Deep-dive into the hardest parts

**What goes wrong for an account with 50 million followers?** One post becomes 50 million feed inserts. Even at 200,000 inserts/s, that takes about 4 minutes and delays everyone else's posts in the queue. A few celebrity posts an hour would swamp the workers.

**Mixing the two approaches (hybrid fan-out):**

- **Normal accounts** (say under 100,000 followers): fan out on write, as above.
- **Celebrity accounts:** don't fan out. Store their posts only in `posts`.
- **At read time**, merge the precomputed feed with recent posts from the few celebrities the user follows (a small, cacheable query per celebrity: "latest posts by author X", read by millions, cached once).

This keeps reads cheap for everyone and fan-out bounded. Some systems also skip fan-out to inactive users and rebuild their feed when they return.

**Ordering and freshness.** Feeds are sorted by `created_at, post_id`, so late-arriving fan-out lands in the right place. Freshness is the queue delay plus fan-out time, normally seconds. A user's own post is added to their own feed immediately, so they see it at once.

**Alternative considered:** fan-out on read: keep the join, but cache each result. It avoids the write amplification, but every cache miss is still a big join across thousands of followees, and with 45,000 opens a second the misses alone keep the database busy.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Fan-out on write:** very cheap reads, but heavy writes and storage (one entry per follower per post).
- **Hybrid for celebrities:** bounded fan-out, but more complex reads (a merge).
- **Eventual freshness:** posts appear in seconds, not instantly, for followers.

**Bottlenecks in the graded solution**

- **SQL at 100% for posts (1,000 writes/s):** no headroom. Next steps: partition (shard) posts by author across two or more databases, or store posts in the NoSQL store too.
- **Load balancer at 92%:** managed load balancers add capacity automatically; on the canvas it shows as busy.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Workers behind (celebrity or spike) | Posts reach feeds late | Hybrid fan-out; autoscale workers on queue age. |
| Cache node down | More reads hit the feed store (it has room) | Second node; refill on miss. |
| Feed store node down | Nothing | Three copies per entry. |
| SQL down | Posting fails; feeds keep working | Single point of failure for writes; next step: failover replica and sharding. |
| Lost feed data | Missing posts in feeds | Rebuild a user's feed from `follows` + `posts`. |

**Availability:** the question sets no availability target. Feeds keep working while SQL is down, because reads never touch it; posting stops, so SQL is the single point of failure for writes (next step: failover replica). Lost feed data can always be rebuilt from `follows` and `posts`.

**Security, privacy and abuse protections**

- **Private accounts:** posts fan out only to approved followers; visibility is checked when reading.
- **Blocked users' posts** are filtered.
- **Rate limits** on posting and following, and spam detection.

## 10. Cover operations and validate the design

**What to watch**

- Feed p99 and cache hit rate.
- Fan-out lag (post time → in followers' feeds) and queue depth.
- Feed store write rate, and the sizes of celebrity fan-outs.
- SQL write load (alert above 80%).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Create a post | SQL insert + fan-out job. |
| Show feed | Cache → NoSQL feed partition; ids + post cache. |
| New posts reach followers | Workers fan out in seconds; hybrid for celebrities. |
| Feed reads avoid SQL | Read path is cache → NoSQL only. |
| 45,000 reads/s, 1,000 writes/s | Cache 46%, app 72%, workers 80%; SQL at 100% needs sharding. |
| p99 ≤ 100 ms | Canvas estimate: about 30 ms for feeds. |

**Summary:** precompute each user's feed by fanning out new posts through a queue and workers into a NoSQL store, serve feeds from a cache, and handle celebrities by merging their posts at read time.

**Next improvement:** shard the posts database (it's at 100%), size the feed store for real fan-out (about 60 nodes at 200 followers per post), and add ranking.

**Limitations:** feeds lag a few seconds after a post; feed lists are capped (for example 800 items).

**If requirements grow:** ranked feeds, more workers, and regional feed stores.
