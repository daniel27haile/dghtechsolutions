# Add a cache for heavy reads: model answer

## 1. Clarify the problem and scope

**What we are designing:** the read path of a news site whose database can't keep up with article views.

**Users and main use cases**

- Readers open articles (the vast majority of traffic).
- Editors publish and update articles; readers post comments and reactions (writes).

**Facts from the question:** 9,000 article views a second, 300 writes a second, most readers open the same few hundred articles, and the database handles about 3,000 reads a second.

**Assumptions**

- An article page needs one main database read (the article) *(assumption, to keep the math clear)*.
- A reader may see an article version that is up to a minute old, except right after an edit, which should show quickly *(assumption)*.

**Out of scope:** images (a CDN's job), search, personalized recommendations.

## 2. Define requirements

**Functional requirements**

1. Serve article pages by id or slug.
2. Accept writes: publish or edit articles, comments, reactions.
3. An edited article shows its new version soon after saving.

**Non-functional requirements**

- **Scale:** 9,000 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Freshness:** stale data no older than about 60 seconds, and edits visible within seconds *(assumption)*.
- **Availability:** no target in the question; a cache failure should slow the site, not break it *(assumption)*.
- **Durability:** the database stays the source of truth; losing the cache loses no data *(assumption)*.
- **Security:** cached data is only reachable from the app servers *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Database alone | 9,000 reads ÷ 3,000 per copy | 300% | The database would be 3× overloaded. Something must absorb reads. |
| Needed hit rate | 9,000 × (1 − h) + writes must fit the database | h ≥ about 80% | A cache that answers 80–90% of reads is enough. |
| Database with 85% hits | 9,000 × 0.15 = 1,350 reads; 1,350 ÷ 3,000 + 300 ÷ 1,000 | 45% + 30% = 75% | Fits, under the 80% "busy" line. |
| Cache load | (9,000 reads + 300 deletes) ÷ 50,000 per node | 18.6% | One cache node is enough. |
| App servers | 9,300 ÷ (12 × 1,000) | 77.5% | The 12 existing instances are fine. |
| Cache memory | 500 hot articles × ~20 KB | ≈ 10 MB | Tiny: the hot set fits easily, which makes a high hit rate realistic. |
| Read latency (canvas estimate) | LB 2 + app 20 + cache 1 + (15% × database 10) | ≈ 24.5 ms average, 33 ms p99 | p99 includes a miss (2 + 20 + 1 + 10). Well under 100 ms. |

The *hit rate* is the share of reads the cache answers. Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the problem is read volume on a few popular items: exactly the case a cache is for.

## 4. Identify the main flows

1. **Read an article.** The app server asks the cache for the article. On a hit it returns it immediately. On a miss it reads the database, stores the article in the cache with an expiry, and returns it.
2. **Publish or edit an article.** The app server writes the change to the database, then deletes the article's cache entry, so the next read loads the new version.
3. **Comments and reactions** are written to the database; their counts are cached briefly.

**Edge cases**

- **Breaking news (one hot article):** thousands of misses at once could all hit the database. Only one request reloads the entry (a lock or "single flight"); the others wait a few milliseconds.
- **An article that doesn't exist:** cache "not found" for a short time so repeated requests don't reach the database.
- **Edit and read at the same moment:** delete the cache entry after the database write (not before), so an old copy isn't put back.
- **Cache restarted (empty):** misses rise; the database must survive a short burst while the cache warms up.

## 5. Define APIs or system interfaces

```
GET /articles/{slug}         → 200 { id, slug, title, body, author, updatedAt }
PUT /articles/{id}  { title, body }   → 200 { id, updatedAt }        (editors only)
POST /articles/{id}/comments { text } → 201 { id }
```

Internal cache operations (from the app server):

- `GET article:{slug}` → the cached JSON, or "miss".
- `SET article:{slug} <json> EX 60` → store with a 60-second **TTL** (time to live: the entry expires on its own).
- `DEL article:{slug}` → remove the entry after an edit.

Errors: `404` unknown article; `403` if a non-editor tries to edit.

## 6. Define the data model

**Database (source of truth):** `articles(id PK, slug UNIQUE, title, body, author_id, updated_at)`, with the unique index on `slug` for lookups. Plus `comments(id, article_id, user_id, text, created_at)`.

**Cache (copies):** key `article:{slug}` → the rendered article JSON. Value about 20 KB. No other data is cached, because no requirement needs it.

The database stays the single source of truth. The cache only holds copies that can be thrown away at any time.

**Access patterns**

- Open an article (the hot path): cache `GET article:{slug}`; on a miss, `articles WHERE slug = ?` (unique index), then `SET` it in the cache with a 60 s TTL.
- Edit an article: `UPDATE articles` on the primary, then `DELETE article:{slug}` from the cache so the next read loads the new version.
- Comments: `comments WHERE article_id = ? ORDER BY created_at DESC`, read from the database (not cached).

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** one address for readers; spreads 9,300 requests/s over the app servers.
- **App servers × 12:** run cache-aside: check the cache, fall back to the database, fill the cache.
- **Cache:** keeps hot articles in memory and answers about 85% of reads in about 1 ms; this is what brings the database from 300% to 75% busy.
- **SQL database:** the single source of truth for articles and comments; it takes the writes and the 15% of reads that miss.

**Read flow (cache-aside)**

1. A reader requests `/articles/budget-2027`.
2. The app server asks the cache for `article:budget-2027`.
3. **Hit** (about 85% of the time): return it. About 23 ms in total.
4. **Miss:** read the article from the database, store it in the cache with a 60 s TTL, return it. About 33 ms.

*Cache-aside* means the application manages the cache itself: check the cache, fall back to the database, then fill the cache.

**Write flow**

1. An editor saves an article.
2. The app server updates the row in the database.
3. Then it **deletes** `article:{slug}` from the cache, so the next read misses and loads the new version.

Comments and reactions go straight to the database; they don't touch the cached article *(assumption: comments load separately)*.

## 8. Deep-dive into the hardest parts

**Choosing the hit rate**

The database can take 3,000 reads/s per copy, and writes use part of it too. With hit rate *h*:

- Database reads = 9,000 × (1 − h).
- At h = 0.80: 1,800 reads/s → 60% + 30% (writes) = 90% busy: works, but busy (slow).
- At h = 0.85: 1,350 reads/s → 75%: comfortable.
- At h = 0.95: 450 reads/s → 45%.

Because "most readers open the same few hundred articles", 85% or more is realistic.

**Keeping the cache fresh (invalidation)**

Cached copies go stale when an article changes. We use two layers:

1. **Delete on write:** the app deletes the key right after updating the database, so edits show within milliseconds.
2. **TTL of 60 seconds:** a safety net if a delete is ever missed (for example, the app crashed between the two steps).

Why delete rather than overwrite the cache with the new version? Two concurrent edits could write their cache entries in the opposite order to their database writes and leave the older version cached. Deleting avoids that race; the next read loads whatever the database holds.

**Alternatives considered**

- *More database replicas* (3 copies × 3,000 = 9,000): works for reads, but costs three database machines, every replica copies all writes, and latency stays at database speed. A small cache is cheaper and faster for a small hot set.
- *Write-through cache* (update cache and database together on every write): adds work to every write for little gain here.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Staleness:** readers may see a version up to 60 s old if a delete is missed; normally edits show at once.
- **One more component** to run and monitor.
- **The database is now sized for the misses**, so it depends on the cache being healthy.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Cache node down | The app falls back to the database, but 9,000 reads/s would overload it: pages get slow or time out. | Restart or replace the node; it refills itself through misses. To protect the database: a second cache node, rate-limiting misses, or serving a slightly stale copy. |
| Cache restart (empty cache) | A burst of misses: briefly slow. | Warm the cache with the top articles before sending traffic. |
| Many readers miss the same new article at once | Many identical database reads (a *cache stampede*). | Let one request load it while the others wait a few milliseconds (request coalescing). |
| Database primary down | Cached articles still load; writes and misses fail. | Failover (not in this design; a next step). |

**Single points of failure:** the canvas flags the one cache node and the one database. The question has no availability target, so we accept them for now and note them below.

**Availability:** the question sets no availability target. The canvas flags the single cache node and the single database. Losing the cache is not an outage: reads fall through to the database, which then runs at about 300% for a few minutes and slows down until the cache refills. Losing the database stops edits and cache misses. Both are accepted here and listed as the next improvement (a second cache node and a database replica with failover).

**Security, privacy and abuse protections**

- **The cache is private:** reachable only from app servers, with authentication enabled.
- **Draft articles are never cached** under public keys, so unpublished stories can't leak.
- **Editors' publish actions** require sign-in and are logged (who changed what).
- **Rate limits on comments** and validation of their text.

## 10. Cover operations and validate the design

**What to watch**

- Cache hit rate (alert if it falls below 80%, because the database would then be over 90% busy).
- Database CPU and reads/s; cache memory and evictions.
- p99 latency per endpoint (alert above 100 ms).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Serve articles | Cache-aside reads through the app servers. |
| Accept writes | Written to the database; cache entry deleted. |
| Edits visible quickly | Delete on write; TTL 60 s as a safety net. |
| 9,000 reads/s, 300 writes/s | Cache 18.6%, database 75%, app servers 77.5%. |
| p99 ≤ 100 ms | Canvas estimate: about 33 ms. |

**Summary:** a small cache in front of the database absorbs 85% of reads, turning a 300%-overloaded database into a 75%-busy one, and cuts average latency.

**Next improvement:** add a second cache node and a database replica with failover, so neither the cache nor the database is a single point of failure, and put images behind a CDN.

**Limitations:** cached articles can be a few seconds stale for other readers if a delete fails; the database still takes all writes.

**If requirements grow:** a CDN in front for whole pages, more cache nodes, and read replicas for the misses.
