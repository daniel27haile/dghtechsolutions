# Train, register and roll out models safely: model answer

## 1. Clarify the problem and scope

**What we are designing:** the pipeline that trains a self-hosted ranking model weekly, records every version, evaluates it, and releases it gradually with a fast rollback.

**Users and main use cases**

- The ML team starts (or schedules) a training run and sees its scores.
- A new version reaches users gradually; if it's worse, it's rolled back in minutes.

**Facts from the question**

- Weekly retraining on someone's machine; model files copied onto all GPUs at once.
- A bad model ranked badly for a whole day.
- No record of which data produced which model.
- 300 requests a second, 200 output tokens each.

**Assumptions**

- Training data is a weekly snapshot of logged requests and outcomes in object storage *(assumption)*.
- Ranking quality is measured by clicks on the top results *(assumption)*.

**Out of scope:** the features themselves; the training algorithm.

## 2. Define requirements

**Functional requirements**

1. Train from a fixed data snapshot on a schedule.
2. Register every model with its code, data, settings and scores.
3. Block versions that score worse offline.
4. Release in shadow, then canary, then everyone; roll back in one step.

**Non-functional requirements**

- **Scale:** 300 requests per second *(from the question)*.
- **Latency:** p99 of 1 s *(from the question)*.
- **Rollback:** minutes, not a day *(goal)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Requests per GPU | 2,100 ÷ 200 | 10.5 a second | Batched. |
| GPUs | 300 ÷ 10.5 ÷ 0.8 | 36 (79%) | $1,728 a day. |
| First words | 2 + 20 + 200 + 50 | 272 ms | Streaming. |
| Canary traffic | 5% of 300 | 15 a second | Over 1 million requests a day at a 30% average: plenty to compare. |
| Live samples scored | 1% | 3 a second | |

GPU numbers are the course's examples.

**What this tells us:** the release process costs almost nothing in serving capacity; its value is catching a bad model within hours.

## 4. Identify the main flows

1. **Train.** Weekly, the training pipeline reads the data snapshot from object storage, trains, and registers the model as a candidate with its code commit, data snapshot ID and settings.
2. **Evaluate offline.** The evaluation pipeline scores the candidate on a fixed test set and on last week's data; worse than the current model → rejected.
3. **Shadow.** For a day, a few GPUs run the candidate on copies of real requests; results are compared, not shown.
4. **Canary.** 5% of users see the candidate; clicks and live scores are compared with the current model.
5. **Release or roll back.** Better or equal → 100%. Worse → the registry points back to the previous version, and GPUs load it.

**Edge cases**

- **Training data broken** (a logging bug): data checks (row counts, value ranges) before training stop the run.
- **A GPU still on the old version during release:** requests tagged with the version served; comparisons use the tag.
- **Emergency rollback:** one registry change; GPUs reload within minutes.

## 5. Define APIs or system interfaces

**Registry:**

- `POST /registry/ranking/versions { artifactUrl, codeCommit, dataSnapshot, params, scores }` → `{ version: 57, status: "candidate" }`
- `POST /registry/ranking/versions/57/stage { stage: "shadow" | "canary", share: 0.05 }`
- `POST /registry/ranking/rollback` → current = previous production version.

**GPU servers:** `GET /registry/ranking/current?bucket=…` on start-up and every minute.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Object storage | data snapshots, model files | Never overwritten. |
| Model registry | `version(id, code_commit, data_snapshot, params, offline_scores, stage, share)` | |
| Logs | `request(id, model_version, results, clicks)` | Used for comparisons and next week's training. |

## 7. Draw the high-level design

{{diagram}}

**Request path:** Client → Load balancer → App server → GPU model server (36 GPUs). 272 ms.

**Off the path:** Training pipeline → Object storage and Model registry; GPUs load versions from the registry; Evaluation pipeline samples live traffic and gates releases.

## 8. Deep-dive into the hardest parts

**Reproducibility**

To explain or reproduce any model we need its code commit, data snapshot, settings and random seed. Snapshots are never edited; a new week's data is a new snapshot.

**Shadow vs canary for ranking**

Shadow compares rankings without risk but can't measure clicks (nobody sees the results). Canary measures real clicks on 5% of users. So: shadow first to catch broken models, canary to measure quality.

**What makes rollback fast:** servers load whatever the registry says is current, so rollback is one change; the old model file is still in storage.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Slower releases** (about 2–3 days from training to everyone) for far less risk.
- **Shadow GPUs** cost extra during a release.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Bad model passes offline tests | 5% see worse results for hours | Canary comparison, rollback |
| Training run fails | Current model keeps serving | Alert; retry |
| Registry down | Servers keep their loaded version | Cached version |

**Single points of failure:** the app server runs one instance; the release pipeline is off the request path.

**Security, privacy and abuse protections:** only the ML team can promote versions; every promotion and rollback is logged; training data has personal details removed.

## 10. Cover operations and validate the design

**What to watch:** click rate by model version, canary vs current difference, offline scores over time, training data checks.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Reproducible models | Registry records code, data snapshot, settings |
| Bad models caught | Offline gate, shadow, canary |
| Fast rollback | Registry points back; servers reload |
| 300 requests/s, p99 ≤ 1 s | 36 GPUs at 79%; 272 ms |

**Summary:** a weekly training pipeline registers every model with its data and code; evaluation gates it; shadow and canary releases catch problems; rollback is one registry change.

**Limitations:** the app server is a single instance.

**If requirements grow:** automatic rollback on live score drops; daily retraining.
