# Multi-tenant RAG that respects permissions: model answer

## 1. Clarify the problem and scope

**What we are designing:** an assistant that answers employees' questions over their company's documents, for 5,000 customer companies sharing one index, where no answer ever uses a document the user can't open.

**Users and main use cases**

- An employee asks a question and gets an answer citing only documents they may read.
- An admin removes someone's access to a folder; answers stop using it within a minute.

**Facts from the question**

- 500 million chunks from 5,000 companies.
- Today: search everything, filter afterwards; answers sometimes quote forbidden documents, and filtered searches return too few results.
- 200 questions a second (averaging 30%); 20 document or permission changes a second.
- First words within 1.5 s; 99.5% availability; $25,000 a day.

**Assumptions**

- Each chunk stores its tenant ID and the groups allowed to read it (copied from the source system) *(assumption)*.
- A user's groups are looked up from the auth service on each question (cached for a minute) *(assumption)*.

**Out of scope:** connectors that import documents; document-level sharing links.

## 2. Define requirements

**Functional requirements**

1. Retrieve only chunks from the user's tenant that their groups may read.
2. Apply document and permission changes to the index within a minute.
3. Answer with citations.

**Non-functional requirements**

- **Security:** never retrieve a forbidden chunk *(from the question)*.
- **Scale:** 200 questions and 20 changes per second *(from the question)*.
- **Latency:** first words within 1.5 s *(from the question)*.
- **Availability:** 99.5% *(from the question)*.
- **Cost:** $25,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Shards | 500 million ÷ 100 million | 5 | With 2 copies each. |
| Vector database load | 220 ÷ (5 × 2 × 1,000) | 2% | Size, not traffic, drives it. |
| Calls per day | 200 × 86,400 × 0.3 | 5,184,000 | |
| Cost per call | (3,000 × $1 + 300 × $4) ÷ 1M | $0.0042 | |
| Cost per day | 5,184,000 × $0.0042 | $21,772.80 | Under $25,000. |
| Question path | 2 + 20 + 5 (groups) + 20 (embed) + 10 (search) + 500 | 557 ms | |
| Model load | 200 ÷ 300 | 67% | |
| Availability | Canvas estimate | ≈ 99.88% | Above 99.5%. |

Prices and capacities are the course's example numbers.

**What this tells us:** filtering inside the search costs nothing extra; it's a correctness decision, not a performance one.

## 4. Identify the main flows

1. **Question.** The app server gets the user's tenant and groups from the auth service, embeds the question, and searches with a filter: `tenant = T AND allowed_groups ∩ user_groups ≠ ∅`. The top 5 chunks go to the model.
2. **Document change.** The connector sends the change; the app server queues it; a worker re-chunks, embeds and upserts with the document's tenant and groups.
3. **Permission change.** A queued job updates the `allowed_groups` metadata of all the document's chunks; no re-embedding needed.

**Edge cases**

- **Access removed while a question is in flight:** the answer may use the old permission for a few seconds; acceptable within the one-minute requirement.
- **User in thousands of groups:** filter on a compact list (or a precomputed access ID); very large lists slow filters.
- **Shared documents across tenants:** never; each tenant has its own copy.

## 5. Define APIs or system interfaces

```http
POST /api/assistant/questions
Authorization: Bearer …
{ "question": "What is our travel policy for conferences?" }
200 OK (streamed)
{ "answer": "…", "sources": [ { "documentId": "d_19", "title": "Travel policy" } ] }
```

**Internal:**

- `auth.groups(userId) → { tenantId, groups[] }`
- `vectorDb.query(vector, topK: 5, filter: { tenant: T, allowed_groups: { any: groups } })`
- **Queue message:** `{ "tenantId": "t_8", "documentId": "d_19", "action": "upsert" | "permissions" | "delete" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Vector database | `chunk(id, tenant_id, document_id, allowed_groups[], vector, text)` | Filter fields indexed. |
| Auth service | users, groups, memberships | Source of truth for groups. |
| Queue | index changes | Dead-letter queue. |

## 7. Draw the high-level design

{{diagram}}

**Question path (reads):** App servers → Auth service → Embedding service → Vector database (filtered) → LLM API. 557 ms.

**Change path (writes):** App servers → Index changes queue → Workers → Embedding service and Vector database.

## 8. Deep-dive into the hardest parts

**Why filter inside the search**

If the search returns the 20 nearest chunks from all tenants and then filters, two things go wrong. Forbidden text has already left the database (into memory, logs, maybe the prompt if a filter has a bug). And most of the 20 belong to other tenants, so after filtering only a few remain. Filtering inside the search returns the 5 best *allowed* chunks every time.

**Defense in depth**

- Tenant filter is added by the server from the signed-in user, never from the request.
- A second check after retrieval: every chunk's tenant must equal the user's; a mismatch is logged as a security incident.
- Tests that try to retrieve another tenant's documents run on every release.

**Alternative: an index per tenant.** Strongest isolation and easy deletion, but 5,000 small indexes are harder to run. A common middle ground: separate indexes for the largest customers, a shared filtered index for the rest.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Shared index with filters:** efficient; isolation depends on filters being correct.
- **Permission freshness:** about a minute, via the queue.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Auth service down | "Can't check your access right now" | Fail closed; 2 instances |
| Vector shard down | Nothing | 2 copies of each shard |
| Change worker behind | Permissions update late | Queue age alert |
| Model down | Error message | 15 s timeout |

**Single points of failure:** none on our side; the model provider is the weakest part.

**Security, privacy and abuse protections:** fail closed when groups can't be checked; semantic caches, if added, keyed by tenant and groups; prompts and logs never mix tenants; customers can delete all their data.

## 10. Cover operations and validate the design

**What to watch:** cross-tenant check failures (must be zero), permission-change lag, empty-result rate, cost per tenant.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Never a forbidden document | Filter inside the search + second check |
| Changes within a minute | Queue → workers update metadata |
| 500 million chunks | 5 shards × 2 copies |
| First words within 1.5 s | 557 ms |
| $25,000 a day | $21,772.80 |

**Summary:** the server looks up the user's tenant and groups and the vector database filters by them during the search, so only allowed chunks are ever retrieved.

**Limitations:** correctness depends on group data copied from source systems.

**If requirements grow:** dedicated indexes for the largest tenants; per-tenant encryption keys.
