# An image gallery: model answer

## 1. Clarify the problem and scope

**What we are designing:** a photo gallery where people around the world browse albums and owners upload photos with captions.

**Users and main use cases**

- Viewers open albums and load images (by far the most traffic).
- Owners upload photos, write captions and organize albums.

**Facts from the question:** 30,000 image loads/s worldwide, 1,000 page/API reads/s, 20 uploads/s; today every image passes through the app servers.

**Assumptions**

- An image is about 500 KB; a thumbnail about 30 KB *(assumption)*.
- About 90% of image loads are for popular images the CDN already holds *(assumption, typical for galleries)*.
- Photos are public once published *(assumption)*.

**Out of scope:** private albums, image editing, face recognition.

## 2. Define requirements

**Functional requirements**

1. Browse albums: list photos with captions and thumbnails.
2. View full-size images.
3. Upload a photo with a caption into an album.
4. Replace a photo; viewers must not keep seeing the old one *(from the question's prompt)*.

**Non-functional requirements**

- **Scale:** 1,000 reads/s, 20 writes/s and 30,000 image downloads/s *(from the question)*.
- **Latency:** p99 of 150 ms or less *(from the question)*, for pages and images.
- **Global performance:** images load quickly worldwide *(from the question: "worldwide")*.
- **No image traffic through the app servers** *(from the task)*.
- **Availability:** no target in the question *(see section 9)*.
- **Durability:** an uploaded original is never lost *(assumption; object storage keeps several copies)*.
- **Security:** uploads are checked for type and size *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Image bandwidth | 30,000/s × 500 KB | ≈ 15 GB/s ≈ 120 Gbit/s | Impossible to serve sensibly through app servers; a CDN is built for this. |
| Requests reaching storage | 30,000 × (1 − 0.90) | 3,000/s | The CDN absorbs 90%. |
| CDN load | 30,000 ÷ 1,000,000 | 3% | A managed CDN has huge capacity. |
| App servers | 1,020 ÷ (2 × 1,000) | 51% | Only API calls now; two instances. |
| Database | 1,000 reads ÷ 3,000 + 20 writes ÷ 1,000 | 33% + 2% ≈ 35% | One database. |
| Image latency (canvas estimate) | CDN 10 ms (+ 10% × storage 50 ms) | 15 ms average, 60 ms p99 | Meets 150 ms; p99 is a CDN miss. |
| Page/API latency (p99 estimate) | 2 + 20 + 10 | 32 ms | Meets 150 ms. |
| Upload latency (p99 estimate) | 2 + 20 + 10 + 50 | 82 ms (plus transfer time) | Meets 150 ms. |
| Storage growth | 20/s × 86,400 × ~530 KB | ≈ 0.9 TB/day | Object storage scales without effort. |

A *CDN* (content delivery network) is a set of servers in many cities that keep copies of files close to users. Capacities and latencies are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** image bytes are the real load: about 120 Gbit/s, far beyond what app servers should carry. A CDN with a 90% hit rate absorbs it and leaves 3,000 requests/s for object storage. Everything else (pages, captions, uploads) is small: two app servers at 51% and the database at 35%.

## 4. Identify the main flows

1. **Browse an album.** The page (captions, image links) comes from the app servers; the images themselves come from the CDN, which fetches them from object storage the first time.
2. **View a full-size image.** Served by the CDN from the nearest edge location.
3. **Upload a photo.** The owner uploads to object storage (through a signed URL); the app server saves the caption and image key in the database.
4. **Replace a photo.** The new image gets a **new key** (or version in the URL), so the CDN serves the new file at once.

**Edge cases**

- **Replacing an image under the same URL:** the CDN would keep showing the old one until it expires, which is why replacements use a new key.
- **Upload fails midway:** the photo record isn't created until the upload completes.
- **Huge images:** a size limit, and thumbnails made in the background.
- **Deleted photo:** the record is removed; the old object is deleted later.

## 5. Define APIs or system interfaces

```
GET  /albums/{id}
200 { "id": 12, "title": "Iceland 2026",
      "photos": [ { "id": 901, "caption": "Skógafoss", "thumbUrl": "https://cdn.example.com/p/901/v3/thumb.jpg",
                    "imageUrl": "https://cdn.example.com/p/901/v3/full.jpg" } ] }

POST /albums/{id}/photos   (multipart: image + caption)   → 201 { "photoId": 902 }
PUT  /photos/{id}/image    (multipart: new image)          → 200 { "version": 4, "imageUrl": "…/v4/full.jpg" }
PATCH /photos/{id} { caption }                             → 200
```

Images themselves are plain `GET`s to the CDN URLs, never to our API. Errors: `413` image too large, `415` unsupported type, `403` not the owner.

## 6. Define the data model

| Data | Where | Why |
| --- | --- | --- |
| Full image and thumbnail files | Object storage, key `p/{photoId}/v{version}/full.jpg` and `…/thumb.jpg` | Large, unchanging blobs; cheap and durable. |
| Albums, captions, owners, versions | SQL database | Small, structured, queried by album. |

```
albums(id PK, owner_id, title, created_at)
photos(id PK, album_id, owner_id, caption, version, created_at)
INDEX photos_album ON photos (album_id, created_at)
```

The `version` column is what goes in the image URL (section 8).

**Access patterns**

- Album page: `photos WHERE album_id = ? ORDER BY created_at` (index on `album_id`), returning captions and CDN URLs that include the photo's version.
- Upload: store the files in object storage under a new version key, then insert or update the `photos` row.
- Image bytes are never read from the database: the browser fetches them from the CDN by URL.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **CDN:** copies of images in locations close to viewers; answers 90% of the 30,000 image requests/s, so about 120 Gbit/s never reaches our servers.
- **Object storage:** keeps every full image and thumbnail durably; serves only the CDN's misses.
- **Load balancer and app servers × 2:** album pages, captions and uploads; they never serve image bytes.
- **SQL database:** albums, captions, owners and each photo's version number.

**Two separate paths**

- **Images:** Client → CDN → Object storage. The app servers never see image traffic.
- **Pages and uploads:** Client → Load balancer → App servers → SQL database (and object storage for uploads).

**Image flow**

1. The page contains CDN URLs for thumbnails and images.
2. The browser asks the nearest CDN location for `…/p/901/v3/full.jpg`.
3. **Hit** (90%): the CDN returns it from nearby, about 10 ms.
4. **Miss:** the CDN fetches it once from object storage (about 50 ms), keeps a copy and returns it.

**Upload flow**

1. `POST /albums/12/photos` → app server checks the owner and file type.
2. It creates the thumbnail, stores both files in object storage (about 50 ms) and inserts the photo row with `version = 1`.
3. It returns `201`. The image is fetched into the CDN the first time someone views it.

## 8. Deep-dive into the hardest parts

**Replacing a photo without stale copies**

CDNs keep copies for a long time (often a year for images), which is great for speed but means a changed file at the *same* URL keeps being served stale. Two approaches:

| Approach | How | Problem |
| --- | --- | --- |
| Purge the CDN | Ask the CDN to delete its copies of the URL | Takes time to reach every location; browsers may still hold the old file. |
| **Versioned URLs (chosen)** | A new upload gets a new version: `v3` → `v4`, so a new URL | None for viewers: the new URL has never been cached. Old versions can be deleted later. |

So `PUT /photos/901/image` stores `…/v4/full.jpg`, sets `version = 4` and the next page load links to the new URL. Because each versioned URL never changes, the CDN and browsers can cache it "forever".

**Why the app servers must not serve images:** 15 GB/s would need dozens of servers' worth of bandwidth, and every image would travel from one region to users worldwide (slow). A CDN serves from nearby, at a fraction of the cost.

**Alternative considered:** serving images from the app servers. It works for a small site, but 120 Gbit/s would need hundreds of servers, and every viewer far away would wait for the long trip. A CDN serves bytes from nearby and costs far less per gigabyte.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **CDN:** costs per GB served, but cheaper than equivalent servers and much faster worldwide.
- **Versioned URLs:** replaced images leave old files behind; a cleanup job deletes old versions after a few days.
- **Uploads through app servers:** simple at 20/s; direct-to-storage uploads come later if volume grows.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| A CDN location fails | Requests go to another location | Handled by the CDN provider. |
| Object storage slow | Cached images fine; misses and uploads slow | Managed and redundant; retries. |
| Database down | Album pages and uploads fail; images already linked still load from the CDN | The database is a single point of failure here (no availability target); next step: a replica with failover. |
| Cache hit rate drops (e.g. many new photos) | More misses: higher p99 | Storage capacity (100,000/s) handles it. |

Estimated availability: images about 99.99%, pages about 99.89% (the single database).

**Availability:** images come from the CDN and object storage (each about 99.99%), so images stay up about **99.99%** of the time. Pages and uploads also need the single database, so they reach about **99.89%**. The question sets no availability target; the database replica with failover is the next step.

**Security, privacy and abuse protections**

- **Uploads only through signed URLs** with size and type limits.
- **Private albums** use signed CDN URLs that expire.
- **Strip location data (EXIF)** from photos by default, for privacy.
- **Report and takedown** for abusive images.

## 10. Cover operations and validate the design

**What to watch**

- CDN hit rate (alert below 85%), CDN p99 and errors by region.
- Object storage request rate and errors.
- Page p99 (alert above 200 ms) and upload failure rate.
- Database CPU.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Browse albums, view images | Album API + CDN URLs. |
| Upload with caption | App server → storage + database. |
| Replace without stale images | Versioned URLs. |
| 30,000 image loads/s, no image traffic on app servers | Client → CDN → Object storage only. |
| 1,000 reads/s, 20 writes/s | App servers 51%, database 35%. |
| p99 ≤ 150 ms | Canvas estimates: images 60 ms, pages 32 ms, uploads 82 ms. |

**Summary:** files in object storage, details in the database, and images served through a CDN keep 120 Gbit/s of image traffic away from the app servers and make images fast worldwide.

**Next improvement:** a database replica with failover, direct-to-storage uploads, and several image sizes (responsive images) to save mobile bandwidth.

**Limitations:** thumbnails are basic; no video.

**If requirements grow:** resize images into several sizes, cache pages on the CDN too, and more storage regions.
