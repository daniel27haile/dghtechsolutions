# Monitor model calls and spending: model answer

## 1. Clarify the problem and scope

**What we are designing:** the capacity fix and the monitoring for a slide-deck app's "improve this slide" button, so overloads and overspending are caught in minutes, not by complaints.

**Users and main use cases**

- A user presses "Improve this slide" and sees a rewritten slide stream in.
- The team sees the feature's health, usage and cost at a glance, and is alerted when something's wrong.

**Facts from the question**

- Last week the feature was over the provider's rate limit for two hours at peak; nobody noticed.
- There's no monitoring: no token counts, no cost figures.

**Assumptions**

- Each call sends 500 input tokens and allows up to 150 output tokens *(from the starter design)*.
- An on-call engineer is paged for user-facing problems *(assumption)*.

**Out of scope:** the quality of the rewritten slides (evaluation is a Medium question).

## 2. Define requirements

**Functional requirements**

1. Rewrite a slide on request, streamed.
2. Record every model call: latency, tokens, status, cost.
3. Alert people when users are affected or spending runs ahead of budget.

**Non-functional requirements**

- **Scale:** 100 requests per second at peak; over a day, traffic averages 30% of the peak *(from the question)*.
- **Latency:** first words within 1,500 ms at p99 *(from the question)*.
- **Cost:** $3,000 a day or less *(from the question)*.
- **Detection:** an overload like last week's is alerted within 5 minutes *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Model load today | 100 ÷ 50 | 200% | Half of all requests failed at peak. |
| Rate limit needed | 100 ÷ 0.8 | ≥ 125 requests/s | We ask for 150. |
| Model load after | 100 ÷ 150 | 67% | |
| First words | 2 + 20 + 500 | 522 ms | |
| Calls per day | 100 × 86,400 × 0.3 | 2,592,000 | |
| Cost per day | 2,592,000 × (500 × $1 + 150 × $4) ÷ 1M | $2,851.20 | Close to the $3,000 budget, so it must be watched. |
| Usage records | 2,592,000 a day × ~300 bytes | ≈ 0.8 GB a day | Fine for a metrics and logs service. |

Limits, times and prices are the canvas's example numbers. Latency is the canvas's p99 estimate.

**What this tells us:** the overload is fixed with quota, but cost runs at 95% of budget. Monitoring spend is as important as monitoring errors.

## 4. Identify the main flows

1. **Improve a slide.** The app server calls the model with streaming. When the call ends, it records a metric and a log line: duration, time to first token, input and output tokens, status, model, and cost (tokens × price).
2. **Dashboards.** Charts show requests, errors by type, p99 first-token time, tokens per minute and spend per hour against the budget line.
3. **Alerting.** Rules on those metrics page the on-call engineer.

**Edge cases**

- **The provider returns 429s:** counted separately from other errors, because the fix (quota) differs.
- **A stream fails halfway:** recorded as a partial with the tokens actually used.
- **Monitoring itself is down:** the feature keeps working; metrics are buffered briefly and dropped if needed, never blocking users.

## 5. Define APIs or system interfaces

**User API:** `POST /api/slides/{id}/improve` → streamed rewrite (`text/event-stream`); `429` for the per-user limit; `503` when the model is unavailable.

**Telemetry sent per call:**

```json
{ "feature": "improve-slide", "model": "large-v2", "status": "ok",
  "ttft_ms": 480, "duration_ms": 3550, "input_tokens": 512, "output_tokens": 141,
  "cost_usd": 0.001076, "trace_id": "4bf9…" }
```

Distributed traces link the user's request, our app server and the provider call, so a slow request shows exactly where time went.

## 6. Define the data model

- **Metrics:** counters and histograms by feature, model and status (requests, errors, tokens, cost, latency).
- **Logs:** one structured line per call, as above, kept 30 days *(assumption)*.
- **Never logged:** the slide text or the model's answer (user content). Only sizes and outcomes.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App servers (2) → LLM API (limit 150). App servers send metrics, logs and traces to Monitoring, which has alerts on.

## 8. Deep-dive into the hardest parts

**Which alerts would have caught last week**

| Alert | Rule | Why |
| --- | --- | --- |
| Provider 429s | more than 1% of calls for 5 minutes | Last week's problem, in minutes |
| Error rate | more than 5% for 5 minutes | Any failure users feel |
| Slow first words | p99 above 1,500 ms for 10 minutes | Latency requirement |
| Spend pace | cost in the last hour × 24 above $3,000 | Budget overrun, hours before the day ends |
| Near the limit | model above 80% of its limit at peak | Ask for more quota before it fails |

We alert on symptoms users feel (errors, slowness) and on spending, not on every internal number, so alerts are rare and meaningful.

**Counting cost reliably**

- **Chosen:** compute cost from the token counts the provider returns with each response.
- **Alternative:** read the provider's billing dashboard. It's the source of truth but often hours behind, so we reconcile against it daily.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Higher quota:** fixes the overload; may need a spending tier.
- **Telemetry:** a little overhead per call and some storage, in exchange for knowing what happens.
- **No content in logs:** safer for users, but debugging a bad answer needs the user's permission to look.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Over the provider's limit | Errors at peak | 429 alert in 5 minutes; quota at 67% |
| Spending spike (a loop, abuse) | Nothing | Spend-pace alert; per-user limits |
| Monitoring down | Nothing | Telemetry never blocks requests |

**Security, privacy and abuse protections:** user content never logged; per-user limits; the API key in a secrets manager; access to logs restricted to the team.

## 10. Cover operations and validate the design

**Dashboard:** requests, error rate by type, p99 first words, tokens per minute, spend per hour vs. budget, model utilisation vs. limit.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Rewrite slides, streamed | LLM API with streaming |
| Record every call | Metrics, logs and traces from the app servers |
| Alert people | Symptom and spend alerts on Monitoring |
| 100 requests/s | Model 67% of a 150/s limit |
| First words ≤ 1,500 ms | Canvas estimate 522 ms |
| ≤ $3,000 a day | Canvas estimate $2,851.20, watched by a spend alert |

**Summary:** raise the quota, then measure every call (tokens and cost as well as errors) and alert on what users feel and what the budget allows.

**Limitations:** cost runs close to the budget; answer quality isn't measured yet.

**If requirements grow:** cache common rewrites or lower the output cap to make room in the budget; add quality evaluation; per-customer cost tracking.
