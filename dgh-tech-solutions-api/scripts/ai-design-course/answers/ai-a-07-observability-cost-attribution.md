# Observability and cost per customer: model answer

## 1. Clarify the problem and scope

**What we are designing:** tracing, metrics and cost attribution for a SaaS company's AI features, so every model call can be tied to a customer, a feature and a cost, and slow requests can be explained.

**Users and main use cases**

- Finance sees AI cost per customer and feature, daily.
- An engineer opens a slow request and sees each stage's time.
- The team is alerted the day costs jump, not at month end.

**Facts from the question**

- Chat, summaries and search, for thousands of customers, on a large and a small model.
- The bill doubled and nobody knows why; model calls are made from many places in the code.
- 1,000 model calls a second at peak, averaging 30%.

**Assumptions**

- 500 input and 300 output tokens on average per call *(assumption, matching the canvas defaults)*.
- Half the calls go to each model *(assumption)*.

**Out of scope:** invoicing customers; changing prices.

## 2. Define requirements

**Functional requirements**

1. Every model call carries customer, feature, request and prompt version.
2. Record tokens, cost, model and latency per call.
3. Cost dashboards per customer and feature; alerts on sudden changes.
4. Traces across app server, retrieval and model.

**Non-functional requirements**

- **Completeness:** no model call bypasses the records.
- **Scale:** 1,000 calls and 1,000 usage events per second *(from the question)*.
- **Overhead:** a few milliseconds per call at most.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Calls per day | 1,000 × 86,400 × 0.3 | 25,920,000 | |
| Large model | 12,960,000 × (500 × $1 + 300 × $4) ÷ 1M | $22,032 | |
| Small model | 12,960,000 × (500 × $0.10 + 300 × $0.40) ÷ 1M | $2,203.20 | |
| Total | | $24,235.20 | Under $35,000. |
| Gateway overhead | 5 ms | 527 ms first words | |
| Usage records | 25.9 million a day | ≈ 26 GB a day at 1 KB each | Summarize hourly. |
| Usage store | 1,000 writes × 3 copies ÷ 30,000 | 10% | |

Prices are the course's example numbers.

**What this tells us:** the data volume is modest; the hard part is making sure *every* call is captured with the right labels.

## 4. Identify the main flows

1. **Call.** The app server sends the call to the gateway with headers: customer, feature, request ID, prompt version. The gateway calls the model, measures time and tokens, and emits a trace span and metrics to monitoring.
2. **Usage event.** The app server queues an event with the gateway's numbers; a worker writes it to the usage store.
3. **Summaries and alerts.** Hourly jobs total cost per customer and feature; alerts fire when a customer or feature's cost rises far above its usual level.

**Edge cases**

- **Calls without labels:** the gateway rejects them in testing and tags them "unknown" in production, with an alert.
- **Retries:** each attempt is recorded and attributed to the same request.
- **Streaming cut off:** the provider's token counts are used.

## 5. Define APIs or system interfaces

**Gateway call headers:** `x-customer-id`, `x-feature`, `x-request-id`, `x-prompt-version`.

**Usage event:**

```json
{ "requestId": "r_1", "customerId": "cus_4", "feature": "summaries", "model": "large",
  "inputTokens": 512, "outputTokens": 280, "costUsd": 0.00163, "latencyMs": 2810 }
```

`GET /api/admin/ai-cost?groupBy=customer,feature&from=…&to=…`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| NoSQL usage store (partition: customer_id) | `usage(customer_id, request_id, feature, model, tokens, cost, at)` | Request ID de-duplicates. |
| | `usage_hourly(customer_id, hour, feature, model, cost)` | Dashboards. |
| Monitoring | traces and metrics | Latency per stage, error rates. |

## 7. Draw the high-level design

{{diagram}}

**Call path (reads):** App servers → Model gateway (logs every call) → Large or Small model. 527 ms. Gateway and app servers → Monitoring.

**Usage path (writes):** App servers → Usage events queue → Workers → Usage store.

## 8. Deep-dive into the hardest parts

**One door for every call**

Attribution fails when calls are scattered through the code. Routing every call through one gateway (and blocking direct provider access at the network and key level: the gateway holds the keys) guarantees every call is recorded.

**Tracing a slow request**

Each request gets a trace ID at the edge; the app server, retrieval and gateway each record a span. A slow answer shows at a glance whether time went to retrieval, waiting in the gateway, or the model.

**Finding the doubling:** cost per customer and feature, compared with last week, shows the change immediately: often a feature sending more context, a prompt change, or one customer's automation.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Gateway:** 5 ms per call for complete records and one place for keys.
- **Asynchronous usage events:** dashboards lag by seconds to minutes.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Usage store down | Nothing; events wait | Queue, dead-letter queue |
| Monitoring down | Nothing | Gateway keeps working |
| Gateway instance down | Nothing | 2 instances |

**Single points of failure:** none on the call path.

**Security, privacy and abuse protections:** usage records hold counts, not text; traces drop prompt text by default; customers see only their own usage.

## 10. Cover operations and validate the design

**What to watch:** cost per customer and feature, calls tagged "unknown", p99 per stage, cost alerts.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Every call attributed | All calls through the logging gateway |
| Cost per customer and feature | Usage events → usage store → hourly totals |
| Slow requests explained | Traces per stage |
| $35,000 a day | $24,235.20 |

**Summary:** one logging gateway for every model call, usage events through a queue into a store partitioned by customer, and traces to monitoring: every dollar and millisecond is attributable.

**Limitations:** labels depend on app code passing them.

**If requirements grow:** per-customer budgets enforced at the gateway; cost per successful outcome, not just per call.
