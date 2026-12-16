# Cutting cost without missing targets: model answer

## 1. Clarify the problem and scope

**What we are designing:** a smaller, cheaper version of a service that has become oversized. Finance asks why the bill doubled. The service handles 12,000 reads and 300 writes a second on 60 app servers, a 10-node cache and a database with 8 replicas. We need to cut cost while still meeting every target.

**Users and main use cases**

- Users read (mostly) and write, as today; they shouldn't notice any change.
- Finance and engineering agree on the right size.

**Facts from the question:** 12,000 reads/s, 300 writes/s, p99 of 100 ms or less, 99.9% availability; 60 app servers, 10 cache nodes, 8 replicas today.

**Assumptions**

- The cache hit rate is 90% *(the current setting)*.
- The numbers above are the daily peak; nights are much quieter *(assumption)*.
- App servers are the biggest line on the bill *(assumption)*.

**Out of scope:** rewriting the application to be more efficient.

## 2. Define requirements

**Functional requirements**

1. Serve the same reads and writes as today.
2. Run app servers at 40–80% utilisation.
3. Use 3 or fewer cache nodes and 3 or fewer database replicas.

**Non-functional requirements**

- **Scale:** 12,000 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** 99.9%, with no single point of failure *(from the question)*.
- **Cost:** as low as possible while keeping headroom for one failure and short spikes *(from the scenario)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers today | 12,300 ÷ (60 × 1,000) | 20.5% | Mostly idle: paying for 3–4× what's needed. |
| App servers needed | 12,300 ÷ 1,000 | 13 at 100% | Too tight. |
| Right size | 12,300 ÷ 20 | **61.5%** | Room for a failed server (65%) and spikes. |
| Cache | 12,300 ÷ 50,000 per node | 25% on one node | **Two** nodes (12.3%) for redundancy, not capacity. |
| Database reads after the cache | 12,000 × 10% misses | 1,200/s | |
| Database | 1,200 ÷ (2 × 3,000) + 300 ÷ 1,000 | 20% + 30% = 50% | **One** replica with failover is plenty. |
| Saving | 60 → 20 servers, 10 → 2 nodes, 8 → 1 replica | ≈ 65–75% less | Depending on prices. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read, cache hit | LB 2 + app 20 + cache 1 | 23 ms |
| Read, cache miss (10% of reads, so it sets p99) | 2 + 20 + 1 + SQL 10 | 33 ms, under 100 ms |
| Write | 2 + 20 + SQL 10 + cache delete 1 | 33 ms |

Availability after the cut (canvas estimate): 99.99% reads, 99.98% writes.

**What this tells us:** the service is mostly idle: 60 app servers at 20%, a 10-node cache at a few percent, and 8 replicas for 1,200 reads a second. Sizing from the numbers gives 20 app servers (about 62%), a two-node cache and one replica (database 50%). Latency stays the same (33 ms on a miss), and the bill drops by roughly two thirds.

## 4. Identify the main flows

1. **Read.** The app checks the cache; 90% are hits; misses read a database copy and fill the cache.
2. **Write.** The app writes to the primary and deletes the cache entry.
3. **Scale down safely.** Remove capacity in steps (60 → 40 → 30 → 20 servers; 10 → 2 cache nodes; 8 → 1 replica), watching p99 and errors after each step.
4. **Daily cycle.** Autoscaling adds servers for the peak and removes them at night.

**Edge cases**

- **Removing cache nodes changes where keys live:** the hit rate drops for a while; shrink gradually, at a quiet time, so the database isn't flooded.
- **One app server fails at peak:** 19 servers at 65%: fine.
- **A traffic spike above the plan:** autoscaling adds servers; the cache absorbs most reads.
- **Replica removal:** make sure no reporting job was quietly using one of the 8.

## 5. Define APIs or system interfaces

The user-facing API doesn't change. The operational interfaces do:

```
Autoscaling policy (app servers):
min: 20 at peak hours (scheduled), min: 8 at night, max: 40
scale out when CPU > 70% for 3 min, scale in when < 40% for 15 min

Cost report (weekly): cost per 1,000 requests, by component
```

## 6. Define the data model

Unchanged. The cache keeps the same keys (`item:{id}`) with the same expiry; what changes is only the number of machines. Cost data is tagged by component (`app`, `cache`, `db`) so the bill can be traced to each part.

**Access patterns**

- Read: cache `item:{id}` (90% hits); on a miss, the replica, then fill the cache.
- Write: the primary, then delete `item:{id}`.
- Cost: every resource tagged by component (`app`, `cache`, `db`) so the bill maps to the design.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads requests over the app servers.
- **App servers × 20 (autoscaling up to 40):** about 62% busy, with room for a failed server and spikes.
- **Cache (2 nodes):** answers 90% of reads; the second node is for redundancy, not capacity.
- **SQL database (primary + 1 replica, failover):** about 50% busy.

Client → LB → **App servers (20)** → **Cache (2 nodes, 90% hits)** and **SQL database (primary + 1 replica, failover)**.

Same shape as before, right-sized.

**Scaling down safely**

1. Remove capacity in steps (60 → 40 → 30 → 20 app servers), one tier at a time.
2. After each step, watch p99 and errors for a day.
3. Stop if utilisation passes 80% or p99 rises; otherwise continue.
4. Keep autoscaling on, so a surprise spike adds servers back.

## 8. Deep-dive into the hardest parts

**Why not run at 95% utilisation?** Latency doesn't grow evenly with load. Requests arrive in bursts; near full capacity, requests queue behind each other, and waiting time rises steeply (queueing theory: wait grows roughly like 1 ÷ (1 − utilisation), so 95% means about 4× the wait of 80%). The canvas models this by doubling a busy block's time above 80%. Headroom also covers:

- **Failures:** one server down shifts its load to the others.
- **Deploys:** servers being replaced aren't serving.
- **Spikes:** a marketing email or a news story.

So target about 60% at peak: cheap, but with room.

**Other levers that cut cost.**

- **Autoscaling** for the daily curve, instead of running peak capacity 24 hours a day.
- **Reserved or committed capacity** for the always-on base (often 30–60% cheaper), on-demand for peaks.
- **Spot or preemptible instances** for stateless app servers and batch work.
- **Cheaper storage tiers** for old data (object storage lifecycle rules).
- **Caching and CDNs** to serve more from cheap layers.
- **Right-sizing instance types** (memory-heavy vs CPU-heavy).
- **Removing waste:** idle environments, unused replicas, over-retained logs.

**Alternative considered:** cut to the bare minimum: 13 app servers, one cache node, no replica. It saves the most, but it runs at 100% with no room for a failure or a burst, so latency rises steeply and one failed node is an outage.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Less headroom:** much cheaper, but a bigger surprise spike needs autoscaling to react in time.
- **Two cache nodes:** enough capacity many times over, but losing one halves the cache for a while.
- **One replica:** fine for 1,200 reads/s, but reads during a failover all go to one machine.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| App server dies | Nothing | 19 servers at 65%; autoscaling replaces it. |
| Cache node dies | Slightly slower reads | Database takes extra misses (it has room). |
| Database primary dies | About 30 s of write errors | Failover to the replica. |
| Unexpected spike | Slower responses briefly | Autoscaling (max 40); alerts. |

**Availability:** the question sets no availability target, and the right-sized design keeps redundancy everywhere. One app server failing leaves 19 at about 65%; a cache node failing only adds database reads; the database fails over to its replica in about 30 s.

**Security, privacy and abuse protections**

- **Autoscaling maximums** protect against an attack running up the bill.
- **Rate limits and bot protection** so scrapers don't drive scaling.
- **Removed machines and replicas are wiped** and their snapshots deleted according to policy.

## 10. Cover operations and validate the design

**What to watch**

- Utilisation per tier (target 40 to 80%).
- p99 and errors after each scale-down step.
- Cache hit rate.
- Cost per 1,000 requests over time, and autoscaling events.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| App servers 40–80% | 20 servers at 61.5%. |
| ≤ 3 cache nodes | 2 nodes (12.3%). |
| ≤ 3 replicas | 1 replica with failover (database 50%). |
| p99 ≤ 100 ms | Canvas estimate: 33 ms. |
| 99.9%, no single point of failure | Canvas estimate: 99.99% / 99.98%; everything has two copies. |

**Summary:** size from the numbers, not from fear: 20 app servers at about 60%, a two-node cache for redundancy, one replica with failover, and autoscaling plus reserved capacity for the daily curve. The same targets for roughly a third of the cost.

**Next improvement:** autoscaling between 16 and 40 app servers with reserved capacity for the base, and a monthly cost review per component.

**Limitations:** less spare capacity for very large surprises; savings depend on the provider's pricing.

**If requirements grow:** let autoscaling add servers (each 1,000 req/s), add a CDN for cacheable responses, and review sizes every quarter as traffic changes.
