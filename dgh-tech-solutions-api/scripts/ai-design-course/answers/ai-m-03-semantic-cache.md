# A semantic cache in front of the model: model answer

## 1. Clarify the problem and scope

**What we are designing:** a cache for a travel site's assistant that reuses answers to questions that *mean* the same thing, to bring the model bill under budget.

**Users and main use cases**

- A traveler asks a general question ("how many bags can I bring in economy?") and gets an answer, often from the cache.
- Personal and time-sensitive questions always go to the model.

**Facts from the question**

- 300 questions a second at peak, averaging 30% over the day.
- An exact cache hits 5%; a semantic cache at similarity 0.95 would hit 40% with almost no wrong matches (tested on a week of questions).
- Budget $7,000 a day; first words within 1.5 s.

**Assumptions**

- 600 input and 200 output tokens per call (the question's numbers).
- Baggage and fee rules change a few times a year *(assumption)*.

**Out of scope:** booking changes and anything that reads a traveler's booking.

## 2. Define requirements

**Functional requirements**

1. Return a cached answer when a previous question was similar enough.
2. Never serve cached answers to personal or time-sensitive questions.
3. Clear cached answers when a policy changes.

**Non-functional requirements**

- **Scale:** 300 questions per second at peak *(from the question)*.
- **Latency:** first words within 1.5 s *(from the question)*.
- **Cost:** $7,000 a day *(from the question)*.
- **Quality:** wrong matches rare enough not to notice *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Questions per day | 300 × 86,400 × 0.3 | 7,776,000 | Day average, not peak. |
| Cost per model call | (600 × $1 + 200 × $4) ÷ 1M | $0.0014 | |
| Exact cache (5% hits) | 7,776,000 × 0.95 × $0.0014 | $10,342.08 | Over budget. |
| Semantic cache (40% hits) | 7,776,000 × 0.6 × $0.0014 | $6,531.84 | Under $7,000. |
| Model load at peak | 300 × 0.6 ÷ 400 limit | 45% | Down from 71%. |
| Hit latency | 2 + 20 + 25 | 47 ms | The whole answer, almost instantly. |
| Miss latency | 2 + 20 + 25 + 500 | 547 ms | Only 25 ms worse than no cache. |

Prices and speeds are the course's example numbers. Latency is the canvas's estimate.

**What this tells us:** the semantic cache saves $3,810 a day and makes 40% of answers almost instant. The cost is 25 ms on misses and the risk of a wrong match.

## 4. Identify the main flows

1. **Hit.** The app server sends the question to the semantic cache. It embeds it, finds the nearest stored question, and if similarity ≥ 0.95, returns the stored answer.
2. **Miss.** The app server calls the model, streams the answer, and stores the question's vector and the answer (unless the question is personal).
3. **Policy change.** Editors mark a topic changed (baggage); every cached answer tagged with that topic is deleted.

**Edge cases**

- **Near-identical but opposite questions** ("can I bring a knife" vs "can't I bring…"): the strict threshold and tests catch most; the evaluation set includes such pairs.
- **Personal questions** ("my booking ABC123"): a simple check (booking codes, "my", signed-in context) skips the cache.
- **Language:** cache entries are per language, so a Spanish question doesn't get an English answer.

## 5. Define APIs or system interfaces

```http
POST /api/assistant/questions
{ "question": "how many bags can I bring in economy", "language": "en" }
200 OK (streamed)
{ "answer": "…", "cached": true }
```

**Internal (semantic cache):**

- `lookup(vector, language, threshold: 0.95) → { answer, similarity } | null`
- `store(vector, language, question, answer, topics[], ttl: 7 days)`
- `invalidate(topic)`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Semantic cache | `entry(id, vector, language, question, answer, topics[], created_at)` | Expires after 7 days anyway. |
| Logs | `cache_event(question_hash, hit, similarity, matched_entry)` | To audit wrong matches. |

Topics are tagged when the answer is stored (from the retrieved policy pages or a simple classifier).

## 7. Draw the high-level design

{{diagram}}

**Question path:** Client → Load balancer → App server → Semantic cache → (miss) LLM API. Hits stop at the cache.

## 8. Deep-dive into the hardest parts

**Choosing the threshold**

Similarity runs from 0 to 1. Too low (0.8) and "economy baggage" matches "business baggage": the wrong answer, confidently. Too high (0.99) and it behaves like an exact cache. The team tested on a week of real questions: at 0.95, 40% hit and almost none were wrong. We re-run that test monthly, and sample live hits for review.

**What must never be cached**

- Anything depending on the person: their booking, their account.
- Anything depending on time: today's delays, current prices.
- Anything an unsafe answer would hurt: medical or legal advice.

**Alternatives**

- **Exact cache:** safe but only 5% hits.
- **Pre-written answers for top questions:** perfect quality for the top 100 questions; doesn't cover the long tail. A good complement.
- **A smaller model:** cuts cost per call by ~90% but may lower quality; a separate decision, tested with the evaluation set.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Savings vs wrong matches:** 40% fewer calls, at a small risk of a wrong answer.
- **Freshness:** cached answers can be up to 7 days old unless invalidated.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Cache down | Slightly slower answers; cost rises | App server skips the cache on error |
| Model down | Hits still answered; misses get an error message | 15 s timeout |
| Wrong match | A wrong answer | Strict threshold, tagging, review of samples, thumbs-down |

**Single points of failure:** the cache is one node; if it fails the system still works (at higher cost).

**Security, privacy and abuse protections:** personal questions are never stored; cache entries contain no user IDs; a user can't write into the cache directly (only model answers are stored), so the cache can't be poisoned with chosen text.

## 10. Cover operations and validate the design

**What to watch:** hit rate, cost per day, wrong-match rate from reviews, thumbs-down rate on cached vs fresh answers.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Under $7,000 a day | $6,531.84 with 40% hits |
| First words within 1.5 s | 547 ms on a miss, 47 ms on a hit |
| Few wrong matches | Threshold 0.95, tested; no personal or time-sensitive caching |
| Policy changes | Invalidation by topic; 7-day expiry |

**Summary:** a semantic cache at 0.95 similarity answers 40% of questions from earlier answers, bringing cost to $6,531.84 a day.

**Limitations:** hit rate depends on how repetitive questions are; wrong matches can't be ruled out completely.

**If requirements grow:** pre-written answers for top questions; a small model for simple questions.
