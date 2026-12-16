# Background thumbnail generation: model answer

## 1. Clarify the problem and scope

**What we are designing:** photo uploads that need three thumbnail sizes. Today the app makes the thumbnails before responding. Each photo takes about 100 ms of CPU, and uploads time out at busy times.

**Users and main use cases**

- A user uploads a photo and sees it in their album right away.
- Thumbnails appear shortly afterwards and are used in grids and previews.

**Facts from the question:** 100 uploads/s, p99 of 200 ms or less for the upload request, about 100 ms of CPU per photo, and each worker handles 10 jobs/s.

**Assumptions**

- Sizes: 150 px, 600 px and 1,200 px wide *(assumption)*.
- Thumbnails should be ready within a few seconds of upload *(assumption)*.
- The upload request carries the photo to the app (typical photo a few MB); direct-to-storage uploads are a later improvement *(assumption)*.

**Out of scope:** video, image moderation, editing.

## 2. Define requirements

**Functional requirements**

1. Store the original photo and its record, then respond.
2. Generate three thumbnail sizes in the background and store them.
3. Show a sensible placeholder until thumbnails exist.
4. Process each photo once, even if a job is delivered twice.

**Non-functional requirements**

- **Scale:** 100 uploads/s *(from the question)*.
- **Latency:** p99 of 200 ms or less for the upload request *(from the question)*.
- **Throughput:** thumbnail workers keep up; the backlog doesn't grow *(from the task)*.
- **Freshness:** thumbnails ready within about 5 seconds normally *(assumption)*.
- **Durability:** originals are never lost; thumbnails can always be regenerated from them *(assumption)*.
- **Security:** only image types are accepted, and image libraries run with limits (size, pixels) to resist malicious files *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| CPU for thumbnails | 100 photos/s × 100 ms | 10 CPU-seconds per second | Ten cores busy all the time: too much to do inside requests. |
| Workers | 100 ÷ (12 × 10) | ≈ 83% (busy) | 12 workers drain 120/s; 13 (77%) gives more headroom for spikes. |
| Queue | 100 ÷ 5,000 | 2% | One partition. |
| Database writes | 100 (photo row) + 100 (thumbnails ready) | 200 ÷ 1,000 = 20% | One database. |
| Object storage writes | 100 originals + 100 thumbnail sets | 200/s | 0.2% of capacity. |
| Storage per day | 100 × 86,400 × (3 MB + 0.5 MB thumbs) | ≈ 30 TB | Object storage is the right place. |
| App servers | 100 ÷ 2,000 | 5% | Two instances, for redundancy. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Upload request | 2 + 20 + 10 (DB) + 50 (store original) + 5 (enqueue) | 87 ms, under 200 ms |
| Old design | … + 100 ms CPU + three storage writes, and queuing at busy times | 300 ms+ and timeouts |

**What this tells us:** thumbnails need about 10 CPU-seconds every second, too much to do inside upload requests at busy times. Twelve workers at about 83% do it in the background, so an upload takes about 87 ms. Storage grows by about 30 TB a day, which belongs in object storage.

## 4. Identify the main flows

1. **Upload a photo.** The app stores the original in object storage, saves the record (`processing`), queues a thumbnail job, and responds.
2. **Make thumbnails.** A worker downloads the original, makes three sizes, stores them, and marks the photo ready.
3. **View.** Pages show a placeholder until the photo is ready, then the thumbnails.

**Edge cases**

- **A job delivered twice:** thumbnail keys are fixed per photo and size, so writing them again is harmless; the record update checks the status.
- **Corrupt image:** the job fails after retries and goes to the dead-letter queue; the photo shows "couldn't process".
- **Very large images:** a size limit at upload; workers have memory limits.
- **User deletes the photo before processing:** the worker finds no record and stops.

## 5. Define APIs or system interfaces

```
POST /photos  (multipart body with the image)
201 { "photoId": 5521, "status": "processing", "originalUrl": "https://…/orig/5521.jpg" }
400 not an image; 413 too large

GET /photos/{id}
200 { "photoId": 5521, "status": "ready",
      "thumbs": { "150": "https://…/t/5521_150.jpg", "600": "…", "1200": "…" } }
```

**Thumbnail job (queue message):** `{ "photoId": 5521, "originalKey": "orig/5521.jpg" }`.

## 6. Define the data model

```
photos(
  id            bigint PRIMARY KEY,
  user_id       bigint NOT NULL,
  original_key  text NOT NULL,
  status        text NOT NULL,       -- processing | ready | failed
  thumbs_ready_at timestamp NULL,
  created_at    timestamp NOT NULL
)
```

**Object storage keys** are **deterministic**, computed from the photo id and size: `t/{photoId}_{size}.jpg`. Writing the same key twice just overwrites the same file.

**Access patterns**

- Upload: `INSERT` into `photos` (status `processing`).
- Worker done: `UPDATE photos SET status = 'ready', thumbs_ready_at = now() WHERE id = ? AND status = 'processing'`.
- Show a photo: read the row by `id`; while `processing`, show a placeholder; thumbnail URLs are computed from the id, no lookup needed.
- Stuck jobs: `photos WHERE status = 'processing' AND created_at < now() - 5 minutes`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** accept uploads and reply as soon as the original is stored.
- **Object storage:** originals and the three thumbnail sizes (about 30 TB a day).
- **SQL database:** one row per photo with its status.
- **Queue:** holds thumbnail jobs and smooths out busy times.
- **Workers × 12:** make the thumbnails; add more when the queue grows.

**Upload flow (fast)**

1. The client uploads a photo; the load balancer picks an app server.
2. The app server stores the original in **object storage** (about 50 ms).
3. It inserts the `photos` row with status `processing` and puts a job on the **queue**.
4. It responds `201`. About 87 ms in total.

**Thumbnail flow (background)**

1. One of 12 **workers** takes the job and downloads the original.
2. It makes the three sizes (about 100 ms of CPU).
3. It writes them to object storage under keys computed from the photo id and size.
4. It sets `status = ready` in the database.

## 8. Deep-dive into the hardest parts

**What does the page show before the thumbnails exist?**

- Use the `status` field: while `processing`, the grid shows a neutral placeholder (or a blurred tiny preview the browser makes locally from the file it just uploaded).
- The uploader's own browser already has the image, so it can show it immediately from memory.
- The page polls `GET /photos/{id}` for a few seconds, or receives a "thumbnails ready" event, then swaps in the real thumbnails.
- If generation fails (`failed`), fall back to the original scaled by the browser and retry the job.

**Avoiding re-processing when a job is delivered twice.** Queues deliver **at least once**: a worker can crash after writing thumbnails but before acknowledging, so the job comes back. Two simple protections make this harmless:

1. **Check first:** if `status = ready`, acknowledge and skip.
2. **Idempotent outputs:** deterministic keys mean a repeat writes identical files to the same place, and `UPDATE photos SET status = 'ready' WHERE id = ? AND status = 'processing'` changes nothing the second time.

So a duplicate wastes at most one photo's CPU and never creates wrong data.

**Alternative considered:** making thumbnails in the browser before uploading. It saves server CPU, but phones vary widely, a modified client could upload anything as a "thumbnail", and every app would need the same code. Server-side workers keep it consistent and trustworthy.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async thumbnails:** uploads at about 87 ms (estimate) instead of timing out, at the cost of a placeholder for a few seconds.
- **Separate workers:** CPU-heavy work scales independently of request handling (add workers, not app servers).
- **Upload through the app:** simple; with large photos, direct-to-storage signed uploads would cut app bandwidth.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Workers fall behind (spike) | Placeholders last longer | Queue buffers; autoscale workers on queue age. |
| Corrupt image | Thumbnails never appear | After 3 attempts mark `failed`, send to a dead-letter queue, show the original. |
| Worker crash | Nothing | Job redelivered; idempotent outputs. |
| Database down | Uploads fail | Single point of failure (no availability target); next step: replica with failover. |
| Object storage slow | Slower uploads | Retries with backoff; storage is highly available. |

**Availability:** the question sets no availability target. Uploads depend on the app servers, object storage and the database; thumbnails can be late without breaking uploads, because jobs wait in the queue. The database is a single point of failure; next step: failover.

**Security, privacy and abuse protections**

- **Validate file type by content,** not by name; strip EXIF location data.
- **Process images in isolated workers** (image libraries have had security bugs).
- **Private photos** are served with signed URLs.

## 10. Cover operations and validate the design

**What to watch**

- Upload p99 (alert above 200 ms).
- Queue depth and the oldest job's age (alert above 30 s).
- Worker CPU and time per job; failed jobs.
- Photos stuck in `processing` for more than 5 minutes.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Store original and respond | Storage + row + enqueue, then `201`. |
| Three thumbnails in background | Workers write to object storage. |
| Placeholder until ready | `status` field; local preview; polling. |
| Process once on duplicates | Status check + deterministic keys + conditional update. |
| 100 uploads/s, backlog drains | 12 workers × 10 = 120/s (13 recommended). |
| p99 ≤ 200 ms | Canvas estimate: about 87 ms. |

**Summary:** store the original, queue a job, and respond; workers make the thumbnails in the background, and status checks with deterministic keys make duplicate jobs harmless.

**Next improvement:** direct-to-storage uploads with signed URLs, a thirteenth worker (or autoscaling), and a CDN for thumbnails.

**Limitations:** thumbnails appear a few seconds after upload.

**If requirements grow:** more workers that scale with queue depth, more sizes generated on demand, and a CDN.
