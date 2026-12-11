## Level overview

Welcome to the Medium level. The Easy designs worked; now they have to keep working when traffic grows, data changes under you, and parts fail. You will design systems people build at real companies: link shorteners with analytics, autocomplete, feeds, chat, notifications, payments and job schedulers.

You should be comfortable with everything in the Easy level: sizing app servers, indexes, cache-aside, queues and single points of failure.

### How the questions work

The same as in Easy: draw the design, run the Analysis, then **Run tests**. The questions now lean on **settings** more than on new blocks: a connection's timeout, retries and idempotency key; a database's concurrency mode and replication; a cache's TTL. Hover over a setting on the canvas to read what it does.

Questions 1 to 10 cover data, performance and APIs (this note). Questions 11 to 25 cover queues, workflows and reliability (the next note). The write-up still uses the seven steps; at this level, the **deep dive** and **trade-offs** sections are where the real thinking happens.

## What you will learn

- Caching strategies: cache-aside, write-through, TTLs and stampedes
- Read replicas, replication lag and read-your-writes consistency
- Cursor pagination and search for autocomplete
- Rate limiting at an API gateway
- Concurrent updates: last-write-wins, optimistic concurrency and locks
- Large uploads, signed URLs and idempotency keys
- Sessions in a shared store
- Queues, workflows, realtime and reliability patterns (in the next note)

## Caching strategies

Cache-aside (from Easy) is the default. Two others are worth knowing:

- **Write-through**: every write updates the database and the cache together. Reads are always fresh, but every write is slower and you cache data nobody may read.
- **Write-behind**: writes go to the cache and are flushed to the database later. Very fast, but a cache failure can lose writes. Rarely the right choice for important data.

Whatever the strategy, set a **TTL** as a safety net: if an invalidation is ever lost, the stale value disappears on its own.

A **cache stampede** happens when a popular key expires and thousands of requests miss at once, all hitting the database. Fixes: let one request refill the key while the others wait or get the old value (request coalescing), add random jitter to TTLs, and refresh hot keys before they expire.

## Replicas and replication lag

Read replicas copy the primary's changes and serve reads. Each one adds read capacity (3,000 reads/s on the canvas), but they don't help with writes, and with **asynchronous** replication they lag slightly behind.

```figure sd-replication-lag
```

Lag causes the classic bug: a user saves their profile, the next page reads from a replica, and the old name appears. Fixes, from cheapest:

- **Read-your-writes**: send a user's reads to the primary for a few seconds after they write.
- **Reads from the primary only** for that data. Check the primary can take the load.
- **Synchronous replication**: the write waits until a replica has it. No lag, but every write is slower (+10 ms on the canvas).

Most products need read-your-writes for the person who made the change, not instant consistency for everyone.

## Pagination and search

**Offset pagination** (LIMIT 20 OFFSET 5000) reads and throws away 5,000 rows to return 20, so deep pages get slower, and items shift when new ones arrive. **Cursor pagination** remembers where the last page ended and asks for the next rows after that:

```text
SELECT … WHERE (created_at, id) < (:cursor_time, :cursor_id)
ORDER BY created_at DESC, id DESC LIMIT 20
```

With an index on (user_id, created_at, id), every page costs the same. Return an opaque next_cursor to the client.

A SQL LIKE '%term%' query can't use a normal index. For full-text search and autocomplete use a **search index** (Elasticsearch, OpenSearch) fed from the database, and cache the most popular prefixes: a few thousand prefixes cover most keystrokes.

## Rate limiting

A rate limiter protects your API from runaway scripts and abuse. Put it at the edge, in an **API gateway**, and keep the counters in a shared cache so every gateway instance sees the same counts.

- **Token bucket**: each client has a bucket that refills at the limit rate; each request takes a token. Allows short bursts. The most common choice.
- **Fixed window**: count requests per minute. Simple, but allows double the limit across a window boundary.
- **Sliding window**: smooths the boundary problem at a little more cost.

Limited clients get **429 Too Many Requests** with a Retry-After header. On the canvas, a cache connected to a gateway or load balancer is a side call made on every request, not a place traffic is split to.

## Concurrent updates

Two requests read the same row, both change it, both write it back. With **last-write-wins**, the second silently erases the first: a lost update.

- **Optimistic concurrency**: each row has a version number. UPDATE … WHERE id = ? AND version = 7 changes 0 rows if someone else already wrote version 8; the app re-reads and retries, or returns 409 Conflict. Best when conflicts are rare.
- **Row locks** (SELECT … FOR UPDATE): one update at a time. Best when conflicts are common and short.
- **Atomic statements**: UPDATE stock SET qty = qty − 1 WHERE id = ? AND qty > 0 needs no read at all.

A better data model can also avoid conflicts: one row per setting instead of one big row per user.

## Uploads and idempotency

Large files shouldn't stream through your app servers. The app hands out a short-lived **signed URL** and the client uploads straight to object storage, in parts (**multipart**) so a failed part can be retried alone.

Networks fail after the server has done the work but before the client hears back, so clients retry. An **idempotency key** makes a retry safe: the client sends a unique key with the request; the server stores the result under that key and returns the same result for a repeat, instead of doing the work twice.

```figure sd-idempotency
```

Use idempotency keys on anything that creates or charges: uploads, orders, payments.

## Sessions

Keep sessions in a shared store, not in app server memory, so any instance can serve any user and deploys don't sign everyone out. Because the session store is the only copy (not a cache of a database), give it two or more nodes and turn on "Survives restarts". Set the TTL to the idle timeout.

Signed tokens (JWT) need no lookup, but you can't revoke one before it expires without a deny-list; server-side sessions can be revoked instantly.

## Common mistakes

- Caching without a TTL, or invalidating before the database write commits.
- Adding replicas and forgetting that users will now read their own stale writes.
- OFFSET pagination on an infinite-scroll feed.
- Per-instance rate-limit counters, which multiply the limit by the number of instances.
- Read-modify-write without a version check.
- Retrying a payment without an idempotency key.
