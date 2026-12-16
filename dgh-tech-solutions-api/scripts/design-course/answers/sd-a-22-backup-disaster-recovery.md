# Backups and disaster recovery: model answer

## 1. Clarify the problem and scope

**What we are designing:** protection for a product's data against mistakes and disasters. An engineer ran a DELETE without a WHERE clause, and the newest backup was 23 hours old. Leadership now wants a **recovery point objective (RPO)** of 5 minutes (at most 5 minutes of data lost) and a **recovery time objective (RTO)** of 1 hour (back in service within an hour), for the database and user files.

**Users and main use cases**

- Customers use the product as usual (reads, writes, file uploads).
- Engineers recover from mistakes (bad deletes, bad migrations) and from disasters (a region lost).

**Facts from the question:** 2,000 reads/s, 200 writes/s, p99 of 100 ms or less; RPO 5 minutes, RTO 1 hour, including user files.

**Assumptions**

- The database is about 500 GB *(assumption)*.
- User files total about 20 TB *(assumption)*.
- Backups are kept for 35 days *(assumption)*.

**Out of scope:** application-level undo for individual users.

## 2. Define requirements

**Functional requirements**

1. Restore the database to any moment in the last 35 days.
2. Keep a standby copy of the database in another region, receiving every change.
3. Keep old versions of user files, and protect them from deletion.
4. Recover from a mistake or a region loss within the RTO.

**Non-functional requirements**

- **RPO:** 5 minutes or better *(from the question)*.
- **RTO:** 1 hour *(from the question)*.
- **Scale:** 2,000 reads/s, 200 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Security:** backups can't be deleted or changed by the same credentials that run production *(assumption)*.
- **Verified:** restores are tested regularly *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Change log (WAL) per day | 200 writes/s × 1 kB × 86,400 | ≈ 17 GB | Stored continuously for point-in-time recovery. |
| Restore time (database) | 500 GB ÷ ~500 MB/s + replaying logs | ≈ 20–40 min | Within the 1-hour RTO, if rehearsed. |
| Standby lag | asynchronous, cross-region | seconds | RPO for a region loss: seconds. |
| File versions | 20 TB × a few % changed per month | ≈ +1 TB/month | Lifecycle rules expire old versions after 35 days. |
| Main database | 2,000 ÷ 6,000 + 200 ÷ 1,000 | 33% + 20% = 53% | Primary + replica with failover. |
| Standby | 200 ÷ 1,000 | 20% | Applies every write. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read | LB 2 + app 20 + SQL 10 | 32 ms, under 100 ms |
| Write with a file upload | 2 + 20 + SQL 10 + object storage 50 | 82 ms, under 100 ms |

**What this tells us:** the change log is only about 17 GB a day, so archiving it every few minutes for a 5-minute RPO is cheap. The harder number is the RTO: restoring 500 GB and replaying logs takes about 20 to 40 minutes, inside the 1-hour target only if it is rehearsed. Replication alone protects against hardware or region loss, not against a bad DELETE, which it copies within milliseconds.

## 4. Identify the main flows

1. **Normal write.** The app writes to the main database; the change goes to the in-region replica, the continuous backup (the log is archived every few seconds), and the standby in the other region.
2. **File upload or replace.** The file goes to object storage with versioning; the old version is kept.
3. **Recover from a mistake.** Find the time of the bad statement; restore a copy of the database to one second before it; copy back the affected rows (or switch to the restored copy); restore deleted file versions.
4. **Recover from a region loss.** Promote the standby in the other region; point the app there; serve files from the replicated bucket.

**Edge cases**

- **Bad DELETE noticed hours later:** restore to a side copy, then merge back only the deleted rows, so later good writes are kept.
- **Ransomware or a compromised account deleting backups:** backups are in a separate account with object lock (can't be deleted before their expiry).
- **The standby has copied the mistake too:** expected; the standby protects against region loss, the point-in-time backup against mistakes.
- **A user deletes a file by accident:** the previous version can be restored.

## 5. Define APIs or system interfaces

```
User API: unchanged.

Operator runbooks (not public APIs):
restore-db --to-time="2026-12-11T09:41:59Z" --target=orders_restore     (point-in-time restore to a side copy)
promote-standby --region=us-west                                        (region loss)
restore-file --key=users/77/contract.pdf --version=3                    (object version)
restore-drill --quarterly                                               (timed test against the RTO)
```

## 6. Define the data model

- **Main database:** unchanged tables; the write-ahead log is archived continuously to backup storage.
- **Backups:** a daily snapshot plus the archived log since then, kept 35 days, in a separate account, encrypted, with object lock.
- **Files:** object storage with **versioning** (every overwrite or delete keeps the previous version) and replication to the other region; lifecycle rule removes non-current versions after 35 days.

**Access patterns**

- Normal reads and writes: the main database and object storage, unchanged.
- Continuous backup: a base backup plus every change-log segment, archived at least every 5 minutes.
- Point-in-time restore: restore the base backup into a side copy and replay logs up to just before the mistake.
- Files: every overwrite or delete keeps the previous version for 35 days.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** serve the product as before.
- **Main database (primary + replica with failover):** survives a disk or machine failure in about 30 s.
- **Continuous backups (base backups + archived change log):** allow a restore to any moment, for mistakes.
- **Standby database in another region:** receives every change within seconds, for a regional disaster.
- **User files (object storage, versioned and replicated to another region):** old versions undo overwrites and deletes.

- **Serving:** Client → LB → App → **Main database** (replica + failover) and **User files** (object storage, versioning on).
- **Protection:**
  - **Continuous backups** on the main database (point-in-time recovery).
  - **Standby database in another region**, receiving every change.
  - **Versioned files** (and cross-region replication of the bucket).

**Recovering from a bad DELETE**

1. Find the time just before the statement ran (from logs or the audit trail).
2. Restore a side copy of the database to that moment.
3. Copy the deleted rows back into the live database, checking for later changes.
4. Users lose at most the few minutes since the last archived log segment, not 23 hours.

## 8. Deep-dive into the hardest parts

**Why replication alone doesn't protect against a bad DELETE.** Replicas copy every committed change within milliseconds, including the DELETE. A replica is a perfect copy of the current state, mistakes included. It protects against **losing hardware or a region**, not against **wrong changes**. For those you need **history**: point-in-time recovery from backups (a snapshot plus the log) lets you rebuild the database as it was at 09:41:59, one second before the mistake. You need both.

| Threat | Protection | RPO | RTO |
| --- | --- | --- | --- |
| Disk or server failure | In-region replica, automatic failover | ≈ 0 | ≈ 30 s |
| Region lost | Cross-region standby | seconds | minutes |
| Bad DELETE / bad migration | Point-in-time restore | ≈ 0 (to the second) | 20–40 min |
| Deleted or overwritten file | Object versioning | 0 | minutes |
| Attacker deletes backups | Separate account, object lock | as above | as above |

**How do you know backups actually restore?** Only by restoring them. Every quarter (and after big changes), run a **restore drill**: restore the database to a random point in a separate environment, run checks (row counts, a few known records), restore some files, and **time it** against the RTO. Automate a smaller daily check that the latest backup can be restored. A backup that has never been restored is a hope, not a backup.

**Alternative considered:** more frequent nightly-style snapshots (say, every hour). They are simpler than log archiving, but an hourly snapshot still loses up to an hour of data, twelve times the 5-minute RPO, and each snapshot of a 500 GB database is heavy to take.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Three protections** (replica, standby, backups) cost storage and a second region, but each covers threats the others don't.
- **Asynchronous standby:** no extra write latency, but seconds of RPO for a region loss (well inside 5 minutes).
- **File versioning:** cheap protection, but storage grows; lifecycle rules control it.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Bad DELETE | Missing data until restored | Point-in-time restore to a side copy; merge back. |
| Region lost | Outage of minutes | Promote standby; files from the replicated bucket. |
| Primary disk fails | ≈ 30 s of write errors | In-region failover. |
| Backup job silently failing | Nothing (until needed) | Alert if the archived log is older than 5 minutes; daily restore check. |

**Availability:** the question sets an RPO of 5 minutes and an RTO of 1 hour rather than an availability target. Hardware failures are covered by the in-region replica (about 30 s), a region loss by the standby (minutes, seconds of data), and mistakes by point-in-time restore (20 to 40 minutes).

**Security, privacy and abuse protections**

- **Backups in a separate account** with object lock: production credentials (or an attacker holding them) can't delete them.
- **Encryption** of backups and file versions, with keys managed separately.
- **Restricted, logged access** to restore operations, which expose all data.
- **Deletion requests (privacy laws):** deleted data ages out of backups within 35 days; document this.

## 10. Cover operations and validate the design

**What to watch**

- Age of the newest archived log segment (the live RPO; alert above 5 minutes).
- Standby replication lag.
- Last successful restore drill and its duration.
- Backup storage growth, and versioning enabled on every bucket.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Restore to any point | Continuous backups (snapshot + archived log). |
| Standby in another region | Main → standby replication. |
| Old file versions | Object storage versioning, replicated. |
| RPO 5 minutes | Log archived every few seconds; standby seconds behind. |
| RTO 1 hour | Restore in 20–40 minutes, proven by drills. |
| p99 ≤ 100 ms | Canvas estimates: 32 ms reads, 82 ms writes with files. |

**Summary:** replicas for hardware failure, a cross-region standby for regional disasters, point-in-time backups for mistakes, versioned files, backups locked in a separate account, and regular timed restore drills to prove the RPO and RTO.

**Next improvement:** move backups to a separate, locked account (immutable storage) and automate a daily partial restore check, alongside the quarterly full drill.

**Limitations:** restoring a large database still takes tens of minutes; merging back after a partial mistake needs care; storage costs grow with retention.

**If requirements grow:** delayed replicas (kept an hour behind, for fast mistake recovery), smaller RTO with warm restore environments, and longer retention for compliance.
