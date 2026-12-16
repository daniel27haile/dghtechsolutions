# Low-latency inference in two regions: model answer

## 1. Clarify the problem and scope

**What we are designing:** a self-hosted assistant served from GPUs in the US and in Europe, so European users get faster answers and their text stays in Europe.

**Users and main use cases**

- A European user's request is handled entirely in the EU region.
- A US user's request is handled in the US region.

**Facts from the question**

- 400 requests a second, split evenly between US and Europe; 200-token answers.
- Today: one US region; Europeans wait an extra 80–100 ms each way.
- European contracts now require text to stay in Europe.
- First words within 500 ms; 99.9% availability.

**Assumptions**

- Each account has a home region set at sign-up *(assumption)*.
- Model files may be stored in both regions (they contain no customer data) *(assumption)*.

**Out of scope:** storing conversations (each region has its own store, same design).

## 2. Define requirements

**Functional requirements**

1. Route each user to their home region.
2. Serve the same model version in both regions.

**Non-functional requirements**

- **Residency:** EU customers' text never leaves the EU *(from the question)*.
- **Latency:** first words within 500 ms *(from the question)*.
- **Availability:** 99.9% *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Per region | 400 ÷ 2 | 200 requests a second | |
| Requests per GPU | 2,100 ÷ 200 tokens | 10.5 a second | Batched. |
| GPUs per region | 200 ÷ 10.5 ÷ 0.8 | 24 (79%) | |
| Cost | 48 × 24 × $2 | $2,304 a day | Same as one region of 48. |
| First words | 2 + 20 + 200 + 50 | 272 ms | No ocean crossing. |
| Before (EU) | 272 + 80–100 each way | ≈ 450 ms | |

GPU numbers are the course's examples; crossing times are typical.

**What this tells us:** splitting the fleet costs nothing extra at this size; the cost is running two regions' operations.

## 4. Identify the main flows

1. **Request.** DNS sends the user to their home region's load balancer (by account, so traveling users stay in their region). The region's app servers call its own GPUs.
2. **Release.** A new model version goes to one region's canary first, then the other region.

**Edge cases**

- **A whole region fails:** US traffic can fail over to the EU if US contracts allow it; EU traffic may only fail over to another EU region. Without a second EU region, EU users see an outage. Decide and write this down per customer.
- **A user moves home region:** their data moves with them, by request.
- **Traffic is uneven during the day:** each region peaks at its own daytime, so each can scale down at night.

## 5. Define APIs or system interfaces

The public API is the same in both regions: `https://eu.api.example.com` and `https://us.api.example.com`, with a global hostname that redirects by the account's home region.

**Internal:** `POST /v1/generate` on each region's GPUs; no cross-region calls.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Accounts (global) | `account(id, home_region)` | No content. |
| Per-region stores | conversations, logs | Never replicated across regions. |
| Model registry | versions per region | Model files copied to both. |

## 7. Draw the high-level design

{{diagram}}

**US path:** Client → Load balancer (US) → App servers (US) → GPUs (US).

**EU path:** Client → Load balancer (EU) → App servers (EU) → GPUs (EU). 272 ms in each.

## 8. Deep-dive into the hardest parts

**Residency vs failover**

Multi-region designs usually fail over between regions. Residency forbids that for EU data. Options: a second EU region (more cost), or accept a lower availability for EU users and say so in contracts. With 24 GPUs, 2 app servers and a load balancer per region, each region alone estimates above 99.9%.

**Keeping regions consistent:** both regions load the model version from the registry; releases go region by region, and quality is compared per region.

**Alternative:** a hosted API with regional endpoints, if the provider guarantees EU processing. Less to run, but check the provider's terms.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Two regions:** faster for Europe and compliant, at the cost of operating two fleets.
- **No cross-region failover for EU:** residency over availability.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| One GPU fails | Nothing | 24 per region |
| EU region down | EU outage (unless a second EU region) | Documented; status page |
| Bad model in one region | Canary catches it | Release region by region |

**Single points of failure:** within each region, none; the region itself, for EU users.

**Security, privacy and abuse protections:** EU data never replicated out; logs stay in region; access by staff is limited by region.

## 10. Cover operations and validate the design

**What to watch:** first-token p99 per region, GPU utilisation per region, any cross-region request (must be zero for EU).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| EU text stays in Europe | EU users served only by EU blocks |
| First words within 500 ms | 272 ms in both regions |
| 99.9% | Spares in each region |

**Summary:** each region runs its own load balancer, app servers and 24 GPUs; users go to their home region, so answers are fast and EU data stays in the EU.

**Limitations:** no failover for EU users without a second EU region.

**If requirements grow:** a second EU region; scale each region's GPUs with its own daytime traffic.
