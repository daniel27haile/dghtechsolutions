# A course platform: model answer

## 1. Clarify the problem and scope

**What we are designing:** a course platform where learners browse course pages and mark lessons complete, and which must stay up during a big launch.

**Users and main use cases**

- Learners open course and lesson pages (read-heavy).
- Learners mark lessons complete and see their progress ("5 of 12 lessons").
- Instructors edit courses (rare).

**Facts from the question:** 6,000 reads/s and 400 writes/s at launch; it must stay up (99.9%).

**Assumptions**

- Course content changes rarely, and a few minutes' delay after an instructor's edit is fine *(assumption)*.
- About 80% of reads are for course and lesson pages that are the same for everyone *(assumption)*; the rest are per-learner progress.
- Lesson videos are served by a video provider or CDN, not by us *(assumption)*.

**Out of scope:** payments, video streaming, quizzes.

## 2. Define requirements

**Functional requirements**

1. Show course and lesson pages.
2. Mark a lesson complete (once).
3. Show a learner's progress per course.

**Non-functional requirements**

- **Scale:** 6,000 reads/s and 400 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** 99.9% with no single point of failure *(from the question)*.
- **Correctness:** each completion recorded once *(from the task)*.
- **Durability:** progress is committed to the primary database before we confirm it *(assumption)*.
- **Security:** only enrolled learners can open paid lessons *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers | 6,400 ÷ 1,000 | 6.4 → **8 instances at 80%** | 7 would be 91% busy. |
| Database reads without a cache | 6,000 ÷ 3,000 per copy | 200% of one copy | Too much for the database. |
| Database reads with 80% hits | 6,000 × 0.2 | 1,200 reads/s | |
| Database primary | 600 reads ÷ 3,000 + 400 writes ÷ 1,000 | 20% + 40% = **60%** | Fits, with the replica taking the other 600 reads. |
| Cache | 6,400 ÷ (2 nodes × 50,000) | 6.4% | Two nodes: for redundancy, not capacity. |
| Read latency (canvas estimate) | 2 + 20 + 1 (+ 20% × 10) | 25 ms average, 33 ms p99 | Meets 100 ms. |
| Write latency (p99 estimate) | 2 + 20 + 1 + 10 | 33 ms | Meets 100 ms. |
| Availability (writes) | LB 0.9999 × 8 app servers ≈ 1 × database with failover 0.9999 | ≈ 99.98% | Meets 99.9%. |

Capacities, latencies and availabilities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** without a cache, course reads alone would need two database copies; with an 80% hit rate the primary is 60% busy and the cache only 6%. Eight app servers carry the launch traffic at 80%. The remaining risk is traffic above plan, which section 8 covers.

## 4. Identify the main flows

1. **Open a course page.** The app server reads it from the cache; on a miss, from the database, then fills the cache.
2. **Mark a lesson complete.** The app server inserts (learner, lesson) into completions; the unique key ignores a repeat.
3. **View my progress.** The app server counts the learner's completions per course (one indexed query).

**Edge cases**

- **Pressing "complete" twice:** the unique key makes the second press do nothing.
- **Course page edited during the launch:** the cache entry is deleted after the update, so learners see the change soon.
- **Cache node fails at launch:** the second node keeps half the hits; the database must cope with the extra misses briefly.
- **A lesson removed from a course:** progress is calculated over current lessons only.

## 5. Define APIs or system interfaces

```
GET  /courses/{slug}                    → 200 { id, title, lessons: [ { id, title, order } ] }
GET  /courses/{slug}/progress           → 200 { completed: 5, total: 12, completedLessonIds: [...] }
PUT  /lessons/{id}/completion           → 204   (idempotent)
```

- `PUT` (rather than `POST`) signals idempotency: "make it so that this lesson is complete". Calling it twice has the same effect as once.
- Errors: `401` not signed in, `403` not enrolled, `404` unknown lesson.

## 6. Define the data model

```
courses(id PK, slug UNIQUE, title, updated_at)
lessons(id PK, course_id, title, position)
enrollments(learner_id, course_id, completed_count, PRIMARY KEY (learner_id, course_id))
completions(
  learner_id    bigint,
  lesson_id     bigint,
  course_id     bigint,
  completed_at  timestamp,
  UNIQUE (learner_id, lesson_id)
)
INDEX completions_learner_course ON completions (learner_id, course_id)
```

- **Cache:** `course:{slug}` → course page JSON (title + lesson list), TTL 5 minutes, deleted when an instructor edits.
- **Progress:** `enrollments.completed_count` is a small counter updated in the same transaction as a new completion, so "5 of 12" is a single-row read. (Counting rows with the index also works; the counter avoids the count at launch-scale traffic.)

**Access patterns**

- Course page: cache `course:{slug}`; on a miss, `courses` by `slug` (unique) and `lessons WHERE course_id = ? ORDER BY position`.
- Mark complete: insert into `completions`; the unique key on `(learner_id, lesson_id)` makes a double click harmless, and `enrollments.completed_count` goes up only when the insert added a row.
- My progress: `enrollments` by `(learner_id, course_id)`, served by the primary key.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer + 8 app servers:** 6,400 req/s at 80%.
- **Cache (2 nodes, 80% hits):** course pages are identical for everyone and rarely change: ideal to cache. Two nodes so one failing doesn't send all reads to the database.
- **SQL database, replica + failover:** completions and progress; survives a primary failure. The **unique key on (learner_id, lesson_id)** enforces "once".

**Course page flow**

1. The learner opens a course; the load balancer picks an app server.
2. The app server reads `course:{slug}` from the cache.
3. **Hit** (80%): return the page. About 23 ms in total.
4. **Miss:** read the course and lessons from the database, store the result in the cache, return it. About 33 ms.

**Mark complete flow**

1. `PUT /lessons/88/completion`.
2. In one transaction: `INSERT INTO completions … ON CONFLICT (learner_id, lesson_id) DO NOTHING`; if a row was inserted, `UPDATE enrollments SET completed_count = completed_count + 1`.
3. Respond `204`. A double-click's second request inserts nothing, so the counter isn't increased twice.

## 8. Deep-dive into the hardest parts

**Double-click on "Mark complete"**

Two requests arrive a few milliseconds apart, possibly on different app servers. A check-then-insert in code would race (both see "not complete"). The unique constraint makes the database accept only one row; `ON CONFLICT DO NOTHING` turns the second into a harmless no-op, and the counter only moves when a row is really inserted. The user sees the lesson marked complete either way.

**Surviving the launch**

- Every tier has spare copies: 8 app servers, 2 cache nodes, a database replica with automatic failover; the load balancer is a managed service.
- **Warm the cache** before the launch (load the launched course's page), so the first minute isn't all misses.
- If the cache were empty, the database would get 6,000 reads/s (100% of both copies): survivable for a moment, which is why two cache nodes and warming matter.

**Alternative considered:** no cache and more read replicas. Two or three replicas could also carry the reads, but each costs a full database machine, and replicas lag behind the primary. Course pages are the same for everyone and rarely change, so a small cache is cheaper and faster.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Caching course pages:** up to 5 minutes stale after an edit (unless deleted on edit), in exchange for taking 80% of reads off the database.
- **Counter in `enrollments`:** fast progress reads, but it must be updated in the same transaction as the completion to stay correct.
- **80% busy app servers:** meets the targets; autoscaling would add headroom for an even bigger launch.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One cache node | Slightly more database reads | The other node serves; replace the failed one. |
| Database primary | About 30 s where completions fail; pages still load from the cache | Automatic failover; the client retries the `PUT` (safe, it's idempotent). |
| One app server | The other 7 run at 91% | Replace; autoscaling. |
| Traffic above plan | App servers overloaded | Autoscale on CPU; the cache shields the database. |

**Availability:** load balancer 99.99% × eight app servers (effectively 100%) × database with failover 99.99% gives about **99.98%** for writes, above the 99.9% target. The cache has two nodes, so losing one sends only half its reads to the database.

**Security, privacy and abuse protections**

- **Paid lessons** are checked against the learner's enrollment on every request; cached pages hold only public content.
- **Progress is personal data:** only the learner (and their organization, if any) can see it.
- **Rate limits** on login and on progress writes.

## 10. Cover operations and validate the design

**What to watch**

- App server CPU (alert above 85%) and p99 per endpoint.
- Cache hit rate (alert below 75%, the database would pass 80% busy).
- Database primary CPU and completion error rate.
- A launch-day dashboard with all of these on one screen.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Course pages, complete lessons, progress | Three endpoints; counter for progress. |
| Each completion once | `UNIQUE (learner_id, lesson_id)` + `ON CONFLICT DO NOTHING`. |
| 6,000 reads/s, 400 writes/s | 8 app servers at 80%, cache 6.4%, database primary 60%. |
| p99 ≤ 100 ms | Canvas estimate: about 33 ms. |
| 99.9%, no single point of failure | Spare copies in every tier: ≈ 99.98%. |

**Summary:** cache the shared course pages, let a unique constraint guarantee one completion per lesson, and keep a spare copy of everything for the launch.

**Next improvement:** autoscaling for unexpected launch spikes, and serving the course page JSON through a CDN as well.

**Limitations:** progress is calculated on each request; video is out of scope.

**If requirements grow:** a CDN for course pages and videos, a progress summary table, and more app servers.
