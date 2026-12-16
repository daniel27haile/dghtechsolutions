# Shared documents with live presence: model answer

## 1. Clarify the problem and scope

**What we are designing:** a shared document editor where people see each other's cursors ("Ada is editing") and changes appear live. Today presence is stored in the database and polled every second, which overloads it.

**Users and main use cases**

- Several people open the same document and edit it together.
- Everyone sees who else is there and where their cursor is.
- People who close the tab disappear from the list.

**Facts from the question:** 3,000 reads/s (page loads), 500 writes/s (edits and presence updates), p99 of 100 ms or less.

**Assumptions**

- Most documents have 1–5 people at once *(assumption)*.
- Clients send a presence heartbeat every 15 seconds and on cursor moves, throttled to 2 per second *(assumption)*.
- About 90% of page-load reads (document metadata, who's here) are served from the cache *(assumption)*.

**Out of scope:** comments, version history, offline editing.

## 2. Define requirements

**Functional requirements**

1. Open a document and see its content and who's present.
2. Send edits; others see them live.
3. Send presence (cursor, selection); others see it live.
4. Remove people who leave within a minute.
5. Merge concurrent edits so everyone ends with the same text.

**Non-functional requirements**

- **Scale:** 3,000 reads/s and 500 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*; edits should appear to others in well under a second.
- **Presence expiry:** 60 seconds or less *(from the task)*.
- **Convergence:** all copies of a document end up identical after concurrent edits *(assumption, the core of collaborative editing)*.
- **Durability:** saved edits survive a server failure; presence is disposable *(assumption)*.
- **Security:** only people with access to the document can join its channel *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Polling load before | e.g. 3,000 open editors × 1 poll/s | 3,000 DB reads/s just for presence | Most return "nothing changed". |
| Presence cache | 3,500 ÷ 50,000 | 7% | One node. |
| Database | 300 reads ÷ 6,000 + 500 writes ÷ 1,000 | 5% + 50% = 55% | Primary + one replica; edits are the main load. |
| App servers | 3,500 ÷ 5,000 | 70% | Five instances. |
| Realtime gateway | 500 ÷ 5,000 | 10% | One instance on the canvas (a single point of failure; see section 9). |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Page load, average | 2 + 20 + 1 + 10% × 10 | 24 ms |
| Page load, p99 (a miss) | 2 + 20 + 1 + 10 | 33 ms, under 100 ms |
| Edit or presence update | gateway 5 + 20 + 1 + 10 | 36 ms |

**What this tells us:** presence is the noisy part: polling it from the database costs thousands of reads a second for data that is stale within seconds and fine to lose. Moving it to a cache with a 30-second expiry takes it off the database completely (the cache sits at 7%). The database is then left with the real work, saving edits, at about 55%.

## 4. Identify the main flows

1. **Open a document.** The page loads the content and current version; the client connects to the realtime gateway and receives who is present.
2. **Edit.** The client sends an operation with the version it is based on; the server transforms it against newer operations, gives it the next version, saves it, and broadcasts it.
3. **Presence.** Cursor moves and heartbeats are stored with a 30-second TTL and broadcast to others.
4. **Leave.** When heartbeats stop, the entry expires and others see the person leave.

**Edge cases**

- **Two people type at the same place:** operational transformation (or a CRDT) makes both edits apply in a consistent order.
- **Client offline for a while:** on reconnect it sends its pending operations based on its last version, and receives the ones it missed.
- **Gateway instance dies:** clients reconnect elsewhere and re-send presence.
- **Very frequent cursor moves:** throttled to about 10 per second per user.

## 5. Define APIs or system interfaces

**Page load (HTTP):** `GET /docs/{id}` → `200 { content, version, present: [ { userId, name, color, cursor } ] }`; `403` no access.

**Realtime (WebSocket on the gateway):**

```
→ { "type": "join", "docId": "d42" }
→ { "type": "op", "docId": "d42", "baseVersion": 311, "op": { "insert": "Hello", "pos": 120 } }
← { "type": "op", "docId": "d42", "version": 312, "from": "u9", "op": { ... } }
→ { "type": "presence", "docId": "d42", "cursor": 125, "selection": [120, 125] }
← { "type": "presence", "docId": "d42", "userId": "u9", "cursor": 125 }
← { "type": "left", "docId": "d42", "userId": "u9" }
```

## 6. Define the data model

**Presence (cache, short-lived):**

```
key:   presence:{docId}:{userId}
value: { name, color, cursor, selection, gateway: "rt-1" }
TTL:   30 s (refreshed by each heartbeat)
```

**Documents (SQL):**

```
documents(id PK, title, content, version int, updated_at)
doc_ops(doc_id, version, user_id, op jsonb, created_at, PRIMARY KEY (doc_id, version))
```

`doc_ops` is the ordered list of changes; `content` is a snapshot saved every N operations, so loading a document doesn't replay its whole history.

**Access patterns**

- Heartbeat or cursor move: `SET presence:{docId}:{userId}` with TTL 30 s, then broadcast to the document's room.
- Who is here: scan `presence:{docId}:*` when someone opens the document.
- Edit: `INSERT INTO doc_ops (doc_id, version, user_id, op)` with the next `version`, then `UPDATE documents SET version`.
- Catch up after a reconnect: `doc_ops WHERE doc_id = ? AND version > ? ORDER BY version`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Realtime gateway:** keeps each editor's WebSocket and broadcasts presence and edits to everyone in the same document.
- **Load balancer:** spreads page loads over the app servers.
- **App servers:** order and save edits, write presence to the cache.
- **Presence cache:** short-lived presence keys that expire on their own when someone leaves.
- **SQL database:** documents and their ordered list of operations.

- **Live path:** Client ↔ **Realtime gateway** (WebSocket) → App servers → Presence cache and database.
- **Page loads:** Client → Load balancer → App servers → cache/database.

Presence never touches the database: it's high-volume, short-lived data that is fine to lose, which is exactly what a cache with expiry is for.

**Presence flow**

1. The client sends a heartbeat or cursor move over the WebSocket.
2. The app writes `presence:{doc}:{user}` with a 30 s TTL.
3. The gateway broadcasts it to the other people in the document.
4. If heartbeats stop, the key expires and a "left" message goes out.

**Edit flow**

1. The client sends an operation with the version it was based on.
2. The app assigns the next `version`, transforming the operation if needed, and saves it.
3. The gateway broadcasts it to everyone in the document, about 36 ms in total.

## 8. Deep-dive into the hardest parts

**Merging two people typing in the same paragraph.**

- **Operational transformation (OT):** a central server orders operations. When an operation arrives based on an older version, the server **transforms** it against the operations it missed. For example, "insert 'Hi' at 120" becomes "insert at 125" because someone inserted 5 characters earlier. Everyone applies the same ordered list, so all copies converge. OT needs a central sequencer per document, which fits our design (the app assigns `version`).
- **CRDTs** (conflict-free replicated data types): each character gets a unique, ordered id, so operations can be applied in any order and still converge. There's no central transform step, which suits offline and peer-to-peer editing. The costs are extra metadata per character and more complex libraries.
- **Choice:** OT with the server as sequencer (or an off-the-shelf CRDT library if offline editing becomes a requirement).

**How often should clients send heartbeats?** Heartbeats decide how fast a vanished user disappears:

- Every **15 s** with a **30 s TTL**: someone whose laptop sleeps disappears within 30 s, and a single lost heartbeat doesn't remove anyone.
- Cursor moves are sent as they happen but **throttled** to about 2 per second, and the gateway only forwards them to people in the same document.
- More often wastes traffic; less often leaves "ghost" users on screen.

**Alternative considered:** keep presence in the database but poll less often (every 5 seconds). It cuts the load by five, but cursors then jump around with a delay, and the database still does thousands of writes for data nobody needs a minute later.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Push instead of poll:** instant updates and no wasted database reads, but long-lived connections to manage.
- **Presence in a cache:** fast and self-cleaning; lost on cache failure, which is acceptable because clients re-send within 15 s.
- **Central ordering (OT):** simple convergence; each document's edits go through one sequencer at a time.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Gateway instance down | Live updates stop; clients reconnect | Single point of failure on the canvas; run two or more gateway instances. Clients rejoin and fetch ops since their last version. |
| Presence cache down | Cursors vanish briefly | Single point of failure; clients re-send presence on reconnect; add a replica. |
| Database primary down | Edits can't be saved; editing pauses | Single point of failure for writes; add failover. Clients buffer ops locally and resend. |
| Network blip | Your edits wait | Client keeps unsent ops and resends with `baseVersion`; the server transforms them. |

There's no availability target, but three single points of failure (gateway, cache, database primary) are worth fixing before launch.

**Availability:** the question sets no availability target, but three single points of failure (gateway, cache, database primary) are worth fixing before launch. Losing the cache only makes cursors vanish briefly; losing the database pauses saving while clients buffer their edits.

**Security, privacy and abuse protections**

- **Every connection is authenticated,** and each document's permissions are checked (view or edit).
- **Viewers can't send operations;** the server enforces it.
- **Rate limits** on operations per connection protect against runaway clients.

## 10. Cover operations and validate the design

**What to watch**

- Edit propagation time (send → others see it).
- Connected clients per gateway and reconnect rate.
- Presence keys and expiry rate.
- Ops per second per document (hot documents) and database write load.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Open document with presence | HTTP load + presence from the cache. |
| Live edits | WebSocket → app orders → broadcast. |
| Live presence | Cache with TTL 30 s, broadcast on change. |
| Leavers disappear within a minute | 15 s heartbeats, 30 s TTL, plus clean-close messages. |
| Concurrent edits converge | OT with server-assigned versions. |
| 3,000 reads/s, 500 writes/s | Cache 7%, DB 55%, app 70%, gateway 10%. |
| p99 ≤ 100 ms | Canvas estimates: 33 ms page load, 36 ms edit. |

**Summary:** move presence and edits to WebSockets, keep presence in a cache that expires on its own, and order edits on the server so concurrent typing converges.

**Next improvement:** a second gateway instance, a cache replica and database failover, then offline editing with a CRDT library.

**Limitations:** one server orders each document's operations, so a document with hundreds of editors is limited.

**If requirements grow:** shard documents across servers, snapshot long histories, and add offline support.
