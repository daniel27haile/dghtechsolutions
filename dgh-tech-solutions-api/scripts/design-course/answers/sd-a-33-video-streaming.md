# A video streaming platform: model answer

## 1. Clarify the problem and scope

**What we are designing:** a video platform where creators upload videos and viewers watch them on any device. Playback must start quickly everywhere and adapt to slow networks; uploads must be processed into several qualities.

**Users and main use cases**

- A viewer opens a video page and plays the video.
- A creator uploads a video, which becomes watchable after processing.
- Viewers browse pages (home, channel, search results) through the API.

**Facts from the question:** 500,000 video segment requests a second, 20,000 page and API reads a second, 50 uploads a second, p99 of 200 ms for the API, 99.95% availability.

**Assumptions**

- A segment is 4 seconds of video, about 1 MB at 1080p *(assumption)*.
- Each upload is turned into 3 qualities (1080p, 720p, 480p) *(from the question)*.
- Popular videos get most of the views: the top 1% of videos get most segment requests *(assumption)*.

**Out of scope:** recommendations, comments, live streaming, ads, copyright matching.

## 2. Define requirements

**Functional requirements**

1. Upload large videos, resuming after interruptions.
2. Transcode each upload into several qualities, cut into short segments, with a manifest listing them.
3. Stream segments to players that switch quality as bandwidth changes.
4. Show video pages, titles and view counts.

**Non-functional requirements**

- **Scale:** 500,000 segments/s, 20,000 reads/s, 50 uploads/s *(from the question)*.
- **Latency:** API p99 of 200 ms or less *(from the question)*; the first segment should arrive within a fraction of a second.
- **Availability:** at least 99.95% *(from the question)*, with no single point of failure.
- **Durability:** an uploaded original is never lost *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Segment bandwidth | 500,000/s × ~1 MB | ≈ 500 GB/s ≈ 4 Tbit/s | Only a CDN with edges everywhere can deliver this. |
| CDN | 500,000 ÷ 1,000,000 | 50% | 98% hits: segments never change. |
| Segments reaching storage | 500,000 × 2% | 10,000/s | Object storage at about 10%. Without a CDN: 500%. |
| API | 20,000 + 50 | 20,050 req/s | |
| App servers | 20,050 ÷ 28,000 | ≈ 72% | 28 instances. |
| Metadata database | 2,000 ÷ 9,000 + 100 ÷ 1,000 | 22% + 10% ≈ 32% | 90% of reads hit the cache. |
| Transcoding | 50 ÷ (64 × 1) | ≈ 78% | On the canvas one job is one worker-second; really a video takes minutes on a fleet. |
| New storage per day | 50 × 86,400 × ~500 MB × 2 (renditions) | ≈ 4 PB/day | Storage tiers and deleting unwatched renditions matter. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Segment, average | CDN 10 + 2% × object storage 50 | 11 ms |
| Segment, p99 (a miss) | 10 + 50 | 60 ms |
| Page or API read, p99 | LB 2 + app 20 + cache 1 + database 10 | 33 ms, under 200 ms |
| Upload commit | 2 + 20 + 1 + 10 + object storage 50 + enqueue 5 | 88 ms (plus the file transfer) |
| Availability (canvas) | CDN, 28 app servers, two cache nodes, database with failover | reads ≈ 99.99%, uploads ≈ 99.96%, segments ≈ 99.99% (target 99.95%) |

**What this tells us:** video is a bandwidth problem, not a server problem. Almost all traffic is immutable segments that a CDN can serve; what reaches our own systems is small (20,000 API reads a second and 10,000 segment misses). Uploads are rare but heavy, so they are processed in the background.

## 4. Identify the main flows

1. **Watch.** The page API returns the video's metadata and manifest URL; the player downloads the manifest, then segments from the CDN, choosing a quality for each segment based on measured bandwidth.
2. **Upload.** The creator uploads the original to object storage in parts (resumable); the app records the video as `processing` and enqueues a transcode job.
3. **Transcode.** A worker produces segments and a manifest for each quality, writes them to object storage, and marks the video `ready`.
4. **Viral video.** The first requests at each CDN edge miss and fetch from storage; after that the edge serves everyone.

**Edge cases**

- **Upload interrupted:** resumes from the last part.
- **Transcode fails (corrupt file):** retried, then the job goes to the dead-letter queue and the creator is told.
- **Slow network:** the player drops to 480p instead of stalling.
- **Video deleted or made private:** the manifest is removed and signed URLs stop working; cached segments expire.
- **Seeking:** the player jumps straight to the segment that covers that time.

## 5. Define APIs or system interfaces

```
POST /videos                         { title, sizeBytes }
201 { videoId, uploadUrls: [...] }   (signed, multipart upload to object storage)

POST /videos/{id}/complete           → 202 { status: "processing" }

GET  /videos/{id}
200 { videoId, title, status: "ready", manifestUrl: "https://cdn…/v/91/master.m3u8", views }
```

**Manifest (adaptive streaming, e.g. HLS):** a master list of qualities, each pointing to a list of 4-second segments (`720p/seg-00042.ts`). The player reads it and picks segments one at a time.

## 6. Define the data model

**Metadata (SQL, primary + 2 replicas):**

```
videos(video_id PK, channel_id, title, status, duration_s, created_at)   -- status: processing | ready | failed
renditions(video_id, quality, manifest_key, bitrate)
```

**Object storage:** `originals/{videoId}`, `v/{videoId}/{quality}/seg-{n}.ts`, `v/{videoId}/master.m3u8`. Segment files never change once written, which is what makes them cache so well.

**Access patterns**

- Video page: cache `video:{id}` (90% hits), else `videos` + `renditions` by id from a replica.
- Upload complete: `UPDATE videos SET status = 'processing'`, enqueue the job.
- Transcode done: insert `renditions`, `UPDATE videos SET status = 'ready'`, delete the cache key.
- Segments: never touch the database; the CDN fetches them from object storage by key.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **CDN (98% hits):** delivers video segments and manifests from edges near the viewer.
- **Object storage (resumable uploads):** originals, segments and manifests.
- **Load balancer and app servers × 28:** video pages and the API; start uploads and enqueue transcode jobs.
- **Cache (2 nodes):** video metadata for pages.
- **Video metadata (SQL, primary + 2 replicas, failover):** videos, their status and renditions.
- **Transcode queue (with a dead-letter queue) and transcoders × 64:** turn each upload into segments at three qualities.

**Watch flow**

1. The page asks the API for the video; the app answers from the cache, about 33 ms at p99.
2. The player loads the manifest from the CDN.
3. It requests segments one by one from the CDN (11 ms on average), switching quality as bandwidth changes.

**Upload flow**

1. The app creates the video and returns signed multipart upload URLs.
2. The creator's browser uploads the parts straight to object storage.
3. On "complete", the app marks the video `processing` and enqueues a transcode job.
4. A transcoder writes segments and manifests to object storage and marks the video `ready`.

## 8. Deep-dive into the hardest parts

**Adaptive bitrate streaming.** The video is cut into short segments at several bitrates. The player measures how fast each segment arrives and picks the next segment's quality accordingly: on a train it drops to 480p for a while instead of freezing. Short segments mean quick start (only one small segment before playback) and quick switching; very short segments mean more requests, so 2 to 6 seconds is the usual balance.

**Why the CDN does almost all the work.** Segments are immutable and named by video, quality and number, so they can be cached for a very long time. At 98% hits, 500,000 requests a second become 10,000 at object storage. For a video going viral, each edge fetches each segment once; an extra caching layer between edges and storage (an "origin shield") turns hundreds of edges' misses into one request.

**Transcoding at scale.** Transcoding is CPU-heavy and slow (minutes per video). It runs from a queue so uploads finish immediately, and a long video can be split into chunks transcoded in parallel and stitched together. Popular qualities first: 480p can be ready in seconds so the video is watchable while 1080p finishes.

**Alternative considered:** serving video files directly from the app servers or object storage. It works for a small site, but 4 Tbit/s from one place is impossible and viewers far away buffer constantly; a CDN is the only practical way to deliver video at this scale.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Several renditions:** smooth playback on any network, at two or three times the storage.
- **Background transcoding:** instant uploads, but a new video takes a while to become watchable.
- **Long CDN caching:** cheap and fast, but deleting a video needs explicit cache invalidation.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| CDN edge problem | Segments from another edge | The CDN routes around it. |
| Transcoder crash | Video stays "processing" a bit longer | Job redelivered; dead-letter queue after retries. |
| Metadata primary down | New uploads pause about 30 s; watching continues | Failover; pages from cache and replicas. |
| Object storage slow | Only misses are slower | 98% of segments come from the CDN. |

**Availability:** the CDN, 28 app servers, a two-node cache and a database with failover give about **99.99% for watching and pages** and **99.96% for uploads** on the canvas, above the 99.95% target, with no single point of failure.

**Security, privacy and abuse protections**

- **Signed, expiring URLs** for private and paid videos, so links can't be shared forever.
- **Upload limits and scanning** (size, type, malware) before transcoding.
- **DRM** for licensed content *(assumption)*; rate limits on the API.

## 10. Cover operations and validate the design

**What to watch**

- Playback start time and rebuffering rate, from players (real-user monitoring).
- CDN hit rate and object storage request rate.
- Transcode queue age and time from upload to ready; dead-letter count.
- API p99 and error rate.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Fast playback everywhere | CDN with 98% hits; short segments. |
| Adapts to slow networks | Several renditions + manifest; the player picks per segment. |
| Large uploads | Resumable multipart uploads straight to object storage. |
| Processing into several qualities | Queue + transcoders. |
| 500,000 segments/s, 20,000 reads/s | CDN 50%, storage 10%, app 72%, database 32%, transcoders 78%. |
| p99 ≤ 200 ms | Canvas estimate: 33 ms for the API. |
| 99.95% | About 99.96% to 99.99% on the canvas. |

**Summary:** cut videos into short immutable segments at several qualities, deliver them from a CDN so almost nothing reaches our servers, upload originals straight to object storage, and transcode them from a queue in the background.

**Next improvement:** an origin shield between the CDN and storage, and cheaper storage tiers for renditions of videos nobody watches.

**Limitations:** new videos need minutes before they are watchable; renditions multiply storage.

**If requirements grow:** live streaming (segments produced in real time), per-title encoding that picks bitrates per video, and regional storage for faster misses.
