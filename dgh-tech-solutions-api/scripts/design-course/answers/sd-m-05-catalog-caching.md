# Caching a product catalog: model answer

## 1. Clarify the problem and scope

**What we are designing:** the read path for a product catalog that gets 12,000 reads/s, while prices and stock text change a few times a minute. Customers must never see a wrong price for long.

**Users and main use cases**

- Shoppers view product pages (name, price, stock text).
- Staff and systems update prices and stock.

**Facts from the question:** 12,000 reads/s, 50 writes/s, p99 of 80 ms or less, availability of 99.9% or better.

**Assumptions**

- A cache hit rate of about 92% (most traffic goes to popular products) *(assumption)*.
- "Not wrong for long" means a few seconds normally, and at most 5 minutes in a failure *(assumption)*.
- Checkout re-reads the price from the database, so a stale page price is never charged *(assumption, standard practice)*.

**Out of scope:** search, recommendations, the checkout itself.

## 2. Define requirements

**Functional requirements**

1. Show a product's current details and price.
2. Update prices and stock.
3. Price changes show on product pages quickly.

**Non-functional requirements**

- **Scale:** 12,000 reads/s and 50 writes/s *(from the question)*.
- **Latency:** p99 of 80 ms or less *(from the question)*.
- **Availability:** at least 99.9%, with no single point of failure *(from the question and task)*.
- **Freshness:** prices correct within seconds; at worst within the TTL of 5 minutes *(assumption)*.
- **Cache:** at least 90% hits and two or more nodes *(from the task)*.
- **Durability:** the database is the source of truth; losing the cache loses no data *(assumption)*.
- **Security:** only staff and internal systems can change prices *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Reads reaching the database | 12,000 × (1 − 0.92) | 960/s | The cache takes 11,040/s. |
| Database load | 960 ÷ (2 × 3,000) + 50 ÷ 1,000 | 16% + 5% = 21% | Primary + one replica with failover. |
| Without a cache | 12,000 ÷ 6,000 | 200% | Would need four or more copies. |
| Cache load | 12,050 ÷ (2 × 50,000) | ≈ 12% | Two nodes, mainly for availability. |
| App servers | 12,050 ÷ 16,000 | ≈ 75% | 16 instances. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read, average | 2 + 20 + 1 + 8% × 10 | 23.8 ms |
| Read, p99 (a miss) | 2 + 20 + 1 + 10 | 33 ms, under 80 ms |
| Write | 2 + 20 + 10 + 1 (cache delete) | 33 ms |
| Availability (canvas) | redundant app servers, two cache nodes, database with failover | reads ≈ 99.99%, writes ≈ 99.98% |

**What this tells us:** without a cache the database would need 200% of two copies; with a 92% hit rate it is about 21% busy. The cache's own load is small, so its second node is for availability, not capacity. The real design question is freshness: a wrong price must not stay in the cache for long, which section 8 answers.

## 4. Identify the main flows

1. **View a product.** The app reads `product:{id}` from the cache; on a miss, from the database, then caches it with a short expiry.
2. **Change a price or stock.** The app updates the database (version + 1) and deletes the cache entry.
3. **Buy.** At checkout the price is read again from the database, never from the cache.

**Edge cases**

- **Cache delete fails or is delayed:** the short expiry limits how long an old price can show; checkout uses the database anyway.
- **Read and write race** (a reader loads the old row just before the update, then writes it into the cache after the delete): the versioned set (only store if the version is newer) prevents an old copy winning.
- **Flash sale on one product:** a hot key; many app servers keep a 1-second local copy.
- **Product removed:** cache "not found" briefly.

## 5. Define APIs or system interfaces

```
GET   /products/{id}                       → 200 { id, name, price, currency, stockText, version, updatedAt }
PATCH /products/{id} { price?, stockText? }  (staff)  → 200 { version }
```

Errors: `404` unknown product; `403` not staff; `409` if the `If-Match: <version>` header doesn't match (someone else changed it first).

Internal cache operations: `GET product:{id}`, `SET product:{id} <json> EX 300`, `DEL product:{id}`.

## 6. Define the data model

```
products(id PK, name, price numeric(10,2), currency, stock_text, version int, updated_at)
```

**Cache:** key `product:{id}` → the product JSON including `version`; **TTL** (time to live) 300 seconds. Product pages are read by id, so a key-value cache fits exactly.

**Access patterns**

- Product page (12,000/s): cache `product:{id}`; on a miss, `products` by primary key.
- Change a price (50/s): `UPDATE products SET price = ?, version = version + 1 WHERE id = ?`, then delete the cache key.
- Checkout: re-reads the price from the database (not the cache), so an order is never placed at a stale price.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads requests over the app servers.
- **App servers × 16:** read through the cache and delete keys after a change.
- **Cache (2 nodes):** answers 92% of reads; two nodes so one failing doesn't overload the database.
- **SQL database (primary + failover replica):** the source of truth for prices; a replica takes over if the primary fails.

Client → Load balancer → 16 App servers → a **two-node cache** and a SQL database (primary + replica with **failover**: if the primary dies, the replica is promoted automatically).

**Read flow (cache-aside)**

1. A product page asks for `product:{id}`.
2. **Hit** (92%): return it from the cache. About 24 ms on average.
3. **Miss:** read the database, `SET` it in the cache with a 300 s TTL, return it. About 33 ms.

**Write flow**

1. A price changes; the app updates the database row (`version + 1`).
2. It **deletes** `product:{id}` from the cache.
3. The next read misses once and reloads the new price.

The load balancer is a managed, redundant service, so it isn't a single point of failure.

## 8. Deep-dive into the hardest parts

**Cache-aside (delete on update) vs write-through: which risks stale prices?**

- **Cache-aside with delete:** after the database write, delete the key. The known race: request A misses and reads the *old* price from the database; the update commits and deletes the key; then A writes the old price into the cache. The stale price stays until the TTL (300 s). It is rare, because A's read and write must surround the update. Fixes: a short **delayed second delete** (delete again after about 1 s), or only set the cache if the version is newer than the cached one.
- **Write-through:** the app writes the new value to the cache as part of the update. Reads are fresh immediately. The risk is two concurrent updates writing the cache in the wrong order, so the cache keeps the older one. Guard with the `version` number (never overwrite a higher version).
- **Choice:** cache-aside with delete, plus version checks and TTL 300 s as the safety net. It's simpler, the cache holds only products people read, and the worst case is bounded at 5 minutes. Checkout reads the database, so a stale page price is never charged.

**The stampede.** When a popular product's key expires, thousands of requests can miss at once and all query the database (a **cache stampede**). Here, 12,000 reads/s on a single hot product would be 200% of the database. Protections:

- **Request coalescing:** only one request per key reloads (a short lock key in the cache, `SET lock:product:{id} NX EX 5`); the others wait a few milliseconds and re-read the cache.
- **TTL jitter:** 300 s ± 10%, so keys don't expire together.
- **Early refresh:** reload a hot key in the background shortly before it expires.

**Alternative considered:** write-through: update the cache at the same time as the database. Reads never miss after a change, but two updates racing can leave the older price in the cache, and a failed cache write leaves it wrong until the TTL ends. Deleting the key is simpler and safer for prices.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **TTL 300 s:** long enough for a high hit rate, short enough to bound staleness. A 1-hour TTL would raise the worst case to an hour; a 10 s TTL would push much more traffic to the database.
- **Two cache nodes:** cost a little more, but one node failing doesn't send all traffic to the database.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One cache node down | Keys on that node miss: about half the reads go to the database for a while (≈ 6,000/s ≈ 100%+) | Spread keys with consistent hashing; in practice use replicas inside the cache cluster so a node's keys survive; coalescing limits the stampede. |
| Database primary down | Reads continue from the cache and replica; writes pause for the failover (seconds) | Automatic failover; clients retry price updates. |
| Stale price in cache | Old price on the page for up to 300 s | Version checks, delayed delete, checkout re-reads the database. |
| One app server down | Others at about 80% | Fine; add one more for headroom at peak. |

**Availability:** two app server groups, two cache nodes and a database with failover give about **99.99% for reads** and **99.98% for writes** on the canvas, above the 99.9% target.

**Security, privacy and abuse protections**

- **Price changes only by authorized staff,** with an audit trail.
- **Checkout recalculates prices on the server;** the client's price is never trusted.
- **The cache is private** and authenticated.

## 10. Cover operations and validate the design

**What to watch**

- Cache hit rate (alert below 88%).
- Database load per copy and failovers.
- Read p99 (alert above 80 ms).
- Stampede lock waits (many readers missing the same key).
- Stale prices caught at checkout: should be near zero.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Show current details | Cache-aside reads. |
| Update prices | Database write, then delete the key. |
| Prices fresh quickly | Delete on update; TTL 300 s worst case; checkout re-reads. |
| 12,000 reads/s, 50 writes/s | Cache 92% hits at 12%; database 21%; app 75%. |
| p99 ≤ 80 ms | Canvas estimate: about 33 ms. |
| 99.9% availability, no SPOF | Two cache nodes, database failover, many app servers; canvas ≈ 99.98%+. |

**Summary:** a two-node cache with delete-on-update and a 5-minute TTL takes 92% of reads, and version checks plus coalescing handle the two dangers: stale prices and stampedes.

**Next improvement:** replicate within the cache cluster so a node failure doesn't cause a burst of misses, and push price changes as events so caches can update without waiting for a miss.

**Limitations:** a price can be stale for up to the expiry time if an invalidation is lost.

**If requirements grow:** push invalidations through a change feed, more cache nodes, and a CDN for product pages with short lifetimes.
