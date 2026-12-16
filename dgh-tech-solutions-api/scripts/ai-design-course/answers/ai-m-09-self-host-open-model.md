# Serve an open model on your own GPUs: model answer

## 1. Clarify the problem and scope

**What we are designing:** a self-hosted model service for a writing tool, replacing a hosted API to cut cost, with enough GPUs for peak traffic.

**Users and main use cases**

- A writer asks the tool to rewrite or continue text and sees the answer stream in.
- The operations team scales GPUs and updates the model.

**Facts from the question**

- 100 requests a second at peak, averaging 50% over the day; 300-token answers.
- An open model tested as good enough.
- GPUs cost $2 an hour each (example price); one GPU writes about 2,100 tokens a second with batching.
- First words within 1 s; budget $1,000 a day.

**Assumptions**

- GPUs are rented by the hour; we keep a fixed fleet sized for peak at first *(assumption)*.
- The model fits on one GPU *(assumption)*.

**Out of scope:** fine-tuning the model; training.

## 2. Define requirements

**Functional requirements**

1. Serve the open model with streaming answers up to 300 tokens.
2. Replace the hosted API.

**Non-functional requirements**

- **Scale:** 100 requests per second at peak *(from the question)*.
- **Latency:** first words within 1 s *(from the question)*.
- **Cost:** $1,000 a day *(from the question)*.
- **Headroom:** GPUs 80% busy or less at peak.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Answers per GPU | 2,100 tokens/s ÷ 300 tokens | 7 per second | With batching (700 × 3). |
| GPUs at 100% | 100 ÷ 7 | 14.3 | |
| GPUs at ≤ 80% | 100 ÷ (7 × 0.8) | 17.9 → 18 | 79% busy. |
| GPU cost | 18 × 24 × $2 | $864 a day | Paid busy or idle. |
| API cost | 100 × 86,400 × 0.5 × (500 × $1 + 300 × $4) ÷ 1M | $7,344 a day | What we pay today. |
| First words | 2 + 20 + 200 + 50 (batching) | 272 ms | Faster than the API's 500 ms. |
| Without batching | 100 ÷ (700 ÷ 300 × 0.8) | 54 GPUs, $2,592 a day | Why batching matters. |

GPU speed, prices and latency are the course's example numbers.

**What this tells us:** at steady, high traffic, GPUs are 8.5× cheaper than the API. Batching cuts the fleet by two-thirds.

## 4. Identify the main flows

1. **Request.** App server → GPU model server. The server adds the request to the current batch, generates tokens for all requests in the batch together, and streams each answer back.
2. **Scale.** The operations team watches GPU utilisation; at more than 80% for 10 minutes, add GPUs.
3. **Model update.** A new model version is deployed to a few GPUs first, compared, then rolled out.

**Edge cases**

- **A GPU fails:** the load balancer stops sending it requests; the other 17 run at 84% until a replacement starts.
- **A very long input:** capped; long inputs slow the whole batch.
- **Traffic above plan:** requests queue in the server briefly; beyond a limit, return `429` with retry.

## 5. Define APIs or system interfaces

The app's public API is unchanged. Internally:

```http
POST /v1/generate
{ "prompt": "…", "maxTokens": 300, "stream": true }
200 OK (streamed tokens)
```

Health: `GET /health` per GPU server; metrics: tokens per second, batch size, queue length.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Model files (object storage) | model weights per version | Loaded at GPU start-up. |
| Monitoring | GPU utilisation, tokens/s, latency per version | For scaling and comparisons. |

No user data is stored by the model servers.

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → App server → GPU model server (18 GPUs, batching). 272 ms to first words.

## 8. Deep-dive into the hardest parts

**Why batching raises throughput**

Generating a token means reading all the model's weights from GPU memory. Reading them once for 8 requests at a time costs about the same as for one, so total tokens per second rise several times. The cost: each request waits a little for the batch (about 50 ms here) and each answer streams a bit more slowly.

**Busy or idle: the cost curve**

The API costs per token: at night, when traffic drops, cost drops. GPUs cost per hour regardless. Our 18 GPUs cost $864 every day even if traffic halves. Options:

- **Scale down at night:** turn GPUs off when traffic is low (if the provider allows hourly rental). Could save a third.
- **Keep the API as overflow:** run GPUs for the steady base and send peaks to the API.

**When is the API cheaper?** GPU cost is fixed at $864. The API costs $0.0017 per request; at about 508,000 requests a day (≈ 6 a second on average), they're equal. Below that, the API wins.

**What you take on:** model updates, GPU failures, scaling, security patches and quality monitoring, which the provider did for you before.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Cost** $864 vs $7,344 a day, for running the service yourself.
- **Batching:** 3× throughput for 50 ms more wait.
- **Fixed fleet:** simple, wasteful at night.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| One GPU fails | Nothing; others at 84% | 18 copies, health checks |
| Several GPUs fail | Slower answers or `429` | Fallback to the hosted API *(next step)* |
| Bad model update | Worse answers on a few GPUs | Gradual rollout and comparison |

**Single points of failure:** none among GPUs; the app server is one instance at 10% busy, and should get a second copy for availability.

**Security, privacy and abuse protections:** text never leaves our infrastructure, which may matter to customers; GPU servers accept requests only from app servers; input length is capped.

## 10. Cover operations and validate the design

**What to watch:** GPU utilisation, tokens per second, first-token p99, batch size, cost per day, quality scores per model version.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| 100 requests/s | 18 GPUs × 7 = 126/s capacity, 79% busy |
| First words within 1 s | 272 ms |
| $1,000 a day | $864 |

**Summary:** 18 rented GPUs with batching serve the open model at 79% busy for $864 a day, 8.5× cheaper than the API at this traffic.

**Limitations:** fixed cost even at low traffic; operating the model is now our job.

**If requirements grow:** scale GPUs with traffic; use the hosted API as overflow and fallback.
