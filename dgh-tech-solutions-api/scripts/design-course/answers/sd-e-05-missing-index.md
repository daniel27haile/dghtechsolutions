# Find the missing index: model answer

## 1. Clarify the problem and scope

**What we are designing:** a fix for an order-tracking page that has become slow, even though traffic is modest.

**Users and main use cases**

- A customer opens "My orders" and sees their orders, newest first.
- New orders are created at checkout (writes).

**Facts from the question:** 600 reads/s and 60 writes/s; lookups are "orders by customer"; the database is struggling.

**Assumptions**

- The orders table holds tens of millions of rows *(assumption)*: that's why a full scan hurts.
- A customer has on average 10–50 orders *(assumption)*.

**Out of scope:** order details pages, search across all orders, admin reports.

## 2. Define requirements

**Functional requirements**

1. Show a customer's orders, newest first, 20 at a time.
2. Create orders at checkout.

**Non-functional requirements**

- **Scale:** 600 reads/s and 60 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Cost:** fix it without adding machines if possible *(assumption: the traffic is modest, so more hardware shouldn't be needed)*.
- **Availability:** no target in the question; the fix must not need downtime *(assumption: the index is built online)*.
- **Security:** customers only see their own orders *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Database capacity without the index | 150 reads/s, 200 ms each | 600 ÷ 150 = **400%** | Overloaded 4×: requests queue and fail. This is the bug. |
| With the index | 600 ÷ 3,000 + 60 ÷ 1,000 | 20% + 6% = **26%** | Comfortable, with no new hardware. |
| App servers | 660 ÷ (2 × 1,000) | 33% | Not the problem. |
| Latency with the index (p99 estimate) | LB 2 + app 20 + database 10 | 32 ms | Meets 100 ms. |
| Rows read per query, no index | every row in the table | e.g. 20,000,000 | Why each query takes so long. |
| Rows read per query, with index | about the 20 rows returned | ~20 | A million times less work. |

On the canvas, a SQL database handles 3,000 reads/s with indexes and 150 reads/s at 200 ms without (round teaching numbers).

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the slow block is the database, and the cause is how it searches, not how much traffic it gets. Adding servers or replicas would be expensive and wouldn't fix the real problem.

## 4. Identify the main flows

1. **View my orders.** The app server asks the database for the customer's orders, newest first, 20 at a time; with the new index the database jumps straight to that customer's rows instead of scanning the whole table.
2. **Create an order at checkout.** The app server inserts the order; the database also updates the index.
3. **Next page.** The client sends the last order's date and id (a cursor), and the database continues from there.

**Edge cases**

- **A customer with no orders:** an empty list, not an error.
- **Two orders with the same timestamp:** the cursor uses (created_at, id), so none is skipped or repeated.
- **Very old customers with thousands of orders:** paging keeps each response small.
- **Building the index on a live table:** use the database's online index build so writes aren't blocked.

## 5. Define APIs or system interfaces

```
GET /customers/me/orders?before=<cursor>&limit=20
200 OK
{ "orders": [ { "id": 99121, "createdAt": "2026-12-10T18:20:00Z", "status": "shipped", "total": 42.50 } ],
  "nextCursor": "2026-12-10T18:20:00Z_99121" }
```

The cursor combines `created_at` and `id`, so two orders created in the same second still page correctly. The customer id comes from the signed-in session, never from the URL, so one customer can't read another's orders. Errors: `401` not signed in.

## 6. Define the data model

```
orders(
  id           bigint PRIMARY KEY,
  customer_id  bigint NOT NULL,
  created_at   timestamp NOT NULL,
  status       varchar(20),
  total        numeric(10,2)
)
INDEX orders_customer_created ON orders (customer_id, created_at DESC, id DESC)
```

**Access patterns**

- "My orders": `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20` (600 reads/s), served by the new index.
- A new order: one `INSERT` (60 writes/s); the database also adds an entry to the index.

An *index* is a sorted copy of some columns that points to the rows, like the index at the back of a book. This one is sorted by customer, then by date (newest first), so the database jumps straight to one customer's newest order and reads the next 20 entries: no scan, no sort.

**Why this column order:** the column you filter by exactly (`customer_id`) comes first; the column you sort by (`created_at`) comes next. The reverse order, `(created_at, customer_id)`, couldn't jump to one customer.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Client** (the customer's browser or app): asks for "my orders".
- **Load balancer:** spreads requests over the two app servers.
- **App servers × 2:** run the orders query; unchanged by this fix.
- **SQL database (now with the index):** finds one customer's newest 20 orders directly instead of reading the whole table. This setting is the whole fix: 400% busy becomes 26%.

The architecture doesn't change. One database setting does: the database now has the index (the canvas's **indexed** setting).

**Read flow**

1. The browser asks for "my orders".
2. The load balancer forwards it to one of two app servers.
3. The app server runs `SELECT id, created_at, status, total FROM orders WHERE customer_id = :me AND (created_at, id) < (:cursor) ORDER BY created_at DESC, id DESC LIMIT 20`.
4. The database walks the index: about 20 entries, about 10 ms.

**Write flow**

1. Checkout inserts one row into `orders`.
2. The database also inserts one entry into the index (a small extra cost).

## 8. Deep-dive into the hardest parts

**How to find a missing index**

1. Look at the analysis or monitoring: one block (the database) is overloaded while others are idle.
2. List the slowest queries (most databases have a "slow query log").
3. Run `EXPLAIN` on the slow query. A *sequential scan* (or "full table scan") on a large table, with a filter on `customer_id`, means there's no usable index.
4. Add the index, then check `EXPLAIN` again: it should show an *index scan*.

On a big production table, create the index without locking writes (for example `CREATE INDEX CONCURRENTLY` in PostgreSQL). Building it takes longer but checkout keeps working.

**What an index costs**

- **Writes:** every insert or update of the indexed columns also updates the index. At 60 writes/s this is negligible.
- **Storage:** the index takes disk space, roughly the size of the indexed columns for every row.
- **Rule of thumb:** index the columns you filter, join and sort by in frequent queries; don't index every column "just in case".

**Alternatives considered**

- *Read replicas:* each replica would also scan (150 reads/s each), so 600 reads/s would need 4 or more replicas: 4× the cost to hide a missing index.
- *A cache:* would help repeat views, but every cache miss still scans. It treats the symptom, not the cause.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- Slightly slower writes and more storage, for reads that are 20× cheaper. Clearly worth it here.
- No new machines or moving parts.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Index build locks the table (if done wrongly) | Checkout stalls | Build it concurrently; schedule it at a quiet time. |
| A future query filters on a different column | Slow again | Watch the slow query log; add indexes for new access patterns. |
| Database down | Order page fails | Not addressed here (single database; no availability target). Next step: a replica with failover. |

**Single point of failure:** the database is still one copy. The question doesn't set an availability target, so we accept that and list it as the next improvement.

**Availability:** the question sets no availability target. The load balancer and two app servers are fine; the single database is still a single point of failure (about 99.9% on its own). We accept it for this fix and name it as the next improvement: a replica with automatic failover.

**Security, privacy and abuse protections**

- **Customers see only their own orders:** the query always filters by the signed-in customer's id, never by an id from the URL alone.
- **Order ids in URLs** are not enough to view an order; ownership is checked (404 otherwise).
- **Parameterized queries** and rate limits on the orders API.

## 10. Cover operations and validate the design

**What to watch**

- Database CPU and the slow query log (alert on any query over 100 ms).
- Rows read per query compared with rows returned (a big gap means a missing or wrong index).
- p99 latency of the orders endpoint.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Customer's orders, newest first | Index `(customer_id, created_at DESC, id DESC)` with cursor paging. |
| Create orders | Plain insert (plus one index entry). |
| 600 reads/s, 60 writes/s | Database 26% busy (was 400%). |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms (was 200 ms or failing). |
| No new hardware | Only an index was added. |

**Summary:** the database wasn't too small; it was reading the whole table for every page. One composite index turns a 400%-overloaded database into a 26%-busy one.

**Next improvement:** give the database a replica with automatic failover for availability, and keep reviewing slow queries as new features add new access patterns.

**Limitations:** the fix speeds up this query only; other slow queries need their own indexes, and every index slightly slows writes.

**If requirements grow:** read replicas for the order history, archiving very old orders, and monitoring slow queries so missing indexes are found early.
