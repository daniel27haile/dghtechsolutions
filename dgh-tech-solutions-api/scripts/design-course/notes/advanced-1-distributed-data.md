## Level overview

Welcome to the Advanced level. One machine, one region and one database primary are no longer enough. You will partition data across many nodes, run in several regions, decide what "consistent" means when the network fails, and operate systems with error budgets, security boundaries and cost targets.

You should be comfortable with everything in Medium: replicas and lag, idempotency, queues and workflows, timeouts, retries and circuit breakers.

### How the questions work

The same as before, with more settings: partition keys, shard keys, replication factor, read consistency, conflict handling, queue ordering and retention, regions, deployments, tenant isolation and secret rotation. Several designs have blocks in more than one **region**: set the Region setting on each block.

Questions 1 to 10 cover partitioning, replication and consistency (this note). Questions 11 to 30 cover events, reliability, security and operations (the next note). At this level the write-up matters most: interviewers care less about the boxes than about the trade-offs you can defend.

## What you will learn

- Partitioning, consistent hashing and hot keys
- Sharding a SQL database, and choosing a shard key
- Replication factor and quorum reads and writes
- The CAP theorem and consistency models
- Conflicts: last-write-wins, version vectors and CRDTs
- Unique IDs without a central counter
- Multi-region designs and zero-downtime migrations
- Events, reliability, security and operations (in the next note)

## Partitioning

When data or traffic outgrows one machine, split it. Each item belongs to one **partition**, chosen by its **partition key**.

```figure sd-partitioning
```

- **Hash partitioning**: hash(key) decides the partition. Spreads load evenly; range queries across keys become scatter-gather.
- **Range partitioning**: keys in order (A–F, G–M…). Range queries are easy; popular ranges become hot.
- **Consistent hashing** places nodes and keys on a ring, with many virtual nodes per machine, so adding a node moves only about 1/N of the keys.

A good partition key has many distinct values, spreads traffic evenly, and matches how you read: user_id for profiles, conversation_id for messages, tenant_id for SaaS data.

## Hot keys

Partitioning spreads keys, not traffic to one key. A viral post read 30,000 times a second lives on one partition, and adding nodes doesn't help. Fixes:

- Cache the hot item on every cache node and briefly in each app server's memory.
- For hot writes (likes on one post), split the key into sub-keys (post#0…post#15) and sum on read.
- Detect hot keys early from per-key metrics, and pre-warm when something trends.

## Sharding SQL

Sharding is partitioning for a SQL database: each shard is a separate database with its own primary. It's the main way to scale **writes**, since replicas only add reads. On the canvas, each shard's primary takes 1,000 writes/s.

Choose the shard key so that most queries touch one shard: tenant_id in a SaaS app keeps each customer's data together. The costs: queries across shards (reports, global search) need a separate path such as a warehouse fed by a change stream; transactions across shards need sagas; and moving data between shards (rebalancing) needs careful copy-and-switch tooling. A tenant that becomes huge gets its own shard.

## Replication factor and quorums

Distributed stores keep **N copies** of each item on different nodes, ideally in different zones. Each write then costs N node writes (the Analysis counts this).

You choose how many copies must answer:

- **W** copies must confirm a write; **R** copies are read.
- If **R + W > N**, every read overlaps the latest write. With N = 3, W = 2 and R = 2 is the usual **quorum**.
- Eventual reads (R = 1) are fastest and most available but may return old data; strong reads (all copies) are always fresh but fail if any copy is down.

Copies that missed writes are repaired by **read repair** and **hinted handoff**.

## CAP and consistency models

```figure sd-cap
```

When the network splits (a **partition**), a distributed system must choose: refuse some requests to stay consistent (**CP**), or keep answering and accept that copies diverge (**AP**). Without a partition you get both, but you still trade **latency** for consistency (PACELC).

Useful consistency levels, from strongest:

- **Linearizable**: everyone sees one up-to-date copy. Needed for balances, inventory, unique usernames.
- **Read-your-writes**: you always see your own changes.
- **Monotonic reads**: you never see time go backwards.
- **Eventual**: copies converge if writes stop. Fine for likes, view counts, feeds.

Choose per feature, not per system: a shopping site can have eventually consistent reviews and strongly consistent payments.

## Conflicts

When two copies accept writes to the same item at once, you have a conflict.

- **Last-write-wins** keeps the write with the latest timestamp and silently drops the other. Clocks disagree across machines, so "latest" isn't even reliable.
- **Version vectors** record which copy has seen which updates; if neither version includes the other, the writes were concurrent. Keep both versions and merge them, or ask the user.
- **CRDTs** are data types that always merge: counters, sets, ordered text. A shopping cart as an observed-remove set never loses an added item.

## Unique IDs

One auto-increment counter is a bottleneck and a single point of failure. Alternatives:

- **Random UUIDs**: no coordination, but random order fragments indexes.
- **Snowflake-style IDs**: 41 bits of time, 10 bits of machine id, 12 bits of sequence. No coordination, roughly time-ordered, 4,096 IDs per millisecond per machine. Watch for clocks moving backwards.
- **UUIDv7**: a standard time-ordered UUID.

## Multi-region

```figure sd-multi-region
```

Running in several regions brings users closer (lower latency) and survives a region outage (higher availability). The hard part is data:

- **One primary region**, with replicas elsewhere: simple, but writes from far away are slow (~80 ms across an ocean) and failover needs promotion.
- **Partitioned ownership**: each user's data has a home region. Writes stay local; travelling users are routed home.
- **Multi-leader / active-active**: every region accepts writes and replicates to the others; you must handle conflicts.

Static content goes on a CDN; each region gets its own load balancer, app servers and cache. Latency-based DNS sends users to the nearest healthy region.

## Zero-downtime migrations

To move data to a new store without stopping the site: start **change data capture** (stream every change from the old database's log), backfill existing rows, compare reads from both (shadow reads), switch reads gradually behind a flag, switch writes, and keep the old store in sync until you are sure. Continuous backups and canary deployments keep every step reversible.

## Common mistakes

- A partition key with few values (country, status), or one that sends all new data to one partition (date).
- Sharding before trying caches, replicas and better indexes.
- Assuming replicas or a NoSQL store give strong consistency by default.
- Last-write-wins for data people care about.
- Treating multi-region as "copy everything twice" without deciding where writes go.
