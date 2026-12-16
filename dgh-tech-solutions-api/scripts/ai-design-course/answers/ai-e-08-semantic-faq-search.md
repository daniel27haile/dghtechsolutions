# Search by meaning with embeddings: model answer

## 1. Clarify the problem and scope

**What we are designing:** search for a help center that finds articles by meaning, so "can't log in" finds "Reset your password".

**Users and main use cases**

- A customer types a problem in their own words and gets the most relevant articles.
- An editor updates an article, and search reflects it shortly after.

**Facts from the question**

- 5,000 articles.
- 500 searches a second at peak; about 2 article updates a second at busy times.
- Keyword search often finds nothing for everyday wording.

**Assumptions**

- Articles are split into chunks of about 300 words before embedding; about 20,000 chunks in all *(assumption)*.
- Results show the top 5 articles *(assumption)*.

**Out of scope:** writing answers with a model (retrieval-augmented generation comes in Medium), personalization.

## 2. Define requirements

**Functional requirements**

1. Return the articles most similar in meaning to the query.
2. Reflect edited articles in search within a minute.

**Non-functional requirements**

- **Scale:** 500 searches and 2 updates per second at peak *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** no target; search is a help, and the article list still works if it fails *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Search path | 2 + 20 + 20 (embed query) + 10 (vector search) + 10 (load articles) | 62 ms | Under 100 ms. |
| Embedding service load | (500 searches + 2 updates + 2 re-embeds) ÷ 1,000 | 50% | One instance. |
| Vector database load | (500 + 2 + 2) ÷ 1,000 per copy | 50% | One copy. |
| Vector storage | 20,000 chunks × 1,536 numbers × 4 bytes | ≈ 120 MB | Tiny; fits one shard. |
| Re-embedding | 2 updates/s ÷ 50 jobs/s per worker | 4% | One worker. |

Capacities (1,000 embeddings/s and 1,000 queries/s per copy, 20 ms and 10 ms) are the canvas's example numbers. The vector size (1,536 numbers) is a common size, used here as an assumption. Latency is the canvas's p99 estimate.

**What this tells us:** semantic search is cheap at this size. The main cost is the extra 20 ms to embed each query.

## 4. Identify the main flows

1. **Search.** The app server sends the query to the embedding service and gets a vector back. It asks the vector database for the 20 nearest chunks, groups them by article, keeps the top 5 and loads their titles and links from the database.
2. **Update an article.** The app server saves the article and queues a re-embed job. A worker splits the article into chunks, embeds each, and replaces that article's vectors in the vector database.

**Edge cases**

- **Error codes and product names** ("E-4021"): embeddings handle exact codes poorly, so we also match exact codes with a simple lookup *(assumption)*. Hybrid search comes in Medium.
- **Deleted article:** its vectors are removed by the same job.
- **Embedding service down:** search falls back to the article list by category.
- **Very short queries** ("refund"): still work, but results are broader.

## 5. Define APIs or system interfaces

```http
GET /api/help/search?q=can%27t%20log%20in
200 OK
{ "results": [ { "articleId": "a_17", "title": "Reset your password", "score": 0.89 }, … ] }
```

Errors: `400` for an empty query.

**Internal:**

- `POST /embed { texts[] } → { vectors[][] }`
- `vectorDb.query(vector, topK: 20) → [{ chunkId, articleId, score }]`
- `vectorDb.upsert(articleId, chunks[])` and `vectorDb.delete(articleId)`
- **Queue message:** `{ "articleId": "a_17", "action": "upsert" }`.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| SQL database | `articles(id, title, body, updated_at)` | The source of truth. |
| Vector database | `chunk(id, article_id, vector, text_preview)` | About 20,000 vectors; deleted and rewritten per article. |

The same embedding model must be used for articles and queries. Changing it means re-embedding everything.

## 7. Draw the high-level design

{{diagram}}

**Search path:** Client → Load balancer → App server → Embedding service → Vector database → SQL database (titles). 62 ms.

**Update path:** App server → SQL database and Re-embed queue → Worker → Embedding service and Vector database.

## 8. Deep-dive into the hardest parts

**How meaning-based search works**

An embedding model turns text into a long list of numbers, so texts with similar meaning have nearby lists. "Can't log in" and "reset your password" land close together, even with no shared words. The vector database finds the nearest stored vectors quickly by searching *approximately*: it checks the most promising neighbourhoods instead of every vector. That's fast (10 ms) and almost always finds the true best matches.

- **Alternative: exact search** compares the query with every vector. It's perfectly accurate but 10× slower (100 ms, 50 queries/s per copy); at 20,000 chunks it's affordable, but it doesn't grow.

**Chunking**

Long articles cover several topics. Embedding the whole article blurs them; chunks of about 300 words keep each topic sharp, and results are grouped back into articles.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Embeddings:** much better for everyday wording; weaker for exact codes and names, which we cover with a lookup.
- **Approximate search:** fast and scalable; may occasionally miss the very best chunk.
- **Asynchronous re-embedding:** editors don't wait; search lags edits by seconds.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Embedding service down | Category list instead of results | Fallback in the app |
| Vector database down | Same | Single copy today; add a replica next |
| Re-embed job fails | Old version searchable | Retries; dead-letter queue *(assumption)* |

**Single points of failure:** app server, embedding service, vector database and SQL database each run as one copy. No availability target is given; if search becomes critical, run two of each.

**Security, privacy and abuse protections:** queries may contain personal details, so they're not stored with user identity; rate limit per visitor; only published articles are embedded.

## 10. Cover operations and validate the design

**What to watch:** search p99, zero-result rate, click-through on the top result (quality), embedding and vector database utilisation, re-embed queue age.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Search by meaning | Query embedding + nearest-neighbor search |
| Edits reflected within a minute | Queue → worker re-embeds in seconds |
| 500 searches/s | Embedding 50%, vector database 50% |
| p99 ≤ 100 ms | Canvas estimate 62 ms |

**Summary:** embedding the query and searching a vector database finds articles by meaning in 62 ms; a small background pipeline keeps it current.

**Limitations:** single copies of every service; exact codes rely on a separate lookup.

**If requirements grow:** replicas for availability; hybrid keyword + vector search with a reranker; generate a direct answer from the top articles (RAG).
