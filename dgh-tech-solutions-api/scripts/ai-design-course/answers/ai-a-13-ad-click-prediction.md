# Ad click prediction: model answer

## 1. Clarify the problem and scope

**What we are designing:** the system that predicts which ads a user will click, 20,000 times a second in under 50 ms, and learns from every impression and click.

**Users and main use cases**

- A page loads; the platform picks the best ad for this user from about 100 candidates.
- Impressions and clicks update features within seconds and train tomorrow's model.

**Facts from the question**

- 20,000 ad requests and 20,000 events (impressions and clicks) a second.
- ~100 candidates scored per request; p99 of 50 ms.
- Model servers score 5,000 requests a second each (example number).
- Retrained daily.

**Assumptions**

- Ranking = predicted click rate × bid *(assumption)*.
- Candidates come from targeting rules already applied *(assumption)*.

**Out of scope:** the auction, billing advertisers, fraud on clicks (beyond basic filters).

## 2. Define requirements

**Functional requirements**

1. Score candidates with fresh user and ad features; return the best ad.
2. Record impressions and clicks; update features; store training data.
3. Retrain daily; release safely.

**Non-functional requirements**

- **Latency:** p99 of 50 ms *(from the question)*.
- **Scale:** 20,000 requests and 20,000 events per second *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Scoring path | 2 + 20 + 2 + 5 + 1 | 30 ms | Under 50. |
| Model servers | 20,000 ÷ 5,000 ÷ 0.8 | 5 (80%) | $240 a day. |
| Feature store | 40,000 ÷ (3 × 20,000) | 67% | 3 nodes. |
| App servers | 40,000 ÷ (55 × 1,000) | 73% | |
| Queue | 20,000 ÷ (6 × 5,000) | 67% | 6 partitions. |
| Workers | 20,000 ÷ (30 × 1,000) | 67% | |
| Load balancer | 40,000 ÷ 50,000 | 80% | Next step: a second one. |
| Events per day | 20,000 × 86,400 × 0.3 *(assumed average)* | ≈ 518 million | Training data. |

Capacities are the course's example numbers.

**What this tells us:** this is classic high-throughput ML: the model is cheap; features, events and the request path are where the work is.

## 4. Identify the main flows

1. **Request.** The app server reads the user's features and the candidates' features in one batch from the feature store, sends them to the click model, ranks by predicted click rate × bid, and returns the winner.
2. **Events.** Impressions and clicks are queued; workers update counters (user's recent clicks by category, ad's click rate today) in the feature store and append the events to object storage.
3. **Daily training.** The training pipeline joins impressions with clicks (within a 30-minute window), trains, and registers the model; evaluation compares it with the current one; canary, then everyone.

**Edge cases**

- **Click arrives after the impression is logged:** the join waits for a window; late clicks are added to the next day's data.
- **New ad:** no history; an exploration share gives it some impressions to learn from.
- **Scoring timeout:** fall back to the ad with the highest bid among safe candidates.

## 5. Define APIs or system interfaces

```http
POST /internal/ads/select
{ "userId": "u_7", "pageId": "p_3", "candidates": ["ad_1", "ad_2", …] }
200 OK  { "adId": "ad_2", "impressionId": "im_9", "pClick": 0.031 }
```

**Events:** `{ "impressionId": "im_9", "type": "impression" | "click", "at": "…" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Feature store | `user_features`, `ad_features` | 3 nodes, online. |
| Object storage | daily event files, training snapshots, models | |
| Model registry | versions with data snapshot and scores | |

The features used for each impression are logged with it, so training sees exactly what serving saw.

## 7. Draw the high-level design

{{diagram}}

**Request path (reads):** App servers → Feature store → Click model. 30 ms.

**Event path (writes):** App servers → Impressions and clicks queue → Workers → Feature store and Object storage.

**Off the path:** Training pipeline (daily) → Model registry; Evaluation pipeline gates releases.

## 8. Deep-dive into the hardest parts

**The feedback loop's bias**

The model learns only from ads it chose to show. Ads it never shows never get data, so it can't learn they're good. Fixes: a small exploration share (random or less-shown ads), and correcting training for how likely each ad was to be shown.

**Calibration**

Because price = click probability × bid, predictions must be *calibrated* (0.03 must mean 3%), not just ranked well. Evaluation checks calibration as well as ranking quality.

**Alternatives:** gradient-boosted trees or a small neural network on CPUs are common at this latency; GPUs pay off for large models with many embeddings.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Daily retraining:** keeps up with trends; hourly updates of some features cover faster changes.
- **Exploration:** costs some revenue today for better models tomorrow.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Model slow | Highest-bid ad shown | 30 ms timeout |
| Feature store node down | Nothing | 3 nodes |
| Bad model | Lower click rate on 5% | Canary, rollback |
| Event pipeline behind | Slightly stale features | Queue at 67% |

**Single points of failure:** the load balancer at 80%: add a second one.

**Security, privacy and abuse protections:** user features respect consent settings; click fraud filtered before training; no personal data in ad features.

## 10. Cover operations and validate the design

**What to watch:** p99 scoring time, click rate and calibration per model version, feature freshness, revenue per thousand impressions.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| p99 ≤ 50 ms | 30 ms |
| 20,000 requests/s | Model servers 80%, feature store 67% |
| Learns from every event | Queue → features and training data |
| Safe daily releases | Registry, evaluation, canary |

**Summary:** an online feature store and a click model score ads in 30 ms; every impression and click updates features and becomes training data for a daily, evaluated, canaried model.

**Limitations:** the load balancer is near its limit; feedback-loop bias needs constant exploration.

**If requirements grow:** a second load balancer; regional deployments; hourly incremental training.
