## Level overview

The Easy level put one model behind your own server and kept it safe, fast enough and affordable. The Medium level builds the systems around the model that real products need: answering from your own documents, caching by meaning, surviving a provider outage, agents that call tools, memory, evaluation and serving a model on your own GPUs.

The questions are bigger: several AI blocks, background pipelines, and requirements that pull against each other (quality, latency and cost). The write-ups matter more here: an interviewer cares most about the trade-offs you name.

## What you will learn

- Retrieval-augmented generation (RAG), and the pipeline that keeps its index current
- Semantic caching, and when it is safe
- Model gateways: fallback, quotas and logging
- Agents: steps, tools, limits and approvals
- Hybrid search and reranking
- Conversation memory without sending the whole history
- Evaluating prompts and models, and rolling them out safely
- When to serve a model on your own GPUs, and how many you need

## Retrieval-augmented generation (RAG)

A model only knows what it was trained on. To answer from *your* documents (policies, product manuals, a customer's own files), you **retrieve** the relevant passages and send them with the question. This is **retrieval-augmented generation**:

1. **Embed** the question (Embedding service: 20 ms).
2. **Retrieve** the most similar chunks from a **Vector database** (10 ms).
3. **Generate:** send instructions, the chunks and the question to the model, and tell it to answer only from the chunks and cite them.

Retrieval makes made-up answers much rarer, but doesn't remove them: the model can still misread a chunk, or retrieval can return the wrong chunks. So you show the sources, tell the model to say "I couldn't find that", and measure answer quality.

**What it costs:** retrieved chunks are input tokens. Five chunks of 500 tokens add 2,500 input tokens to every call, which often makes input the largest part of the bill. Fewer, better chunks (see reranking below) cut cost and often improve answers.

### Keeping the index current (ingestion)

Documents change, so retrieval needs a pipeline: store the new version, queue a job, and let workers **chunk** it, **embed** the chunks and **upsert** them into the vector database. This is ordinary background work from the System Design path: a queue, workers sized to keep up, a dead-letter queue for documents that fail.

Points interviewers ask about:

- **Chunk size:** small chunks (200–500 tokens) are precise but lose context; overlap neighboring chunks slightly so a sentence isn't cut in half.
- **Replacing a document:** write the new chunks with a version, then delete the old version's chunks, so a search never sees half a document.
- **Changing the embedding model:** vectors from different models can't be compared. A new model means re-embedding everything into a new index, then switching over.

### Sizing a vector database

The Vector database block has **Shards** (how the vectors are split) and **Copies of each shard** (replicas). In this course one shard holds about **100 million vectors**, and each copy answers about **1,000 queries a second** with approximate search (50 with exact search). So: shards from the number of vectors, copies from the query rate and availability.

**Metadata filters** (search only this customer's documents, only this year) are applied during the search. They matter for permissions in the Advanced level.

## Semantic caching

An exact cache only hits when the text is identical. A **Semantic cache** embeds the question and returns a stored answer when a previous question was *similar enough* (its **similarity threshold**). Hits cost an embedding and a lookup (25 ms) instead of a model call.

It's safe only when the answer doesn't depend on who asks or when:

- **Good:** general questions ("baggage allowance in economy"), FAQ-style answers.
- **Bad:** anything personal ("my booking"), anything time-sensitive, or questions where a small word changes the answer ("can I" vs "can't I").

Keep the threshold strict (0.9 or higher), measure wrong matches on real questions before turning it on, and clear cached answers when the underlying facts change.

## Model gateways

A **Model gateway** sits between your app and the models, like an API gateway for AI. One place to:

- **Fail over:** with **failover** routing, everything goes to the first model; when it fails, the gateway sends traffic to the next. In the Analysis tab, availability counts all of its models in parallel. The backup must be able to take *all* the traffic on its own.
- **Enforce quotas:** limits per team or customer, checked before each call.
- **Log every call:** who called which model, tokens in and out, cost. The basis of billing and cost attribution.
- **Remove personal data** before text leaves your network.

Run it with 2 or more instances: everything goes through it, so one instance is a single point of failure. It adds about 5 ms.

A second provider's model answers differently. Test your prompts on both, and accept that answers on the backup may be a little worse; that's better than an outage.

## Agents

An **agent** is a loop: the model reads the task, decides on an action (call a tool: look up an order, search, run code), sees the result, and repeats until it can answer. The **Agent orchestrator** block runs that loop. Each **step** is one model call, so:

- **Model calls per second = requests per second × steps.** Load, latency and cost all multiply by the step limit.
- **Time ≈ steps × the model's time**, plus each tool call. Agents are slow; stream progress ("Looking up your order…").

The settings are the safety rules interviewers expect:

- **Step limit:** without one, a confused agent loops. The canvas counts "no limit" as 10 steps and flags it.
- **Only allowed tools:** the agent can call only the tools this task needs, with the user's permissions, not the app's.
- **Asks a person before risky actions:** refunds, emails, deleting data. The person sees exactly what will happen.

Tool calls that change things need **idempotency keys**, because the loop can retry a step. And remember prompt injection: a tool's result (a web page, a customer's message) can contain instructions. Limits on tools and approvals protect you even when the model is fooled.

**Use an agent only when the steps can't be known in advance.** If the task is always "look up the order, then answer", a fixed sequence of calls is cheaper, faster and easier to test.

## Hybrid search and reranking

Vector search finds meaning; keyword search (a **Search index**) finds exact terms like error codes and product names. **Hybrid search** runs both and merges the results, usually by position (reciprocal rank fusion), because their scores aren't comparable.

A **Reranker** then re-orders the top results (say, 50) with a slower, more accurate model that reads the query and each result together. It adds about 50 ms and handles 500 requests a second per instance. Reranking the top 50 and keeping 5 gives the model better chunks and fewer tokens.

The same two stages power **recommendations**: retrieve a few hundred candidates cheaply (vector search on user and item embeddings), then **rank** them with a model using fresh **features** (recent views, likes) from a **Feature store**.

## Memory

A model remembers nothing between calls. A chat "remembers" because you send the history each time, and history grows with every message, so cost and latency grow too.

The usual design:

- **Store** each conversation in a database by conversation ID (not in the app server's memory).
- **Send** a short **summary** plus the last few messages, not the whole history.
- **Update** the summary in the background with a small model after each message.

Summaries lose detail. Keep facts that matter (the user's preferences, decisions made) as structured notes, and let users see and delete what's remembered.

## Evaluating and releasing changes

A prompt change is a code change: it can make the product worse. The tools:

- **Evaluation set:** a few hundred real questions with good answers or scoring rules. Every new prompt or model is scored on it before release.
- **Automatic scoring:** exact checks where possible (valid JSON, correct citation); a second model as a judge for quality, checked against people's ratings.
- **Live sampling:** score a small share of real answers (the **Evaluation pipeline**'s sample rate) to catch problems the test set misses.
- **Gradual release:** the **Model registry** keeps every prompt and model version. Release to a small share first (**canary**), or run the new version on copies of real requests without showing it (**shadow**), and compare.
- **Log the version** with every answer, so a bad answer can be traced.

These blocks are off the request path: they don't add latency.

## Serving your own model

A **GPU model server** runs an open model on GPUs you rent. In this course:

- One GPU writes about **700 tokens a second** in total; **batching** (serving several requests together) triples that to 2,100, at the cost of about 50 ms extra wait.
- **Answers per second per GPU = tokens per second ÷ tokens per answer.**
- Each GPU costs **$2 an hour** (example price), busy or idle: GPUs × 24 × $2 a day.

The trade-off: an API costs per token and scales to zero; GPUs cost per hour whether used or not. At steady, high traffic GPUs are often much cheaper; at low or spiky traffic, the API is. You also take on running the model: updates, scaling, failures and quality checks.

## Speech, images and documents

**Kind of model** on the LLM API block labels it as vision, speech to text, text to speech or image generation. The design patterns are the ones you know:

- **Long or heavy work** (transcribing an hour of audio, reading a 20-page PDF) goes through a **queue**, with progress shown to the user.
- **Structured output:** ask for a fixed JSON format, check it, and send results that fail checks or have low confidence to a **review queue** for a person.
- **Audio and images are large input:** an hour of audio can be 60,000 tokens. Work out the cost before choosing the model.

## Common mistakes

- Sending 10 retrieved chunks "to be safe": more tokens, more cost, often worse answers.
- A semantic cache on personal or time-sensitive questions.
- A fallback provider whose rate limit can't take all the traffic.
- Agents with no step limit, every tool, and no approval for risky actions.
- Sending the whole conversation history on every message.
- Releasing prompt changes to everyone at once, with no evaluation and no version in the logs.
- Comparing GPU cost with API cost at peak traffic instead of over a whole day.
