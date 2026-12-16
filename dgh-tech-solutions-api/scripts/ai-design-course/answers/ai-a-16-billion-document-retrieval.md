# Retrieval over billions of documents: model answer

## 1. Clarify the problem and scope

**What we are designing:** retrieval by meaning over 3 billion chunks of research papers and patents, with filters, reranking, continuous updates, and a yearly re-index without downtime.

**Users and main use cases**

- A researcher searches ("solid-state battery electrolytes, after 2020") and gets the best passages.
- New papers become searchable within minutes.

**Facts from the question**

- 3 billion chunks; 5,000 queries a second; 1,000 new or updated documents a second.
- Results reranked; p99 of 200 ms; 99.9% available.
- A better embedding model arrives yearly; everything must be re-embedded without downtime.

**Assumptions**

- Filters: year, field, language, document type *(assumption)*.
- Vectors of 768 numbers, compressed to 1 byte each in the index *(assumption)*.

**Out of scope:** answering with a model (RAG on top); crawling sources.

## 2. Define requirements

**Functional requirements**

1. Search by meaning with filters; rerank the top results.
2. Index new and updated documents within minutes.
3. Re-embed everything with a new model without downtime.

**Non-functional requirements**

- **Scale:** 5,000 queries and 1,000 updates per second; 3 billion vectors *(from the question)*.
- **Latency:** p99 of 200 ms *(from the question)*.
- **Availability:** 99.9% *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Shards | 3,000 million ÷ 100 million | 30 | 2 copies each: 60 nodes. |
| Vector database load | 6,000 ÷ (30 × 2 × 1,000) | 10% | Size drives it, not traffic. |
| Embedding | (5,000 + 1,000) ÷ (8 × 1,000) | 75% | |
| Reranker | 5,000 ÷ (13 × 500) | 77% | |
| App servers | 6,000 ÷ 8,000 | 75% | |
| Workers | 1,000 ÷ (30 × 50) | 67% | |
| Query path | 2 + 20 + 20 + 10 + 50 | 102 ms | |
| Index memory | 3 billion × 768 × 1 byte | ≈ 2.3 TB per copy | Compression makes it feasible. |
| Re-index time | 3 billion ÷ (extra 10,000 embeddings a second) | ≈ 3.5 days | Run on extra capacity. |

Capacities are the course's example numbers.

**What this tells us:** the index size sets the number of machines; compression and sharding are the core design decisions.

## 4. Identify the main flows

1. **Query.** Embed the query; send it with filters to all 30 shards in parallel; each returns its top 20; merge to the top 100; rerank to the top 10.
2. **Update.** Store the document, queue it; workers chunk, embed and upsert into the right shard (by document ID); old versions removed.
3. **Re-index.** Build a second index with the new model on extra machines; dual-write updates to both; compare quality on a test set; switch queries; delete the old index.

**Edge cases**

- **A slow shard:** the query waits for the slowest; a per-shard timeout returns partial results rather than missing the 200 ms target.
- **Very selective filters** ("patents in Icelandic, 1998"): approximate search may return too few; fall back to filtering first, then exact search over the small set.
- **Hot topics:** popular queries cached for a minute.

## 5. Define APIs or system interfaces

```http
POST /api/search
{ "query": "solid-state battery electrolytes", "filters": { "yearFrom": 2020, "field": "materials" }, "limit": 10 }
200 OK  { "results": [ { "docId": "p_88", "chunkId": "p_88:14", "snippet": "…", "score": 0.92 } ] }
```

**Queue message:** `{ "docId": "p_88", "version": 3 }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Vector database | `chunk(id, doc_id, vector (compressed), year, field, language, type)` | 30 shards by doc ID, 2 copies. |
| Object storage | documents, chunk text | Snippets read from here or a cache. |
| Index registry | which index (model version) serves queries | Switched at re-index. |

## 7. Draw the high-level design

{{diagram}}

**Query path (reads):** App servers → Embedding service → Vector database (30 shards × 2) → Reranker. 102 ms.

**Update path (writes):** App servers → Object storage and Document updates queue → Workers → Embedding service and Vector database.

## 8. Deep-dive into the hardest parts

**Fan-out and the slowest shard**

Every query visits all 30 shards; the answer waits for the slowest. With 60 nodes, one is always slow somewhere. Protections: send to the faster of two copies, per-shard timeouts with partial results, and keeping shards balanced.

**Compression**

Full-precision vectors (768 × 4 bytes) need about 9 TB per copy; 1-byte quantization cuts that to 2.3 TB, at some accuracy cost that the reranker largely wins back.

**Re-indexing without downtime**

The two indexes are never mixed: vectors from different models can't be compared. Dual-writing during the rebuild keeps the new index current; switching is a configuration change, and switching back is too.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Compression:** 4× less memory, slightly less precise.
- **Re-indexing:** temporarily doubles the index cost.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| A vector node down | Nothing | 2 copies of each shard |
| A shard slow | Slightly fewer results | Per-shard timeout |
| Reranker overloaded | Results in vector order | Fallback |
| Update workers behind | New papers appear later | Queue at 20% |

**Single points of failure:** none.

**Security, privacy and abuse protections:** paywalled content respects licences; rate limits per user; query logs kept without identity.

## 10. Cover operations and validate the design

**What to watch:** p99 per stage and per shard, vectors per shard, recall on a test set, update lag, re-index progress.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| 3 billion vectors | 30 shards, compressed |
| 5,000 queries/s, p99 ≤ 200 ms | 102 ms; every service 80% or less |
| 99.9% | 2 copies of every shard |
| Re-index without downtime | Second index, dual writes, switch |

**Summary:** 30 shards with 2 copies hold 3 billion compressed vectors; queries fan out, merge and rerank in 102 ms; a parallel index makes model changes safe.

**Limitations:** the slowest shard sets latency; compression costs some precision.

**If requirements grow:** tiered storage (hot chunks in memory, cold on disk); more shards; regional copies.
