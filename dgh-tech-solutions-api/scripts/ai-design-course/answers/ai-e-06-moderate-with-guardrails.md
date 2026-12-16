# Check what goes in and comes out: model answer

## 1. Clarify the problem and scope

**What we are designing:** safety checks around a recipe site's AI cooking assistant, so harmful requests, personal data and dangerous advice are caught before they reach the model or the user.

**Users and main use cases**

- A cook asks for a recipe, a substitution or a technique, and reads the streamed answer.

**Facts from the question**

- 2,500 messages a second at peak.
- Some users paste personal details or try to get dangerous advice (for example unsafe home canning).
- Today nothing is checked in either direction.

**Assumptions**

- "Dangerous" here means food-safety risks, self-harm, and attempts to make the assistant ignore its instructions (prompt injection) *(assumption)*.
- Over a day, traffic averages 30% of the peak *(from the question's requirements)*.

**Out of scope:** user accounts, recipe storage, human review of every conversation.

## 2. Define requirements

**Functional requirements**

1. Check each message before the model sees it: block injection attempts and unsafe requests; remove personal data.
2. Check each answer before the user sees it: block unsafe advice and leaked instructions.
3. Tell the user kindly when something was blocked.

**Non-functional requirements**

- **Scale:** 2,500 messages per second at peak *(from the question)*.
- **Latency:** first words within 1,000 ms at p99 *(from the question)*.
- **Safety:** checks run on every message and answer *(from the task)*; false blocks should be rare *(assumption: under 1%)*.
- **Privacy:** personal data (phone numbers, addresses) is removed before the model and not logged *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Guardrail instances | 2,500 ÷ 2,000 per instance | 1.25 → 2 | 62.5% busy. One would be overloaded. |
| Added latency | 30 ms (input) + 30 ms (output) | 60 ms | |
| First words | 2 + 20 + 60 + 500 | 582 ms | Under 1,000 ms. |
| App servers | 2,500 ÷ 1,000 per instance | 3 → 4 | 62.5% busy (at 3 they'd be 83%, which the canvas counts as slow). |
| Model load | 2,500 ÷ 4,000 | 62.5% | |
| Calls per day | 2,500 × 86,400 × 0.3 | 64,800,000 | |
| Cost per day | 64,800,000 × (500 × $1 + 300 × $4) ÷ 1M | $110,160 | Large: the site's scale, not the guardrails. Blocked inputs save calls. |

Capacities (2,000 checks/s per guardrail instance, 30 ms each) and prices are the canvas's example numbers. Latency is the canvas's p99 estimate.

**What this tells us:** safety checks cost 60 ms and two small instances, about a tenth of the latency budget. There's no reason to skip them.

## 4. Identify the main flows

1. **Input check.** The app server sends the message to the guardrails. They look for injection patterns ("ignore previous instructions"), unsafe topics and personal data. Results: allow, allow with personal data masked, or block.
2. **Model call.** Allowed messages go to the model with streaming on.
3. **Output check while streaming.** The app server buffers the answer in small chunks (a sentence or two), sends each chunk to the output check, and forwards it to the user only if it passes. If a chunk fails, the stream stops with a safe message: "I can't help with that safely. For home canning, follow tested guidance from…".

**Edge cases**

- **False block of a normal question** ("how do I kill yeast?"): the user can rephrase; blocked messages are sampled and reviewed to tune the checks.
- **Guardrails down:** fail *closed* for output (don't show unchecked answers) and *open* for input with a stricter output check *(assumption)*, so the assistant degrades rather than becoming unsafe.
- **Injection hidden in a pasted recipe:** the input check scans all user-provided text, not just the question.

## 5. Define APIs or system interfaces

```http
POST /api/assistant/messages
{ "text": "Can I swap butter for oil in brownies?" }

200 OK  (text/event-stream)
data: {"delta": "Yes. Use about ¾ of the amount…"}
data: {"done": true}

200 OK  (blocked)
data: {"blocked": true, "message": "I can't help with that safely…"}
```

**Internal guardrails API:**

- `POST /check/input { text } → { action: allow | mask | block, masked_text?, reasons[] }`
- `POST /check/output { text } → { action: allow | block, reasons[] }`

## 6. Define the data model

No conversation storage in scope. We log check outcomes without message text: time, action, reason codes, latency. Blocked messages are sampled (1%), with personal data masked, for review *(assumption)*.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App servers (4) → Guardrails (2 instances, input and output checks) and LLM API (streaming). The canvas estimates 582 ms to the first words.

## 8. Deep-dive into the hardest parts

**Checking a streamed answer**

A streamed answer is shown as it's written, but the output check needs text to look at. Options:

- **Chosen:** check in chunks of a sentence or two. The user sees words a little later (one chunk plus 30 ms), and a harmful sentence is never shown.
- **Alternative 1:** check the whole answer first. Safest, but it removes the benefit of streaming (several seconds of waiting).
- **Alternative 2:** show tokens immediately and retract on failure. Fast, but the user may already have read the harmful part.

**What guardrails can't do**

Classifiers miss things, and attackers adapt. So:

- the model's own instructions also refuse unsafe topics;
- the assistant can only write text, so it has no actions to misuse;
- answers are shown as plain text;
- sampled reviews feed new rules.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **+60 ms and two instances** for checks on everything. Cheap compared with the model.
- **Strict vs. permissive rules:** stricter blocks more harm and more normal questions. We tune it on reviewed samples.
- **Chunked output checks:** slightly less smooth streaming, but nothing unchecked is shown.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| One guardrail instance down | Nothing (the other has room for 2,000/s, close to peak) | 2 instances; add a third for full headroom at peak |
| All guardrails down | "Assistant unavailable" | Fail closed: no unchecked answers |
| Model down | "Try again later" | Timeout, friendly error |

**Security, privacy and abuse protections:** personal data masked before the model and kept out of logs; injection checks on all user text; rate limits per visitor; the API key in a secrets manager.

## 10. Cover operations and validate the design

**What to watch:** block rate by reason, false-block rate from reviews, guardrail latency and utilisation, time to first words, share of answers stopped mid-stream.

**Alerts:** block rate doubles in an hour (an attack, or a bad rule change); guardrail utilisation above 80%; p99 first words above 1,000 ms.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Check every message | Input check before the model |
| Check every answer | Output check on each chunk |
| Kind message when blocked | Safe message instead of the answer |
| 2,500 messages/s | Guardrails 62.5%, app servers 62.5%, model 62.5% |
| First words ≤ 1,000 ms | Canvas estimate 582 ms |
| Personal data protected | Masked before the model; not logged |

**Summary:** input and output guardrails on every message, sized for peak, add 60 ms and stop most harmful content before it reaches the model or the user.

**Limitations:** classifiers make mistakes both ways; two instances leave little room if one fails at peak.

**If requirements grow:** a third guardrail instance for failure headroom; topic-specific checks (food safety rules); human review queues for borderline answers.
