# Search autocomplete: model answer

## 1. Clarify the problem and scope

**What we are designing:** the suggestion service behind a shop's search box. As people type, it returns the top few completions for what they've typed so far (the **prefix**). Today it runs `LIKE 'prefix%'` on the products table.

**Users and main use cases**

- Shoppers see up to 10 suggestions after each keystroke.
- Product changes (new products, renames) eventually appear in suggestions.

**Facts from the question:** 20,000 suggestion requests/s, 10 product writes/s, p99 of 50 ms or less.

**Assumptions**

- Popular prefixes repeat constantly ("ip", "iph", "ipho"…), so 90% of requests can be cache hits *(assumption)*.
- Suggestions may lag product and popularity changes by up to an hour *(assumption)*.
- About 50,000 distinct popular prefixes cover most traffic *(assumption)*.

**Out of scope:** the full search results page, spelling correction, personalized suggestions (discussed briefly in section 8).

## 2. Define requirements

**Functional requirements**

1. Given a prefix (2+ characters), return up to 10 suggestions, best first.
2. Reflect new and renamed products in suggestions.
3. Rank suggestions by popularity.

**Non-functional requirements**

- **Scale:** 20,000 reads/s and 10 writes/s *(from the question)*.
- **Latency:** p99 of 50 ms or less *(from the question)*. People type fast, so slow suggestions are useless.
- **Isolation:** suggestion traffic must not load the SQL database *(from the task)*.
- **Freshness:** within about an hour *(assumption)*.
- **Availability:** suggestions are a convenience: if they fail, the search box still works *(assumption)*.
- **Security:** rate-limit per client; never suggest hidden or unpublished products *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Cache hits | 20,000 × 0.9 | 18,000/s | Served in about 1 ms. |
| Misses to the search index | 20,000 × 0.1 | 2,000/s | Two search instances at about 50%. |
| Cache load | 20,010 ÷ 50,000 | ≈ 40% | One node. |
| Cache size | 50,000 prefixes × 10 suggestions × 50 B | ≈ 25 MB | Tiny: memory is not a concern. |
| App servers | 20,010 ÷ 26,000 | ≈ 77% | 26 instances. |
| SQL with LIKE | 20,000 ÷ 3,000 (and LIKE is slower than that) | > 667% | Why the current design is overloaded. |
| Database now | 10 writes ÷ 1,000 | 1% | Only product changes. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Suggestion, average | 2 + 20 + 1 + 10% × 15 | 24.5 ms |
| Suggestion, p99 (a miss) | 2 + 20 + 1 + 15 | 38 ms, under 50 ms |

**What this tells us:** `LIKE 'prefix%'` on the products table would need more than six databases' worth of capacity, and still be slow. A cache with a 90% hit rate answers most keystrokes in about 1 ms, and a search index handles the other 2,000/s in about 15 ms. The suggestion p99 lands at about 38 ms, under the 50 ms target, with the database almost idle.

## 4. Identify the main flows

1. **Type in the search box.** After 2 characters (and a short pause), the browser asks for suggestions; the app checks the cache for that prefix; on a miss it asks the search index for the top 10 completions ranked by popularity, and caches them.
2. **Add or rename a product.** The app writes it to the database; the change feed updates the search index; affected cached prefixes expire shortly after.

**Edge cases**

- **Fast typing:** the browser waits about 100 ms after the last key and cancels older requests, so only the latest prefix is answered.
- **No matches:** an empty list, cached briefly.
- **Accents and capitals** ("Cafe" vs "café"): normalized when indexing and querying.
- **A product removed:** may show in suggestions until the cache expires; clicking it leads to a "no longer available" page, not an error.

## 5. Define APIs or system interfaces

```
GET /suggest?q=iph&limit=10
200 { "q": "iph", "suggestions": [ "iphone 16", "iphone case", "iphone charger", ... ] }
Cache-Control: public, max-age=300

400 if q is shorter than 2 characters; 429 if a client sends too many requests.
```

Internal: the product database's **change feed** (a stream of its inserts, updates and deletes) updates the search index.

## 6. Define the data model

**Search index** (built for prefixes): each product name is indexed as **edge n-grams**, all the beginnings of each word: "iphone" → "ip", "iph", "ipho", "iphon", "iphone". Looking up "iph" is then an exact match on a stored term, not a scan. Each document also carries a `popularity` score from search logs.

```
suggestion_doc { id, text: "iphone 16", popularity: 98231, visible: true }
```

**Cache:** key `suggest:{normalisedPrefix}` → the top-10 list (JSON), TTL 1 hour. The prefix is lower-cased and trimmed first, so "IPh " and "iph" share an entry.

**SQL:** products remain the source of truth; they're never queried on the suggestion path.

**Access patterns**

- Suggest (20,000/s): cache `suggest:{prefix}`; on a miss, ask the search index for the 10 most popular names whose n-grams match the prefix.
- Product change (10/s): write to the SQL `products` table; the change feed updates the search index; cached prefixes expire after their TTL.
- Popularity scores: recomputed from search logs on a schedule and written into the index documents.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads keystroke requests over the app servers.
- **App servers × 26:** normalize the prefix, check the cache and query the search index on a miss.
- **Cache:** keeps the top suggestions for popular prefixes; answers 90% of requests in about 1 ms.
- **Search index:** stores the beginnings of every word (edge n-grams), so a prefix is an exact lookup instead of a table scan.
- **SQL database:** the source of truth for products; its changes flow to the index.

**Suggestion flow**

1. Client → Load balancer → App server.
2. Check `suggest:{prefix}` in the cache; on a hit (90%), return it.
3. On a miss, query the search index for the top 10 by popularity matching the prefix, store the result in the cache, return it.

**Product change flow:** app writes the product to SQL; the change feed updates the search index; cached prefixes catch up within their 1-hour TTL.

## 8. Deep-dive into the hardest parts

**Why LIKE 'prefix%' fails, and why a search index works.** A B-tree index can help `LIKE 'iph%'` in some databases, but not for words in the middle of a name ("case for iphone"), case-insensitive matching, or ranking by popularity. Every keystroke then becomes a scan. A search index with edge n-grams turns each prefix into a direct term lookup and sorts by a stored score, which is what autocomplete needs.

**Alternative considered: a precomputed prefix → top-10 table.** A batch job reads the search logs each hour and writes, for every popular prefix, its top 10 completions (a **trie**, a tree of characters, is the classic in-memory form). Reads become a pure key lookup. It's even faster, but it covers only prefixes that appeared in the logs. A good real system does both: precomputed lists for popular prefixes and the index for the long tail. Our cache effectively acts as the precomputed layer.

**Ranking.** Start with popularity (searches or purchases in the last 30 days, with a time decay). Personalization (boosting categories you browse) adds a per-user key to the cache, so the hit rate drops sharply. Keep it out of version 1.

**Cutting requests on the client.** Debounce: wait about 100 ms after the last keystroke before calling. Start at 2 characters, cancel in-flight requests when a newer one starts, and reuse responses in the browser (`Cache-Control`). Together these commonly cut requests by half or more, which means fewer app servers.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cache with 1-hour TTL:** a renamed product may show its old name in suggestions for up to an hour, in exchange for 90% of requests in about 1 ms.
- **Search index:** one more system to run and keep in sync, but it removes all suggestion load from SQL.
- **Popularity only:** simple and cacheable; less relevant than personalized ranking.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Cache down | All 20,000/s to the search index (500%): suggestions slow or fail | Single point of failure; the box still works without suggestions. Next step: cache replica. |
| Search index instance down | Misses go to the other instance at about 100% | Add a third instance to survive one failure. |
| Database down | Suggestions unaffected; product edits fail | Single point of failure for writes; replica with failover next. |
| Change feed lag | New products appear late in suggestions | Alert on lag; within the hour-freshness assumption. |

The client uses a short timeout (for example 200 ms) and simply shows no suggestions if it expires.

**Availability:** the question sets no availability target. If the cache fails, all 20,000 requests/s hit the search index, which can't carry them, so suggestions slow down or fail; the search box itself still works, so this is a degraded experience, not an outage. The database is off the suggestion path entirely.

**Security, privacy and abuse protections**

- **Only public product names** go into the index.
- **Prefix length limited** (for example 50 characters) and escaped.
- **Rate limits per IP** stop scraping of the whole catalog through suggestions.

## 10. Cover operations and validate the design

**What to watch**

- Suggestion p99 (alert above 50 ms).
- Cache hit rate (alert below 85%).
- Search index latency and CPU.
- Change-feed lag: how long a renamed product takes to show in suggestions.
- Requests per keystroke, to check the client waits between keystrokes (debouncing).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Top 10 for a prefix | Cache, then edge-n-gram search index. |
| Reflect product changes | Change feed → index; cache TTL 1 hour. |
| Popularity ranking | Stored popularity score. |
| 20,000 reads/s | 90% cache hits; index 50%; app 77%; SQL 1%. |
| p99 ≤ 50 ms | Canvas estimate: about 38 ms. |
| SQL off the suggestion path | Only product writes reach SQL. |

**Summary:** cache popular prefixes, answer the rest from a prefix-ready search index, and let the client avoid unneeded requests.

**Next improvement:** precompute top-10 lists for popular prefixes from search logs each hour, and serve them from a CDN for the most common prefixes.

**Limitations:** suggestions reflect popularity from the last update, not live trends; one language.

**If requirements grow:** personalized suggestions, more languages, and caching the most common prefixes at the edge (CDN).
