# Tag photos with a vision model: model answer

## 1. Clarify the problem and scope

**What we are designing:** a pipeline that adds search tags ("red", "leather", "handbag") to every listing photo a marketplace seller uploads, using a vision model, without slowing the upload.

**Users and main use cases**

- A seller uploads photos while creating a listing.
- Buyers later find the listing by searching for what's in the photos.

**Facts from the question**

- 50 photo uploads a second at peak.
- A photo costs about 800 input tokens; the tags are under 50 tokens.
- Today the upload waits for the model.

**Assumptions**

- Tags are needed within a few minutes, not instantly *(assumption)*.
- Photos are resized to 1,024 pixels before tagging; that's what the 800 tokens refers to *(assumption)*.
- Over a day, uploads average 30% of the peak *(from the question's requirements)*.

**Out of scope:** the search engine itself, image moderation, background removal.

## 2. Define requirements

**Functional requirements**

1. Store every uploaded photo.
2. Tag every photo with a vision model and save the tags.
3. Make the tags available to search.

**Non-functional requirements**

- **Scale:** 50 uploads per second at peak *(from the question)*.
- **Latency:** the upload answers within 300 ms at p99 *(from the question)*; tags within a few minutes *(assumption)*.
- **Cost:** $1,500 a day or less *(from the question)*.
- **Reliability:** no photo is left untagged without a visible status *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Model time per photo | 500 ms + 50 ÷ 50 tokens/s | 1.5 s | Too long for the upload path. |
| Upload today | 2 + 20 + 50 + 1,500 + 10 | 1,582 ms | |
| Upload with a queue | 2 + 20 + 50 + 5 + 10 | 87 ms | Under 300 ms. |
| Workers | 50 jobs/s ÷ 30 per worker | 2 workers, 83% busy | |
| Calls per day | 50 × 86,400 × 0.3 | 1,296,000 | |
| Cost per call | (800 × $1 + 50 × $4) ÷ 1M | $0.001 | |
| Cost per day | 1,296,000 × $0.001 | $1,296 | Under $1,500. |
| Model load | 50 ÷ 100 | 50% | |

The token counts come from the question; capacities and prices are the canvas's example numbers. Latency is the canvas's p99 estimate.

**What this tells us:** the same shape as background summaries: store, queue, tag later. Input (the image) is 80% of the cost, so image size is the main cost lever.

## 4. Identify the main flows

1. **Upload.** The app server stores the original photo, creates a resized copy, records a `photos` row with status `tagging`, queues a job and answers.
2. **Tag.** A worker takes the job, sends the resized photo (or a short-lived link to it) to the vision model with instructions ("return up to 10 lowercase tags: color, material, item type"), validates the reply, saves the tags and marks the photo `tagged`.
3. **Search.** The search index is updated from the database when tags change (outside this design).

**Edge cases**

- **The model returns something that isn't a tag list:** the worker validates the JSON; invalid replies are retried once, then the job goes to the dead-letter queue.
- **Inappropriate photo:** out of scope here; a moderation step would run before tagging.
- **Seller deletes the listing before tagging:** the worker skips photos that no longer exist.
- **The same photo is tagged twice:** the worker checks the status first.

## 5. Define APIs or system interfaces

```http
POST /api/listings/l_88/photos   (multipart upload)
201 Created
{ "photoId": "p_301", "status": "tagging" }

GET /api/photos/p_301
200 OK
{ "photoId": "p_301", "status": "tagged", "tags": ["red", "leather", "handbag", "gold-buckle"] }
```

**Queue message:** `{ "photoId": "p_301" }`.

**Model call:** an image (resized) plus instructions; the response is in a fixed format, `{"tags": [...]}`, which the worker checks.

## 6. Define the data model

| Table | Fields | Notes |
| --- | --- | --- |
| `photos` | `id`, `listing_id`, `file_key`, `small_key`, `status`, `tags` (array), `tagged_at` | Index on `listing_id`. |

Files live in object storage (original and resized copy). Tags are also copied into the search index by the search team's sync.

## 7. Draw the high-level design

{{diagram}}

**Upload path:** Client → Load balancer → App server → Object storage, database and queue: 87 ms.

**Background:** Queue → Workers (2) → Vision model → Workers save tags.

## 8. Deep-dive into the hardest parts

**Controlling image cost**

Vision models charge by image size (more pixels, more tokens).

- **Chosen:** send a 1,024-pixel copy (about 800 tokens). Enough detail for color and material.
- **Alternative 1:** send the original (a phone photo could cost several times more) for little gain in tags.
- **Alternative 2:** a small dedicated image-tagging model, cheaper per photo but with a fixed tag list. It's worth trying once volumes grow, compared on a labeled test set.

**Checking tag quality**

Wrong tags hurt search (a "black" bag tagged "red"). We keep a test set of 500 labeled photos and score the model on it before changing the model or prompt. We also let sellers remove a wrong tag, and track how often they do.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Asynchronous tagging:** fast uploads, but a new listing is less findable for a few minutes.
- **Resized images:** lower cost, slightly less detail.
- **Workers at 83%:** enough at peak, with little spare; a third worker gives headroom.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Vision model down | Tags arrive later | Jobs wait in the queue; retries with backoff |
| Bad model reply | One photo untagged, shown as such | Validation, dead-letter queue |
| Database down | Uploads fail | Single point of failure; add failover next |

**Security, privacy and abuse protections:** photos may show people or addresses, so the provider must not keep or train on them; links sent to the model expire in minutes; the API key is in a secrets manager.

## 10. Cover operations and validate the design

**What to watch:** queue age, worker utilisation, model errors, share of invalid replies, tags per photo, seller tag removals (quality), cost per day.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Store photos | Object storage + `photos` row |
| Tag every photo | Workers call the vision model |
| Upload ≤ 300 ms | Canvas estimate 87 ms |
| 50 uploads/s | Workers 83%, model 50% |
| ≤ $1,500 a day | Canvas estimate $1,296 |
| None lost | Queue, retries, dead-letter queue, statuses |

**Summary:** store the photo, queue a job, tag it with a vision model in the background: fast uploads and predictable cost.

**Limitations:** tags lag a few minutes; quality depends on the model and is checked on a test set.

**If requirements grow:** a third worker; a cheaper dedicated tagging model; batch mode for re-tagging the whole catalog.
