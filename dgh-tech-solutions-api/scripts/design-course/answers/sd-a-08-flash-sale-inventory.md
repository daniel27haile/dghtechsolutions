# A flash sale without overselling: model answer

## 1. Clarify the problem and scope

**What we are designing:** inventory handling for a flash sale: 1,000 units of one product. Last time 1,140 units were sold, because concurrent updates overwrote each other's stock decrements (a **lost update**: two requests read 5, both write 4, and two units sell while stock drops by one).

**Users and main use cases**

- Shoppers watch the product page and try to buy.
- Exactly 1,000 purchases succeed; the rest are told "sold out".

**Facts from the question:** 6,000 page reads/s, 500 purchase attempts/s, p99 of 100 ms or less, availability of 99.9% or better, 1,000 units.

**Assumptions**

- The stock number on the product page may lag up to 5 seconds *(assumption)*.
- One unit per customer *(assumption, common for flash sales)*.
- Payment happens after the unit is reserved; unpaid reservations expire after 10 minutes *(assumption)*.

**Out of scope:** bot detection (mentioned as a next step), payment details.

## 2. Define requirements

**Functional requirements**

1. Show the product page with approximate stock.
2. Reserve a unit atomically, or answer "sold out".
3. Never sell more than 1,000 units.
4. One unit per customer.

**Non-functional requirements**

- **Correctness:** zero overselling, under any concurrency *(from the question)*.
- **Scale:** 6,000 reads/s and 500 purchase attempts/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** at least 99.9% with no single point of failure *(from the question and task)*.
- **Durability:** a successful reservation survives a database failover *(assumption: synchronous standby)*.
- **Security:** purchases require a signed-in account; rate-limited per account *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Sale duration | 1,000 units ÷ 500 attempts/s (if all succeed) | ≈ 2 seconds | Stock is gone almost at once; most attempts get "sold out". |
| Page reads reaching the database | 6,000 × (1 − 0.9) | 600/s | |
| Database load | 600 ÷ (2 × 3,000) + 500 ÷ 1,000 | 10% + 50% = 60% | Primary + failover replica. |
| Cache | 6,500 ÷ (2 × 50,000) | 6.5% | Two nodes. |
| App servers | 6,500 ÷ 8,000 | ≈ 81% (busy) | Eight, as graded; above 80% the canvas doubles the app's time. **Nine** (72%) recommended. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Page, average | 2 + 20 × 2 (busy) + 1 + 10% × 10 | 44 ms |
| Page, p99 (a miss) | 2 + 40 + 1 + 10 | 53 ms, under 100 ms |
| Purchase | 2 + 40 + 1 + 10 | 53 ms |
| With nine app servers | 2 + 20 + 1 + 10 | 33 ms |

**What this tells us:** the stock sells out in about 2 seconds, so the purchase path only has to be correct, not huge: 500 attempts a second keep the database at 60%. The real danger is concurrency, which caused the 140 oversold units. The app servers are the busy part at about 81%, which pushes a purchase to about 53 ms on the canvas; a ninth server brings it back to about 33 ms.

## 4. Identify the main flows

1. **View the product.** Pages show approximate stock from the cache.
2. **Reserve a unit.** In one transaction on the primary: decrement stock only if it is above zero, and insert the customer's reservation (unique per customer); either both happen or neither.
3. **Pay.** The customer completes payment within 10 minutes; the reservation becomes a sale.
4. **Expire.** A job returns unpaid reservations to stock after 10 minutes.

**Edge cases**

- **Two customers take the last unit at once:** the conditional update (`stock > 0`) succeeds for one; the other gets "sold out".
- **The same customer tries twice:** the unique key on (sale, customer) returns their existing reservation.
- **Payment arrives just after expiry:** checked against the reservation's state; refunded or honoured if stock remains.
- **Traffic spike before the start:** a waiting room lets customers in at a controlled rate.

## 5. Define APIs or system interfaces

```
GET  /products/{id}            → 200 { name, price, stockApprox: 312, saleEndsAt }
POST /products/{id}/reserve
     Idempotency-Key: 9a1c…
     → 201 { reservationId, expiresAt }
     → 409 { error: "sold_out" }
     → 409 { error: "already_reserved" }
     → 429 too many attempts
```

The idempotency key means a retry after a timeout returns the same reservation instead of taking a second unit.

## 6. Define the data model

```
stock(product_id PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0))

reservations(
  id           bigint PRIMARY KEY,
  product_id   bigint NOT NULL,
  user_id      bigint NOT NULL,
  status       text NOT NULL,          -- reserved | paid | expired
  expires_at   timestamp NOT NULL,
  idempotency_key text UNIQUE,
  UNIQUE (product_id, user_id)          -- one per customer
)
```

**Cache:** `product:{id}` with TTL 5 s, including `stockApprox`.

**Access patterns**

- Reserve: `UPDATE stock SET qty = qty - 1 WHERE product_id = ? AND qty > 0` and `INSERT INTO reservations` in one transaction on the primary.
- One per customer: the unique `(product_id, user_id)` rolls back a second reservation.
- Retry: a repeated `idempotency_key` returns the existing reservation.
- Expiry job: `reservations WHERE status = 'reserved' AND expires_at < now()`; mark `expired` and add the unit back.
- Product page: cache `product:{id}` (TTL 5 s) with an approximate stock count.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 8:** serve product pages and run the reserve transaction (a ninth server is recommended).
- **Cache (two nodes):** product pages for 5 s, so 6,000 page views a second barely reach the database.
- **SQL database (primary + failover replica):** the stock row and reservations; row-level locking makes each decrement safe.
- **Expiry job:** returns unpaid units to stock after 10 minutes.

Client → Load balancer → App servers → **two-node cache** for product pages (TTL 5 s) and a SQL database (primary + failover replica, with **row-level locking**) for purchases.

**Reserve flow (one transaction on the primary):**

```
BEGIN;
UPDATE stock SET qty = qty - 1 WHERE product_id = ? AND qty > 0;   -- 1 row: got one; 0 rows: sold out
INSERT INTO reservations (...) VALUES (...);                          -- unique (product_id, user_id)
COMMIT;
```

If the update changed 0 rows → `409 sold_out`. If the insert violates the unique key → roll back (the unit returns) → `409 already_reserved`.

**Expiry:** a job finds `reserved` rows past `expires_at`, marks them `expired`, and adds the unit back (`qty = qty + 1`) in one transaction.

**Purchase flow**

1. The buyer clicks "Buy"; the app starts the transaction above on the primary.
2. The conditional `UPDATE` changes 1 row (a unit is theirs) or 0 rows (`409 sold_out`).
3. The reservation insert enforces one unit per customer; a clash rolls back and returns `409 already_reserved`.
4. The buyer has 10 minutes to pay; otherwise the expiry job returns the unit.

## 8. Deep-dive into the hardest parts

**Why is `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0` safe?** It's one statement that reads and writes in a single step:

- The database takes a **row lock** on the stock row while it runs. A second request for the same row waits until the first commits, then **re-evaluates `qty > 0` on the new value**.
- So two requests can never both see "1 left": the second sees 0 and changes nothing.
- The bug last time was the pattern *read qty in the app → compute qty − 1 → write it back*, which lets two requests read the same value. Pushing the condition into the `WHERE` clause removes that gap. The `CHECK (qty >= 0)` constraint is a final safety net.

Optimistic concurrency (`WHERE version = ?`) also prevents overselling, but in a flash sale nearly every attempt would conflict and retry. With heavy contention on one row, the atomic conditional update (row lock) is the better fit.

**What about 100,000 purchase attempts a second?** One row can only process updates one at a time, perhaps a few thousand per second. Spread or avoid the contention:

- **Queue the buyers (virtual waiting room):** accept requests into a queue, then let buyers through at a rate the database handles. Users see their position. It's fair and protects the system.
- **Pre-allocated tokens:** put 1,000 "purchase tokens" in a fast atomic store (for example a Redis list); each attempt pops one (`LPOP`), and only token holders go on to write to the database. 99% of attempts are rejected in about 1 ms without touching SQL.
- **Split the stock** into several rows (10 × 100 units) and pick one at random, so locks spread.
- Reject early: once stock hits 0, the cached page and the API reply "sold out" without touching the database.

**Alternative considered:** read the stock in the app, check it, then write `qty = n - 1`. It looks the same, but two requests can read 5 at once and both write 4, which is exactly the lost update that sold 1,140 units. Any fix has to make the check and the write one atomic step.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Row lock on one row:** simple and correct; throughput is limited by one row (fine at 500/s, not at 100,000/s).
- **Cached stock number (5 s):** the page may show "3 left" when it's 0; the purchase still answers correctly.
- **Reservations that expire:** fair to buyers who don't pay, at the cost of an expiry job.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Many simultaneous buyers | Most get "sold out" quickly | Correct by design; never oversold. |
| Retry after a timeout | Same reservation | Idempotency key. |
| Primary database fails mid-sale | Purchases pause about 30 s | Failover; with a synchronous standby, no confirmed reservation is lost. |
| Buyer doesn't pay | Unit returns after 10 minutes | Expiry job. |
| App servers busy (81%) | Slower responses | Add a ninth instance. |

**Availability:** eight app servers, two cache nodes and a database with failover leave no single point of failure, which is what the 99.9% target needs. If the primary fails mid-sale, purchases pause about 30 s; with a synchronous standby, no confirmed reservation is lost.

**Security, privacy and abuse protections**

- **Bot protection** (rate limits, challenges) so scripts don't buy the stock.
- **One unit per customer** tied to a verified account and payment method.
- **Prices and stock** are decided on the server.

## 10. Cover operations and validate the design

**What to watch**

- Units sold vs 1,000 (must never exceed).
- `qty` and reservations reconciled every minute.
- Purchase p99 and lock wait time on the stock row.
- `409` rates and app server load during the sale.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Page with approximate stock | Two-node cache, TTL 5 s. |
| Atomic reserve or sold out | Conditional `UPDATE … AND qty > 0` in a transaction. |
| Never over 1,000 | Row lock + condition + `CHECK (qty >= 0)`. |
| One per customer | `UNIQUE (product_id, user_id)`. |
| 99.9%, no SPOF | 2 cache nodes, database failover, 8+ app servers; canvas ≈ 99.98%. |
| 6,000 reads/s, 500 attempts/s | DB 60%; app 81% (nine recommended). |
| p99 ≤ 100 ms | Canvas estimate: about 53 ms (33 ms with nine app servers). |

**Summary:** decrement stock with one conditional statement under a row lock, enforce one unit per customer with a unique key, and serve the page from a short-lived cache; for huge sales, admit buyers through a waiting room or token pool.

**Next improvement:** a ninth app server, bot protection, and a token pool in front of the database for bigger sales.

**Limitations:** one primary row is the hot spot for one product.

**If requirements grow:** split stock into several buckets (rows) to spread the load, a queue-based waiting room, and per-region allocations.
