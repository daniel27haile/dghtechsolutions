# Direct-message chat: model answer

## 1. Clarify the problem and scope

**What we are designing:** one-to-one direct messages. Online users must get messages instantly; offline users get a push notification. People also scroll back through history.

**Users and main use cases**

- A user sends a message to another user.
- The recipient sees it immediately if online, or gets a push notification if not.
- Users load conversation history.
- Senders see "delivered" and "read".

**Facts from the question:** 5,000 messages sent/s, 20,000 history loads/s, p99 of 100 ms or less.

**Assumptions**

- A message is about 500 bytes *(assumption)*.
- The canvas sends a push job for every message (worst case); in practice only offline recipients need one *(assumption)*.
- About 2 million users are connected at peak *(assumption)*.

**Out of scope:** group chats, media attachments, end-to-end encryption (mentioned as a next step).

## 2. Define requirements

**Functional requirements**

1. Send a message to a conversation.
2. Deliver it instantly to an online recipient.
3. Push-notify an offline recipient.
4. Load history, newest first, page by page.
5. Track delivered and read.

**Non-functional requirements**

- **Scale:** 5,000 writes/s and 20,000 reads/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Ordering:** messages in a conversation appear in the same order for both people *(assumption, expected by users)*.
- **Durability:** a message is stored before the sender sees it as sent *(assumption)*.
- **Security:** only the two participants can read a conversation; connections use TLS *(assumption)*.
- **Availability:** no target in the question; the design has no single point of failure *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Messages per day | 5,000 × 86,400 | ≈ 430 million | ≈ 216 GB a day: a store that scales by adding nodes. |
| Message store load | (20,000 reads + 5,000 writes × 3 copies) ÷ (5 nodes × 10,000) | 70% | Five nodes; each message is stored on three. |
| App servers | 25,000 ÷ 32,000 | ≈ 78% | 32 instances. |
| Realtime gateway | 5,000 ÷ 10,000 | 50% | Two instances (on the canvas; real connection counts need more). |
| Queue | 5,000 ÷ 5,000 per partition | 100% (busy) | Keeps up only just: **two partitions** recommended. |
| Workers | 5,000 ÷ (110 × 50) | ≈ 91% (busy) | 110 drain 5,500/s; 125 would give 80%. |
| Push provider | 5,000 ÷ 10,000 | 50% | Within its limit. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| History load | 2 + 20 + 5 (NoSQL) | 27 ms, under 100 ms |
| Send | gateway 5 + app 20 + store 5 + enqueue 5 × 2 (queue at 100%) | 40 ms, under 100 ms |

**What this tells us:** the store and app servers are fine. The push queue and workers are at the edge, so add a partition and more workers before launch.

## 4. Identify the main flows

1. **Send a message.** The sender's WebSocket gateway passes it to an app server, which gives it the next sequence number for the conversation, stores it, and acknowledges the sender.
2. **Deliver to an online recipient.** The app finds the recipient's gateway in the presence directory and pushes the message down their connection.
3. **Notify an offline recipient.** The app queues a push job; a worker calls the push provider.
4. **Load history.** The client asks for older messages, a page at a time.
5. **Delivered and read.** The recipient's app reports the latest sequence delivered and read.

**Edge cases**

- **Sender resends after a dropped connection:** the client message id makes the second send return the same message.
- **Recipient reconnects after a gap:** it fetches messages after its last delivered sequence, so nothing is missed.
- **Two messages sent at the same moment:** the sequence number decides the order both people see.
- **Push sent but the user came online:** harmless; the app marks it delivered when the client fetches.

## 5. Define APIs or system interfaces

**Realtime connection (WebSocket, a long-lived two-way connection):**

```
→ { "type": "send", "clientMsgId": "c-77a1", "conversationId": "u81_u902", "text": "Hi!" }
← { "type": "ack", "clientMsgId": "c-77a1", "messageId": "m_9f2…", "seq": 1042 }
← { "type": "message", "conversationId": "u81_u902", "seq": 1043, "from": 902, "text": "Hey" }
→ { "type": "read", "conversationId": "u81_u902", "upToSeq": 1043 }
```

**History (HTTP through the load balancer):**

```
GET /conversations/u81_u902/messages?beforeSeq=1000&limit=50   → 200 { messages: [...] }
403 not a participant
```

`clientMsgId` makes sending idempotent: if the client resends after a dropped connection, the server returns the same `messageId` instead of storing it twice.

## 6. Define the data model

**Messages (NoSQL, partitioned by conversation):**

```
partition key: conversation_id          ("u81_u902": the two user ids, sorted)
sort key:      seq                       (1, 2, 3 … per conversation)
fields:        message_id, sender_id, text, client_msg_id, created_at
```

All messages of a conversation live together and are sorted by `seq`, so "the latest 50" is one read of one partition.

**Read and delivery state:**

```
conversation_members(conversation_id, user_id, last_delivered_seq, last_read_seq)
```

**Presence (in a fast store):** `presence:{userId} → { gatewayInstance: "rt-7", lastSeen }` with a short TTL.

**Access patterns**

- Send: `next seq` for the conversation, then write `{conversation_id, seq, message_id, sender_id, text, client_msg_id}`; a repeated `client_msg_id` returns the existing message instead of a duplicate.
- History: `conversation_id = ? AND seq < ?` sorted by `seq` descending, 50 at a time (one partition read).
- Presence: `presence:{userId}` → gateway instance, set on connect and expired by heartbeat.
- Delivered and read: update `last_delivered_seq` and `last_read_seq` for the recipient in the conversation.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Realtime gateway:** holds each online user's WebSocket and pushes new messages down it.
- **Load balancer:** spreads history requests over the app servers.
- **App servers:** assign the sequence number, store the message, look up presence and route the message.
- **Message store (NoSQL, 3 copies):** all messages, partitioned by conversation and sorted by `seq`.
- **Queue and workers:** send push notifications to offline users without slowing the send path.
- **Push provider:** the phone platforms' notification services.

- **Send path:** Client → **Realtime gateway** (keeps WebSocket connections) → App servers → **Message store** (NoSQL), then deliver.
- **History path:** Client → Load balancer → App servers → Message store.
- **Offline path:** App → **Queue** → Workers → Push provider.

**Send flow**

1. The sender's gateway forwards the message to an app server.
2. The app assigns the next `seq` for the conversation and stores the message (three copies).
3. It acks the sender (the message counts as "sent").
4. It looks up the recipient's presence. **Online:** forward to their gateway instance, which pushes it down the WebSocket; on the client's ack, update `last_delivered_seq`. **Offline:** enqueue a push job; a worker calls the push provider.

## 8. Deep-dive into the hardest parts

**Which gateway instance is the user connected to?** Connections are spread over many gateway instances, so the app needs a directory:

- On connect, the gateway writes `presence:{userId} = rt-7` with a TTL of about 60 s, refreshed by heartbeats.
- To deliver, the app reads the recipient's entry and sends the message to that instance (directly, or through a pub/sub channel per instance).
- No entry means offline: send a push. If the connection dies, the TTL expires and the user counts as offline.

When the user reconnects, the client asks for "messages after `last_delivered_seq`", so anything missed during the gap is fetched from the store. Delivery doesn't depend on the realtime path being perfect.

**Ordering, delivered and read.**

- **Ordering:** a per-conversation counter assigns `seq` (a conditional write in the store, or a counter in a fast store). Both clients sort by `seq`, never by device clocks, which can disagree.
- **Sent** = stored and acked to the sender.
- **Delivered** = the recipient's device acked it: `last_delivered_seq ≥ seq`.
- **Read** = the recipient opened the conversation: `last_read_seq ≥ seq`.

Storing one "up to" number per member is much cheaper than a flag per message.

**Alternative considered:** polling: each client asks every few seconds for new messages. It needs no gateway, but it makes messages arrive late and sends millions of empty requests a second, most of them returning nothing.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **NoSQL partitioned by conversation:** history is one cheap read and the store scales by adding nodes. Queries across conversations (search) need a separate index.
- **Separate realtime and history paths:** each scales on its own. Connections are long-lived and memory-heavy; history is short requests.
- **Per-conversation sequence:** correct order, but every message in a conversation goes through one counter. That's fine for 1:1 chat, where a conversation rarely sends more than a few messages a second.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Gateway instance dies | Its users reconnect (a second or two) | Clients reconnect to another instance and fetch messages after their last `seq`. |
| Recipient offline | Push notification | Queue → workers → provider. |
| Push queue overloaded | Pushes delayed | Add a partition and workers (currently 100% / 91%). |
| Store node down | Nothing | Three copies; reads and writes continue. |
| Sender resends after a drop | One message | `clientMsgId` deduplication. |

**Availability:** the question sets no availability target, and the design has no single point of failure. A gateway instance dying only disconnects its users until they reconnect; the message store keeps three copies; the queue holds push jobs if the provider is slow.

**Security, privacy and abuse protections**

- **Only the two participants** can read or send in a conversation (checked on every request).
- **TLS on every connection;** end-to-end encryption is the next step.
- **Rate limits and spam reporting** for messages to strangers; blocking a user stops delivery.

## 10. Cover operations and validate the design

**What to watch**

- Send-to-deliver time (p99) and reconnect rate.
- Connected users per gateway instance.
- Presence lookup latency and store latency per node.
- Queue depth and age; push failures (dead tokens).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Send | WebSocket → app → store; ack with `seq`. |
| Instant delivery when online | Presence directory → recipient's gateway. |
| Push when offline | Queue → workers → push provider. |
| History | NoSQL partition by conversation, sorted by `seq`. |
| Delivered / read | `last_delivered_seq`, `last_read_seq`. |
| 20,000 reads/s, 5,000 writes/s | Store 70%, app 78%, gateway 50%; queue and workers need headroom. |
| p99 ≤ 100 ms | Canvas estimates: 27 ms history, 40 ms send. |

**Summary:** WebSockets for live delivery, a presence directory to find the recipient's gateway, a conversation-partitioned NoSQL store ordered by `seq`, and a queue for offline push.

**Next improvement:** a second queue partition and about 125 workers (push only for offline users cuts this further), then group chats and end-to-end encryption.

**Limitations:** 1:1 only; no media or encryption.

**If requirements grow:** group chats (fan-out to many members), media in object storage, and end-to-end encryption.
