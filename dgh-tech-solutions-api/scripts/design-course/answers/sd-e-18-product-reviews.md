# Product reviews: model answer

## 1. Clarify the problem and scope

**What we are designing:** reviews for an online store. A customer gives a product 1–5 stars and some text. Product pages show the average rating and the most recent reviews.

**Users and main use cases**

- A customer writes a review, or edits their own.
- Shoppers read a product's average rating and its recent reviews.
- Moderators remove abusive reviews.

**Facts from the question:** 2,000 reads/s, 100 writes/s, p99 of 100 ms or less. Each customer may review a product only once.

**Assumptions**

- A review is at most 2,000 characters *(assumption)*.
- Only customers who bought the product may review it *(assumption, a common anti-fake rule)*.
- A product page shows 10 reviews at a time *(assumption)*.

**Out of scope:** photos in reviews, "was this helpful?" votes, ranking reviews by quality.

## 2. Define requirements

**Functional requirements**

1. Create a review (rating 1–5 plus text); edit or delete your own.
2. At most one review per customer per product *(from the question)*.
3. Show a product's average rating, review count and newest reviews.
4. Report and moderate abusive reviews.

**Non-functional requirements**

- **Scale:** 2,000 reads/s and 100 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Integrity:** the one-review rule holds even when two requests arrive at once.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** a posted review is not lost *(assumption)*.
- **Security:** only verified buyers can review; reviews are rate-limited *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Reviews per day | 100/s × 86,400 | ≈ 8.6 million writes | Includes edits; new reviews are probably fewer. |
| Storage per year | 8.6 M × 365 × 2 kB | ≈ 6.3 TB at most | An upper bound; edits overwrite rows rather than adding new ones. |
| Database load | 2,000 ÷ 3,000 + 100 ÷ 1,000 | 67% + 10% ≈ 77% | One indexed database copes, just under 80%. |
| App servers | 2,100 ÷ 3,000 | 70% | Three instances. |
| Latency (p99 estimate) | 2 (LB) + 20 (app) + 10 (DB) | 32 ms | Meets 100 ms. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** reads dominate (20 to 1) and one indexed database handles them at about 77% busy, so no cache is needed yet. Storing the running count and sum keeps the average a one-row read instead of scanning every review. The database will be the first thing to outgrow; section 10 says what to add then.

## 4. Identify the main flows

1. **Write a review.** The app server inserts the review; the unique key on (customer, product) stops a second one; the product's rating sum and count are updated in the same transaction.
2. **Read a product's reviews.** One query gets the average and count from the product row; one indexed query gets the ten newest reviews.
3. **Edit or delete your review.** The review and the product's totals change in one transaction.
4. **Report a review.** It is flagged for moderators; hidden reviews leave the totals.

**Edge cases**

- **Second review by the same customer:** 409 with a link to edit the existing one.
- **Rating outside 1–5:** rejected with 400.
- **Review deleted while counting:** totals change in the same transaction, so the average never drifts.
- **Product with no reviews:** show "no reviews yet", not an average of zero.

## 5. Define APIs or system interfaces

```
GET    /products/{id}/reviews?cursor=…       → 200 { average, count, reviews: [...], nextCursor }
PUT    /products/{id}/reviews/me { rating, body }   → 200 (create or update my review)
DELETE /products/{id}/reviews/me             → 204
POST   /reviews/{id}/report { reason }       → 202
```

`PUT …/reviews/me` makes "create or edit" one **idempotent** call: sending it twice leaves exactly one review.

Errors: `403` not a verified buyer, `400` rating outside 1–5 or text too long, `404` unknown product, `429` too many reviews in a short time (rate limit).

## 6. Define the data model

```
reviews(
  id          bigint PRIMARY KEY,
  product_id  bigint NOT NULL,
  user_id     bigint NOT NULL,
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        text,
  status      text NOT NULL DEFAULT 'visible',   -- visible | hidden
  created_at  timestamp NOT NULL,
  updated_at  timestamp NOT NULL,
  UNIQUE (product_id, user_id)
)
INDEX reviews_recent ON reviews (product_id, created_at DESC)

products(id PK, ..., review_count int NOT NULL DEFAULT 0, rating_sum int NOT NULL DEFAULT 0)
```

- **UNIQUE (product_id, user_id)** is a **unique constraint**: the database itself refuses a second row for the same pair, even if two requests race.
- **The index** on `(product_id, created_at DESC)` lets "newest 10 for this product" read 10 index entries instead of scanning the table.
- **Average** = `rating_sum ÷ review_count`, kept on the product row.

**Access patterns**

- Product page: `products` by `id` (count and sum for the average), then `reviews WHERE product_id = ? AND status = 'visible' ORDER BY created_at DESC LIMIT 10`, served by the `reviews_recent` index.
- Write or edit a review: an upsert on the unique key `(product_id, user_id)`, plus an update of the product's totals, in one transaction.
- Hide a review (moderation): update `status` and subtract it from the totals.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads shoppers over the app servers.
- **App servers × 3:** check the purchase, run the review transaction and return reviews as JSON.
- **SQL database (indexed):** stores reviews and the per-product totals; its unique key stops two reviews by one person for the same product.

This is the simplest design that meets the numbers: Client → Load balancer → 3 App servers → one indexed SQL database. No cache is needed yet, because the database runs at about 77%.

**Write a review**

1. The app checks the customer bought the product.
2. In one transaction it does an **upsert** (insert, or update if the row exists): `INSERT … ON CONFLICT (product_id, user_id) DO UPDATE`.
3. In the same transaction it adjusts the product's `review_count` and `rating_sum` (for an edit: subtract the old rating, add the new one).

**Read a product's reviews**

1. The product page asks the app server for the product's reviews.
2. The app server reads `review_count` and `rating_sum` from the product row and divides them for the average.
3. It reads the newest ten visible reviews with the `reviews_recent` index.
4. About 32 ms in total (2 + 20 + 10).

## 8. Deep-dive into the hardest parts

**Compute the average on each view, or store it?**

- Computing `AVG(rating)` on every view scans every review of the product: a popular item with 50,000 reviews means 50,000 rows × 2,000 views/s. Far too slow.
- Storing `review_count` and `rating_sum` makes the average one division. The cost is a little extra work on writes (100/s, which is fine), and both values must change **in the same transaction** as the review, or they drift.
- A nightly job can recompute the totals from the reviews and fix any drift.

**Stopping fake and abusive reviews**

- Only verified buyers can review (an order check on write).
- The unique constraint stops one account from flooding a product.
- Reports put a review into a moderation queue; moderators can set `status = hidden`. Hidden reviews are removed from the totals.
- Rate-limit review writes per account.

**Alternative considered:** computing the average on each page view (`AVG(rating)` over all of a product's reviews). It is always exact but reads every review of a popular product, thousands of rows, 2,000 times a second. Keeping a running count and sum makes each view one row.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Stored totals:** fast reads, but more complex writes and a risk of drift (fixed by the nightly check).
- **No cache:** simpler. The price is that the database is at 77%, so growth will soon need a cache or read replica (see section 10).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Two submits at once | One review (second becomes an update) | The unique constraint and upsert. |
| One app server fails | Other two take 100% load at 105% busy | Run a fourth instance if you want to survive one failure at peak. |
| Database down | Reviews unavailable; product pages should still load without them | Single point of failure (no availability target); next step: replica with failover. |
| Totals drift | Average slightly wrong | Nightly recompute. |

**Availability:** the question sets no availability target. The database is a single point of failure: if it fails, reviews are unavailable, but product pages should still load without them. Next step: a replica with failover.

**Security, privacy and abuse protections**

- **Only verified buyers can review** *(assumption)*, which reduces fake reviews.
- **Escape review text** when showing it; limit its length.
- **Rate limits** and report/moderation for spam and abuse.

## 10. Cover operations and validate the design

**What to watch**

- Database utilisation; alert above 80% (time to add a cache or replica).
- Review p99 (alert above 200 ms).
- Unique-constraint conflicts (repeat submits).
- Reports per hour and the age of the moderation queue.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Write or edit a review | Idempotent `PUT …/reviews/me` with an upsert. |
| One per customer per product | `UNIQUE (product_id, user_id)`. |
| Average and recent reviews | Stored totals; index on `(product_id, created_at DESC)`. |
| Moderation | Reports, `status`, verified buyers, rate limits. |
| 2,000 reads/s, 100 writes/s | Database ≈ 77%, app 70%. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms. |

**Summary:** one indexed table, a unique constraint for the one-review rule, and stored totals for the average; a single database handles today's load.

**Next improvement:** cache each product's review summary (average + first page) to take reads off the database before it passes 80%, then add a replica with failover.

**Limitations:** sorting only by newest; moderation is manual.

**If requirements grow:** cache product review summaries, sort by helpfulness, and automatic spam detection.
