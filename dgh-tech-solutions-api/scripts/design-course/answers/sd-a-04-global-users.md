# Serving users worldwide: model answer

## 1. Clarify the problem and scope

**What we are designing:** a site with half its users in Europe, currently served entirely from one US region, so European pages are slow. Each page loads 40 images.

**Users and main use cases**

- Users in the US and Europe browse pages (API reads + many images).
- Users save changes (writes).

**Facts from the question:** 6,000 API reads/s, 300 writes/s, 50,000 image downloads/s, p99 of 100 ms or less; half the users are in Europe.

**Assumptions**

- A network round trip between Europe and the US east coast takes about 80 ms *(assumption, typical)*. **The canvas does not model distance**, so its latency figures below leave this out; section 8 adds it back.
- 95% of image requests can be served by the CDN *(assumption, images rarely change)*.
- 80% of API reads can be served by a regional cache *(assumption)*.

**Out of scope:** a full multi-primary database (see the multi-region conflicts exercise).

## 2. Define requirements

**Functional requirements**

1. Serve pages and API reads to users in both regions.
2. Serve images.
3. Accept writes from both regions.
4. Send users to their nearest region.

**Non-functional requirements**

- **Scale:** 6,000 reads/s, 300 writes/s, 50,000 images/s *(from the question)*.
- **Latency:** p99 of 100 ms or less for European users too *(from the question)*.
- **Consistency:** writes go to one primary, so there are no conflicts; European readers may see changes a moment later *(assumption)*.
- **Availability:** no target in the question; one region failing should not take down the other *(assumption)*.
- **Durability:** the primary has two replicas with failover *(from the graded solution)*.
- **Security:** each region's servers reach the database over a private, encrypted link *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Image misses to object storage | 50,000 × (1 − 0.95) | 2,500/s | 2.5% of storage capacity. |
| CDN load | 50,000 ÷ 1,000,000 | 5% | |
| API per region | 6,300 ÷ 2 | 3,150 req/s | Half the users each. |
| App servers per region | 3,150 ÷ 4,000 | ≈ 79% | Four instances per region. |
| Cache per region | 3,150 ÷ 50,000 | ≈ 6% | One node per region. |
| Database reads | 6,000 × (1 − 0.8) | 1,200/s | From both regions' misses. |
| Database load | 1,200 ÷ (3 × 3,000) + 300 ÷ 1,000 | 13% + 30% ≈ 43% | Primary + two replicas with failover (in the US on the canvas). |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate | Adding real distance for a European user |
| --- | --- | --- | --- |
| Image, average | 10 + 5% × 50 | 12.5 ms | Served from a European edge: unchanged. |
| Image, p99 (a miss) | 10 + 50 | 60 ms | Plus storage distance on a miss. |
| API read, p99 | 2 + 20 + 1 + 10 | 33 ms | Cache hit: unchanged. Miss to a US database: + ~80 ms ≈ 113 ms, unless a replica is in Europe (section 8). |
| API write | 2 + 20 + 1 + 10 | 33 ms | + ~80 ms to the US primary ≈ 113 ms. |

**What this tells us:** images are 50,000 of the ~56,300 requests a second, so a CDN does the most for European pages. For the API, regional app servers and caches keep reads around 33 ms, but anything that reaches the single US primary pays about 80 ms of ocean, so a European write lands near 113 ms, just over the target. The database is comfortable at about 43%; the problem is distance, not load.

## 4. Identify the main flows

1. **Load a page.** DNS sends the user to the nearest region; that region's app servers read from its local replica.
2. **Load images.** The browser fetches them from the CDN edge nearest the user; misses go to object storage.
3. **Write.** The local app server sends the write to the primary in us-east (European writes cross the ocean, about 80 ms more).
4. **Read after your own write.** For a few seconds after a write, that user's reads go to the primary so they see their change.

**Edge cases**

- **Replica lag:** a European user may see others' changes about a second late.
- **A region fails:** DNS health checks send everyone to the other region.
- **User travels:** they are routed by location, which is fine because data is global.
- **Image replaced:** new image key, so the CDN serves the new one immediately.

## 5. Define APIs or system interfaces

```
GET  https://api.example.com/pages/{id}     → 200 { ... }    (DNS sends you to the nearest region)
POST https://api.example.com/items { ... }  → 201            (forwarded to the primary region's database)
GET  https://img.example.com/{hash}.jpg     → 200 (CDN)       Cache-Control: public, max-age=31536000, immutable
```

`503` with `Retry-After` if the primary is failing over. Images use content-hash file names, so they can be cached for a year and never need invalidation.

## 6. Define the data model

The data model is unchanged. **Placement** changes:

- **Primary database** in us-east; **replicas**: one in us-east (failover), one in **eu-west** (local reads for Europe).
- **Cache per region:** `page:{id}` with a TTL of 60 s.
- **Images** in object storage, served through the CDN.

**Access patterns**

- Images: CDN edge near the user; on a miss, object storage.
- Read: regional cache `page:{id}` (TTL 60 s); on a miss, the nearest replica (eu-west for Europe, us-east for the US).
- Write: always the us-east primary; then delete the cache key in both regions.
- Read-your-writes: for a few seconds after a write, that user's reads go to the primary.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **CDN:** serves images from edges near each user; 95% hits.
- **Object storage:** the original images.
- **DNS or anycast routing:** sends each user to the nearest healthy region.
- **Load balancer, app servers × 4 and cache in each region:** serve API requests close to the user.
- **SQL primary (us-east) with replicas:** one us-east replica for failover, one eu-west replica for local European reads.

- **Images:** Client → **CDN** (95% hits from edges near the user) → Object storage on a miss.
- **API:** Client → nearest region's **Load balancer** → that region's **App servers** → that region's **Cache** → database.
- **Database:** one primary (us-east) with replicas and failover.

**Routing users to the nearest region:**

- **Latency-based DNS:** `api.example.com` resolves to the region with the lowest measured latency from the user's resolver, and stops returning a region that fails health checks.
- **Anycast:** both regions announce the same IP address, and the internet's routing delivers packets to the nearest one. CDNs use this; it reacts to failures faster than DNS caches.

**European page load**

1. DNS sends the user to eu-west; the page's 40 images come from a nearby CDN edge.
2. The API request reaches the eu-west app servers and cache (most reads end here, about 33 ms).
3. A cache miss reads the eu-west replica, so it stays local.
4. A write crosses to the us-east primary, about 113 ms.

## 8. Deep-dive into the hardest parts

**Where do writes go when the primary is in one region?** All writes go to the us-east primary. A European write crosses the ocean (≈ 80 ms round trip), so it takes about 113 ms: just over the 100 ms target. Options:

- **Accept it for writes**, since writes are 5% of requests, and make the UI optimistic (show the change immediately, confirm in the background).
- **Move each user's "home" primary near them:** partition data by user region (EU users' data has its primary in eu-west). Most writes become local, but cross-region data needs care.
- **Multi-primary** (both regions accept writes) needs conflict handling; it's covered in its own exercise.

**Reads on a European cache miss.** Without a European replica, a miss crosses to the US (~113 ms). Placing one replica in eu-west keeps misses local (~33 ms). The cost is replication lag: a European user may not see their own just-made write for a moment. Use read-your-writes: read from the primary for a few seconds after writing.

**Images first.** 50,000 of the ~56,300 requests/s are images. Moving them to a CDN does more for European page speed than anything else, because a page waits for its 40 images.

**Alternative considered:** a CDN only, keeping all app servers in the US. It fixes the images, which are most of the waiting, but every API call from Europe still crosses the ocean twice, so API reads stay above 100 ms.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Single primary:** no write conflicts, but European writes pay the ocean round trip.
- **Regional caches and a European replica:** fast reads everywhere; data may be a little stale in Europe.
- **Two regions:** double the app servers (8 instead of ~7), in exchange for speed and regional resilience.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| eu-west region down | European users routed to us-east (slower, still working) | DNS/anycast health checks; us-east needs headroom for both halves (8 app servers). |
| us-east region down | Reads from eu-west cache/replica; writes stop | Promote the eu-west replica (a regional failover; see that exercise). |
| CDN edge problem | Images from another edge | The CDN handles it. |
| Primary database down | Writes pause about 30 s | Failover to the us-east replica. |

**Availability:** the question sets no availability target. Either region can fail without taking down the other: DNS or anycast stops sending users to it, and us-east needs enough app servers for both halves. Losing us-east stops writes until the eu-west replica is promoted; the primary itself fails over to the us-east replica in about 30 s.

**Security, privacy and abuse protections**

- **TLS everywhere,** including replication between regions.
- **Privacy laws (GDPR):** personal data replicated to the US needs a legal basis; data residency is a separate question.
- **CDN shields the origin** from direct attacks; DDoS protection at the edge.

## 10. Cover operations and validate the design

**What to watch**

- p99 by user region (real-user monitoring from browsers).
- CDN hit rate and cache hit rate per region.
- Replication lag to eu-west and cross-region write latency.
- How DNS splits traffic between regions.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Pages for both regions | Two regions, each with LB, app servers, cache. |
| Images | CDN (95% hits) + object storage. |
| Writes from both regions | Single primary in us-east. |
| Nearest region | Latency-based DNS or anycast. |
| 6,000 / 300 / 50,000 per second | App 79% per region, DB 43%, CDN 5%. |
| p99 ≤ 100 ms | Canvas estimate 33 ms (images 60 ms). With real distance: EU reads stay local with an eu-west replica; EU writes ≈ 113 ms, the one gap. |

**Summary:** put images on a CDN, run app servers and caches in both regions, route users to the nearest one, and keep a single primary, adding a European replica so only writes cross the ocean.

**Next improvement:** a read replica in eu-west, and later home-region data placement so European writes stay local too.

**Limitations:** writes from Europe are slower; one primary region.

**If requirements grow:** a primary per region for data owned there (users homed to a region), or a multi-region database.
