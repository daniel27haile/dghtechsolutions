## Data, caching, queues and the numbers

This note covers the building blocks you will use in almost every question: databases and indexes, caches, queues, availability, and the numbers the Analysis uses. Questions 1 to 5 practise one block each; questions 6 to 20 combine them into small systems.

## SQL and NoSQL

```figure sd-sql-vs-kv
```

A **SQL database** (PostgreSQL, MySQL) stores tables with a fixed schema and relationships. It gives you joins, transactions (several changes succeed or fail together) and constraints such as UNIQUE. It's the right default for most apps: orders, users, bookings.

A **NoSQL store** (DynamoDB, Cassandra, MongoDB) usually stores items looked up by a key. It spreads data across many nodes by a **partition key**, so it scales to huge sizes and traffic, but joins and multi-item transactions are limited.

Choose SQL unless you have a reason not to: massive scale, a simple key-based access pattern, or flexible documents.

## Indexes

Without an index, finding rows means scanning the whole table. An index is a sorted copy of one or more columns pointing at the rows, like the index at the back of a book.

```figure sd-index
```

On the canvas, a SQL database handles **3,000 reads/s per copy with indexes**, but only **150 reads/s at 200 ms** without them. Indexes cost a little on every write and some disk space, so index the columns you search, filter and sort by, not every column.

A **UNIQUE constraint** is an index that also refuses duplicates. It's the simplest way to stop double bookings: UNIQUE(doctor_id, slot_start) makes the second booking of the same slot fail, however many requests arrive at once.

## Caches

A cache keeps copies of frequently read data in memory, so most reads skip the database.

```figure sd-cache-aside
```

The usual pattern is **cache-aside**: the app checks the cache; on a hit it returns the value; on a miss it reads the database and stores the result in the cache with an **expiry (TTL)**. When the data changes, the app updates the database and deletes the cached copy.

The **hit rate** is the share of reads found in the cache. With 10,000 reads/s and a 90% hit rate, only 1,000 reads/s reach the database. On the canvas a cache node handles 50,000 requests/s and answers in about 1 ms.

Caches are copies, so they can be stale. Ask how stale is acceptable: a product description can be minutes old; a bank balance can't. If a cache fails, the app can still read from the database (more slowly), which is why a cache isn't usually a single point of failure, though losing it suddenly can overload the database.

A **CDN** is a cache for static files (images, scripts, videos) on servers near your users. Connect Client → CDN → Object storage; the CDN answers most requests and fetches misses from storage.

## Queues and background work

Some work is slow and the user doesn't need to wait for it: sending emails, resizing images, generating reports.

```figure sd-queue
```

The app puts a **message** on a **queue** and responds at once. **Workers** take messages from the queue and do the work. If workers fall behind, messages wait safely in the queue; if a worker crashes, the message is delivered again.

The rule that matters: workers must finish messages at least as fast as they arrive. If 100 messages/s arrive and each worker handles 10/s, you need at least 10 workers, or the backlog grows forever. On the canvas a queue partition handles 5,000 messages/s, and a worker's speed is its "Jobs per second" setting.

A connection into a queue carries **writes** by default (one message per write request). To send a message for every read, for example a click event per redirect, set the connection's **Carries** setting to Reads.

## Availability and single points of failure

Availability is the share of time the system works.

```figure sd-uptime-table
```

Each extra nine costs much more than the last. To reason about it:

```figure sd-availability-math
```

- Blocks **in a row** multiply: an app server at 99.5% and a database at 99.9% give about 99.4%.
- **Copies in parallel** fail only if all fail: two app servers at 99.5% give 1 − 0.005² ≈ 99.998%.

A **single point of failure** is a block with one copy whose failure stops everything. Remove them by running two or more instances, and by giving databases a **replica with automatic failover**: if the primary fails, a replica takes over in about 30 seconds. Managed services such as load balancers, queues and object storage are already redundant.

## The numbers the Analysis uses

These are rounded, typical figures, good enough for estimates:

- Load balancer: 50,000 req/s, 2 ms. API gateway: 50,000 req/s, 5 ms.
- App server: 1,000 req/s per instance, 20 ms, 99.5% each.
- Cache: 50,000 req/s per node, 1 ms.
- SQL database: 3,000 reads/s per copy (150 without indexes), 1,000 writes/s on the primary, 10 ms, 99.9% (99.99% with failover).
- NoSQL store: 10,000 operations/s per node, 5 ms; each write costs one operation per copy.
- Search index: 2,000 queries/s per instance, 15 ms.
- Queue: 5,000 messages/s per partition, 5 ms. Worker: as set (50 jobs/s by default).
- Object storage: 50 ms. CDN: 10 ms.

Writes always go to the database **primary**; read replicas add read capacity only. A block over 80% busy doubles its latency.

## Back-of-the-envelope estimates

A day has about 86,400 seconds; call it 100,000 for quick sums. 10 million requests a day is about 100 per second on average, and peaks are often 2 to 5 times the average. Storage: 1 million new rows a day × 1 KB = 1 GB a day, about 365 GB a year.

Estimate first, then size each block: requests ÷ capacity per copy, rounded up, plus headroom for a failed copy.

## Common mistakes

- Adding read replicas to fix a write bottleneck. Replicas only help reads.
- Forgetting the index on the column every query filters by.
- Caching data that must always be exact, with no expiry and no invalidation.
- Doing slow work (emails, image processing) inside the user's request.
- Running one copy of anything the business can't afford to lose.
