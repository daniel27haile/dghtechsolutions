# A job scheduling system: model answer

## 1. Clarify the problem and scope

**What we are designing:** a service where customers schedule jobs ("run this report at 06:00 every day"). 200 jobs fall due every second. Today jobs run on the web servers, and failures vanish without a trace.

**Users and main use cases**

- Customers create, edit and pause schedules.
- Jobs run at their time; customers see each run's result.

**Facts from the question:** 300 reads/s, 50 writes/s, 200 jobs due/s, p99 of 150 ms or less, each worker runs 50 jobs/s.

**Assumptions**

- Schedules use cron expressions in the customer's time zone *(assumption)*.
- A job may start up to a minute late *(assumption)*.
- Jobs are retried up to 3 times *(assumption)*.

**Out of scope:** job code isolation and sandboxing (important, but a separate design), and dependencies between jobs.

## 2. Define requirements

**Functional requirements**

1. Create, edit, pause and delete schedules.
2. Run each due job once, at about its time.
3. Retry failed runs; keep jobs that fail every retry in a dead-letter queue.
4. Record every run (start, end, result, error) and show the history.

**Non-functional requirements**

- **Scale:** 300 reads/s, 50 writes/s, 200 jobs/s *(from the question)*.
- **Latency:** p99 of 150 ms or less for the API *(from the question)*.
- **Isolation:** jobs never run on the web servers *(from the question)*.
- **Once per occurrence:** two scheduler instances must not both start the same occurrence *(from the question)*.
- **Visibility:** no failure vanishes; every run is recorded *(from the question)*.
- **Durability:** schedules and run history are stored in the database *(assumption)*.
- **Security:** customers see and manage only their own jobs *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Runs per day | 200 × 86,400 | ≈ 17 million | Run history grows fast: keep 90 days, partition by day. |
| Workers | 200 ÷ (5 × 50) | 80% | Five workers drain 250/s. |
| Queue | 200 ÷ 5,000 | 4% | One partition. |
| Scheduler | 200 ÷ 10,000 | 2% | One managed scheduler. |
| Database | 300 ÷ 3,000 + (50 + 200 run records) ÷ 1,000 | 10% + 25% = 35% | One database. |
| App servers | 350 ÷ 2,000 | 17.5% | Two instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| API read or write | 2 + 20 + 10 | 32 ms, under 150 ms |

**What this tells us:** 200 runs a second (about 17 million a day) is easy for a database at 35% and a queue at 4%. The real problems are not volume but correctness: a job must run exactly once per occurrence even with two schedulers, a failure must be recorded and retried, and the work must leave the web servers. The workers are the busiest part at 80%.

## 4. Identify the main flows

1. **Create a schedule.** The app saves the job and computes its next run time.
2. **Run time arrives.** The scheduler finds due jobs, claims each one by moving its next run time forward in the same update, and queues a run.
3. **Execute.** A worker takes the run, records start, runs the job, and records the result.
4. **Failure.** Failed runs are retried with backoff; after the last retry, the run goes to the dead-letter queue.
5. **History.** Customers view each job's runs.

**Edge cases**

- **Two scheduler copies:** the atomic claim means each due run is queued once.
- **Worker crash mid-run:** the run is redelivered; jobs should be idempotent, and the run id is passed to them.
- **Scheduler was down for 10 minutes:** missed runs are run once on recovery (catch-up), not ten times.
- **Daylight saving time:** schedules are stored with a time zone and computed in it.

## 5. Define APIs or system interfaces

```
POST  /jobs { name, cron: "0 6 * * *", timezone: "Europe/Berlin", task: { type: "report", params } }
      → 201 { jobId, nextRunAt }        400 invalid cron
PATCH /jobs/{id} { paused: true }       → 200
GET   /jobs/{id}/runs?cursor=…          → 200 { runs: [ { runId, scheduledFor, startedAt, finishedAt, status, error } ] }
POST  /jobs/{id}/runs                   → 202 (run now)
```

`404` for unknown jobs and `403` for other customers' jobs.

**Queue message:** `{ "runId": 88121, "jobId": 501, "scheduledFor": "2026-12-11T05:00:00Z", "attempt": 1 }`.

## 6. Define the data model

```
jobs(id PK, customer_id, name, cron, timezone, task jsonb, paused bool, next_run_at, updated_at)
INDEX jobs_due ON jobs (next_run_at) WHERE paused = false

job_runs(
  id            bigint PRIMARY KEY,
  job_id        bigint NOT NULL,
  scheduled_for timestamp NOT NULL,
  status        text NOT NULL,          -- queued | running | succeeded | failed | dead
  attempt       int NOT NULL,
  started_at, finished_at, error text,
  UNIQUE (job_id, scheduled_for)         -- one run per occurrence
) PARTITION BY RANGE (scheduled_for)
INDEX ON job_runs (job_id, scheduled_for DESC)
```

**Access patterns**

- Due jobs: `jobs WHERE next_run_at <= now() AND paused = false` using the partial index `jobs_due`.
- Claim an occurrence: in one transaction, `INSERT INTO job_runs (job_id, scheduled_for)` (unique on the pair) and advance `jobs.next_run_at`.
- Worker: `UPDATE job_runs SET status = 'running', started_at`, then `succeeded` or `failed` with the error.
- History: `job_runs WHERE job_id = ? ORDER BY scheduled_for DESC`, 50 at a time.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** the API to create, pause and edit jobs and read run history.
- **Scheduler:** finds due jobs every few seconds, records the occurrence and enqueues it.
- **Queue (with a dead-letter queue):** holds runs until a worker is free; runs that fail 3 times go to the dead-letter queue.
- **Workers × 5:** execute the task and record the result.
- **SQL database:** jobs, their next run time and every run with its status.

- **API:** Client → Load balancer → App servers → Database (manage jobs, read history).
- **Execution:** **Scheduler** → **Queue** (with a dead-letter queue) → **Workers** → Database (record each run).

**Flow**

1. Every few seconds the scheduler finds jobs with `next_run_at <= now()`.
2. For each, it inserts `job_runs(job_id, scheduled_for)` and advances `next_run_at` to the next cron time, in one transaction, then enqueues the run.
3. A worker marks the run `running`, executes the task, and records `succeeded` or `failed` with the error.
4. Failures are retried with backoff (1, 5, 15 minutes); after 3 attempts the message goes to the **dead-letter queue** and the run is marked `dead`, and the customer is notified.

## 8. Deep-dive into the hardest parts

**Two scheduler instances wake up together.** We want two schedulers for availability, but both may see the same due job. Defences:

- **Unique occurrence:** `UNIQUE (job_id, scheduled_for)` on `job_runs`. Only one instance's insert succeeds; the other gets a conflict and skips. This is the guarantee, because the database enforces it however the instances race.
- **Claiming rows:** `SELECT … FROM jobs WHERE next_run_at <= now() FOR UPDATE SKIP LOCKED LIMIT 500` lets instances share the work without waiting on each other's rows.
- **Leader election** (only one active scheduler) is an alternative, but the unique constraint is still needed as a safety net during failovers.

Delivery from queue to worker is at-least-once, so a worker checks the run's status before starting and uses a conditional update (`WHERE status = 'queued'`). A run that crashed mid-way may run again; job tasks should be safe to repeat (idempotent) or record progress.

**How users see history.** Every run has a row with status, timestamps and error, read with the `(job_id, scheduled_for DESC)` index. The UI shows a timeline (green/red), the last error, and a "run now" button. Dead-lettered runs are highlighted, so failures are visible instead of vanishing.

**Alternative considered:** a cron daemon on one machine. It is simple, but that machine is a single point of failure, there is no record of runs, and a crash during a run loses it silently, which is exactly today's problem.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Polling scheduler (every few seconds):** simple and robust, with up to a few seconds of delay; fine for the "within a minute" assumption.
- **At-least-once execution:** no lost runs, but tasks must tolerate rare repeats.
- **Run history in SQL:** easy queries; large volume, so partition by day and drop old partitions.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Scheduler down | Runs start late | Second instance; missed occurrences are found by `next_run_at <= now()` and run late (or skipped, if the customer prefers). |
| Worker crash mid-run | Run retried | Message redelivered; status check. |
| Task keeps failing | Run marked `dead`; customer notified | DLQ; fix and "run now". |
| Database down | API and scheduling stop | Single point of failure (no availability target); next step: replica with failover. |
| Spike (many jobs at 06:00:00) | Some start a few seconds late | Queue absorbs it; workers drain at 250/s. |

**Availability:** the question sets no availability target. Two scheduler instances can run, because the unique `(job_id, scheduled_for)` makes a double claim harmless. The database is the single point of failure: while it is down the API and scheduling stop. Next step: a replica with failover.

**Security, privacy and abuse protections**

- **Customers manage only their own jobs;** jobs run with the customer's limited permissions.
- **Run limits** (duration, frequency) per customer to stop abuse.
- **Secrets used by jobs** live in a secret store, not in the job definition.

## 10. Cover operations and validate the design

**What to watch**

- Start delay (`started_at − scheduled_for`; alert above 60 s).
- Queue depth and worker utilisation.
- Run failure rate per task type, and dead-letter queue size.
- Duplicate-occurrence conflicts.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Manage schedules | Jobs API with cron and time zone. |
| Run each occurrence once | `UNIQUE (job_id, scheduled_for)` + conditional status updates. |
| Retries and DLQ | Backoff retries; DLQ after 3. |
| Record and show history | `job_runs` rows; history endpoint and timeline. |
| Not on web servers | Scheduler → queue → workers. |
| 200 jobs/s | Workers 80%, queue 4%, DB 35%. |
| p99 ≤ 150 ms | Canvas estimate: about 32 ms. |

**Summary:** the scheduler claims due occurrences with a unique constraint and enqueues them; workers run them and record every result; repeated failures go to a dead-letter queue and are shown to the customer.

**Next improvement:** sandboxed job execution, a database replica with failover, and spreading popular times (06:00) with a small random delay.

**Limitations:** scheduling accuracy is about a second; very long jobs hold a worker.

**If requirements grow:** partition schedules across scheduler shards and add workers per job type.
