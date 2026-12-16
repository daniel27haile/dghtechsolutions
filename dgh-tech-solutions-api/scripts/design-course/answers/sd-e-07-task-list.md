# A task list with filters: model answer

## 1. Clarify the problem and scope

**What we are designing:** a team task app where people add tasks, mark them complete and mostly look at filtered lists such as "my open tasks".

**Users and main use cases**

- A team member views a filtered list (mine, open, newest first): the most common action.
- A team member adds a task, assigns it, or marks it complete.

**Facts from the question:** lists are viewed far more than tasks change: 4,500 reads/s and 300 writes/s.

**Assumptions**

- Filters are by assignee and status (open or done), sorted by creation date *(assumption)*.
- About 50 million tasks in total *(assumption)*, so scanning is not an option.

**Out of scope:** comments on tasks, attachments, notifications.

## 2. Define requirements

**Functional requirements**

1. Add a task (title, assignee).
2. Mark a task complete or reopen it.
3. List tasks filtered by assignee and status, newest first, paged.

**Non-functional requirements**

- **Scale:** 4,500 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Freshness:** a list may lag a change by a second or so, but your own change should show immediately *(assumption)*.
- **Availability:** no target in the question *(noted in section 9)*.
- **Durability:** a saved task is not lost if the primary fails *(assumption)*.
- **Security:** users see only their own lists *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers | 4,800 req/s ÷ 1,000 per instance | 4.8 → **6 instances at 80%** | 5 would run at 96% (too busy). |
| Reads on one database | 4,500 ÷ 3,000 | 150% | One copy can't serve all reads. |
| Reads with 2 replicas | 4,500 ÷ 3 copies | 1,500 per copy = 50% | The read load fits. |
| Primary total | 1,500 reads ÷ 3,000 + 300 writes ÷ 1,000 | 50% + 30% = **80%** | Fits; the primary also takes every write. |
| Without an index | 150 reads/s per copy | 4,500 ÷ 150 = 30 copies | Absurd: the index is essential. |
| Latency (p99 estimate) | LB 2 + app 20 + database 10 | 32 ms | Meets 100 ms. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** two things are needed, and neither alone is enough. Without the index, every list query scans the table and we would need about 30 database copies; with it, reads still total 150% of one database, so two read replicas share them. Six app servers carry 4,800 requests/s at 80%.

## 4. Identify the main flows

1. **Add a task.** The app server inserts the task (title, assignee, status open) on the database primary.
2. **Mark complete or reopen.** The app server updates the task's status on the primary.
3. **View "my open tasks".** The app server queries a read replica using the index on (assignee, status, created_at), newest first, one page at a time.

**Edge cases**

- **Marking a task complete twice** (double click or two people): setting status to "done" is idempotent, so the second request changes nothing.
- **A task just added doesn't show in the list:** the replica can lag by a moment; the app adds the new task to the list it already has, or reads the user's own writes from the primary briefly.
- **Assignee removed from the team:** their open tasks stay visible to managers and can be reassigned.
- **Very long lists:** cursor paging keeps every page fast.

## 5. Define APIs or system interfaces

```
GET   /tasks?assignee=me&status=open&cursor=…&limit=50
      → 200 { tasks: [ { id, title, assignee, status, createdAt } ], nextCursor }
POST  /tasks { title, assigneeId }         → 201 { id, status: "open", createdAt }
PATCH /tasks/{id} { status: "done" }       → 200 { id, status, updatedAt }
```

- `PATCH` with a target status is idempotent: marking a task done twice leaves it done.
- Errors: `400` invalid status, `404` unknown task, `403` task not in your team.

## 6. Define the data model

```
tasks(
  id           bigint PRIMARY KEY,
  team_id      bigint NOT NULL,
  assignee_id  bigint,
  title        varchar(300),
  status       varchar(10) NOT NULL,   -- 'open' | 'done'
  created_at   timestamp NOT NULL
)
INDEX tasks_assignee_status_created ON tasks (assignee_id, status, created_at DESC)
```

**The main query:** `WHERE assignee_id = :me AND status = 'open' ORDER BY created_at DESC LIMIT 50`.

**Why this index:** the two equality filters come first (`assignee_id`, `status`), then the sort column (`created_at`). The database jumps to "my open tasks" and reads them already sorted. With `created_at` first, it would have to scan through everyone's tasks.

**Why SQL with replicas:** relational data, simple filtered queries, and a read-heavy load that replicas spread well.

**Access patterns**

- "My open tasks" (most traffic): `WHERE assignee_id = :me AND status = 'open' ORDER BY created_at DESC LIMIT 50`, served by the index, on any of the three copies.
- Add a task, mark it done: one `INSERT` or `UPDATE` by `id` on the primary (300 writes/s).
- Right after a change, the user's own list is read from the primary, so it never looks stale to them.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and 6 app servers:** 4,800 req/s at 80% each.
- **SQL database, indexed, primary + 2 read replicas:** the replicas receive every change from the primary and serve reads; the primary takes all writes and a share of reads.

**Read flow (my open tasks)**

1. The app server runs the list query on one of the three copies (spread evenly).
2. The index finds the 50 rows directly: about 10 ms.

**Write flow (mark done)**

1. `PATCH /tasks/42 { status: "done" }` goes to the **primary** (writes always go to the primary).
2. The primary sends the change to both replicas, usually within milliseconds to a second (*replication lag*).
3. The response contains the updated task, so the browser updates the list at once.

## 8. Deep-dive into the hardest parts

**Read replicas and replication lag**

Replicas copy the primary *asynchronously*: the primary doesn't wait for them. So just after you mark a task done, a replica may still say "open" for a moment. Is that OK?

- For other team members: yes. A list a second old is fine.
- For the person who made the change: it would look like the click didn't work. Two simple fixes:
  1. The client applies the change from the write response straight away (it doesn't reload the list).
  2. Or, for a few seconds after a write, that user's reads go to the primary (*read-your-writes*).

We use fix 1: no extra load on the primary.

**Alternative considered: a cache instead of replicas** Lists are filtered per user and change whenever a task changes, so a cache would have many keys and constant invalidation. Replicas serve fresh-enough, flexible queries with no invalidation logic. (A cache could still help later for very hot team views.)

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Replicas:** more read capacity and slightly stale reads; the primary still handles every write, so they don't help a write bottleneck.
- **Index:** slightly slower writes (300/s, negligible) for 20× faster reads.
- **80% on the primary and the app servers:** at the edge of "busy". It meets the targets, but leaves little room for growth.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| A replica fails | Its reads move to the other copies (2 copies × 3,000 = 6,000 ≥ 4,500), but the primary gets busier | Replace the replica. |
| Primary fails | Writes stop; reads continue from replicas | Manual promotion of a replica (no automatic failover here). Writes availability is about 99.89% (the single primary). |
| One app server fails | The other 5 run at 96%: slow but working | Replace it; autoscaling would help. |

The canvas flags the database primary as a single point of failure for writes. The question sets no availability target, so this is a known, accepted gap.

**Availability:** the question sets no availability target. Reads keep working if one copy fails, because the other two copies serve them. Writes depend on the single primary: if it fails, writes stop until someone promotes a replica (minutes). We accept that here and name automatic failover as the next step.

**Security, privacy and abuse protections**

- **Team membership is checked** on every request; users only see their team's tasks.
- **Input validation** (title length, valid assignee) and parameterized queries.
- **Rate limits** on writes per user to stop scripts flooding the list.

## 10. Cover operations and validate the design

**What to watch**

- Replication lag on each replica; alert above 5 seconds (users would see old lists).
- Primary CPU (alert above 85%) and writes/s.
- Slow query log: any list query over 50 ms points at a missing or unused index.
- App server CPU, and p99 of `GET /tasks` (alert above 200 ms).
- Logs: one line per request with route, status and time.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Add, complete, list tasks | Three endpoints. |
| Filtered lists, newest first | Index `(assignee_id, status, created_at DESC)`. |
| 4,500 reads/s, 300 writes/s | Reads spread over 3 copies (50% each), primary 80%, app servers 80%. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms. |
| Fresh enough | Replica lag under a second; your own change shown from the write response. |

**Summary:** the right composite index makes each list query cheap, two read replicas spread the reads, and six app servers carry the traffic.

**Next improvement:** turn on automatic failover (removes the write single point of failure), and add one more app server and replica for headroom above 80%.

**Limitations:** writes all go to one primary; replicas lag slightly.

**If requirements grow:** more replicas for reads, a cache for the busiest lists, and sharding by team when writes outgrow one primary.
