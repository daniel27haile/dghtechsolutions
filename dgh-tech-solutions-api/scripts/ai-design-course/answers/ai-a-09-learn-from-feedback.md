# Learn from user feedback: model answer

## 1. Clarify the problem and scope

**What we are designing:** a loop that turns a writing assistant's user feedback into better models: collect, sample for labeling, fine-tune weekly, evaluate, release safely.

**Users and main use cases**

- A user gives a thumbs-down or edits an answer; it's recorded.
- Labellers review a sample and write better answers.
- The ML team fine-tunes weekly and releases only improvements.

**Facts from the question**

- 500 feedback events a second; logged and never used.
- Weekly fine-tuning wanted, with people labeling a sample, and never a worse release.
- 200 requests a second from an API model.

**Assumptions**

- The provider supports fine-tuning a model on our data *(assumption)*.
- Labellers can review about 2% of feedback *(assumption)*.

**Out of scope:** labeller management and pay.

## 2. Define requirements

**Functional requirements**

1. Record every feedback event with the answer, prompt version and model version.
2. Sample feedback for labeling.
3. Fine-tune weekly from stored data; register each version.
4. Release only versions that score at least as well.

**Non-functional requirements**

- **Scale:** 500 feedback events and 200 requests per second *(from the question)*.
- **Latency:** feedback recorded without slowing the app.
- **Privacy:** personal data removed before training.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Feedback path | 2 + 20 + 5 | 27 ms | |
| Feedback workers | 500 ÷ 1,000 | 50% | |
| Events per week | 500 × 86,400 × 7 × 0.3 *(assumed average)* | ≈ 90 million | Far more than needed. |
| Labeled per week | 2% | ≈ 1.8 million candidates | Labellers pick the most useful. |
| Request path | 2 + 20 + 500 | 522 ms | Unchanged. |

**What this tells us:** volume is not the problem; choosing the useful examples is.

## 4. Identify the main flows

1. **Feedback.** The app queues `{ answerId, type, edit }`; workers store it in object storage with the answer and versions, and send a sample to the labeling queue.
2. **Labeling.** The sampler keeps about 2%, favouring edits and thumbs-down; labellers check and write the better answer.
3. **Fine-tune.** Weekly, the training pipeline takes a snapshot of edits and labeled examples (personal data removed) and fine-tunes; the result is registered.
4. **Evaluate and release.** Scored on a fixed test set; then 5% canary; compare thumbs and edit rates; release or reject.

**Edge cases**

- **Spam feedback:** one account sending thousands of thumbs is down-weighted.
- **Feedback on an old model version:** kept, labeled with the version.
- **User deletes their account:** their examples are removed from future snapshots.

## 5. Define APIs or system interfaces

```http
POST /api/answers/a_7/feedback
{ "type": "edit", "editedText": "…" }
202 Accepted
```

**Queue message:** `{ "answerId": "a_7", "type": "edit", "promptVersion": 12, "modelVersion": "ft-2026-11-30" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Object storage | feedback events, labeled examples, weekly snapshots | Snapshots never edited. |
| Model registry | `version(id, base_model, snapshot, scores, stage)` | |
| Labeling queue | sampled feedback | |

## 7. Draw the high-level design

{{diagram}}

**Request path:** App servers → LLM API (522 ms); the App server reads the current version from the registry.

**Feedback path:** App servers → Feedback queue → Workers → Object storage and Labeling queue → Labeling sampler → Object storage.

**Off the path:** Training pipeline (weekly) → Model registry; Evaluation pipeline gates releases.

## 8. Deep-dive into the hardest parts

**Which feedback is useful**

- **Edits** are the best: a real answer and a better one written by the user.
- **Thumbs-down** says something was wrong, not what's right: good for choosing what to label.
- **Thumbs-up** is weak (people rarely bother) but helps confirm good behavior.

**Bias in the loop:** the model only gets feedback on answers it gave. Include some fresh questions from the test set and labeller-written examples, not only feedback.

**Never worse:** each fine-tuned version must beat the current one on the fixed test set and in the canary; the test set is never used for training.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Weekly cadence:** fresh enough; daily adds cost and risk.
- **Labeling:** people are expensive; a 2% sample keeps it manageable.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Feedback workers down | Nothing | Queue holds events |
| Fine-tune worse | Nothing; not released | Evaluation gate, canary |
| Bad labels | Slightly worse training data | Reviewer agreement checks |

**Single points of failure:** none on the request path.

**Security, privacy and abuse protections:** personal data removed before snapshots; users can opt out of their data being used; labellers see only what they need.

## 10. Cover operations and validate the design

**What to watch:** thumbs and edit rates per model version, labeling backlog, test-set scores per version.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Feedback used | Stored as training data |
| People label a sample | Labeling queue and sampler |
| Weekly fine-tune | Training pipeline → registry |
| Never worse | Evaluation gate + canary |

**Summary:** feedback flows through a queue into storage and a labeling sample; a weekly fine-tune is registered, evaluated and canaried before release.

**Limitations:** feedback is biased toward the model's own answers.

**If requirements grow:** preference training from paired answers; active learning to pick the most useful examples.
