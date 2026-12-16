# "I saved it, but it shows the old value": model answer

## 1. Clarify the problem and scope

**What we are designing:** a fix for stale reads. Users update their profile, the save succeeds, and the next page shows the old name. Reads go to **asynchronous replicas**: copies that receive changes a moment after the primary commits them.

**Users and main use cases**

- A user edits their profile and expects to see the change right away.
- Other users view profiles.

**Facts from the question:** 3,000 reads/s, 100 writes/s, p99 of 100 ms or less; replicas lag a moment behind.

**Assumptions**

- Replica lag is usually under a second but can reach several seconds under load *(assumption)*.
- Other users seeing a change a second later is fine; the editor must see it immediately *(assumption)*.

**Out of scope:** caching layers (a cache would need the same thinking).

## 2. Define requirements

**Functional requirements**

1. Save profile changes.
2. After saving, show the new values.

**Non-functional requirements**

- **Consistency:** reads see the latest write *(from the task)*, at least for the user who made it.
- **Scale:** 3,000 reads/s and 100 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Database load:** under 100% *(from the task)*.
- **Durability:** a saved change survives a primary failure *(assumption; synchronous replication also gives this)*.
- **Security:** users edit only their own profile *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

Compare the two fixes the task suggests:

| Option | Formula | Result | What it means |
| --- | --- | --- | --- |
| All reads from the primary | 3,000 ÷ 3,000 + 100 ÷ 1,000 | 100% + 10% = **110%** | The primary overloads. Not possible alone. |
| Synchronous replication, reads spread over 3 copies | 3,000 ÷ 9,000 + 100 ÷ 1,000 | 33% + 10% ≈ **43%** | Fits easily. |
| Read-your-writes only for the editor | e.g. 100 writes/s × 5 s window × a few reads | ≈ a few hundred reads/s on the primary | Cheap; covers the user who made the change. |
| App servers | 3,100 ÷ 4,000 | ≈ 78% | Four instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read | 2 + 20 + 10 | 32 ms |
| Write with synchronous replication | 2 + 20 + 10 + 10 (wait for the replica to confirm) | 42 ms, under 100 ms |

**What this tells us:** reading everything from the primary would push it to 110%, so the replicas must stay. With synchronous replication the three copies share reads at about 43% load, and each write costs about 10 ms more (42 ms in total, under the 100 ms target). The cheaper read-your-writes option is a reasonable alternative if writes must stay as fast as possible.

## 4. Identify the main flows

1. **Save the profile.** The app writes to the primary, which commits only after the replicas confirm they have the change.
2. **Show the profile.** Any copy can serve it, because each copy has every acknowledged write.

**Edge cases**

- **A replica is slow or down:** synchronous replication would block writes; use "wait for one replica" (semi-synchronous) and remove a failing replica from the read pool.
- **Network partition:** the primary can't confirm, so writes fail rather than allow stale reads; the user retries.
- **Other users' reads:** they also see the new name immediately.
- **Alternative used elsewhere:** read-your-writes by sending the user's own reads to the primary for a few seconds after a write.

## 5. Define APIs or system interfaces

```
PATCH /me/profile { displayName: "Ada L." }
200 { displayName: "Ada L.", version: 13, updatedAt }

GET /users/{id}/profile → 200 { displayName, version, ... }
```

Errors: `400` invalid name; `401` not signed in; `403` editing someone else's profile.

The `PATCH` response returns the saved values, so the client can show them immediately without another read.

## 6. Define the data model

```
profiles(user_id PK, display_name, bio, avatar_url, version int, updated_at)
```

No change to the schema. The fix is in **where reads go** and **how replication works**.

**Access patterns**

- Update: `UPDATE profiles SET display_name = ?, version = version + 1 WHERE user_id = ?`; the primary commits after a replica confirms.
- Read: `profiles WHERE user_id = ?` from any copy.
- The `PATCH` response returns the saved values, so the client needs no extra read.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 4:** send writes to the primary and spread reads over all three copies.
- **SQL primary:** takes every write and waits for a replica to confirm before acknowledging it.
- **Two synchronous replicas:** hold every acknowledged write, so any of them can serve a fresh read or be promoted without losing data.

Client → Load balancer → 4 App servers → SQL database: a primary and **two replicas with synchronous replication**.

**Write flow**

1. The client sends `PATCH /me/profile`.
2. The app writes to the primary, which waits for a replica to confirm the change.
3. The app returns the saved profile, about 42 ms in total.

**Read flow**

1. The app sends the read to any of the three copies.
2. Every copy has every acknowledged write, so the result is current, about 32 ms.

## 8. Deep-dive into the hardest parts

**Which consistency does the product actually need?** Usually not "everyone sees every change instantly". It needs **read-your-writes**: *the person who made the change* sees it immediately. Another user seeing a new display name half a second later is fine. That distinction matters because it allows cheaper fixes:

- **Return the saved data in the write response** and update the page from it (free).
- **Stick the user to the primary** for a few seconds after they write (a cookie or session flag, "wrote at T"), so their reads go to the primary while the replicas catch up.
- **Read from a replica only if it has caught up:** the write returns its log position (version); a replica serves the read only if it has reached it, otherwise the primary does.

**The cost of each fix.**

| Fix | Write latency | Primary load | Who sees fresh data | Notes |
| --- | --- | --- | --- | --- |
| All reads from the primary | Same | 110%: **overloaded** | Everyone | Fails at this load. |
| **Synchronous replication** (graded) | +about 10 ms per write (42 ms estimate) | Reads spread: 43% | Everyone | A slow or failed replica slows or blocks writes unless it's dropped from the synchronous set. |
| Read-your-writes (primary for a few seconds) | Same | Small extra reads | The editor | Others may see the old value for up to the replica lag. |
| Wait for the replica's position | Same | Small | The editor (and anyone passing the version) | Needs the version or log position passed along. |

The graded solution uses synchronous replication: simple and correct for everyone, at a small write cost that fits the 100 ms target. At much larger write volumes, read-your-writes would be the cheaper choice.

**Alternative considered:** read-your-writes routing: after a user saves, send that user's reads to the primary for a few seconds. It keeps writes fast and costs only a few hundred primary reads a second, but other users can still see the old name briefly, and the app must remember who wrote recently.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Synchronous replication:** fresh reads everywhere and no lost writes on failover, but each write waits for a replica, and a struggling replica slows writes.
- **Read-your-writes:** cheaper, but other users can briefly see stale data, and the routing logic is more complex.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One replica slow | Writes slower (they wait for it) | Require confirmation from *one* of two replicas ("any 1"), or remove a lagging replica from the synchronous set automatically. |
| Replica down | Reads move to the other copies | Remaining two copies: 3,000 ÷ 6,000 + 10% = 60%. |
| Primary down | Writes fail until a replica is promoted | Single point of failure for writes; promote a synchronous replica, which has every acknowledged write. |
| Network partition between copies | Writes pause rather than diverge | The correct behavior for consistency. |

**Availability:** the question sets no availability target. Losing a replica only moves its reads to the other two copies (about 60% each). The primary is the single point of failure for writes; because the replicas are synchronous, promoting one loses no acknowledged write, so automatic failover is the next step.

**Security, privacy and abuse protections**

- **Profile changes need a signed-in user;** email changes are confirmed by email.
- **Replication traffic is encrypted** inside the private network.
- **Audit sensitive changes** (email, phone).

## 10. Cover operations and validate the design

**What to watch**

- Write latency (p99) and how much of it is replication wait.
- Replica lag (should be near zero).
- Read distribution per copy.
- Stale-read reports from users or automated tests.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Save profile | PATCH to the primary. |
| See the new value after saving | Synchronous replication: every copy has it; the response also returns it. |
| 3,000 reads/s, 100 writes/s | 3 copies at 43%; app 78%. |
| Database under 100% | 43% (vs 110% for primary-only reads). |
| p99 ≤ 100 ms | Canvas estimates: reads 32 ms, writes 42 ms. |

**Summary:** stale reads come from asynchronous replicas; synchronous replication makes every copy current at a cost of about 10 ms per write, while reading everything from the primary would overload it.

**Next improvement:** automatic failover to a synchronous replica, and "any 1 of 2" confirmation so one slow replica can't slow every write.

**Limitations:** every write waits for a replica, adding a few milliseconds.

**If requirements grow:** synchronous replication only for profile-type data, and read-your-writes routing for the rest.
