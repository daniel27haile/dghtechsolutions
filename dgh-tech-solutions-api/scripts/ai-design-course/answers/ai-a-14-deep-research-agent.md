# A research agent that runs for minutes: model answer

## 1. Clarify the problem and scope

**What we are designing:** a research agent that takes a question, searches the web, reads pages and writes a cited report over several minutes, as a resumable background job with a hard cost limit.

**Users and main use cases**

- A user submits a question and follows progress ("Reading 12 sources…").
- The report arrives with citations; the user can cancel at any time.

**Facts from the question**

- 50 model steps per task over several minutes.
- 2 new tasks a second at peak, averaging 30%.
- Today: tasks run inside the web request; restarts start tasks over and pay twice.
- Budget $35,000 a day.

**Assumptions**

- 8,000 input and 1,000 output tokens per step (pages read and notes) *(the question's numbers)*.
- Tools: web search and a page reader *(assumption)*.

**Out of scope:** paywalled sources; sharing reports.

## 2. Define requirements

**Functional requirements**

1. Accept a task and return at once.
2. Run the agent in the background with a step limit.
3. Save progress so a restarted task resumes.
4. Produce a report where every claim cites a source that was read.

**Non-functional requirements**

- **Scale:** 2 tasks per second *(from the question)*.
- **Latency:** submission answered within 300 ms *(from the question)*.
- **Cost:** $35,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Model calls | 2 × 50 | 100 a second | 67% of a 150 limit. |
| Calls per day | 100 × 86,400 × 0.3 | 2,592,000 | |
| Cost per call | (8,000 × $1 + 1,000 × $4) ÷ 1M | $0.012 | |
| Cost per day | | $31,104 | Under $35,000. |
| Cost per task | 50 × $0.012 | $0.60 | |
| Tasks running at once | 2 a second × ~5 minutes | ≈ 600 | Workers hold tasks, mostly waiting. |
| Submission | 2 + 20 + 5 + 10 | 37 ms | |

Prices are the course's example numbers.

**What this tells us:** each task is expensive ($0.60), so the step limit and checkpoints (never paying twice) matter more than speed.

## 4. Identify the main flows

1. **Submit.** The app server records the task (`queued`) and queues it. Returns the task ID.
2. **Run.** A worker takes the task and runs the agent: plan, search, read pages, take notes, repeat, up to 50 steps.
3. **Checkpoint.** After every step, the agent saves its state (plan, notes, sources read, step count) to object storage; the task record shows progress.
4. **Resume.** If a worker dies, the queue redelivers the task; the next worker loads the last checkpoint and continues from that step.
5. **Write.** The agent writes the report from its notes, citing source IDs; a check confirms every citation points to a source it read.

**Edge cases**

- **Step limit reached:** write the report from what's gathered and say what's missing.
- **User cancels:** the worker stops after the current step.
- **A source is unreachable:** retried, then skipped and noted.

## 5. Define APIs or system interfaces

```http
POST /api/research
{ "question": "Compare heat-pump subsidies in five countries" }
202 Accepted   { "taskId": "rt_4" }

GET /api/research/rt_4
200 OK  { "status": "running", "step": 23, "maxSteps": 50, "sources": 14 }

DELETE /api/research/rt_4   (cancel)
```

**Checkpoint:** `{ "taskId": "rt_4", "step": 23, "plan": […], "notes": […], "sources": [{ "id": "s_3", "url": "…", "quote": "…" }] }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Tasks DB | `tasks(id, user_id, question, status, step, cost_so_far, report_url)` | |
| Object storage | checkpoints, page copies, reports | Pages kept so citations can be checked. |
| Queue | research tasks | Dead-letter queue. |

## 7. Draw the high-level design

{{diagram}}

**Submission:** Client → Load balancer → App servers → Research tasks queue and Tasks DB. 37 ms.

**Background:** Workers → Agent orchestrator (50-step limit) → LLM API, Web search, Object storage (checkpoints).

## 8. Deep-dive into the hardest parts

**Resumable jobs**

A task is a loop of steps; saving after each step makes it resumable. The queue's redelivery restarts a task on another worker, which continues from the last checkpoint. At most one step is repeated, so a crash costs about $0.012, not $0.60.

**Honest citations**

The agent keeps a copy and an exact quote of every source it uses. The report must cite source IDs; a check verifies each cited quote appears in the stored page. Claims without a source are flagged or removed.

**Cost limits**

- 50 steps per task (hard limit).
- Input per step capped by summarizing notes as they grow.
- Daily per-user limits on tasks.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Background jobs:** results take minutes, never time out.
- **Step limit:** caps cost; some questions get a partial report.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Worker crash | Progress pauses, then continues | Checkpoints, redelivery |
| Model rate-limited | Slower progress | Retries with backoff |
| Web search down | Sources limited; noted in report | Retries, timeout |

**Single points of failure:** the tasks database (status only; tasks survive in the queue and checkpoints).

**Security, privacy and abuse protections:** web pages are untrusted input: the agent can only search and read, not send or buy; per-user limits; reports are private to the user.

## 10. Cover operations and validate the design

**What to watch:** cost per task, steps per task, tasks hitting the limit, resume count, citation check failures.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Submission within 300 ms | 37 ms |
| No paying twice after restarts | Checkpoints after every step |
| Cost limits | 50 steps, $0.60 a task |
| $35,000 a day | $31,104 |
| Honest citations | Stored quotes checked |

**Summary:** research tasks are queued, run by workers with a 50-step agent that checkpoints every step, and produce reports whose citations are checked against stored sources.

**Limitations:** reports take minutes; long tasks are cut at 50 steps.

**If requirements grow:** a small model for reading and note-taking steps; batch mode for tasks users schedule overnight.
