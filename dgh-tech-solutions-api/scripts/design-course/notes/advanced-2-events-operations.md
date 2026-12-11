## Events, reliability, security and operations

This note covers questions 11 to 30: event-driven systems, then what it takes to run a system in production: availability targets, failover, disaster recovery, observability, safe deployments, security and cost.

## Ordering

Queues and streams keep order only **within a partition**. One global order means one partition and one consumer, which can't scale. Usually you need order **per key**: all events for one order, account or user in order, different keys in parallel.

Set the queue's ordering to "In order per key" with the right **ordering key** (order_id, account_id). Consumers should still check sequence numbers or versions and ignore events older than what they've already applied, because redelivery after a crash can replay a few.

## Exactly-once effects

Exactly-once **delivery** over a network is impossible: an acknowledgement can always be lost. What you can build is an exactly-once **effect**: at-least-once delivery plus idempotent processing.

- Record each processed message id with a UNIQUE constraint, in the same transaction as the change. A duplicate fails the insert and is skipped.
- Pass the message id as the **idempotency key** to external services.
- Make updates conditional on versions ("apply only if the stored version is 6").

## The transactional outbox

"Save to the database, then publish an event" breaks when the process dies between the two steps. The **outbox** pattern fixes it:

```figure sd-outbox
```

In one transaction, write the change and an outbox row describing the event. A relay (change data capture on the database log, or a poller) publishes outbox rows to the queue. Both happen or neither; the relay may publish twice, so consumers dedupe. On the canvas, a connection from a database to a queue is exactly this change feed.

**Change data capture** also keeps search indexes, caches and warehouses in sync with the database without dual writes.

## Sagas

A transaction across several services or shards can't use one database transaction. A **saga** is a sequence of local steps, each with a **compensation** that undoes it.

```figure sd-saga
```

- **Orchestration**: one coordinator (workers reading from a queue) calls each step and stores the saga's state. Easy to follow and monitor.
- **Choreography**: each service reacts to the previous one's event. Fewer moving parts, harder to see the whole flow.

Every step and compensation must be idempotent, and a saga stuck after repeated failures goes to a dead-letter queue for a person to resolve.

## Event logs and replay

Streams such as Kafka keep events for a **retention** period. Long retention plus an archive in object storage lets you **replay** history: rebuild a corrupted view, backfill a new feature, or recover from a consumer bug. Projections must be deterministic and idempotent for replay to be safe.

When consumers fall behind, compute the drain rate you need: new messages per second + backlog ÷ time allowed. Check that downstream systems can take the faster rate before you add workers.

## Availability targets and error budgets

An **SLO** is a target such as "99.95% of requests succeed in a month". The **error budget** is the rest: 0.05%, about 22 minutes a month. While budget remains, ship features; when it's spent, focus on reliability.

Availability multiplies along a path, so long chains of services eat the budget fast. Remove single points of failure at every layer, spread copies across zones, and remember that one region with a load balancer and a failover database tops out around 99.98% on the canvas. **99.99% needs two regions**, with data replicated between them and health-checked routing.

**Graceful degradation**: decide which features are essential. Optional ones (recommendations, reviews) get timeouts, circuit breakers and fallbacks; essential ones (payment) fail honestly instead of pretending.

**Bulkheads**: isolate dependencies so one slow provider can't use up all your workers or connections. Give each provider its own queue and worker pool.

## Disaster recovery

Two numbers define the plan: **RPO**, how much data you can afford to lose, and **RTO**, how long you can be down.

- **Continuous backups** (point-in-time recovery) undo mistakes like a DELETE without a WHERE clause. Replicas don't help there: they copy the mistake instantly.
- A **standby in another region** survives losing a whole region.
- **Versioning** on object storage protects files from deletion and overwrites.
- **Restore drills**: a backup you have never restored isn't a backup.

## Observability

In a system of many services, you need **distributed tracing**: a trace id created at the edge and passed along every call and queue message, with a span per hop. Traces show which hop is slow; logs carry the trace id; metrics drive dashboards and alerts. Connect every service to monitoring, sample traces to control cost (keep all errors and slow requests), and alert on SLO burn rate rather than on raw resource use.

## Safe deployments

Most outages start with a change. Reduce the blast radius:

- **Canary**: release to a small share of servers, compare errors and latency, then promote in steps or roll back automatically.
- **Blue-green**: run the new version alongside the old and switch traffic at once; rollback is instant.
- **Feature flags** separate deploying code from releasing features.
- Database changes are **expand-then-contract**: add first, migrate, remove later, so old and new code both work.

## Security

- **Authentication at the edge**: an API gateway validates tokens on every request; services trust its verified claims.
- **Authorisation** per action and per tenant, from an auth service.
- **Tenant isolation**: the tenant id comes from the verified token, never the request body. Row-level security makes the database enforce it; schema- or database-per-tenant gives stronger isolation at higher cost.
- **Secrets** live in a secrets manager, fetched at runtime with the service's identity, rotated regularly with two valid credentials during the switch, and never in code or config files.
- **Data residency**: some data must stay in a region. Give those users a stack in that region, and check logs, analytics and third-party processors too.

## Cost

Over-provisioning is a design problem too. Aim for 40 to 80% utilisation on compute (headroom for failures and spikes without paying for idle machines), size caches and replicas from the numbers, autoscale for daily peaks, and choose storage tiers by access pattern. State the trade-off: lower cost usually means less headroom.

## Common mistakes

- Expecting a queue to deliver exactly once.
- Publishing events and writing the database separately (dual writes).
- Distributed transactions with no compensations.
- Retention shorter than your slowest incident response.
- Promising 99.99% from one region.
- Replicas instead of backups, and backups never restored.
- Tenant id taken from the request; secrets in the repository.
- All-at-once deployments with no automatic rollback.
