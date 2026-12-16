# Stopping a retry storm: model answer

## 1. Clarify the problem and scope

**What we are designing:** safe behavior between the API and the pricing service. Pricing slowed down under load; the API retried every failed call 3 times immediately, which quadrupled the traffic and turned a slowdown into a full outage.

**Users and main use cases**

- Shoppers load pages that need prices (reads) and update carts (writes).
- The API calls pricing for every request.

**Facts from the question:** 3,000 reads/s, 100 writes/s, p99 of 150 ms or less.

**Assumptions**

- Pricing normally answers in about 20 ms *(the canvas setting)*.
- A price that is a few minutes old can be shown on listing pages, but not at checkout *(assumption)*.

**Out of scope:** why pricing slowed down in the first place (a separate investigation).

## 2. Define requirements

**Functional requirements**

1. Get prices from the pricing service for every request.
2. Retry a failed call safely: at most twice, with backoff.
3. Stop calling pricing while it is failing (circuit breaker), and recover automatically.
4. Show a sensible result (cached price, or a clear error) when pricing is unavailable.

**Non-functional requirements**

- **Scale:** 3,100 requests/s *(from the question)*.
- **Latency:** p99 of 150 ms or less *(from the question)*.
- **Stability:** a slow dependency must never cause a traffic multiplication *(from the scenario)*.
- **Availability:** the database should fail over; the graded design has a replica without automatic failover (see step 9).

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Pricing capacity needed | 3,100 ÷ 1,000 per instance | 3.1 | **Four** instances (77.5%). Two (the starter) were overloaded before any retries. |
| Load with 3 instant retries during failure | 3,100 × 4 | 12,400/s | Three times the pricing service's capacity: it can't recover. |
| Load with a 10% retry budget | 3,100 × 1.1 | 3,410/s | Retries can add at most 10%. |
| API servers | 3,100 ÷ 5,000 | 62% | |
| Database | 3,000 ÷ 6,000 + 100 ÷ 1,000 | 50% + 10% = 60% | |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Request | LB 2 + API 20 + pricing 20 + SQL 10 | 52 ms, under 150 ms |
| Worst case with the timeout | 2 + 20 + 300 ms timeout | Above target: rare, and the breaker stops it repeating |

**What this tells us:** pricing needed 3.1 instances' worth of capacity on two, so it was overloaded before any retries. Three instant retries then turned 3,100 calls a second into 12,400, three times what pricing can handle, so it could never recover. Four instances (77.5%) fix the capacity, and a 10% retry budget caps retries at 3,410 calls a second, even during a failure.

## 4. Identify the main flows

1. **Normal call.** The API calls pricing with a 300 ms timeout; pricing reads the database and answers in about 30 ms.
2. **A call fails.** The API retries at most twice, after about 50 ms and then 150 ms, with random jitter, and only if the retry budget allows.
3. **Pricing keeps failing.** The circuit breaker opens: calls are skipped for a few seconds and the API uses its fallback (a cached price on listing pages, a clear "try again" at checkout).
4. **Recovery.** The breaker lets a few trial calls through; when they succeed, traffic resumes.

**Edge cases**

- **A write (cart update) is retried:** only safe if idempotent; carts updates carry an idempotency key.
- **Pricing is slow, not failing:** the timeout turns slowness into a failure the breaker can count.
- **All API servers retry at the same moment:** jitter spreads them out.
- **Pricing overloaded:** it sheds load with fast 503s rather than queueing requests until they time out.

## 5. Define APIs or system interfaces

```
API → pricing:
GET /prices?skus=A1,B7,C3          timeout 300 ms
200 { prices: { "A1": 1999, … }, asOf }
503 { retryAfterMs: 200 }           (pricing sheds load quickly)

Client policy on API → pricing:
retries: 2, backoff: 50 ms × 3^attempt with jitter, retry budget: ≤ 10% of calls,
circuit breaker: open at 50% failures over 20 calls, half-open after 5 s
```

## 6. Define the data model

- `prices(sku PK, amount_cents, currency, updated_at)` in the database behind pricing.
- **API fallback cache:** `price:{sku}` with the last known price and its time, used only on listing pages when the breaker is open.
- **Breaker state** lives in each API server's memory (no shared state needed).

**Access patterns**

- Price lookup: the API calls pricing with a 300 ms timeout; pricing reads `prices WHERE sku = ?`.
- Retries: at most 2, with exponential backoff and jitter, and only while retries stay under 10% of calls.
- Circuit breaker open: skip the call and use a cached price (listings) or return "try again" (checkout).
- Pricing under overload: reject extra requests at once with `503` (load shedding).

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and API × 5:** call pricing with a timeout, retry budget and circuit breaker.
- **Pricing service × 4:** computes prices; sheds load quickly instead of queueing work it can't finish.
- **Database:** the price table behind pricing.

Client → LB → **API** (5) → **Pricing service** (4 instances) → **Database**.

On the API → Pricing connection: **2 retries with backoff**, a **circuit breaker** and a **300 ms timeout**.

**Price call during a slowdown**

1. The API calls pricing with a 300 ms timeout.
2. A failed call is retried after a growing, randomized delay, at most twice, and only within the 10% budget.
3. If failures keep rising, the breaker opens: calls stop for a while and the fallback is used.
4. Trial calls close the breaker once pricing recovers.

## 8. Deep-dive into the hardest parts

**Why immediate retries make an overloaded service worse.** A service slows down because it's at capacity. Every request that times out is retried three more times at once, so the service receives up to four times the traffic exactly when it can handle less. It falls further behind, more calls time out, more retries are sent: a feedback loop that only ends when the callers stop. That's a **retry storm**. Retries help with rare, random failures; they hurt during overload.

**The protections, and where each lives.**

- **In the caller (API):**
  - **Timeouts** so slow calls don't pile up.
  - **Few retries with exponential backoff and jitter,** so retries are spread out.
  - A **retry budget:** retries may be at most about 10% of calls; beyond that, fail instead of retrying.
  - A **circuit breaker** that stops calling while failures are high.
- **In the callee (pricing):**
  - **Load shedding:** when its queue of work is too long, reject new requests immediately (503 with Retry-After) instead of accepting work it can't finish in time.
  - **Enough capacity:** four instances for normal traffic.
- **Everywhere:** retry at one layer only. If the client, the API and pricing's database driver all retry 3 times, one failure becomes 4 × 4 × 4 = 64 attempts.

**Alternative considered:** simply add more pricing instances and keep the instant retries. That handles today's load, but the next slowdown still multiplies traffic by four, so any capacity can be overwhelmed by the system's own retries.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Fewer retries:** more visible errors during short blips, but no storm.
- **Circuit breaker:** fast failure and fast recovery, but some requests that would have succeeded are skipped while it is open.
- **Cached prices as a fallback:** pages keep working, but a price may be minutes old; checkout always uses a fresh price.
- **Database without failover (as graded):** a single point of failure; add automatic failover.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Pricing slow | A few slower pages | Timeout; retries within budget. |
| Pricing failing | Listing pages with cached prices; checkout "try again" | Breaker opens; closes when pricing recovers. |
| Pricing overloaded | Fast 503s for some requests | Load shedding; autoscale pricing. |
| Database primary down | Pricing errors | Manual promotion today; add automatic failover. |

**Availability:** the question sets no availability target. With the breaker and fallbacks, a pricing outage degrades listing pages (cached prices) and fails checkout clearly, instead of taking down the whole API. The pricing database is the single point of failure; it has only manual promotion today, so automatic failover is the next step.

**Security, privacy and abuse protections**

- **Rate limits at the edge** stop a client or bot flood from overloading pricing in the first place.
- **Service-to-service authentication** between the API and pricing.
- **Clients outside our control** (mobile apps) also follow backoff rules, sent in `Retry-After`.

## 10. Cover operations and validate the design

**What to watch**

- Pricing error rate and latency, and pricing saturation (77.5%).
- Retry rate (alert if retries exceed 10% of calls).
- Breaker open events and load shed count.
- Checkout errors caused by pricing.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| At most 2 retries with backoff | Retry policy on API → Pricing. |
| Circuit breaker and timeout | Breaker, 300 ms timeout. |
| Enough pricing capacity | Four instances, 77.5%. |
| No retry storm | Backoff, jitter, retry budget, breaker, load shedding. |
| p99 ≤ 150 ms | Canvas estimate: 52 ms. |

**Summary:** give pricing enough capacity, and make the API a good citizen: timeouts, at most two retries with exponential backoff and jitter, a retry budget, and a circuit breaker; let pricing shed load quickly instead of drowning.

**Next improvement:** automatic failover for the pricing database, and a short-lived cache of prices in the API so listing pages keep working through a pricing outage.

**Limitations:** during a pricing outage some pages show cached prices and checkout fails; the database still lacks automatic failover.

**If requirements grow:** autoscale pricing on load, cache prices in the API for listing pages permanently (refreshed by a change feed), and add database failover.
