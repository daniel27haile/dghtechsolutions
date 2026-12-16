# A real-time game leaderboard: model answer

## 1. Clarify the problem and scope

**What we are designing:** a global leaderboard for an online game: the top 100 players and each player's own rank. Today the page runs `ORDER BY score` on a SQL table of 10 million rows, and it takes seconds.

**Users and main use cases**

- A player finishes a match and submits a score.
- Players open the leaderboard (top 100) and see their own rank ("You are #48,213").

**Facts from the question:** 5,000 score submissions a second, 20,000 leaderboard reads a second, 10 million players, p99 of 50 ms or less.

**Assumptions**

- A player's leaderboard score is their best score; a new score only counts if it is higher *(assumption)*.
- The leaderboard must update within a second of a new best score *(assumption)*.
- Scores are checked by the game server, not trusted from the player's device *(assumption)*.

**Out of scope:** friends-only and weekly leaderboards (section 10), anti-cheat analysis, rewards.

## 2. Define requirements

**Functional requirements**

1. Submit a score; keep it if it beats the player's best.
2. Show the top 100 players, highest first.
3. Show any player's rank and the players just above and below them.
4. Keep every submitted score for history and rebuilding.

**Non-functional requirements**

- **Scale:** 5,000 writes/s and 20,000 reads/s *(from the question)*.
- **Latency:** p99 of 50 ms or less *(from the question)*.
- **Durability:** a restart must not empty the leaderboard; history is never lost *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| SQL today | 20,000 sorts over 10 M rows ÷ 3,000 simple reads/s | far over 100% | Sorting the whole table per request can't work. |
| Leaderboard cache | (20,000 + 5,000) ÷ (2 × 50,000) | 25% | Two nodes; one would do, two survive a failure. |
| Sorted-set memory | 10 M players × ~50 B | ≈ 500 MB | Fits in memory easily. |
| App servers | 25,000 ÷ 32,000 | ≈ 78% | 32 instances. |
| Queue | 5,000 ÷ (2 × 5,000) | 50% | Two partitions. |
| Workers | 5,000 ÷ (13 × 500) | ≈ 77% | Batched inserts: about 500 scores per worker per second. |
| History store | 5,000 × 3 copies ÷ (3 × 10,000) | 50% | Three NoSQL nodes. |
| History per day | 5,000 × 86,400 × 40 B | ≈ 17 GB | Partitioned by player. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read the leaderboard | LB 2 + app 20 + cache 1 | 23 ms, under 50 ms |
| Submit a score | LB 2 + app 20 + cache 1 + enqueue 5 | 28 ms |

**What this tells us:** the problem is the sort, not the volume. A sorted set keeps players ordered all the time, so "top 100" and "my rank" become small lookups, and 25,000 operations a second use only a quarter of two cache nodes.

## 4. Identify the main flows

1. **Submit a score.** The game server sends the verified score; the app updates the player's entry in the sorted set if it is higher, enqueues the score for history, and returns the new rank.
2. **Top 100.** The app reads the first 100 entries of the sorted set, highest first, plus the players' names from a small cache.
3. **My rank.** The app asks the sorted set for the player's position and reads the five entries above and below.

**Edge cases**

- **Ties:** equal scores are ordered by who reached them first (the score is stored with a time-based tie-breaker).
- **A lower score:** stored in history, but the leaderboard keeps the best.
- **Cheated scores found later:** the player is removed from the set and their history flagged.
- **Cache restart:** the set reloads from its snapshot and log; if both copies are lost, workers rebuild it from history.
- **New player with no score:** "Play a match to get ranked" instead of a rank.

## 5. Define APIs or system interfaces

```
POST /scores                         (from the game server, signed)
{ playerId: 81, matchId: "m-77", score: 15420 }
200 { best: 15420, rank: 48213 }

GET /leaderboard?limit=100
200 { entries: [ { rank: 1, playerId: 7, name: "Ada", score: 99120 }, ... ] }

GET /leaderboard/players/81?around=5
200 { rank: 48213, score: 15420, above: [...], below: [...] }
```

`matchId` makes a resubmitted score harmless (the same match counts once). Errors: `400` invalid score, `401` unsigned request, `404` unknown player.

## 6. Define the data model

**Leaderboard (cache, sorted set):**

```
key:     leaderboard:global
members: playerId
score:   best score (with a tie-breaker in the low digits)
```

**Score history (NoSQL, partitioned by player):**

```
partition key: player_id
sort key:      created_at
fields:        match_id, score
```

**Access patterns**

- Submit: `ZADD leaderboard:global GT score playerId` (only raises the score), then enqueue the score.
- Top 100: `ZREVRANGE leaderboard:global 0 99 WITHSCORES`.
- My rank: `ZREVRANK leaderboard:global playerId`, then `ZREVRANGE` around that position.
- Rebuild: read every player's best from history and load it into a fresh set.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 32:** validate scores, update the sorted set and answer leaderboard reads.
- **Leaderboard cache (2 nodes, survives restarts):** the sorted set holding every player's best score, always in order.
- **Queue (2 partitions):** takes score history off the request path.
- **Score writers × 13:** batch scores into the history store.
- **Score history (NoSQL, 3 nodes):** every score ever submitted; the source for rebuilding the leaderboard.

**Score flow**

1. The game server submits a verified score.
2. The app raises the player's entry in the sorted set if the score is higher (about 1 ms).
3. It enqueues the score for history and returns the new rank, about 28 ms.
4. A worker writes the score, in a batch, to the history store.

**Read flow**

1. The app reads the top 100 (or the entries around the player) from the sorted set.
2. It adds display names from a small cache and returns, about 23 ms.

## 8. Deep-dive into the hardest parts

**Why a sorted set is fast.** A sorted set (a skip list plus a hash map) keeps members ordered by score. Adding or updating a member, finding a member's rank, and reading a range are all O(log n): with 10 million players, about 24 steps. SQL can do something similar with an index on score, but computing an exact rank still means counting every row above the player, which grows with the table.

**Making it survive restarts.** The cache writes snapshots and an append-only log (**Survives restarts**), and a replica takes over if a node dies. If the data were ever lost entirely, the history store has every score: a rebuild job reads each player's best and loads the set again (10 million entries load in minutes).

**Very large leaderboards.** One sorted set handles tens of millions of players. Beyond that, split by score range (shards hold 0 to 10,000, 10,000 to 20,000…), so the top 100 comes from one shard and a rank is "players in higher shards + rank in this shard".

**Alternative considered:** a SQL table with an index on score, refreshed into a cached top-100 every minute. The top list becomes cheap, but "my rank" for 10 million players is still a count over the index on every request, and the board lags by a minute.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **In-memory leaderboard:** instant reads and ranks, but memory costs more than disk and the set needs persistence and a rebuild plan.
- **History through a queue:** fast submissions, but history is a moment behind the leaderboard.
- **Global ranking only:** simple; friends or regional boards need more sets.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One cache node down | Nothing | The replica takes over. |
| Both cache nodes lost | Empty leaderboard for minutes | Reload from snapshot, or rebuild from history. |
| Workers behind | Nothing (history lags) | Queue buffers; add workers. |
| History store node down | Nothing | 3 copies. |

**Availability:** the question sets no availability target, and the design has no single point of failure: two cache nodes, 32 app servers, a queue and three history nodes. The canvas estimate is about 99.99% for reads and 99.98% for submissions.

**Security, privacy and abuse protections**

- **Scores come only from game servers,** signed, never from players' devices.
- **Plausibility checks** (maximum score per match, rate of improvement) flag cheaters.
- **Rate limits per player** on reads stop scrapers.

## 10. Cover operations and validate the design

**What to watch**

- Leaderboard read and submit p99.
- Cache memory, replication and persistence status.
- Queue age and worker throughput.
- Removed or flagged scores per day (cheating).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Top 100 and my rank | Sorted set: `ZREVRANGE` and `ZREVRANK`, O(log n). |
| Best score only | `ZADD ... GT`. |
| History kept | Queue → workers → NoSQL history. |
| 20,000 reads/s, 5,000 writes/s | Cache 25%, app 78%, queue 50%, workers 77%, history 50%. |
| p99 ≤ 50 ms | Canvas estimate: 23 ms reads, 28 ms submissions. |

**Summary:** keep every player's best score in an in-memory sorted set that survives restarts, answer top-100 and rank in O(log n), and store the full score history in the background so the board can always be rebuilt.

**Next improvement:** weekly and friends leaderboards as extra sorted sets, expired automatically.

**Limitations:** a single global set; display names come from a separate cache.

**If requirements grow:** shard by score range, regional leaderboards, and approximate ranks ("top 5%") for players far down the list.
