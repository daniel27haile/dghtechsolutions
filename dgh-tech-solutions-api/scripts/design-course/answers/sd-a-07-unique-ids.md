# Unique IDs without a bottleneck: model answer

## 1. Clarify the problem and scope

**What we are designing:** ID generation for new records (20,000 a second). Today every ID comes from one auto-increment counter on one server: a bottleneck and a single point of failure.

**Users and main use cases**

- Services creating records need a unique ID, fast.
- Readers fetch records by ID, often listing them newest first.

**Facts from the question:** 20,000 writes/s, 1,000 reads/s, p99 of 50 ms or less.

**Assumptions**

- IDs must fit in 64 bits (smaller indexes than 128-bit UUIDs) *(assumption)*.
- Roughly time-ordered IDs are useful for sorting and index locality *(assumption)*.
- Up to 1,024 machines generate IDs over the system's lifetime *(assumption)*.

**Out of scope:** human-friendly short codes (see the URL shortener).

## 2. Define requirements

**Functional requirements**

1. Give every new record a unique 64-bit ID.
2. IDs sort roughly by creation time.
3. Store and fetch records by ID.

**Non-functional requirements**

- **Scale:** 20,000 IDs/s now, with room for 10× *(from the question, plus assumption)*.
- **Latency:** p99 of 50 ms or less for creating a record *(from the question)*; ID generation itself under 1 ms.
- **No single point of failure** and **no shared counter** *(from the task)*.
- **Uniqueness:** never two identical IDs, even after restarts or clock problems *(core requirement)*.
- **Security:** IDs reveal creation time and machine; don't use them where that matters (for example as secret tokens) *(assumption)*.
- **Availability:** no explicit target *(see section 9)*.

## 3. Estimate the scale

**Snowflake-style 64-bit ID layout:**

| Bits | Field | Range |
| --- | --- | --- |
| 1 | sign (always 0) | |
| 41 | milliseconds since a custom epoch | 2⁴¹ ms ≈ 69 years |
| 10 | machine id | 1,024 generators |
| 12 | sequence within the millisecond | 4,096 IDs per ms per machine |

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Max per generator | 4,096 per ms × 1,000 | ≈ 4 million IDs/s | Far above need: today the sequence reaches only about 10 per ms. |
| Per generator today | 20,000 ÷ 2 | 10,000/s ≈ 10 per ms | Uses 10 of 4,096 sequence values. |
| Generator load (canvas) | 21,000 ÷ (2 × 100,000) | ≈ 10.5% | Two instances, for no single point of failure. |
| Record store | (1,000 + 20,000 × 3) ÷ (8 × 10,000) | ≈ 76% | Eight NoSQL nodes. |
| App servers | 21,000 ÷ 27,000 | ≈ 78% | 27 instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Create record | 2 + 20 + 1 (ID) + 5 (store) | 28 ms, under 50 ms |

**What this tells us:** volume is not the issue: one Snowflake generator can make about 4 million IDs a second, and today each uses 10 of its 4,096 sequence values per millisecond. The issue is the single shared counter, which is a bottleneck and a single point of failure. Two independent generators run at about 10%, need no coordination per ID, and add about 1 ms to creating a record (28 ms in total).

## 4. Identify the main flows

1. **Create a record.** The app takes an id from its in-memory batch (or asks the id service for a new batch of 100) and writes the record with it.
2. **Generate ids.** The id service combines the current millisecond, its machine number and a counter into a 64-bit id.
3. **Fetch a record** by id from the store.

**Edge cases**

- **More than the counter allows in one millisecond:** wait for the next millisecond.
- **Clock moves backwards** (time sync): refuse to issue ids until the clock passes the last used time.
- **Two id servers with the same machine number:** prevented by assigning numbers from a registry at start-up.
- **App crashes with unused ids in its batch:** they are simply skipped; gaps are fine.

## 5. Define APIs or system interfaces

```
ID generator:  GET /ids?count=100   → 200 { ids: ["7350112480567296001", ...] }
Records:       POST /records { ... }  → 201 { id: "7350112480567296001" }
               GET  /records/{id}     → 200 { ... }     404 unknown
```

IDs are sent as **strings** in JSON, because JavaScript numbers lose precision beyond 2⁵³.

Better still, the generator can be a **library inside each app server** (with its own machine id), so getting an ID needs no network call at all. The separate service shown on the canvas works the same way.

## 6. Define the data model

```
records(id bigint PRIMARY KEY, ..., created_at)
```

The creation time can be read straight from the ID (`id >> 22` + epoch), so "newest first" can sort by `id`.

**Machine ids:** each generator gets a unique 10-bit id at start-up from a coordination store (a lease that expires if the machine dies), or from its deployment configuration. Two running generators must never share one.

**Access patterns**

- Get an ID: from the app's in-memory batch of 100; when it runs low, fetch the next batch from a generator.
- Create a record: `INSERT INTO records (id, ...)` keyed by the new ID.
- Newest first: sort by `id`, since the time is in the top bits (`id >> 22` + epoch).
- Machine id: each generator takes a lease on a unique 10-bit id at start-up and renews it.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 27:** create records, using IDs from a pre-fetched batch.
- **ID generator × 2:** each combines time, its own machine id and a sequence; no coordination between them.
- **Coordination store:** hands out machine-id leases so two generators never share one.
- **NoSQL record store (8 nodes, 3 copies):** stores the records under their new IDs.

Client → Load balancer → 27 App servers → **ID generator** (2 instances, Snowflake scheme) and a NoSQL record store.

**Create flow**

1. The app takes the next ID from its in-memory batch (fetching 100 more when it runs low).
2. It writes the record with that ID and returns it, about 28 ms.

**Generating an ID**

1. Read the current millisecond.
2. If it equals the last one, increment the sequence; if the sequence is exhausted, wait for the next millisecond. Otherwise reset the sequence to 0.
3. If the clock has gone backwards, wait (or refuse) until it passes the last timestamp used.
4. Combine `time | machine id | sequence` into one 64-bit number.

## 8. Deep-dive into the hardest parts

**Why time-sortable IDs instead of random UUIDs?**

- **Index locality:** a B-tree index stores keys in order. Random UUIDs insert all over the index, touching many pages and causing page splits and cache misses. Time-ordered IDs append near the end, which is fast and keeps the working set small.
- **Sorting for free:** "newest first" is `ORDER BY id DESC`; cursors can be the ID itself.
- **Size:** 64 bits vs 128 bits makes every index and foreign key smaller.
- **Downsides:** IDs reveal creation time and roughly how many you create, and they're guessable. Use random tokens where secrecy matters. UUIDv7 is a standard that adds time ordering to UUIDs if 128 bits is acceptable.

**What if a machine's clock jumps backwards?** Clocks are adjusted by NTP and sometimes jump. If the time goes back, the generator could repeat a timestamp it already used, and with the same sequence values it would produce **duplicate IDs**. Defences:

- Remember the **last timestamp used**. If the clock reads earlier, **wait** until it catches up (fine for small jumps of a few ms).
- If the jump is large (say over 1 second), **refuse to generate**, raise an alert and take the generator out of rotation. The other instance keeps serving.
- Run NTP in "slew" mode (adjust gradually, never jump), and persist the last timestamp so a restart with a wrong clock is detected.

**Alternative considered:** random UUIDv4 generated in each app server. It needs no service, clock or machine id, but the IDs are 128 bits, aren't sortable by time, and their randomness scatters inserts across the index, which hurts write performance at 20,000 a second.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Snowflake IDs:** no shared counter and no coordination per ID; only roughly ordered across machines (two machines' IDs in the same millisecond interleave), and they depend on sane clocks.
- **UUIDv4 (random):** no clocks or machine ids needed; worse index locality and twice the size.
- **Library vs service:** a library removes the network hop; a service centralizes machine-id management.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One generator down | Nothing | The other instance; apps hold pre-fetched batches. |
| Clock jumps back | That generator pauses or stops | Wait or refuse; alert; others continue. |
| Two machines get the same machine id | Possible duplicates | Lease-based assignment; uniqueness check on the primary key catches a clash. |
| Store node down | Nothing | 3 copies. |

**Availability:** the question sets no availability target, and the design has no single point of failure. If one generator fails, the other serves every request, and apps keep working from their pre-fetched batches meanwhile. A generator whose clock jumps backwards stops itself rather than risk duplicates.

**Security, privacy and abuse protections**

- **Ids reveal creation time and roughly the volume;** where that matters (public URLs), show a separate random public id.
- **Never use ids as secrets** (for example in password-reset links).
- **The id service is internal only.**

## 10. Cover operations and validate the design

**What to watch**

- IDs per second per generator, and sequence exhaustion events.
- Clock offset (alert above 100 ms) and clock-backwards events.
- Duplicate-key errors on insert (should be zero).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Unique 64-bit IDs | Time + machine id + sequence. |
| Roughly time-sorted | Timestamp in the high bits. |
| No shared counter, no SPOF | Independent generators (2+), or a library per server. |
| Survives clock problems | Last-timestamp check; wait or refuse. |
| 20,000 writes/s | Generators 10.5%, store 76%, app 78%. |
| p99 ≤ 50 ms | Canvas estimate: about 28 ms. |

**Summary:** replace the single counter with Snowflake-style IDs (time, machine id, sequence) generated independently by several instances, and guard against clocks moving backwards.

**Next improvement:** move generation into a library in each app server with lease-assigned machine ids, removing the network hop entirely.

**Limitations:** ids are only roughly time-ordered across servers.

**If requirements grow:** more id servers (machine bits allow 1,024), or UUIDv7 generated in each app with no service at all.
