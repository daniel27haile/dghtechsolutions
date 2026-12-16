# Observability across microservices: model answer

## 1. Clarify the problem and scope

**What we are designing:** observability for a checkout that passes through four services: the API, orders, inventory and pricing. When checkout is slow, each team's dashboard looks fine and nobody can say where the time goes. We add metrics, logs, distributed traces and alerts for every service and the database.

**Users and main use cases**

- Shoppers check out (the traffic being observed).
- On-call engineers and service teams find and fix slowness and errors.

**Facts from the question:** 1,000 reads/s, 200 writes/s, p99 of 150 ms or less.

**Assumptions**

- Services talk over HTTP, and some work goes through queues *(assumption)*.
- A managed monitoring backend (for example OpenTelemetry into a tracing and metrics service) *(assumption)*.
- Keeping 1% of normal traces is enough, as long as every slow or failed request is kept *(assumption)*.

**Out of scope:** fixing the slow service itself (the tools let us find it).

## 2. Define requirements

**Functional requirements**

1. Collect metrics (rate, errors, duration, saturation) from every service and the database.
2. Collect structured logs that include the trace id.
3. Trace each request across all services, including through queues.
4. Alert on user-facing symptoms.
5. Provide a checkout dashboard.

**Non-functional requirements**

- **Scale:** 1,200 requests/s through four services *(from the question)*.
- **Latency:** p99 of 150 ms or less for checkout *(from the question)*; instrumentation adds at most a few percent *(assumption)*.
- **Availability:** monitoring failing must never break checkout *(assumption)*.
- **Cost:** telemetry volume kept in check by sampling and retention *(assumption)*.
- **Privacy:** no personal data or secrets in telemetry *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Spans per request | API + orders + inventory + pricing + database calls | ≈ 6 | |
| Spans per second, unsampled | 1,200 × 6 | 7,200/s | ≈ 620 million a day: too costly to keep all. |
| Kept with 1% + all slow/failed | 72/s + errors and slow requests | ≈ 100–200 spans/s | Affordable, and keeps every interesting trace. |
| Logs | 1,200 × 4 services × 2 lines × 300 bytes | ≈ 250 GB/day | Keep 14 days; sample debug logs. |
| Each service | 1,200 ÷ (2 × 1,000) | 60% | Two instances per service. |
| Database | 1,000 ÷ 6,000 + 200 ÷ 1,000 | 17% + 20% = 37% | |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Checkout (orders calls inventory, then pricing) | LB 2 + API 20 + orders 20 + inventory 20 + SQL 10 + pricing 20 | 92 ms, under 150 ms |
| If orders calls inventory and pricing in parallel | 2 + 20 + 20 + max(30, 20) | 72 ms |

The trace would show exactly this: the two calls made one after the other, which is an easy 20 ms to win.

**What this tells us:** each service looks fine on its own because each adds only about 20 ms; the trouble is the sum along the chain (92 ms). Tracing shows that chain. Keeping every span would be about 620 million a day, so sampling 1% plus every slow or failed request keeps the useful traces at around 100 to 200 spans a second. Logs (about 250 GB a day) are the bigger cost.

## 4. Identify the main flows

1. **A checkout request.** The load balancer or API starts a trace and adds a `traceparent` header. Each service creates a span (timed step), adds attributes (order id, result), and passes the header on. Database calls get child spans.
2. **Through a queue.** The producer puts the trace context into the message's headers; the consumer continues the same trace.
3. **Telemetry export.** Each service sends spans, metrics and logs in the background to the monitoring system; sampling decides which traces to keep.
4. **Investigating.** An alert fires on checkout p99; the engineer opens slow traces, sees the slow span, and jumps from it to that service's logs by trace id.

**Edge cases**

- **A service doesn't forward the header:** the trace breaks into two. Use the shared tracing library in every service, and check for broken traces in tests.
- **Monitoring backend down:** exporters buffer briefly and then drop telemetry; requests are never blocked.
- **Clock differences between machines:** span times come from each service's own clock; the tree structure (parent/child) matters more than exact alignment.
- **Very slow requests are rare:** tail-based sampling keeps all slow traces even at 1% normal sampling.

## 5. Define APIs or system interfaces

```
HTTP header passed on every call (W3C Trace Context):
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01

Queue message headers: the same traceparent.

Structured log line:
{ "ts": "…", "level": "error", "service": "inventory", "traceId": "4bf92f…", "spanId": "00f0…",
  "msg": "reserve failed", "orderId": "o-91", "durationMs": 182 }

Metrics (per service and endpoint): http_requests_total{status}, http_request_duration_seconds (histogram), db_pool_in_use
```

## 6. Define the data model

- **Span:** `traceId, spanId, parentSpanId, service, name, start, durationMs, status, attributes{orderId, …}`.
- **Metric series:** name + labels (service, endpoint, status) + values over time, kept 13 months at reduced resolution.
- **Log record:** structured JSON with `traceId`, indexed by service, level and trace id, kept 14 days.

Traces are looked up by trace id or searched by service, duration and status; logs are joined to traces by trace id.

**Access patterns**

- Every request: the API starts a trace id; each call sends `traceparent`; each service records a span with its parent.
- Sampling: keep 1% of traces, plus every trace that is slow or fails (decided after the request ends).
- Lookup: find a trace by id, or search by service, duration and status; join logs to it by trace id.
- Metrics: request rate, errors and latency histograms per service and endpoint.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** entry point; its latency is the start of each trace.
- **API:** creates the trace id and the root span.
- **Orders, inventory and pricing (two instances each):** pass the trace context on every call and add their own spans.
- **Database:** queries appear as child spans.
- **Monitoring:** stores metrics, logs and traces, draws the checkout dashboard and sends alerts.

- **Request path:** Client → LB → **API** → **Orders** → **Inventory** (→ database) and **Pricing**.
- **Telemetry:** every service and the database → **Monitoring** (metrics, logs, traces, alerts).

**Finding a slow checkout**

1. The alert fires: checkout p99 above 150 ms for 10 minutes.
2. The dashboard shows which service's latency rose at the same time.
3. A slow trace shows the spans one under another: for example, inventory waiting on the database.
4. Logs with that trace id show the query and its error or timing.

## 8. Deep-dive into the hardest parts

**How a trace id travels.** The first service to see the request (the API) creates a trace id and a span. When it calls orders, it sends the `traceparent` header with the trace id and its own span id. Orders creates a child span with that parent, and forwards the header to inventory and pricing. For queues, the context goes in message headers. The monitoring system then reassembles the tree: one bar per span, nested, on a timeline. That's how the team sees that orders calls inventory and pricing one after the other, or that inventory's database query takes 60 ms.

**What goes on the checkout dashboard.**

- **Top row, user symptoms:** checkout requests per second, error rate, p50/p99 latency against the 150 ms target.
- **Per service (rate, errors, duration):** API, orders, inventory, pricing, side by side, so the odd one stands out.
- **Saturation:** CPU, connection pools, database load, queue depth.
- **Recent deploys** marked on every graph, because a deploy is the most common cause.

**Alerts** fire on symptoms that users feel (checkout error rate above 1% for 5 minutes; p99 above 150 ms for 10 minutes), not on every CPU spike. Each alert links to the dashboard and a runbook.

**Alternative considered:** each team keeps its own dashboards and logs, and incidents are solved by comparing timestamps. It needs no tracing library, but nobody sees the whole request, which is exactly why every dashboard looked fine while checkout was slow.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Sampling:** keeps cost down, but a random normal request may not have a trace; keep all errors and slow ones.
- **Instrumentation in every service:** a shared library makes it consistent, but every team must upgrade it.
- **Rich span attributes:** faster debugging, but a privacy risk if personal data slips in.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Monitoring backend down | Nothing | Exporters drop telemetry; an outside heartbeat alerts that data is missing. |
| A service stops sending telemetry | Nothing | "No data" alert per service. |
| Alert storm during an incident | Nothing (on-call overloaded) | Alerts grouped by symptom; dependencies suppressed. |
| Trace context lost at a queue | Broken traces | Fix the producer; contract tests check headers. |

**Availability:** the question sets no availability target. Telemetry is sent asynchronously and dropped if the monitoring backend is down, so monitoring can never break checkout; an outside heartbeat alerts when data stops arriving.

**Security, privacy and abuse protections**

- **No personal data or secrets** in spans or logs: redact tokens, card numbers and emails in the shared library.
- **Access to telemetry** is role-based and logged; production logs can reveal a lot.
- **Telemetry endpoints are internal** and authenticated, so nobody can inject fake data.
- **Retention limits** (14 days logs, 7 days traces) also limit exposure.

## 10. Cover operations and validate the design

**What to watch**

- The checkout dashboard (rate, errors, p99 per service).
- Trace completeness (share of traces with all expected services).
- Telemetry ingestion lag and monitoring cost per day.
- Alert counts per week (too many means noisy alerts).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Metrics, logs, traces, alerts | Monitoring block with all four. |
| Every service reports | API, orders, inventory, pricing and the database → monitoring. |
| Follow a request across services | `traceparent` header, also through queues. |
| Alert on symptoms | Checkout error rate and p99. |
| p99 ≤ 150 ms | Canvas estimate: 92 ms (72 ms with parallel calls). |
| 1,200 req/s | Each service 60%, database 37%. |

**Summary:** instrument every service with one tracing library, pass the trace context on every call and message, put trace ids in logs, sample cheaply but keep every slow or failed request, and alert on what users feel.

**Next improvement:** have orders call inventory and pricing in parallel (92 ms to 72 ms), now that traces show the calls run one after another.

**Limitations:** traces show where time goes, not why the code is slow inside a span; sampling means some normal requests have no trace.

**If requirements grow:** continuous profiling, SLOs with error budgets per service, and automatic anomaly detection on latency.
