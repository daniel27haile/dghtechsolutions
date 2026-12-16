# Safe deployments with canaries: model answer

## 1. Clarify the problem and scope

**What we are designing:** a safer way to release code. Today a deployment replaces every server at once; last week a bad release broke checkout for everyone for 40 minutes before anyone noticed and rolled back. We want bad releases to reach only a few users, be detected automatically, and be rolled back in minutes.

**Users and main use cases**

- Shoppers use the site while releases happen.
- Engineers release several times a day.

**Facts from the question:** 4,000 reads/s, 300 writes/s, p99 of 100 ms or less, 99.9% availability.

**Assumptions**

- Releases happen up to 5 times a day *(assumption)*.
- Some releases include database schema changes *(assumption)*.
- Checkout success rate and error rate are measurable per server version *(assumption)*.

**Out of scope:** the CI pipeline that builds and tests the release.

## 2. Define requirements

**Functional requirements**

1. Deploy a new version to a small share of servers first (the canary).
2. Compare the canary's health with the current version automatically.
3. Promote in steps, or roll back automatically.
4. Alert people when a rollback happens.
5. Keep database changes compatible with both versions during a release.

**Non-functional requirements**

- **Availability:** 99.9% *(from the question)*; a bad release should affect at most 5% of traffic for at most about 15 minutes *(assumption)*.
- **Scale and latency:** 4,000 reads/s, 300 writes/s, p99 ≤ 100 ms *(from the question)*, also during deploys.
- **No single point of failure** *(from the task)*.
- **Speed of rollback:** under 5 minutes *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers | 4,300 ÷ (6 × 1,000) | 72% | Six. During a deploy one is being replaced: 4,300 ÷ 5,000 = 86%, briefly busy. A seventh helps. |
| Canary share | 1 of 6 servers (or 5% of traffic by routing) | ≈ 5–17% | Use traffic weighting to keep it near 5%. |
| Requests seen by a 5% canary in 15 min | 4,300 × 5% × 900 s | ≈ 190,000 | Enough to compare error rates reliably. |
| Database | 4,000 ÷ 6,000 + 300 ÷ 1,000 | 67% + 30% = 97% (busy) | As graded. A second replica (44% + 30% = 74%) is recommended. |
| Cost of a bad release, before vs after | 100% of users × 40 min vs 5% × 15 min | ≈ 50× less impact | The point of canaries. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write | LB 2 + app 20 + SQL 10 × 2 (busy) | 42 ms, under 100 ms |
| With a second replica | 2 + 20 + 10 | 32 ms |

**What this tells us:** a 5% canary sees about 190,000 requests in 15 minutes, enough to compare its error rate with the baseline reliably. A bad release then hurts about 5% of users for minutes instead of everyone for 40 minutes, roughly 50 times less impact. The database is the real risk at 97%; a second replica brings it to 74% and requests to about 32 ms.

## 4. Identify the main flows

1. **Start a release.** The pipeline deploys the new version to the canary (about 5% of traffic).
2. **Watch.** For about 15 minutes, monitoring compares the canary with the current version: error rate, p99, and checkout success.
3. **Decide.** Healthy: promote to 25%, then 50%, then 100%, watching at each step. Unhealthy: route traffic away from the canary and roll back automatically; alert the team.
4. **Release features separately.** New features stay behind feature flags, turned on gradually after the code is everywhere.

**Edge cases**

- **The problem appears only under full load or at a certain time:** later steps (25%, 50%) also watch; feature flags can turn off a feature after 100%.
- **Too little traffic to judge** (quiet hours): extend the watch time or require a minimum number of requests.
- **A user's requests bounce between old and new versions:** both versions must accept each other's data and sessions (backward compatible).
- **A database migration in the release:** must work with the old code too (expand and contract, see step 8).

## 5. Define APIs or system interfaces

```
Deploy pipeline:
deploy --version=2026.12.11-3 --strategy=canary --steps=5,25,50,100 --watch=15m
rollback --to=2026.12.11-2                     (automatic on failed checks, or manual)

Canary analysis (monitoring query, per version):
error_rate(canary) ≤ error_rate(baseline) + 0.5 percentage points
p99(canary) ≤ p99(baseline) × 1.2
checkout_success(canary) ≥ checkout_success(baseline) − 1 point

Feature flag: GET /flags → { "new-checkout": { enabled: true, percent: 10 } }
```

## 6. Define the data model

- **Deployments:** `version, started_at, step, status (canary | promoting | done | rolled_back), reason`.
- **Metrics labeled by version** (`app_version` on every metric), so canary and baseline can be compared.
- **Schema changes** follow expand and contract: new columns are added as nullable first, old columns removed only in a later release.

**Access patterns**

- Deploy: start the new version on one server and route about 5% of traffic to it.
- Compare: canary vs baseline error rate, p99 and checkout success, every minute for 15 minutes.
- Promote in steps (5% → 25% → 50% → 100%), or roll back automatically on a worse signal.
- Schema changes: expand first (add columns), contract only after the old version is gone.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** splits traffic between the canary and the baseline by weight.
- **App servers × 6:** run either the current or the new version.
- **Database (primary + replica with failover):** shared by both versions, so every schema change must work with both.
- **Monitoring:** compares metrics per version and drives the promote-or-rollback decision.

- Client → LB → **App servers (6, canary deployments)** → **Database** (replica + failover).
- App servers → **Monitoring** (metrics and alerts per version), which drives the promote-or-rollback decision.

**Release flow**

1. Deploy the new version to one server; the load balancer sends it about 5% of traffic.
2. For 15 minutes, monitoring compares the canary with the baseline.
3. If it is as good, promote in steps; if errors, latency or checkout success are worse, roll back automatically.
4. Once at 100%, keep the previous version ready for a quick rollback.

## 8. Deep-dive into the hardest parts

**Which signals decide, and for how long.** Watch what users feel, compared with the baseline running at the same time (so a busy hour doesn't look like a bad release):

- **Error rate** (5xx and failed checkouts) of the canary vs baseline.
- **p99 latency** of the canary vs baseline.
- **Business signal:** checkout success rate.
- **Crashes and restarts** of canary servers.

Watch long enough to see enough requests (15 minutes at 5% gives about 190,000) and any slow problems (memory leaks need longer: keep watching at later steps). Automate the decision so it doesn't depend on someone looking.

**What makes a release hard to roll back.** Code is easy to roll back; **data** isn't. If release N renames a column, rolling back to N−1 breaks, because the old code expects the old name. Use **expand and contract**:

1. **Expand:** add the new column; write both old and new; old code keeps working.
2. Backfill; switch reads to the new column (behind a flag).
3. **Contract:** in a later release, once nothing uses the old column, remove it.

Every individual release is then compatible with the version before it, so rollback is always safe.

**Blue-green as an alternative:** run a full second set of servers with the new version and switch all traffic at once. Rollback is instant (switch back), but it needs double capacity during the switch and exposes everyone at once.

**Alternative considered:** blue-green deploys: run a full second set of servers with the new version and switch all traffic at once. Rollback is instant, but every user meets the bad release at the same moment, and it needs double capacity during the switch.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Canary releases:** far smaller blast radius, but releases take longer (an hour instead of minutes).
- **Expand and contract:** safe rollbacks, but schema changes take two or three releases.
- **Feature flags:** separate deploying from releasing, but flags must be cleaned up later.
- **Database at 97% (as graded):** meets the tests but is busy; a second replica is the first improvement.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Bad release | Errors for about 5% of users for minutes | Automatic rollback; alert. |
| Monitoring down during a deploy | Nothing | Pipeline pauses (no data, no promotion). |
| Bad migration | Possible errors | Expand-only migrations; restore from point-in-time backup if needed. |
| App server dies during deploy | Slightly busier servers | LB health checks; seventh server for headroom. |
| Database primary dies | About 30 s of errors | Automatic failover. |

**Availability:** the question sets no availability target. Canaries cut the cost of a bad release from everyone for 40 minutes to about 5% of users for minutes. During a deploy one server is out, so the rest run at about 86%; a seventh server keeps that under 80%. The database fails over automatically.

**Security, privacy and abuse protections**

- **Only the pipeline deploys to production;** releases are signed, and the artifact deployed is the one that was tested.
- **Security fixes** use the same canary path, only faster.
- **Feature flags** can't expose unfinished features to the public by default; flag changes are logged.

## 10. Cover operations and validate the design

**What to watch**

- Canary vs baseline error rate and p99.
- Rollbacks per week and change failure rate.
- Time from release to full rollout.
- Database load (97%).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Releases go to a canary first | Canary deployments on the app servers. |
| Bad canaries caught and rolled back | Monitoring with alerts; automated analysis. |
| No single point of failure | Six app servers; database replica with failover. |
| 99.9% | Canvas estimate: 99.99% reads, 99.98% writes. |
| p99 ≤ 100 ms | Canvas estimate: 42 ms (32 ms with a second replica). |

**Summary:** release to about 5% first, compare the canary with the baseline on errors, latency and checkout success, promote in steps or roll back automatically, keep every schema change backward compatible, and use feature flags to release features separately from code.

**Next improvement:** a second database replica (97% to 74%) and a seventh app server, so deploys never run the system busy.

**Limitations:** problems that appear only at full scale or after hours can still slip through; the database is close to its limit.

**If requirements grow:** a second database replica, progressive delivery per region, and automatic canary analysis for every service.
