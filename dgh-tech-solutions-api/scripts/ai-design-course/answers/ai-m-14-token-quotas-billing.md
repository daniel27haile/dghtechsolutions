# Per-customer token quotas and usage billing: model answer

## 1. Clarify the problem and scope

**What we are designing:** quotas and usage metering for a SaaS product's AI features, so each customer stays within their plan and overage is billed accurately.

**Users and main use cases**

- A customer's users call AI features; they work until the plan's monthly allowance is used.
- An admin sees usage so far; finance bills overage at month end.

**Facts from the question**

- Each plan includes a monthly token allowance; overage is billed.
- Today: unlimited use, no usage records per customer.
- 200 AI requests a second at peak, one usage record per request.

**Assumptions**

- Plans either stop at 100% or allow overage, chosen by the customer *(assumption)*.
- Usage within a few seconds is accurate enough for quotas; billing must be exact *(assumption)*.

**Out of scope:** pricing plans; invoices and payment.

## 2. Define requirements

**Functional requirements**

1. Check the customer's remaining allowance before each model call.
2. Record actual tokens used per call, per customer.
3. Never lose or double-count a usage record.
4. Show usage to customers.

**Non-functional requirements**

- **Scale:** 200 requests and 200 usage records per second *(from the question)*.
- **Latency:** first words within 1.5 s *(from the question)*.
- **Availability:** 99.8% *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Request path | 2 + 20 + 5 (gateway) + 500 | 527 ms | Quota check is inside the gateway. |
| Usage path | 2 + 20 + 5 (queue) | 27 ms | Recording doesn't slow requests. |
| Model load | 200 ÷ 300 | 67% | |
| Usage worker | 200 ÷ 500 | 40% busy | |
| Billing DB writes | 200 ÷ 1,000 | 20% | |
| Availability | provider 99.9% is the weakest part | ≈ 99.89% | Above 99.8%. |
| Usage records per month | 200 × 86,400 × 30 × 0.3 *(assumed average)* | ≈ 156 million | Summarize daily per customer. |

Capacities and availability are the canvas's estimates.

**What this tells us:** quotas and billing add almost no latency when the check is a fast counter and records go through a queue.

## 4. Identify the main flows

1. **Request.** App server → Model gateway. The gateway reads the customer's used and allowed tokens (a fast counter), rejects with `429 quota exceeded` if a hard-limit plan is at 100%, otherwise calls the model.
2. **After the call.** The gateway adds the actual tokens (from the provider's response) to the counter and logs the call. The app server queues a usage record with a unique request ID.
3. **Billing.** A worker writes usage records to the billing database, ignoring IDs it has already stored. A daily job totals usage per customer.

**Edge cases**

- **Counter slightly behind:** a customer may go a few requests over 100%; acceptable, and billed as overage.
- **Gateway restarts:** counters are rebuilt from the billing database totals.
- **Streaming answer cut off:** the provider still reports tokens used; we bill those.

## 5. Define APIs or system interfaces

```http
GET /api/ai/usage
200 OK
{ "period": "2026-12", "allowanceTokens": 50000000, "usedTokens": 31250000, "overageAllowed": true }
```

When over a hard limit: `429 { "error": "quota_exceeded", "resetsAt": "2027-01-01" }`.

**Queue message:** `{ "requestId": "r_9f2", "customerId": "cus_4", "inputTokens": 512, "outputTokens": 280, "model": "large", "at": "…" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Gateway counters | `usage:{customer}:{month} → tokens` | Fast; rebuilt from the database if lost. |
| Billing DB | `usage_records(request_id PK, customer_id, tokens_in, tokens_out, model, at)` | Primary key on request ID stops duplicates. |
| | `usage_daily(customer_id, day, tokens_in, tokens_out)` | For dashboards and invoices. |
| Gateway logs | every call | Audit. |

## 7. Draw the high-level design

{{diagram}}

**Request path (reads):** App servers → Model gateway (quotas, logs) → LLM API. 527 ms.

**Usage path (writes):** App servers → Usage records queue → Worker → Billing DB. 27 ms.

## 8. Deep-dive into the hardest parts

**Counting exactly once**

Billing must be exact. Each record has a unique request ID; the database rejects a second insert with the same ID, so a retried message isn't counted twice. The queue delivers at least once and the dead-letter queue keeps failures, so nothing is lost.

**Fast quota checks vs exact billing**

A quota check on every request can't wait for a database sum. The gateway keeps a running counter per customer per month, good to within a few requests. The billing database is the exact record; the counter is reconciled with it daily.

**At 100%:** block (hard limit), allow and bill overage, or slow down (lower rate limit). Customers choose; admins get alerts at 80% and 100%.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Approximate counters** for speed; exact billing from records.
- **Queue:** billing data arrives seconds late, requests never wait for it.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Billing DB down | Nothing; records wait in the queue | Queue, dead-letter queue |
| Gateway instance down | Nothing | 2 instances |
| Counter lost | Brief quota inaccuracy | Rebuild from database |
| Provider down | Errors | Fallback provider (previous question) |

**Single points of failure:** none on our side; the provider is the weakest part (99.9%).

**Security, privacy and abuse protections:** customers see only their own usage; usage records hold token counts, not text; quotas also stop one customer's runaway script from using the shared rate limit.

## 10. Cover operations and validate the design

**What to watch:** customers near quota, rejected requests, queue age, difference between counters and billing totals.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Enforce plan quotas | Gateway counter checked before each call |
| Exact usage billing | Records by request ID through a queue |
| First words within 1.5 s | 527 ms |
| 99.8% availability | ≈ 99.89% |

**Summary:** a model gateway checks a per-customer counter before each call and logs actual tokens; usage records go through a queue into a billing database, de-duplicated by request ID.

**Limitations:** counters can be a few requests behind; one provider.

**If requirements grow:** a second provider; per-feature quotas; real-time usage dashboards.
