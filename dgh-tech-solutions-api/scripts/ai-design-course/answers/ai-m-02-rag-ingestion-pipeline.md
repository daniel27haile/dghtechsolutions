# Keep the document index up to date: model answer

## 1. Clarify the problem and scope

**What we are designing:** the ingestion pipeline that keeps a legal research product's vector index current, and a vector database large enough to hold it.

**Users and main use cases**

- A publisher sends a new or updated document; it becomes searchable shortly after.
- A lawyer searches and gets current passages, never a mix of old and new versions.

**Facts from the question**

- 300 million document chunks.
- 50 document updates a second; 200 searches a second.
- Today the app server embeds updates while the publisher waits, into a single shard.

**Assumptions**

- A document averages 20 chunks *(assumption)*; the embedding service batches a document's chunks in one call.
- New versions should be searchable within a minute *(assumption)*.

**Out of scope:** generating answers from the passages (the previous question), access permissions per firm (Advanced).

## 2. Define requirements

**Functional requirements**

1. Accept document updates and answer the publisher at once.
2. Chunk, embed and index each update in the background.
3. Replace a document's old chunks atomically: searches see the old or the new version, not both.
4. Retry failed documents and keep ones that keep failing for inspection.

**Non-functional requirements**

- **Scale:** 200 searches and 50 updates per second at peak; 300 million vectors *(from the question)*.
- **Latency:** p99 of 300 ms for both paths *(from the question)*.
- **Freshness:** updates searchable within a minute *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Shards | 300 million ÷ 100 million per shard | 3 | One shard can't hold them. |
| Vector database load | (200 searches + 50 upserts) ÷ (3 × 1,000) | 8% | Plenty of room. |
| Embedding load | (200 + 50) ÷ 2,000 (2 instances) | 13% | Fine. |
| Workers | 50 updates ÷ (2 × 50 jobs/s) | 50% busy | Keeps up with room for bursts. |
| Search path | 2 + 20 + 20 + 10 | 52 ms | Unchanged. |
| Update path | 2 + 20 + 50 (store) + 5 (queue) | 77 ms | The publisher no longer waits for embedding. |
| Vector storage | 300 million × 1,536 numbers × 4 bytes | ≈ 1.8 TB | Why it needs several machines. |

Capacities are the canvas's example numbers; the vector size is an assumption.

**What this tells us:** the size of the index, not the traffic, drives the design. Three shards are needed just to hold the vectors.

## 4. Identify the main flows

1. **Update.** The app server stores the document in object storage (versioned), queues `{ documentId, version }` and replies `202 Accepted`.
2. **Ingest.** A worker reads the document, splits it into chunks (about 500 tokens with a small overlap), embeds them in one batch, and upserts them with `documentId` and `version`. Then it deletes the chunks of older versions.
3. **Search.** The app server embeds the query and searches all three shards; results from older versions are filtered out until they're deleted.

**Edge cases**

- **Two updates to one document arrive close together:** the worker skips a job whose version is older than the one already indexed.
- **A document can't be parsed** (corrupt PDF): retried, then sent to the dead-letter queue and reported.
- **A deleted document:** a delete job removes all its chunks.
- **Embedding service down:** jobs wait in the queue; search keeps working on the existing index.

## 5. Define APIs or system interfaces

```http
PUT /api/publishers/documents/doc_901
{ "version": 7, "fileUrl": "…" }
202 Accepted
{ "documentId": "doc_901", "version": 7, "status": "queued" }
```

`GET /api/publishers/documents/doc_901` returns its status (`queued | indexed | failed`).

**Internal:**

- **Queue message:** `{ "documentId": "doc_901", "version": 7, "action": "upsert" }`
- `vectorDb.upsert(chunks[{ id, vector, documentId, version, text }])`
- `vectorDb.delete({ documentId, versionLessThan: 7 })`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Object storage | `documents/{id}/v{version}` | Every version kept; the source of truth. |
| Vector database | `chunk(id, document_id, version, vector, text)` | 300 million vectors over 3 shards. |
| Queue | ingestion jobs | Dead-letter queue for failures. |

Chunk IDs are `documentId:version:n`, so re-running a job writes the same IDs (idempotent).

## 7. Draw the high-level design

{{diagram}}

**Search path (reads):** App server → Embedding service → Vector database. 52 ms.

**Update path (writes):** App server → Object storage and Ingestion queue. 77 ms. Then Worker → Embedding service → Vector database in the background.

## 8. Deep-dive into the hardest parts

**Replacing a document without a gap**

If the worker deleted old chunks first and then wrote new ones, a search in between would find nothing. If it wrote new ones and never deleted, searches would find both. So: write the new version's chunks, then delete the older versions. For the short time both exist, search filters to the newest version per document.

**Chunking**

- Split on structure (sections, paragraphs) where possible, aiming for about 500 tokens.
- Overlap neighboring chunks by about 10% so a sentence on a boundary appears whole in one of them.
- Store the document title and section heading with each chunk; it helps retrieval and citations.

**Changing the embedding model**

Vectors from different models can't be compared. To change models: build a new index in the background by re-embedding every document (300 million chunks at, say, 2,000 per second takes about 42 hours), compare search quality, then switch searches to the new index and delete the old one.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Background ingestion:** publishers don't wait; search lags updates by seconds.
- **Approximate search across shards:** fast; may occasionally miss a close match.
- **Keeping every version in storage:** more storage, but re-indexing is always possible.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Worker crashes mid-document | Nothing; job retried | Idempotent chunk IDs |
| Bad document | Publisher sees `failed` status | Retries, then dead-letter queue |
| Embedding service down | Updates delayed; search unaffected | Queue holds jobs |
| A vector shard down | Search misses part of the index | Add replicas next |

**Single points of failure:** each shard has one copy. No availability target is given; for a paid legal product, 2 copies of each shard would be the next step.

**Security, privacy and abuse protections:** publishers authenticate and can update only their own documents; files are scanned before parsing; document text is treated as data if it's later sent to a model.

## 10. Cover operations and validate the design

**What to watch:** queue age (freshness), dead-letter count, vectors per shard, search p99, share of documents whose indexed version is behind storage.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Hold 300 million vectors | 3 shards, 100 million each |
| Publishers don't wait | 77 ms; embedding in the background |
| Never a half-updated document | Write new version, then delete old; filter by version |
| 50 updates/s | Workers 50% busy |
| p99 ≤ 300 ms | 52 ms search, 77 ms update |

**Summary:** updates are stored and queued; workers chunk, embed and swap in each document's new version; three shards hold the 300 million vectors.

**Limitations:** one copy per shard; freshness depends on the queue keeping up.

**If requirements grow:** replicas per shard, more shards as the collection grows, and a staged re-index for model changes.
