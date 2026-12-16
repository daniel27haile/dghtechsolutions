# A file storage and sync service: model answer

## 1. Clarify the problem and scope

**What we are designing:** a cloud drive. People store files and see the same files on every device; a change on a laptop must reach the phone within seconds, and no file may ever be lost.

**Users and main use cases**

- Upload a new file or a new version of a file.
- List folders and download files on any device.
- Keep devices in sync: a change on one shows up on the others.
- Restore an older version of a file.

**Facts from the question:** 20,000 metadata reads a second (folder listings, sync checks), 2,000 file changes a second, 30,000 downloads a second, p99 of 200 ms for API calls, 99.95% availability.

**Assumptions**

- Files are split into 4 MB chunks; the average file is about 2 MB, the largest are many GB *(assumption)*.
- About 50 million users, 3 devices each on average *(assumption)*.
- Old versions are kept for 30 days *(assumption)*.

**Out of scope:** real-time co-editing of documents, sharing permissions beyond "my files", search inside file contents.

## 2. Define requirements

**Functional requirements**

1. Upload files of any size, resuming after an interrupted connection.
2. Download files and list folders.
3. Notify a user's other devices of changes within seconds.
4. Keep old versions; never lose a file silently on a conflict.

**Non-functional requirements**

- **Scale:** 20,000 reads/s, 2,000 writes/s and 30,000 downloads/s *(from the question)*.
- **Latency:** p99 of 200 ms or less for API calls *(from the question)*; file transfer time depends on size and bandwidth.
- **Durability:** an uploaded file is never lost: object storage keeps several copies *(from the question)*.
- **Availability:** at least 99.95% *(from the question)*, with no single point of failure.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| API requests | 20,000 + 2,000 | 22,000 req/s | Metadata only; file bytes go elsewhere. |
| App servers | 22,000 ÷ 30,000 | ≈ 73% | 30 instances. |
| Metadata cache | 22,000 ÷ (2 × 50,000) | 22% | 80% of listings are answered here. |
| Metadata database | 4,000 ÷ (4 shards × 2 copies × 3,000) + 2,000 ÷ (4 × 1,000) | 17% + 50% ≈ 67% | One primary would need 200% for writes; four shards by user. |
| Downloads | 30,000 × (1 − 0.5) | 15,000/s to object storage | Private files cache poorly: about 50% CDN hits. |
| Object storage | (15,000 + 2,000 uploads) ÷ 100,000 | 17% | Managed, many copies. |
| New data per day | 2,000 changes/s × 2 MB × 86,400 | ≈ 350 TB/day before deduplication | Chunk deduplication and changed-chunks-only uploads cut this sharply. |
| Sync notifications | 2,000 ÷ (50 × 50) | 80% | 50 notifier workers. |
| Realtime gateway | 2,000 ÷ (2 × 5,000) | 20% | Push "something changed" to connected devices. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| List a folder, average | LB 2 + app 20 + cache 1 + 20% × 10 | 25 ms |
| List a folder, p99 (a miss) | 2 + 20 + 1 + 10 | 33 ms, under 200 ms |
| Commit a change | 2 + 20 + cache 1 + database 10 + object storage 50 + enqueue 5 | 88 ms |
| Download, p99 | CDN 10 + object storage 50 (a miss) | 60 ms to first byte |
| Availability (canvas) | redundant app servers, cache, sharded database with failover, managed storage | reads ≈ 99.99%, writes ≈ 99.96%, downloads ≈ 99.99% (target 99.95%) |

**What this tells us:** the bytes and the metadata need different systems. Bytes are huge but simple (store, fetch by key): object storage and a CDN. Metadata is small but busy and must be exact: a sharded SQL database, because 2,000 writes a second is twice what one primary can take.

## 4. Identify the main flows

1. **Upload a file.** The client splits the file into chunks and hashes each; it asks which chunks the server lacks; it uploads only those, then commits the new version (file → list of chunk hashes).
2. **Sync another device.** The commit adds an entry to the user's change log; a notifier pushes "changed" to the user's connected devices; each device asks for changes since its cursor and downloads the new chunks.
3. **Download.** The client gets signed URLs for the file's chunks and fetches them through the CDN.
4. **Restore a version.** The app commits an older version's chunk list as the newest version; no bytes move.

**Edge cases**

- **Upload interrupted:** chunks already uploaded stay; the client resumes with the missing ones.
- **Two devices edit the same file offline:** the second commit sees a newer version than it started from; both are kept ("report (Ada's laptop).docx") and the user chooses.
- **Device offline for weeks:** its cursor is older than the kept change log; it does a full listing compare instead.
- **The same file uploaded by many users:** identical chunks are stored once (deduplication by hash).
- **Deleting a file:** it moves to trash for 30 days; chunks are deleted only when no version references them.

## 5. Define APIs or system interfaces

```
POST /files/{fileId}/uploads          { chunkHashes: ["a1f…", "9c3…", …] }
200 { missing: ["9c3…"], uploadUrls: { "9c3…": "https://storage…signed" } }

POST /files/{fileId}/versions         { baseVersion: 6, chunkHashes: [...], size, name, folderId }
200 { version: 7 }      409 { conflict: true, latest: 8 }    (someone else committed first)

GET  /changes?cursor=88121            → { changes: [ { fileId, version, op } ], cursor: 88140 }
GET  /files/{fileId}/download         → { chunks: [ { hash, url } ] }     (signed, short-lived URLs)
```

Over the realtime connection the server only sends `{ "type": "changed" }`; the device then calls `/changes`. `baseVersion` is what turns a lost update into a visible conflict.

## 6. Define the data model

**Metadata (SQL, sharded by `user_id`):**

```
files(user_id, file_id, folder_id, name, latest_version, deleted_at, PRIMARY KEY (user_id, file_id))
versions(user_id, file_id, version, chunk_hashes, size, created_at, device_id)
changes(user_id, seq, file_id, version, op)        -- the per-user change log
```

**File chunks (object storage):** `chunks/{sha256}` → 4 MB of bytes, versioning on. **Chunk references** (`chunk_refs(hash, count)`) say when a chunk is no longer used.

**Access patterns**

- List a folder: `files WHERE user_id = ? AND folder_id = ?` (cached).
- Commit: in one transaction on the user's shard, insert into `versions` and `changes` and update `files.latest_version` only if it still equals `baseVersion`.
- Sync: `changes WHERE user_id = ? AND seq > cursor ORDER BY seq`.
- Upload check: which of these hashes exist in `chunk_refs`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **CDN:** delivers file chunks close to the user through short-lived signed URLs.
- **Object storage (resumable uploads, versions kept):** the file chunks, stored once per hash and never edited.
- **Load balancer and app servers × 30:** metadata API: listings, commits, change log and signed URLs.
- **Metadata cache (2 nodes):** folder listings and file records.
- **File metadata (SQL, 4 shards by `user_id`, replica + failover):** files, versions and each user's change log.
- **Queue and sync notifiers × 50:** turn each commit into a push without slowing the commit.
- **Realtime gateway:** keeps each device's connection open and pushes "changed".

**Upload flow**

1. The client hashes its chunks and asks which are missing.
2. It uploads only the missing chunks straight to object storage with signed URLs (resumable).
3. It commits the new version with `baseVersion`; the app writes the version and the change log entry in one transaction, about 88 ms.
4. The app enqueues a notification; a worker pushes "changed" to the user's other devices.

**Sync flow**

1. A device receives "changed" (or reconnects).
2. It calls `/changes` with its cursor and gets the new versions.
3. It downloads any chunks it doesn't have through the CDN.

## 8. Deep-dive into the hardest parts

**Chunking and deduplication.** Splitting files into chunks named by their hash gives three wins. An edit to a large file uploads only the changed chunks. Identical chunks (the same attachment saved by thousands of people) are stored once. And a resumed upload simply sends the chunks that are still missing. The cost is the reference counting needed before a chunk can be deleted.

**Conflicts.** Each commit carries the version it started from. If the file has moved on (another device committed first), the commit is rejected with `409` and the client saves its version as a conflicted copy. Silently picking a winner (last write wins) would lose someone's work, which is the one thing a file service must never do.

**Notify, then pull.** Pushing whole changes over the realtime connection would be fragile (a device offline misses them). Instead the push is only a hint; the change log with a per-device cursor is the source of truth. A device that missed every push still catches up on its next `/changes` call.

**Alternative considered:** storing files as rows in the database (BLOBs). It keeps everything in one place, but makes the database huge, slow to back up and expensive, and doesn't give resumable uploads or CDN delivery. Bytes belong in object storage; the database keeps pointers.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Chunks + dedup:** big savings in storage and upload time, at the cost of reference counting and a more complex client.
- **Sharding by user:** each user's files and change log live on one shard (simple transactions), but shared folders between users need extra care (section 10).
- **CDN for private files:** fast downloads with signed URLs, but a low hit rate (about 50%).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Upload interrupted | Progress resumes | Missing chunks re-sent. |
| Shard primary down | That shard's users can't commit for about 30 s | Failover to the replica; the client retries the commit. |
| Notifier workers behind | Other devices update a little later | Queue buffers; devices also poll on open. |
| Realtime gateway instance down | Devices reconnect | They call `/changes` on reconnect. |
| Chunk deleted by mistake | A file can't download | Versioned object storage restores it. |

**Availability:** 30 app servers, a two-node cache, four shards each with a replica and failover, and managed object storage and CDN give about **99.99% for reads**, **99.96% for writes** and **99.99% for downloads** on the canvas, above the 99.95% target, with no single point of failure.

**Security, privacy and abuse protections**

- **Signed, short-lived URLs** for every chunk; buckets are never public.
- **Encryption at rest and in transit;** keys per user for large customers *(assumption)*.
- **Deduplication only within a user** (or with care across users), so nobody can probe whether someone else stores a given file.
- **Quotas and rate limits** on uploads; malware scanning of new files.

## 10. Cover operations and validate the design

**What to watch**

- Commit p99 and conflict rate.
- Time from a commit to other devices receiving it.
- Shard load (alert above 80%) and replication lag.
- Upload resume rate and failed chunk uploads; storage growth and dedup ratio.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Large, resumable uploads | Chunks uploaded straight to object storage with multipart uploads. |
| Fast downloads | CDN with signed URLs. |
| Sync within seconds | Change log + queue + realtime push, then pull. |
| No silent loss | `baseVersion` check, conflicted copies, versions kept. |
| 22,000 API req/s, 30,000 downloads/s | App 73%, cache 22%, shards 67%, storage 17%, CDN 3%. |
| p99 ≤ 200 ms | Canvas estimate: 33 ms listings, 88 ms commits. |
| 99.95% | About 99.96% to 99.99% on the canvas; no single point of failure. |

**Summary:** split files into hashed chunks in object storage, keep exact metadata and a per-user change log in a database sharded by user, push a "changed" hint to other devices and let them pull from their cursor, and never resolve a conflict by throwing work away.

**Next improvement:** shared folders as their own "namespace" with its own change log, so several users can sync the same folder.

**Limitations:** private downloads cache poorly on the CDN; reference counting must be exact or chunks leak or vanish.

**If requirements grow:** regional storage and metadata for data residency, cold storage tiers for old versions, and LAN sync between devices on the same network.
