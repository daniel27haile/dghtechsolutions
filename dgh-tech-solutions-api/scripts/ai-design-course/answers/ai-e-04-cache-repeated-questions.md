# Cache repeated questions: model answer

## 1. Clarify the problem and scope

**What we are designing:** a bank's help bot that answers general questions (fees, opening hours, how to order a card) without paying the model for the same answer thousands of times.

**Users and main use cases**

- A customer taps a suggested question ("What are the overdraft fees?") or types their own.

**Facts from the question**

- 60% of questions are word-for-word repeats of about 200 common ones, because the bot shows suggestion buttons.
- Each call sends 400 input tokens and gets up to 200 back.
- The bill is about three times the $600 daily budget.

**Assumptions**

- The bot answers general questions only; questions about a customer's own account go to a separate, signed-in flow *(assumption)*.
- Fees and policies change at most daily, and a change is published ahead of time *(assumption)*.

**Out of scope:** account-specific answers, human handover, other languages.

## 2. Define requirements

**Functional requirements**

1. Answer general banking questions.
2. Give the same, current answer to the same question.

**Non-functional requirements**

- **Scale:** 40 questions per second at peak; over a day, traffic averages 30% of the peak *(from the question)*.
- **Latency:** first words within 1,500 ms at p99 *(from the question)*.
- **Cost:** $600 a day or less *(from the question)*.
- **Correctness:** a cached answer must not outlive a policy change by more than a day *(assumption)*.
- **Privacy:** nothing personal is ever cached *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Questions per day | 40 × 86,400 × 0.3 | 1,036,800 | |
| Cost per call | (400 × $1 + 200 × $4) ÷ 1M | $0.0012 | |
| Cost today | 1,036,800 × $0.0012 | $1,244.16 | About twice the budget. |
| Most calls the budget allows | $600 ÷ $0.0012 | 500,000 | At least 52% must be answered without the model. |
| Calls with 60% hits | 1,036,800 × 0.4 | 414,720 | |
| Cost with the cache | 414,720 × $0.0012 | $497.66 | Under budget. |
| Model load at peak | 40 × 0.4 ÷ 50 | 32% | |
| First words (a miss) | 20 + 1 + 500 | 521 ms | A hit returns in about 21 ms. |

Prices, limits and times are the canvas's example numbers; the 60% hit rate comes from the question. Latency is the canvas's p99 estimate, which counts misses because more than 1% of questions miss.

**What this tells us:** the repetition the suggestion buttons create is the saving. One cache halves the bill.

## 4. Identify the main flows

1. **A repeated question (hit).** The app server normalizes the text (trim, lower case), looks it up in the cache, finds the answer and returns it at once.
2. **A new question (miss).** The cache has nothing; the question goes to the model, the answer streams to the customer, and the app server stores the finished answer in the cache with a 24-hour expiry.

**Edge cases**

- **Policy change:** when fees change, the content team clears the cached answers (or the cache is cleared on deployment), so no stale fee is shown for long.
- **Personal question** ("why was I charged?"): detected by a simple check and never cached; the bot points to the signed-in flow.
- **Many customers ask the same new question at once:** only one model call fills the cache; the others wait for it (request coalescing) *(assumption)*.
- **Cache down:** questions go straight to the model; slower and pricier, but working.

## 5. Define APIs or system interfaces

```http
POST /api/help/ask
{ "question": "What are the overdraft fees?" }

200 OK  (text/event-stream for a fresh answer; a cached answer is sent as one event)
data: {"delta": "Our overdraft fee is…", "cached": true}
data: {"done": true}
```

Errors: `400` for empty or over-long questions; `429` per-visitor limit; `503` if the model is unavailable and there's no cached answer.

**Internal:** `GET cache[key]` / `SET cache[key] = answer, TTL 86,400 s`, where the key is a hash of the normalized question plus the prompt version (so a new prompt never serves old answers).

## 6. Define the data model

| Item | Key | Value | Expiry |
| --- | --- | --- | --- |
| Cached answer | hash(normalized question + prompt version) | answer text, created time | 24 hours |

About 200 common questions plus a long tail: a few thousand entries of about 1 KB, a few MB in total. That fits one cache node easily.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → App server → Answer cache → LLM API. The cache passes only misses (40%) to the model.

## 8. Deep-dive into the hardest parts

**What makes a good cache key**

An exact-match cache only hits when the key is identical. Normalizing (lower case, trimmed spaces, no trailing "?") catches small differences. Including the prompt version in the key means changing the bot's instructions automatically starts a fresh set of answers.

- **Alternative: semantic cache.** Match questions by meaning ("what's the fee for going overdrawn?"). It catches far more repeats, but risks answering a *different* question with a similar wording. That's a Medium question; the exact cache is the safe first step.

**Keeping answers current**

- A 24-hour TTL bounds staleness to a day.
- For fee changes, clearing the cache on publish makes it immediate.
- **Alternative:** a short TTL (an hour). Fresher, but more misses and more cost. Daily changes don't need it.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cache:** halves cost and makes common answers instant, but adds a part to run and a staleness window.
- **Exact matching:** never wrong about *which* question it answers, but misses paraphrases.
- **Cached answers don't vary:** usually a benefit for a bank (consistency).

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Cache down | Slower answers | Questions fall through to the model (monitor cost) |
| Model down | Common questions still answered | Cached answers keep working |
| Wrong answer cached | Same wrong answer repeated | Clear that entry; cache only general questions |

**Single points of failure:** one app server and one cache node. No availability target is given; a second app server and a cache replica are the next step.

**Security, privacy and abuse protections:** never cache anything personal (questions that mention accounts, names or numbers skip the cache); the API key stays on the server; per-visitor limits stop scripts.

## 10. Cover operations and validate the design

**What to watch:** hit rate (alert if it drops below 50%, which would push cost over budget), cost per day, model calls per second, p99 time to first words for hits and misses, cache memory.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Answer general questions | Cache, then the model on a miss |
| Same current answer | Exact-match key, 24-hour TTL, clear on policy change |
| 40 questions/s | Model 32% busy |
| First words ≤ 1,500 ms | Canvas estimate 521 ms (a miss) |
| ≤ $600 a day | Canvas estimate $497.66 |
| Nothing personal cached | Personal questions skip the cache |

**Summary:** the suggestion buttons make questions repeat; an answer cache in front of the model turns that into a 60% saving.

**Limitations:** paraphrased questions still reach the model; single app server and cache node.

**If requirements grow:** a semantic cache for paraphrases; a second app server and cache replica; pre-fill the cache with the 200 common answers after each policy change.
