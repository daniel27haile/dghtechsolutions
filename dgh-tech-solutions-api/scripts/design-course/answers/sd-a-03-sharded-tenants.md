# Sharding a multi-tenant database: model answer

## 1. Clarify the problem and scope

**What we are designing:** how to split the database of a SaaS app with 5,000 customer companies (**tenants**). One primary handles about 1,000 writes/s, and replicas don't help with writes.

**Users and main use cases**

- Each tenant's employees read and write their company's data.
- Internal staff run reports across all tenants.

**Facts from the question:** 12,000 reads/s, 4,000 writes/s, p99 of 100 ms or less, 5,000 tenants.

**Assumptions**

- Almost every request touches one tenant's data only *(assumption, typical for SaaS)*.
- Tenant sizes vary a lot; the largest today is about 2% of traffic *(assumption)*.
- A lookup table of tenant → shard is small (5,000 rows) and cached in every app server *(assumption)*.

**Out of scope:** per-tenant encryption keys, billing.

## 2. Define requirements

**Functional requirements**

1. Every tenant request reads and writes only that tenant's data.
2. Cross-tenant reports for staff.
3. Move a tenant between shards when needed.

**Non-functional requirements**

- **Scale:** 12,000 reads/s and 4,000 writes/s *(from the question)*, with room to grow.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Isolation:** one tenant's load or data never affects another's correctness *(assumption)*.
- **Durability:** each shard has a replica *(assumption)*.
- **Security:** every query is scoped by `tenant_id` *(assumption; see the multi-tenant security exercise)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Shards needed for writes | 4,000 ÷ 1,000 per primary | 4 at 100% | Too tight; plan for headroom and growth. |
| With 8 shards | 4,000 ÷ (8 × 1,000) | 50% write load per shard | Room to double. |
| Reads | 12,000 ÷ (8 shards × 2 copies × 3,000) | 25% | One replica per shard. |
| Database load per shard | 25% + 50% | 75% | Under 80%. |
| Tenants per shard | 5,000 ÷ 8 | ≈ 625 | |
| App servers | 16,000 ÷ 20,000 | 80% | 20 instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write | 2 + 20 + 10 | 32 ms, under 100 ms |

**What this tells us:** 4,000 writes a second need at least 4 primaries, and 4 would run at 100%. Eight shards put each at 50% write load and about 75% in total, with room to double. Because every tenant lives on one shard, each holds about 625 tenants and queries never cross shards. Reads and writes stay around 32 ms.

## 4. Identify the main flows

1. **A tenant request.** The app authenticates the user, gets their `tenant_id`, looks up the tenant's shard in the cached directory, and runs the query on that shard only.
2. **New tenant.** The directory assigns it to the least-loaded shard.
3. **Staff cross-tenant report.** Runs on a reporting copy fed from all shards, never on the live shards.
4. **Move a tenant.** Copy its data to the new shard, keep it in sync, briefly pause its writes, switch the directory entry, resume.

**Edge cases**

- **Directory cache out of date after a move:** the old shard rejects the tenant's queries ("moved"), and the app refreshes the directory and retries.
- **One very large tenant:** gets its own shard, or is split by another key inside it.
- **A query without tenant_id:** refused by the data-access layer; it never runs across shards by accident.
- **Shard down:** only its tenants are affected; it fails over to its replica.

## 5. Define APIs or system interfaces

The public API is unchanged: every request is authenticated and carries the tenant (from the user's token):

```
GET  /api/projects?cursor=…          → 200 { projects: [...] }      (tenant from the token)
POST /api/projects { name }          → 201 { id }
```

**Internal routing:** `shardFor(tenantId)` → connection to that shard (from the cached directory).

**Admin:** `POST /internal/tenants/{id}/move { toShard }` → `202 { jobId }`.

## 6. Define the data model

**Directory (small, replicated, cached):**

```
tenant_shards(tenant_id PK, shard_id, status)   -- status: active | moving
```

**On every shard (same schema):**

```
projects(tenant_id, id, name, ..., PRIMARY KEY (tenant_id, id))
tasks(tenant_id, id, project_id, ..., PRIMARY KEY (tenant_id, id))
```

`tenant_id` leads every primary key and index, so each tenant's rows sit together and every query filters by it.

**Why a directory instead of `hash(tenant_id) mod 8`?** A directory lets us move one tenant (for example a huge one) without rehashing everyone.

**Access patterns**

- Every request: cached `tenant_shards WHERE tenant_id = ?` → the shard; then the query on that shard, always filtered by `tenant_id`.
- Within a tenant: `projects` and `tasks` by `(tenant_id, id)`, with joins and transactions as before.
- Move a tenant: copy its rows to the new shard, set `status = 'moving'`, pause its writes briefly, switch `shard_id`.
- Cross-tenant reports: from a separate copy, never on the shards.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 20:** authenticate, find the tenant's shard and run the query there.
- **Shard directory:** maps each tenant to its shard; small, replicated and cached in every app server.
- **8 database shards (primary + replica each):** each holds about 625 tenants; the replica serves reads.

Client → Load balancer → 20 App servers → **8 database shards**, each a primary + one replica, with `tenant_id` as the **shard key** (the column that decides which shard holds a row).

Every tenant's data lives entirely on one shard, so transactions and joins inside a tenant work exactly as before.

**Request flow**

1. The app authenticates the user and gets their `tenant_id`.
2. It looks up the tenant's shard in its cached copy of the directory.
3. It runs the query on that shard (reads may go to the replica), about 32 ms.

## 8. Deep-dive into the hardest parts

**A query that needs every tenant (an admin report).** It must ask all 8 shards (**scatter-gather**) and merge the results. That's slow and loads every shard. Better options:

- Run reports on a separate **analytics copy**: stream changes from every shard (change data capture) into a data warehouse, and query that. Reports never touch production shards.
- If a cross-tenant query must run live, run it on the shards' replicas, in parallel, with a timeout and a page limit.

**One tenant becomes 50× bigger than the rest.** Do the arithmetic first. An average tenant is 1 ÷ 5,000 = 0.02% of traffic, so a tenant 50× bigger is about 1% of all traffic. Each shard carries 1 ÷ 8 = 12.5% of traffic, so that tenant is about 1% ÷ 12.5% ≈ **8% of its shard**: noticeable, not yet dangerous. The real risk is that it keeps growing: at 10% of all traffic it would fill 80% of a shard on its own, and its neighbors would slow down (the **noisy neighbor** problem). Steps, in order:

1. **Move it to its own shard** (the directory makes this a per-tenant operation): copy its rows to the new shard, replay changes made during the copy, switch the directory entry, then delete the old rows.
2. If it outgrows even a dedicated shard, **shard within the tenant** by a second key (for example `(tenant_id, project_id)`), so its data spreads over several shards.
3. Meanwhile, **per-tenant rate limits** stop one tenant from starving others.

**Choosing the shard key.** `tenant_id` fits because almost every query is within one tenant, so queries never cross shards. A key like `user_id` would scatter a tenant's data and make every tenant page a cross-shard query.

**Alternative considered:** `hash(tenant_id) mod 8` instead of a directory. It needs no lookup table, but adding a ninth shard moves almost every tenant, and a single huge tenant can't be moved to its own shard without changing the formula.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Sharding:** write capacity grows by adding shards, but cross-shard queries and transactions become hard, and operations (migrations, backups) happen 8 times.
- **Directory:** flexible tenant moves; one more lookup (cached, so nearly free) and a small component to keep highly available.
- **8 shards now:** more than strictly needed (4), so there's room to grow without resharding soon.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One shard primary down | That shard's ~625 tenants can't write; others unaffected | Add automatic failover per shard (the canvas flags each shard as a single point of failure without it). |
| Noisy tenant | Its shard's neighbors slow down | Rate limits; move it to its own shard. |
| Directory unavailable | App servers use their cached copy | Directory replicated; cache refreshed every minute. |
| Tenant move fails halfway | That tenant briefly read-only | The move is resumable; the directory switch is the last step. |

**Availability:** the question sets no availability target. A shard failing only affects its own 625 tenants, not everyone, but each shard primary is a single point of failure for writes until automatic failover is added. The directory is replicated and cached, so a directory outage doesn't stop requests.

**Security, privacy and abuse protections**

- **Tenant isolation:** every query is scoped by `tenant_id` in the data-access layer, plus database row-level security as a second guard.
- **Staff reports** use a separate copy with restricted, logged access.
- **Per-tenant encryption keys** are possible for large customers *(assumption)*.

## 10. Cover operations and validate the design

**What to watch**

- Load per shard (alert above 80%) and the top tenants by load on each shard.
- Replication lag.
- Cross-shard query count (should be near zero).
- Tenant move progress.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Per-tenant reads and writes | Shard by `tenant_id`; directory lookup. |
| Cross-tenant reports | Analytics copy via change data capture. |
| Move tenants | Directory + copy, replay, switch. |
| 12,000 reads/s, 4,000 writes/s | 8 shards at 75%; app 80%. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms. |

**Summary:** shard by `tenant_id` using a directory, so each tenant lives on one shard, writes scale with the number of shards, and big tenants can be moved on their own.

**Next improvement:** automatic failover for each shard, per-tenant rate limits, and a change-data-capture pipeline to a warehouse for reports.

**Limitations:** cross-tenant queries are offline only; moves need a short write pause.

**If requirements grow:** more shards (the directory makes this easy), automated tenant rebalancing, and regional shards for data residency.
