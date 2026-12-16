# An image generation service: model answer

## 1. Clarify the problem and scope

**What we are designing:** "generate an image from a description" for a design app: queued GPU jobs, checks on prompts and images, and progress for the user.

**Users and main use cases**

- A user describes an image, sees progress, and gets the result in seconds.
- A request for something not allowed is refused with an explanation.

**Facts from the question**

- 10 image requests a second at peak; each takes about 4 seconds of one GPU.
- Today images are generated inside the web request, with no checks.
- Request answered within 300 ms; budget $3,000 a day.

**Assumptions**

- Each user may have 2 images generating at once and 100 a day *(assumption)*.
- The canvas models the GPU as 1 "GPU-second" a second per GPU and 4 per image.

**Out of scope:** image editing; paid tiers.

## 2. Define requirements

**Functional requirements**

1. Check the prompt; queue the job; answer at once.
2. Generate on GPUs; check the image; store it.
3. Show progress and the result.

**Non-functional requirements**

- **Scale:** 10 images per second *(from the question)*.
- **Latency:** request answered within 300 ms; image within about 10 s at normal load *(assumption)*.
- **Cost:** $3,000 a day *(from the question)*.
- **Safety:** prompts and images checked.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| GPU-seconds needed | 10 × 4 | 40 a second | 40 GPUs at 100%. |
| GPUs | 40 ÷ 0.8 | 50 (80%) | |
| GPU cost | 50 × 24 × $2 | $2,400 a day | Under $3,000. |
| Request path | 2 + 20 + 30 (prompt check) + 5 (queue) + 10 (record) | 67 ms | |
| Workers | 10 ÷ 15 | 67% | Each waits on a GPU. |
| Inside the request (today) | 4,000 ms + | 4,182 ms | Why it timed out. |

GPU numbers are the course's examples.

**What this tells us:** GPUs are the whole cost, paid busy or idle. Queuing lets them run at a steady 80% instead of being sized for bursts.

## 4. Identify the main flows

1. **Request.** The app server checks the prompt (Guardrails, input), checks the user's limits, records the job and queues it. Returns `202` with a job ID.
2. **Generate.** A worker takes the job, sends it to a GPU, and reports progress (queued → generating → checking → done).
3. **Check and store.** The image goes through the output check; if allowed, it's stored and the job marked done; if not, the user sees "We couldn't create this image".
4. **Progress.** The app polls the job (or receives pushed updates) and shows the image when done.

**Edge cases**

- **Spike** (a feature launch): the queue grows; users see their position; new jobs beyond a limit are refused politely.
- **GPU failure mid-job:** the job is retried once on another GPU.
- **Borderline prompts:** refused with a short reason; repeated attempts are rate-limited.

## 5. Define APIs or system interfaces

```http
POST /api/images
{ "prompt": "a watercolour fox in the snow", "size": "1024x1024" }
202 Accepted  { "jobId": "j_3", "status": "queued", "position": 4 }

GET /api/images/j_3
200 OK  { "status": "done", "url": "…" }
```

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| SQL database | `jobs(id, user_id, prompt, status, image_url, created_at)` | Limits per user. |
| Object storage | images | Served through a CDN. |
| Queue | image jobs | Dead-letter queue. |

## 7. Draw the high-level design

{{diagram}}

**Request path:** Client → Load balancer → App servers → Prompt checks, Image jobs queue, SQL database. 67 ms.

**Background:** Workers → Image model (50 GPUs) → Image checks → Object storage, SQL database.

## 8. Deep-dive into the hardest parts

**Sizing GPUs for cost**

At 80% busy the queue stays short. At night traffic drops; renting GPUs by the hour lets us turn some off, saving perhaps a third. During spikes, we let the queue grow (with a cap) rather than renting GPUs that are idle afterwards.

**Two checks**

- **Prompt check** before spending GPU time: cheap and fast.
- **Image check** after generation: catches what the prompt didn't reveal.

**Alternative:** a hosted image API: per-image prices, no GPUs to run, scales to zero. Better at low or very uneven traffic.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Queue:** users wait a few seconds more, the service never times out.
- **Fixed GPUs:** predictable cost, idle at night unless scaled.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| A GPU fails | That image a little later | Retry on another GPU |
| Queue backs up | Position shown, longer wait | Cap; per-user limits |
| Image check fails | "Couldn't create this image" | Never shown |

**Single points of failure:** one database (records only; jobs survive in the queue).

**Security, privacy and abuse protections:** prompt and image checks; per-user limits; generated images marked as AI-generated.

## 10. Cover operations and validate the design

**What to watch:** queue length and wait time, GPU utilisation, refusal rates, cost per image.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Answer within 300 ms | 67 ms |
| 10 images/s | 50 GPUs at 80% |
| Checked prompts and images | Two Guardrails blocks |
| $3,000 a day | $2,400 |

**Summary:** requests are checked and queued; workers generate on 50 GPUs, check the image and store it; users follow progress.

**Limitations:** GPUs cost the same idle.

**If requirements grow:** scale GPUs by queue length; a hosted API for overflow.
