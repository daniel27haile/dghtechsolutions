# Never lose an event: the outbox: model answer

## 1. Clarify the problem and scope

**What we are designing:** how the order service saves an order and announces it ("order placed") so that the two always agree. Today it saves, then publishes. A crash between the two leaves an order with no email or shipment; a failed save after a successful publish ships an order that doesn't exist.

**Users and main use cases**

- Customers place and view orders.
- Downstream consumers (email, shipping) react to "order placed".

**Facts from the question:** 2,000 reads/s, 500 writes/s, p99 of 100 ms or less.

**Assumptions**

- Every order produces exactly one "order placed" event *(assumption)*.
- Events are about 1 kB *(assumption)*.
- The email provider accepts idempotency keys *(assumption)*.

**Out of scope:** what the consumers do after the email (shipping is a separate consumer on the same queue).

## 2. Define requirements

**Functional requirements**

1. Place an order and record its event in one step.
2. Publish every recorded event to the queue, even after crashes.
3. Consumers handle each event once in effect.
4. View orders.

**Non-functional requirements**

- **Scale:** 2,000 reads/s and 500 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Consistency:** an event exists if and only if its order exists *(from the scenario)*.
- **Durability:** no committed event is ever lost *(from the scenario)*.
- **Availability:** the database is the system's heart; it should fail over *(assumption; the graded design leaves it without failover, see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Database | 2,000 reads ÷ (3 copies × 3,000) + 500 writes ÷ 1,000 | 22% + 50% = 72% | Fine. The outbox row is written in the same transaction, counted as one write here. |
| App servers | 2,500 ÷ (3 × 1,000) | 83% (busy) | Three, as graded; four (62.5%) recommended. |
| Queue | 500 ÷ 5,000 | 10% | One partition. |
| Workers | 500 ÷ (12 × 50 jobs/s) | 83% (busy) | Fourteen workers would give about 71%. |
| Outbox rows | 500 × 86,400 | 43 million a day | Delete published rows after a day. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Place or read an order | LB 2 + app 20 × 2 (busy) + SQL 10 | 52 ms, under 100 ms |
| With four app servers | 2 + 20 + 10 | 32 ms |

Publishing happens after the commit, off the user's path.

**What this tells us:** the load is moderate (database 72%, queue 10%), so the problem is correctness, not capacity: two systems with no shared transaction can always disagree. Writing the outbox row in the same transaction adds almost nothing, because it is one more insert in a write that already happens. The app servers and workers are the busy parts at about 83%; a fourth app server brings an order from 52 ms to 32 ms.

## 4. Identify the main flows

1. **Place an order.** The app inserts the order and an outbox row in one transaction and responds.
2. **Publish.** The relay reads new outbox rows (from the log or by polling) and publishes them to the queue.
3. **Consume.** Workers take "order placed" events and send the email with the event id as idempotency key.

**Edge cases**

- **App crashes mid-transaction:** nothing is committed, so no order and no event.
- **Relay publishes and crashes before marking:** the event is published again; consumers ignore the duplicate.
- **Queue down:** events wait in the outbox.
- **Customer retries "Place order":** the client's idempotency key returns the same order.

## 5. Define APIs or system interfaces

```
POST /orders
Idempotency-Key: 4d1c…                      (the client's key, so a retried click doesn't create two orders)
{ "items": [ { "sku": "A1", "qty": 2 } ], "addressId": 77 }
201 { "orderId": "o-9012", "status": "placed" }
409 key reused with a different body

GET /orders/o-9012   → 200 { … }  |  404

Event on the queue:
{ "eventId": "ev-55a…", "type": "order.placed", "orderId": "o-9012", "occurredAt": "…" }
```

## 6. Define the data model

```sql
orders (id PK, customer_id, total_cents, status, created_at)

outbox (
  event_id     uuid PRIMARY KEY,
  aggregate_id text NOT NULL,            -- the order id
  type         text NOT NULL,
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL,
  published_at timestamptz                -- null until the relay has published it (polling variant)
)
```

**Access patterns**

- Place an order: `INSERT INTO orders` and `INSERT INTO outbox` in one transaction.
- Relay (CDC variant): read new outbox inserts from the database log in commit order and publish each to the queue.
- Relay (polling variant): `outbox WHERE published_at IS NULL ORDER BY created_at LIMIT 500`, publish, then set `published_at`.
- Clean-up: delete outbox rows published more than a day ago.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 3:** place orders; they write to the database only and never to the queue (a fourth server is recommended).
- **SQL database:** orders and the outbox table, committed together.
- **Relay (CDC on the database log):** moves committed outbox rows to the queue.
- **Queue:** delivers "order placed" events to consumers, at least once.
- **Workers × 12:** send emails and start shipments, using `event_id` as the idempotency key.

**Place an order (one transaction):**

```sql
BEGIN;
  INSERT INTO orders (...) VALUES (...);
  INSERT INTO outbox (event_id, aggregate_id, type, payload) VALUES (...);
COMMIT;
```

Both rows commit, or neither does. The app never talks to the queue.

**Order flow**

1. The app inserts the order and its outbox row in one transaction (above) and responds, about 52 ms.
2. The relay sees the committed outbox row in the database log and publishes it to the queue.
3. A worker takes the event and calls the email provider with `Idempotency-Key: event_id`.
4. If the relay publishes twice, the idempotency key turns the second call into a no-op.

## 8. Deep-dive into the hardest parts

**Why "save, then publish" is unsafe even with retries.** The two operations go to two different systems, with no shared transaction:

- Save succeeds, the process crashes before publishing: retries never run, because the process is gone. The event is lost.
- Publish first, then the save fails (constraint, timeout): the event is out and can't be taken back. A ghost order ships.

Retries fix temporary errors, not a crash between two systems. The outbox turns two writes into one database transaction, and publishing becomes a separate step that can be retried until it succeeds.

**Polling the outbox vs reading the database log (CDC).**

| | Polling | Log (CDC) |
| --- | --- | --- |
| How | Every 100 ms: `SELECT … WHERE published_at IS NULL ORDER BY created_at LIMIT 500`, publish, then mark | A connector tails the log and publishes each outbox insert |
| Delay | Up to the poll interval | Milliseconds |
| Load on the database | Queries all the time | Reads the log only |
| Operating | Simple, any database | Needs a CDC tool and log access |

Either way the relay can publish a row, crash before marking it, and publish it again. That's **at least once**, so consumers must ignore duplicates: the email provider's idempotency key (or a processed-events table) makes the second delivery harmless.

**Alternative considered:** a distributed transaction (two-phase commit) across the database and the queue. It makes the two agree, but few queues support it, it adds a coordinator that can block both systems when it fails, and it slows every order.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Outbox:** exact agreement between order and event, but the event is published a little after the commit (milliseconds to the poll interval).
- **At-least-once publishing:** simple and safe, but every consumer must be idempotent.
- **Database with no failover (as graded):** it is a single point of failure. Writes availability is about 99.89% on the canvas; turning on failover is the first improvement.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| App crashes mid-transaction | The order fails; customer retries | Rollback: no order, no event. |
| Relay crashes | Emails delayed | It restarts from its last log position or unpublished rows. |
| Relay publishes twice | One email | Idempotency key on the email call. |
| Queue unavailable | Emails delayed; ordering unaffected | Events wait in the outbox. |
| Database primary down | Ordering stops | Today: restore. With failover: about 30 s. |

**Availability:** the question sets no availability target. The queue being down doesn't stop orders, because events wait in the outbox. The database is the single point of failure: as graded it has no failover, so write availability is about 99.89% on the canvas. Turning on failover is the first improvement.

**Security, privacy and abuse protections**

- **Events carry ids, not full personal data;** consumers fetch details they are allowed to see.
- **The relay has narrow permissions** (read outbox, publish to one topic).
- **Outbox rows are deleted** after publishing plus a day.

## 10. Cover operations and validate the design

**What to watch**

- Outbox lag (age of the oldest unpublished event) and outbox table size.
- Duplicates skipped by consumers and queue age.
- Worker load (83%), app load (83%) and database load (72%).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Order and event in one step | Same transaction: `orders` + `outbox`. |
| Every event published | Relay from the database to the queue, retried until done. |
| Effect once | `event_id` as the idempotency key on Worker → Email provider. |
| 2,000 reads/s, 500 writes/s | Database 72%, queue 10%, app 83%, workers 83%. |
| p99 ≤ 100 ms | Canvas estimate: 52 ms (32 ms with four app servers). |

**Summary:** don't publish from the app. Write the event to an outbox table in the same transaction as the order, let a relay move it from the database to the queue, and make consumers idempotent because the relay may publish twice.

**Next improvement:** database failover, a fourth app server and two more workers to bring every block below 80%.

**Limitations:** events arrive milliseconds after the commit, not instantly.

**If requirements grow:** CDC-based relay for all services, more partitions, and database failover.
