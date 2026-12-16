# A chat box that calls an LLM: model answer

## 1. Clarify the problem and scope

**What we are designing:** an "Ask our assistant" chat box on a software company's help pages. A visitor types a question about the product and gets an answer written by a hosted AI model (an *LLM API*: a large language model run by a provider and called over the internet).

**Users and main use cases**

- A visitor asks a question and reads the answer as it appears.
- A visitor asks a follow-up in the same conversation.

**Facts from the question**

- The first version calls the provider straight from the web page, with the API key in the page's code.
- It waits for the whole answer, and lets the model write up to 1,000 tokens (about 750 words).
- Each message sends about 600 input tokens: instructions, the question and a little history.

**Assumptions**

- Visitors don't need to sign in; we identify a conversation with an anonymous session cookie *(assumption)*.
- The assistant answers from what the model already knows plus our instructions. Answering from the company's own documents (retrieval) is a later question *(assumption)*.
- Conversations are kept for 30 days to investigate complaints, then deleted *(assumption)*.

**Out of scope:** answering from our own documents, taking actions (refunds, account changes), handing over to a human agent, other languages.

## 2. Define requirements

**Functional requirements**

1. A visitor sends a message and gets an answer from the model.
2. The answer appears word by word as it is written.
3. Follow-up questions see the recent conversation.
4. The browser never holds the provider's API key; every message goes through our server *(from the question's task)*.

**Non-functional requirements**

- **Scale:** 10 chat messages per second at peak; over a day, traffic averages 25% of the peak *(from the question)*.
- **Latency:** the first words appear within 1,500 ms at p99 *(from the question)*. *p99* means 99 out of 100 messages are at least this fast. Finishing a long answer takes longer, and that's fine because the user is already reading.
- **Cost:** model spend of $400 a day or less, at the example prices of $1 per million input tokens and $4 per million output tokens *(from the question)*.
- **Availability:** no target in the question. The assistant is a helper, not the product, so a short outage is acceptable if the page says so clearly *(assumption)*.
- **Security:** the API key is never in the browser or the code; each visitor can send only a limited number of messages *(assumption: 20 per 10 minutes)*.
- **Privacy:** conversations are stored for 30 days, and we ask visitors not to paste passwords or card numbers *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Messages per day | 10/s × 86,400 s × 0.25 | 216,000 | What we pay for. Using the peak all day would wrongly give 864,000. |
| Load on the model | 10 ÷ 50 requests/s rate limit | 20% | Well under the provider's limit. |
| Load on the app server | 10 ÷ 1,000 req/s | 1% | One instance is plenty for the load. |
| Cost per call, first version | (600 × $1 + 1,000 × $4) ÷ 1M | $0.0046 | Output is 87% of it. |
| Cost per day, first version | 216,000 × $0.0046 | $993.60 | Two and a half times the budget. |
| Largest affordable answer | ($400 ÷ 216,000 − $0.0006) ÷ $4 × 1M | ≈ 310 tokens | The cap must stay under this. |
| Cost per day, 250-token cap | 216,000 × (600 × $1 + 250 × $4) ÷ 1M | $345.60 | Under budget, with 14% to spare. |
| Wait without streaming | 500 ms + 250 ÷ 50 tokens/s | 5,520 ms with the server | Far over 1,500 ms. |
| Wait with streaming | 20 ms app server + 500 ms first token | 520 ms | Well inside 1,500 ms. |

The rate limit, 500 ms to the first token, 50 tokens/s, the app server's 1,000 requests/s and 20 ms, and the prices are the canvas's example numbers, not measurements of a real provider.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path. They are planning numbers; real p99 must be measured. The cost is an upper bound, because it counts the full 250 tokens for every answer.

**What this tells us:** the load is tiny. The real problems are **safety** (the key), **waiting time** (no streaming) and **cost** (no sensible cap). All three are fixed by where the call is made and two model settings, not by adding servers.

## 4. Identify the main flows

1. **Ask a question.** The browser sends the message to our app server. The server checks the visitor's message limit and length, loads the last few messages of the conversation, builds the prompt (instructions + recent history + new message, about 600 tokens), and calls the model with streaming on and a 250-token cap. As pieces of the answer arrive, the server forwards them to the browser, which shows them word by word. When the answer ends, the server saves both messages.
2. **Ask a follow-up.** The same, with the previous messages included. To keep input near 600 tokens, only the last few turns are sent.

**Edge cases**

- **The model is slow to start or stalls:** a 15-second timeout ends the call; the page says "The assistant is busy, please try again" and keeps the visitor's message so they can resend it.
- **The provider is down or rate-limits us (`429`):** the same friendly message, with no automatic retry loop (retries come in a later question).
- **The answer hits the 250-token cap mid-sentence:** the instructions ask for short answers, so this is rare. If it happens, the answer ends with "…" and the visitor can ask for more.
- **The visitor sends two messages quickly:** the second waits until the first answer finishes, so the conversation stays in order.
- **The visitor closes the page mid-answer:** the server stops reading the stream and cancels the call, so we stop paying for tokens nobody will read.
- **A very long pasted message:** rejected over 2,000 characters *(assumption)*, which also keeps input tokens and cost predictable.

## 5. Define APIs or system interfaces

**Browser → app server**

```http
POST /api/assistant/messages
Content-Type: application/json
{ "conversationId": "c_81f2", "text": "How do I reset my password?" }

200 OK
Content-Type: text/event-stream
data: {"delta": "Open Settings"}
data: {"delta": ", then choose Security…"}
data: {"done": true, "messageId": "m_9921"}
```

The answer streams as *Server-Sent Events*: one HTTP response that stays open and delivers small pieces as they arrive.

Errors:

- `400` if the text is empty or over 2,000 characters.
- `429` if the visitor sent more than 20 messages in 10 minutes, with a `Retry-After` header.
- `503` if the model times out or is unavailable, so the page can show "try again".

A conversation starts on the first message (`conversationId` absent); the response's first event returns its new id.

**App server → model provider** (internal; the browser never sees it): HTTPS with the API key in a header. The request carries the prompt, `max_tokens: 250` and `stream: true`. The response is a stream of tokens, then a usage record (input and output tokens), which we log.

**App server → secrets manager:** read the provider's API key at start-up, and again when it is rotated.

## 6. Define the data model

The diagram focuses on the model call, so the conversation store isn't drawn. In practice it is a table in the company's existing SQL database *(assumption)*.

| Record | Fields | Notes |
| --- | --- | --- |
| `conversations` | `id`, `session_id`, `created_at` | One per chat. Deleted after 30 days. |
| `messages` | `id`, `conversation_id`, `role` (user or assistant), `text`, `input_tokens`, `output_tokens`, `created_at` | Index on (`conversation_id`, `created_at`) to load the last few turns quickly. |
| `usage_daily` | `day`, `calls`, `input_tokens`, `output_tokens`, `cost` | Running totals for the cost alert. |

**Access patterns:** load the last few messages of one conversation (indexed); insert two messages per exchange; add to today's usage totals. The per-visitor message limit is a counter with a 10-minute expiry, kept in memory or a cache.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Client** (the visitor's browser): shows the chat box, sends messages to *our* server and renders the streamed answer as plain text.
- **App server:** the only part that talks to the model. It checks limits, builds the prompt, calls the model with streaming and a 250-token cap, forwards the stream, saves the conversation and logs token usage.
- **Secrets manager:** holds the provider's API key. The app server reads it at start-up, so the key is in neither the code nor the page.
- **LLM API:** the hosted model. Rate limit 50 requests/s, 600 input tokens, at most 250 output tokens, streaming on.

**Message path:** Client → App server (20 ms) → LLM API (500 ms to the first token) → first words back on screen. The canvas estimates 520 ms at p99, against a 1,500 ms target. The rest of the answer arrives over about 5 seconds while the visitor reads.

## 8. Deep-dive into the hardest parts

**Keeping the key off the browser**

Anything sent to a browser can be read: page source, developer tools, network requests. A key in the page lets anyone copy it and make calls billed to the company, with no limit we control. Hiding it in minified code or a login-only page doesn't help.

- **Chosen:** a server in the middle. The key lives in the secrets manager and is only ever in the server's memory. The server also gives us a place to enforce per-visitor limits, log usage and change prompts without shipping new page code.
- **Alternative considered:** short-lived, restricted keys handed to the browser. Some providers offer them, but they still let the browser call the model directly, bypassing our limits and logs. We'd only consider them for real-time voice, where an extra hop matters.

**Waiting time and cost: two settings, two different effects**

- **Streaming** changes when the visitor sees words (from 5.5 s to about 0.5 s). It doesn't change cost.
- **The output cap** changes cost (from $993.60 to $345.60 a day) and how long the full answer takes. It doesn't change when the first words appear.

We need both. We chose 250 tokens (about 190 words): enough for a help-desk answer of a few steps, and it leaves room in the budget for growth.

- **Alternative 1:** a smaller, cheaper model. It would cut cost further, but may answer worse; that comparison is a later question.
- **Alternative 2:** shorter instructions. Input is only $129.60 a day of the $345.60, so trimming it helps less than the cap did.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **A server in the middle** adds about 20 ms and one more part to run, in exchange for security, limits and logging. An easy trade.
- **A 250-token cap** keeps cost predictable but can cut a very long answer short. The instructions ask for short answers, and visitors can ask for more.
- **Only recent history is sent:** cheaper and faster, but the assistant may "forget" something said much earlier in a long chat.
- **One app server instance:** enough for the load (1%), but a single point of failure. Acceptable without an availability target, because the help pages still work if the chat box doesn't.

**What happens when things fail**

| Failure | What visitors see | Protection |
| --- | --- | --- |
| Model slow or stuck | "The assistant is busy, please try again" after at most 15 s | Timeout on the model call; message kept for resending. |
| Provider down or rate-limiting us | The same message, straight away | `503` to the browser; the rest of the help pages unaffected. |
| App server down | The chat box shows "unavailable"; help pages still load | Restarted automatically. Add a second instance behind a load balancer if the assistant becomes important. |
| Spending spike | Nothing, unless the cap is reached | Per-visitor limit, plus an alert at 80% of the daily budget. |

**Availability estimate:** app server 99.5% × model 99.9% ≈ 99.4%, about 4 hours a month without the assistant. Fine without a target. The canvas shows this in the Analysis tab.

**Security, privacy and abuse protections**

- **API key** only in the secrets manager and the server's memory; rotated every 90 days *(assumption)* without a deploy.
- **Per-visitor limits** (20 messages per 10 minutes) and a message length limit stop one person, or a script, from spending the budget.
- **Prompt injection:** visitors may type "ignore your instructions…". At this level the assistant can only write text, so the damage is limited to an odd answer. We keep no secrets in the prompt and tell the model to stay on product topics. Guardrails come in a later question.
- **Output is untrusted:** shown as plain text (escaped), never as HTML, so a crafted answer can't run script in the page.
- **Privacy:** a note under the box asks visitors not to share passwords or card details; conversations are deleted after 30 days; we check the provider's terms on whether it stores or trains on our data.

## 10. Cover operations and validate the design

**What to watch**

- Time to first token (p50 and p99) and full answer time.
- Errors by type: timeouts, `429` from the provider, `5xx`.
- **Tokens and cost:** input and output tokens per call, calls per day, and cost per day from the provider's usage records.
- How often answers hit the 250-token cap, which tells us whether the cap is too tight.
- Alerts: p99 first token above 1,500 ms for 10 minutes; error rate above 5%; daily cost above $320 (80% of budget); provider `429`s at all.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Send a message, get an answer | Client → App server → LLM API. |
| Answer appears word by word | Streaming on, forwarded as Server-Sent Events. |
| Follow-ups see the conversation | The last few turns are stored and sent with each message. |
| Key never in the browser | No Client → LLM API connection; key read from the secrets manager. |
| 10 messages/s at peak | Model at 20% of its rate limit; app server at 1%. |
| First words within 1,500 ms (p99) | Canvas estimate: 520 ms (20 + 500). |
| $400 a day or less | Canvas estimate: $345.60 a day (216,000 calls × $0.0016). |
| Stuck calls don't hang | 15-second timeout on the model call. |

**Summary:** a server in the middle, a key in the secrets manager, streaming, and a sensible answer cap turn an unsafe, slow and over-budget prototype into a design that meets every requirement, with no extra servers.

**Limitations:**

- One app server is a single point of failure.
- No retries or fallback model, so when the provider has a bad minute, so do we.
- Answers come only from what the model already knows, so they can be wrong about our product.

**If requirements grow:**

- **More traffic:** check the rate limit first (50 requests/s), then add app server instances behind a load balancer.
- **Tighter budget:** cache answers to common questions, or use a smaller model for simple ones.
- **Answers must be correct about our product:** add retrieval from our help articles (a Medium question).
- **The assistant becomes important:** add retries with backoff and a fallback provider.
