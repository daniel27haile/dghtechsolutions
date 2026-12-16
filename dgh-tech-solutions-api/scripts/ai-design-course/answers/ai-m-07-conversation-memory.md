# Conversation memory that stays affordable: model answer

## 1. Clarify the problem and scope

**What we are designing:** memory for a language-tutoring assistant that keeps long conversations without sending the whole history every time, and survives restarts.

**Users and main use cases**

- A learner chats with the tutor over weeks; the tutor remembers their level and repeated mistakes.
- A learner can see and delete what the tutor remembers.

**Facts from the question**

- Each message sends the whole history: about 8,000 input tokens and growing.
- History is lost when an app server restarts.
- 50 messages a second at peak, averaging 30%; budget $5,000 a day; first words within 1.5 s.

**Assumptions**

- Summary plus the last 6 messages fits in about 2,000 tokens *(assumption)*.
- Answers average 300 tokens; summaries 200 *(the question's numbers)*.

**Out of scope:** lesson content, speech practice.

## 2. Define requirements

**Functional requirements**

1. Store every conversation durably.
2. Keep a short, updated summary of each learner's conversation.
3. Send the model the summary and recent messages.
4. Let learners view and delete their history and summary.

**Non-functional requirements**

- **Scale:** 50 messages per second at peak *(from the question)*.
- **Latency:** first words within 1.5 s *(from the question)*.
- **Cost:** $5,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Messages per day | 50 × 86,400 × 0.3 | 1,296,000 | |
| Full history | 1,296,000 × (8,000 × $1 + 300 × $4) ÷ 1M | $11,923.20 | Over twice the budget, and growing. |
| Summary + recent | 1,296,000 × (2,000 × $1 + 300 × $4) ÷ 1M | $4,147.20 | |
| Summaries (small model) | 1,296,000 × (2,000 × $0.10 + 200 × $0.40) ÷ 1M | $362.88 | Cheap with a small model. |
| Total | $4,147.20 + $362.88 | $4,510.08 | Under $5,000. |
| Reply path | 2 + 20 + 5 (load conversation) + 500 | 527 ms | |
| Summary workers | 50 jobs ÷ 100 | 50% busy | |

Prices are the course's example numbers. Latency is the canvas's estimate.

**What this tells us:** history is the biggest cost driver in a long chat. A short summary updated by a small model costs 9% of what it saves.

## 4. Identify the main flows

1. **Message.** The app server loads the conversation's summary and last 6 messages from the NoSQL store, calls the model, streams the reply, and saves both messages.
2. **Update the summary.** The app server queues a summary job. A worker sends the old summary and the newest messages to the small model ("update these notes about the learner"), and saves the new summary.
3. **View or delete memory.** The learner opens "What the tutor remembers", edits or deletes it.

**Edge cases**

- **Summary job is slow:** the next message uses the previous summary plus more recent messages; nothing is lost.
- **Very long single message:** truncated with a note to the learner.
- **Summary drifts or invents things:** it's built only from messages, checked against a short structured format, and visible to the learner.

## 5. Define APIs or system interfaces

```http
POST /api/tutor/conversations/c_31/messages
{ "text": "Ayer yo fui a la playa" }
200 OK (streamed)
```

`GET /api/tutor/conversations/c_31/memory` → `{ "summary": "…", "facts": { "level": "A2", "commonMistakes": ["ser/estar"] } }`

`DELETE /api/tutor/conversations/c_31` deletes messages and memory.

**Queue message:** `{ "conversationId": "c_31", "upToMessageId": "m_904" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| NoSQL store (by conversation ID) | `conversation(id, learner_id, summary, facts, updated_at)` | One read per message. |
| | `message(conversation_id, n, role, text, created_at)` | Partitioned with its conversation. |

Messages older than a year are deleted unless the learner keeps them *(assumption)*.

## 7. Draw the high-level design

{{diagram}}

**Reply path (reads):** App server → Conversations store → LLM API. 527 ms.

**Summary path (writes):** App server → Summary jobs queue → Worker → Small model → Conversations store.

## 8. Deep-dive into the hardest parts

**What goes in memory**

A tutor needs to remember a few things that matter for teaching: the learner's level, goals, mistakes they keep making, topics covered. We keep these as **structured facts** (easy to show and edit) and a short **summary** of recent sessions. The last 6 messages keep the current exchange coherent.

**What summarizing loses**

Exact wording of old messages. Usually fine for tutoring; when a learner says "remember when I told you…", the app can search old messages (a vector search over that learner's history is a natural next step).

**Alternatives**

- **Send everything, rely on a large context window:** simplest, but cost grows with every message.
- **Retrieve relevant old messages by embedding:** good for "remember when…" questions; more moving parts.
- **Summarize in the request path:** simpler but adds 1–2 s to every reply.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cost vs detail:** a 73% saving on input tokens, at the cost of exact old wording.
- **Freshness:** the summary lags by one message; recent messages cover it.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| App server restarts | Nothing; history is in the store | Durable storage |
| Summary worker down | Replies use an older summary | Queue holds jobs; dead-letter queue |
| Store slow | Slower replies | Timeouts; one read per message |
| Model down | "The tutor is unavailable, try again" | 15 s timeout |

**Single points of failure:** the NoSQL store is managed; app servers run 2 copies.

**Security, privacy and abuse protections:** conversations are personal data: only the learner (and support with permission) can read them; learners can delete everything; summaries never include payment or contact details.

## 10. Cover operations and validate the design

**What to watch:** input tokens per message, cost per day, summary queue age, reply p99, learners editing their memory (a sign of bad summaries).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Survives restarts | Conversations in a NoSQL store |
| Affordable | $4,510.08 a day, under $5,000 |
| First words within 1.5 s | 527 ms |
| Learner control | View, edit and delete memory |

**Summary:** store conversations, keep a short summary updated by a small model in the background, and send only the summary and recent messages: $4,510 a day instead of $11,923.

**Limitations:** exact old wording is lost from the prompt; summary quality needs monitoring.

**If requirements grow:** search a learner's old messages by meaning; prompt caching for the fixed instructions.
