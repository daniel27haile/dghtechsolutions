# A recommendation feed: model answer

## 1. Clarify the problem and scope

**What we are designing:** a personalized video feed that picks the best 20 videos for each user from millions, in under 150 ms.

**Users and main use cases**

- A user opens the app and sees a feed chosen for them.
- What they watch, like or skip changes the next feed within seconds.

**Facts from the question**

- Today one SQL query sorts all videos by popularity for everyone.
- 3,000 feed requests a second; 500 events a second (views, likes, skips).
- p99 of 150 ms.

**Assumptions**

- 10 million videos, each with an embedding; each user has an embedding updated daily *(assumption)*.
- About 500 candidates per request, ranked down to 20 *(assumption)*.

**Out of scope:** training the embedding and ranking models; uploading videos; ads.

## 2. Define requirements

**Functional requirements**

1. Retrieve candidate videos similar to the user's interests.
2. Rank candidates using fresh features and return 20.
3. Record events and update features within seconds.

**Non-functional requirements**

- **Scale:** 3,000 feed requests and 500 events per second *(from the question)*.
- **Latency:** p99 of 150 ms *(from the question)*.
- **Freshness:** events reflected within seconds *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Feed path | 2 + 20 + 2 (features) + 10 (candidates) + 50 (ranking) + 10 (video details) | 94 ms | Under 150 ms. |
| Vector database copies | 3,000 ÷ (4 × 1,000) | 75% | 4 copies. |
| Ranking instances | 3,000 ÷ (8 × 500) | 75% | 8 instances. |
| Feature store | (3,000 reads + 500 writes) ÷ 20,000 | 18% | One node. |
| App servers | 3,500 ÷ 5,000 | 70% | 5 instances. |
| Event workers | 500 ÷ (2 × 500) | 50% | 2 workers. |
| Event path | 2 + 20 + 5 | 27 ms | The app only queues events. |

Capacities and latencies are the canvas's example numbers; latency is the canvas's p99 estimate.

**What this tells us:** ranking is the most expensive step; candidate retrieval is what makes it affordable (500 videos ranked, not 10 million).

## 4. Identify the main flows

1. **Feed.** The app server reads the user's features (recent watches, embedding) from the feature store, asks the vector database for the 500 nearest videos to the user's embedding, sends candidates and features to the ranking model, and loads details for the top 20.
2. **Event.** The app queues the event; workers update the user's features (last 50 watched, skip counts) in the feature store.
3. **Daily.** A batch job recomputes user and video embeddings (off the request path).

**Edge cases**

- **New user:** no embedding yet; candidates come from popular and trending videos, then personalize quickly from the first events.
- **New video:** no history; a share of feeds includes fresh videos to collect signals.
- **Already watched:** filtered out using recent watches from the feature store.
- **Ranking slow:** time out at 80 ms and show candidates in retrieval order.

## 5. Define APIs or system interfaces

```http
GET /api/feed?cursor=…
200 OK
{ "items": [ { "videoId": "v_1", "title": "…", "thumbnail": "…" }, … ], "nextCursor": "…" }

POST /api/events
{ "videoId": "v_1", "type": "skip", "watchedSeconds": 3 }
202 Accepted
```

**Internal:**

- `featureStore.get(userId) → { embedding, recentWatches[], skipRate }`
- `vectorDb.query(embedding, topK: 500, filter: notIn(recentWatches))`
- `ranker.score(userFeatures, candidates[500]) → scores`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Feature store | `user_features(user_id, embedding, recent_watches, counters)` | Updated within seconds by workers. |
| Vector database | `video(id, vector, language, age_days)` | 10 million vectors; one shard; 4 copies. |
| SQL database | `videos(id, title, thumbnail, creator_id, …)` | Details for the top 20. |
| Queue | events | Also copied to the data warehouse for training *(assumption)*. |

## 7. Draw the high-level design

{{diagram}}

**Feed path (reads):** App servers → Feature store → Vector database → Ranking model → SQL database. 94 ms.

**Event path (writes):** App servers → Events queue → Workers → Feature store. 27 ms.

## 8. Deep-dive into the hardest parts

**Why two stages**

Scoring 10 million videos with a ranking model per request is impossible in 150 ms. Retrieval (nearest neighbors to the user's embedding) is cheap and narrows to 500 plausible videos; the ranking model uses many more features (freshness, what they skipped today, the creator) to order them precisely.

**Avoiding a feed of the same few videos**

- **Diversity:** after ranking, limit videos per creator and per topic in the top 20.
- **Exploration:** a small share of slots for new or less-shown videos, to learn about them.
- **Freshness:** video age is a ranking feature.

**Alternatives**

- **Popularity only (today):** cheap, not personal.
- **Precompute feeds nightly:** fast reads, but ignores today's behavior.
- **One-stage ranking on a pre-filtered set** (e.g. by language): simpler, less personal.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Fresh features vs cost:** streaming updates cost workers and writes, but make the feed react to skips.
- **Approximate retrieval:** fast, occasionally misses a good video.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Ranking model slow | Less precise order | Timeout; fall back to retrieval order |
| Vector database down | Popular videos | Fallback list cached in the app |
| Feature store down | Less personal feed | Default features |
| Event workers behind | Feed reacts more slowly | Queue; workers at 50% |

**Single points of failure:** the feature store runs one node; it should be replicated for a core feature like this.

**Security, privacy and abuse protections:** watch history is personal: users can pause or clear it; events are rate-limited per user to stop fake engagement inflating videos.

## 10. Cover operations and validate the design

**What to watch:** p99 per stage, watch time and skip rate (quality), share of new videos shown, event queue age.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Personal feed | User embedding retrieval + ranking with features |
| p99 ≤ 150 ms | 94 ms |
| 3,000 requests/s | Vector database and ranking 75%; app servers 70% |
| Events reflected within seconds | Queue → workers → feature store |

**Summary:** retrieve 500 candidates by embedding, rank them with fresh features, return 20: 94 ms per feed.

**Limitations:** one feature store node; quality depends on embeddings retrained daily.

**If requirements grow:** replicate the feature store; shard the vector database as videos grow; real-time embedding updates.
