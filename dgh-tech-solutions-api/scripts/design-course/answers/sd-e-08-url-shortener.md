# A URL shortener: model answer

## 1. Clarify the problem and scope

**What we are designing:** a service that turns a long URL into a short link like `dgh.to/x7Kp2`, and redirects anyone who opens the short link to the long URL.

**Users and main use cases**

- A creator submits a long URL and gets a short link.
- A visitor opens a short link and is redirected (100× more common than creating).

**Facts from the question:** 20,000 redirects/s and 200 new links/s; most redirects are for popular links.

**Assumptions**

- Links never expire *(assumption)*.
- Anyone can create links; abuse controls are basic (rate limits) *(assumption)*.
- A long URL is up to 2,000 characters, about 500 bytes on average *(assumption)*.
- We don't need click analytics now, but may later *(assumption)*.

**Out of scope:** custom aliases, link editing, detailed analytics (a Medium question).

## 2. Define requirements

**Functional requirements**

1. Create a short code for a long URL.
2. Redirect `GET /{code}` to its long URL.
3. Two links never get the same code *(from the question)*.

**Non-functional requirements**

- **Scale:** 20,000 reads/s and 200 writes/s *(from the question)*.
- **Latency:** p99 of 80 ms or less *(from the question)*.
- **Cache:** at least 90% of redirects served from a cache *(from the task)*.
- **Durability:** a created link must keep working for years *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.
- **Security:** links to known malware are blocked, and link creation is rate-limited to stop spam *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers | 20,200 ÷ 1,000 per instance | 20.2 → **26 instances at 78%** | Redirects are cheap but numerous. |
| Load balancer | 20,200 ÷ 50,000 | 40% | One managed load balancer. |
| Cache | (20,000 lookups + 200 writes) ÷ 50,000 | 40% | One cache node. |
| Database reads with 95% hits | 20,000 × 5% | 1,000 reads/s | |
| Database total | 1,000 ÷ 3,000 + 200 ÷ 1,000 | 33% + 20% ≈ 53% | One database. Without the cache: 20,000 ÷ 3,000 = 667%. |
| New links per year | 200/s × 86,400 × 365 | ≈ 6.3 billion | Codes must have enough room. |
| Storage per year | 6.3 B × ~600 bytes | ≈ 3.8 TB/year | Large, but one big database or (later) a sharded one. |
| Code length | 62⁷ | ≈ 3.5 trillion | 7 base62 characters last for centuries at this rate. |
| Redirect latency (canvas estimate) | LB 2 + app 20 + cache 1 (+ 5% × database 10) | 23.5 ms average, 33 ms p99 | Meets 80 ms. |

*Base62* uses the characters 0–9, a–z, A–Z. Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** redirects dominate (100 to 1), so the design is shaped around reading one row by its code as fast as possible. A cache with a 95% hit rate keeps the database at about half busy, and 26 app servers carry 20,200 requests/s. Storage grows by about 4 TB a year, and 7-character codes give trillions of combinations, so running out of codes is not a concern for decades.

## 4. Identify the main flows

1. **Shorten a link.** The user sends a long URL; the app server validates it, creates a unique code, stores code → URL, and returns the short link.
2. **Open a short link.** The browser requests `/{code}`; the app server looks the code up (cache first, then database) and answers with a redirect to the long URL.

**Edge cases**

- **The same long URL shortened twice:** either return the existing code for that user or create a new one; both are fine, as long as each code is unique.
- **A code collision:** the unique key on `code` rejects a duplicate insert; the app generates another code and retries.
- **Unknown or deleted code:** 404 page; cache the "not found" briefly so bots can't hammer the database.
- **Invalid or dangerous URL** (not http/https, or on a malware list): rejected when shortening.

## 5. Define APIs or system interfaces

**Create**

```
POST /links { "url": "https://example.com/a/very/long/path?x=1" }
201 Created
{ "code": "x7Kp2aQ", "shortUrl": "https://dgh.to/x7Kp2aQ" }
```

Errors: `400` not a valid http(s) URL, `429` too many links from one client.

**Redirect**

```
GET /x7Kp2aQ
302 Found
Location: https://example.com/a/very/long/path?x=1
```

`404` with a friendly page if the code doesn't exist.

## 6. Define the data model

```
links(
  code        varchar(10) PRIMARY KEY,   -- unique
  long_url    varchar(2048) NOT NULL,
  created_at  timestamp NOT NULL
)
```

- **Redirect:** one lookup by primary key: `SELECT long_url FROM links WHERE code = ?`.
- **Uniqueness:** the primary key (a unique constraint) guarantees no two rows share a code, even if two app servers try at the same moment: the second insert fails and is retried.

**Cache:** key `link:{code}` → long URL, no expiry needed (links don't change), evicting least-recently-used entries when memory is full.

**Why SQL:** a simple key → value table with a uniqueness guarantee. A key-value store would also fit, and becomes attractive when storage grows to many terabytes.

**Access patterns**

- Redirect (20,000/s): cache `GET link:{code}`; on a miss, `SELECT long_url FROM links WHERE code = ?` by primary key, then fill the cache.
- Create (200/s): `INSERT` a new row with a random code; the primary key rejects a duplicate code and the app retries with a new one.
- Links are never updated, so a cached copy never goes stale.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** one address for `dgh.to`; spreads traffic over the app servers.
- **App servers × 26:** validate URLs, generate codes, look up codes and send `302` redirects.
- **Cache:** holds popular codes in memory and answers 95% of redirects in about 1 ms.
- **SQL database:** the source of truth for every link; the primary key guarantees codes are unique.

**Redirect flow**

1. A visitor opens `dgh.to/x7Kp2aQ`; the load balancer picks an app server.
2. The app server looks up `link:x7Kp2aQ` in the cache.
3. **Hit** (95%): reply `302` with the long URL. About 23 ms.
4. **Miss:** read from the database by primary key, store it in the cache, reply `302`. About 33 ms.

**Create flow**

1. The app server validates the URL.
2. It generates a code (section 8) and inserts the row; the unique key rejects any duplicate.
3. It returns the short URL. It may also put the new link in the cache, since new links are often clicked at once.

## 8. Deep-dive into the hardest parts

**Generating short codes**

| Method | How | Pros | Cons |
| --- | --- | --- | --- |
| Counter + base62 | Take the next number from a counter, write it in base62 | Short, never collides | Codes are guessable and reveal volume; the counter must be shared by all servers |
| Random | 7 random base62 characters | Not guessable, no coordination | Collisions possible: retry if the insert fails |
| Hash of the URL | First 7 characters of a hash | Same URL → same code | Collisions between different URLs; must check and adjust |

**Choice: random codes with a retry.** With 3.5 trillion possible codes and a few billion used, a collision is rare; the unique constraint catches it and the server simply tries a new code. No shared counter is needed, and codes can't be enumerated. (A counter is fine if guessable codes don't matter; give each server a block of numbers to avoid contention.)

**301 or 302?**

- **301 Moved Permanently:** browsers remember it and skip our service next time. Less traffic for us, but we never see repeat clicks and can't change the destination.
- **302 Found (temporary):** every click comes through us. More traffic, but analytics and fixing bad links stay possible.

We choose **302**, because analytics are a likely next feature and 20,000 req/s is already planned for.

**Why the hit rate is high:** clicks are hugely skewed: a link shared widely gets most of the traffic. The hot set is small enough for one cache node, so 95% is realistic.

**Alternative considered:** a counter that hands out codes in order (1, 2, 3… written in base 62). Codes are shorter and never collide, but the counter is a single shared place every create must go through, and sequential codes let anyone walk through all links. Random codes with a uniqueness check avoid both, at the cost of a rare retry.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cache:** removes 95% of database reads and cuts latency; adds a component the database now depends on.
- **Random codes:** no coordination, but a (rare) extra insert on collision.
- **302:** more traffic than 301, in exchange for analytics and control.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Cache node down | All 20,000 lookups hit the database (667%): redirects slow down or fail | Restart; add a second cache node; until then, protect the database by rate-limiting misses. |
| Database down | Cached links still redirect; new links and uncached links fail | Restore the database; a replica with failover is the next step. |
| Malicious URLs | Users redirected to phishing | Check URLs against a blocklist on create; let people report links. |

The canvas flags the cache and database as single points of failure. With no availability target in the question, they are accepted for now.

**Availability:** the question sets no availability target. The canvas flags the single cache and the single database. If the cache fails, redirects fall through to the database, which can't take 20,000 reads/s, so many redirects slow down or fail until the cache is back. If the database fails, new links can't be created, and links missing from the cache stop redirecting. Both are accepted for now; the next step is a second cache node and a database replica with failover.

**Security, privacy and abuse protections**

- **Validate and scan target URLs** against a blocklist to stop phishing and malware links.
- **Rate limit link creation** per user and IP to stop spam.
- **Codes are random, not sequential,** so people can't walk through every link.
- **Report button** and the ability to disable abusive links.

## 10. Cover operations and validate the design

**What to watch**

- Cache hit rate; alert below 90% (the database would be overloaded).
- Redirect p99; alert above 80 ms.
- Database CPU and inserts/s.
- Code retries per create: a steady rise means the code space is filling up.
- `404` rate on redirects (broken or mistyped links), and links reported as malicious.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Create and redirect | `POST /links`, `GET /{code}` → 302. |
| Codes never collide | Primary key on `code`; retry on conflict. |
| 20,000 redirects/s, 200 creates/s | 26 app servers (78%), cache 40%, database 53%. |
| ≥ 90% from cache | 95% hit rate. |
| p99 ≤ 80 ms | Canvas estimate: about 33 ms. |

**Summary:** stateless app servers, a cache for hot codes and a database with a unique key serve 20,000 redirects a second at about 23 ms on average.

**Next improvement:** add a second cache node and a database replica with failover for availability; later, record clicks asynchronously for analytics, and shard or move to a key-value store as storage passes several terabytes.

**Limitations:** no click analytics or custom codes; one database holds all links.

**If requirements grow:** analytics through a queue (a later question), a CDN or larger cache for redirects, and sharding the links table by code.
