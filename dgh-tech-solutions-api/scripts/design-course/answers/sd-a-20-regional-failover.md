# Surviving a regional outage at 99.99%: model answer

## 1. Clarify the problem and scope

**What we are designing:** a product that keeps running when a whole cloud region fails. A regional outage took it offline for 6 hours; the new target is 99.99% (about 52 minutes of downtime a year), which a single region can't guarantee.

**Users and main use cases**

- Users in the US read and write as usual, wherever they are.
- Operators fail traffic over between regions and back.

**Facts from the question:** 4,000 reads/s, 500 writes/s, p99 of 100 ms or less, 99.99% availability.

**Assumptions**

- Two regions: us-east and us-west, about 60 ms apart *(assumption)*.
- Users can tolerate losing a few seconds of the newest writes in a regional disaster, but not more *(assumption, to be confirmed with the business: this is the RPO)*.
- Each region already has several availability zones *(assumption)*.

**Out of scope:** global (non-US) users and data residency.

## 2. Define requirements

**Functional requirements**

1. Serve reads and writes from both regions.
2. Replicate data between regions.
3. Move all traffic to one region if the other fails.
4. Return to normal when the failed region recovers.

**Non-functional requirements**

- **Availability:** 99.99% *(from the question)*.
- **Scale:** 4,000 reads/s and 500 writes/s *(from the question)*, carried by **one** region during a failover *(assumption, otherwise failover just moves the outage)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Recovery point (RPO):** a few seconds of writes at most *(assumption)*.
- **Recovery time (RTO):** under 5 minutes for a regional failover *(assumption, needed to stay within 52 minutes a year)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Normal, per region | half of 4,500 | 2,250 req/s | |
| App servers per region, normal | 2,250 ÷ (4 × 1,000) | 56% | Four, as graded. |
| App servers during failover | 4,500 ÷ (4 × 1,000) | **112%: overloaded** | Each region needs **six** (75%) to carry everything. |
| East database | 2,000 ÷ 9,000 + 250 ÷ 1,000 | 47% | Primary + 2 replicas. |
| West database | 2,000 ÷ 9,000 + (250 + 250 replicated) ÷ 1,000 | 72% | Applies the other region's writes too. |
| West database in failover | 4,000 ÷ 9,000 + 500 ÷ 1,000 | 94% (busy) | Add a third replica, or a larger primary. |
| Downtime budget | 0.01% × 525,600 min | 52.6 min/year | A single 6-hour outage uses it seven times over. |

Capacities are the canvas's teaching numbers. The canvas shows availability rounding to 100% with two independent regions; real availability depends on how fast and reliably failover works.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write in the user's region | LB 2 + app 20 + SQL 10 | 32 ms, under 100 ms |
| A write sent to the other region's primary | + about 60 ms | ≈ 92 ms (tight) |

**What this tells us:** 99.99% allows about 52 minutes of downtime a year, and one 6-hour regional outage used that seven times over, so a single region can't meet it. In normal operation each region runs comfortably (app servers 56%), but during a failover one region carries everything: four app servers would be at 112% and the west database at 94%. Each region must be sized for 100% of the traffic, which means six app servers and more database capacity.

## 4. Identify the main flows

1. **Normal request.** DNS (with health checks) sends the user to the nearest healthy region; that region's app servers read from its local database copy.
2. **Write.** Each user has a **home region**; their writes go to the primary that owns their data, and are replicated to the other region asynchronously.
3. **Region fails.** Health checks fail; DNS sends all users to the healthy region; the healthy region's database copy of the failed region's data is promoted to accept writes.
4. **Fail back.** When the region returns, it catches up from the surviving region, then traffic is moved back gradually.

**Edge cases**

- **Writes not yet replicated when the region died:** lost or delayed (the RPO, seconds). Reconcile when the region returns: replay its unreplicated log if it survived.
- **Both regions think they are primary** (split brain): fencing: the old primary is blocked from accepting writes before the new one is promoted.
- **DNS caching:** clients keep the old address for the TTL; use a short TTL (60 s) or a global load balancer with anycast.
- **Partial failure** (region up but its database down): health checks must test the whole path, not just the load balancer.

## 5. Define APIs or system interfaces

```
User API: unchanged (same endpoints in both regions behind api.example.com).

Health check used by DNS / the global load balancer:
GET /healthz/deep  → 200 only if this region can read and write its data, 503 otherwise

Operator runbook commands:
failover --from=us-east --to=us-west      (promote, fence, move traffic)
failback --to=us-east --percent=10        (gradual return)
```

## 6. Define the data model

The same schema in both regions. Each user row carries `home_region`. Each region's database holds:

- the **primary** for users homed there;
- a **replica** of the other region's users (asynchronous, a few seconds behind).

This "partitioned ownership" means each row has exactly one writer at a time, so there are no write conflicts in normal operation.

**Access patterns**

- Read: the user's home region serves it from its own copy (primary or replica).
- Write: goes to the primary of the user's `home_region`; usually that is the local region.
- Replication: each region's primary streams its users' changes to the other region asynchronously.
- Failover: promote the replica of the failed region's users, fence the old primary, and point DNS at the healthy region.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Health-checked DNS or global load balancer:** sends users to their home region, and to the other one when it fails.
- **us-east and us-west stacks (load balancer, app servers, database):** complete copies of the product.
- **Database per region (primary + 2 replicas):** the primary for users homed there, a replica of the other region's users, and failover within the region.
- **Cross-region replication:** keeps each region a few seconds behind the other, so either can take over.

Two full stacks, **us-east** and **us-west**: load balancer → app servers → database (primary + 2 replicas, failover within the region). The databases **replicate across regions**. Health-checked DNS or a global load balancer in front decides which region each user reaches.

**Regional failover**

1. Health checks see the failed region; DNS stops sending users there.
2. The healthy region promotes its replica of the failed region's users.
3. The old primary is fenced so it can't accept writes if it comes back.
4. Users of the failed region now read and write in the healthy one; at most the replication lag of writes is lost.

## 8. Deep-dive into the hardest parts

**Active-active vs active-passive.**

| | Active-passive | Active-active |
| --- | --- | --- |
| Normal | One region serves; the other is a warm standby | Both serve users |
| Cost | Standby capacity sits idle (but must be full-size) | Both used; each still needs room for 100% |
| Failover | Promote the standby: minutes; risk it doesn't work when needed | Traffic already flows there: faster, tested daily |
| Writes | One writer: simple | Need conflict handling, or partitioned ownership (each user homed to one region) |

We chose **active-active with partitioned ownership**: both regions serve traffic (so failover paths are exercised every day), and each user's data has one home primary, so there are no conflicts.

**How much data can be lost (RPO) with asynchronous replication?** Whatever was committed in the failed region but not yet copied: the replication lag, typically under a second, a few seconds under load. **Synchronous** replication across regions would make the RPO zero but add about 60 ms to every write and make writes fail if the other region is unreachable. For most products, seconds of RPO for a rare regional disaster is the right trade; for money movements, use synchronous replication for that data only.

**Practice it.** 99.99% only holds if failover works. Run game days: fail a region on purpose each quarter, measure the RTO, fix what broke.

**Alternative considered:** active-passive: one region serves everything and the other waits as a warm standby. It is simpler, with no split of users, but the standby's capacity sits idle, and failover is rarely exercised, so it is more likely to fail when it is finally needed.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Two regions:** roughly double the infrastructure cost; each region must hold 100% of traffic.
- **Asynchronous cross-region replication:** fast writes, but seconds of RPO.
- **Home regions:** no conflicts, but a user far from their home region has slower writes.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| A zone fails | Nothing | Copies in other zones. |
| A region fails | Seconds to minutes of errors for its users | DNS moves traffic; promote replicas; fence the old primary. |
| Replication link down | Nothing at first | Lag alerts; RPO grows until it is restored. |
| Failover itself fails | Longer outage | Rehearsed runbook; manual promotion. |
| Healthy region overloaded after failover | Slow responses | Size each region for 100% (six app servers, more database capacity). |

**Availability:** two complete regions, each sized to carry all traffic, make the 99.99% target reachable: a region failure costs seconds to minutes of errors for its users instead of hours. The number only holds if failover is rehearsed; the regions also share risks such as a bad global deploy or configuration change.

**Security, privacy and abuse protections**

- **Replication between regions is encrypted** over private links.
- **Both regions get the same security controls** (secrets, patches, firewall rules); the standby must not be the weak spot.
- **Failover commands** need two operators and are logged.
- **DDoS protection** at the global entry point covers both regions.

## 10. Cover operations and validate the design

**What to watch**

- Availability per region and overall (error budget against 52 minutes a year).
- Cross-region replication lag (the live RPO).
- Headroom in each region for a full failover.
- DNS health-check status, and time to fail over in drills (RTO).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Run in two regions | Full stack in us-east and us-west. |
| Replicate data | Database replication across regions. |
| Survive a region outage | Health-checked routing; promotion with fencing. |
| 99.99% | Two independent regions (canvas estimate rounds to 100%), plus rehearsed failover. |
| 4,000 reads/s, 500 writes/s | 56% app and 47–72% database per region normally; six app servers per region for failover. |
| p99 ≤ 100 ms | Canvas estimate: 32 ms in-region. |

**Summary:** run complete stacks in two regions, give each user's data one home primary replicated asynchronously to the other region, route by health-checked DNS, size each region to carry everything, and rehearse failover so the 99.99% is real.

**Next improvement:** six app servers and more database capacity per region so either can carry all traffic, then a quarterly region game day with the RTO measured.

**Limitations:** seconds of possible data loss in a regional disaster; double the cost; failover still takes minutes.

**If requirements grow:** a third region (so a failover leaves two), synchronous replication for critical data, and a multi-region database that handles ownership automatically.
