# Restaurant menu at lunchtime: model answer

## 1. Clarify the problem and scope

**What we are designing:** the menu service for a popular restaurant app. At lunchtime thousands of people open the menu, but the restaurant changes it only a few times a day.

**Users and main use cases**

- Customers view the menu (dishes, prices, availability).
- Staff update the menu (a new dish, a price change, "sold out").

**Facts from the question:** 5,000 reads/s at peak, about 1 write/s, p99 of 60 ms or less, and menu updates must appear within 10 minutes.

**Assumptions**

- A menu is a small document (a few kB) *(assumption)*.
- The cache serves about 98% of reads *(assumption, realistic for a hot, rarely changing item)*.

**Out of scope:** ordering and payments, personalized menus.

## 2. Define requirements

**Functional requirements**

1. Show a restaurant's current menu.
2. Let staff update the menu.
3. Show updates to customers within 10 minutes *(from the question)*.

**Non-functional requirements**

- **Scale:** 5,000 reads/s, 1 write/s *(from the question)*.
- **Latency:** p99 of 60 ms or less *(from the question)*.
- **Freshness:** at most 10 minutes stale *(from the question)*.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** the database holds the menu; the cache can be lost safely *(assumption)*.
- **Security:** only the restaurant's staff can change its menu *(assumption)*.

## 3. Estimate the scale

**Read/write ratio:** 5,000 ÷ 1 = 5,000 : 1. This is an extremely read-heavy service, the ideal case for a cache.

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Reads reaching the database | 5,000 × (1 − 0.98) | 100/s | The cache absorbs 4,900/s. |
| Database load | 100 ÷ 3,000 + 1 ÷ 1,000 | ≈ 3.4% | One database, nearly idle. |
| Without a cache | 5,000 ÷ 3,000 | 167% | Two read copies at least, and slower reads. |
| Cache load | 5,000 ÷ 50,000 | 10% | One cache node. |
| App servers | 5,000 ÷ 1,000 per instance | 5 minimum; 7 run at ≈ 71% | Seven keep each below 80% busy, where queuing makes latency jump. |
| Average read latency | 2 (LB) + 20 (app) + 1 (cache) + 0.02 × 10 (database on a miss) | ≈ 23 ms | |
| p99 read latency | | ≈ 33 ms | Meets 60 ms. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** without a cache the database would be 167% busy at lunchtime, but menus change only a few times a day, so a cache with a 98% hit rate cuts database reads to 100/s (about 3% busy). Seven app servers carry 5,000 requests/s at about 71%.

## 4. Identify the main flows

1. **Open a menu.** The app server reads it from the cache; on a miss it reads the database and caches it for up to 10 minutes.
2. **Staff update the menu.** The app server writes the new version to the database and deletes the cache entry.

**Edge cases**

- **The cache delete fails:** the 10-minute expiry still guarantees the question's limit.
- **Lunchtime burst on an empty cache:** many misses at once for the same menu; only one request reloads it, the others wait.
- **Item sold out mid-lunch:** a menu update like any other, visible within seconds after the delete.
- **Restaurant not found:** 404, cached briefly.

## 5. Define APIs or system interfaces

```
GET /restaurants/{id}/menu          → 200 { restaurantId, version, updatedAt, sections: [...] }
PUT /restaurants/{id}/menu { sections: [...] }   (staff only)   → 200 { version }
```

The response includes `version` and `updatedAt`, so clients and the cache can tell which copy they have.

Errors: `404` unknown restaurant, `403` a non-staff user tries to edit, `400` invalid menu (for example a negative price).

## 6. Define the data model

```
menus(
  restaurant_id  bigint PRIMARY KEY,
  version        int NOT NULL,
  body           jsonb NOT NULL,      -- sections and dishes
  updated_at     timestamp NOT NULL
)
```

**Cache entry:** key `menu:{restaurantId}`, value = the menu JSON, **TTL** (time to live: how long the cache keeps an entry before it expires) = 300 seconds.

Storing the whole menu as one document means a read is a single primary-key lookup, and the cache holds exactly what the API returns.

**Access patterns**

- Open a menu (5,000/s at lunch): cache `menu:{restaurantId}`; on a miss, one primary-key read of the `menus` row.
- Change a menu (a few times a day): `UPDATE menus SET body = ?, version = version + 1 WHERE restaurant_id = ?`, then delete the cache key.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads diners' requests over the app servers.
- **App servers × 7:** read menus through the cache and handle staff edits.
- **Cache:** keeps each menu in memory; answers 98% of reads in about 1 ms.
- **SQL database:** the source of truth for menus; one row per restaurant.

**Read flow (cache-aside)**

1. A diner opens the menu; the load balancer picks an app server.
2. The app server checks the cache for `menu:{restaurantId}`.
3. **Hit** (98%): return the cached menu. About 23 ms.
4. **Miss:** read the menu row from the database by primary key, store it in the cache with a 300 s TTL, return it. About 33 ms.

**Write flow**

1. Staff save a new menu; the app server updates the row (version + 1).
2. The app server deletes `menu:{restaurantId}` from the cache.
3. The next diner misses once and reloads the new menu; everyone after that gets it from the cache.

## 8. Deep-dive into the hardest parts

**Why a TTL of 300 seconds?**

- The rule is "updates visible within 10 minutes" = 600 s.
- Deleting the key on write normally makes updates appear at once. The TTL is the **safety net**: if the delete fails (cache unreachable for a moment), the old copy still expires in at most 300 s, well inside 600 s.
- A longer TTL (say one hour) would break the 10-minute rule whenever an invalidation is missed. A much shorter TTL (say 5 s) would lower the hit rate and send more reads to the database for little benefit.

**The lunchtime miss storm.** When a very popular menu's entry expires, hundreds of requests can miss at the same moment and all hit the database (a **cache stampede**). With 100 reads/s reaching the database we have plenty of room, but simple protections are cheap:

- Only one request reloads the key (a short lock in the cache) while the others wait briefly or get the old copy.
- Add a little random jitter to TTLs so many menus don't expire together.

**Alternative considered:** no cache and three or more read replicas. Replicas could share the 5,000 reads/s, but each is a whole database machine, and a cache answers in 1 ms instead of 10. For data that changes a few times a day, a cache is the cheaper and faster choice.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Possible staleness (up to 300 s if invalidation fails)** in exchange for 98% of reads costing about 1 ms. Acceptable, because the question allows 10 minutes.
- **One more component** (the cache), justified because without it the database would need about 167% of one copy's capacity.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Cache down | Slower menus; database load jumps to 5,000/s (167%) and it overloads | Single point of failure under peak load. Next step: a cache replica, and rate-limit misses. |
| Database down | Cached menus keep working until their TTL ends; updates fail | Single point of failure; next step: replica with failover. |
| Invalidation fails | Old menu for up to 300 s | TTL expiry fixes it; within the 10-minute rule. |
| One app server fails | Others take over at ≈ 83% busy | Seven instances leave room; add an eighth for comfort. |

There is no availability target, so the single cache and database are acknowledged rather than removed.

**Availability:** the question sets no availability target, so the single cache and database are acknowledged rather than removed. If the cache fails, every read goes to the database at 167% of its capacity, so lunchtime menus slow down or fail until the cache is back. That is the first thing to fix if the restaurant needs higher availability: a second cache node.

**Security, privacy and abuse protections**

- **Only the restaurant's staff** can edit its menu; edits are logged.
- **Prices are validated** on the server (no negative prices) and checked again at ordering time.
- **Rate limits** on menu reads per client to stop scraping.

## 10. Cover operations and validate the design

**What to watch**

- Cache hit rate; alert below 95%.
- Database reads/s and CPU.
- Menu p99 (alert above 100 ms) and app server utilisation.
- Invalidation errors (a failed delete means diners see an old menu for up to 5 minutes).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Show the menu | Cache-aside read by restaurant id. |
| Staff updates | PUT writes the database and deletes the cache key. |
| Visible within 10 minutes | Immediate on invalidation; at most 300 s if it fails. |
| 5,000 reads/s | 98% from the cache; database at ≈ 3.4%; 7 app servers at ≈ 71%. |
| p99 ≤ 60 ms | Canvas estimate: about 33 ms. |

**Summary:** cache the whole menu with a 300 s TTL, delete the key on update, and the database barely notices lunchtime.

**Next improvement:** put the menu behind a CDN (it is the same for everyone), and add replicas for the cache and database so lunchtime survives a failure.

**Limitations:** customers can see a menu up to 10 minutes old if an invalidation is missed.

**If requirements grow:** a CDN for menus, per-item availability updates, and more cache nodes.
