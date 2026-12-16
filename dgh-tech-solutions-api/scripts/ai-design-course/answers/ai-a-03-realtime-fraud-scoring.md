# Real-time fraud detection: model answer

## 1. Clarify the problem and scope

**What we are designing:** a scoring service that decides whether to approve each card payment within 60 ms, using a fraud model and features that are seconds old.

**Users and main use cases**

- A card payment arrives; the system scores it and approves, declines or asks for extra verification.
- Each payment updates the card's recent-activity features for the next one.

**Facts from the question**

- 5,000 payments a second at peak; p99 of 60 ms.
- A fraud model on GPUs scores from about 200 features.
- Today: features from the SQL database, batching on.

**Assumptions**

- Payments over the time limit are approved if under a small amount, otherwise sent for verification *(assumption)*.
- Slow-changing features (account age, usual countries) are computed nightly; fast ones (spend in the last hour) by stream workers *(assumption)*.

**Out of scope:** chargebacks, case management for analysts, model training (see the rollout questions).

## 2. Define requirements

**Functional requirements**

1. Score every payment and return approve / decline / verify.
2. Update the card's features from every payment within seconds.

**Non-functional requirements**

- **Latency:** p99 of 60 ms *(from the question)*.
- **Scale:** 5,000 payments and 5,000 feature updates per second *(from the question)*.
- **Safety:** a decision even when scoring fails.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Scoring path | 2 + 20 + 2 (features) + 10 + 1 (model) | 35 ms | Under 60 ms. |
| With batching | 35 + 50 | 85 ms | Over the limit. |
| Payments per GPU (unbatched) | 700 ÷ 1 output | 700 a second | |
| GPUs | 5,000 ÷ 700 ÷ 0.8 | 9 (79%) | $432 a day. |
| Feature store | (5,000 + 5,000) ÷ (2 × 20,000) | 25% | 2 nodes, for safety. |
| App servers | 10,000 ÷ 1,000 | 13 (77%) | |
| Event queue | 5,000 ÷ (2 × 5,000) | 50% | 2 partitions. |
| Workers | 5,000 ÷ (10 × 1,000) | 50% | |
| SQL features (today) | 5,000 × 200 features as queries | far over 3,000/s | Why it was slow. |

Capacities and latencies are the course's example numbers.

**What this tells us:** the latency budget, not cost, drives every choice: an in-memory feature store and no batching.

## 4. Identify the main flows

1. **Score.** The app server reads the card's features in one call (2 ms), sends them with the payment to the model (no batching), and applies thresholds: below 0.2 approve, above 0.9 decline, in between ask for verification.
2. **Update features.** The app server queues the payment event; workers update counters (spend last hour, payments last 10 minutes, new merchant) in the feature store.
3. **Nightly features.** A batch job writes slow-changing features to the same store.

**Edge cases**

- **Scoring times out (40 ms):** small amounts approved; larger ones verified. Never block all payments because the model is slow.
- **Burst from one card** (card testing): the 10-minute counter catches it within seconds.
- **New card:** default features; stricter thresholds.

## 5. Define APIs or system interfaces

```http
POST /internal/fraud/score
{ "paymentId": "p_1", "cardId": "c_9", "amount": 129.00, "merchantId": "m_4", "country": "FR" }
200 OK
{ "decision": "approve", "score": 0.07, "modelVersion": "fraud-2026-12-01", "reasons": ["usual_merchant"] }
```

**Event:** `{ "cardId": "c_9", "amount": 129.00, "merchantId": "m_4", "at": "…" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Feature store | `card_features(card_id, spend_1h, count_10m, countries_30d, …)` | Online, 2 ms reads. |
| Queue | payment events | Also copied to storage for training. |
| Decision log | `decision(payment_id, features, score, model_version)` | The exact features used, for training and audits. |

## 7. Draw the high-level design

{{diagram}}

**Scoring path (reads):** App servers → Feature store → Fraud model (9 GPUs, unbatched). 35 ms.

**Feature path (writes):** App servers → Payment events queue → Workers → Feature store. 27 ms.

## 8. Deep-dive into the hardest parts

**Training/serving skew**

If training computes "spend in the last hour" from a database while serving uses a stream counter, the two can differ and the model behaves differently in production. We log the exact features used for every decision and train on those logs, so training sees what serving saw.

**Why no batching**

Batching would triple each GPU's throughput (3 GPUs instead of 9, saving $288 a day) but adds 50 ms of waiting, which breaks the 60 ms budget. Here latency is worth more than GPUs.

**Alternative:** a smaller model (gradient-boosted trees) on CPUs scores in about a millisecond and is often as good for tabular features. GPUs pay off for larger models using sequences of recent payments.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Unbatched GPUs:** 3× the GPUs for 50 ms less latency.
- **Seconds-old features:** stream workers cost more than nightly jobs but catch fast fraud.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Model slow | Small payments approved, large verified | 40 ms timeout + rules |
| Feature store node down | Nothing | 2 nodes |
| Workers behind | Features a little stale | Queue; workers at 50% |

**Single points of failure:** none; GPUs, app servers and feature store all have spares.

**Security, privacy and abuse protections:** card data tokenized; features hold no card numbers; decision logs kept for audit; fraudsters probe thresholds, so thresholds and reasons aren't exposed.

## 10. Cover operations and validate the design

**What to watch:** p99 scoring time, timeout rate, decline and verify rates, fraud caught vs missed (from chargebacks), feature freshness.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| p99 ≤ 60 ms | 35 ms, unbatched |
| 5,000 payments/s | 9 GPUs at 79% |
| Fresh features | Queue → workers → feature store in seconds |
| Decision when scoring fails | Timeout with amount-based rules |

**Summary:** features from an online feature store and an unbatched fraud model decide each payment in 35 ms; payment events keep features seconds fresh.

**Limitations:** 9 GPUs where 3 would do with batching; the fallback rules are crude.

**If requirements grow:** CPU tree models for most payments and the GPU model for risky ones; regional deployment.
