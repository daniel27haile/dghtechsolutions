# Processing order events in order: model answer

## 1. Clarify the problem and scope

**What we are designing:** the pipeline that applies order status events (created, paid, shipped, delivered) to the orders store. Today consumers work in parallel with no ordering, so "shipped" is sometimes applied before "paid" and the order ends in the wrong state.

**Users and main use cases**

- Services publish status events for orders.
- Customers and support staff read an order's current status.

**Facts from the question:** 10,000 events (writes)/s, 2,000 reads/s, p99 of 100 ms or less.

**Assumptions**

- Each event carries `order_id`, a `seq` number per order (1, 2, 3 …) and the new status *(assumption)*.
- One order produces only a handful of events over hours, so no single order is "hot" *(assumption)*.
- Events are about 300 bytes *(assumption)*.

**Out of scope:** ordering across different orders (not needed: the status of one order doesn't depend on another).

## 2. Define requirements

**Functional requirements**

1. Accept order events.
2. Apply the events of one order in the order they happened.
3. Process different orders in parallel.
4. Read an order's current status.

**Non-functional requirements**

- **Scale:** 10,000 events/s and 2,000 reads/s *(from the question)*.
- **Latency:** p99 of 100 ms or less for accepting an event and for reading a status *(from the question)*.
- **Ordering:** per order, not global *(from the task)*.
- **Durability:** an accepted event is never lost; the queue keeps it until processed *(assumption)*.
- **Availability:** a worker crash delays processing but loses nothing *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Queue partitions | 10,000 ÷ 5,000 per partition | 2 at 100% | Three partitions: 66.7%, room to grow. |
| Workers | 10,000 ÷ (25 × 500 jobs/s) | 80% | 25 workers drain 12,500/s, faster than events arrive. |
| Orders store | (2,000 reads + 10,000 writes × 3 copies) ÷ (4 nodes × 10,000) | 80% | At the edge; a fifth node gives 64%. |
| App servers | 12,000 ÷ (15 × 1,000) | 80% | Fifteen, as graded. |
| Events per day | 10,000 × 86,400 | ≈ 860 million (≈ 260 GB) | Keep a few days in the queue for replay. |

Capacities are the canvas's teaching numbers (queue partition 5,000/s, NoSQL node 10,000/s, app server 1,000/s; 500 jobs/s per worker is this design's setting).

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Publish an event | LB 2 + app 20 + enqueue 5 | 27 ms, under 100 ms |
| Read a status | LB 2 + app 20 + NoSQL 5 | 27 ms, under 100 ms |

Processing time (queue to store) is asynchronous and not on the user's path.

**What this tells us:** 10,000 events a second can't go through one ordered stream (one partition handles 5,000), so ordering must be per order, not global. Three partitions keyed by `order_id` run at about 67%, and 25 workers at 80% drain events faster than they arrive. The orders store is the busiest part at 80%; a fifth node would bring it to 64%.

## 4. Identify the main flows

1. **Publish an event.** A service sends an order event; the app puts it on the queue keyed by `order_id` and returns 202.
2. **Process in order.** The partition's consumer gives events of the same order to the same lane, one after another; the worker checks the sequence number and updates the order.
3. **Read an order's status** from the orders store.

**Edge cases**

- **Redelivery after a crash:** events with a sequence at or below the stored one are skipped.
- **An event arrives before its predecessor:** it waits and is retried until the gap is filled.
- **Unknown order:** the "created" event creates it; any other first event waits for "created".
- **One very busy order:** limited to one lane, which is fine for orders.

## 5. Define APIs or system interfaces

```
POST /order-events
{ "eventId": "e-91f2", "orderId": "o-5512", "seq": 3, "type": "shipped", "at": "2026-12-11T10:04:00Z" }
202 Accepted      (queued; processed in the background)
400 missing orderId or seq

GET /orders/o-5512
200 { "orderId": "o-5512", "status": "shipped", "lastSeq": 3 }
404 unknown order
```

The app publishes to the queue with **key = orderId**, which decides the partition.

## 6. Define the data model

**Queue topic `order-events`:** 3 partitions, key `order_id`, retention 3 days *(assumption)*.

**Orders store (NoSQL):**

```
partition key: order_id
fields:        status, last_seq, updated_at, history: [ { seq, type, at } ]
```

`last_seq` is how a worker knows whether an event is new, a duplicate, or arrives early.

**Access patterns**

- Publish: append the event to `order-events` with key `order_id` (so all its events land on one partition, in order).
- Apply: `UPDATE order SET status, last_seq = seq WHERE order_id = ? AND last_seq = seq - 1`; a lower `seq` is a duplicate (skip), a higher one is early (retry later).
- Read status: `order_id` lookup in the orders store.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 15:** accept events and serve status reads.
- **Queue (3 partitions, keyed by `order_id`):** keeps each order's events together and in order; retains them 3 days for replay.
- **Workers × 25:** each partition's consumer hands events to lanes by `hash(order_id)`, so one order is processed in sequence while different orders run in parallel.
- **Orders store (NoSQL, 3 copies):** status, `last_seq` and history per order.

**Publish flow**

1. A service sends the event; the app appends it to the queue with key `order_id`.
2. The app returns `202` once the queue has it, about 27 ms.

**Process flow**

1. The partition's consumer reads events in order and passes each to lane `hash(order_id) mod lanes`.
2. The lane applies the event with a conditional write on `last_seq`.
3. Duplicates are skipped; an event that arrives early waits and retries.
4. The consumer commits its offset once all earlier events in the partition are done.

## 8. Deep-dive into the hardest parts

**Why per-key ordering scales and one global order doesn't.** A single global order means one partition read by one consumer, so the whole system runs at the speed of one machine (here 5,000/s per partition, below the 10,000 needed). Ordering per order only requires that events with the same key stay together. The hash of `order_id` spreads orders over partitions, and each partition is ordered, so we can add partitions and consumers as traffic grows.

**Parallel inside a partition, still ordered per key.** 25 workers on 3 partitions: each partition's consumer keeps a small set of lanes (threads), and an event goes to lane `hash(order_id) mod lanes`. One order's events are processed one after another in one lane; different orders run in parallel. The consumer commits its partition offset only up to the oldest event that every lane has finished. (The simpler alternative is more partitions, for example 24, with one consumer each.)

**A consumer crashes mid-partition.** The queue redelivers from the last committed offset, so some events are processed again, in the same order. That's safe because each write is conditional:

```
apply event (orderId, seq):
  if seq <= last_seq           → duplicate, skip
  if seq == last_seq + 1       → apply, set last_seq = seq
  if seq >  last_seq + 1       → an earlier event is missing: retry later (or park it)
```

The store does the check and the write atomically (a conditional update on `last_seq`), so two workers can never both apply the same step.

**Alternatives:** status transitions that ignore order (a state machine that refuses "shipped" before "paid") help, but they reject valid late events instead of waiting for them. A sequence check is the general fix.

**Alternative considered:** a state machine that rejects impossible transitions ("shipped" before "paid"). It stops the wrong final state, but it throws away a valid event that merely arrived early, so the order gets stuck instead of corrupted. A sequence check waits for the missing step instead.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Key by order_id:** parallel and ordered, but a very busy single key would be limited to one lane (not a problem for orders).
- **Lanes inside a partition:** fewer partitions to manage, but offset commits are more complex than one-consumer-per-partition.
- **Asynchronous processing:** fast publish, but a status read can lag the event by a moment.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Worker crash | Status updates pause briefly | Redelivery from the last offset; `last_seq` skips duplicates. |
| Event arrives before its predecessor (publisher retry) | Status waits for the missing step | Retry with backoff; alert if a gap stays open. |
| Queue partition leader fails | Short pause | Queue fails over to a replica. |
| Orders store node down | Nothing | Three copies. |
| Backlog builds | Statuses lag | Add workers (drain 12,500/s); alert on queue age. |

**Availability:** no availability number is given; the requirement is that a crash delays work without losing it. The queue keeps every event until it is committed, a crashed worker's events are redelivered, and the conditional writes make redelivery safe. The queue and the store both keep replicas, so there is no single point of failure.

**Security, privacy and abuse protections**

- **Only internal services** can publish events (authenticated producers per topic).
- **Validate every event** (allowed status transitions) so a bad producer can't corrupt orders.
- **Events contain order ids and statuses only,** no payment details.

## 10. Cover operations and validate the design

**What to watch**

- Consumer lag per partition (events and seconds).
- Gaps waiting for an earlier `seq`, and duplicates skipped.
- Store load (80%) and worker utilisation (80%).
- p99 for publish and read.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Accept events | App → queue, 202. |
| In order per order | Partition key `order_id`; lane by hash; `last_seq` check. |
| Parallel across orders | 3 partitions, 25 workers. |
| Read status | Key lookup in the orders store. |
| 10,000 events/s | Queue 66.7%, workers 80%, store 80%. |
| p99 ≤ 100 ms | Canvas estimate: 27 ms publish and read. |

**Summary:** order only where it matters: key the queue by `order_id`, keep each order's events in one lane, and make every write check the sequence number so redeliveries and duplicates can't break the order.

**Next improvement:** a fifth store node (64%) and more partitions before traffic grows, so each partition can have its own consumer.

**Limitations:** order holds per order only, not across orders.

**If requirements grow:** more partitions (one consumer each), and a fifth store node.
