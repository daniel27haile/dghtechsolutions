# Client, server and database: model answer

## 1. Clarify the problem and scope

**What we are designing:** a small guestbook website. Visitors read the messages other people left and can leave a new one.

**Users and main use cases**

- A visitor opens the guestbook and reads the latest messages.
- A visitor writes a message (name and text) and posts it.

**Assumptions**

- Anyone can post; there are no accounts *(assumption)*.
- A message is short: a name up to 50 characters and text up to 500 *(assumption)*.
- Messages are shown newest first, 20 per page *(assumption)*.

**Out of scope:** user accounts, editing or deleting messages, spam filtering, images.

## 2. Define requirements

**Functional requirements**

1. Show the latest messages, newest first, one page at a time.
2. Let a visitor post a message with a name and text.
3. Keep every posted message (it must not disappear after a restart).
4. The browser must never talk to the database directly; every request goes through the app server *(from the question)*.

**Non-functional requirements**

- **Scale:** 100 reads per second and 10 writes per second *(from the question)*.
- **Latency:** p99 of 200 ms or less *(from the question)*. *p99* means 99 out of 100 requests are at least this fast.
- **Durability:** a posted message is stored on disk before we say "posted" *(assumption)*.
- **Security:** database credentials stay on the server; input is validated and escaped so a message can't inject code into the page *(assumption)*.
- **Availability:** not stated in the question, so a short outage is acceptable for a small site *(assumption)*. We come back to this in section 9.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Total requests | 100 reads/s + 10 writes/s | 110 req/s | Tiny for one server. |
| App server load | 110 ÷ 1,000 req/s per instance | 11% | One instance is plenty. |
| Database load | 100 ÷ 3,000 reads/s + 10 ÷ 1,000 writes/s | 3.3% + 1% ≈ 4.3% | One database is plenty. |
| Messages per day | 10 writes/s × 86,400 s | ≈ 864,000 | The table grows quickly; pages must not read the whole table. |
| Storage per day | 864,000 × ~600 bytes | ≈ 0.5 GB/day ≈ 190 GB/year | Fits one database for years. |
| Read latency (p99 estimate) | app server 20 ms + database 10 ms | 30 ms | Far under the 200 ms target. |

The capacities (1,000 requests/s per app server, 3,000 reads/s and 1,000 writes/s for a database, 20 ms and 10 ms) are the canvas's round teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the simplest possible design, one app server and one database, meets the load and latency targets with lots of room. Adding more blocks would add cost without meeting any requirement.

## 4. Identify the main flows

1. **Read the guestbook.** The visitor opens the page; the browser asks the app server for the latest messages; the app server reads one page of messages from the database (newest first) and returns them; the browser shows them.
2. **Post a message.** The visitor types a name and text and presses Post; the browser sends them to the app server; the app server checks them (not empty, not too long), stores the message in the database, and returns it; the browser adds it to the top of the list.

**Edge cases**

- **Double click on Post:** the same message could be saved twice. The browser disables the button while sending; the server can also reject an identical message from the same visitor within a few seconds.
- **Empty or very long text:** rejected with a clear error (400) before anything is stored.
- **Text containing HTML or script:** stored as plain text and escaped when shown, so it can't run in other visitors' browsers.
- **No messages yet:** the page shows "Be the first to sign the guestbook" instead of an empty list.
- **Database unavailable:** the read fails with a friendly "try again" message; nothing is half-saved.

## 5. Define APIs or system interfaces

The browser talks to the app server over HTTPS with two endpoints.

**List messages**

```
GET /messages?before=<cursor>&limit=20
200 OK
{ "messages": [ { "id": 812, "name": "Ana", "text": "Lovely site!", "createdAt": "2026-12-11T10:15:00Z" } ],
  "nextCursor": "812" }
```

`before` is a *cursor*: the id of the last message on the previous page. The server returns the next 20 older messages. A cursor stays correct while new messages arrive, unlike "page 5".

**Post a message**

```
POST /messages
{ "name": "Ana", "text": "Lovely site!" }
201 Created
{ "id": 813, "createdAt": "2026-12-11T10:16:02Z" }
```

Errors: `400` if the name or text is empty or too long; `429` if one visitor posts too often *(assumption: a simple per-IP limit)*. A double click could post twice; for a guestbook that is acceptable, so we don't add idempotency keys here.

## 6. Define the data model

One table in a SQL database:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | bigint, primary key, auto-increment | Also gives newest-first order. |
| `name` | varchar(50) | Required. |
| `text` | varchar(500) | Required. |
| `created_at` | timestamp | Set by the server. |

**Access patterns**

- Read a page: `SELECT … WHERE id < :cursor ORDER BY id DESC LIMIT 20`. The primary key index finds the page directly, without scanning the table.
- Write: `INSERT` one row.

**Why a SQL database:** the data is a simple table, the load is small, and SQL gives durable storage and ordering out of the box. Nothing in the requirements needs a different kind of store.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Client** (the visitor's browser): shows the page and sends the two requests above.
- **App server**: validates input, escapes text, runs the queries and returns JSON. It is the only block holding the database password (functional requirement 4).
- **SQL database**: stores messages durably (functional requirement 3).

**Read flow**

1. The browser sends `GET /messages`.
2. The app server queries the newest 20 messages using the primary key index.
3. The database returns the rows; the app server sends them as JSON.
4. Time: about 20 ms (app server) + 10 ms (database) = 30 ms.

**Write flow**

1. The browser sends `POST /messages` with name and text.
2. The app server checks length, rejects empty fields and stores the text safely (parameterized query, so it can't change the SQL).
3. The database saves the row to disk and returns the new id.
4. The app server replies `201 Created`. The visitor's message appears at the top on the next read.

## 8. Deep-dive into the hardest parts

**Why the browser must not talk to the database**

If the browser connected to the database, the database username and password would have to be in the page's code. Anyone could open the browser's developer tools, copy them, and read, change or delete every message. Putting the app server in the middle means:

- The secret stays on the server.
- The server decides what is allowed (only "list" and "add", never "delete all").
- Input is checked in one place.

**Alternative considered:** a database that browsers may call directly with fine-grained access rules (some hosted products work this way). It can work, but the rules become your security boundary and are easy to get wrong. For a beginner design, a server in the middle is the clear, safe default.

**Paging a growing table**

At about 864,000 messages a day, `SELECT * FROM messages` would soon return millions of rows. Reading 20 rows by primary key keeps each read fast however big the table gets. Offset paging (`LIMIT 20 OFFSET 100000`) gets slower as the offset grows and can skip or repeat rows when new messages arrive, so we use the cursor instead.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **One app server, one database:** cheap and simple, and enough for 110 requests/s. The cost is that each one is a *single point of failure* (one copy whose failure stops everything).
- **No cache:** reads are already 30 ms and the database is about 4% busy, so a cache would add a moving part without meeting any requirement.
- **No idempotency on posts:** a rare duplicate message is acceptable for a guestbook.

**What happens when things fail**

| Failure | What users see | Recovery |
| --- | --- | --- |
| App server crashes | The site is down (errors or timeouts). | Restart it automatically (a process manager or the hosting platform). Usually back in under a minute. |
| Database down | Pages fail to load and posts fail. Nothing posted before is lost, because rows are on disk. | Restart; nightly backups protect against disk loss *(assumption)*. |
| Bad input (very long text, HTML) | Rejected with `400`, or shown as plain text. | Validation and escaping on the server. |

**Availability:** the app server (99.5%) and the database (99.9%) are in a row, so they multiply: 0.995 × 0.999 ≈ 99.4%, about 4 hours of downtime a month. The question sets no availability target, so this is acceptable for a small guestbook. If the owner later asks for 99.9%, see the next improvement in section 10.

**Security, privacy and abuse protections**

- **No database access from the browser:** only the app server holds the database password (the question's rule).
- **Escaping and parameterized queries:** stop stored scripts (XSS) and SQL injection.
- **Rate limit posts** per IP address (for example 5 per minute) and a length limit, to stop spam floods.
- **HTTPS** for every request; messages are public, so no other personal data is collected.

## 10. Cover operations and validate the design

**What to watch**

- Request rate, error rate (5xx) and p99 latency on the app server.
- App server CPU and memory; database CPU, connections and disk space (the table grows about 0.5 GB a day).
- Alerts: error rate above 1% for 5 minutes, p99 above 200 ms, disk over 80% full.
- Logs: one line per request (method, path, status, time), with no message text in error logs.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Show latest messages, paged | `GET /messages` with a cursor, primary-key index. |
| Post a message | `POST /messages`, validated on the app server. |
| Keep every message | Stored in the SQL database on disk; backups. |
| Browser never talks to the database | Client → App server → SQL database only. |
| 100 reads/s, 10 writes/s | App server 11% busy, database about 4% busy. |
| p99 ≤ 200 ms | Canvas estimate: about 30 ms (20 + 10). |
| Security | Credentials only on the server; validation and escaping. |

**Summary:** three blocks in a line (browser, app server, database) meet every requirement with plenty of room.

**Next improvement:** if traffic grows past about 800 requests/s, or the owner needs high availability, put a load balancer in front of two or more app servers and give the database a replica with automatic failover. That removes both single points of failure.

**Limitations:** one app server and one database are each a single point of failure, so any restart takes the site down; there is no moderation for abusive messages.

**If requirements grow:** add a load balancer and a second app server, then a database replica with failover (the next question); add a cache for the first page if reads grow a lot; add a report button and moderation if abuse appears.
