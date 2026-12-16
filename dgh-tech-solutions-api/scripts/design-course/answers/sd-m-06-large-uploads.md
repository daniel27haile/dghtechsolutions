# Large file uploads: model answer

## 1. Clarify the problem and scope

**What we are designing:** video uploads of up to 5 GB, often over flaky mobile connections. Today the bytes stream through the app servers, failed uploads start from zero, and retries sometimes create duplicate records.

**Users and main use cases**

- A user uploads a video and later sees it in their library.
- A user's upload survives a dropped connection and continues where it stopped.

**Facts from the question:** 500 reads/s, 200 writes/s, p99 of 300 ms or less for API calls; files up to 5 GB.

**Assumptions**

- Parts are 10 MB each, so a 5 GB file has about 500 parts *(assumption)*.
- On the canvas, writes split into about 100/s API calls (start and complete) and about 100/s part uploads straight to storage *(how the graded solution models it)*.
- Transfer time depends on the user's connection and is not part of the p99 target *(assumption)*.

**Out of scope:** video transcoding, playback, virus scanning (mentioned as a next step).

## 2. Define requirements

**Functional requirements**

1. Start an upload and receive where to send the bytes.
2. Upload the file in parts; resume after a failure without re-sending finished parts.
3. Complete the upload and create exactly one video record, even if "complete" is retried.
4. List and view your uploads.

**Non-functional requirements**

- **Scale:** 500 reads/s and 200 writes/s *(from the question)*.
- **Latency:** p99 of 300 ms or less for the API calls *(from the question)*.
- **Efficiency:** file bytes never pass through the app servers *(from the task)*.
- **Durability:** a completed upload is never lost *(assumption; object storage keeps several copies)*.
- **Security:** upload URLs are signed, short-lived and only allow writing one object *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Parts per 5 GB file | 5,000 MB ÷ 10 MB | 500 parts | A failure costs at most one 10 MB part, not the whole file. |
| Bandwidth if bytes went through app servers | 100 parts/s × 10 MB | ≈ 1 GB/s = 8 Gbit/s | Far more than a few app servers' network can carry; why uploads must go direct. |
| Database load | 500 ÷ 3,000 + 100 ÷ 1,000 | 17% + 10% ≈ 27% | One database (metadata only). |
| App servers | 600 ÷ 2,000 | 30% | Two instances. |
| Object storage | 100 ÷ 100,000 | 0.1% | Storage scales far beyond this. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| API call (start, complete, list) | 2 + 20 + 10 | 32 ms |
| Part upload request | object storage 50 ms (plus transfer time) | 50 ms, under 300 ms |

**What this tells us:** if the bytes went through the app servers they would carry about 8 Gbit/s; sending parts straight to object storage leaves the app servers 30% busy with only small API calls. Splitting files into 10 MB parts means a dropped connection costs one part, not the whole 5 GB.

## 4. Identify the main flows

1. **Start an upload.** The app creates an upload record (`uploading`) and returns signed URLs for the parts.
2. **Upload the parts.** The client sends each part straight to object storage; a failed part is retried alone.
3. **Resume.** After losing the connection, the client asks which parts are done and sends only the missing ones.
4. **Complete.** The client calls "complete" with the upload id; the app asks object storage to assemble the parts and creates the video record once.
5. **List and view** uploads from the database.

**Edge cases**

- **"Complete" retried:** the upload id is the idempotency key; the second call returns the same video instead of creating another.
- **Upload abandoned:** unfinished parts are deleted after 7 days by a lifecycle rule.
- **Wrong size or type:** checked before issuing URLs and again on completion.
- **Signed URLs expire mid-upload:** the client asks for fresh ones.

## 5. Define APIs or system interfaces

**1. Start**

```
POST /uploads { fileName, size, contentType }
201 { uploadId, partSize: 10485760,
      parts: [ { number: 1, url: "https://storage…/videos/u81/9f2…?partNumber=1&uploadId=…&X-Signature=…" }, … ] }
```

The app starts a **multipart upload** in object storage and returns **pre-signed URLs**, URLs that allow one specific upload for a limited time (for example 1 hour) without giving the client storage credentials. Large files can get URLs in batches.

**2. Upload parts:** `PUT <part url>` with the bytes → `200`, with an `ETag` (the storage's checksum id for that part). The client keeps the list of finished parts. To resume, it asks `GET /uploads/{uploadId}/parts` → the part numbers already stored, then sends only the missing ones.

**3. Complete**

```
POST /uploads/{uploadId}/complete
Idempotency-Key: 3b1e…
{ parts: [ { number: 1, etag: "…" }, … ] }
201 { videoId, status: "uploaded" }
```

Errors: `400` missing or mismatched parts; `404` unknown upload; `410` upload expired; `413` file over 5 GB. A retry with the same key returns the same `201 { videoId }`.

## 6. Define the data model

```
uploads(
  id            uuid PRIMARY KEY,
  user_id       bigint NOT NULL,
  object_key    text NOT NULL,
  storage_upload_id text NOT NULL,
  size          bigint NOT NULL,
  status        text NOT NULL,       -- started | completed | aborted
  created_at    timestamp NOT NULL
)

videos(
  id            bigint PRIMARY KEY,
  user_id       bigint NOT NULL,
  upload_id     uuid NOT NULL UNIQUE,  -- one video per upload
  object_key    text NOT NULL,
  created_at    timestamp NOT NULL
)

idempotency_keys(key text PRIMARY KEY, user_id, response jsonb, created_at)
INDEX videos_user ON videos (user_id, created_at DESC)
```

The database holds only metadata (small rows). The bytes live in object storage, which is built for large files and many copies.

**Access patterns**

- Start: `INSERT` into `uploads` (status `started`), and ask object storage for a multipart upload id.
- Complete: one transaction marks the upload `completed` and inserts the `videos` row; the unique `upload_id` turns a retried complete into "return the existing video".
- Resume: read the upload by `id` (owner checked) and ask object storage which parts it already has.
- My videos: `videos WHERE user_id = ? ORDER BY created_at DESC`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads API calls over the app servers.
- **App servers × 2:** start, complete and list uploads, and sign short-lived part URLs; they never carry file bytes.
- **SQL database:** uploads and videos; the unique key on `upload_id` stops duplicate videos.
- **Object storage:** receives the 10 MB parts straight from the client and joins them into the final file.

- **API path:** Client → Load balancer → 2 App servers → SQL database (start, complete, list).
- **Byte path:** Client → **Object storage** directly, using the signed part URLs.

**Upload flow**

1. Client calls **start**; the app records `uploads(status=started)`, starts a multipart upload, and returns signed part URLs.
2. Client **PUTs parts** straight to storage, several in parallel, retrying any failed part.
3. Client calls **complete** with an idempotency key; the app asks storage to assemble the parts, then inserts the `videos` row and marks the upload completed, in one transaction.

## 8. Deep-dive into the hardest parts

**Making "complete" safe to retry.** On mobile, the response to "complete" is often lost, so the client retries. Without protection, each retry creates a video record. Two layers:

1. **Idempotency key:** the server stores `key → response` the first time. A retry with the same key gets the stored response without repeating the work.
2. **Unique constraint** `videos.upload_id UNIQUE`: even if two retries arrive at the same moment, before either stores the key, the database allows only one video per upload. The loser reads and returns the existing one.

Completing a multipart upload in storage is itself safe to repeat. A second call either succeeds or reports it is already complete, which the app treats as success.

**Resuming and abandoned uploads.** Parts already stored stay stored, so resuming means listing parts and sending the missing ones. If a user never finishes, the parts sit in storage costing money. Fixes:

- A **lifecycle rule** in object storage aborts multipart uploads unfinished after 7 days and deletes their parts.
- A daily job marks `uploads` still `started` after 7 days as `aborted`.

**Why not stream through the app servers?** About 8 Gbit/s of bytes would need many app servers just for network, and a slow mobile upload ties up a server connection for minutes. Signed URLs let storage, which is built for this, take the bytes.

**Alternative considered:** resumable uploads through the app servers (they would store parts themselves). It keeps everything in one place, but the app servers would need about 8 Gbit/s of network and storage of their own, and a deploy would interrupt uploads. Signed URLs to object storage avoid all of that.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Direct upload:** removes the bandwidth problem, but the server can't inspect bytes during upload. Validate size and type at start, and scan after completion.
- **Multipart:** resumable and parallel; the client is more complex, and abandoned parts need cleanup.
- **Idempotency table:** a little storage and one extra lookup per complete, in exchange for no duplicates.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Connection drops mid-upload | Upload pauses | Resume: list parts, send the missing ones. |
| Complete response lost | Client retries | Same idempotency key → same video; unique `upload_id`. |
| Signed URL expires | `403` from storage | Client asks for fresh URLs for the remaining parts. |
| Database down | Start, complete and listing fail; parts already uploaded are kept | Single point of failure (no availability target); next step: replica with failover. |
| Object storage slow | Slower uploads | Retries per part with backoff. |

**Availability:** the question sets no availability target. Object storage is highly available; the single database is the weak point: while it is down, uploads can't start or complete, but parts already uploaded are kept and the client resumes afterwards. Next step: a replica with failover.

**Security, privacy and abuse protections**

- **Signed part URLs** are short-lived and limited to one object.
- **Size limits** (5 GB) and type checks; scan or transcode files before anyone else can view them.
- **Uploads are private** until the owner publishes them.

## 10. Cover operations and validate the design

**What to watch**

- Upload success rate and resumes per upload.
- Complete retries, and how often the idempotency check returns an existing video.
- Abandoned uploads per day and the storage they still use (cleaned up after 7 days).
- API p99 (alert above 300 ms) and database load.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Start, upload, complete | Three-step API with signed part URLs. |
| Resume after failure | Multipart: list parts, send missing ones. |
| One record even on retry | Idempotency key + `UNIQUE (upload_id)`. |
| Bytes skip app servers | Client → object storage directly. |
| 500 reads/s, 200 writes/s | App 30%, database 27%, storage 0.1%. |
| p99 ≤ 300 ms (API) | Canvas estimate: 32 ms for API calls, 50 ms per part request. |

**Summary:** the app hands out signed multipart URLs and records metadata; the client sends parts straight to storage, resumes when needed, and completes with an idempotency key backed by a unique constraint.

**Next improvement:** add a database replica with failover, and send a "video uploaded" event to a queue for scanning and transcoding.

**Limitations:** no transcoding or thumbnails here.

**If requirements grow:** background transcoding through a queue, a CDN for playback, and upload acceleration (uploading to the nearest region).
