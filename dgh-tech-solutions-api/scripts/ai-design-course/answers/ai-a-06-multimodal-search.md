# Search photos by text and by image: model answer

## 1. Clarify the problem and scope

**What we are designing:** search over 800 million stock photos by description or by example image, using one embedding space for both.

**Users and main use cases**

- A customer types "dog on a beach at sunset" and gets matching photos.
- A customer uploads a photo and gets similar ones.
- A photographer uploads a photo; it's searchable within minutes.

**Facts from the question**

- 800 million images; 100 new images a second.
- 2,000 searches a second at peak; p99 of 200 ms.
- Today: only photographer-typed titles are searched.
- Budget $5,000 a day (captions).

**Assumptions**

- A multimodal embedding model maps images and text into one space *(assumption)*.
- A caption costs about 1,000 input tokens (the image) and 100 output tokens *(the question's numbers)*.

**Out of scope:** licensing, payments, image storage and delivery details.

## 2. Define requirements

**Functional requirements**

1. Search by text or by image.
2. Embed and caption new images in the background.
3. Keep keyword search for exact terms (names, places).

**Non-functional requirements**

- **Scale:** 2,000 searches and 100 new images per second *(from the question)*.
- **Latency:** p99 of 200 ms *(from the question)*.
- **Cost:** $5,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Shards | 800 million ÷ 100 million | 8 | 2 copies each. |
| Vector load | 2,100 ÷ (8 × 2 × 1,000) | 13% | |
| Embedding load | 2,100 ÷ 3,000 | 70% | 3 instances. |
| Search path | 2 + 20 + 20 + 10 + 15 | 67 ms | |
| Captions per day | 100 × 86,400 × 0.3 | 2,592,000 | |
| Caption cost | 2,592,000 × (1,000 × $1 + 100 × $4) ÷ 1M | $3,628.80 | Under $5,000. |
| Index memory | 800M × 512 numbers × 4 bytes | ≈ 1.6 TB | Why it's sharded. |

Capacities are the course's example numbers; vector size is an assumption.

**What this tells us:** the size of the collection drives the index; captions are the only real model cost.

## 4. Identify the main flows

1. **Text search.** Embed the text, search vectors (top 100), search captions by keyword, merge by position, show the top 50.
2. **Image search.** Embed the uploaded image the same way and search vectors.
3. **New image.** Stored, queued; a worker embeds it, asks the vision model for a caption and tags, and writes vector and caption.

**Edge cases**

- **Near-duplicates** (a burst of similar shots): group results by photographer and shoot; show one per group.
- **Names and places** ("Eiffel Tower"): keyword search on captions and titles catches what embeddings blur.
- **Unsafe uploads:** the caption model also flags them for review.

## 5. Define APIs or system interfaces

```http
GET /api/search?q=dog%20on%20a%20beach%20at%20sunset
POST /api/search/by-image   (multipart image)
200 OK
{ "results": [ { "imageId": "i_3", "thumbUrl": "…", "score": 0.81 } ] }
```

**Queue message:** `{ "imageId": "i_9", "url": "…" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Object storage | original images and thumbnails | |
| Vector database | `image(id, vector, photographer_id, shoot_id, safe)` | 8 shards × 2 copies. |
| Keyword search | `image(id, title, caption, tags)` | |

## 7. Draw the high-level design

{{diagram}}

**Search path (reads):** App servers → Image + text embeddings → Vector database, and Keyword search. 67 ms.

**Upload path (writes):** App servers → Object storage and New images queue → Workers → Embeddings, Vector database, Caption model, Keyword search.

## 8. Deep-dive into the hardest parts

**One space for images and text**

A multimodal embedding model is trained on images paired with their descriptions, so a photo of a dog on a beach and the sentence describing it end up close together. That's what lets the same index answer text and image queries.

**Why keep captions and keywords**

Embeddings capture the overall scene but blur specifics: names, places, counts, text in the image. Captions from a vision model make those searchable by keyword, and merging both lists gives the best of each.

**Alternative:** captions only (text search over generated captions): simpler, but loses visual similarity search.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Captions** cost $3,629 a day but add exact-term search.
- **Approximate vector search:** fast; may miss a close match.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Caption model down | New images searchable by vector only, captions later | Queue retries |
| A vector shard down | Nothing | 2 copies |
| Embedding service slow | Slower searches | 3 instances at 70% |

**Single points of failure:** none on the search path.

**Security, privacy and abuse protections:** uploaded query images aren't stored; photos of people are flagged for model releases; rate limits on image search.

## 10. Cover operations and validate the design

**What to watch:** search p99, click-through, empty results, caption backlog, caption cost.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Search by text or image | Shared embedding space |
| 800 million images | 8 shards × 2 copies |
| p99 ≤ 200 ms | 67 ms |
| $5,000 a day | $3,628.80 |

**Summary:** one embedding space for images and text, an 8-shard index, and background captions for keyword search: 67 ms searches.

**Limitations:** embeddings blur specifics; captions can be wrong.

**If requirements grow:** rerank the top results; compress vectors to save memory.
