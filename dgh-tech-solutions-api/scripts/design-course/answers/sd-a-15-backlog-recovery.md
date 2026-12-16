# Recovering from a huge backlog: model answer

## 1. Clarify the problem and scope

**What we are designing:** a recovery plan, and the capacity behind it, for a queue that has fallen far behind. A bad deploy stopped the consumers for 5 hours. 36 million messages are waiting, 2,000 more arrive every second, and the business wants the backlog cleared within an hour.

**Users and main use cases**

- Producers keep sending messages (2,000/s) during the recovery.
- Workers process messages and write results to a NoSQL store.
- The on-call team runs the recovery and watches it.

**Facts from the question:** 36 million messages waiting, 2,000 new messages/s, clear within an hour, p99 of 100 ms or less for accepting a message.

**Assumptions**

- Each worker handles about 100 messages/s *(the canvas setting for this question)*.
- Messages are independent: their order matters only per key, if at all *(assumption)*.
- Some messages are notifications that are useless after a few hours *(assumption)*.

**Out of scope:** finding the bug in the deploy (already rolled back).

## 2. Define requirements

**Functional requirements**

1. Keep accepting new messages throughout.
2. Process the 36 million waiting messages within an hour.
3. Skip messages that are no longer useful (expired notifications).
4. Don't overload the systems the workers write to.

**Non-functional requirements**

- **Scale:** 2,000 new messages/s, plus 10,000/s of backlog *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept a message *(from the question)*. Processing delay for old messages is, by definition, already hours.
- **Durability:** no message lost; retention must cover the outage *(assumption)*.
- **Availability:** the producer side keeps working while consumers catch up *(from the scenario)*.
- **Cost:** the extra workers run only for the recovery hour, then scale back *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Drain rate needed | 2,000 + 36,000,000 ÷ 3,600 s | **12,000/s** | Six times normal. |
| Workers | 12,000 ÷ 100 per worker | **120** | Normally about 20 are enough (16.7% busy at 120). |
| Queue partitions | 12,000 ÷ 5,000 per partition | 3 at 80% | **Four** partitions (20,000/s) so 120 workers can read in parallel. |
| Store during the drain | 12,000 writes × 3 copies ÷ (6 nodes × 10,000) | **60%** | With the original 2 nodes it would be 180%: overloaded. Scale the store **first**. |
| Store normally | 2,000 × 3 ÷ 60,000 | 10% | Scale back after the recovery. |
| App servers | 2,000 ÷ (3 × 1,000) | 67% | Unaffected by the drain. |

Capacities are the canvas's teaching numbers (queue partition 5,000/s, NoSQL node 10,000/s, app server 1,000/s).

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept a message | LB 2 + app 20 + enqueue 5 | 27 ms, under 100 ms |

**What this tells us:** clearing 36 million messages in an hour while 2,000 more arrive every second needs a drain rate of 12,000/s, six times normal. That means 120 workers and four partitions, but the store is the trap: with its original 2 nodes it would run at 180%, so it must be scaled to 6 nodes (60%) before the workers. Accepting new messages is unaffected (27 ms).

## 4. Identify the main flows

1. **New message.** A producer sends it; the app puts it on the queue (partitioned by key) and returns 202. This keeps working throughout.
2. **Drain.** 120 workers read the four partitions oldest-first; for each message they check whether it is still useful, then process it and write the result to the store.
3. **Skip expired messages.** A notification older than its useful life (for example "your driver is arriving" from 4 hours ago) is acknowledged without sending.
4. **Scale back.** When the queue's oldest message is only seconds old, workers return to their normal count.

**Edge cases**

- **Downstream starts failing under 6× load:** workers slow down (rate-limit the drain) instead of retrying harder.
- **Messages processed twice** (a worker restart during the drain): processing must be idempotent; the store write is an upsert by message id.
- **Order per key:** if it matters, a key stays in one partition, and its lane processes it in order.
- **The queue's retention is close to expiring the oldest messages:** drain the oldest first, and extend retention immediately if possible.

## 5. Define APIs or system interfaces

```
POST /events                        (unchanged for producers)
{ "eventId": "e-1", "type": "notification", "key": "user-77", "createdAt": "…", "expiresAt": "…" }
202 Accepted

Operator commands during recovery:
scale workers --group=processor --count=120
set drain-rate --group=processor --max=12000/s       (a throttle the workers respect)
show lag --group=processor                            (messages behind, age of the oldest)
```

`expiresAt` lets workers skip messages that no longer matter.

## 6. Define the data model

**Queue topic:** 4 partitions, key = the message key, retention at least 3 days (well above the worst outage).

**Store (NoSQL):** `partition key: message key`, `item: { lastEventId, state, updatedAt }`. Writes are upserts that ignore an event id already applied, so reprocessing is harmless.

**Access patterns**

- Accept: append the message to the queue with its key.
- Drain: read partitions oldest first; skip messages whose type has expired; otherwise upsert `{lastEventId, state}` by message key, ignoring an event id already applied.
- Throttle: a shared drain-rate limit that operators can lower if a downstream system struggles.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 3:** keep accepting messages during the recovery.
- **Queue (4 partitions):** holds the backlog (retention at least 3 days) and lets 120 consumers read in parallel.
- **Workers (20 normally, 120 during the drain):** process messages with idempotent upserts, under a drain-rate limit.
- **NoSQL store (2 nodes normally, 6 during the drain):** the state each message updates; scaled first.

**Steady state:** Client → LB → App → **Queue** → Workers → **NoSQL store**.

**Recovery plan, in order:**

1. **Scale the store first** (2 → 6 nodes), so it can take 12,000 writes/s.
2. **Add partitions** if needed (four), so 120 consumers can read in parallel.
3. **Scale workers** to 120, with a drain-rate limit you can lower if downstream struggles.
4. **Skip expired messages;** process the rest oldest-first.
5. **Watch** the oldest message's age fall to seconds, then scale workers and store back down.

## 8. Deep-dive into the hardest parts

**Who else feels 6× traffic?** The workers' writes go to the store, but processing may also call other systems: email or push providers, other services' APIs. Each has its own limit. Before scaling workers, list every downstream call and its capacity. Where one can't take 12,000/s (for example an email provider allowing 3,000/s), either drain those message types more slowly (a separate consumer group with its own rate) or skip them if they have expired. Draining fast into a system that then falls over turns one incident into two.

**Drop or process old messages?** Classify by type:

- **Still valuable** (payments, orders, data updates): process all of them, oldest first.
- **Time-sensitive and now useless** ("your food is arriving", one-time codes): skip once past `expiresAt`. Sending them late is worse than not sending.
- **Superseded** (several updates to the same object): only the latest matters; workers can skip older ones for the same key.

**Prevention:** alert on **queue age** (the oldest unprocessed message), not just depth: 36 million is normal for some topics and terrible for others, but "oldest message is 10 minutes old" is always clear. Keep retention far above the worst outage, and use deploy canaries for consumers too.

**Alternative considered:** keep the normal 20 workers and let the backlog drain by itself. With 20 workers draining at roughly their normal spare capacity, it would take days, and the oldest messages could pass their retention and be lost.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Scaling everything 6× for an hour:** clears the backlog fast, but costs money and risks downstream overload; a throttle keeps control.
- **Skipping expired messages:** faster recovery and fewer confusing notifications, but needs a clear rule per message type.
- **Oldest-first:** fair, but the newest messages wait longest during the drain. For user-facing types, a separate "live" consumer can handle new messages while others drain the backlog.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Store overloaded during drain | Slow processing, errors | Lower the drain rate; add nodes. |
| Worker crashes | Nothing | Messages redelivered; upserts are idempotent. |
| Downstream provider rate-limits | Some messages delayed | Separate consumer with a lower rate. |
| Retention expiring | Oldest messages could be lost | Extend retention; drain oldest first. |

**Availability:** no availability number is given; the requirement is that producers keep working while consumers catch up, and they do: accepting a message only needs the app servers and the queue. The risks during the drain are overload (store, downstream providers) and retention running out, which the order of the plan and the throttle address.

**Security, privacy and abuse protections**

- **Operator commands** (scale, throttle, skip) require on-call permissions and are logged.
- **Skipping rules are reviewed,** so recovery can't be used to drop messages that matter (payments, audit events).
- **Messages keep their access rules** while waiting; long retention doesn't widen who can read them.

## 10. Cover operations and validate the design

**What to watch**

- Age of the oldest message, and messages behind per partition.
- Drain rate.
- Store load (60% during the drain) and downstream error rates.
- Skipped messages by type.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Keep accepting messages | App → queue path untouched (27 ms). |
| Clear 36 million in an hour | 120 workers × 100 = 12,000/s; 4 partitions. |
| Skip useless messages | `expiresAt` check in workers. |
| Don't overload downstream | Store scaled to 6 nodes first (60%); drain throttle. |
| p99 ≤ 100 ms | Canvas estimate: 27 ms. |

**Summary:** compute the drain rate (12,000/s), scale the store before the workers, add partitions and workers, skip what has expired, throttle to what downstream can take, and alert on queue age so it is caught in minutes next time.

**Next improvement:** a separate "live" consumer group for user-facing message types, so new messages are handled in seconds while the backlog drains, and an alert on queue age wired to automatic consumer rollback.

**Limitations:** the drain still takes an hour; message types with slow downstreams drain more slowly; recovery needs a person to run it.

**If requirements grow:** autoscale workers on queue age, keep separate consumer groups per message type with their own rates, and rehearse the recovery as a runbook.
