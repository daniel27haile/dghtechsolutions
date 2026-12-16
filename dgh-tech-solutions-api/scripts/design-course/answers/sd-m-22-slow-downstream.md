# A slow downstream service: model answer

## 1. Clarify the problem and scope

**What we are designing:** how product pages call a recommendations service ("people also bought…") that sometimes takes 1.5 seconds and fails 2% of the time. When it's slow, product pages are slow; when it's down, they fail.

**Users and main use cases**

- Shoppers open product pages.
- The page shows recommendations when available, and something sensible when not.

**Facts from the question:** 2,000 reads/s, 50 writes/s, p99 of 300 ms or less, availability of 99.9% or better; recommendations take up to 1.5 s and are up 98% of the time.

**Assumptions**

- Recommendations are "nice to have": a page without personalized ones is still useful *(assumption)*.
- A list of popular products per category, refreshed hourly, is a good fallback *(assumption)*.

**Out of scope:** improving the recommendations service itself.

## 2. Define requirements

**Functional requirements**

1. Show the product page with recommendations when the service answers in time.
2. Otherwise show popular products instead (the **fallback**).

**Non-functional requirements**

- **Latency:** p99 of 300 ms or less for product pages *(from the question)*.
- **Availability:** at least 99.9% for product pages *(from the question)*, even though recommendations are only 98%.
- **Scale:** 2,000 reads/s and 50 writes/s *(from the question)*.
- **Containment:** a slow or failing dependency must not slow or break the page *(from the task)*.
- **Durability / security:** unchanged by this design; product data stays in SQL, and the recommendations call carries no secrets beyond a service token *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Pages that would wait 1.5 s | e.g. a few % of 2,000/s | dozens/s | Each holds a server connection for 1.5 s. |
| Threads tied up without a timeout | 2,000/s × 1.5 s if the service slows for everyone | 3,000 waiting requests | Enough to exhaust app server pools, so *all* pages fail, not just recommendations. |
| With a 200 ms timeout | 2,000 × 0.2 s | at most 400 waiting | Bounded and survivable. |
| Availability without fallback | 0.995 (app, redundant ≈ 0.9999) × 0.98 | ≈ 98% | Misses 99.9%: a dependency at 98% caps the page at 98%. |
| Availability with fallback | recommendations no longer required | ≈ 99.99% (canvas) | The fallback removes the 98% from the chain. |
| App servers | 2,050 ÷ 3,000 | ≈ 68% | Three instances. |
| Database | 2,000 ÷ 6,000 + 50 ÷ 1,000 | 33% + 5% ≈ 38% | Primary + replica with failover. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Page, slowest case (recommendations hit the timeout) | 2 + 20 + 10 + 200 | 232 ms, under 300 ms |
| Page without protection | 2 + 20 + 10 + 1,500 | 1,532 ms, misses 300 ms |

**What this tells us:** the danger is not the traffic (app servers at about 68%) but waiting. Without a timeout, a slow recommendations service could tie up 3,000 requests and take every page down with it, and its 98% availability caps the page at 98%. A 200 ms timeout with a fallback keeps the worst page at about 232 ms and lifts page availability to about 99.99% on the canvas.

## 4. Identify the main flows

1. **Load a product page.** The app gets the product from its own data and calls the recommendations service with a 150 ms timeout.
2. **Recommendations answer in time:** shown on the page.
3. **Slow or failing:** the page shows popular products from the cache instead.
4. **Many failures:** the circuit breaker opens and the app stops calling the service for a short while, using the fallback straight away.

**Edge cases**

- **The breaker's trial calls:** after the pause, a few requests try again; success closes the breaker.
- **Fallback cache empty:** show the page without the recommendations block.
- **Retries:** at most one quick retry, inside the time budget, so slow calls don't multiply.
- **Recommendations service recovers slowly:** the half-open breaker sends only a little traffic until it is healthy.

## 5. Define APIs or system interfaces

**Page API:**

```
GET /products/{id}
200 { product: {...}, recommendations: { source: "personal" | "popular", items: [...] } }
```

`source` tells the UI (and our metrics) whether the fallback was used. The page itself never fails because of recommendations.

**Call to the recommendations service:** `GET /recs?productId=…&userId=…` with a **200 ms timeout**, behind a **circuit breaker**, falling back to `popular:{categoryId}`.

## 6. Define the data model

No new tables. Two cached values:

- `popular:{categoryId}` → top 10 product ids, refreshed hourly by a job (and kept in app memory as a last resort).
- Optionally `recs:{userId}:{productId}` → the last good recommendations, for 10 minutes. This gives a better fallback than "popular".

**Access patterns**

- Product: `products WHERE id = ?` from the database (replica for reads).
- Recommendations: `GET /recs?productId&userId` with a 200 ms timeout, in parallel with the product read.
- Fallback: `popular:{categoryId}` from the cache, or the copy kept in app memory.
- Optional: `recs:{userId}:{productId}`, the last good answer, kept 10 minutes.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 3:** build the product page and decide between real and fallback recommendations.
- **SQL database (primary + failover replica):** the product data the page cannot do without.
- **Timeout, circuit breaker and fallback (in the app):** limit how long and how often the page waits for recommendations.
- **Recommendations service:** personal suggestions; useful, but the page no longer depends on it.

Client → Load balancer → 3 App servers → SQL database (primary + failover replica) for the product, and → Recommendations with **timeout 200 ms, circuit breaker and fallback**.

**Page flow**

1. Load the product from the database.
2. In parallel, call recommendations with a 200 ms timeout.
3. If they arrive in time → use them. If they time out, fail, or the circuit is open → use popular products.
4. Return the page. The worst case adds 200 ms, never 1.5 s.

## 8. Deep-dive into the hardest parts

**Timeout, circuit breaker, fallback: how they work together.**

- **Timeout (200 ms):** caps how long one request waits. It's set below the page budget (300 ms − about 32 ms for everything else, with margin).
- **Circuit breaker:** counts recent failures. If, say, 50% of calls in the last 10 seconds failed, it **opens**: calls are skipped instantly and the fallback is used, so we stop waiting 200 ms on a service that's down and give it room to recover. After 30 s it lets one trial call through (**half-open**); success closes it again.
- **Fallback:** popular products, so the page is complete either way.

**When do retries make an outage worse?** A retry multiplies load on a service that's already struggling. With 2 retries, every failure becomes 3 calls, so a service failing because it's overloaded gets 3× the traffic and can't recover (a **retry storm**). Retries also add waiting time: three 200 ms attempts blow the page budget. Rules:

- For recommendations: **no retries** (or at most 1). The fallback is better than waiting.
- If retrying: at most 2, with **exponential backoff and jitter**, only for errors likely to be temporary, and only while the circuit is closed.
- Retry budgets: retries must be under about 10% of calls.

**Which fallback is good enough?**

- **Recommendations:** popular products or last-known recommendations. Clearly acceptable; users barely notice.
- **Payment:** there is **no** safe fake answer. You must not pretend a payment succeeded. The fallback is to accept the order as "payment pending" and process it asynchronously, or show a clear "try again" message. Never guess.

**Alternative considered:** retry the recommendations call when it fails. Retries help with rare errors, but when the service is slow they add even more waiting and more load on a struggling service, so they make the outage worse instead of better.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Short timeout:** protects the page, but some slow-but-successful recommendations are thrown away (lower recommendation coverage).
- **Fallback content:** keeps pages complete, but less personalized. Track how often it's used.
- **Circuit breaker:** fast failure during outages; may stay open briefly after the service recovers.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Recommendations slow (1.5 s) | Popular products, page within the budget | Timeout 200 ms → fallback. |
| Recommendations down | Popular products | Circuit opens; trial calls detect recovery. |
| Popular list missing | Page without recommendations | In-memory last copy; the section hides. |
| Database primary down | Pages from cache/replica; writes pause | Failover. |
| One app server down | Others at about 100% | Add a fourth for headroom. |

**Availability:** without the fallback, the page is only as available as recommendations (about 98%). With the timeout, circuit breaker and fallback, recommendations are no longer required, so the page reaches about **99.99%** on the canvas, above the 99.9% target.

**Security, privacy and abuse protections**

- **Treat the service's response as untrusted:** validate product ids before rendering them.
- **Service-to-service authentication** (mutual TLS or tokens).
- **Limits on response size** protect the page from huge answers.

## 10. Cover operations and validate the design

**What to watch**

- Page p99 (alert above 300 ms).
- Recommendations latency, error rate and timeout rate.
- Circuit breaker state changes and fallback rate (`source = popular`).
- App server connection pool usage.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Recommendations when available | Parallel call with 200 ms timeout. |
| Fallback otherwise | Popular products per category. |
| p99 ≤ 300 ms | Canvas estimate: worst case about 232 ms. |
| 99.9% availability | Fallback removes the 98% dependency; canvas ≈ 99.99%. |
| Slow dependency contained | Timeout, circuit breaker, no retry storm. |
| 2,000 reads/s, 50 writes/s | App 68%, DB 38%. |

**Summary:** call recommendations in parallel with a 200 ms timeout behind a circuit breaker, and fall back to popular products, so a slow or broken dependency costs at most 200 ms and never breaks the page.

**Next improvement:** cache last-known recommendations per user, and load the recommendations section separately in the browser so the page doesn't wait for it at all.

**Limitations:** the fallback is the same for everyone.

**If requirements grow:** precompute recommendations per user in a cache, and call the service asynchronously after the page loads.
