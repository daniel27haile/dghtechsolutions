# Survive a server crash: model answer

## 1. Clarify the problem and scope

**What we are designing:** a version of a small online shop's backend that keeps working when one machine fails.

**Users and main use cases**

- Shoppers browse products and view their cart (reads).
- Shoppers place orders and update carts (writes).

**Facts from the question:** the shop went down for an hour when its only app server crashed. It serves 500 reads/s and 50 writes/s, and the owner wants 99.9% availability.

**Assumptions**

- "Available" means a shopper can load pages and place orders *(assumption)*.
- A failover pause of about 30 seconds is acceptable *(assumption)*.
- Everything runs in one data center region; surviving the loss of a whole region is out of scope *(assumption)*.

**Out of scope:** payments provider outages, multi-region, backups (covered in a later question).

## 2. Define requirements

**Functional requirements**

1. Browse products and carts.
2. Place orders.
3. Keep serving when any single machine fails.

**Non-functional requirements**

- **Availability:** at least 99.9% *(from the question)*.
- **Scale:** 500 reads/s, 50 writes/s *(from the question)*.
- **No single point of failure:** no part whose loss alone stops the shop *(from the question's task)*.
- **Durability:** an acknowledged order must survive a database failover *(assumption)*.
- **Latency:** not specified; a few tens of milliseconds is expected for this size *(assumption)*.
- **Security:** payment details go to a payment provider, never stored in our database *(assumption)*.

## 3. Estimate the scale

**What 99.9% allows:** a month has about 30 × 24 × 60 = 43,200 minutes. 0.1% of that is **about 43 minutes of downtime a month**. The one-hour crash alone broke the target.

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App load | (500 + 50) ÷ (2 × 1,000) | 27.5% per instance | Two instances is about capacity *and* redundancy. If one fails, the other runs at 55%. |
| Database primary | 250 reads ÷ 3,000 + 50 writes ÷ 1,000 | 8.3% + 5% ≈ 13% | Small. The replica is for failover, not capacity. |
| Write availability | LB × app pair × database with failover = 0.9999 × (1 − 0.005²) × 0.9999 | ≈ 99.977% | Above 99.9%. |
| Read availability | 0.9999 × 0.999975 × (either database copy) | ≈ 99.987% | Above 99.9%. |
| Latency (p99 estimate) | 2 + 20 + 10 ms | 32 ms | No target set; fine. |

How the availability math works:

- Blocks **in a row** multiply: if any one fails, the request fails.
- **Copies side by side** fail only if all of them fail. Two app servers at 99.5% each: 1 − 0.005 × 0.005 = 99.9975%.
- A database with a replica and **automatic failover** counts as 99.99% on the canvas (a replica takes over in about 30 seconds).

These availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** one app server and one database would carry this load easily (the database is only 13% busy). The design changes here are for **availability**, not capacity: a second copy of each tier lifts the estimate from about 99.4% to above 99.97%, comfortably over the 99.9% target.

## 4. Identify the main flows

1. **Browse products and the cart.** The shopper's request goes through the load balancer to either app server, which reads from either database copy.
2. **Place an order.** The request goes to either app server, which writes the order to the database primary in one transaction.
3. **A machine fails.** The load balancer stops sending traffic to a dead app server; if the database primary dies, the replica is promoted and the app servers reconnect.

**Edge cases**

- **Order submitted during a database failover:** the write fails for about 30 seconds; the app retries with the same order key, so the order is created once.
- **Both app servers busy after one fails:** the remaining one must carry all traffic, which is why each runs at 50% or less normally.
- **A shopper's session when their server dies:** nothing is lost, because sessions are not kept in server memory.
- **Replica slightly behind the primary:** right after failover, the last second of writes may be missing; the business accepts this or uses synchronous replication.

## 5. Define APIs or system interfaces

The API doesn't change; redundancy is invisible to shoppers.

```
GET  /products/{id}          → 200 { id, name, price, stock }
GET  /cart                   → 200 { items: [...] }
POST /orders  Idempotency-Key: 7f3c…
     { cartId, addressId }   → 201 { orderId, status: "placed" }
```

The **Idempotency-Key** header matters more once failover exists: if a request fails during the 30-second switch, the browser retries with the same key and the server returns the first result instead of creating a second order. Errors: `409` if an item went out of stock, `503` during failover (the client retries after a short wait).

Each app server also answers `GET /health` for the load balancer.

## 6. Define the data model

The tables are the shop's usual ones (`products`, `carts`, `orders`, `order_items`). The changes for this question:

- `orders.idempotency_key` with a **unique index**, so a retried order request can't create a duplicate row.
- The database runs as a **primary plus one replica**. The replica receives every change from the primary and is ready to take over.

A SQL database stays the right choice: orders need transactions (an order and its items saved together, or not at all).

**Access patterns**

- Browse products: read `products` by id or category, from the primary or the replica.
- Place an order: one transaction that inserts `orders` and `order_items`; the unique `idempotency_key` turns a retry into "return the existing order".
- Every write goes to the primary; the replica copies it and is ready to take over.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Two app server instances** instead of one: removes the app tier's single point of failure. The load balancer stops sending traffic to one that fails its health check.
- **Database replica with automatic failover:** removes the database's single point of failure. If the primary dies, the replica is promoted to primary.
- **Load balancer** (already present): a managed service, so the provider runs it on many machines. It is not a single point of failure.

**Normal flow:** shopper → load balancer → either app server → database primary (writes) or either copy (reads).

**Failure flow, app server:**

1. App server A crashes.
2. The load balancer's health check (`GET /health` every few seconds) fails for A.
3. All traffic goes to B, which now runs at 55% busy. Shoppers notice nothing, except a few requests that were inside A when it died.

**Failure flow, database:**

1. The primary stops responding.
2. The failover system confirms it's really down (to avoid a false alarm), then promotes the replica, about 30 seconds in total.
3. The app servers reconnect to the new primary (through a DNS name or a proxy that now points at it).
4. Writes fail during those 30 seconds; with retries and idempotency keys, shoppers mostly see a slow request, not an error.

## 8. Deep-dive into the hardest parts

**Finding single points of failure**

Walk the request path and ask of every block: "if this one machine dies, does the shop stop?"

| Block | Before | After |
| --- | --- | --- |
| Load balancer | Managed, redundant | Unchanged |
| App server | 1 instance: **yes** | 2 instances: no |
| Database | 1 copy: **yes** | Primary + failover replica: no |

**How database failover works, and its risks**

- The replica copies changes from the primary continuously. With *asynchronous* replication (the usual default), the replica can be a fraction of a second behind, so a few of the very latest writes could be lost in a failover. For a small shop that is a reasonable trade; synchronous replication removes the risk but adds time to every write.
- *Split brain* (two machines both thinking they're primary) is prevented by the failover system fencing off the old primary before promoting the replica. Managed databases handle this for you, which is why we use one.

**Alternatives considered**

- A bigger single server: still one machine, so still a single point of failure.
- Three app servers: more headroom, but two already handle the load at 55% if one fails. Not needed yet.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cost:** about twice the app and database machines, for a mostly idle replica. That's the price of 99.9%.
- **Asynchronous replication:** fast writes, but a failover may lose the last fraction of a second of writes.
- **Failover pause:** about 30 seconds without writes during a database failover.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One app server | Almost nothing | Health check removes it; replace it. |
| Database primary | About 30 s of slow or failed writes; reads continue from the replica | Automatic promotion; rebuild a new replica afterwards. |
| Both app servers (rare) | Site down | Restart; this is the 0.0025% case in the math. |
| A bad deploy on both servers | Site errors | Deploy one server at a time and roll back if health checks fail. |

**The numbers:** writes about 99.977%, reads about 99.987%: both above the 99.9% target (about 10 minutes of downtime a month instead of 43).

**Availability:** in a row, availabilities multiply; side by side, the chance that *both* copies are down at once is tiny. Load balancer 99.99% × app pair (1 − 0.005²) ≈ 99.9975% × database with failover 99.99% gives about **99.977% for writes** and **99.987% for reads**, roughly 10 minutes of downtime a month against the 43 that 99.9% allows. The remaining risk is a mistake that hits both copies at once, such as a bad deploy, which is why deploys go one server at a time.

**Security, privacy and abuse protections**

- **Private network:** app servers and database aren't reachable from the internet; only the load balancer is.
- **Payment details** are handled by a payment provider, never stored by the shop.
- **Input validation and parameterized queries** on every request; rate limits on login and checkout.
- **Backups encrypted at rest,** and access to production limited to a few people.

## 10. Cover operations and validate the design

**What to watch**

- Healthy targets behind the load balancer (alert if fewer than 2).
- Database: replication lag (alert above a few seconds), failover events, primary CPU.
- Error rate and availability as users see it: the share of successful requests per minute, alert if it falls below 99.9% for 5 minutes.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Browse and order | Same API through either app server. |
| Survive any single machine failing | 2 app servers; database failover; managed load balancer. |
| 99.9% availability | Estimated ≈ 99.98% (writes), ≈ 99.99% (reads). |
| 500 reads/s, 50 writes/s | App servers 27.5% busy; database primary about 13%. |
| No duplicate orders on retry | Idempotency key with a unique index. |

**Summary:** two app servers behind a load balancer and a database with a failover replica remove every single point of failure and comfortably reach 99.9%.

**Next improvement:** to go beyond 99.99% (or survive a whole data center outage), spread the copies across availability zones (separate buildings), then across regions.

**Limitations:** two app servers survive one failure but not two; one region means a regional outage still takes the shop down.

**If requirements grow:** add app servers so the loss of one leaves headroom; add read replicas or a cache for browsing; for higher availability, a second availability zone or region.
