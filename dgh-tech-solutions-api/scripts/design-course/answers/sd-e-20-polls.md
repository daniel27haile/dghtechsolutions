# A polling and voting system: model answer

## 1. Clarify the problem and scope

**What we are designing:** live polls during a TV show. Viewers vote, and everyone watches the totals change.

**Users and main use cases**

- A viewer votes once in a poll.
- Viewers watch the current results.
- The show's producers open and close polls.

**Facts from the question:** 800 votes/s at peak and 6,000 result views/s; p99 of 150 ms or less; one vote per person per poll.

**Assumptions**

- Results up to about 2 seconds old are fine for viewers *(assumption: a TV audience can't tell the difference)*.
- A poll has 2–6 options and lasts a few minutes *(assumption)*.
- Viewers are signed in, so we know who voted *(assumption)*.

**Out of scope:** stopping bots beyond sign-in rules, and regional results.

## 2. Define requirements

**Functional requirements**

1. Vote for one option in an open poll.
2. At most one vote per person per poll *(from the question)*.
3. Show the current totals per option.

**Non-functional requirements**

- **Scale:** 800 writes/s and 6,000 reads/s *(from the question)*.
- **Latency:** p99 of 150 ms or less *(from the question)*.
- **Freshness:** results at most about 2 seconds old *(assumption)*.
- **Database load:** below 100% *(from the question)*.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** a vote is committed to the primary database before we answer `201` *(assumption)*.
- **Security:** voting needs a signed-in account and is rate-limited per account *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Votes in a 5-minute poll | 800 × 300 | 240,000 rows | Small; storage is not the problem. |
| Result reads reaching the database | 6,000 × (1 − 0.9) | 600/s | With a cache serving 90%. |
| Database load | 600 ÷ (2 × 3,000) + 800 ÷ 1,000 | 10% + 80% = 90% | Under 100%, but busy. Writes are the limit. |
| Cache load | 6,800 ÷ 50,000 | ≈ 14% | One node. |
| App servers | 6,800 ÷ 9,000 | ≈ 76% | Nine instances. |
| Latency (canvas estimate) | reads avg 25 / p99 43 ms; writes 43 ms | | Meets 150 ms; the busy database (over 80%) doubles its own time. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** reads are cheap thanks to the cache, but each vote is a database write and votes use 80% of the primary's write capacity. That is the part to watch.

## 4. Identify the main flows

1. **Vote.** The app server inserts (poll, voter) into votes; the unique key stops a second vote; on success it adds 1 to that option's count.
2. **See the totals.** The app server reads the totals from the cache; at most every 2 seconds one request reloads them from the database.

**Edge cases**

- **Voting twice:** the second insert fails the unique key; the voter gets 409 "already voted".
- **Voting after the poll closes:** rejected with 400.
- **Burst at the end of the show:** writes are one insert plus one counter update each; the cache absorbs the reads.
- **Totals a little behind:** they can be up to 2 seconds old, which viewers don't notice.

## 5. Define APIs or system interfaces

```
POST /polls/{id}/votes { optionId }   → 201, or 409 if you already voted
GET  /polls/{id}/results              → 200 { pollId, totals: { optionId: count }, asOf }
POST /polls/{id}/close  (producers)   → 200
```

`asOf` tells the screen how fresh the numbers are.

## 6. Define the data model

```
polls(id PK, question, status, opened_at, closed_at)
options(id PK, poll_id, label)

votes(
  poll_id     bigint NOT NULL,
  user_id     bigint NOT NULL,
  option_id   bigint NOT NULL,
  created_at  timestamp NOT NULL,
  PRIMARY KEY (poll_id, user_id)        -- one vote per person per poll
)

option_totals(poll_id, option_id, votes int, PRIMARY KEY (poll_id, option_id))
```

The primary key `(poll_id, user_id)` is unique, so the database rejects a second vote even if a viewer taps twice at once.

**Cache entry:** key `results:{pollId}`, value = the totals, **TTL** (time to live) = 2 seconds.

**Access patterns**

- Vote: insert into `votes` (primary key `(poll_id, user_id)` = one vote per person), then `UPDATE option_totals SET votes = votes + 1 WHERE poll_id = ? AND option_id = ?`.
- Results: the cache key `results:{pollId}`; on expiry, `option_totals WHERE poll_id = ?` (a handful of rows) from the replica.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads votes and result requests over the app servers.
- **App servers × 9:** run the vote transaction and serve results from the cache.
- **Cache:** holds each poll's totals for up to 2 seconds, so 6,000 result reads/s barely touch the database.
- **SQL database (primary + 1 read replica):** stores votes and totals; the primary takes the votes, the replica refreshes the cached results.

Client → Load balancer → 9 App servers → cache for results, SQL database (primary + 1 read replica) for votes and totals.

**Vote flow**

1. A viewer taps an option; an app server receives the vote.
2. In one transaction it inserts into `votes`.
3. If the insert breaks the unique key, it returns `409` "already voted".
4. Otherwise it adds 1 to that option's `option_totals` row and commits. About 43 ms.

**Results flow**

1. Viewers' screens ask for `results:{pollId}` every few seconds.
2. The app server reads it from the cache (most requests).
3. When it has expired (at most once every 2 seconds per poll), one request reads `option_totals` from the replica and refills the cache.

## 8. Deep-dive into the hardest parts

**COUNT(*) on every view, or running totals?**

`SELECT option_id, COUNT(*) FROM votes WHERE poll_id = ? GROUP BY option_id` counts up to 240,000 rows. Done 6,000 times a second, that is far too much work. Instead:

- **Running totals:** add one to `option_totals` with each vote. Reading results is then a few rows.
- **And cache them for 2 seconds:** 6,000 views/s become about one database read per poll every 2 seconds (plus misses). That is why reads cost only about 10% of the database.

**Hot rows.** Every vote for the same option updates the same `option_totals` row. Row locks then queue those updates one at a time, which can become the real limit. Two common fixes:

- **Sharded counters:** keep N rows per option (say 10) and add to a random one; results sum them.
- **Batching:** don't update totals per vote; a job recomputes totals from `votes` once a second. Results stay within the 2-second freshness rule, and the hot row disappears.

**The write limit.** At 90% the database has little room. If the audience doubles, votes alone (1,600/s) exceed one primary's 1,000 writes/s. The next step is to put votes on a **queue** and have workers insert them in batches (one insert of 100 rows is far cheaper than 100 inserts), returning "vote received" at once.

**Alternative considered:** counting votes on every results request (`COUNT(*) … GROUP BY option_id`). It needs no totals table, but reads up to 240,000 rows thousands of times a second. Keeping totals costs one small update per vote and makes results a few-row read.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **2-second-old results:** in exchange for removing about 99% of result queries. Viewers don't notice.
- **Running totals:** fast reads, but they can drift from the vote rows; a final `COUNT(*)` when the poll closes gives the official result.
- **Synchronous votes:** simple and the viewer knows at once that it counted, but the database is at 90%. A queue would add headroom at the cost of "your vote will be counted" instead of "counted".

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Double tap | One vote, second gets 409 | Unique key `(poll_id, user_id)`. |
| Cache down | All 6,000 reads hit the database: 6,000 ÷ 6,000 reads + 80% writes > 100%, so it overloads | Single point of failure; next step: cache replica; screens back off and retry. |
| Primary down | Voting stops; results still show from cache/replica | Promote the replica; extend the poll. |
| Vote spike above 1,000/s | Votes slow and fail | Queue + batch inserts (section 8). |

**Availability:** the question sets no availability target. If the cache fails, results fall back to the replica, which can take 6,000 small reads/s only just; if the primary fails, voting stops until a replica is promoted. For a five-minute live poll, the next step is automatic failover.

**Security, privacy and abuse protections**

- **One vote per signed-in viewer** (the unique key); anonymous voting would need extra fraud checks.
- **Rate limits** per account and IP, and bot detection on the vote endpoint.
- **Results are public,** but who voted for what is never shown.

## 10. Cover operations and validate the design

**What to watch**

- Votes/s against the 1,000/s write limit; database utilisation (alert above 80%).
- Lock waits on `option_totals` (hot rows).
- Cache hit rate and the age (`asOf`) of the results viewers see.
- `409` rate (double taps).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Vote | Insert + increment in one transaction. |
| One vote per person per poll | Primary key `(poll_id, user_id)`. |
| Show totals | `option_totals`, cached for 2 s. |
| 800 writes/s, 6,000 reads/s | Database 90% (< 100%); cache 14%; app 76%. |
| Results ≤ 2 s old | TTL 2 s. |
| p99 ≤ 150 ms | Canvas estimate: about 43 ms. |

**Summary:** a unique key enforces one vote, running totals avoid counting, and a 2-second cache turns 6,000 views/s into a trickle; the database's write capacity is the part to watch.

**Next improvement:** put votes on a queue with batch inserts (and sharded counters) so the system has real headroom for a bigger audience.

**Limitations:** the counter row for a popular option is a hot spot at very high vote rates.

**If requirements grow:** split each option's count into several counter rows (sharded counters) or count in a fast store and save the totals periodically.
