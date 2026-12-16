# Graceful degradation: model answer

## 1. Clarify the problem and scope

**What we are designing:** how a product page and checkout behave when the services they depend on fail. The page calls a recommendations service and a reviews service (each only 97% available); checkout calls the payment provider. Today, when reviews go down, product pages fail completely.

**Users and main use cases**

- Shoppers view product pages and buy.
- The business wants pages to stay up even when optional parts break.

**Facts from the question:** 3,000 page reads/s, 200 checkouts/s, p99 of 300 ms or less, 99.9% availability; recommendations and reviews are 97% available.

**Assumptions**

- Recommendations normally answer in 150 ms and reviews in 100 ms; the payment provider in 200 ms *(the canvas settings for this question)*.
- A cached list of popular products is available as a fallback *(assumption)*.

**Out of scope:** making the recommendations and reviews services themselves more reliable (other teams own them).

## 2. Define requirements

**Functional requirements**

1. Always show the product page's essential parts: details, price, stock, add to cart.
2. Show recommendations and reviews when they are available; otherwise a fallback.
3. Checkout charges the card through the payment provider, with **no** fallback.
4. Tell shoppers clearly when payment didn't go through.

**Non-functional requirements**

- **Availability:** 99.9% for product pages and checkout *(from the question)*, despite 97% dependencies.
- **Latency:** p99 of 300 ms or less *(from the question)*.
- **Scale:** 3,000 reads/s and 200 writes/s *(from the question)*.
- **Correctness:** never report an order as paid unless it was charged *(from the task)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Page availability without fallbacks | 0.97 × 0.97 × (rest ≈ 0.9999) | ≈ 94% | Far below 99.9%: optional parts can't be required. |
| With fallbacks | the page no longer depends on them | ≈ 99.99% (canvas estimate) | Meets 99.9%. |
| App servers | 3,200 ÷ (4 × 1,000) | 80% | Four. |
| Database | 3,000 ÷ 6,000 + 200 ÷ 1,000 | 50% + 20% = 70% | Primary + replica with failover. |
| Recommendations, reviews | 3,000 ÷ 10,000 | 30% each | Within their capacity. |
| Payment provider | 200 ÷ 1,000 | 20% | |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Product page (calls made one after another) | LB 2 + app 20 + SQL 10 + recommendations 150 + reviews 100 | 282 ms, under 300 ms (tight) |
| Same, calling both services in parallel | 2 + 20 + 10 + max(150, 100) | 182 ms |
| Worst case with timeouts | 2 + 20 + 10 + 200 (timeout, in parallel) | 232 ms |
| Checkout | 2 + 20 + 10 + payment 200 | 232 ms |

**What this tells us:** two optional services at 97% each would drag the page down to about 94% if the page needs them, far below 99.9%. Once they become optional with timeouts and fallbacks, the page reaches about 99.99% on the canvas. Latency is tight too: calling them one after another takes 282 ms, while calling them in parallel takes 182 ms and leaves room under the 300 ms target.

## 4. Identify the main flows

1. **View a product.** The app reads the product from the database, and calls recommendations and reviews **in parallel**, each with a 200 ms timeout behind a circuit breaker. It renders whatever arrived; missing parts get their fallback.
2. **Fallbacks.** Recommendations: popular products in the category (cached). Reviews: the cached average rating and "Reviews are temporarily unavailable".
3. **Checkout.** The app calls the payment provider (2 s timeout, idempotency key). Success: order paid. Failure or timeout: "Payment didn't go through; you weren't charged", and the order stays unpaid.

**Edge cases**

- **A dependency is slow, not down:** the timeout cuts it off at 200 ms, so a slow service can't make every page slow.
- **A dependency fails constantly:** the breaker opens; calls are skipped for 30 s and the fallback is used immediately.
- **Payment times out but the charge actually happened:** retrying with the same idempotency key returns the real result; a reconciliation job checks unknown outcomes.
- **Fallback data is also missing:** hide the section; never fail the page.

## 5. Define APIs or system interfaces

```
GET /products/{id}
200 { product, price, stock,
      recommendations: { items: [...], source: "live" | "fallback" | "hidden" },
      reviews: { average, count, items: [...], source: "live" | "fallback" } }

POST /checkout   Idempotency-Key: 5c2…   { cartId, paymentMethodId }
200 { orderId, status: "paid" }
402 { status: "payment_failed", message: "Payment didn't go through. You weren't charged." }
503 { status: "payment_unknown" }     (rare: retry with the same key)
```

The `source` field lets the page and the monitoring know when fallbacks are in use.

## 6. Define the data model

- `products(id, name, price, stock, category, …)` in SQL.
- **Fallback caches:** `popular:{category}` (refreshed every 10 minutes), `rating:{productId}` (average and count, refreshed when reviews change).
- `orders(id, status, payment_id, idempotency_key UNIQUE, …)`, where status is `pending | paid | payment_failed`.

**Access patterns**

- Product: `products WHERE id = ?` (essential; no fallback).
- Recommendations and reviews: called with a 200 ms timeout behind circuit breakers; fallback to popular products and the stored average rating.
- Checkout: `INSERT INTO orders (status = 'pending', idempotency_key)`, call the payment provider with that key, then `paid` or `payment_failed`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 4:** build pages, apply timeouts and circuit breakers, and choose fallbacks.
- **SQL database (primary + replica with failover):** products and orders, the essential data.
- **Recommendations service:** optional; replaced by popular products when it fails.
- **Reviews service:** optional; replaced by the average rating and "Reviews unavailable".
- **Payment provider:** essential for checkout, with no fallback: checkout fails clearly instead.

Client → LB → App → **Database** (essential data), plus:

- App → **Recommendations**: timeout 200 ms, circuit breaker, **fallback**.
- App → **Reviews**: timeout 200 ms, circuit breaker, **fallback**.
- App → **Payment provider**: timeout 2 s, **no fallback**.

**Product page flow**

1. The app reads the product from the database.
2. In parallel, it calls recommendations and reviews, each with a 200 ms timeout.
3. Each one that answers in time is shown; each that fails, times out or has an open breaker is replaced by its fallback.
4. The page returns in at most about 232 ms.

## 8. Deep-dive into the hardest parts

**Rank the features.** Decide in advance what the page needs:

| Feature | Essential? | When its dependency fails |
| --- | --- | --- |
| Product details, price, stock | Yes | Page error (it's the product) |
| Add to cart, checkout | Yes | Clear error, retry |
| Reviews | No | Cached average + "temporarily unavailable" |
| Recommendations | No | Popular products, or hide |
| Recently viewed | No | Hide |

**How a circuit breaker works.** It counts recent failures for a dependency. **Closed:** calls go through. When failures pass a threshold (say 50% of the last 20 calls), it **opens**: calls are skipped and the fallback is used at once, which protects both the page's latency and the struggling service. After 30 s it goes **half-open** and lets a few calls through; if they succeed it closes again.

**Why payment has no fallback.** A fallback for an optional feature shows something less good but true. A "fallback" for payment would show something false: an order that looks paid but wasn't charged, discovered later as lost revenue or a cancelled shipment. So payment fails clearly and safely, the customer retries, and the idempotency key ensures a retry never charges twice.

**Under heavy load:** shed optional features first (feature flags), keeping capacity for browsing and checkout.

**Alternative considered:** keep calling the services but retry each failed call. Retries help with rare blips, but a 97% service that is down stays down, so retries only make the page slower and add load to a service that is already struggling.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Fallbacks:** pages stay up, but sometimes show generic recommendations and no fresh reviews (slightly lower conversion).
- **Short timeouts:** protect latency, but occasionally cut off an answer that would have arrived in 250 ms.
- **Parallel calls:** faster pages, a little more complex code.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Reviews down | Average rating; "Reviews unavailable" | Breaker opens; closes when it recovers. |
| Recommendations slow | Popular products | Timeout; breaker if persistent. |
| Payment provider down | "Payment didn't go through; you weren't charged" | Retry later; orders stay pending. |
| Payment outcome unknown | "Checking your payment…" | Retry with the same key; reconciliation. |
| Database primary down | Pages fail for about 30 s | Automatic failover (essential data has no fallback). |

**Availability:** without fallbacks the page is about 94% available; with them, recommendations and reviews no longer count, and the page reaches about **99.99%** on the canvas, above the 99.9% target. Checkout depends on the payment provider by design, and the database still fails pages for about 30 s during a failover.

**Security, privacy and abuse protections**

- **Treat dependency responses as untrusted:** validate and escape reviews and product ids before rendering.
- **Service-to-service authentication** for the internal calls.
- **Card data goes straight to the provider** (tokenized); amounts are computed on the server.
- **Fallback caches contain only public data.**

## 10. Cover operations and validate the design

**What to watch**

- Fallback rate per feature (how often users see degraded pages).
- Circuit breaker state changes.
- Dependency latency and errors.
- Checkout failure rate by reason, page p99 and availability of essential paths.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Essential parts always shown | Product from the database; dependencies optional. |
| Optional parts degrade | Timeout + breaker + fallback on recommendations and reviews. |
| Payment never pretends | No fallback; clear failure; idempotent retry. |
| 99.9% | Canvas estimate: 99.99% reads, 99.97% writes. |
| p99 ≤ 300 ms | Canvas estimate: 282 ms sequential (182 ms parallel); checkout 232 ms. |
| 3,000 reads/s, 200 writes/s | App 80%, database 70%, dependencies 20–30%. |

**Summary:** rank features, give every optional dependency a timeout, circuit breaker and honest fallback, call them in parallel, and let payment fail clearly instead of pretending, so a 97% service can't take down a 99.9% page.

**Next improvement:** call recommendations and reviews in parallel (182 ms instead of 282 ms), and cache the last good reviews per product so the fallback shows real reviews.

**Limitations:** degraded pages convert less well; a database outage still fails pages; fallbacks can be stale.

**If requirements grow:** load the optional sections after the page (asynchronously), precompute recommendations in our own cache, and add a second payment provider for failover.
