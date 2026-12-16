# A company-wide LLM gateway: model answer

## 1. Clarify the problem and scope

**What we are designing:** one entry point for every AI model call at a bank: keys, quotas, routing between providers, removal of personal data and audit logs.

**Users and main use cases**

- A team gets an API key for the gateway and calls models through it, with their quota.
- The platform team sees spend per team, sets data rules and handles provider outages in one place.

**Facts from the question**

- 40 teams; provider keys scattered (some in code); no total spend view.
- Customer data sent to providers unredacted.
- A provider outage took down every AI feature.
- 3,000 calls a second; target 99.95%.

**Assumptions**

- The gateway offers the same API shape as the main provider, so teams change only a URL and key *(assumption)*.
- Two providers approved by the bank's risk team *(assumption)*.

**Out of scope:** teams' applications; model fine-tuning.

## 2. Define requirements

**Functional requirements**

1. Authenticate teams with their own gateway keys.
2. Enforce quotas per team.
3. Remove personal data before calls leave the bank.
4. Log every call (team, model, tokens, cost, data classification).
5. Fail over between two providers.

**Non-functional requirements**

- **Availability:** 99.95% *(from the question)*.
- **Scale:** 3,000 calls a second, on either provider alone *(from the question)*.
- **Overhead:** a few milliseconds per call.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Each provider alone | 3,000 ÷ 0.8 | 3,750 needed | Limits of 4,000. |
| Gateway load | 3,000 ÷ (3 × 20,000) | 5% | 3 instances for availability, not load. |
| Path | 2 + 20 + 5 + 500 | 527 ms | |
| Availability | Canvas estimate | ≈ 99.99% | Two providers, 3 gateways. |
| One provider (today) | | ≈ 99.89% | Below 99.95%. |

Capacities and availability are the canvas's estimates.

**What this tells us:** the gateway is light on resources; it earns its place through control and availability.

## 4. Identify the main flows

1. **Call.** A team's app calls the gateway with its key. The gateway checks the key and quota, classifies and redacts personal data (names, account numbers) by the team's data rules, picks a provider, and calls it with the bank's provider key from the secrets manager.
2. **Answer.** The response streams back; placeholders can be restored inside the bank if the team needs the original values.
3. **Record.** Every call is logged; metrics go to monitoring.
4. **Failover.** If the main provider fails, the circuit breaker sends traffic to the second.

**Edge cases**

- **Team over quota:** `429` with when the quota resets; urgent increases by request.
- **Data a provider may not receive** (classified "restricted"): blocked, or routed to a self-hosted model if one is approved.
- **A team bypasses the gateway:** provider keys exist only in the secrets manager; network rules block direct provider access.

## 5. Define APIs or system interfaces

```http
POST https://llm-gateway.internal/v1/chat
Authorization: Bearer <team key>
x-data-class: confidential
{ "model": "default-large", "messages": [ … ], "stream": true }
```

Admin: `PUT /admin/teams/payments { quotaTokensPerDay, allowedModels, dataRules }`.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Gateway config | `team(id, key_hash, quota, allowed_models, data_rules)` | |
| Secrets manager | provider keys | Only the gateway can read them. |
| Audit log | `call(id, team, model, provider, tokens, cost, data_class, redactions)` | Kept per the bank's retention rules. |

## 7. Draw the high-level design

{{diagram}}

**Path:** Team apps → Load balancer → App servers → Company LLM gateway (3 instances) → Provider A, failing over to Provider B. Gateway → Secrets manager and Monitoring.

## 8. Deep-dive into the hardest parts

**Removing personal data**

Before a call leaves, a detector replaces names, account numbers and similar with placeholders ("[CUSTOMER_1]"). The mapping stays in the gateway so answers can be restored. Detectors miss things, so data rules also decide which teams may send which classes of data at all.

**Adoption without rewrites**

The gateway speaks the same API as the common provider SDKs: teams change a base URL and key. Old provider keys are then revoked, which forces the remaining teams over.

**Alternatives:** an API gateway with plugins (fine for keys and quotas, weaker for AI-specific needs like token counting and redaction), or each team using a shared library (no central enforcement).

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Central control:** one place to enforce rules, and one more hop (5 ms).
- **Redaction:** protects data, may lower answer quality slightly.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Provider A down | Answers continue from B | Circuit breaker, failover |
| Gateway instance down | Nothing | 3 instances |
| Secrets manager unreachable | Cached keys used | Short-lived cache |
| A team floods the gateway | That team gets `429`s | Per-team quotas |

**Single points of failure:** none; the gateway runs 3 instances and there are 2 providers.

**Security, privacy and abuse protections:** team keys rotated; provider keys never leave the gateway; audit logs reviewed by risk; data rules per team.

## 10. Cover operations and validate the design

**What to watch:** spend per team, quota rejections, redactions per day, failovers, provider error rates.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| One entry point with rules | Gateway: keys, quotas, redaction, audit |
| Keys safe | Secrets manager, read only by the gateway |
| 99.95% | ≈ 99.99% with two providers |
| 3,000 calls/s | Each provider 75% alone |

**Summary:** every team calls one gateway that checks keys and quotas, removes personal data, logs every call and fails over between two providers.

**Limitations:** redaction can miss data; teams depend on the platform team.

**If requirements grow:** a self-hosted model for restricted data; routing by cost and latency.
