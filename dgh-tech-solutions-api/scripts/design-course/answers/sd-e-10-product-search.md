# A searchable product catalog: model answer

## 1. Clarify the problem and scope

**What we are designing:** product search for an online store: shoppers type words, filter by category and see matching products quickly.

**Users and main use cases**

- Shoppers search ("red running shoes") and filter by category.
- Staff add and edit products (rare).

**Facts from the question:** 3,000 searches/s and 20 product writes/s; searches are slow and use up the database; one search index instance handles about 2,000 searches/s.

**Assumptions**

- About 2 million products, each with a name, description, category and price *(assumption)*.
- Search results may be a few seconds behind a product edit *(assumption)*.

**Out of scope:** personalized ranking, spelling correction, autocomplete (a Medium question).

## 2. Define requirements

**Functional requirements**

1. Search products by words in the name (and description), with relevant results first.
2. Filter results by category.
3. Staff create and update products; changes appear in search.
4. The database stays the source of truth *(from the task: it keeps the writes)*.

**Non-functional requirements**

- **Scale:** 3,000 searches/s and 20 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Freshness:** a product change shows in search within a few seconds *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** the database is the source of truth; the search index can be rebuilt from it *(assumption)*.
- **Security:** the search endpoint is rate-limited *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Search instances | 3,000 ÷ 2,000 per instance | 1.5 → **2 instances at 76%** | (3,000 searches + 40 index updates) ÷ 4,000. |
| App servers | 3,020 ÷ (4 × 1,000) | 75.5% | Four instances. |
| Database | 20 writes ÷ 1,000 | 2% | With searches moved off it, the database is nearly idle. |
| Search latency (p99 estimate) | LB 2 + app 20 + search index 15 | 37 ms | Meets 100 ms. |
| Index size | 2 M products × ~2 KB | ≈ 4 GB | Fits comfortably in each search instance. |

Capacities and latencies are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** searching was overloading the database because it couldn't use an index for "contains this word". Moving searches to a search index fixes both speed and load.

## 4. Identify the main flows

1. **Search.** The shopper types words and picks a category; the app server sends the query to the search index, which returns the best-matching product ids with names and prices.
2. **Staff edit a product.** The app server writes the change to the database (the source of truth); the change is then copied to the search index.

**Edge cases**

- **No results:** show "no products found" and suggestions (check spelling, remove the filter).
- **Typos and plurals:** the search index handles stemming and fuzzy matching.
- **Product just edited:** it appears in search after the sync delay (about a second); a removed product may show briefly, so the product page always checks the database.
- **Search index down:** fall back to a simple database query on the name, slower but working.

## 5. Define APIs or system interfaces

```
GET /search?q=red+running+shoes&category=sports&cursor=…
200 { "results": [ { "id": 5512, "name": "Red Trail Running Shoe", "price": 79.99 } ], "nextCursor": "…" }

PUT /products/{id} { name, description, category, price }   (staff only)
200 { id, updatedAt }
```

Errors: `400` empty or too long query; `403` non-staff edit. An empty result is `200` with an empty list, not an error.

Internal: the database publishes each product change (insert, update, delete) as an event on its **change feed**; a sync process applies it to the index.

## 6. Define the data model

**Database (source of truth):** `products(id PK, name, description, category, price, updated_at)`.

**Search index document (one per product):**

```
{ "id": 5512, "name": "Red Trail Running Shoe", "description": "…", "category": "sports", "price": 79.99, "updatedAt": "…" }
```

- `name` and `description` are *full-text fields*: split into words, lowercased and stemmed ("running" → "run").
- `category` is a *keyword field* used for exact filtering.

**Why a search index:** a SQL index is sorted by the whole value, so it can find names that *start with* "Red", but not names that *contain* "running" anywhere: `LIKE '%running%'` reads every row. A search index keeps an **inverted index**: for each word, the list of products containing it, which makes word lookups and relevance ranking fast.

**Access patterns**

- Search (3,000/s): a full-text query on `name` and `description` with a `category` filter, answered by the search index, top 20 by relevance.
- Change a product (20/s): `UPDATE products` in the database, then update that product's document in the index.
- Open a product page: read `products` by `id` from the database.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads shoppers' requests over the app servers.
- **App servers × 4:** turn the search box and filters into a search query and return the results as JSON.
- **Search index × 2:** finds products by words and filters in about 15 ms; two copies share the 3,000 searches/s and cover each other if one fails.
- **SQL database:** the source of truth for products; every change is copied into the index.

**Search flow**

1. The shopper's search goes through the load balancer to an app server.
2. The app server sends the query to one of the two search instances: words to match, plus `category = sports` as a filter.
3. The index finds products containing the words, ranks them (for example by how many words match and where), and returns the top 20.
4. About 37 ms in total. The database isn't touched.

**Write and sync flow**

1. Staff save a product: the app server writes it to the database (the App → SQL database connection carries **writes only**).
2. The database's change feed emits "product 5512 changed".
3. The index applies the change within a second or two.

The canvas also counts writes on the App → Search index connection (its estimate for writes is 47 ms: database 10 ms plus index 15 ms). Our design relies on the change feed for syncing; the extra update from the app is optional and simply shows a change sooner.

## 8. Deep-dive into the hardest parts

**Keeping the index in sync**

| Approach | How it works | Problem |
| --- | --- | --- |
| Dual write | The app writes to the database, then to the index | If the second write fails, they disagree forever. |
| Nightly rebuild | Reindex everything once a day | Results up to a day stale. |
| **Change feed (chosen)** | The database's log of changes drives index updates | A second or two of delay; nothing is missed, because the feed can be replayed from where it stopped. |

Because the database is the source of truth, the index can always be rebuilt from it, for example after changing how words are analyzed.

**Ranking, simply:** most search engines score matches using how rare a word is and how often it appears (*BM25*), plus boosts such as "a match in the name counts more than in the description". That's enough to start; sales-based ranking can come later.

**Alternative considered:** searching in the SQL database with `LIKE '%shoe%'`. It can't use a normal index (the word can be anywhere in the text), so every search reads every product, and it doesn't rank results or match "running" to "run". A search index is built for exactly this.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Eventual consistency:** search can be a second or two behind; acceptable for a catalog (prices on the product page are read from the database).
- **Another system to run:** the search index and the sync process, in exchange for fast word search and an almost idle database.
- **76% busy:** two instances meet the target, but one failure would overload the other.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One search instance fails | The other is overloaded (152%): slow or failed searches | Add a third instance for headroom; replace the failed one. |
| Sync stops | Search results grow stale; edits don't appear | Alert on sync lag; the feed resumes from its last position. |
| Database fails | Staff can't save products; search keeps working on the last indexed data | Restore; a replica with failover is the next step. |

The canvas flags the database as a single point of failure. The question sets no availability target, and searches don't depend on it, so this is accepted.

**Availability:** the question sets no availability target. Search runs on two index copies, so one can fail without shoppers noticing. The database is a single point of failure, but searches don't use it; if it fails, only product changes stop, and the index keeps serving slightly old data. Accepted for now.

**Security, privacy and abuse protections**

- **Search input is length-limited and escaped** so queries can't break the search engine.
- **Only published products are indexed;** drafts and staff-only fields never leave the database.
- **Rate limits** on search per IP to stop scraping and overload.
- **Staff edits require sign-in** and are logged.

## 10. Cover operations and validate the design

**What to watch**

- Search p99 (alert above 100 ms) and error rate.
- Search instance CPU and memory.
- **Sync lag**, the seconds between a database change and the index update; alert above 30 s.
- Zero-result searches: a list of what shoppers look for and don't find, useful to improve the catalog.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Word search, ranked | Inverted index with full-text fields. |
| Category filter | Keyword field filter. |
| Changes appear in search | Change feed → index within seconds. |
| Database is the source of truth, takes writes | App → database carries writes only; index rebuilt from it. |
| 3,000 searches/s | 2 search instances at 76%; 4 app servers at 75.5%. |
| p99 ≤ 100 ms | Canvas estimate: about 37 ms. |

**Summary:** a search index answers word searches that a normal database index can't; the database keeps the truth and feeds changes to the index.

**Next improvement:** a third search instance so one failure doesn't overload the rest, and a database replica with failover.

**Limitations:** search results can lag the database by about a second; relevance is basic.

**If requirements grow:** more search nodes (shards and replicas), autocomplete, and ranking by sales and ratings.
