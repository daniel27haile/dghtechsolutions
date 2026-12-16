# Evaluate prompts and models before release: model answer

## 1. Clarify the problem and scope

**What we are designing:** the release process for an assistant's prompts and models: versioning, evaluation before release, gradual rollout and live quality checks.

**Users and main use cases**

- An engineer changes the prompt; it's scored automatically and released to a small share of users first.
- A reviewer traces a bad answer to the prompt version that produced it.

**Facts from the question**

- Prompt changes every few days, released to everyone at once.
- A bad change last month took a week of complaints to notice.
- No record of which prompt version produced which answer.
- 100 questions a second at peak.

**Assumptions**

- An evaluation set of 500 real questions with reference answers or scoring rules *(assumption)*.
- A second model scores answers ("judge"), checked against people's ratings each quarter *(assumption)*.

**Out of scope:** training or fine-tuning models.

## 2. Define requirements

**Functional requirements**

1. Keep every prompt and model version; log the version with every answer.
2. Score every new version on the evaluation set; block release if it scores worse.
3. Release gradually: a small share first, then everyone.
4. Score a sample of live answers continuously.

**Non-functional requirements**

- **No added latency:** evaluation is off the request path.
- **Detection:** a quality drop noticed within a day, not a week *(goal)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Live samples | 100/s × 2% | 2 per second | ≈ 50,000 a day at a 30% average: plenty to compare versions. |
| Canary share | 5% of traffic | 5 per second | Enough samples within hours. |
| Offline evaluation | 500 questions × 2 calls (answer + judge) | 1,000 calls per release | A few dollars per release. |
| Request path | 2 + 20 + 500 | 522 ms | Unchanged: registry lookups are cached in the app. |

Latency is the canvas's estimate.

**What this tells us:** evaluation is cheap compared with a week of bad answers. The cost is engineering discipline, not money.

## 4. Identify the main flows

1. **Change.** An engineer saves prompt v42 in the registry.
2. **Offline evaluation.** The evaluation pipeline runs v42 on the 500 questions and scores the answers. If it's worse than the current version beyond a margin, release is blocked.
3. **Canary.** v42 goes to 5% of users. Live samples from both versions are scored and compared for a day.
4. **Full release or rollback.** Better or equal → 100%. Worse → back to v41 with one switch.

**Edge cases**

- **The judge is wrong:** its scores are checked against people's ratings on a sample; disagreements are reviewed.
- **The evaluation set gets stale:** new real questions (especially complaints) are added every month.
- **A model update by the provider:** treated as a new version: pinned model versions, evaluated before switching.

## 5. Define APIs or system interfaces

**Registry:**

- `GET /registry/assistant/current?userBucket=37 → { promptVersion: 42, model: "large-2026-11" }`
- `POST /registry/assistant/versions { prompt, model }` → `{ version: 42, status: "evaluating" }`
- `POST /registry/assistant/versions/42/promote { share: 0.05 | 1 }`

**Evaluation pipeline:**

- `POST /evals/runs { version: 42, set: "core-500" } → { score, compared_to: 41, passed }`
- Live samples: the app sends `{ question, answer, version }` for 2% of requests.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Model registry | `version(id, prompt, model, created_by, status, share)` | Never edited; new versions only. |
| Object storage | evaluation sets, run results, live samples | Results kept for comparison over time. |
| Logs | `answer(id, version, latency, tokens, feedback)` | Every answer, with its version. |

## 7. Draw the high-level design

{{diagram}}

**Request path:** Client → Load balancer → App servers → LLM API (522 ms). The App server reads the current version from the registry (cached) and sends samples to the evaluation pipeline. Both are off the request path.

## 8. Deep-dive into the hardest parts

**Scoring answers automatically**

- **Exact checks** where possible: valid format, required citation present, no forbidden content.
- **Model as judge** for quality: a second model compares the answer with a reference and rates it on a fixed scale. It's cheap and consistent, but can prefer long answers or its own style; we check it against people's ratings.
- **People** for a small sample each week and for anything the judge disagrees with itself about.

**Canary vs shadow**

- **Canary:** 5% of users see the new version. Real feedback (thumbs, follow-up questions) counts, but some users get the worse version if it's bad.
- **Shadow:** the new version answers copies of real questions and nobody sees it. Safe, but only automatic scores, and it doubles model cost while running.

We use shadow for risky changes (a new model) and canary for small prompt edits.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Slower releases** (a day of canary) for far fewer bad ones.
- **Judge models** are imperfect; people check them.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Bad prompt passes offline evaluation | 5% of users get worse answers for a day | Canary comparison, rollback |
| Registry down | Current version keeps serving | App caches the version |
| Evaluation pipeline down | Releases wait | Releases blocked, not ungated |

**Single points of failure:** none on the request path; the registry and evaluation pipeline are off it.

**Security, privacy and abuse protections:** live samples have personal data removed before storage; only the release team can promote versions; every promotion is logged.

## 10. Cover operations and validate the design

**What to watch:** live quality score per version, thumbs-down rate, canary vs current difference, judge–person agreement.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Catch bad changes before everyone sees them | Offline gate + 5% canary |
| Notice problems within a day | 2% live sampling, scored continuously |
| Trace answers to versions | Version logged with every answer |
| No added latency | Registry cached; evaluation off the path |

**Summary:** every prompt and model version lives in a registry, must pass an evaluation set, goes to 5% first, and is compared on live samples before full release.

**Limitations:** automatic scores aren't perfect; the evaluation set needs regular updates.

**If requirements grow:** per-topic scores; automatic rollback when live scores drop.
