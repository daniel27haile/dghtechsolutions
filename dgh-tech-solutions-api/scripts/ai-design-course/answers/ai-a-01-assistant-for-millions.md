# A chat assistant for millions of users: model answer

## 1. Clarify the problem and scope

**What we are designing:** a general chat assistant for millions of users: conversations saved, every message checked, answers streamed, 99.95% available and within $250,000 a day.

**Users and main use cases**

- A user sends a message and sees the answer stream in within about a second.
- A user returns days later and continues a saved conversation.

**Facts from the question**

- 5,000 messages a second at peak, averaging 30%; every message is saved.
- About half of messages are simple, and a small model answers them as well as the large one.
- Projected bill today ≈ $400,000 a day; budget $250,000.
- Target 99.95% availability; first words within 1.5 s.

**Assumptions**

- 1,500 input tokens (instructions, a history summary, recent messages) and 400 output tokens per message *(the question's numbers)*.
- The router is a cheap classifier inside the gateway *(assumption)*.

**Out of scope:** file uploads, image generation, voice, paid plans.

## 2. Define requirements

**Functional requirements**

1. Send a message; stream the answer.
2. Save and list conversations.
3. Check messages and answers for harmful content and prompt injection.
4. Route simple messages to a small model.

**Non-functional requirements**

- **Scale:** 5,000 messages and 5,000 saves per second *(from the question)*.
- **Latency:** first words within 1.5 s *(from the question)*.
- **Availability:** 99.95% *(from the question)*.
- **Cost:** $250,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Messages per day | 5,000 × 86,400 × 0.3 | 129,600,000 | |
| Large model per message | (1,500 × $1 + 400 × $4) ÷ 1M | $0.0031 | |
| Small model per message | (1,500 × $0.10 + 400 × $0.40) ÷ 1M | $0.00031 | A tenth. |
| All on the large model | 129.6M × $0.0031 | $401,760 | Over budget. |
| Half and half | 64.8M × $0.0031 + 64.8M × $0.00031 | $220,968 | Under $250,000. |
| App servers | 10,000 requests ÷ 1,000 | 13 instances, 77% | Messages and saves. |
| Guardrails | 5,000 ÷ 2,000 | 4 instances, 63% | |
| Conversations store | (5,000 reads + 5,000 writes × 3 copies) ÷ 30,000 | 67% | 3 nodes. |
| Model limits | 2,500 each normally; 5,000 if one fails ÷ 6,500 | 77% worst case | Either can take everything. |
| First words | 2 + 20 + 5 + 60 + 5 + 500 | 592 ms | |
| Availability | Canvas estimate | ≈ 99.99% | Meets 99.95%. |

Prices and capacities are the course's example numbers.

**What this tells us:** cost, not traffic, is the hard constraint. Routing half the messages to the small model saves $180,792 a day, more than any other change.

## 4. Identify the main flows

1. **Message.** App server loads the conversation (summary + recent messages), Guardrails check the input, the gateway's router picks a model, the answer streams back through the output check, and the message and answer are saved.
2. **Routing.** The router classifies each message as simple or not. Simple → small model; otherwise → large. If one model fails, the gateway sends everything to the other.
3. **History.** A background job keeps a summary of long conversations (as in the Medium memory question), so input stays near 1,500 tokens.

**Edge cases**

- **Router mistakes:** a hard question sent to the small model gets a weak answer. Users can press "Try again with a better model"; those cases train the router.
- **Output check fails mid-stream:** checks run on chunks as they stream; a failing chunk stops the answer with a message.
- **Very long conversation:** summary plus recent messages; the full history stays viewable.

## 5. Define APIs or system interfaces

```http
POST /api/conversations/c_9/messages
{ "text": "Explain compound interest simply" }
200 OK (streamed)
event: token   data: "Compound interest…"
event: done    data: { "messageId": "m_42", "model": "small" }
```

`GET /api/conversations?cursor=…`, `GET /api/conversations/c_9/messages?cursor=…`

**Internal:** gateway `POST /v1/chat { messages, route: "auto" }` → `{ model, stream }`.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| NoSQL (partition: conversation_id) | `conversation(id, user_id, title, summary, updated_at)` | |
| | `message(conversation_id, seq, role, text, model, created_at)` | All of a conversation's messages on one partition. |
| Logs | per call: model, tokens, latency, check results | For cost and quality. |

Users list their conversations through a secondary index on `user_id`.

## 7. Draw the high-level design

{{diagram}}

**Message path (reads):** Client → Load balancer → App servers → Conversations, Guardrails, Model router → Large or Small model. 592 ms to first words.

**Save path (writes):** App servers → Conversations. 27 ms.

## 8. Deep-dive into the hardest parts

**Routing**

The router must be much cheaper than the savings: a small classifier (or the small model itself, asked "can you answer this well?") adds a few milliseconds. We measure it on a labeled set: how often hard questions go to the small model (bad for quality) and simple ones go to the large model (bad for cost). We tune toward quality and accept some extra cost.

**Availability with two models**

Each model has a 6,500/s limit, enough for all 5,000 messages if the other fails. During a failure, cost rises (everything on the large model) or quality dips (everything on the small one); both beat an outage.

**Other cost levers, in order:** shorter inputs (summaries), prompt caching for the fixed instructions, a semantic cache only for non-personal questions, and limiting answer length.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cost vs quality:** routing saves 45% at a small quality risk.
- **Safety checks:** +60 ms on every message, for blocking harmful content and injection.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| One model or provider down | Answers continue from the other | Gateway failover; limits sized for all traffic |
| Guardrails slow | Slower answers | 4 instances; timeout with a strict default |
| Store node down | Nothing | 3 copies of every item |
| Traffic spike | Some `429`s with retry | Per-user rate limits |

**Single points of failure:** none; every block has 2+ instances or copies.

**Security, privacy and abuse protections:** conversations are private to the user; deletion removes messages and summaries; per-user rate limits stop abuse; checks on input and output; conversations aren't used for training without consent.

## 10. Cover operations and validate the design

**What to watch:** cost per day and per message, share routed to each model, first-token p99, check block rate, "try a better model" rate, availability.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| 5,000 messages/s | App servers 77%; models 38% each (77% if one fails) |
| First words within 1.5 s | 592 ms |
| 99.95% available | ≈ 99.99% |
| $250,000 a day | $220,968 |
| Safety checks | Guardrails on input and output |

**Summary:** a router sends half the messages to a small model, both models can carry everything alone, every message is checked, and conversations live in a partitioned NoSQL store: $220,968 a day, 592 ms to first words.

**Limitations:** router mistakes lower some answers; costs rise during a small-model outage.

**If requirements grow:** more regions; prompt caching; self-hosted small model on GPUs once traffic is steady.
