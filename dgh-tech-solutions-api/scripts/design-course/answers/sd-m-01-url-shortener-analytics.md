# URL shortener: aliases, expiry and click analytics: model answer

## 1. Clarify the problem and scope

**What we are designing:** a URL shortener that already redirects short codes to long URLs, now with three additions: custom aliases (`/spring-sale` instead of `/a7Kq2`), expiry dates, and click analytics. Today every redirect writes a click row before redirecting, and redirects have become slow.

**Users and main use cases**

- Anyone clicks a short link and is redirected.
- A link owner creates links (random or custom), sets an expiry, and views click counts.

**Facts from the question:** 20,000 redirects/s, 50 link writes/s, p99 of 50 ms or less, one click event per redirect.

**Assumptions**

- About 95% of redirects hit a small set of popular links, so a cache hit rate of 95% is realistic *(assumption)*.
- Owners accept analytics that lag by a few seconds *(assumption)*.
- A worker can process about 1,000 click events per second *(assumption; set on the canvas)*.

**Out of scope:** link previews, QR codes, malware scanning (mentioned in section 9), billing.

## 2. Define requirements

**Functional requirements**

1. Redirect a code to its long URL; return `410 Gone` for an expired link and `404` for an unknown one.
2. Create a link with a random code or a custom alias, optionally with an expiry date.
3. Record one click event per redirect (time, referrer, country).
4. Show owners click counts per link per hour.

**Non-functional requirements**

- **Scale:** 20,000 redirects/s and 50 writes/s *(from the question)*.
- **Latency:** p99 of 50 ms or less for redirects *(from the question)*.
- **Isolation:** analytics must never slow or break redirects *(from the task)*.
- **Analytics freshness:** counts within about a minute *(assumption)*.
- **Analytics accuracy:** approximately right; losing a tiny fraction of clicks during an outage is acceptable *(assumption)*.
- **Durability:** a created link keeps working until it expires *(assumption)*.
- **Security:** custom aliases can't take over someone else's code; link creation is rate-limited *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Click events per day | 20,000 × 86,400 | ≈ 1.7 billion | Far too many to store as SQL rows on the redirect path. |
| Database reads | 20,000 × (1 − 0.95) | 1,000/s | Cache misses only. |
| Database load | 1,000 ÷ 3,000 + 50 ÷ 1,000 | 33% + 5% ≈ 38% | One database. |
| Cache load | 20,050 ÷ 50,000 | ≈ 40% | One node. |
| App servers | 20,050 ÷ 26,000 | ≈ 77% | 26 instances. |
| Queue | 20,000 ÷ (5 partitions × 5,000) | 80% | Five partitions. |
| Workers | 20,000 ÷ (25 × 1,000) | 80% | 25 workers drain 25,000/s, so the backlog doesn't grow. |
| Analytics store | 20,000 writes × 3 copies ÷ (8 nodes × 10,000) | 75% | Eight nodes; each write is stored on three nodes for safety. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Redirect, average | 2 + 20 + 1 + 5% × 10 + 5 (enqueue) | 28.5 ms |
| Redirect, p99 (a miss) | 2 + 20 + 1 + 10 + 5 | 38 ms, under 50 ms |
| Create link | 2 + 20 + 1 + 10 | 33 ms |

**What this tells us:** the redirect itself is cheap once the click write is removed. The real volume, 20,000 events/s, belongs to analytics, which must sit off the redirect path.

## 4. Identify the main flows

1. **Open a short link.** The app looks up the code (cache first), checks the expiry, redirects at once, and puts a click event on the queue; it doesn't wait for analytics.
2. **Create a link.** The owner sends a URL, an optional custom alias and an optional expiry; the app validates them and inserts the link; a taken alias is rejected.
3. **Count clicks.** Workers take click events from the queue and add them to hourly counts per link.
4. **View analytics.** The owner asks for a link's clicks; the app reads the hourly counts.

**Edge cases**

- **Expired link:** 410 Gone, and no click is counted.
- **Alias already taken, or reserved words** (`admin`, `api`): 409 or 400 before inserting.
- **A click event delivered twice:** each event has an id; workers skip ids they've already counted, so counts stay right.
- **Bots and link previews:** counted separately (by user agent) so owners see real clicks.

## 5. Define APIs or system interfaces

```
GET /{code}                         → 302 Location: <long_url>
                                       410 expired, 404 unknown
POST /links { longUrl, alias?, expiresAt? }   → 201 { code, shortUrl }
                                       409 alias_taken, 400 invalid URL or alias, 429 too many
GET /links/{code}/stats?from=…&to=…   → 200 { buckets: [ { hour, clicks } ] }   (owner only, 403 otherwise)
```

**Click event (queue message):**

```
{ "code": "spring-sale", "at": "2026-12-11T14:03:22Z", "referrer": "news.example", "country": "DE" }
```

## 6. Define the data model

**SQL: links** (small, needs uniqueness)

```
links(
  code        varchar(32) PRIMARY KEY,     -- random or custom; one namespace
  long_url    text NOT NULL,
  owner_id    bigint NOT NULL,
  is_custom   boolean NOT NULL,
  expires_at  timestamp NULL,
  created_at  timestamp NOT NULL
)
```

- Custom aliases and random codes share **one** column, and the primary key keeps them unique, so an alias can never clash with a random code.
- The redirect is a primary-key lookup on `code`.

**Cache:** key `link:{code}` → `{ longUrl, expiresAt }`. The cached value includes `expiresAt`, so the app can return 410 without touching the database.

**NoSQL: click counts** (huge, write-heavy, simple access)

```
key:   (code, hour)            e.g. ("spring-sale", "2026-12-11T14")
value: { clicks: 1832, byCountry: { DE: 410, … } }
```

A **NoSQL store** here is a key-value/wide-column store that spreads keys across many nodes. It fits because we always read by `(code, time range)`, never join, and need to absorb many thousands of writes per second by adding nodes.

**Access patterns**

- Redirect (20,000/s): cache `link:{code}`; on a miss, `links` by primary key `code`; check `expires_at`.
- Create: `INSERT` into `links`; the primary key rejects a taken custom alias (`409`) and a random code that collides (retry).
- Record a click: publish an event to the queue; workers write clicks in batches to the analytics store, keyed by `(code, day)`.
- Reports: read pre-summed counts per link and day from the analytics store, never the raw clicks.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads redirects and API calls over the app servers.
- **App servers × 26:** look up codes, send `302` or `410`, and publish a click event without waiting for it to be stored.
- **Cache:** answers 95% of code lookups in about 1 ms.
- **SQL database:** the source of truth for links, aliases and expiry; its primary key keeps codes unique.
- **Queue (5 partitions):** absorbs 20,000 click events/s so redirects never wait for analytics.
- **Workers × 25:** read the events and write them in batches.
- **Analytics store (8 nodes):** a NoSQL store built for heavy writes; holds 1.7 billion click events a day and the daily counts.

**Redirect flow (fast path)**

1. Client → Load balancer → App server.
2. Look up `link:{code}` in the cache. On a miss (5%), read the database and fill the cache.
3. If expired → 410; else → 302 to the long URL.
4. **Publish** a click event to the queue (about 5 ms, no waiting for it to be processed) and respond.

**Analytics flow (slow path)**

5. 25 workers consume events, group them by `(code, hour)` and add the counts into the NoSQL store.

**Create flow:** validate the URL and alias, insert into `links` (the primary key rejects a taken alias with 409).

## 8. Deep-dive into the hardest parts

**What must the redirect read, and what can wait?**

The redirect needs exactly one thing: `code → long_url (+ expires_at)`. Everything about analytics can wait seconds. Moving the click write behind a queue removes a database write per redirect (20,000/s, which no single SQL primary could take at 1,000 writes/s) and replaces it with a 5 ms publish.

**Publishing reliably without slowing redirects.** If the queue is slow or down, the redirect must still succeed:

- Use a short timeout (for example 20 ms) on the publish.
- On failure, keep events in a small in-memory buffer and retry; if the buffer fills, **drop** the event and count drops in a metric.
- This is the trade: analytics may lose a few clicks during a queue outage, but redirects never fail because of analytics. It matches the "approximately right" requirement.

**Writing 20,000 events/s efficiently.** On the canvas each event is one store write (75% load). In practice workers **batch**: each worker adds up a few seconds of events in memory and writes one increment per `(code, hour)`. A popular link with 2,000 clicks/s then costs one write per batch instead of 2,000. This also avoids a **hot key** (one key receiving most writes). Batching means a worker crash can lose its unflushed counts, unless it acknowledges queue messages only after flushing. That is the approach to use: messages are redelivered and counts may be added twice in rare cases (**at-least-once**), which is acceptable for analytics.

**Expiry and aliases**

- Expiry is checked on every redirect from the cached `expiresAt`. A cache TTL no longer than the time to expiry ensures the cache never serves an expired link as live.
- Reserve words like `api`, `admin` and `login` so aliases can't shadow app routes.

**Alternative considered:** keeping the click insert inside the redirect, but on a faster database. It would still add a write to every redirect, and 20,000 inserts/s with 3 copies each is far more than a SQL database takes. Publishing to a queue costs about 5 ms and moves the heavy writing off the redirect path.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async analytics:** redirects at about 38 ms p99 (estimate) instead of waiting on a store write, in exchange for counts that lag a few seconds and may very rarely double-count or drop events.
- **Two stores (SQL + NoSQL):** SQL gives uniqueness for codes; NoSQL scales the high-volume counts. More to operate, but each fits its data.
- **Cache:** removes 95% of database reads; adds a dependency.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Queue down | Redirects still work; analytics paused, a few clicks dropped once the buffer fills | Publish timeout + buffer; alert on dropped events. |
| Workers slow or down | Nothing for redirects; analytics fall behind | Queue holds the backlog; add workers to catch up. |
| Analytics store node down | Nothing for redirects | Each count lives on 3 nodes; writes continue on the others. |
| Cache down | All 20,000 reads go to the database (≈ 670%): redirects fail | Single point of failure; next step: replicated cache cluster. |
| Database down | Cached links still redirect; new links and misses fail | Single point of failure; next step: replica with failover. |

**Availability:** the question sets no availability target. Redirects depend on the load balancer, app servers, cache and the SQL database; analytics is off the redirect path, so a queue, worker or analytics store failure loses or delays click data but never breaks a redirect. The single SQL database and single cache are the main risks; replicas with failover are the next step.

**Security, privacy and abuse protections**

- **Target URLs checked** against malware and phishing lists, at creation and periodically.
- **Analytics are private to the link's owner;** referrers and countries are aggregated, not raw IPs *(privacy)*.
- **Rate limits** on link creation and on redirects per IP, and the ability to disable abusive links.

## 10. Cover operations and validate the design

**What to watch**

- Redirect p99 (alert above 50 ms) and 5xx rate.
- Cache hit rate (alert below 90%).
- Queue backlog and the age of the oldest event; alert if events are older than 5 minutes.
- Worker throughput and dropped events.
- Analytics store write latency; `404` and `410` rates.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Redirect, 410 for expired | Cache → database lookup; `expiresAt` checked. |
| Custom aliases | One primary-key namespace; 409 on clash; reserved words. |
| One click event per redirect | Published to the queue after the lookup. |
| Click counts per hour | Workers aggregate into NoSQL by `(code, hour)`. |
| 20,000 reads/s, 50 writes/s | Cache 40%, DB 38%, app 77%, queue 80%, workers 80%, store 75%. |
| p99 ≤ 50 ms | Canvas estimate: about 38 ms. |
| Analytics never break redirects | Async publish with timeout, buffer and drop. |

**Summary:** keep the redirect to a cache-then-database lookup, and send click events to a queue where workers count them into a NoSQL store that scales by adding nodes.

**Next improvement:** batch increments in the workers (cuts store writes sharply), replicate the cache and database, and add a CDN or edge redirect for the most popular links.

**Limitations:** analytics lag by seconds to a minute; hourly granularity only.

**If requirements grow:** partition the queue and add workers, store counts in a time-series or NoSQL store, and serve redirects from a CDN edge.
