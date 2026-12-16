## Level overview

The Advanced level is about AI systems at the size and stakes interviewers ask about for senior roles: an assistant for millions of users, retrieval over billions of documents, real-time scoring in milliseconds, voice, image generation, agents on a shared platform, and the operations around them: safe releases, feedback loops, cost attribution and a company-wide gateway.

Most questions combine several Medium ideas, and the hard part is the trade-offs: quality against cost, latency against throughput, safety against speed. In your write-ups, name the trade-off, put numbers on both sides, and say what you'd watch to know you chose well.

## What you will learn

- Routing between large and small models to cut cost at scale
- Permission-aware retrieval for many customers
- Real-time scoring with features and models in tens of milliseconds
- Training, registering, evaluating and releasing models safely
- Defences that hold when an agent is fooled
- Serving in several regions, and data residency
- Latency budgets for code completion and voice
- Long-running and GPU-heavy jobs: images and research agents
- Observability, cost attribution and a company-wide gateway
- Retrieval at billions of vectors

## Cost at scale: route by difficulty

At thousands of messages a second, a large model can cost hundreds of thousands of dollars a day. The biggest lever is to stop sending every message to it:

- **Route by difficulty.** A small, fast **router** (or simple rules) sends easy messages ("thanks", "make it shorter") to a small model and the rest to a large one. If half go to a model that costs a tenth, the bill falls by about 45%.
- **Shorter inputs.** History summaries, fewer retrieved chunks, shorter instructions.
- **Caching** where answers aren't personal.
- **Batch mode** for anything nobody is waiting for.

In the canvas, a **Model gateway** with **Split evenly** routing models a router that sends half the traffic to each model. Measure routing quality on an evaluation set: a router that sends hard questions to the small model saves money and loses users.

## Permissions in retrieval

When many customers (tenants) share one index, every chunk carries its **tenant** and the **groups** allowed to read it. The search must filter by them **inside** the search (the Vector database's **Filters by metadata**), not afterwards:

- **Filtering afterwards is unsafe**: the forbidden chunks were already retrieved, and a bug or a log can leak them.
- **It's also less useful**: search returns the top 20, the filter removes 18, and the model gets 2 chunks.

Permission changes must reach the index quickly (through the same ingestion queue), and caches must be keyed per tenant, never shared across tenants.

## Real-time scoring

Fraud checks, ad ranking and recommendations need a model's answer in tens of milliseconds. The pattern:

- **Online features** from a **Feature store** (2 ms), kept fresh by workers reading an event queue.
- **A model server sized for peak**, often without batching, because batching's wait (50 ms here) doesn't fit the budget.
- **A timeout with a safe default** (approve small payments, show a generic ad) when scoring is slow.

The classic bug is **training/serving skew**: features computed one way for training and another way online. Compute them once, in one place, and log what was served for training.

## Releasing models safely

The release machinery for models (MLOps):

- A **Training pipeline** reads a fixed **snapshot** of data from Object storage, so every model can be reproduced.
- Every model goes into a **Model registry** with its code version, data snapshot, settings and scores.
- An **Evaluation pipeline** scores it offline and blocks it if it's worse.
- Release in **shadow** (runs on real requests, nobody sees it) or **canary** (a small share sees it), compare, then everyone.
- **Rollback** means pointing the registry at the previous version: servers must load models from it, not from files copied by hand.

**Feedback loops** feed this: user edits, thumbs and corrections are stored as training data, a sample is labeled by people, and the next model is trained on it. Watch for bias: a model only learns about what it showed people.

## Agents on a shared platform

When many teams build agents, assume some agent will be fooled by injected instructions in a web page or document. Defences must not depend on the model behaving:

- **Least privilege:** only the tools the task needs, running with the user's permissions.
- **Sandboxes:** code runs in a separate, isolated environment with no network access to internal systems and a time limit.
- **Approval** for actions with side effects (payments, emails, deletions).
- **Checks on tool results** before they reach the model, and on outputs before they reach users or tools.
- **Step limits, quotas and logs** for every model call, through a gateway.

**Long-running agents** (minutes or hours) are background jobs: queue them, save **checkpoints** so a restart resumes rather than repeats, and cap cost per task with a step limit.

## Several regions

Serving from two or more regions cuts the ocean crossing (80–100 ms each way) and is often required by **data residency** rules: European customers' text must stay in Europe. Each region gets its own load balancer, app servers and models; users are routed by account home region or nearest region.

Failing over between regions conflicts with residency: European traffic may only fail over to another European region. Decide that per customer, before the outage.

## Latency budgets

Some products have hard limits from human perception:

- **Code completion:** suggestions after about 250 ms are useless because the developer has typed on. Small models, short outputs, no batching wait, caching and cancelling stale requests.
- **Voice:** a reply should start within about a second of the caller finishing. **Stream every stage** (speech to text, the answer, text to speech) so each starts as soon as the previous one produces its first piece; keep calls on open connections (a **Realtime gateway**); stop speaking when the caller interrupts.

Write the budget as a sum of stages and check each one. That's what the Analysis tab does.

## GPU-heavy jobs

Image and video generation take seconds of GPU per item. Never run them inside a web request:

- Queue jobs and show progress (polling or pushed updates).
- Size GPUs: **items per second × GPU-seconds per item ÷ 80%**.
- Check **prompts before** and **outputs after** generation.
- GPUs cost money idle: scale down at night, cap queue length, and give each user a quota.

## Observability and cost attribution

Every model call should be traceable: **who** (customer, team, feature), **what** (model, prompt version), **how much** (tokens, cost) and **how long** (each stage). A gateway that all calls go through is the simplest way to guarantee it. Usage events flow through a queue into a store finance can query; dashboards show cost per customer and feature, and alerts fire on sudden changes.

A **company-wide gateway** adds governance: one place for provider keys, quotas per team, removing personal data before it leaves, audit logs, and failover between providers.

## Retrieval at billions

At billions of vectors:

- **Shards** from size (100 million per shard here), **copies** from query rate and availability.
- Every query searches every shard, so the slowest shard sets latency. Keep shards balanced and replicate hot ones.
- **Compress** vectors (fewer dimensions, quantization) to fit memory, and rerank the top results to win back accuracy.
- **Re-index without downtime:** build a new index alongside, compare quality, switch reads, then delete the old one.

## Common mistakes

- Sending every message to the largest model.
- Filtering retrieval results after the search.
- Batching in a latency budget too small for its wait.
- Copying model files onto servers by hand, with no registry or rollback.
- Relying on the model's instructions as the only defense for agents.
- One region for users who need their data kept elsewhere.
- Not streaming every stage of a voice pipeline.
- Generating images inside the web request.
- Model calls scattered through the code, so cost can't be attributed.
