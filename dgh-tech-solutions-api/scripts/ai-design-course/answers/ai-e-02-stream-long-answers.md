# Stream a long answer: model answer

## 1. Clarify the problem and scope

**What we are designing:** the request path of a writing assistant that turns a user's notes into an email draft of up to 800 tokens (about 600 words).

**Users and main use cases**

- A user types a few notes, presses "Draft", and reads the email as it is written.
- The user stops a draft halfway if it's going the wrong way.

**Facts from the question**

- Before calling the model, the app server calls a third-party tone analysis API, which usually takes 300 ms.
- The model takes 500 ms to the first token and writes 50 tokens a second; drafts are up to 800 tokens.
- Users wait over 16 seconds before seeing anything.

**Assumptions**

- The tone hint improves drafts but isn't essential: a draft without it is still useful *(assumption)*.
- Users are signed in to the product already *(assumption)*.

**Out of scope:** sending the email, saving drafts, choosing the model.

## 2. Define requirements

**Functional requirements**

1. Produce a draft from the user's notes.
2. Show the draft word by word as it is written.
3. Let the user stop a draft.

**Non-functional requirements**

- **Scale:** 40 draft requests per second at peak; over a day, traffic averages 30% of the peak *(from the question)*.
- **Latency:** the first words appear within 800 ms at p99 *(from the question)*. The full draft may take longer, because the user is reading.
- **Availability:** no target in the question; a draft can be retried *(assumption)*.
- **Cost:** no budget in the question, but we estimate it so the product owner knows *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Full draft time | 800 tokens ÷ 50 tokens/s | 16 s | Too long to wait with a blank screen. |
| First words today | 2 (load balancer) + 20 (app) + 300 (tone API) + 500 + 16,000 | 16,822 ms | Everything is waited for before anything shows. |
| First words, streaming, tone call capped at 100 ms | 2 + 20 + 100 + 500 | 622 ms | Under 800 ms. |
| Drafts streaming at once | 40/s × 16.5 s | ≈ 660 | Each app server holds hundreds of open connections. |
| Model load | 40 ÷ 100 requests/s | 40% | The rate limit is fine. |
| Calls per day | 40 × 86,400 × 0.3 | 1,036,800 | |
| Cost per day | 1,036,800 × (400 × $1 + 800 × $4) ÷ 1M | $3,732.48 | Output is 89% of it; worth reviewing the 800-token cap later. |

Times, the rate limit and prices are the canvas's example numbers. Latency figures are the canvas's p99 estimates (it adds each block's time on the slowest path); real p99 must be measured.

**What this tells us:** the fix is about *when* the user sees words, not how fast the model is. Streaming removes the 16 s of writing time from the wait, and the tone call must be capped because it sits before the first token.

## 4. Identify the main flows

1. **Draft an email.** The browser sends the notes. The app server asks the tone API for a hint, waiting at most 100 ms; if there's no answer by then, it carries on without one. It calls the model with streaming on and forwards each piece to the browser as it arrives.
2. **Stop a draft.** The user presses Stop; the browser closes the stream; the app server cancels the model call, so we stop paying for unread tokens.

**Edge cases**

- **Tone API slow or down:** skipped after 100 ms; the draft is written without the hint.
- **Stream breaks halfway** (network drop): the page keeps what arrived and offers "Continue" or "Regenerate".
- **User presses Draft twice:** the first stream is cancelled before the second starts.
- **Model never starts:** a 30-second timeout ends the call with "Please try again".

## 5. Define APIs or system interfaces

```http
POST /api/drafts
Content-Type: application/json
{ "notes": "thank Sam for the demo; propose call next Tuesday", "tone": "friendly" }

200 OK
Content-Type: text/event-stream
data: {"delta": "Hi Sam,"}
data: {"delta": "\n\nThank you for the demo yesterday…"}
data: {"done": true, "toneHintUsed": false}
```

The draft streams as Server-Sent Events. Closing the connection stops the draft. `toneHintUsed: false` tells the page the hint was skipped.

Errors: `400` for empty or over-long notes; `429` if a user starts more than 10 drafts a minute *(assumption)*; `503` if the model is unavailable.

**Internal calls:** tone API (HTTPS, 100 ms timeout, fallback = no hint); model provider (HTTPS, `stream: true`, `max_tokens: 800`).

## 6. Define the data model

Nothing new is stored on this path; drafts live only in the user's editor until they save or send *(assumption)*. We log one usage record per draft: user, input and output tokens, whether the tone hint was used, time to first token. Those records feed the cost and latency dashboards.

## 7. Draw the high-level design

{{diagram}}

**Draft path:** Client → Load balancer → App server (2 instances) → Tone analysis API (100 ms timeout, fallback) → LLM API (streaming). The canvas estimates 622 ms to the first words.

**Why two app servers:** 40 requests/s is only 2% of their capacity, but each holds hundreds of open streams for 16 seconds, and two copies mean one restart doesn't cut every draft *(assumption)*.

## 8. Deep-dive into the hardest parts

**The first-token budget**

Everything that happens before the model's first token adds to the wait: network hops, the tone call, and the model's own start-up time. The model alone uses 500 ms of the 800 ms budget, so the rest of the path has about 300 ms. The tone call usually takes 300 ms by itself, so it must be capped.

- **Chosen:** a 100 ms timeout with a fallback. Most of the time we still get the hint; when the API is slow, the draft starts without it.
- **Alternative 1:** call the tone API in parallel with the model. That isn't possible here, because the hint goes into the prompt.
- **Alternative 2:** drop the tone API. That's simpler, but loses quality the product team wants.
- **Alternative 3:** compute the tone from the notes while the user is still typing, so it's ready on "Draft". This is a good later improvement.

**Long-lived connections**

Streaming means each request holds a connection open for up to 16 seconds. At 40 drafts a second that is about 660 open streams. App servers and load balancers must allow long idle-free connections (timeouts above 30 seconds) and must not buffer the response, or streaming silently turns back into waiting.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Streaming:** much better perceived speed, at the cost of long-lived connections and harder error handling mid-answer.
- **Capped tone call:** a few drafts miss the hint, but none wait for it.
- **800-token cap:** long enough for any email, but it drives cost ($3,732 a day). Lowering it to 500 would save about a third, if drafts rarely need more.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Tone API slow or down | Nothing; the draft has no tone hint | 100 ms timeout with fallback |
| Model slow to start | Spinner, then "Please try again" after 30 s | Timeout on the model call |
| Stream breaks | Partial draft kept, "Continue" button | Client keeps received text |
| One app server restarts | Its open drafts stop; the user retries | Second instance takes new drafts |

**Security, privacy and abuse protections**

- The API keys for both providers stay on the server (secrets manager) *(assumption)*.
- Per-user draft limit stops scripts using the feature as a free text generator.
- The draft is shown as plain text in the editor, never run as HTML.
- Notes may contain personal data; check that neither provider stores or trains on it.

## 10. Cover operations and validate the design

**What to watch:** time to first token (p50, p99), full draft time, share of drafts without the tone hint, tone API latency, model errors and 429s, open streams per app server, tokens and cost per day.

**Alerts:** p99 first words above 800 ms for 10 minutes; tone API skipped on more than 20% of drafts; cost per hour above 1/24 of the expected daily spend.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Draft from notes | App server → LLM API with the notes and an optional tone hint |
| Word by word | Streaming on, forwarded as Server-Sent Events |
| Stop a draft | Closing the stream cancels the model call |
| 40 drafts/s | Model 40% of its rate limit; app servers 2% |
| First words ≤ 800 ms | Canvas estimate 622 ms |

**Summary:** streaming plus a capped tone call take the first words from about 17 seconds to about 0.6 seconds without changing the model.

**Limitations:** the full draft still takes 16 seconds; the tone hint is sometimes missing; cost is high for long drafts.

**If requirements grow:** compute the tone hint while the user types; lower the output cap or use a smaller model for short emails; add instances as open streams grow.
