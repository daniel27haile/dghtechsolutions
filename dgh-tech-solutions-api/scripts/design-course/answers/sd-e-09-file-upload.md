# A file upload service: model answer

## 1. Clarify the problem and scope

**What we are designing:** a service where users upload documents of up to 50 MB, see a list of their files and download them later.

**Users and main use cases**

- A signed-in user uploads a file.
- A user lists their files and downloads one.

**Facts from the question:** files are up to 50 MB; 300 reads/s and 100 writes/s; the current design has nowhere sensible to keep the files.

**Assumptions**

- The average file is about 2 MB *(assumption)*.
- Reads are "list my files" and "give me a download link" requests; the file bytes themselves are downloaded straight from storage *(design choice, section 8)*.
- Files are private to their owner *(assumption)*.

**Out of scope:** sharing, file previews, virus scanning (mentioned as a next step), resumable uploads (a Medium question).

## 2. Define requirements

**Functional requirements**

1. Upload a file (up to 50 MB).
2. List my files with name, size and date.
3. Download one of my files.
4. Store the files in object storage and their details in the database *(from the task)*.

**Non-functional requirements**

- **Scale:** 300 reads/s and 100 writes (uploads)/s *(from the question)*.
- **Latency:** p99 of 300 ms or less for the API calls *(from the question)*; the transfer time of the bytes depends on the user's connection and isn't part of it *(assumption)*.
- **Availability:** 99.9% *(from the question)*.
- **Durability:** an uploaded file is never lost *(assumption; object storage typically keeps several copies)*.
- **Security:** only the owner can list or download their files *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Upload bandwidth | 100 uploads/s × 2 MB | 200 MB/s ≈ 1.6 Gbit/s | A lot of data passes through the app servers in this design (see section 9). |
| New storage per day | 100/s × 86,400 × 2 MB | ≈ 17 TB/day | Far too much for a SQL database; object storage is built for this. |
| Metadata per day | 8.6 M rows × ~300 bytes | ≈ 2.6 GB/day | Small: fine for SQL. |
| App servers | 400 req/s ÷ (2 × 1,000) | 20% | Two instances, mainly for redundancy. |
| Database primary | 150 reads ÷ 3,000 + 100 writes ÷ 1,000 | 5% + 10% = 15% | Comfortable. |
| Upload API latency (p99 estimate) | LB 2 + app 20 + database 10 + object storage 50 | 82 ms | Meets 300 ms (plus transfer time). |
| List latency (p99 estimate) | LB 2 + app 20 + database 10 | 32 ms | Meets 300 ms. |
| Availability (uploads) | LB 0.9999 × apps 0.999975 × database 0.9999 × storage 0.9999 | ≈ 99.97% | Meets 99.9%. |

Request capacities, latencies and availabilities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the bytes and the details have very different sizes: about 17 TB of file data a day, but only about 2.6 GB of rows. That is why files go to object storage and only their details go to the database. The request load is small (app servers 20%, database 15%); upload bandwidth, about 1.6 Gbit/s, is the number to watch.

## 4. Identify the main flows

1. **Upload a file.** The app server checks the user and file size, then gives the browser a short-lived upload URL for object storage; the browser uploads the file directly; the app server records the file's details in the database.
2. **List my files.** The app server reads the user's file records (name, size, date) from the database.
3. **Download a file.** The app server checks the user owns it and returns a short-lived download URL; the browser fetches the file from object storage.

**Edge cases**

- **Upload interrupted:** the file record stays "pending" and is cleaned up after a day; the user can retry.
- **File over 50 MB:** refused before uploading (and enforced by the upload URL's size limit).
- **Same file name twice:** allowed; each file has its own id.
- **Record saved but upload never finished (or the reverse):** a cleanup job removes pending records and orphaned objects.

## 5. Define APIs or system interfaces

```
POST /files          (multipart upload: file + name)
201 Created  { "id": "f_81", "name": "contract.pdf", "size": 1843200 }

GET /files?cursor=…
200 { "files": [ { "id": "f_81", "name": "contract.pdf", "size": 1843200, "createdAt": "…" } ], "nextCursor": null }

GET /files/f_81/download
302 Found   Location: https://storage.example.com/u7/f_81?signature=…&expires=…   (valid 5 minutes)

DELETE /files/f_81   → 204
```

Errors: `413` file larger than 50 MB, `415` blocked file type *(assumption)*, `404` not your file, `401` not signed in.

## 6. Define the data model

**Database (`files` table: the details):**

| Field | Notes |
| --- | --- |
| `id` | Primary key. |
| `owner_id` | Indexed together with `created_at`: `(owner_id, created_at DESC)` for "my files, newest first". |
| `name`, `size`, `content_type` | Shown in the list; checked on upload. |
| `storage_key` | Where the bytes live, e.g. `u7/f_81`. Generated by the server, never taken from the user's file name. |
| `created_at` | |

**Object storage (the bytes):** one object per file under `storage_key`. Private: no public access.

**Why two stores:** each holds what it's good at. Object storage keeps huge, unchanging blobs durably and cheaply; the database answers "list my files" with an index and enforces ownership.

**Access patterns**

- "My files", newest first: `files WHERE owner_id = ? ORDER BY created_at DESC LIMIT 50`, served by the `(owner_id, created_at)` index.
- Upload: write the bytes to object storage, then `INSERT` one `files` row (100/s).
- Download: read the row by `id` (and check the owner), then fetch the bytes from object storage by `storage_key`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads uploads and list requests over the app servers.
- **App servers × 2:** check the session, the size and the type, stream the bytes to object storage and write the `files` row.
- **SQL database (primary + failover replica):** stores the file details (owner, name, size, `storage_key`), not the bytes.
- **Object storage:** stores the file bytes durably and cheaply: about 17 TB a day, which no database should hold.

**Upload flow**

1. The browser sends the file to `POST /files` through the load balancer.
2. The app server checks the session, size and type.
3. It stores the bytes in object storage under a new `storage_key` (about 50 ms plus transfer).
4. Only then does it insert the row into `files`. If the insert fails, a cleanup job later deletes the orphan object.
5. It returns `201` with the file id.

**List flow:** `GET /files` → app server → indexed query on `(owner_id, created_at)` → about 32 ms.

**Download flow**

1. `GET /files/f_81/download` → the app server checks that the file belongs to the signed-in user.
2. It creates a **signed URL**: a link to the object that includes an expiry time and a signature only our servers can make.
3. It replies `302` to that URL. The browser downloads the bytes **directly from object storage**, so they don't pass through our servers. (That's why there's no Client → Object storage line on the diagram: the bytes don't go through the parts we design.)

## 8. Deep-dive into the hardest parts

**Alternative considered: storing files in the SQL database**

- **Size:** 17 TB a day would make the database enormous; backups, restores and replication would take hours or days.
- **Cost:** database storage (fast disks with spare copies) costs far more per GB than object storage.
- **Load:** streaming 50 MB values through the database ties up connections and memory that queries need.
- Object storage is designed for exactly this: practically unlimited space, very high durability, and cheap per GB.

**Signed URLs for downloads**

- The app server stays the gatekeeper (it checks ownership before signing), but doesn't carry the bytes.
- Links expire after 5 minutes, so a leaked link stops working soon.
- **Alternative:** stream the file through the app server. Simpler access control, but every download would use app server bandwidth and time.

**Uploads through the app server: acceptable for now**

At 1.6 Gbit/s across two servers, uploads are the heaviest part of this design. It works and is simple, but it's the first thing to change as traffic grows: clients can upload straight to object storage with a signed *upload* URL (covered in a Medium question).

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Two stores:** best tool for each job, but they can get out of step (an object without a row, or the reverse). We write the object first and clean up orphans.
- **Uploads via app servers:** simple, but bandwidth-heavy.
- **Signed URLs:** fast downloads, but a link is usable by anyone who has it until it expires.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One app server fails during an upload | That upload fails; the user retries | The health check removes the server; retry goes to the other one. |
| Object storage slow or unavailable | Uploads fail with `503`; listing still works | Managed service, redundant; the client retries later. |
| Database primary fails | About 30 s of failed uploads and listings | Automatic failover to the replica. |
| Insert fails after the object was stored | An orphan object (wasted storage, invisible to users) | A daily job deletes objects with no matching row older than a day. |

**Availability:** load balancer 99.99% × two app servers side by side (99.9975%) × database with failover 99.99% × object storage 99.99% gives about **99.97% for uploads**, above the 99.9% target. Listing doesn't touch object storage, so it stays up even when storage is briefly unavailable.

**Security, privacy and abuse protections**

- **Private bucket:** files are only reachable through short-lived signed URLs issued after an ownership check.
- **Size and type limits;** scan uploads for malware before allowing downloads *(assumption)*.
- **Downloads use a content-disposition header** so uploaded HTML can't run as a page on our domain.
- **Encryption at rest** in object storage.

## 10. Cover operations and validate the design

**What to watch**

- Upload success rate and p99, and the size of uploaded files.
- Object storage errors and latency; alert if errors stay above 1% for 5 minutes.
- Orphan objects found per day by the cleanup job (should be close to zero).
- Database CPU, replication lag and failovers.
- App server network throughput: when it nears the network card's limit, move uploads to go straight to storage.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Upload, list, download | Four endpoints; downloads via signed URLs. |
| Files in object storage, details in the database | `storage_key` links the two. |
| 300 reads/s, 100 uploads/s | App servers 20%, database 15%, storage 0.1%. |
| p99 ≤ 300 ms | Canvas estimate: upload API about 82 ms, list about 32 ms. |
| 99.9% | About 99.97% for uploads; no single point of failure. |
| Private files | Ownership checked before listing or signing a URL. |

**Summary:** keep the bytes in object storage and the details in the database, check ownership on the app servers, and let downloads come straight from storage via short-lived signed URLs.

**Next improvement:** let browsers upload directly to object storage with signed upload URLs (to remove the bandwidth from the app servers), and scan uploads for viruses before they can be downloaded.

**Limitations:** no sharing, versions or previews; downloads come from one region.

**If requirements grow:** multipart uploads for bigger files, a CDN for popular downloads, and lifecycle rules to move old files to cheaper storage.
