# Classify a million tickets overnight: model answer

## 1. Clarify the problem and scope

**What we are designing:** a nightly job that re-labels about a million old support tickets with the latest categories, reliably and at the lowest price, while support agents keep looking tickets up during the day.

**Users and main use cases**

- Every night, the job labels all tickets with the current category list.
- In the morning, agents and reports see the new labels.

**Facts from the question**

- About a million tickets over 8 hours, about 35 a second.
- Nobody waits for any single answer.
- Today one worker calls the model directly at full price, and one bad ticket stops the run.
- Agents look up tickets during the day: 50 lookups a second at peak.

**Assumptions**

- Each call sends 300 input tokens and gets 20 back *(from the starter design)*.
- The provider's batch mode answers within a few hours at half price *(from the task)*.

**Out of scope:** changing the categories, labeling new tickets as they arrive (a separate, real-time path).

## 2. Define requirements

**Functional requirements**

1. Label every ticket each night and save the label.
2. Set aside tickets that fail, without stopping the rest.
3. Report in the morning how many were labeled and how many failed.

**Non-functional requirements**

- **Scale:** about 1,000,000 tickets a night (35 a second over 8 hours) *(from the question)*; 50 ticket lookups a second for agents *(from the question)*.
- **Latency:** lookups within 200 ms at p99 *(from the question)*; the run finishes before 8 a.m. *(assumption)*.
- **Cost:** $250 a night or less *(from the question)*.
- **Reliability:** a restarted run doesn't redo finished tickets *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Tickets per night | 35/s × 86,400 s × 0.33 (8 of 24 hours) | 997,920 | About a million. |
| Cost per call | (300 × $1 + 20 × $4) ÷ 1M | $0.00038 | |
| Cost at full price | 997,920 × $0.00038 | $379.21 | Over the $250 budget. |
| Cost in batch mode | × 0.5 | $189.60 | Within budget. |
| Workers | 35 ÷ 50 jobs/s | 70% busy | One worker keeps up. |
| Model load | 35 ÷ 100 | 35% | |
| Agent lookup | 20 (app) + 10 (database) | 30 ms | Unaffected by the night run. |

Prices and the batch discount are example numbers. Latency is the canvas's p99 estimate.

**What this tells us:** batch mode alone brings the run under budget; a queue with a dead-letter queue makes it reliable.

## 4. Identify the main flows

1. **Start (scheduler, 22:00).** The scheduler starts the run. It reads ticket IDs in pages and puts one job per ticket (or per 100 tickets) on the queue, tagged with the run ID.
2. **Label.** Workers take jobs, send them to the model in batch mode, and when results come back, write `category` and `labelled_in_run` to each ticket.
3. **Failures.** A job that fails 3 times (with backoff) goes to the dead-letter queue.
4. **Morning report.** At 07:00 a check counts labeled tickets and dead letters for the run and posts a summary.

**Edge cases**

- **The run restarts after a crash:** jobs for tickets already labeled in this run are skipped (the worker checks `labelled_in_run`).
- **A ticket is too long:** truncated to the first 300 tokens' worth of text.
- **The batch isn't back by morning:** yesterday's labels stay, and the report flags the delay.
- **Invalid category returned:** counted as a failure and retried; after 3 failures it goes to the dead-letter queue.

## 5. Define APIs or system interfaces

**Queue message:** `{ "runId": "2026-12-11", "ticketIds": ["t_1", …, "t_100"] }`.

**Batch request to the provider:** a file of requests, each `{ id, prompt, max_tokens: 20 }`. The result file maps each id to a category.

**Agent API (unchanged):** `GET /api/tickets/{id}` → ticket with `category`.

**Report:** `GET /internal/label-runs/2026-12-11` → `{ labeled: 997210, failed: 710, finishedAt: "06:12" }`.

## 6. Define the data model

| Table | Fields | Notes |
| --- | --- | --- |
| `tickets` | … `category`, `labelled_in_run` | Index on `labelled_in_run` for the report and restarts. |
| `label_runs` | `run_id`, `started_at`, `finished_at`, `labeled`, `failed` | One row per night. |

## 7. Draw the high-level design

{{diagram}}

**Night path:** Scheduler → Label jobs queue (dead-letter queue on) → Worker → LLM API (batch mode) → Worker writes labels to the SQL database.

**Day path:** Client → App server → SQL database (30 ms).

## 8. Deep-dive into the hardest parts

**Why batch mode fits**

Batch APIs accept a large set of requests and return results within hours at a discount, because the provider can run them when it has spare capacity. That's perfect when nobody is waiting, and useless for a chat box. The run has 8 hours; batches usually finish well within that *(assumption)*.

- **Alternative:** a smaller model at full price. It might be even cheaper, but needs testing on our categories (see "Pick a model size"). Batch mode needs no quality change.

**Not letting one ticket stop a million**

Today a single exception ends the run. With a queue, each job succeeds or fails on its own. Retries with backoff handle blips, and the dead-letter queue holds the few that always fail (strange encodings, huge tickets) for a person to look at. The run always reaches the end.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Batch mode:** half price, but results arrive in hours, not seconds; fine overnight.
- **Queue and dead-letter queue:** more moving parts, in exchange for a run that always finishes.
- **Jobs of 100 tickets:** fewer messages; a failure retries 100 tickets, which is acceptable.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Bad ticket | Nothing; it keeps yesterday's label | Dead-letter queue |
| Worker crashes | Nothing | Job redelivered; skip already-labeled tickets |
| Provider slow | Run finishes late; report says so | Labels stay valid until replaced |
| Database busy at night | Slower run | Night traffic is low; writes are small |

**Security, privacy and abuse protections:** tickets contain customer data; batch files go only to the provider over HTTPS, and the provider must not keep or train on them; the API key is in a secrets manager.

## 10. Cover operations and validate the design

**What to watch:** jobs queued vs. done, dead-letter count, batch status, cost per run, finish time.

**Alerts:** run not finished by 07:00; dead letters above 0.5% of tickets; cost per run above $250.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Label every ticket nightly | Scheduler → queue → worker → model |
| Failures set aside | Retries, then dead-letter queue |
| Morning report | `label_runs` summary |
| ~1M tickets in 8 hours | Worker 70%, model 35% |
| Lookups ≤ 200 ms | Canvas estimate 30 ms |
| ≤ $250 a night | Canvas estimate $189.60 |
| Restart-safe | Skips tickets labeled in this run |

**Summary:** a scheduled run through a queue with a dead-letter queue, using batch pricing, labels a million tickets a night for under $190 and never stops on one bad ticket.

**Limitations:** labels are up to a day old; single app server and database.

**If requirements grow:** a smaller model on top of batch pricing; label only tickets that changed; a real-time path for new tickets.
