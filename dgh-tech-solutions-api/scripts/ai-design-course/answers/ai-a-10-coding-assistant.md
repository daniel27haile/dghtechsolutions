# Code completions under 250 ms: model answer

## 1. Clarify the problem and scope

**What we are designing:** the service behind an editor plug-in that suggests the next lines of code while a developer types, fast enough to be useful.

**Users and main use cases**

- A developer pauses typing; a gray suggestion appears; Tab accepts it.
- The developer keeps typing; the stale request is cancelled.

**Facts from the question**

- 2,000 completion requests a second at peak; about 30 output tokens each.
- A small code model on our own GPUs: 80 ms to the first token, 300 tokens a second per answer.
- Suggestions after 250 ms are useless. Budget $6,000 a day.

**Assumptions**

- A cache of recent completions hits 20% (the same file prefix requested again after small edits) *(the question's number)*.
- Context sent: the current file around the cursor plus a few related snippets *(assumption)*.

**Out of scope:** chat about code; indexing the whole repository.

## 2. Define requirements

**Functional requirements**

1. Return a short completion for the code around the cursor.
2. Cancel requests the developer has typed past.

**Non-functional requirements**

- **Latency:** p99 of 250 ms *(from the question)*.
- **Scale:** 2,000 requests per second *(from the question)*.
- **Cost:** $6,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Writing time | 30 tokens ÷ 300 per second | 100 ms | |
| Unbatched path | 2 + 20 + 1 (cache) + 80 + 100 | 203 ms | Under 250. |
| Batched path | 203 + 50 | 253 ms | Over 250. |
| Completions per GPU (unbatched) | 700 ÷ 30 | 23.3 a second | |
| GPUs with cache | 2,000 × 0.8 ÷ 23.3 ÷ 0.8 | 86 (80%) | $4,128 a day. |
| GPUs without cache | 2,000 ÷ 23.3 ÷ 0.8 | 108 | $5,184 a day. |
| Batched (if allowed) | 1,600 ÷ 70 ÷ 0.8 | 29 | $1,392, but too slow. |

GPU numbers are the course's examples.

**What this tells us:** the 250 ms budget costs about $2,700 a day in extra GPUs versus batching. That's the price of useful suggestions.

## 4. Identify the main flows

1. **Request.** After a short pause in typing (about 75 ms), the plug-in sends the code around the cursor. The app server checks the cache by a hash of the prefix; on a miss, calls the model.
2. **Cancel.** If the developer types again, the plug-in cancels the request; the server stops generation, freeing the GPU.
3. **Show.** The completion is shown only if it still matches what's typed.

**Edge cases**

- **Very large files:** only the nearby window is sent; long context slows the first token.
- **Bursts** (many developers starting at 9 a.m.): requests beyond capacity are dropped rather than queued; a late suggestion is worthless.
- **Secrets in code:** completions are never stored with the code text.

## 5. Define APIs or system interfaces

```http
POST /v1/completions
{ "prefix": "…", "suffix": "…", "language": "typescript", "maxTokens": 30 }
200 OK  { "completion": "return items.filter(i => i.active);", "cached": false }
```

The plug-in cancels by closing the request; the server treats a closed connection as "stop".

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Cache | `hash(prefix, suffix, language) → completion` | 5-minute expiry. |
| Metrics | latency, accept rate, cancel rate | No code text. |

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App servers → Completion cache → (miss) Code model (86 GPUs, unbatched). 203 ms.

## 8. Deep-dive into the hardest parts

**Batching vs the budget**

Batching triples each GPU's throughput but makes each request wait for a batch. At 253 ms, every batched suggestion would be too late. Options: no batching (our choice), or very small batches with a shorter wait (if the server supports a 10–20 ms window), which would recover some throughput while staying under 250 ms.

**Cutting work you'll throw away**

Many requests are cancelled because the developer keeps typing. Stopping generation on cancel and the short typing pause both save GPU time, often a large share of requests.

**Alternative:** a hosted API: no GPUs to run, but its 500 ms first token alone breaks the budget.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **No batching:** fast, about 3× the GPUs.
- **Small model:** fast and cheap; less capable than a large one for long completions.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| GPUs overloaded | No suggestion that time | Drop instead of queue |
| A GPU fails | Nothing | 86 GPUs |
| Cache down | Slower, more GPU load | Fallback to the model |

**Single points of failure:** none; app servers run 3 instances.

**Security, privacy and abuse protections:** code isn't stored or used for training without permission; secrets detected in suggestions are dropped; per-user rate limits.

## 10. Cover operations and validate the design

**What to watch:** p99 latency, accept rate, cancel rate, GPU utilisation, dropped requests.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| p99 ≤ 250 ms | 203 ms, unbatched |
| 2,000 requests/s | 86 GPUs at 80% after a 20% cache |
| $6,000 a day | $4,128 |

**Summary:** a small code model on 86 unbatched GPUs, behind a cache, answers in 203 ms; cancelling stale requests saves GPU time.

**Limitations:** many GPUs per request compared with batched serving.

**If requirements grow:** small batch windows; speculative decoding; a larger model for explicit "complete this function" requests.
