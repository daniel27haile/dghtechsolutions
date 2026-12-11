## Queues, workflows and reliability

This note covers questions 11 to 25: background processing at scale, multi-step workflows, feeds and realtime features, then the reliability tools every production system needs.

## Queues in depth

A queue decouples the part that accepts work from the part that does it. That gives you three things: users don't wait for slow work, bursts are absorbed (messages wait instead of failing), and a crashed consumer loses nothing.

Things to decide for every queue:

- **Throughput**: partitions × 5,000 messages/s on the canvas. More partitions also allow more consumers in parallel.
- **Workers**: arrival rate ÷ jobs per second per worker, plus headroom. If the backlog grows, users wait longer and longer.
- **Delivery**: most queues deliver **at least once**. After a crash a message can arrive twice, so processing must be idempotent.
- **Failures**: retry temporary errors with backoff; after a few attempts, move the message to a **dead-letter queue** so it doesn't block the rest, and alert someone.
- **Priorities**: separate queues for urgent and bulk work, so a marketing campaign never delays password-reset emails.

## Workflows

An order, an import or a payment is several steps. Doing them all inside one request makes the request slow and leaves half-finished work when something fails. Instead:

- Save the request with a status (pending) and respond at once (202 Accepted plus an id).
- Run the steps from a queue; each step updates the status.
- Make every step idempotent, so a retry after a crash is harmless.
- Let the user see progress: poll GET /orders/:id, or push an update.
- Plan the failure path: what is undone (release stock, refund) when a later step fails.

**Scheduled jobs** follow the same pattern: a scheduler enqueues due jobs, workers run them and record each run's result. When several scheduler instances run, each job must be claimed atomically, so it runs once.

## Calling other services

Every call to another service can be slow or fail. Four settings on a connection protect you:

```figure sd-retries-breaker
```

- **Timeout**: never wait forever. Set it from the service's normal p99 plus a margin.
- **Retries with exponential backoff and jitter**: retry temporary failures, waiting longer each time, with randomness so retries don't arrive together. Only retry idempotent calls, or send an idempotency key.
- **Circuit breaker**: after repeated failures, stop calling for a while and fail fast. The struggling service gets room to recover and your threads aren't stuck waiting.
- **Fallback**: what the user gets instead: cached data, a default ("popular products"), or a clear "try again later". Optional features can fall back; payments can't pretend to succeed.

Retries are dangerous on their own: three immediate retries to an overloaded service quadruple its traffic. The Analysis shows this as a **retry storm**.

## Feeds

A social feed can be built two ways.

```figure sd-feed-fanout
```

- **Fan-out on read**: when a user opens the app, fetch recent posts from everyone they follow and merge them. Writes are cheap; reads are expensive and slow at scale.
- **Fan-out on write**: when someone posts, workers add the post id to each follower's precomputed feed. Reads become one lookup; writes cost one insert per follower.

Most large systems use a **hybrid**: fan out on write for normal accounts, merge celebrity posts at read time (a post to 50 million followers can't be fanned out quickly), and skip inactive users.

## Realtime features

Chat, live presence and collaborative editing need the server to **push** to clients. A **realtime gateway** keeps WebSocket connections open; on the canvas each instance handles 5,000 messages/s.

- Route by connection: a registry (user → gateway instance) in a cache tells the app where to deliver.
- Store messages partitioned by conversation and sorted by time, so history is one partition read.
- Users who are offline get a push notification through a queue and workers.
- Presence ("Ada is online") lives in a cache with a short TTL, refreshed by heartbeats, so closed tabs disappear on their own.

On the canvas, connect Client → Realtime gateway carrying Writes (sent messages) and Client → Load balancer carrying Reads (history and page loads).

## Database failures

A database primary will fail one day. With a replica and **automatic failover**, a replica is promoted in about 30 seconds. During those seconds:

- Reads can be served from a cache (slightly stale data beats an error page).
- Writes are retried briefly, then shown as "couldn't save, please try again", or queued if that's safe.
- A read-only banner is better than a broken page.

Practise failover regularly; an untested failover is a hope, not a plan.

## Monitoring

You can't fix what you can't see. Collect:

- **Metrics**: the four golden signals per endpoint: latency, traffic, errors and saturation.
- **Logs**: structured, with a request id on every line.
- **Traces**: one request's path through every service, with the time spent in each.

**Alert on symptoms users feel**, such as error rate over 1% or p99 over 500 ms for five minutes, not on every CPU spike. Load balancers use **health checks** to stop sending traffic to instances that fail them.

## Capacity planning

Estimate the peak, not the average: requests per second at peak ÷ capacity per instance, plus 20 to 30% headroom. **Autoscaling** adds instances as traffic rises, but new instances take minutes to start, so scale ahead of known peaks. Databases don't autoscale quickly: protect them with caches and replicas sized for the peak. Load-test at 1.5 times the expected peak.

## Common mistakes

- No dead-letter queue: one bad message retried forever.
- Retries without backoff, or without an idempotency key.
- A timeout longer than the user's patience, or no timeout at all.
- Fan-out on write for accounts with millions of followers.
- Polling the database every second for presence.
- Alerting on causes (CPU) instead of symptoms (errors, latency).
