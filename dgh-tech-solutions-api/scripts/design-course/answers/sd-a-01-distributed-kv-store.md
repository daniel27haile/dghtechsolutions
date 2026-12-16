# A distributed key-value store for profiles: model answer

## 1. Clarify the problem and scope

**What we are designing:** storage for user profiles that has outgrown a single SQL server. Losing a server must not lose data or stop reads.

**Users and main use cases**

- Every page reads the signed-in user's profile (and often other users' profiles).
- Users edit their profiles.

**Facts from the question:** 40,000 reads/s, 5,000 writes/s, p99 of 50 ms or less, availability of 99.95% or better.

**Assumptions**

- A profile is about 2 kB and always read and written by `user_id` *(assumption)*.
- About 200 million profiles *(assumption)*.
- No queries across users (search lives elsewhere) *(assumption)*.

**Out of scope:** profile search, analytics across users.

## 2. Define requirements

**Functional requirements**

1. Get a profile by `user_id`.
2. Create and update a profile.
3. A read after a successful write returns that write (or a newer one).

**Non-functional requirements**

- **Scale:** 40,000 reads/s and 5,000 writes/s, growing *(from the question)*.
- **Latency:** p99 of 50 ms or less *(from the question)*.
- **Availability:** at least 99.95% *(from the question)*; losing one node must not stop reads or writes.
- **Durability:** losing a server loses no data *(from the question)*: every item on 3 nodes.
- **Consistency:** read-your-latest-write through quorums *(from the task)*.
- **Security:** only the profile service reaches the store; data encrypted at rest *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Data size | 200 M × 2 kB × 3 copies | ≈ 1.2 TB | Spread over 8 nodes ≈ 150 GB each. |
| Store load (canvas) | (40,000 reads + 5,000 writes × 3 copies) ÷ (8 nodes × 10,000) | 55,000 ÷ 80,000 ≈ 69% | Eight nodes. |
| Store load if each quorum read contacts 2 copies | (80,000 + 15,000) ÷ 10,000 per node | ≈ 10 nodes at 95%; **12 nodes** at 80% | The canvas counts a read once; plan real capacity for 2 copies per read. |
| Old single SQL server | 5,000 writes ÷ 1,000 | 500% | Why one primary can't do it. |
| App servers | 45,000 ÷ 60,000 | 75% | 60 instances. |
| Load balancer | 45,000 ÷ 50,000 | 90% (busy) | Managed load balancers scale out; on the canvas it shows as busy. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write | LB 2 × 2 (busy) + app 20 + store 5 | 29 ms, under 50 ms |
| Availability (canvas) | 60 app servers, 3 copies of every item | ≈ 99.99% (target 99.95%) |

A quorum operation waits for the 2nd-fastest of 3 copies, so its latency is set by the slower of two nodes, not the fastest.

**What this tells us:** one SQL primary would need to run at 500% to take 5,000 writes a second, so the data must be spread over many machines. With 3 copies of every profile, 8 store nodes run at about 69% on the canvas, but a real quorum read touches 2 copies, so about 12 nodes are the honest size. The load balancer at 90% is the other busy part. Reads and writes stay around 29 ms, under the 50 ms target.

## 4. Identify the main flows

1. **Read a profile.** The app hashes `user_id` to find the three nodes holding it, asks them, and returns once two reply, using the value with the highest version.
2. **Create or update a profile.** The app sends the write to all three copies and reports success once two have stored it.
3. **A node fails.** Reads and writes continue with the other two copies; when the node returns, it catches up from the others.

**Edge cases**

- **Two copies disagree on a read:** the newer version wins and the stale copy is repaired in the background (read repair).
- **Two writes to the same profile at once:** versions order them; the app uses conditional writes (compare version) where a lost update matters.
- **A write reaches only one copy, then that node dies:** the write reported failure (fewer than two), so the client retries.
- **Profile not found:** 404 after two copies agree it doesn't exist.

## 5. Define APIs or system interfaces

```
GET /profiles/{userId}                          → 200 { userId, displayName, ..., version }
PUT /profiles/{userId} { displayName, ... }     → 200 { version }
     If-Match: <version>                          409 version conflict
```

`404` unknown user; `403` editing someone else's profile; `503` if fewer than 2 copies of the key are reachable (quorum not possible).

**Store operations:** `get(key, consistency=QUORUM)`, `put(key, value, consistency=QUORUM)`.

## 6. Define the data model

```
table:          profiles
partition key:  user_id          (decides which nodes hold the item)
value:          { displayName, avatarUrl, bio, settings, version, updatedAt }
replication:    N = 3 copies;  writes W = 2;  reads R = 2
```

Every access is by `user_id`, so a key-value store fits exactly: no joins, and capacity grows by adding nodes.

**Access patterns**

- Read a profile: `GET profiles[user_id]`; ask the 3 copies, return when 2 answer, take the highest `version`.
- Write a profile: send to all 3 copies, succeed when 2 confirm; `version` goes up by one.
- There are no scans or joins: every access is by `user_id`, which is why a key-value store fits.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads 45,000 requests a second over the app servers.
- **App servers × 60:** the profile service; they act as quorum coordinators (or hand that to a store node).
- **NoSQL store (8+ nodes):** profiles partitioned by `user_id` with consistent hashing; 3 copies of every item, ideally in 3 availability zones.

Client → Load balancer → 60 App servers → a **NoSQL store** of 8+ nodes, partitioned by `user_id`, with 3 copies of every item and **quorum** reads and writes.

**Write flow**

1. The app finds the 3 nodes that own `user_id` on the hash ring.
2. It sends the write, with the new version, to all 3.
3. It reports success once 2 confirm; the third catches up (hinted handoff if it was down).

**Read flow**

1. The app asks the 3 copies for the profile.
2. It returns once 2 reply, taking the value with the highest version.
3. If a copy was behind, it is updated in the background (read repair). About 29 ms in total.

## 8. Deep-dive into the hardest parts

**Consistent hashing: which nodes hold a key, and what moves when you add one?**

- Picture the hash space as a ring (0 … 2⁶⁴). Each node owns many small points on the ring (**virtual nodes**, for example 256 per node), so the load spreads evenly.
- A key is hashed onto the ring; its 3 copies go to the next 3 *distinct* nodes clockwise.
- **Adding a node:** it takes over small slices of the ring from its neighbors. Only those slices' keys move, about 1/9 of the data when going from 8 to 9 nodes, not everything. (With `hash(key) mod N`, changing N would move almost every key.)
- **Removing or losing a node:** its slices are taken over by the next nodes, which already hold copies, and a fresh third copy is rebuilt in the background.

**Why N = 3, W = 2, R = 2 means you read the latest write.** A write is confirmed on at least 2 of the 3 copies. A read asks at least 2 of the 3 copies. Because 2 + 2 > 3 (**R + W > N**), the two sets must share at least one copy, and that copy has the latest write. Versions (or timestamps) let the reader pick it. One node can be down and both reads and writes still succeed, because 2 of 3 remain.

Caveats an interviewer may probe: concurrent writes to the same key still need a rule (version check with `If-Match`, or last-write-wins). And during network partitions a strict quorum may refuse requests rather than return stale data, choosing consistency over availability.

**Alternative considered:** shard the SQL database by `user_id` and give each shard a failover replica. It keeps SQL, but every shard has a primary that pauses writes during failover, adding capacity means resharding, and the profile data never needed joins or transactions in the first place.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **NoSQL over sharded SQL:** scales by adding nodes and handles failures automatically; no joins or cross-user transactions.
- **Quorum (2 of 3):** read-your-writes and survives one node down, but each operation waits for two nodes, so latency is a bit higher than reading one copy.
- **3 copies:** 3× storage and write traffic, in exchange for no data loss when a server dies.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One node down | Nothing | 2 of 3 copies still answer; hinted handoff stores writes for it; rebuild a copy. |
| Two copies of a key down | Requests for those keys fail (`503`) | Rare with copies spread across zones; place the 3 copies in 3 availability zones. |
| Node slow | Higher p99 | Quorum waits for 2 of 3; send the read to all 3 and take the first 2. |
| Adding a node | Nothing | Only its slices move, streamed in the background. |
| App server down | Nothing | 59 others. |

**Availability:** 60 app servers and 3 copies of every item give about **99.99%** on the canvas, above the 99.95% target. Any one node can fail without stopping reads or writes, because 2 of 3 copies still form a quorum. Placing the copies in 3 availability zones keeps a zone outage from taking 2 copies of the same key.

**Security, privacy and abuse protections**

- **Node-to-node traffic is encrypted and authenticated,** so no one can join the cluster or read replication traffic.
- **Profiles are personal data:** encrypted at rest; deletion requests remove all copies and backups age out.
- **Only the profile service** talks to the store; clients never see node addresses.

## 10. Cover operations and validate the design

**What to watch**

- Per-node load and storage (find uneven partitions).
- p99 per operation and quorum failures.
- Read repairs per second (rising means copies are drifting).
- Rebuild progress after a node loss.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Get / update by user_id | Partition key `user_id`. |
| Read after write sees it | N = 3, W = 2, R = 2 (R + W > N). |
| No data loss when a server dies | 3 copies on different nodes (and zones). |
| 40,000 reads/s, 5,000 writes/s | Canvas: 8 nodes at 69%; plan 12 nodes for 2-copy quorum reads. |
| p99 ≤ 50 ms | Canvas estimate: about 29 ms. |
| 99.95% | Canvas ≈ 99.99%. |

**Summary:** partition profiles by `user_id` with consistent hashing, keep 3 copies across zones, and use 2-of-3 quorums so reads see the latest write while any one node can fail.

**Next improvement:** size for real quorum read cost (about 12 nodes), spread copies across three availability zones, and add a small cache for the hottest profiles.

**Limitations:** quorum reads cost more than a single read; strong consistency only holds for quorum reads and writes.

**If requirements grow:** add nodes (data moves automatically with consistent hashing), a cache for hot profiles, and a second region with its own replicas.
