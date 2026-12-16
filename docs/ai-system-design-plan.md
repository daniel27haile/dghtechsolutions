# AI System Design path: plan for review

Status: built (Dec 12 2026). All 42 questions, notes, checklists and model answers are in
`dgh-tech-solutions-api/scripts/ai-design-course/`; verified locally and seeded to Atlas (published, Dec 12 2026). Decisions in section 7.

## 1. What we are building

A fourth design path, **"AI System Design: Beginner to Advanced"**, on the existing system design IDE:
same canvas, wires, analysis, tests, ten-step write-up, model answers, search, early unlock and the
"Practise before they lock" card. Nothing about those changes.

What is new:

1. An **AI group** of blocks in the palette, each understood by the analysis.
2. Three **AI requirements**: model requests per second, time to first token, and a daily cost budget.
3. **Engine maths** for tokens, GPUs, streaming latency and cost.
4. **Icons**: neutral icons for the new blocks, plus AI tool logos where the licence allows.
5. **42 questions** with notes and model answers: Easy 12, Medium 14, Advanced 16.

Regular questions keep working exactly as today: an AI block only matters to the analysis when a
design uses it.

## 2. New blocks (palette group "AI")

Numbers are teaching defaults, like today's (an app server handles 1,000 requests/s). Each question can
override them, and the notes say where they come from.

| Block | What it is | Settings | Default capacity | Default latency | How the analysis treats it |
|---|---|---|---|---|---|
| **LLM API** | A hosted model (any provider) | model kind (text, vision, speech-to-text, text-to-speech, image generation), model tier (small / large), batch mode (half price, answers within hours), input tokens, output tokens, provider rate limit, cost per 1M input / output tokens | rate limit, default 50 requests/s | 500 ms to first token, then 50 tokens/s | Managed. Over the rate limit = overloaded (429s). Adds token cost. |
| **GPU model server** | A self-hosted model | model kind (as for LLM API), GPUs (instances), tokens/s per GPU, batch size, cost per GPU-hour | GPUs × tokens/s ÷ tokens per request | 200 ms to first token, then 40 tokens/s | Scales with GPUs; batching raises tokens/s and adds a little latency. Adds GPU cost. |
| **Embedding service** | Turns text into vectors | instances, batch size | 1,000 requests/s per instance | 20 ms | Like an app server. |
| **Vector database** | Nearest-neighbour search over embeddings | nodes, replicas, number of vectors, index type (exact / approximate) | 1,000 queries/s per node (approximate), 50 (exact) | 10 ms (approximate), 100 ms (exact) | A store: replicas add read capacity and availability. |
| **Reranker** | Re-orders retrieved results with a small model | instances | 500 requests/s per instance | 50 ms | Improves quality checks; adds latency. |
| **Semantic cache** | Returns a stored answer for a similar question | hit rate, similarity threshold, TTL | 20,000 requests/s per node | 5 ms (+ one embedding) | Hits skip the model: cuts load, latency and cost by the hit rate. |
| **Guardrails** | Checks input (prompt injection, PII) and output (harmful content, leaks) | input check, output check, instances | 2,000 requests/s per instance | 30 ms per check | On the path. Tests can require it before and after the model. |
| **Agent orchestrator** | Runs a plan of model calls and tool calls | max steps, tools allowed, timeout | 500 runs/s per instance | sum of its steps | Multiplies model calls by steps; a missing step limit is flagged. |
| **Feature store** | Precomputed features for online scoring | online store (yes / no) | 20,000 reads/s per node | 2 ms | A store, like a cache with durability. |
| **Model registry** | Versioned models and prompts | – | off the request path | – | Off path (like Monitoring). Tests check it exists for rollouts. |
| **Training pipeline** | Batch training or fine-tuning | schedule, GPUs | off the request path | – | Off path; fed by object storage. |
| **Evaluation pipeline** | Offline and online quality checks | eval set size, sample rate of live traffic | off the request path | – | Off path. Tests check it reads production samples and gates releases. |

Existing blocks reused as they are: Client, Load balancer, API gateway, App server, Worker, Queue,
Object storage, SQL, NoSQL, Search index (for keyword search in hybrid search), Cache, Monitoring,
Secrets manager (API keys), External service.

## 3. Requirements and engine maths

New optional requirements on a question:

- **modelRps**: model requests per second (chat messages, completions, classifications).
- **ttftMs**: slowest acceptable p99 time to first token.
- **costPerDay**: daily budget in dollars.

The maths, all shown in the Analysis tab the way load and latency are today:

- **Tokens per second** through a model = requests/s × (input + output tokens).
- **LLM API load** = model requests/s after the semantic cache ÷ the rate limit.
- **GPU capacity** = GPUs × tokens/s per GPU ÷ tokens per request. Batching (batch size 8 by default)
  multiplies tokens/s by about 3 and adds 50 ms to the first token.
- **Time to first token** = latency of every block before the model + the model's first-token time.
  **Total answer time** = time to first token + output tokens ÷ tokens/s (shown, not graded unless the
  question asks).
- **Cost per day** = model requests/day × (input tokens × input price + output tokens × output price) ÷ 1M,
  or GPUs × 24 × price per GPU-hour, plus a flat line for other blocks.
- **Agent runs**: model calls = runs × steps; tool calls go through the edges to their blocks.
- **Semantic cache**: hit rate × requests skip the model; a hit costs one embedding and one cache read.

Quality can't be simulated, so tests check the design choices that protect it: retrieval feeds the
model, guardrails sit before and after it, an evaluation pipeline reads live samples, a fallback model
or provider exists, and agents have a step limit.

## 4. Icons

**Neutral icons, drawn in-house** in the style of the current block icons (outline, 24 px grid, one
colour). One per new block: LLM API, GPU model server, embedding service, vector database, reranker,
semantic cache, guardrails, agent orchestrator, feature store, model registry, training pipeline,
evaluation pipeline. These carry no brand and are what the analysis understands.

**Already in the icon picker** (no work): AWS Bedrock, Bedrock AgentCore, SageMaker, Kendra,
OpenSearch, Comprehend, Rekognition, Lex; Azure OpenAI, AI Foundry, AI Gateway, Machine Learning,
Cognitive Search; GCP Vertex AI, AI Hypercomputer, and the AI & Machine Learning and Agents category
icons.

**Can add now from devicon** (MIT, the same source as the current tech icons, already checked in the
downloaded package): PyTorch, TensorFlow, Keras, Hugging Face, Ollama, Jupyter, scikit-learn, NumPy,
pandas, OpenCV, Kubeflow, Anaconda, Streamlit.

**Not in devicon**, so each needs its owner's published brand kit and terms checked first: LangChain,
LlamaIndex, MLflow, Ray, NVIDIA, Pinecone, Weaviate, Qdrant, Milvus, Chroma. Any that can't be added
are covered by the neutral blocks (for example "Vector database", labelled with the product name).

**Model providers** (OpenAI, Anthropic, Google Gemini): stricter brand rules. Leave them out and use the
neutral "LLM API" block with a product label, unless we confirm each provider's terms allow it.

**Google Cloud**: Google publishes product icons for a small set of products only. Gemini, Cloud TPU,
Dataflow and Pub/Sub aren't in that set, so they keep using category icons, labelled "(category)", as
today.

All additions are recorded in `ATTRIBUTION.md` and follow the existing canvas rules (never recoloured,
cropped or stretched, always shown with the product name).

## 5. Questions (42)

Each follows the ten-step answer standard used by the current 82 questions. Questions added after the first draft are marked (new).

**Easy: using a model safely**

1. A chat box that calls an LLM API (client, app server, LLM API; keep the key in Secrets manager).
2. Stream the answer (time to first token versus total time).
3. Stay under the provider's rate limit (queueing, retries with backoff, 429 handling).
4. Cache repeated questions (exact-match cache, hit rate and cost).
5. Summarise uploaded documents in the background (queue and workers).
6. Moderate user content before and after the model (guardrails).
7. Tag photos with a vision model (object storage, workers, results in a database).
8. FAQ search with embeddings (embedding service and vector database basics).
9. Pick a model size for a budget (cost per day versus quality).
10. Log and monitor model calls (latency, errors, tokens, cost).
11. Smart reply suggestions in a chat app (small model, tight latency budget; show nothing rather than make the user wait). (new)
12. Classify a million support tickets overnight (batch jobs, batch pricing, retries, progress tracking). (new)

**Medium: retrieval, agents and evaluation**

13. A document assistant with retrieval-augmented generation (RAG).
14. The ingestion pipeline for RAG (chunk, embed, upsert, re-index on change).
15. A semantic cache in front of the model.
16. A fallback model and a second provider (gateway, health checks, routing).
17. A customer-support agent with tools (order lookup, refunds) and a step limit.
18. Hybrid search: keyword plus vector, then a reranker.
19. Conversation memory (history window, summaries, per-user storage).
20. Evaluate prompts and models (eval sets, A/B tests on live traffic).
21. Serve an open model on your own GPUs (batching, autoscaling, cost).
22. A recommendation feed (candidate retrieval, then ranking).
23. Text-to-SQL: answer questions about company data in plain English (read-only replica, query checks, row limits). (new)
24. Meeting notes: transcribe and summarise hour-long recordings (speech-to-text, splitting long audio, background jobs). (new)
25. Pull fields out of invoices and forms (vision model, structured output, a human review queue for low-confidence results). (new)
26. Per-customer token quotas and usage billing (counting tokens, limits per plan, usage records). (new)

**Advanced: AI systems at scale**

27. Design a ChatGPT-style assistant for millions of users.
28. Multi-tenant RAG where every answer respects document permissions.
29. Real-time fraud detection (feature store, online scoring under 50 ms).
30. Train, register and roll out models safely (registry, canary, rollback).
31. An agent platform with sandboxed tools and prompt-injection defences.
32. Multimodal search over images and text.
33. LLM observability and cost attribution per customer.
34. Low-latency inference in several regions.
35. Learn from feedback (human labels, fine-tuning, evaluation gates).
36. A coding assistant with completions under 300 ms.
37. A voice assistant that answers in under a second (streaming speech-to-text, model, text-to-speech, interruptions). (new)
38. An image generation service (GPU queue, long jobs, progress updates, checks on prompts and images). (new)
39. Ad click prediction (classic ML: features, training, online serving in about 10 ms, feedback loop). (new)
40. A deep research agent that runs for minutes to hours (async jobs, checkpoints, cost limits, citations). (new)
41. A company-wide LLM gateway (one entry point for every team: keys, quotas, routing, audit logs, data rules). (new)
42. Retrieval over billions of documents (sharded vector index, filters, re-indexing without downtime). (new)

**Why these were added:** they are common interview questions the first draft missed: voice and speech, image generation, document extraction, text-to-SQL, batch jobs, quotas and billing, a company-wide gateway, long-running agents, retrieval at very large scale, and one classic machine-learning question (ad click prediction) that interviewers still ask often.

## 6. Build order

1. **Engine and blocks**: the AI blocks, requirements and maths in `catalog.ts` and `model.ts`, the
   Analysis tab additions, and unit tests for every formula.
2. **Icons**: the neutral block icons, then the devicon additions; the brand-kit ones as their terms
   are confirmed.
3. **Easy level**: 10 questions, notes and model answers, verified like the current bank (every
   solution passes, every starter fails, answers meet the standard).
4. **Medium and Advanced**: 30 more questions, same checks.
5. **Seed**: a new seed script for the path, first on a local test database, then on Atlas only with
   your OK.

## 7. Decisions (made 11 Dec 2026, on the owner's behalf)

1. **Separate path.** "AI System Design: Beginner to Advanced" is its own path with its own progress,
   levels and early unlocks. It builds on the regular design path but does not require finishing it.
2. **Free**, like the current design path.
3. **No provider logos.** OpenAI, Anthropic and Gemini use the neutral "LLM API" block with a product
   label. This can be revisited if a provider's brand terms are confirmed.
4. **Round example prices**, labelled as examples (for example $1 per 1M input tokens, $4 per 1M output
   tokens, $2 per GPU-hour). Real prices change too often to hard-code.
