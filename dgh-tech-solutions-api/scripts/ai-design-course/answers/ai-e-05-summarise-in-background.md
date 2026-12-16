# Summarize uploads in the background: model answer

## 1. Clarify the problem and scope

**What we are designing:** a contracts app that stores each uploaded contract and produces a short summary with a model, without making the upload wait for it.

**Users and main use cases**

- A user uploads a contract and goes on working.
- Within a minute, they get a notification and read the summary.

**Facts from the question**

- About 3,000 input tokens per contract and a 300-token summary.
- Today the upload waits for the model and takes over 6 seconds.
- A summary within a minute is fine.

**Assumptions**

- Contracts are PDFs under 20 MB; text is extracted before summarizing *(assumption)*.
- Users are notified in the app (and by email if they've left) *(assumption)*.

**Out of scope:** extracting clauses, comparing contracts, editing summaries.

## 2. Define requirements

**Functional requirements**

1. Store each uploaded contract safely.
2. Produce a summary for each contract and save it.
3. Tell the user when the summary is ready.

**Non-functional requirements**

- **Scale:** 20 uploads per second at peak; over a day, uploads average 20% of the peak *(from the question)*.
- **Latency:** the upload answers within 300 ms at p99 *(from the question)*; the summary is ready within a minute *(from the question)*.
- **Cost:** $2,000 a day or less on the model *(from the question)*.
- **Reliability:** every contract gets a summary, or a clear "couldn't summarize" status; none are silently lost *(assumption)*.
- **Privacy:** contracts are confidential; the provider must not train on them *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Summary time | 500 ms + 300 tokens ÷ 50/s | 6.5 s | Too long to wait for in an upload. |
| Upload today | 2 + 20 + 50 (storage) + 6,500 + 10 | 6,582 ms | |
| Upload with a queue | 2 + 20 + 50 + 5 (queue) + 10 (database) | 87 ms | Under 300 ms. |
| Workers needed | 20 jobs/s ÷ 10 jobs/s each | 2, we run 4 | 50% busy; the backlog shrinks after a burst. |
| Calls per day | 20 × 86,400 × 0.2 | 345,600 | |
| Cost per call | (3,000 × $1 + 300 × $4) ÷ 1M | $0.0042 | Input is 71%: contracts are long. |
| Cost per day | 345,600 × $0.0042 | $1,451.52 | Under $2,000. |
| Model load | 20 ÷ 50 | 40% | |

A worker here handles 10 jobs a second because it waits on many model calls at once (each takes 6.5 s, so about 65 are in flight per worker). The capacities, times and prices are the canvas's example numbers.

**What this tells us:** the work isn't heavy for our servers; it's slow. Moving it behind a queue removes the wait without changing cost.

## 4. Identify the main flows

1. **Upload.** The app server stores the file in object storage, inserts a `contracts` row with status `processing`, puts a job `{contractId}` on the queue, and returns `202 Accepted`.
2. **Summarize.** A worker takes the job, loads the extracted text, calls the model (30-second timeout, 2 retries with backoff), saves the summary and sets status `ready`, then notifies the user.
3. **Read the summary.** The page polls or receives a push, then shows the summary from the database.

**Edge cases**

- **The model fails for one contract:** after the retries, the job goes to the dead-letter queue and the status becomes `failed`, with a "Retry" button.
- **The model is down for 10 minutes:** jobs wait in the queue (kept for 24 hours) and are processed when it's back.
- **A job is delivered twice** (a worker crashed after the model call): the worker checks the status first and skips contracts already `ready`, so we don't pay twice.
- **Very long contract:** over the model's input limit, it is split into parts, summarized in parts, then combined *(assumption)*.

## 5. Define APIs or system interfaces

```http
POST /api/contracts            (multipart file upload)
202 Accepted
{ "contractId": "k_5521", "status": "processing" }

GET /api/contracts/k_5521
200 OK
{ "contractId": "k_5521", "status": "ready", "summary": "This is a 2-year supply agreement…" }
```

Errors: `400` wrong file type, `413` too large, `429` too many uploads.

**Queue message:** `{ "contractId": "k_5521", "attempt": 1 }`. **Event:** `contract.summarized { contractId, userId }` to trigger the notification.

## 6. Define the data model

| Table | Fields | Notes |
| --- | --- | --- |
| `contracts` | `id`, `owner_id`, `file_key`, `status` (processing, ready, failed), `summary`, `input_tokens`, `output_tokens`, `created_at`, `summarised_at` | Index on (`owner_id`, `created_at`). |

The file lives in object storage under `file_key`; the database holds the metadata and summary. About 345,600 contracts a day: at roughly 2 KB per row, about 0.7 GB a day in the database.

## 7. Draw the high-level design

{{diagram}}

**Upload path (what the user waits for):** Client → Load balancer → App server → Object storage, database, queue. 87 ms.

**Background path:** Queue → Workers (4) → LLM API → workers save the summary in the database.

## 8. Deep-dive into the hardest parts

**Making background work reliable**

- **At-least-once delivery:** queues may deliver a job twice. The status check makes the worker idempotent: a second run sees `ready` and stops.
- **Retries:** 2 retries with backoff handle a blip; the dead-letter queue handles contracts that always fail (corrupt text, too long), so they don't block the rest.
- **Alternative:** the app server starts the model call and doesn't wait ("fire and forget"). If that server restarts, the work is lost. A queue keeps it safe.

**Telling the user**

- **Chosen:** in-app notification through a push event, with email as a fallback.
- **Alternative:** the page polls every few seconds. Simpler, and fine as a backup.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Asynchronous summary:** fast uploads, but the summary isn't there immediately, so the page needs a "processing" state.
- **Queue and workers:** more parts to run, in exchange for no lost work and smooth handling of bursts.
- **Cost:** unchanged by the design; to lower it, send only the relevant sections or use a smaller model.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Model slow or down | Summary later than usual | Jobs wait in the queue; retries with backoff |
| One bad contract | "Couldn't summarize" with Retry | Dead-letter queue |
| Worker crashes mid-job | Nothing | Job redelivered; idempotent status check |
| Database down | Uploads fail | Single point of failure; add a replica with failover next |

**Security, privacy and abuse protections:** files are private in object storage, fetched only by the owner; the provider's terms must exclude training on our data and limit retention; the API key is in a secrets manager; per-user upload limits.

## 10. Cover operations and validate the design

**What to watch:** queue depth and age of the oldest job (the "within a minute" promise), worker utilisation, model errors and retries, dead-letter count, cost per day, upload p99.

**Alerts:** oldest job older than 60 seconds; dead-letter queue growing; model 429s.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Store contracts | Object storage + `contracts` row |
| Summaries saved | Workers call the model and write to the database |
| User notified | Event after saving |
| Upload ≤ 300 ms | Canvas estimate 87 ms |
| Summary within a minute | 6.5 s per job; workers 50% busy so no backlog |
| ≤ $2,000 a day | Canvas estimate $1,451.52 |
| Nothing lost | Queue, retries, dead-letter queue, idempotent workers |

**Summary:** a queue between the upload and the model turns a 6.5-second upload into an 87 ms one, with the summary a few seconds later.

**Limitations:** single database; no priority for urgent contracts.

**If requirements grow:** more workers and a higher rate limit; database replica with failover; batch mode for bulk imports nobody is waiting for.
