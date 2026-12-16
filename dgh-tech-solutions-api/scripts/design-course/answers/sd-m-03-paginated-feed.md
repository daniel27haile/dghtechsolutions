# A paginated activity feed: model answer

## 1. Clarify the problem and scope

**What we are designing:** an activity feed API that returns 20 items per page. Users scroll deep, and pages far down (`OFFSET 5000`) have become slow; the database is overloaded.

**Users and main use cases**

- A user scrolls their feed, newest first, one page at a time.
- New activity is added all the time.

**Facts from the question:** 6,000 page reads/s, 300 writes/s, p99 of 100 ms or less, 20 items per page.

**Assumptions**

- The feed is per user (`user_id`) *(assumption)*.
- Infinite scroll, not "jump to page 7" *(assumption)*.
- Users may see changes with a second or so of delay *(assumption)*.

**Out of scope:** how the feed's items are generated and ranked; deleting items.

## 2. Define requirements

**Functional requirements**

1. Return the newest 20 items of a user's feed.
2. Return the next 20 after a given point, without duplicates or gaps when new items arrive.
3. Add new items.

**Non-functional requirements**

- **Scale:** 6,000 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less, at any depth *(from the question)*.
- **Database load:** under 100% *(from the task)*.
- **Consistency:** a page may lag the newest writes by about a second (replica lag) *(assumption)*.
- **Security:** a cursor must not let a user read someone else's feed *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Rows read for page at OFFSET 5,000 | 5,000 + 20 | 5,020 rows | 250 times the work of the first page. |
| Rows read with a cursor | 20 | 20 rows | Same cost at any depth. |
| Database load with indexed cursor queries | 6,000 ÷ (4 copies × 3,000) + 300 ÷ 1,000 | 50% + 30% = 80% | Primary plus three read replicas. |
| With one copy | 6,000 ÷ 3,000 | 200% | Why replicas are needed even with the index. |
| App servers | 6,300 ÷ 8,000 | ≈ 79% | Eight instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Page read | 2 + 20 + 10 | 32 ms, under 100 ms |
| Write | 2 + 20 + 10 | 32 ms |

**What this tells us:** the slowness is not traffic but the query: `OFFSET 5000` reads 5,020 rows to return 20. With cursor pagination every page reads 20 rows, and four database copies carry 6,000 page reads/s at about 50% each. One copy alone would be 200% busy, so the replicas are still needed.

## 4. Identify the main flows

1. **Open the feed.** The app returns the newest 20 items and a cursor (the last item's time and id, signed).
2. **Scroll for more.** The client sends the cursor; the app asks a replica for the 20 items just older than it, using the index, and returns them with a new cursor.
3. **New item added.** Inserted on the primary; replicas copy it within about a second.

**Edge cases**

- **New items arrive while scrolling:** they appear at the top; they don't shift later pages, so nothing is duplicated or skipped (the problem with OFFSET).
- **Two items with the same time:** the cursor includes the id, so ties are ordered.
- **Tampered or old cursor:** the signature check fails and the client gets 400 and starts from the top.
- **End of the feed:** no next cursor is returned.

## 5. Define APIs or system interfaces

```
GET /feed?limit=20                     → 200 { items: [...20], nextCursor: "eyJ0IjoiMjAyNi0xMi0xMVQxNDowMzoyMloiLCJpZCI6OTkxMn0" }
GET /feed?limit=20&cursor=eyJ0Ijoi…    → 200 { items: [...], nextCursor }   (nextCursor null at the end)
POST /feed/items { type, payload }     → 201 { id, createdAt }
```

Errors: `400` malformed or tampered cursor; `400` limit above 50.

The cursor is **opaque** (the client just passes it back). It is base64 of `{ t: created_at, id }` plus a signature, so clients can't edit it to read other users' data.

## 6. Define the data model

```
feed_items(
  id          bigint PRIMARY KEY,
  user_id     bigint NOT NULL,
  created_at  timestamp NOT NULL,
  type        text NOT NULL,
  payload     jsonb NOT NULL
)
INDEX feed_user_recent ON feed_items (user_id, created_at DESC, id DESC)
```

**Page query (cursor pagination):**

```
SELECT * FROM feed_items
WHERE user_id = ?
  AND (created_at, id) < (?, ?)          -- the cursor's values
ORDER BY created_at DESC, id DESC
LIMIT 20
```

The index matches the `WHERE` and `ORDER BY` exactly, so the database jumps to the cursor position in the index and reads 20 entries.

**Access patterns**

- Page of the feed: `feed_items WHERE user_id = ? AND (created_at, id) < (:cursor) ORDER BY created_at DESC, id DESC LIMIT 20`, on a replica, using the `feed_user_recent` index.
- New item: one `INSERT` on the primary.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads page requests over the app servers.
- **App servers × 8:** check and build cursors and run the page query.
- **SQL database, primary:** takes the 300 inserts/s.
- **Read replicas × 3:** serve the 6,000 page reads/s between them; each is about 50% busy.

Client → Load balancer → 8 App servers → SQL database: one primary for writes, three read replicas for page reads.

**Read flow**

1. The app asks for the next page, sending the cursor from the previous one.
2. The app server decodes and verifies the cursor (it is signed, so it can't be forged).
3. It runs the page query on a replica: 20 rows found directly through the index, however deep the page.
4. It returns the 20 items and a new cursor built from the last one. About 32 ms.

**Write flow**

1. A new activity is inserted on the primary.
2. The replicas copy it within about a second.
3. It appears at the top of the feed on the next first-page read.

A cache is not needed: with the index, replicas handle the load at 80%, and deep pages are spread across too many different cursors to cache well.

## 8. Deep-dive into the hardest parts

**Why OFFSET gets slower the deeper you go.** `OFFSET 5000 LIMIT 20` doesn't jump to row 5,000. The database walks 5,000 rows in order and throws them away, then returns 20. Cost grows with depth, and the users who scroll deepest pay the most. A cursor says "items older than this one", which the index can find directly, so every page costs the same.

**Ties and correctness.** Two items can share the same `created_at`. A cursor of only `created_at < t` would **skip** items that share the boundary timestamp, and `<=` would **repeat** them. Adding `id` as a tie-breaker makes every position unique: `(created_at, id) < (t, id)`. The index includes `id` for the same reason.

**No duplicates when new items arrive.** With OFFSET, a new item at the top pushes everything down by one, so the next page repeats an item. A cursor is anchored to an item, not a position, so new items don't affect later pages.

**When is OFFSET still fine?** Small lists (a few hundred rows), admin tables with page numbers, and data that rarely changes. "Jump to page 7" needs offsets, or precomputed page boundaries.

**Alternative considered:** keeping `OFFSET` and adding more replicas. Each deep page would still read thousands of rows, so it would take dozens of copies and pages would still slow down the deeper users scroll. Cursors fix the cause instead.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cursors:** constant cost and stable pages, but no "jump to page N" and no total page count without extra work.
- **Read replicas:** spread reads, but add replica lag: a just-created item may not appear for a second. For your own new item, read from the primary for a few seconds after writing (**read-your-writes**).
- **Three replicas:** they cost machines, but the estimate (200% on one copy) requires them.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One replica down | Reads move to the others: 6,000 ÷ 9,000 = 67% + 30% writes on each = 97% | Tight; add a fourth replica for headroom. |
| Primary down | New items fail; reading still works | Single point of failure for writes; next step: automatic failover to a replica. |
| Replica lag spikes | Newest items appear late | Alert on lag; read-your-writes from the primary. |
| Bad cursor | `400`; the client restarts from the top | Signature check. |

**Availability:** the question sets no availability target. Reads survive one replica failing (the other copies take its share, at about 67% each). The primary is a single point of failure for writes; automatic failover is the next step.

**Security, privacy and abuse protections**

- **Cursors are signed** (so clients can't forge them to read other users' items) and contain no private data.
- **Each feed is filtered by the signed-in user.**
- **Page size capped** at 50, and rate limits stop clients pulling the whole history in a loop.

## 10. Cover operations and validate the design

**What to watch**

- Page p99 by page depth: it should be flat.
- Rows examined per query: about 20.
- Replica lag (alert above 5 s) and load per database copy.
- `400` responses on bad cursors (a client bug or tampering).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Newest 20 | Index `(user_id, created_at DESC, id DESC)` + `LIMIT 20`. |
| Next page without duplicates or gaps | Cursor of `(created_at, id)`. |
| Add items | Insert on the primary. |
| 6,000 reads/s, 300 writes/s | Four copies at 80%; app 79%. |
| p99 ≤ 100 ms at any depth | Canvas estimate: about 32 ms; cost doesn't grow with depth. |

**Summary:** replace OFFSET with a cursor that the index can jump to, break ties with `id`, and spread reads over three replicas.

**Next improvement:** a fourth replica to survive a replica failure, plus automatic primary failover; cache the first page per user if most reads are first pages.

**Limitations:** clients can't jump to "page 300"; only forward and back.

**If requirements grow:** precomputed feeds (fan-out, see the news feed question) and archiving old items.
