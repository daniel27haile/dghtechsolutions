# Redundancy at every layer: model answer

## 1. Clarify the problem and scope

**What we are designing:** the serving stack of a booking platform that promises 99.95% availability (about 4.4 hours of downtime a year). Today its auth service, app server, cache and database each run as a single copy, so any one failure takes the platform down.

**Users and main use cases**

- Customers browse availability (reads) and make bookings (writes).
- Every request is authenticated by the auth service.

**Facts from the question:** 3,000 reads/s, 300 writes/s, p99 of 100 ms or less, 99.95% availability.

**Assumptions**

- The cloud region has three availability zones (separate data centers with independent power and network) *(assumption)*.
- About 80% of reads are served from the cache *(assumption, matching the graded design: the database sees 600 of 3,000 reads)*.
- Planned maintenance counts as downtime unless it is done without interruption *(assumption)*.

**Out of scope:** surviving a whole-region outage (see the regional failover question).

## 2. Define requirements

**Functional requirements**

1. Authenticate every request.
2. Show availability (reads), mostly from the cache.
3. Create bookings (writes) in the database.
4. Keep working when any single machine or zone fails.

**Non-functional requirements**

- **Availability:** 99.95% *(from the question)*.
- **Scale:** 3,000 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Capacity after a failure:** losing one copy (or one zone) must leave enough capacity: **N+1** *(assumption)*.
- **Durability:** no committed booking lost on failover *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers | 3,300 ÷ (4 × 1,000) | 82.5% (busy) | Four, as graded. Losing one leaves 3 at 110%: **five** (66%) or six recommended for N+1. |
| Auth service | 3,300 ÷ (2 × 20,000) | 8% | Two copies for redundancy, not capacity. |
| Cache | 3,300 ÷ (2 × 50,000) | 3% | Two nodes for redundancy. |
| Database | 600 reads ÷ (2 × 3,000) + 300 writes ÷ 1,000 | 10% + 30% = 40% | Primary + replica with automatic failover. |
| One copy at 99.9% | 1 − 99.9% | 0.1% down | ≈ 8.8 hours a year. |
| Two copies in parallel | 1 − (0.001)² | 99.9999% | Redundancy turns a weak link into a strong one. |
| Canvas estimate for the stack | product along the path | reads 99.99%, writes 99.98% | Above 99.95%. |

Capacities and availabilities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read (with auth, cache, and the 20% misses to SQL) | LB 2 + app 20 × 2 (busy) + auth + cache + SQL 10 | 58 ms, under 100 ms |
| Write | same path to the primary | 58 ms |
| With five app servers | app time no longer doubled | about 38 ms |

**What this tells us:** capacity is easy here (auth at 8%, cache at 3%, database at 40%); the problem is single copies. One copy at 99.9% is down about 8.8 hours a year, while two copies in parallel are down for minutes. Every tier gets a second copy, which brings the canvas estimate to about 99.99% for reads and 99.98% for writes. The app tier at 82.5% is the exception: losing one of four leaves the rest at 110%, so it needs a fifth server.

## 4. Identify the main flows

1. **Any request.** The load balancer sends it to a healthy app server; the app server checks the token with one of the auth service copies.
2. **Read availability.** The app reads from the cache; on a miss it reads the database (replica or primary) and fills the cache.
3. **Book.** The app writes the booking to the database primary and invalidates the cached availability.
4. **A copy fails.** Health checks remove it; the remaining copies carry the load; the database promotes its replica if the primary dies.

**Edge cases**

- **Booking during a database failover (about 30 s):** writes fail fast; the client retries with an idempotency key, so the booking is made once.
- **Cache node lost:** its keys miss; the database takes the extra reads (40% normally, more for a while).
- **Auth service slow rather than down:** a short timeout and a second copy; cached token checks for a minute.
- **A whole zone fails:** if copies were spread across zones, the others carry the load.

## 5. Define APIs or system interfaces

```
GET  /availability?propertyId=77&from=2026-12-20&to=2026-12-22    → 200 { nights: [...] }
POST /bookings   Idempotency-Key: 3b9…   { propertyId, from, to, guests }
     201 { bookingId } | 409 dates no longer available | 503 try again (failover)

Internal: POST /auth/verify { token } → 200 { userId, roles } | 401
Health:   GET /healthz → 200 when this copy can serve
```

## 6. Define the data model

```sql
bookings (id PK, property_id, guest_id, check_in, check_out, status, idempotency_key UNIQUE, created_at)
nights   (property_id, night, booking_id, PRIMARY KEY (property_id, night))   -- one booking per night
```

**Cache:** `availability:{propertyId}:{month}` → list of free nights, short expiry, deleted on booking.

The `nights` key makes a double booking impossible even if two app servers race.

**Access patterns**

- Check availability: cache `availability:{propertyId}:{month}`; on a miss, read `nights` for the month from a replica.
- Book: in one transaction, `INSERT INTO bookings` and one `nights (property_id, night)` row per night; the primary key rejects a double booking.
- After a booking: delete the cached month.
- A retry with the same `idempotency_key` returns the first booking.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer (managed, redundant by design):** health-checks app servers and spreads requests across zones.
- **App servers × 4 (5 or 6 recommended), across three zones:** serve searches and bookings.
- **Auth service × 2, in different zones:** checks sessions; either copy can serve.
- **Cache × 2 nodes, in different zones:** free-night lists; losing one only adds database reads.
- **SQL database (primary + replica in another zone, automatic failover):** bookings and nights.

Nothing on the request path exists as a single copy.

**Booking flow**

1. The load balancer sends the request to a healthy app server.
2. The app checks the session with either auth copy.
3. It writes the booking and its nights to the primary in one transaction.
4. It deletes the cached month and returns, about 58 ms (about 38 ms with five app servers).

## 8. Deep-dive into the hardest parts

**Why availabilities multiply along a path.** A request succeeds only if **every** block it passes through works. If they fail independently, the chance all work is the product: five blocks at 99.9% give 0.999⁵ ≈ 99.5% (about 44 hours down a year), worse than any single block. Long call chains are fragile: each extra dependency lowers the total. The fixes are fewer blocks on the critical path, and **redundancy**: two copies in parallel fail together only if both fail, so 1 − (1 − 0.999)² = 99.9999%.

**What fails together.** The multiplication assumes independent failures, which isn't true for copies on the same rack, the same zone, the same deploy or the same configuration.

- **Spread copies across availability zones,** and size so the loss of one zone leaves enough (N+1: with three zones, each zone's share must be coverable by the other two).
- **Deploy one zone at a time** with canaries; a bad release is the most common "everything fails together".
- **Avoid shared hidden dependencies** (one DNS server, one secret store, one config file).

**Alternative considered:** make each single machine more reliable (bigger servers, better hardware). It lowers the failure rate a little, but any single copy still fails sometimes and needs time to repair, and five 99.9% parts in a row give only about 99.5%, far below the target.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Two of everything:** roughly double the cost of the small components, in exchange for meeting 99.95%.
- **Asynchronous database replica:** fast writes, but a failover can lose the last second of writes; synchronous replication to the standby avoids that at a few ms per write.
- **Four app servers:** meet the tests, but not N+1; one more server is cheap insurance.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| App server dies | Nothing (if N+1) | LB health check removes it. |
| Auth copy dies | Nothing | The other copy serves. |
| Cache node dies | Slightly slower reads | Misses go to the database; node replaced. |
| Database primary dies | Bookings fail for about 30 s | Automatic failover; clients retry. |
| A zone fails | Nothing, or brief slowness | Copies in other zones carry the load. |
| Bad deploy | Errors on canary only | Roll back the canary. |

**Availability:** with two copies of every tier spread over zones, the canvas gives about **99.99% for reads** and **99.98% for writes**, above the 99.95% target. The figure assumes independent failures, so copies sit in different zones and deploys go out as canaries; a whole-region outage still stops the platform.

**Security, privacy and abuse protections**

- **The auth service** is internal only; tokens are short-lived and verified on every request.
- **Redundant copies get the same hardening and patches;** configuration comes from one reviewed source.
- **Rate limits** at the load balancer protect against floods that could take down every copy at once.
- **Guest data** is encrypted at rest in the database and its replica.

## 10. Cover operations and validate the design

**What to watch**

- Availability per endpoint against the 99.95% target (error budget).
- Healthy copies per tier and per zone; failover events.
- App server load (82.5%) and cache hit rate.
- Database replication lag.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| No single point of failure | Two or more copies of every block; database failover. |
| 99.95% availability | Canvas estimate: 99.99% reads, 99.98% writes. |
| 3,000 reads/s, 300 writes/s | App 82.5%, database 40%, cache and auth light. |
| p99 ≤ 100 ms | Canvas estimate: 58 ms (about 38 ms with five app servers). |
| Survive a zone failure | Copies spread across zones (with N+1 sizing). |

**Summary:** remove every single copy from the request path (two auth copies, several app servers, a two-node cache, a database with automatic failover), spread them across zones, and size for the loss of one.

**Next improvement:** a fifth (or sixth) app server so the tier survives losing one, and a quarterly game day that kills one copy of each tier to prove the failover works.

**Limitations:** a region outage still takes the platform down; bad deploys and configuration errors can still hit every copy; the app tier isn't N+1 at four servers.

**If requirements grow:** a fifth or sixth app server, synchronous standby replication, and a second region for 99.99%.
