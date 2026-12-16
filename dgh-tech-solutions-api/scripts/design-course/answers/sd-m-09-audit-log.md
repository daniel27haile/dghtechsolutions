# An audit log for admin actions: model answer

## 1. Clarify the problem and scope

**What we are designing:** an audit log that records every administrative action: who did what, when, and the data before and after. Regulators require it. Records must be hard to change and must survive failures.

**Users and main use cases**

- Admins perform actions in the product (change a user's role, refund an order…); each one produces an audit record.
- Compliance staff and auditors search the log.

**Facts from the question:** 300 admin writes/s, 50 reads/s, p99 of 150 ms or less.

**Assumptions**

- An audit record is about 2 kB, including before/after snapshots *(assumption)*.
- Records are kept for 7 years *(assumption; common regulatory period)*.
- The audit record may appear in the log a few seconds after the action *(assumption)*.
- Each worker writes about 50 records/s *(the canvas's default)*.

**Out of scope:** user-facing activity history, and security monitoring of the log's contents (alerts on suspicious actions).

## 2. Define requirements

**Functional requirements**

1. Record every admin action: actor, action, target, time, before, after, request context.
2. Search the log by actor, target and time range.
3. Nothing can update or delete an audit record through the application.

**Non-functional requirements**

- **Scale:** 300 writes/s and 50 reads/s *(from the question)*.
- **Latency:** p99 of 150 ms or less for admin actions *(from the question)*.
- **Durability:** no audit record is lost, even if a database fails *(from the question: "must survive failures")*.
- **Integrity:** records are append-only, and tampering, even by a database administrator, can be detected *(from the question and task)*.
- **Completeness:** an action that commits always produces a record *(assumption, regulators expect it)*.
- **Security:** only compliance roles can read the log; read access itself is logged *(assumption)*.
- **Availability:** no target in the question; the design has no single point of failure (see section 9).

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Records per day | 300 × 86,400 | ≈ 26 million | |
| Storage per year | 26 M × 2 kB × 365 | ≈ 19 TB | ≈ 130 TB over 7 years: partition by month and move old partitions to cheaper storage. |
| Main database | 50 ÷ (2 × 3,000) + 300 ÷ 1,000 | ≈ 31% | Primary + replica with failover. |
| Queue | 300 ÷ 5,000 | 6% | One partition. |
| Workers | 300 ÷ (7 × 50) | ≈ 86% (busy) | Seven drain 350/s, so the backlog doesn't grow. An eighth (75%) adds headroom. |
| Audit database | 300 ÷ 1,000 | 30% | Primary + replica with failover. |
| App servers | 350 ÷ 2,000 | 17.5% | Two instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Admin action (write) | 2 + 20 + 10 + 5 (enqueue) | 37 ms, under 150 ms |
| Read | 2 + 20 + 10 | 32 ms |

**What this tells us:** the volume is steady but adds up: about 26 million records a day and 19 TB a year, so the audit store needs its own database and a plan for old data. The workers are the busiest part at about 86%. Writing the audit record through an outbox and a queue keeps admin actions fast (about 37 ms) while making sure no record is lost.

## 4. Identify the main flows

1. **An admin acts.** The app performs the change and, in the same transaction, writes an outbox row describing it (actor, action, before, after).
2. **Record it.** The audit event goes onto the queue; workers append it to the audit database.
3. **Search the log.** Compliance staff query by actor, target and time range.

**Edge cases**

- **The app crashes after the change:** the outbox row committed with it, so the audit event is still sent.
- **An event delivered twice:** the event id is unique in the audit database, so it is stored once.
- **Huge before/after data:** store a diff, or the full objects in object storage with a hash in the record.
- **Audit database slow:** events wait in the queue; the admin action is not blocked.

## 5. Define APIs or system interfaces

**Audit event (queue message), produced for each admin action:**

```
{
  "eventId": "01JF3K…",                 // unique; the idempotency key
  "occurredAt": "2026-12-11T14:03:22.418Z",
  "actor":   { "id": 17, "role": "support_admin", "ip": "203.0.113.5" },
  "action":  "user.role.update",
  "target":  { "type": "user", "id": 9012 },
  "before":  { "role": "member" },
  "after":   { "role": "admin" },
  "requestId": "req-7f3c…",
  "reason":  "ticket #4412"
}
```

**Search API (compliance only):**

```
GET /audit?actorId=17&from=…&to=…&cursor=…   → 200 { records: [...], nextCursor }
403 if the caller lacks the compliance role
```

There is deliberately **no** update or delete endpoint.

## 6. Define the data model

**Main database: outbox table** (see section 8)

```
audit_outbox(event_id PK, payload jsonb, created_at, published_at NULL)
```

**Audit database (append-only)**

```
audit_records(
  seq         bigint PRIMARY KEY,           -- increasing sequence
  event_id    uuid NOT NULL UNIQUE,         -- duplicates rejected
  occurred_at timestamp NOT NULL,
  actor_id    bigint NOT NULL,
  action      text NOT NULL,
  target_type text NOT NULL,
  target_id   text NOT NULL,
  before      jsonb, after jsonb, context jsonb,
  prev_hash   bytea NOT NULL,
  hash        bytea NOT NULL                -- hash(prev_hash || this record)
) PARTITION BY RANGE (occurred_at)
INDEX ON audit_records (actor_id, occurred_at)
INDEX ON audit_records (target_type, target_id, occurred_at)
```

**Append-only** is enforced in the database: the writer role is granted `INSERT` and `SELECT` only. There is no `UPDATE` or `DELETE` permission, plus a trigger that rejects them.

**Access patterns**

- Admin action: in **one transaction**, change the business data and insert an `audit_outbox` row.
- Publisher: read `audit_outbox WHERE published_at IS NULL ORDER BY created_at`, put each on the queue, set `published_at`.
- Worker: `INSERT` into `audit_records`; the unique `event_id` rejects a duplicate delivery. Rows are never updated or deleted.
- Investigation: `audit_records` by actor, target or time range, using indexes on those columns.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 2:** the admin application.
- **Main database (primary + failover replica):** business data plus the outbox table, written in the same transaction as each admin action.
- **Queue:** carries audit events from the outbox to the workers and holds them if the audit database is down.
- **Workers × 7:** write events to the audit database, linking each to the previous one with a hash.
- **Audit database (append-only, failover replica, continuous backups):** the permanent record; the app can insert but never update or delete.

- **Admin path:** Client → Load balancer → 2 App servers → Main database (primary + failover replica).
- **Audit path:** App → **Queue** → 7 Workers → **Audit database** (separate, append-only, continuous backups, replica with failover).

**Flow**

1. The admin action and its `audit_outbox` row are written in **one transaction** in the main database.
2. The app publishes the event to the queue (and a relay re-publishes any outbox rows not yet marked published).
3. A worker inserts it into `audit_records`, computing the hash chain; `event_id UNIQUE` makes redelivery harmless.
4. The audit database streams its changes to backup storage continuously (**point-in-time recovery**) and to its replica.

A separate database keeps audit data's different rules (append-only, 7-year retention, strict access) away from the product database. Admins with product database access don't automatically get audit write access.

## 8. Deep-dive into the hardest parts

**Never missing a record: the outbox.** If the app commits the admin action and then crashes before publishing, the event is lost. The fix is the **transactional outbox**: write the event to an outbox table in the *same* transaction as the action, so both exist or neither does. A relay publishes unpublished rows and marks them. Delivery is **at-least-once** (an event may be published twice); `event_id UNIQUE` in the audit database turns duplicates into no-ops. Together: every committed action yields exactly one stored record.

**Detecting tampering, even by a database administrator.** Permissions stop the application, but a DBA could change rows directly. To make changes *detectable*:

- **Hash chain:** each record stores `hash = SHA-256(prev_hash || record)`. Changing or deleting any record breaks every hash after it. A verifier walks the chain regularly.
- **External anchoring:** every hour, publish the latest hash somewhere the DBA can't change: write-once object storage (**WORM**, write once read many, with retention lock), or a separate team's system. A rewritten chain then won't match the anchored hash.
- **Separation of duties:** different people administer the product database, the audit database and the anchor store.
- Managed "ledger" databases provide the same idea built in.

**Alternative considered:** writing the audit record directly from the app after the admin action. If the app crashes between the action and the audit write, the action happened but the record is missing, which a regulator would not accept. The outbox writes both in one transaction.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async via queue:** admin actions aren't slowed by audit writes (37 ms estimate). The cost is that a record appears a few seconds later; the outbox ensures it always appears.
- **Separate database:** stronger isolation and retention rules, and one more system to run.
- **Hash chain:** inserts must be ordered (each needs the previous hash). At 300/s, a single ordered writer, or one chain per partition, is enough.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Queue down | Admin actions still succeed | Events wait in the outbox; the relay publishes later. |
| Workers down | Log falls behind | Queue holds the backlog; workers catch up (add an eighth for headroom). |
| Audit primary down | Log writes pause | Failover to the replica; queue buffers meanwhile. |
| Data corrupted or deleted | Verifier detects a broken chain | Restore from continuous backups to the moment before; compare with anchored hashes. |
| Main database down | Admin actions fail | Failover to its replica. |

**Availability:** the question asks that records survive failures, not for a particular uptime. Both databases run with a failover replica, and the queue keeps events while the audit database or the workers are down, so records are delayed, never lost. Admin actions depend only on the main database (about 99.99% with failover).

**Security, privacy and abuse protections**

- **Append-only:** the application's database user can only insert, never update or delete.
- **Tamper evidence:** each record includes a hash of the previous one, so a changed record breaks the chain.
- **Restricted access** to search the log, itself audited; personal data in before/after fields is minimized.

## 10. Cover operations and validate the design

**What to watch**

- Unpublished outbox rows older than 1 minute (alert).
- Queue backlog and worker throughput.
- Audit insert errors and duplicate rejections.
- Hash-chain verification result, run daily; alert on any break.
- Backup lag, and who reads the audit log (reading it is also audited).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Record every admin action | Outbox in the same transaction → queue → workers. |
| Search the log | Indexes on actor and target with time. |
| No updates or deletes | INSERT-only role, trigger, no API. |
| Detect tampering | Hash chain + hourly anchor in WORM storage. |
| Survive failures | Replica with failover, continuous backups, queue + outbox buffering. |
| 300 writes/s, 50 reads/s | Workers 86% (eight recommended), audit DB 30%, main DB 31%. |
| p99 ≤ 150 ms | Canvas estimate: about 37 ms. |

**Summary:** admin actions write an outbox row in the same transaction; a queue and workers append records to a separate, append-only, hash-chained audit database that is replicated and continuously backed up.

**Next improvement:** add an eighth worker, archive partitions older than a year to WORM object storage, and run the chain verifier automatically every hour.

**Limitations:** search over years of data on one database gets slow.

**If requirements grow:** partition by month, move old months to cheap object storage, and index for search in a separate engine.
