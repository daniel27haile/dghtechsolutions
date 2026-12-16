# Stay under the provider's rate limit: model answer

## 1. Clarify the problem and scope

**What we are designing:** the path from a note-taking app's "Ask AI" button to the model provider, so it survives launch-week traffic.

**Users and main use cases**

- A user selects some notes and asks the AI a question about them.

**Facts from the question**

- Peak traffic is 60 AI requests a second; the account's rate limit is 50 a second.
- The app server retries a failed call 3 times immediately.
- Nothing limits how often one user can ask.

**Assumptions**

- The provider will raise our limit on request (often by moving to a higher spending tier) *(assumption)*.
- Users are signed in, so we can limit per user *(assumption)*.
- Over a day, traffic averages 30% of the peak *(from the question's requirements)*.

**Out of scope:** what the AI answers, storing conversations, choosing a model.

## 2. Define requirements

**Functional requirements**

1. A user asks a question and gets a streamed answer.
2. When the AI can't answer right now, the user sees a clear message, not an endless spinner.

**Non-functional requirements**

- **Scale:** 60 requests per second at peak *(from the question)*, with headroom: the model should be at most 80% busy *(from the task)*.
- **Latency:** first words within 1,500 ms at p99 *(from the question)*.
- **Fairness:** one user can't use up the account's limit *(from the task)*.
- **Availability:** no target; the feature must fail gracefully *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Load on the model today | 60 ÷ 50 | 120% | 10 requests a second are rejected with 429. |
| With 3 instant retries | 60 × (1 + 3) ÷ 50 | up to 240 requests/s, 480% | Retries multiply the overload: a retry storm. |
| Rate limit needed | 60 ÷ 0.8 | ≥ 75 requests/s | We ask for 100. |
| Load with a limit of 100 | 60 ÷ 100 | 60% | Room for growth and bursts. |
| First words | 5 (gateway) + 20 (app) + 500 | 525 ms | Under 1,500 ms. |
| Calls per day | 60 × 86,400 × 0.3 | 1,555,200 | |
| Cost per day | 1,555,200 × (500 × $1 + 300 × $4) ÷ 1M | $2,643.84 | Unchanged by the fix: retries that fail aren't billed, but wasted ones add load. |

The 50 and 100 requests/s limits, 500 ms first token and prices are example numbers. Latency is the canvas's p99 estimate.

**What this tells us:** the real limit is the provider's quota, not our servers (the app server is 6% busy). We need more quota, retries that don't make things worse, and a fair share per user.

## 4. Identify the main flows

1. **Ask AI.** The browser calls our API gateway, which checks the user's token and their personal limit (1 request a second). The app server builds the prompt and calls the model with streaming on.
2. **The provider returns 429 or an error.** The app server waits (backoff), retries at most twice, then gives up and tells the user "The AI is busy, try again in a moment".
3. **The provider is failing for everyone.** After several failures in a row, the circuit breaker opens: for 30 seconds we don't call the provider at all and answer "busy" straight away, then try one call to see if it's back.

**Edge cases**

- **A user double-clicks:** the second request is rejected by the per-user limit (429 with `Retry-After`).
- **A script loops on the API:** the per-user limit caps it at 1 request a second.
- **Retry after a partial stream:** we don't retry once tokens have been sent to the user; we show what arrived and offer "Regenerate".

## 5. Define APIs or system interfaces

```http
POST /api/ai/ask
Authorization: Bearer <token>
{ "noteIds": ["n_12", "n_19"], "question": "What did we decide about pricing?" }

200 OK   (text/event-stream: the answer, piece by piece)
429 Too Many Requests   Retry-After: 1        (this user's limit)
503 Service Unavailable  Retry-After: 30      (provider busy or circuit open)
```

Internal: app server → provider over HTTPS with streaming. On a provider 429 the app server reads the provider's `Retry-After` and waits at least that long.

## 6. Define the data model

No new data on the request path. The per-user limit is a counter per user per second (kept by the gateway). We log one usage record per call: user, tokens, status (ok, 429, error, circuit-open), retries used.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → API gateway (authentication, 1 request/s per user) → App server → LLM API (limit 100 requests/s, streaming). The connection to the model has 2 retries with exponential backoff and jitter, a circuit breaker, and a 15-second timeout.

## 8. Deep-dive into the hardest parts

**Why instant retries hurt**

When the provider is over its limit, every request we send is rejected. Retrying at once sends the same request again into the same overload, so 60 requests become up to 240, and nearly all fail. The provider may even penalize the account.

- **Exponential backoff with jitter:** wait about 0.5 s, then 1 s, then 2 s, each with some randomness, so retries spread out instead of arriving together.
- **Circuit breaker:** after, say, 5 failures in 10 seconds, stop calling for 30 seconds and fail fast. Users get an answer ("busy") immediately instead of after three slow attempts, and the provider gets room to recover.
- **Only retry what's safe:** errors before any token was sent (429, 503, timeouts on connect).

**Raising the limit vs. reducing demand**

- **Chosen:** ask for a limit of 100. It's the cheapest fix; most providers raise limits as spending grows.
- **Alternative 1:** queue requests and feed the provider at 50/s. That works for background work, but a chat user won't wait in a queue.
- **Alternative 2:** cache answers. That helps with repeated questions (another question), but these are questions about each user's own notes, so they rarely repeat.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Higher limit:** may need a spending commitment. Worth it for a launch.
- **Per-user limit of 1/s:** stops abuse but could annoy a fast user; the page disables the button while an answer streams, so normal use never hits it.
- **Circuit breaker:** during an outage everyone gets "busy" for 30 seconds, even if a few calls might have succeeded.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Short burst over the limit | Slight delay, then the answer | Backoff retries |
| Provider outage | "AI is busy" at once | Circuit breaker, 503 with Retry-After |
| One user floods | Their extra requests get 429 | Per-user limit at the gateway |
| Model stuck | "Try again" after 15 s | Timeout |

**Security, privacy and abuse protections:** the API key stays on the server; the gateway checks authentication before any model call; per-user limits stop one account from spending the whole budget; notes sent to the model belong to the signed-in user only.

## 10. Cover operations and validate the design

**What to watch:** provider 429 rate, our own 429s per user, retries per call, circuit breaker state, model utilisation against the limit, p99 time to first token, cost per day.

**Alerts:** any provider 429s for 5 minutes; circuit breaker open; model above 80% of its limit at peak (time to ask for more).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Streamed answers | LLM API with streaming |
| Clear message when busy | 503 with Retry-After from the circuit breaker or after retries |
| 60 requests/s with headroom | Limit 100: 60% busy |
| No retry storms | ≤ 2 retries, backoff with jitter, circuit breaker |
| Fair use | 1 request/s per user at the API gateway |
| First words ≤ 1,500 ms | Canvas estimate 525 ms |

**Summary:** more quota, careful retries and per-user limits turn a launch-week failure into a feature that degrades gracefully.

**Limitations:** one app server is a single point of failure; a second provider (fallback) comes in a later question.

**If requirements grow:** watch utilisation and request more quota before reaching 80%; add a fallback provider through a model gateway; add more app server instances behind a load balancer.
