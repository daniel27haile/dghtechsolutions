# Planning for a daily traffic spike: model answer

## 1. Clarify the problem and scope

**What we are designing:** capacity for a streaming guide (what's on tonight) that is quiet all day and peaks at 12,600 requests/s at 8 pm. Running peak capacity all day is expensive; running daytime capacity at 8 pm falls over.

**Users and main use cases**

- Viewers browse listings, mostly in the evening.
- Some actions write (favorites, reminders).

**Facts from the question:** 12,000 reads/s and 600 writes/s at peak (12,600 total), p99 of 100 ms or less.

**Assumptions**

- Daytime traffic is about 20% of peak (about 2,500 requests/s) *(assumption)*.
- Traffic ramps from daytime to peak over about 30 minutes, between 7:30 and 8 pm *(assumption)*.
- A new app server takes about 2–3 minutes to start and pass health checks *(assumption)*.
- About 90% of reads (listings are the same for everyone) can come from a cache *(assumption)*.

**Out of scope:** video streaming itself.

## 2. Define requirements

**Functional requirements**

1. Serve listings and details.
2. Save favorites and reminders.

**Non-functional requirements**

- **Scale:** 12,000 reads/s and 600 writes/s at peak *(from the question)*; about a fifth of that during the day *(assumption)*.
- **Latency:** p99 of 100 ms or less, including at the peak *(from the question)*.
- **Cost:** don't run peak capacity all day *(from the question)*.
- **Durability:** favorites and reminders are stored in the database *(assumption)*.
- **Security:** only signed-in users can write *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

**App servers at peak:** peak requests ÷ capacity per instance, plus headroom.

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Minimum at peak | 12,600 ÷ 1,000 | 12.6 → 13 instances | 100% busy: no room for anything. |
| With headroom (stay under ~80%) | 12,600 ÷ 0.8 ÷ 1,000 | 15.75 → **16** | The autoscaling **maximum**; 16 run at about 79%. |
| Daytime | 2,500 ÷ 0.8 ÷ 1,000 | ≈ 3.1 → **3 minimum** | Also enough to survive losing one instance at quiet times. |
| Cost saved | (16 − ~5 average) ÷ 16 | roughly 2/3 of app server hours | Versus running 16 all day. |
| Reads reaching the database | 12,000 × (1 − 0.9) | 1,200/s | |
| Database at peak | 1,200 ÷ (2 × 3,000) + 600 ÷ 1,000 | 20% + 60% = **80%** | Primary + one replica; writes dominate. |
| Cache | 12,600 ÷ 50,000 | ≈ 25% | One node. |

**Why about 20% headroom?** Above roughly 80% busy, requests start queuing and latency rises sharply (the canvas doubles a block's time). Headroom also covers the minutes while new instances start, a forecast that's slightly low, and losing one instance at peak.

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read, average | 2 + 20 + 1 + 10% × 10 | 24 ms |
| Read, p99 (a miss) | 2 + 20 + 1 + 10 | 33 ms, under 100 ms |
| Write | 2 + 20 + 1 + 10 | 33 ms |

**What this tells us:** the peak is five times the daytime load. Sixteen app servers are needed at 8 pm (to stay under 80%) and three are enough during the day, so autoscaling saves roughly two thirds of app server hours. The database cannot scale in minutes; at 80% it is the part that needs planning before the next season, and the cache in front of it (90% hits) is what keeps it there.

## 4. Identify the main flows

1. **Daytime.** Few app servers run; autoscaling keeps them around 60% busy.
2. **Evening ramp.** Autoscaling adds servers as load rises, and a scheduled scale-up at 7:30 pm adds capacity before the peak (servers take minutes to start).
3. **8 pm peak.** Listings come mostly from the cache; app servers serve the rest.
4. **Night.** Servers are removed as load falls.

**Edge cases**

- **New servers start too slowly:** the scheduled scale-up runs ahead of the known peak.
- **An unexpected spike** (a big match): reactive autoscaling plus a cache that absorbs most reads.
- **Scaling down too fast:** a cool-down period avoids removing servers that are needed a minute later.
- **Favorites and reminders** (writes) still go to the database, which is sized for the peak.

## 5. Define APIs or system interfaces

```
GET  /listings?date=2026-12-11&channel=…     → 200 { shows: [...] }      Cache-Control: public, max-age=60
GET  /shows/{id}                              → 200 { ... }
POST /me/reminders { showId }                 → 201                         409 already set
```

Errors: `401` not signed in for writes; `404` unknown show; `503` with `Retry-After` if the system sheds load.

**Autoscaling policy (system interface):** min 3, max 16, target CPU (or requests per instance) 70%; a **scheduled** scale-up to 12 instances at 7:15 pm.

## 6. Define the data model

```
shows(id PK, channel_id, title, starts_at, ends_at, ...)       INDEX (channel_id, starts_at)
reminders(user_id, show_id, created_at, PRIMARY KEY (user_id, show_id))
favorites(user_id, show_id, PRIMARY KEY (user_id, show_id))
```

**Cache:** `listings:{date}:{channel}` with a TTL of 60 s. Listings are identical for everyone, which is why 90% hits is realistic.

**Access patterns**

- Listings: cache `listings:{date}:{channel}` (60 s TTL, same for everyone); on a miss, `shows WHERE channel_id = ? AND starts_at` in the day's range, from the replica.
- Show details: `shows WHERE id = ?`, cached.
- Set a reminder: `INSERT INTO reminders (user_id, show_id)`; the primary key turns a repeat into `409`.
- My reminders: `reminders WHERE user_id = ?`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads requests over however many app servers are running.
- **App servers (autoscaling, 3 to 16):** stateless, so instances can be added before the peak and removed after it.
- **Cache:** listings and show details, answering 90% of reads.
- **SQL database (primary + read replica):** shows, reminders and favorites, sized for the 8 pm peak.

Client → Load balancer → **autoscaling** App servers (3 to 16) → Cache (90% of reads) → SQL database (primary + one read replica).

**How the evening goes**

1. 7:15 pm: the scheduled action raises the group to 12 instances, ahead of the ramp.
2. 7:30–8 pm: the target-tracking policy adds instances as CPU passes 70%, up to 16.
3. After 10 pm: it removes instances slowly (one every few minutes), down to 3.

## 8. Deep-dive into the hardest parts

**Which parts scale independently, and which can't scale quickly?**

| Part | Scales how | Speed |
| --- | --- | --- |
| App servers | Stateless: add/remove instances | Minutes |
| Load balancer | Managed; scales itself | Automatic (pre-warm for very sharp spikes) |
| Cache | Add nodes; but new nodes start empty | Minutes, plus warm-up |
| **Database primary** | Bigger machine or sharding | **Hours to weeks**, so plan ahead |
| Read replicas | Add copies | Tens of minutes (copying data) |

So the database must be sized for the **peak** all the time, and the cache is what keeps it small: without the cache, peak reads would need 12,000 ÷ 3,000 = 4 read copies on top of the primary.

**Why reactive autoscaling alone isn't enough.** Starting an instance takes 2–3 minutes. With a 30-minute ramp, reactive scaling keeps up only just; with a sharper spike (a big match kicks off), it falls behind. The daily peak is predictable, so **scheduled scaling** moves most capacity up before 8 pm, and reactive scaling handles the surprises on top. Scale *down* slowly, so a brief dip doesn't remove capacity that's needed again a minute later.

**Alternative considered:** run 16 app servers all day. It is the simplest and never short at 8 pm, but it pays for peak capacity around the clock, about three times the app server hours the autoscaled design uses.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Autoscaling:** large savings during the day; risk of being briefly short if a spike outpaces scaling (mitigated by schedules and headroom).
- **Database sized for peak:** idle most of the day, but databases can't scale in minutes.
- **One cache node:** cheap; if it fails at 8 pm, all reads go to the database.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Spike faster than scaling | Slower pages for a few minutes | Scheduled pre-scaling; headroom; shed non-essential work. |
| Cache down at peak | 12,000 reads/s to the database: 200%+, so it overloads | Single point of failure; next step: a second cache node; serve stale from app memory. |
| Database at 80% with growth | Slower writes | Plan an extra replica or a bigger primary before the next season. |
| Primary down | Writes fail; reads from cache/replica | Single point of failure for writes; add failover. |

**Availability:** the question sets no availability target. Losing one app server is harmless, because autoscaling replaces it. The single cache node is the weak point at peak: without it, 12,000 reads a second would overload the database. A second cache node and database failover are the next steps.

**Security, privacy and abuse protections**

- **Autoscaling limits** (a maximum count) protect against a bill explosion from an attack.
- **Rate limits and bot protection** so scrapers don't trigger scale-ups.
- **New servers start from a hardened image** with no manual changes.

## 10. Cover operations and validate the design

**What to watch**

- Instance count vs requests per instance; how long new instances take to become healthy.
- Cache hit rate at peak.
- Database load at 8 pm (alert above 85%).
- p99 during the ramp.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Serve listings and save reminders | Cached listings; writes to SQL. |
| 12,600 requests/s at peak | Autoscale to 16 (79%); cache 25%; DB 80%. |
| Not paying for peak all day | Minimum 3 instances; scale back after the peak. |
| p99 ≤ 100 ms | Canvas estimate: about 33 ms at peak. |

**Summary:** autoscale stateless app servers from 3 to 16 (peak ÷ capacity, plus 20% headroom), pre-scale before the predictable 8 pm peak, and keep the hard-to-scale database small with a cache.

**Next improvement:** a second cache node (it's a single point of failure at peak), database failover, and a CDN for listings, which are the same for everyone.

**Limitations:** the database doesn't autoscale.

**If requirements grow:** a CDN for listings, read replicas for the evening, and predictive scaling from past days.
