# Smart reply suggestions: model answer

## 1. Clarify the problem and scope

**What we are designing:** three short suggested replies ("Sounds good!", "On my way") under each new message in a messaging app, shown fast or not at all.

**Users and main use cases**

- A user receives a message and taps a suggestion instead of typing.

**Facts from the question**

- Suggestions must appear within 300 ms, or not at all.
- Each call sends the last few messages (about 200 tokens) and gets about 30 tokens back.

**Assumptions**

- Suggestions are requested only when the app is open on that chat *(assumption)*.
- Users have opted in to smart replies *(assumption)*.

**Out of scope:** full AI-written replies, end-to-end encrypted chats (where the server can't read messages; suggestions would have to run on the phone).

## 2. Define requirements

**Functional requirements**

1. Show three short reply suggestions for a new message.
2. Show nothing if they aren't ready in time.

**Non-functional requirements**

- **Scale:** 2,000 suggestion requests per second at peak; over a day, traffic averages 30% of the peak *(from the question)*.
- **Latency:** 300 ms at p99, or no suggestions *(from the question)*.
- **Cost:** $2,000 a day or less *(from the question)*.
- **Privacy:** messages sent to the model are not stored by us or the provider *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Large model | Small fast model |
| --- | --- | --- | --- |
| Time on the model | first token + 30 tokens ÷ speed | 500 + 600 = 1,100 ms | 150 + 100 = 250 ms |
| Whole path | + 2 (load balancer) + 20 (app) | 1,122 ms | 272 ms |
| Calls per day | 2,000 × 86,400 × 0.3 | 51,840,000 | 51,840,000 |
| Cost per call | (200 × in + 30 × out) ÷ 1M | $0.00032 | $0.000032 |
| Cost per day | calls × cost per call | $16,588.80 | $1,658.88 |
| Model load | 2,000 ÷ 3,000 | 67% | 67% |
| App servers | 2,000 ÷ 3,000 | 67% | 67% |

The small fast model ($0.10 / $0.40 per million tokens, 150 ms to the first token, 300 tokens/s) uses example numbers from the task. Latency is the canvas's p99 estimate.

**What this tells us:** only a small, fast model fits a 300 ms budget, and it's also the only one within the cost budget.

## 4. Identify the main flows

1. **New message arrives.** The app asks for suggestions. The app server sends the last few messages to the small model, asking for three replies of at most 6 words in a fixed format.
2. **In time.** The answer arrives within 250 ms; the app server checks the format and returns the three suggestions.
3. **Too slow.** At 250 ms the app server gives up (timeout with fallback) and returns an empty list; the app shows no suggestions.

**Edge cases**

- **The user starts typing first:** the app ignores suggestions that arrive after typing begins.
- **Unsuitable suggestion** (rude, or making a commitment such as "Yes, I'll pay"): a short block-list and rules filter them out.
- **Sensitive conversations** (medical, financial): suggestions are limited to neutral replies *(assumption)*.
- **Model down:** every request falls back to nothing; the chat works normally.

## 5. Define APIs or system interfaces

```http
POST /api/chats/ch_19/suggestions
{ "messageId": "m_7781" }

200 OK
{ "suggestions": ["Sounds good!", "On my way", "Can we do 7?"] }

200 OK   (timeout or model unavailable)
{ "suggestions": [] }
```

An empty list is a normal answer, not an error, so the app never shows an error for a missing extra.

## 6. Define the data model

Nothing is stored for suggestions. We log only counts: shown, tapped, timed out (no message text). The tap rate is the quality measure.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App servers (3) → Small fast model, with a 250 ms timeout and a fallback (no suggestions). The canvas estimates 272 ms.

## 8. Deep-dive into the hardest parts

**Designing for "fast or nothing"**

A suggestion that arrives late is worse than none, because it jumps under the user's thumb as they type. So:

- **Timeout with fallback:** at 250 ms we stop waiting. The p99 path is therefore capped at 272 ms whatever the model does.
- **No streaming:** three short replies are shown together; streaming them word by word would look jumpy.
- **No retries:** there's no time for a second attempt.

**Model choice**

- **Chosen:** a small, fast model. It starts writing in 150 ms and writes 300 tokens a second, enough for good short replies.
- **Alternative: a model on the phone.** No network time and no messages leave the phone (needed for encrypted chats), but it needs a capable phone and more engineering. Worth it if privacy rules require it.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Small model:** less clever suggestions, but fast and affordable. The tap rate shows if they're good enough.
- **Timeout with fallback:** some users see no suggestions at busy moments. That's acceptable by definition.
- **Server-side model:** simpler, but message text leaves the phone.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Model slow | No suggestions | 250 ms timeout, fallback |
| Model down | No suggestions | Same |
| Bad suggestion | Filtered out | Block-list and rules |

**Security, privacy and abuse protections:** users opt in; message text is sent only for the current chat and never logged; the provider must not keep or train on it; suggestions never include commitments to pay or share details.

## 10. Cover operations and validate the design

**What to watch:** share of requests that time out, tap rate, p99 latency, cost per day, model utilisation.

**Alerts:** timeouts above 5% (users mostly see nothing); cost pace over budget.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Three suggestions | Small model, fixed format, filter |
| Nothing if late | 250 ms timeout with fallback |
| 2,000 requests/s | Model and app servers 67% busy |
| ≤ 300 ms | Canvas estimate 272 ms |
| ≤ $2,000 a day | Canvas estimate $1,658.88 |

**Summary:** a small, fast model and a hard timeout with "show nothing" as the fallback make suggestions quick, cheap and never in the way.

**Limitations:** suggestions are generic; messages leave the phone.

**If requirements grow:** on-device models for encrypted chats; cache suggestions for very common messages ("thanks!").
