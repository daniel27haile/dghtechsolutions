# A rate limiter for a public API: model answer

## 1. Clarify the problem and scope

**What we are designing:** per-client rate limits for a public API. A few clients' runaway scripts are sending far too many requests and slowing the API for everyone.

**Users and main use cases**

- API clients (identified by an API key) call the API.
- Each client gets a fair share; clients over their limit are told to slow down.

**Facts from the question:** 5,000 reads/s and 200 writes/s of legitimate traffic, p99 of 100 ms or less.

**Assumptions**

- A default limit of 100 requests/s per API key, with bursts up to 200 *(assumption; adjustable per plan between 1 and 1,000)*.
- Limits are per API key, not per IP, because many clients share IPs behind corporate networks *(assumption)*.
- Being very slightly over the limit for a moment is acceptable; exact global precision is not required *(assumption)*.

**Out of scope:** DDoS protection at the network edge (a CDN/WAF does that), billing for usage.

## 2. Define requirements

**Functional requirements**

1. Allow each API key up to its limit of requests per second.
2. Reject requests over the limit with a clear response that says when to retry.
3. Different limits per plan.

**Non-functional requirements**

- **Scale:** 5,000 reads/s and 200 writes/s *(from the question)*; the limiter must also absorb abusive bursts.
- **Latency:** p99 of 100 ms or less *(from the question)*; the limiter itself should add about 1–2 ms.
- **Consistency:** every gateway instance sees the same counts *(from the task)*.
- **Fail-open:** if the limiter's store is down, keep serving rather than block everyone *(assumption)*.
- **Security:** limits keyed on authenticated API keys, so they can't be dodged by changing headers *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Counter operations | 1 per request: 5,200/s | ≈ 10% of one cache node | One shared counter store is plenty. |
| Gateway | 5,200 ÷ 50,000 | ≈ 10% | One managed gateway. |
| App servers | 5,200 ÷ 6,000 | ≈ 87% (busy) | Six instances, as graded. Above 80% the canvas doubles the app's time; **seven** (74%) would be better. |
| Database | 5,000 ÷ (3 × 3,000) + 200 ÷ 1,000 | 56% + 20% ≈ 76% | Primary + two read replicas. |
| Counter memory | 100,000 keys × ~100 B | ≈ 10 MB | Tiny. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Request | gateway 5 + counter 1 + app 20 × 2 (busy) + database 10 | 56 ms, under 100 ms |
| With seven app servers | 5 + 1 + 20 + 10 | 36 ms |

**What this tells us:** the limiter is cheap. Its job is to protect the app servers and database from runaway clients, whose extra traffic would otherwise push them over capacity.

## 4. Identify the main flows

1. **API request arrives.** The app reads the API key, increments that key's counter for the current second in the shared cache, and compares it with the plan's limit.
2. **Under the limit:** the request continues normally; headers show the remaining allowance.
3. **Over the limit:** 429 Too Many Requests with `Retry-After`.

**Edge cases**

- **Bursts at a second boundary:** a fixed window lets twice the limit through across the boundary; a sliding window or token bucket smooths this.
- **The cache is down:** fail open (allow requests, alert) so a limiter outage doesn't stop the API, or fail closed for expensive endpoints.
- **Clock differences between servers:** the counter lives in the cache, so all servers share one count.
- **Plan upgraded:** the new limit applies on the next request (limits read from config, cached briefly).

## 5. Define APIs or system interfaces

**Allowed request:** passes through with headers:

```
RateLimit-Limit: 100
RateLimit-Remaining: 37
RateLimit-Reset: 1          (seconds until the bucket refills)
```

**Limited request:**

```
429 Too Many Requests
Retry-After: 1
RateLimit-Limit: 100
RateLimit-Remaining: 0
{ "error": "rate_limited", "message": "Limit is 100 requests/s for this key." }
```

`429` tells well-behaved clients to back off; `Retry-After` tells them when. `401` if the API key is missing or invalid.

**Counter operation (in the cache):** an atomic script per request: "refill this key's bucket for the time passed, take one token if available, return remaining".

## 6. Define the data model

**In the shared cache (fast, in memory):**

```
key:   rl:{apiKey}
value: { tokens: 37.5, updatedAt: 1765461802.120 }
TTL:   a few seconds after last use (idle keys disappear)
```

**In the database (rarely changing configuration):**

```
api_keys(key_hash PK, client_id, plan, limit_per_sec, burst, status)
```

The gateway caches each key's plan for a minute, so checking limits doesn't hit the database.

**Access patterns**

- Every request: read and update `rl:{apiKey}` in the shared cache in one atomic step (token bucket).
- Look up the client's plan: `api_keys` by `key_hash`, cached in the gateway for a minute.
- Change a plan or block a key: `UPDATE api_keys` (rare).

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **API gateway:** checks each API key and applies the rate limit before a request reaches the app servers; answers `429` when a client is over its limit.
- **Shared cache:** holds one token bucket per API key, so every gateway instance sees the same count.
- **App servers × 6:** run the API itself, now protected from floods.
- **SQL database (primary + 2 replicas):** API data and the per-key limits.

Client → **API gateway** (authenticates the key, applies the rate limit) → 6 App servers → SQL database (primary + 2 replicas). The gateway keeps counters in a **shared cache**.

**Request flow**

1. The gateway checks the API key.
2. It runs the token-bucket script on `rl:{apiKey}` in the shared cache (about 1 ms).
3. If a token was available → forward to the app servers with `RateLimit-*` headers. If not → `429` immediately, so the app never sees it.

Counters must be **shared**: with 4 gateway instances each counting alone, a client could get 4 × 100 requests/s.

## 8. Deep-dive into the hardest parts

**Token bucket vs fixed window vs sliding window: what do bursts look like?**

| Algorithm | How it works | Bursts |
| --- | --- | --- |
| **Fixed window** | Count requests per calendar second/minute; reset at the boundary. | A client can send 100 at 0.99 s and 100 at 1.01 s: **200 in 20 ms** at the boundary. |
| **Sliding window** | Count requests in the last N seconds (a log or a weighted mix of two windows). | Smooth; no boundary spike. Costs more memory/work per key. |
| **Token bucket** (chosen) | A bucket holds up to `burst` tokens and refills at `limit` per second; each request takes one. | Allows a short burst up to `burst` (200), then a steady 100/s. Matches how real clients behave (page loads come in bursts). |

The token bucket needs only two numbers per key, is easy to make atomic, and lets plans set rate and burst separately.

**Atomicity across gateways.** If two gateways read "1 token left" at the same time, both could allow a request. Running the refill-and-take as **one atomic script** in the cache (for example a Lua script in Redis) prevents that. Each request is one round trip of about 1 ms.

**When the counter store is slow or down.** Use a short timeout (for example 5 ms). Then **fail open**: allow the request and log it. Blocking all traffic because the limiter failed would be worse than briefly not limiting. A local per-gateway fallback limit (for example 100 ÷ number of gateways) keeps rough protection while failing open.

**Alternative considered:** a fixed window ("at most 100 requests per minute, counter resets on the minute"). It is the simplest to build, but a client can send 100 at 0:59 and 100 more at 1:00, a burst of double the limit. The token bucket allows a known burst and then a steady rate.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Central counters:** accurate and shared, at the cost of about 1 ms per request and a dependency. Local-only counters are faster but let clients exceed the limit by the number of gateways.
- **Token bucket bursts:** friendlier to clients than strict windows, but allows short spikes up to `burst`.
- **Fail-open:** keeps the API up during a limiter failure, at the risk of a runaway client getting through briefly.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Counter cache down | Requests continue (fail-open with local fallback limits) | Alert; replica for the counter cache. |
| Runaway client | Its excess gets `429`s; others unaffected | Limits; persistent abusers get their key suspended. |
| One app server down | Others above 100% at peak | Run seven or eight instances. |
| Database primary down | Writes fail | Single point of failure for writes; next step: failover. |

**Availability:** the question sets no availability target. If the counter cache fails, the gateway lets requests through (fails open) rather than block every client, and alerts. That keeps the API up, with only per-instance limits until the cache is back. The database primary is the remaining single point of failure.

**Security, privacy and abuse protections**

- **Limits per API key and per IP,** so a leaked key or many keys from one source can be contained.
- **Unknown keys** are rejected before counting.
- **Abusive clients** can be blocked entirely; usage is logged per key.

## 10. Cover operations and validate the design

**What to watch**

- `429` rate per API key (the top offenders).
- Limiter latency and timeouts; how often the gateway fails open.
- App server load (alert above 80%) and API p99.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Per-key limits | Token bucket per `rl:{apiKey}` in a shared cache. |
| Clear rejection | `429`, `Retry-After`, `RateLimit-*` headers. |
| Limits per plan | `api_keys.limit_per_sec` and `burst`. |
| Same counts on every gateway | Shared cache with atomic scripts. |
| 5,000 reads/s, 200 writes/s | Gateway 10%, counters 10%, app 87% (seven instances recommended), database 76%. |
| p99 ≤ 100 ms | Canvas estimate: about 56 ms (36 ms with seven app servers). |

**Summary:** the gateway checks a shared token bucket per API key in about 1 ms and returns `429` to clients over their limit, so runaway scripts can't slow the API for everyone.

**Next improvement:** add a seventh app server, a replica for the counter cache, and database failover; publish limits per plan in the API docs.

**Limitations:** one counter per key per window in one cache cluster.

**If requirements grow:** limits at the edge (API gateway or CDN), per-endpoint costs, and regional counters with a global budget.
