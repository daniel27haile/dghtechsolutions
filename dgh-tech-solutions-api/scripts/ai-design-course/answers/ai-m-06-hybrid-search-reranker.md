# Hybrid search with a reranker: model answer

## 1. Clarify the problem and scope

**What we are designing:** search for a developer documentation site that finds both meaning ("how do I retry failed uploads") and exact terms ("E1043", `createClient`), with the best 10 results first.

**Users and main use cases**

- A developer searches in plain words and gets relevant pages.
- A developer pastes an error code or function name and gets the page that defines it.

**Facts from the question**

- Vector search only today; exact terms often miss.
- 700 searches a second at peak; p99 of 200 ms.

**Assumptions**

- Each search returns the top 50 from each method; we rerank the merged top 50 and show 10 *(assumption)*.
- Documentation changes a few times a day *(assumption)*.

**Out of scope:** generating an answer from the results (RAG), indexing pipeline details.

## 2. Define requirements

**Functional requirements**

1. Match by keywords and by meaning.
2. Merge both result lists and rerank them; show the top 10.

**Non-functional requirements**

- **Scale:** 700 searches per second *(from the question)*.
- **Latency:** p99 of 200 ms *(from the question)*.
- **Quality:** exact terms found on the first page *(from the question's goal)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Search path | 2 + 20 + 15 (keywords) + 20 (embed) + 10 (vectors) + 50 (rerank) | 117 ms | Under 200 ms. |
| Parallel searches | 117 − 15 | ≈ 102 ms | If keyword and vector searches overlap. |
| Reranker | 700 ÷ (2 × 500) | 70% busy | 2 instances. |
| Embedding | 700 ÷ 1,000 | 70% | One instance. |
| Vector database | 700 ÷ 1,000 | 70% | One copy. |
| Keyword search | 700 ÷ 2,000 | 35% | One node. |

Capacities and latencies are the canvas's example numbers. Latency is the canvas's p99 estimate.

**What this tells us:** reranking is the slowest step (50 ms) and needs 2 instances; it's also where most of the quality gain comes from.

## 4. Identify the main flows

1. **Search.** The app server sends the query to the keyword index (top 50) and, after embedding it, to the vector database (top 50).
2. **Merge.** Reciprocal rank fusion: each result scores 1 ÷ (60 + its position) in each list, summed. Results in both lists rise.
3. **Rerank.** The top 50 merged results go to the reranker with the query; it scores each pair and the top 10 are shown.

**Edge cases**

- **Exact code with no meaning** ("E1043"): the keyword list finds it; fusion keeps it near the top; the reranker sees an exact match.
- **Reranker slow or down:** show the fused list without reranking (still better than either list alone).
- **Typos:** the keyword index handles small typos; the vector search is tolerant by nature.

## 5. Define APIs or system interfaces

```http
GET /api/docs/search?q=E1043%20upload%20failed
200 OK
{ "results": [ { "pageId": "p_204", "title": "Upload errors", "snippet": "…E1043…", "score": 0.93 }, … ] }
```

**Internal:**

- `keywordIndex.search(q, topK: 50)`
- `vectorDb.query(embed(q), topK: 50)`
- `reranker.score(q, passages[50]) → scores[50]`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Search index | `passage(id, page_id, title, text)` | Keyword index with fields for code identifiers. |
| Vector database | `passage(id, page_id, vector)` | Same passage IDs, so results can be merged. |

Both indexes are built from the same passages by the same pipeline.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App server → Keyword search, Embedding service → Vector database, Reranker. 117 ms.

## 8. Deep-dive into the hardest parts

**Why merge by position, not score**

Keyword scores (BM25) and vector similarities are on different scales; adding them lets one dominate. Reciprocal rank fusion uses only positions, so a result ranked 2nd by keywords and 5th by meaning beats one ranked 1st by only one method.

**What the reranker does**

Embedding search compares the query and a passage as two separate vectors: fast, but it can't see how words relate between them. A reranker (a cross-encoder) reads the query and passage together and scores how well the passage answers the query. It's far more accurate and far slower, so it only sees the top 50.

**Alternatives**

- **Keyword search only:** great for exact terms, poor for everyday wording.
- **Rerank more (top 200):** slightly better results, 4× the reranker load.
- **Run both searches in parallel:** saves about 15 ms. Worth it if latency gets tight.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Two indexes** to build and keep in step.
- **50 ms for reranking** buys most of the quality improvement.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Reranker down | Slightly worse order | Use fused list |
| Vector side down | Keyword results only | Partial results |
| Keyword side down | Meaning results only | Partial results |

**Single points of failure:** the app server, embedding service, vector database and keyword index each run as one copy. No availability target is given; search degrades rather than fails when one side is down.

**Security, privacy and abuse protections:** queries are logged without user identity; rate limits per visitor; only public documentation is indexed.

## 10. Cover operations and validate the design

**What to watch:** p99 per stage, reranker utilisation, zero-result rate, click on top result, share of exact-code queries finding the defining page.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Exact terms found | Keyword index merged with vector results |
| Meaning found | Vector search |
| Best 10 first | Reranker on the top 50 |
| 700 searches/s | Reranker 70% on 2 instances |
| p99 ≤ 200 ms | 117 ms |

**Summary:** keyword and vector searches each return 50 passages, reciprocal rank fusion merges them, and a reranker picks the top 10 in 117 ms.

**Limitations:** single copies of most services; two indexes to maintain.

**If requirements grow:** run searches in parallel; add copies for availability; send the top 3 to a model for a direct answer.
