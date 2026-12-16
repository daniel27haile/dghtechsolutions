# Pick a model size for the job: model answer

## 1. Clarify the problem and scope

**What we are designing:** the model choice for sorting help-desk tickets into 12 categories, so the agent screen gets a category fast and the bill stays within budget.

**Users and main use cases**

- A ticket arrives; the system assigns a category; a support agent sees it on their screen and routes the ticket.

**Facts from the question**

- Each call sends 1,000 input tokens (the ticket and instructions) and gets back about 20 (a category name).
- On a 500-ticket test set: large model 96% correct, small model 94%. The team needs 92%.
- The agent screen waits for the category.

**Assumptions**

- Example prices: large $1 / $4 per million tokens, 500 ms to the first token and 50 tokens/s. Small $0.10 / $0.40, 300 ms and 150 tokens/s *(from the task)*.
- A wrong category costs an agent a few seconds to fix *(assumption)*.

**Out of scope:** writing replies, priority scoring.

## 2. Define requirements

**Functional requirements**

1. Assign one of 12 categories to each ticket.
2. Return only the category name, in a fixed format.

**Non-functional requirements**

- **Scale:** 200 tickets per second at peak; over a day, 30% of the peak on average *(from the question)*.
- **Latency:** the category within 800 ms at p99 *(from the question)*.
- **Cost:** $700 a day or less *(from the question)*.
- **Quality:** at least 92% correct on the test set *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Large model | Small model |
| --- | --- | --- | --- |
| Calls per day | 200 × 86,400 × 0.3 | 5,184,000 | 5,184,000 |
| Cost per call | input × price + output × price | (1,000 × $1 + 20 × $4) ÷ 1M = $0.00108 | (1,000 × $0.10 + 20 × $0.40) ÷ 1M = $0.000108 |
| Cost per day | calls × cost per call | $5,598.72 | $559.87 |
| Time | 20 (app) + first token + 20 tokens ÷ speed | 20 + 500 + 400 = 920 ms | 20 + 300 + 133 = 453 ms |
| Test-set accuracy | from the question | 96% | 94% |
| Model load | 200 ÷ 300 rate limit | 67% | 67% |

The prices, speeds and accuracies are example numbers from the question; real ones must be measured on your own test set. Latency is the canvas's p99 estimate.

**What this tells us:** the large model fails both the budget (8×) and the deadline. The small one meets every requirement, including quality.

## 4. Identify the main flows

1. **Classify a ticket.** The app server builds the prompt (instructions with the 12 categories and one short example each, plus the ticket text) and calls the small model with `max_tokens: 50`. It checks that the answer is exactly one of the 12 names; if not, it retries once, then falls back to "Unsorted".
2. **Agent overrides.** If an agent changes the category, the change is recorded. Those corrections become new test-set entries.

**Edge cases**

- **Ticket in another language:** the instructions say to classify any language; the test set includes some.
- **Ticket fits two categories:** the instructions define a priority order.
- **Model reply isn't a category:** one retry, then "Unsorted" for an agent to handle.
- **Very long ticket:** only the first 800 words are sent, keeping input near 1,000 tokens.

## 5. Define APIs or system interfaces

```http
POST /api/tickets/t_4410/classify
200 OK
{ "ticketId": "t_4410", "category": "billing", "model": "small-v1" }
```

Errors: `422` if the model never returns a valid category (the ticket is left "Unsorted"); `503` if the model is unavailable.

**Model output format:** a single line containing one of the 12 category names.

## 6. Define the data model

| Table | Fields | Notes |
| --- | --- | --- |
| `ticket_categories` | `ticket_id`, `category`, `model_version`, `overridden_by`, `created_at` | Overrides measure live accuracy. |
| `test_set` | `ticket_text`, `correct_category` | 500+ labeled tickets, growing from overrides. |

## 7. Draw the high-level design

{{diagram}}

**Path:** Client (agent screen) → App server → Small model (2-second timeout). The canvas estimates 453 ms.

## 8. Deep-dive into the hardest parts

**Choosing a model with evidence**

Bigger models are better on average, but "good enough for this task" is what matters. Here the decision rests on three numbers measured the same way:

- quality on the same test set;
- cost per day;
- latency.

The small model is 2 points less accurate, still above the bar, 10× cheaper and twice as fast.

- **Alternative 1: route by difficulty.** Send most tickets to the small model and escalate low-confidence ones to the large model. This gets near-large quality at near-small cost, but adds complexity we don't need at 94%.
- **Alternative 2: fine-tune a small model** on our own labeled tickets. Possibly more accurate still, but it needs a training pipeline (an Advanced question).

**Keeping it good**

Accuracy can drift when ticket topics change (a new product). Agent overrides show live accuracy daily; if it falls below 92% for a week, we review the categories and instructions and re-test.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Small model:** 90% cheaper and 470 ms faster, for 2 points of accuracy; agents fix the rest in seconds.
- **Short output:** the 50-token cap keeps every answer fast and cheap.
- **Single model:** simple; no fallback if the provider is down.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Model slow | "Unsorted" after 2 s; agent picks | Timeout |
| Invalid reply | "Unsorted" | Format check, one retry |
| Accuracy drifts | More agent overrides | Daily override rate, re-test |

**Security, privacy and abuse protections:** tickets contain customer details, so the provider must not retain or train on them; the API key is in a secrets manager; only the category is stored from the model's reply.

## 10. Cover operations and validate the design

**What to watch:** override rate by category (live accuracy), invalid-reply rate, p99 latency, cost per day, model utilisation.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| One of 12 categories | Instructions + format check + "Unsorted" fallback |
| 200 tickets/s | Model 67% of its limit |
| ≤ 800 ms | Canvas estimate 453 ms |
| ≤ $700 a day | Canvas estimate $559.87 |
| ≥ 92% correct | 94% on the test set; overrides monitored |

**Summary:** for a simple, well-defined task, the small model meets the quality bar at a tenth of the cost and half the time.

**Limitations:** no fallback provider; single app server.

**If requirements grow:** route uncertain tickets to the large model; fine-tune on overrides; add a fallback provider.
