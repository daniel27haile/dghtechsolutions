# A fallback model and a second provider: model answer

## 1. Clarify the problem and scope

**What we are designing:** a customer-service assistant that keeps working when its model provider has an outage, reaching 99.95% availability.

**Users and main use cases**

- A customer chats with the assistant and gets an answer even during a provider outage.
- Engineers see which provider served each answer.

**Facts from the question**

- 100 messages a second at peak; first words within 1.5 s.
- Target availability 99.95%.
- Each provider is about 99.9% available and allows 200 requests a second.

**Assumptions**

- Both providers' models are acceptable for this assistant after testing *(assumption)*.
- Outages are independent: the two providers don't share a cause *(assumption)*.

**Out of scope:** cost optimization across providers; per-customer quotas (a later question).

## 2. Define requirements

**Functional requirements**

1. Send every message to the main provider.
2. When it fails or times out, send the message to the second provider.
3. Return to the main provider when it recovers.

**Non-functional requirements**

- **Availability:** 99.95% *(from the question)*.
- **Scale:** 100 messages per second, on either provider alone *(from the question)*.
- **Latency:** first words within 1.5 s *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| One provider | 99.99% (LB) × 99.9975% (2 apps) × 99.9% | ≈ 99.89% | Below 99.95%. |
| Two providers in failover | both down: 0.001 × 0.001 = 0.000001 | ≈ 99.987% overall | Meets 99.95%. |
| Each provider's load alone | 100 ÷ 200 | 50% | Either can take everything. |
| First words | 2 + 20 + 5 (gateway) + 500 | 527 ms | Gateway adds 5 ms. |
| Gateway | 2 instances | — | Not a single point of failure. |

Availability figures are the canvas's estimates. Provider availability is the course's example number.

**What this tells us:** one provider caps the whole system at about 99.9%. A second provider in failover removes that cap, as long as it can take all the traffic.

## 4. Identify the main flows

1. **Normal.** App server → Model gateway → Provider A → streamed answer.
2. **Failover.** Provider A returns errors or times out. The gateway's circuit breaker for A opens after a few failures in a row; new messages go to Provider B at once instead of waiting for timeouts.
3. **Recovery.** Every 30 seconds the gateway sends one test request to A; when it succeeds, traffic returns to A.

**Edge cases**

- **A fails mid-answer:** the customer saw half an answer. The app shows "Let me try that again" and resends to B.
- **A is slow, not down:** the timeout (10 s to first token) counts as a failure.
- **Both fail:** a friendly message and a link to contact support.

## 5. Define APIs or system interfaces

The public API doesn't change:

```http
POST /api/support/messages
{ "conversationId": "c_77", "text": "My order hasn't arrived" }
200 OK (streamed)
```

**Internal (gateway):**

- `POST /v1/chat { messages, maxTokens }` → routes to A or B.
- Response header `x-provider: A | B` for logging.
- Configuration: `routes: [A, B]`, `routing: failover`, `breaker: { failures: 5, retryAfterSeconds: 30 }`.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Gateway configuration | routes, timeouts, breaker settings | Changed without redeploying the app. |
| Logs | `call(id, provider, latency_ms, status, tokens)` | Shows failovers and provider quality. |
| Secrets manager | Both providers' API keys | Never in code. |

Prompts are kept per provider, because each model may need slightly different instructions.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App servers → Model gateway (2 instances) → Provider A, failing over to Provider B. 527 ms to first words.

## 8. Deep-dive into the hardest parts

**Why the backup must take 100%**

Failover moves *all* the traffic. If B's limit were 60 requests a second, a failover would overload B and the system would fail anyway. Both limits are 200, so either provider runs at 50% alone.

**Different models, different answers**

The backup model answers differently. We run the evaluation set against both, adjust B's instructions until its scores are acceptable, and check both every time the prompt changes. Answers on B may be slightly worse; that is far better than no answers.

**Alternatives**

- **Same provider, two regions:** protects against a regional outage, not a provider-wide one.
- **Split traffic 50/50 all the time:** both paths stay "warm" and tested, but answers vary more between customers and both providers must handle peak anyway.
- **Self-hosted fallback model:** independent of providers, but GPUs cost money even when idle.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Availability vs consistency of answers:** a second model means two behaviors to test.
- **Cost:** two accounts and the work of testing two prompts; no extra cost per message.
- **5 ms per call** for the gateway.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Provider A down | Answers continue from B | Circuit breaker, failover |
| Provider A slow | Slightly slower until the breaker opens | 10 s timeout |
| Gateway instance down | Nothing | 2 instances behind the app servers |
| Both providers down | Friendly error, support link | — |

**Single points of failure:** none on the message path; the gateway, app servers and providers all have a backup.

**Security, privacy and abuse protections:** keys in the secrets manager; both providers are reviewed for how they handle customer data, and the gateway can remove personal data before sending to either.

## 10. Cover operations and validate the design

**What to watch:** failovers per day, share of traffic on B, error rate per provider, first-token p99 per provider, quality scores per provider.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| 99.95% availability | ≈ 99.987% with failover |
| Either provider takes all traffic | 200/s limits, 50% load alone |
| First words within 1.5 s | 527 ms |
| No single point of failure | 2 gateway instances, 2 app servers, 2 providers |

**Summary:** a model gateway with two instances fails over from Provider A to Provider B, lifting availability from 99.89% to about 99.987%.

**Limitations:** answers differ slightly on the backup; both prompts must be maintained.

**If requirements grow:** route by cost or latency as well as failure; add quotas and logging per customer at the gateway.
