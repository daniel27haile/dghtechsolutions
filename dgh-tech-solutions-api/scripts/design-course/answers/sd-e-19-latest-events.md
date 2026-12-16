# The latest ten events: model answer

## 1. Clarify the problem and scope

**What we are designing:** an activity panel that shows each signed-in user their ten most recent events (logins, payments, messages). It appears on every page, so it is read constantly.

**Users and main use cases**

- Users see their latest ten events on every page.
- Other services record new events for a user.

**Facts from the question:** 8,000 reads/s, 400 writes/s (new events), p99 of 100 ms or less.

**Assumptions**

- An event is small: type, short text, time, about 200 bytes *(assumption)*.
- Around 90% of panel reads can be served from the cache *(assumption: the same user loads many pages in a row)*.
- Events older than 90 days are rarely read *(assumption)*.

**Out of scope:** the full event history page, search and notifications.

## 2. Define requirements

**Functional requirements**

1. Record a new event for a user.
2. Return that user's ten newest events, newest first.
3. A new event appears in the panel on the next page load.

**Non-functional requirements**

- **Scale:** 8,000 reads/s and 400 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Freshness:** a user sees their own new event right away *(assumption: users expect to see the payment they just made)*.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** recorded events are kept at least 90 days *(assumption)*.
- **Security:** a user sees only their own events *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Events per day | 400 × 86,400 | ≈ 35 million | |
| Storage per day | 35 M × 200 B | ≈ 7 GB | ≈ 630 GB for 90 days: plan an archive. |
| Reads reaching the database | 8,000 × (1 − 0.9) | 800/s | The cache absorbs 7,200/s. |
| Database load | 800 ÷ (2 × 3,000) + 400 ÷ 1,000 | 13% + 40% ≈ 53% | Primary + one read replica. |
| Without a cache | 8,000 ÷ 3,000 | ≈ 2.7 copies of reads | Three or more copies and slower pages. |
| Cache load | 8,400 ÷ 50,000 | ≈ 17% | One node. |
| App servers | 8,400 ÷ 11,000 | ≈ 76% | Eleven instances. |
| Latency (canvas estimate) | read avg 24 ms, p99 33 ms; writes 33 ms | | Meets 100 ms. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the panel is on every page, so reads are 20 times the writes. A cache with a 90% hit rate cuts database reads to 800/s, and a replica shares them; the primary is about 53% busy, mostly from the 400 inserts/s. Eleven app servers carry 8,400 requests/s at about 76%.

## 4. Identify the main flows

1. **Record an event.** The service inserts the event on the database primary, then deletes the user's cached list.
2. **Show the panel.** The app server reads the user's cached list; on a miss it runs the indexed query on the replica for the ten newest events and caches them.

**Edge cases**

- **Two events at the same moment:** sorting by (time, id) keeps the order stable.
- **The replica is a moment behind when reloading the cache:** the new event could be missing from the reloaded list. Reload from the primary just after a write, or keep the cache expiry short.
- **A brand-new user with no events:** an empty panel, cached like any other.
- **Very active users:** only the ten newest are kept in the cache, so the entry stays small.

## 5. Define APIs or system interfaces

```
GET  /me/events/latest            → 200 { events: [ { id, type, text, at } ×10 ] }
POST /internal/users/{id}/events { type, text, at }   → 201 { id }   (other services only)
```

## 6. Define the data model

```
events(
  id          bigint PRIMARY KEY,
  user_id     bigint NOT NULL,
  type        text NOT NULL,
  text        text NOT NULL,
  created_at  timestamp NOT NULL
)
INDEX events_user_recent ON events (user_id, created_at DESC)
```

**The query:**

```
SELECT id, type, text, created_at FROM events
WHERE user_id = ? ORDER BY created_at DESC LIMIT 10
```

A **composite index** is one index on several columns, in order. `(user_id, created_at DESC)` keeps each user's events together, already sorted newest first, so the database jumps to the user and reads exactly ten entries. An index on `user_id` alone would still have to sort all of a user's events.

**Cache entry:** key `events:{userId}`, value = the ten events as JSON, with a TTL of a few minutes as a safety net.

**Access patterns**

- The panel: cache `events:{userId}`; on a miss, `events WHERE user_id = ? ORDER BY created_at DESC LIMIT 10` on the replica, served by the `(user_id, created_at)` index.
- A new event: one `INSERT` on the primary, then delete the user's cache key.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads page loads over the app servers.
- **App servers × 11:** read the panel through the cache and record new events.
- **Cache:** holds each active user's ten latest events; answers 90% of reads.
- **SQL database (primary + 1 read replica):** stores every event; the replica serves cache misses, the primary takes the inserts.

Client → Load balancer → 11 App servers, which use a **cache** for reads and a SQL database (primary + 1 read replica) for everything else.

**Read flow (cache-aside)**

1. A page loads; the app server checks the cache for `events:{userId}`.
2. **Hit** (90%): return the ten events. About 24 ms on average.
3. **Miss:** run the indexed query on the replica, store the list in the cache, return it. About 33 ms.

**Write flow**

1. An event happens (a login, a payment); the app server inserts it on the primary.
2. It **deletes** `events:{userId}` from the cache.
3. The user's next page load misses once and reloads the fresh list.

## 8. Deep-dive into the hardest parts

**How does the cached list stay correct when a new event arrives?**

There are two options:

1. **Delete the key** (chosen). It is simple and always correct: the next read rebuilds the list from the database.
2. **Update the cached list in place** (push the new event, trim to ten). This saves one database read, but if two events arrive together, two updates can race and one event gets lost.

At 400 events/s, deleting costs at most 400 extra database reads per second, which fits easily. So we choose the simpler, safer option.

**Replica lag.** A read replica copies the primary with a small delay (replication lag), usually milliseconds. If a miss reads the replica just after a write, it could cache a list missing the new event. Defences:

- Read the user's own list from the primary for a few seconds after they write.
- Or delete the cache key again a second after the write (a "delayed double delete").

**Growth.** The table grows by about 7 GB a day. Partition it by month and archive old partitions, so the index stays small and fast.

**Alternative considered:** updating the cached list on every event (add the new one, drop the oldest) instead of deleting it. It avoids a miss after each event, but two events at once can overwrite each other's update and leave a wrong list. Deleting the key is simpler and always correct.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cache plus replica** add parts. That is justified because the database alone would need almost 2.7 copies' worth of read capacity.
- **Delete instead of update:** one extra read per new event, in exchange for no lost events.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Cache down | All 8,000 reads go to the database: 8,000 ÷ 6,000 > 100%, so the database overloads | Single point of failure; next step: cache replica, and the panel loads separately so pages still work. |
| Primary down | New events fail (or queue up); reads continue from the replica and cache | Promote the replica; let senders retry with the event id as idempotency key. |
| Stale list | Missing newest event for a moment | Read-your-writes rule and TTL. |

**Availability:** the question sets no availability target. Losing the cache sends all 8,000 reads/s to the database, more than it can take, so the panel slows down until the cache refills. Losing the primary stops new events; reads continue from the replica. Both are accepted for now.

**Security, privacy and abuse protections**

- **A user's events are visible only to that user;** cache keys include the user id taken from the session.
- **Events can contain sensitive details** (payments): show amounts masked as needed and keep them for a limited time.
- **The cache requires authentication** and is private.

## 10. Cover operations and validate the design

**What to watch**

- Cache hit rate; alert below 85%.
- Database load and replication lag.
- Panel p99 (alert above 100 ms).
- Size of the events table (about 7 GB a day), to plan an archive of old events.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Record events | Insert on the primary; delete the cache key. |
| Latest ten, newest first | Index `(user_id, created_at DESC)` + `LIMIT 10`. |
| See a new event next page | Cache key deleted on write; read your own writes from the primary. |
| 8,000 reads/s, 400 writes/s | 90% cache hits; database ≈ 53%; 11 app servers ≈ 76%. |
| p99 ≤ 100 ms | Canvas estimate: about 33 ms. |

**Summary:** the right composite index makes each lookup ten entries, and a per-user cache absorbs 90% of the reads.

**Next improvement:** a replica for the cache, and monthly partitions with an archive so the events table stays fast.

**Limitations:** older events are only in the database; the panel can be briefly stale if a delete fails.

**If requirements grow:** push new events live (WebSockets), store events in a NoSQL store partitioned by user, and archive old events.
