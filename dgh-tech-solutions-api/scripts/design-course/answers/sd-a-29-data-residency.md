# Data residency for EU users: model answer

## 1. Clarify the problem and scope

**What we are designing:** a way to keep EU customers' personal data stored and processed only in the EU, as a new contract requires. Today every user is served from us-east.

**Users and main use cases**

- EU users sign in and use the product; their personal data must stay in the EU.
- US users keep using the product from a US region.
- Support staff help customers in both regions.

**Facts from the question:** 4,000 reads/s and 400 writes/s in total, p99 of 100 ms or less; EU personal data stored and processed only in the EU.

**Assumptions**

- About half the traffic is from EU users *(assumption, matching the graded design)*.
- "Personal data" includes names, emails, IP addresses and anything linked to a person *(assumption, following GDPR)*.
- Non-personal data (product catalog, public content) can be global *(assumption)*.

**Out of scope:** the legal contract terms themselves; other countries' residency rules (the same pattern applies).

## 2. Define requirements

**Functional requirements**

1. Each account has a home region (EU or US), chosen at sign-up.
2. EU users' requests are processed by a stack entirely in eu-west.
3. US users keep their own stack in a US region.
4. Logs, backups, analytics and support tools respect the same boundary.

**Non-functional requirements**

- **Compliance:** EU personal data never stored or processed outside the EU *(from the question)*.
- **Scale:** about 2,000 reads/s and 200 writes/s per region *(assumption: half each)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** each stack has no single point of failure *(assumption; the graded database has a replica without failover, see step 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Per region | 4,400 ÷ 2 | 2,200 req/s | |
| App servers per region | 2,200 ÷ (3 × 1,000) | 73% | Three per region (six in total, two more than today's four). |
| Database per region | 2,000 ÷ 6,000 + 200 ÷ 1,000 | 33% + 20% = 53% | Primary + replica in each region. |
| Extra cost | a second full stack | roughly +50–80% infrastructure | The price of residency. |
| Traveling EU user in the US | + about 80 ms round trip to eu-west | ≈ 110 ms | Slower but compliant. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| EU user in Europe, or US user in the US | LB 2 + app 20 + SQL 10 | 32 ms, under 100 ms |

**What this tells us:** splitting users in half gives each region about 2,200 requests a second, which three app servers (73%) and a primary with a replica (53%) handle easily. The real cost is the second full stack, roughly 50 to 80% more infrastructure, which is the price of residency. Traveling EU users pay about 80 ms extra (around 110 ms), because their data stays in the EU.

## 4. Identify the main flows

1. **Sign up.** The user picks (or we infer from billing country) a home region; the account is created in that region's database; a global directory stores only `account id → region` (no personal data).
2. **Sign in and use the app.** The global routing layer reads the token's region claim (or looks up the directory) and sends the request to that region's load balancer; everything after that stays in the region.
3. **Support.** EU tickets are handled in an EU-hosted support tool, by staff allowed to access EU data.
4. **Analytics.** Each region aggregates its own data; only anonymous totals leave the region.

**Edge cases**

- **An EU user travels to the US:** still routed to eu-west: slower, but compliant.
- **A user moves countries:** an explicit migration of their account to the other region, logged.
- **A company with users in both regions:** the company's contract decides its region for all its users.
- **Global features** (search across users, shared documents between regions): need a design that only shares non-personal or consented data.

## 5. Define APIs or system interfaces

```
Global entry (no personal data, only routing):
api.example.com → reads the region claim in the signed token → forwards to eu.api.example.com or us.api.example.com

Sign-up:
POST /signup { email, country } → the global layer picks the region and forwards; the account is created there only.

Directory (global, minimal):
GET /directory/{accountId} → { region: "eu-west" }        (no names, emails or IPs)

Region APIs: identical in both regions.
```

## 6. Define the data model

- **Global directory:** `account_id → home_region`. Random ids, nothing personal.
- **Regional databases:** the full schema in each region; an EU user's rows exist **only** in eu-west (primary, replica and backups).
- **Logs:** written to a log store in the same region; IP addresses truncated or hashed.
- **Analytics:** regional event stores; exported aggregates have no personal fields.

**Access patterns**

- Sign-in: the global directory maps the account to its `home_region` (no personal data stored there).
- Every request: routed to the home region by account, using the region in the token, not the user's location.
- Reads and writes: only in the home region's database.
- Logs, analytics, support tools and backups: stored in the same region as the data they contain.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Global routing layer (DNS plus token-based routing):** sends each account to its home region; holds no personal data.
- **eu-west stack (load balancer, app servers × 3, database):** stores and processes EU users' data, only in the EU.
- **us-east stack (load balancer, app servers × 3, database):** the same for US users.

- **EU users** → Load balancer (eu-west) → App servers (EU) → Database (EU), all in **eu-west**.
- **US users** → Load balancer (us-east) → App servers (US) → Database (US), all in **us-east**.
- A thin global routing layer in front (DNS plus token-based routing) holds no personal data.

**EU user traveling in the US**

1. The user signs in; the global directory says their home region is eu-west.
2. Their token carries that region, so every request is routed to eu-west, not the nearby us-east.
3. eu-west reads and writes their data locally and responds, about 110 ms because of the distance.

## 8. Deep-dive into the hardest parts

**Deciding a user's home region, and travel.** The home region is a property of the **account**, set at sign-up from the user's (or their company's) country and contract, not from where they happen to connect. It is stored in the global directory and included in the signed token. Every request is routed by that region, so an EU user on holiday in New York still reaches eu-west. Routing by location instead would put their data in the US the first time they travel.

**Shared services that could leak EU data.** The main stacks are the easy part; leaks happen through the side channels:

| Channel | Risk | Fix |
| --- | --- | --- |
| Logs and traces | IPs, emails, ids sent to a US logging service | Regional log stores; redact personal fields. |
| Analytics and product tools | Events with user ids sent to a US vendor | EU instance of the tool, or anonymous events only. |
| Support tools | Tickets with names and emails stored in the US | EU-hosted support workspace. |
| Email and SMS providers | Addresses processed outside the EU | EU processing region, or a provider with EU data processing terms. |
| Backups and disaster recovery | Backups copied to a US region | Backups and DR region both inside the EU (for example eu-west and eu-central). |
| Engineers' access | Production queries from the US | Access controls and approvals for EU data. |

Keep a **data inventory** listing every place personal data flows, and review it whenever a new tool is added.

**Alternative considered:** keep one US stack and encrypt EU data with keys held in the EU. It avoids a second stack, but the data is still processed in the US whenever it is used, which usually doesn't satisfy a contract that requires storage and processing in the EU.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Separate stacks:** clear compliance, but double operations work and roughly 50–80% more infrastructure.
- **Routing by account:** compliant and predictable, but travelers get slower responses.
- **Regional analytics:** compliant, but cross-region reports only see aggregates.
- **Databases without failover (as graded):** each region's database is a single point of failure for writes (99.89% on the canvas); add failover, with the standby also inside the region.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| eu-west region down | EU users offline | Fail over to a second EU region (never to the US). |
| Global routing layer down | Everyone affected | Run it redundantly; regional hostnames still work. |
| Database primary down (either region) | Writes fail | Add in-region failover. |
| A new tool sends EU data abroad | Compliance breach | Data inventory reviews; egress monitoring. |

**Availability:** the question sets no availability target. Each region fails independently; an eu-west outage takes EU users offline, and it may only fail over to another EU region, never to the US. The global routing layer is shared, so it runs redundantly, and regional hostnames still work without it.

**Security, privacy and abuse protections**

- **Network egress controls** on the EU stack: it can only send data to approved EU endpoints.
- **Encryption** at rest and in transit, with EU-held keys for EU data.
- **Access approval and audit** for anyone touching EU personal data.
- **Data subject requests** (export, delete) handled in the user's home region.

## 10. Cover operations and validate the design

**What to watch**

- Requests by region and routing errors.
- Personal data detected in cross-region traffic (egress monitoring).
- p99 and load per region.
- Data inventory changes and staff access to EU data.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| EU users served in eu-west | Every block of the EU stack is in eu-west. |
| US users have their own stack | Separate us-east stack. |
| No leaks through side channels | Regional logs, analytics, support, backups; egress controls. |
| 4,000 reads/s, 400 writes/s | Per region: app 73%, database 53%. |
| p99 ≤ 100 ms | Canvas estimate: 32 ms in-region. |

**Summary:** give every account a home region, route by account (not location) through a global layer that holds no personal data, run a complete EU stack in eu-west, and close the side channels: logs, analytics, support, providers and backups.

**Next improvement:** a second EU region for failover (never to the US), and egress monitoring that alerts on any personal data leaving the EU stack.

**Limitations:** travelers are slower; features that span regions are harder; the cost of a second stack.

**If requirements grow:** a second EU region for disaster recovery, more regions with their own residency rules (the same pattern), and database failover in each region.
