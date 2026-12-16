# Health checks and monitoring: model answer

## 1. Clarify the problem and scope

**What we are designing:** monitoring for a web service that has none. Outages are reported by customers on social media, and nobody can tell afterwards what went wrong.

**Users and main use cases**

- Customers use the service (and should never be the first to notice problems).
- The on-call engineer is alerted about user-facing problems and can investigate.
- The load balancer stops sending traffic to broken servers automatically.

**Facts from the question:** 1,000 reads/s, 100 writes/s, p99 of 100 ms or less, availability of 99.9% or better.

**Assumptions**

- One on-call engineer at a time, paged by phone *(assumption)*.
- Logs are kept 14 days, metrics 13 months *(assumption)*.

**Out of scope:** distributed tracing across many services (covered in the slow-search exercise), security monitoring.

## 2. Define requirements

**Functional requirements**

1. Collect **metrics** (numbers over time) from the load balancer, app servers and database.
2. Collect **logs** (records of individual events and errors).
3. **Alert** on user-facing symptoms.
4. Remove unhealthy app servers from the load balancer automatically.

**Non-functional requirements**

- **Availability:** at least 99.9% with no single point of failure *(from the question)*.
- **Detection:** know about a user-facing problem within about 5 minutes *(assumption)*.
- **Scale:** 1,000 reads/s and 100 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*; monitoring must not add noticeably to it.
- **Security:** logs never contain passwords, tokens or full card numbers *(assumption)*.
- **Cost:** sample or summarize high-volume data rather than storing everything *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Log lines | 1,100 requests/s × ~2 lines | ≈ 2,200 lines/s ≈ 190 M/day | At ~300 B each ≈ 57 GB/day; keep 14 days ≈ 800 GB. |
| Metrics | ~50 metrics × 5 sources every 10 s | tiny | Cheap to keep for a year. |
| App servers | 1,100 ÷ 2,000 | 55% | Two instances. |
| Database | 1,000 ÷ 6,000 + 100 ÷ 1,000 | 17% + 10% ≈ 27% | Primary + failover replica. |
| Error budget at 99.9% | 43,200 min/month × 0.001 | ≈ 43 min/month | Alerts must fire well within that. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Request | 2 + 20 + 10 | 32 ms, under 100 ms |
| Availability (canvas) | 2 app servers, database with failover | reads ≈ 99.99%, writes ≈ 99.98% |

**What this tells us:** the system itself is lightly loaded (app servers 55%, database 27%), so the gap is visibility, not capacity. At 99.9% the error budget is about 43 minutes a month, which means an outage must page someone within minutes, not wait for customers to post about it. The telemetry is modest (about 57 GB of logs a day) and cheap to keep.

## 4. Identify the main flows

1. **Normal traffic.** Every component reports metrics (requests, errors, latency, saturation) and logs; dashboards show them.
2. **Something breaks.** An alert fires on a user-facing symptom (error rate or p99 above target for 5 minutes) and pages the on-call engineer.
3. **Diagnose.** The engineer follows the dashboards and logs from the symptom to the cause.
4. **Unhealthy server.** The load balancer's health check fails and the server is removed automatically.

**Edge cases**

- **Alert noise:** alerts are on symptoms with a duration, not on every CPU spike, so people trust them.
- **The monitoring system itself fails:** an outside "heartbeat" check alerts if no data arrives.
- **Health check too shallow or too deep:** check the server can serve, but don't fail it because a shared database is slow (that would remove every server).
- **Log volume spikes during an incident:** sampling and rate limits on logs.

## 5. Define APIs or system interfaces

**Health check endpoints on each app server:**

```
GET /health/live    → 200 "ok"                      (the process is running)
GET /health/ready   → 200 { db: "ok" }  or  503     (can serve traffic right now)
```

The load balancer calls `/health/ready` every 5 s; 3 failures in a row remove the server, 2 successes add it back.

**Telemetry:** app servers emit metrics (request count, latency histogram, errors by route) and structured JSON logs with a `requestId`. The load balancer and database send their own metrics and logs to the same monitoring system.

## 6. Define the data model

**Metrics (time series):** `http_requests_total{route, status}`, `http_request_duration_seconds{route}` (histogram, so p50/p95/p99 can be computed), `db_connections_in_use`, `db_replication_lag_seconds`, `lb_healthy_targets`.

**Structured log line:**

```
{ "ts": "2026-12-11T14:03:22.418Z", "level": "error", "requestId": "req-7f3c", "route": "POST /orders",
  "status": 500, "durationMs": 1830, "error": "db timeout", "userId": 81 }
```

Logs are structured (fields, not free text) so they can be searched: "all 500s on `POST /orders` in the last 10 minutes".

**Access patterns**

- Metrics: every 10 s, each layer emits counters and latency histograms, labeled by route and status.
- Logs: one structured JSON line per event with a `requestId`; search by field (`status = 500`, `route = POST /orders`, a time range).
- Alerts: evaluate error rate and p99 per endpoint every minute; page after 5 minutes above the threshold.
- Health: the load balancer calls `/health/ready` every 5 s.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** routes only to app servers that pass `/health/ready`, and reports its own request and error metrics.
- **App servers × 2:** serve requests and emit metrics and structured logs without blocking on them.
- **SQL database (primary + failover replica):** the service's data; sends its connection, latency and replication-lag metrics.
- **Monitoring:** stores metrics and logs, draws dashboards and sends alerts to the on-call engineer.

Client → Load balancer → 2 App servers → SQL database (primary + failover replica). The load balancer, app servers and database all send **telemetry** to **Monitoring**, which stores metrics and logs and sends **alerts**.

**How an incident now goes**

1. The error rate on `POST /orders` jumps; after 5 minutes above threshold the alert pages the on-call engineer.
2. The dashboard shows errors started at 14:02 and database latency spiked at the same time.
3. Logs filtered by `status=500` show "db timeout"; database metrics show connections maxed out.
4. Fix, then a short write-up with the timeline taken from the dashboards.

## 8. Deep-dive into the hardest parts

**Which signals to alert on: the four golden signals.**

| Signal | What it measures | Example alert |
| --- | --- | --- |
| **Latency** | How long requests take (p99, not average) | p99 > 100 ms for 10 minutes |
| **Traffic** | How much demand there is | Requests drop 50% below normal for this time of day (something upstream broke) |
| **Errors** | The share of requests failing | 5xx rate > 1% for 5 minutes |
| **Saturation** | How full the system is | DB connections > 90%; disk > 85% |

Page people on **symptoms users feel** (latency, errors, traffic drops). Send **causes** (high CPU on one server) to a dashboard or a low-priority ticket. A server at 90% CPU that serves users fine shouldn't wake anyone up. Every page should need a human action, otherwise people learn to ignore alerts.

**What the health check should check.**

- `/health/ready` checks what the server needs *right now* to serve: can it get a database connection and run `SELECT 1` within 100 ms? Is it finished starting up?
- Don't make readiness depend on **optional** services (recommendations, email). If those go down, every server would fail its check and the load balancer would remove them all, turning a small outage into a total one.
- Keep it cheap (it runs every 5 s on every server) and separate from **liveness** (is the process alive), which decides restarts.

**Alternative considered:** watch the servers' CPU and memory and alert on those. They are easy to collect, but they describe causes, not what users feel: a database timeout can break every checkout while CPU looks normal, and a busy CPU can be harmless.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Symptom-based alerts:** fewer, more meaningful pages; causes are found on dashboards during investigation.
- **Logging volume:** more detail helps debugging but costs storage. Sample successful requests, keep all errors.
- **Strict health checks:** remove broken servers quickly, but checks that are too strict can remove healthy ones. Use 3 failures before removal.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One app server unhealthy | Nothing | Health check removes it in about 15 s; the other serves at 110% briefly (add a third for headroom). |
| Database primary down | Writes pause ~30 s | Failover; alert fires on errors. |
| Monitoring down | Nothing directly | Alert on "no data" from an independent check; telemetry is sent asynchronously and never blocks requests. |
| Alert noise | On-call ignores pages | Review every page weekly; delete or tune those that weren't actionable. |

**Availability:** two app servers behind health checks and a database with failover give about **99.99% for reads** and **99.98% for writes** on the canvas, above the 99.9% target, with no single point of failure. Monitoring being down does not affect users, and an independent "no data" check catches it.

**Security, privacy and abuse protections**

- **No secrets or personal data in logs;** redact tokens, passwords and card numbers.
- **Access to logs and dashboards** limited by role; retention limited.
- **Alert on security signals** too (spikes in failed logins, 403s).

## 10. Cover operations and validate the design

**What to watch**

- The four golden signals per endpoint: traffic, errors, latency (p99) and saturation.
- Healthy targets behind the load balancer; replication lag.
- Error budget remaining this month.
- An external check, from outside our network, that loads the home page every minute.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Metrics, logs, alerts | Monitoring with all three; structured logs; golden-signal alerts. |
| LB, app, database report | Telemetry from all three. |
| Remove unhealthy servers | `/health/ready` checks every 5 s. |
| 99.9%, no SPOF | 2 app servers, database failover; canvas ≈ 99.98%+. |
| Detect within ~5 minutes | 5-minute error and latency alerts, plus the external check. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms. |

**Summary:** send metrics and structured logs from every layer to monitoring, alert on the four golden signals users feel, and let readiness checks remove broken servers automatically.

**Next improvement:** add distributed tracing, a public status page, and service-level objectives (SLOs) with error-budget alerts.

**Limitations:** metrics and logs show symptoms; tracing (an earlier question) is needed to follow one request.

**If requirements grow:** distributed tracing, SLOs with error budgets, and automated rollbacks on alerts.
