# Multi-region writes and conflicts: model answer

## 1. Clarify the problem and scope

**What we are designing:** a notes app that runs in us-east and eu-west. Each region accepts writes to its own NoSQL store, and the stores replicate to each other. When the same note is edited in both regions at about the same time, one edit vanishes, because the stores keep only the latest write.

**Users and main use cases**

- Users edit notes, sometimes from devices in different regions (travel, shared notes).
- Everyone eventually sees the same note, and no edit disappears silently.

**Facts from the question:** 4,000 reads/s and 1,000 writes/s (half per region), p99 of 50 ms or less.

**Assumptions**

- Replication between regions takes about 100–500 ms *(assumption)*.
- True conflicts (same note, both regions, within that window) are rare but must never lose data *(assumption)*.
- Notes are plain text up to 100 kB *(assumption)*.

**Out of scope:** real-time co-editing with cursors (see the document presence exercise).

## 2. Define requirements

**Functional requirements**

1. Read and write notes in the nearest region.
2. Replicate changes to the other region.
3. Detect concurrent edits and keep both (or merge them); never silently drop one.
4. Show conflicts to the user and let them resolve.

**Non-functional requirements**

- **Scale:** 4,000 reads/s and 1,000 writes/s *(from the question)*.
- **Latency:** p99 of 50 ms or less, served locally in each region *(from the question)*.
- **Availability:** each region keeps working if the other or the link between them fails *(assumption, the reason for multi-region writes)*.
- **Consistency:** eventual, with conflict detection *(from the task)*.
- **Durability:** each note stored on 3 nodes per region *(assumption)*.
- **Security:** replication traffic is encrypted between regions *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Per region | 4,000 ÷ 2 reads, 1,000 ÷ 2 writes | 2,000 reads/s, 500 writes/s | |
| App servers per region | 2,500 ÷ 3,000 | ≈ 83% (busy) | Three, as graded; above 80% the canvas doubles app time. **Four** (62.5%) recommended. |
| US store | (2,000 + 500 × 3) ÷ 30,000 | ≈ 12% | Local writes only. |
| EU store | (2,000 + (500 local + 500 replicated) × 3) ÷ 30,000 | ≈ 17% | Also applies the US writes. In production replication runs both ways, so both stores carry about 17%. |
| Conflict window | 1,000 writes/s × 0.5 s lag | 500 writes "in flight" at any moment | Conflicts need the same note in both regions in that half second: rare, but certain to happen over time. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write (local region) | 2 + 20 × 2 (busy) + 5 | 47 ms, under 50 ms (tight) |
| With four app servers per region | 2 + 20 + 5 | 27 ms |

Replication to the other region happens in the background and isn't on the user's path.

**What this tells us:** the load is light (stores at 12 to 17%), and the conflict window is small: about 500 writes are in flight between regions at any moment. But over millions of edits, the same note will be edited in both regions within that half second, so conflicts are certain to happen. The app servers at about 83% are the only busy part; a fourth per region brings writes from 47 ms to 27 ms.

## 4. Identify the main flows

1. **Edit a note.** The user saves in their nearest region; the store adds 1 to that region's counter in the note's version vector and replicates the new version.
2. **Receive a replicated version.** The other region compares vectors: newer replaces, older is ignored, concurrent versions are both kept.
3. **Open a note.** One version normally; two or more means a conflict, shown to the user.
4. **Resolve.** The user (or an automatic merge) saves a combined version that replaces both.

**Edge cases**

- **The same note edited in both regions within the replication delay:** both versions are kept (siblings).
- **Edits that touch different lines:** merged automatically.
- **The link between regions is down for an hour:** both keep working; conflicts are detected when it returns.
- **Deleting a note while it is edited elsewhere:** treated as a conflict; the edit wins (nothing lost) unless the user confirms the delete.

## 5. Define APIs or system interfaces

```
GET /notes/{id}
200 { id, versions: [ { text, context: "…" } ] }            (one version normally; two or more = conflict)

PUT /notes/{id}
{ text, context: "<opaque version vector from the GET>" }
200 { context: "…" }
```

`context` carries the version vector. A `PUT` with the context from a read says "this replaces the versions I saw". A write without it can't overwrite anything it didn't see. `404` unknown note; `403` no access.

## 6. Define the data model

```
key:    note:{id}
value:  one or more siblings, each { text, updatedAt, vector: { "us-east": 7, "eu-west": 4 } }
```

A **version vector** is a small map from each region (or replica) to a counter: how many updates from that region this version includes.

**Access patterns**

- Read a note: `note:{id}` from the local store; if it has siblings, return them all.
- Write a note: the local store increments its own counter in the version vector and replicates the new version.
- Apply a replicated version: compare vectors; replace if newer, ignore if older, keep both as siblings if concurrent.
- Resolve: the app merges siblings (or the user picks), writing one version whose vector covers both.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Routing (DNS):** sends each user to their nearest region.
- **Load balancer and app servers in each region:** serve reads and writes locally and resolve siblings.
- **NoSQL store in each region (3 copies):** keeps notes with their version vectors.
- **Replication between regions:** sends every change to the other region, where vectors decide newer, older or concurrent.

Two regions, each: Load balancer → App servers → **NoSQL store** (3 copies, **version vectors** for conflicts). The stores **replicate** changes to each other.

**Receiving a replicated version:** compare vectors:

- Incoming vector **≥** local in every entry → it's **newer**; replace.
- Local ≥ incoming → it's **older**; ignore.
- Neither (each has an update the other lacks) → **concurrent**: keep both as **siblings**.

**Edit flow**

1. The user saves a note in their region; the local store bumps that region's counter in the vector, about 27 ms with four app servers.
2. The change replicates to the other region within about half a second.
3. The other region compares vectors: newer replaces, older is ignored, concurrent becomes two siblings.
4. The next read sees the siblings; the app merges them or shows a conflict badge.

## 8. Deep-dive into the hardest parts

**How a version vector tells "concurrent" apart from "newer".** Start with a note at `{US:1, EU:1}`.

- A US user edits it → `{US:2, EU:1}`. That's newer than `{US:1, EU:1}` (bigger or equal everywhere), so the EU store replaces its copy.
- Before that arrives, an EU user edits the old version → `{US:1, EU:2}`.
- Compare `{US:2, EU:1}` with `{US:1, EU:2}`: each is bigger in one entry. Neither saw the other's edit, so they are **concurrent**. Both are kept.

A single timestamp can't make this distinction: it would call one "newer" and drop the other, which is exactly the bug. **Last-write-wins** by clock also trusts clocks in two regions to agree.

**Resolving: merge or ask the user.**

- **Automatic merge** when possible: if the edits touched different lines, a three-way text merge combines them. For structured data, a CRDT (for example a list CRDT for text) merges automatically.
- **Show the conflict** otherwise: "This note was edited on two devices at the same time." Show both versions side by side and let the user pick or combine. Saving sends the context covering both siblings, so the new version replaces them.
- Never block reads: until resolved, show the most recent version with a "conflict" badge.

**Alternatives:** route each note's writes to a **home region** (one primary per note), which avoids conflicts but makes remote writes cross the ocean. Or use CRDTs everywhere: no siblings, but the data types are more complex.

**Alternative considered:** a home region for each note, so all writes to that note go to one primary. It avoids conflicts completely, but a European user editing a US-homed note pays the ocean round trip, and if the home region is down, that note can't be edited.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Writes in both regions:** fast local writes and region independence, but conflicts are possible and must be handled.
- **Version vectors:** detect every conflict precisely; the app and UI must deal with siblings.
- **Eventual consistency:** a user switching regions may briefly see an older note.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Link between regions down | Both regions keep working | Replication catches up later; vectors detect conflicts made meanwhile. |
| One region down | Its users are routed to the other region | The other region has (almost) all data; unreplicated last writes arrive when it returns. |
| Concurrent edits | Conflict badge, both versions kept | Auto-merge or user choice. |
| Store node down | Nothing | 3 copies per region. |

**Availability:** the question sets no availability target. Each region keeps working if the other region or the link fails; that independence is the reason for writing in both regions. A failed region's users are routed to the other one, which has almost all of the data; the last unreplicated writes arrive when it returns.

**Security, privacy and abuse protections**

- **Replication between regions is encrypted** and authenticated.
- **Notes are private:** access checks in every region use the same permission data.
- **Data residency:** if some users' notes must stay in the EU, those notes don't replicate (see the data residency question).

## 10. Cover operations and validate the design

**What to watch**

- Replication lag between regions.
- Conflicts created and resolved per hour; unresolved siblings older than a day.
- p99 per region.
- App server load (83% today).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Local reads and writes | Each region has its own LB, app servers and store. |
| Replicate | Stores replicate to each other. |
| Detect concurrent edits | Version vectors; siblings kept. |
| Show and resolve | Conflict UI; merge; context on save. |
| 4,000 reads/s, 1,000 writes/s | Stores 12–17%; app 83% (four per region recommended). |
| p99 ≤ 50 ms | Canvas estimate: about 47 ms (27 ms with four app servers). |

**Summary:** let each region accept writes, tag every version with a version vector, and when two versions are concurrent keep both and merge them or ask the user, instead of letting one silently win.

**Next improvement:** four app servers per region, automatic three-way merge for text, and two-way replication monitoring.

**Limitations:** users sometimes have to resolve conflicts by hand.

**If requirements grow:** CRDTs for text so merges are automatic, and more regions (vectors grow by one entry per region).
