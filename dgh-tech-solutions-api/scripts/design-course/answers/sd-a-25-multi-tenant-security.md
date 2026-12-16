# Tenant isolation and authentication: model answer

## 1. Clarify the problem and scope

**What we are designing:** authentication and tenant isolation for a B2B app. All customers' data lives in shared tables; a bug in one query showed one company's invoices to another. Each endpoint checks tokens in its own way. We want one place that authenticates, one place that decides permissions, and a database that can't return another tenant's rows.

**Users and main use cases**

- Employees of customer companies (tenants) sign in and work with their company's invoices, customers and reports.
- Our support staff occasionally access a tenant's data, with permission.

**Facts from the question:** 3,000 reads/s, 300 writes/s, p99 of 100 ms or less; shared tables today.

**Assumptions**

- About 2,000 tenants, mostly small, a few large *(assumption)*.
- Sign-in uses an identity provider issuing signed tokens (OpenID Connect) *(assumption)*.
- Each user belongs to one tenant *(assumption)*.

**Out of scope:** the sign-in screens and single sign-on setup per customer.

## 2. Define requirements

**Functional requirements**

1. Authenticate every request in one place (the API gateway).
2. Decide permissions (roles per tenant) in one place (the auth service).
3. The database returns only the current tenant's rows, even if a query forgets the filter.
4. Support staff access is explicit, time-limited and audited.

**Non-functional requirements**

- **Security:** no data visible across tenants *(from the scenario)*.
- **Scale:** 3,000 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** the database should fail over; the graded design lacks it (see step 9).
- **Compliance:** large customers may require stronger isolation *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| API gateway | 3,300 ÷ 50,000 | 6.6% | Token checks are cheap (signature + expiry). |
| Auth service | 3,300 ÷ (2 × 20,000) | 8% | Two copies for redundancy; cache decisions briefly. |
| App servers | 3,300 ÷ (4 × 1,000) | 82.5% (busy) | Five (66%) recommended. |
| Database | 3,000 ÷ 6,000 + 300 ÷ 1,000 | 50% + 30% = 80% | Row-level security adds a small cost per query. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Any request | gateway (token check) + app 20 × 2 (busy) + auth service + SQL 10 | 60 ms, under 100 ms |
| With five app servers | app time no longer doubled | about 40 ms |

**What this tells us:** security checks are cheap: the gateway's token check runs at about 7% and the auth service at 8%. The cost lands on the app servers (82.5%) and the database (80%), where row-level security adds a little to every query. Every request stays around 60 ms, or about 40 ms with a fifth app server, well under the 100 ms target.

## 4. Identify the main flows

1. **Sign in.** The identity provider issues a signed token containing the user id, tenant id and expiry.
2. **Any request.** The gateway verifies the token's signature and expiry, rejects bad ones (401), and forwards the request with the verified user and tenant claims.
3. **Permission check.** The app asks the auth service whether this user may do this action in this tenant (cached for a minute).
4. **Query.** The app opens a database session with `app.tenant_id` set from the verified claim; row-level security policies add the tenant filter to every query.
5. **Support access.** A staff member requests access to a tenant; it is granted for a limited time and every action is logged.

**Edge cases**

- **A request with a tenant id in the URL or body that differs from the token's:** ignored; the token's tenant is the only one used (and the mismatch is logged).
- **A query that forgets `WHERE tenant_id = …`:** row-level security still returns only the session tenant's rows.
- **A background job without a user:** it runs with an explicit tenant context, set per job.
- **Token expired mid-session:** 401; the client refreshes the token.
- **A user removed from the tenant:** the auth service denies them at once, even if their token hasn't expired.

## 5. Define APIs or system interfaces

```
Client → gateway:   Authorization: Bearer <signed token with sub, tenant_id, exp>
Gateway → app:      X-User-Id: u-12, X-Tenant-Id: t-77   (set by the gateway; any such headers from the client are stripped)

App → auth service:
POST /authorize { userId: "u-12", tenantId: "t-77", action: "invoice.read", resource: "inv-9" }
200 { allow: true }  |  200 { allow: false, reason: "role" }

GET /invoices?cursor=…   → 200 { items }  |  401 bad token  |  403 not allowed
```

## 6. Define the data model

```sql
invoices (tenant_id uuid NOT NULL, id uuid, number text, total_cents bigint, …, PRIMARY KEY (tenant_id, id));

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoices
  USING (tenant_id = current_setting('app.tenant_id')::uuid);

-- the app connects as a role that is subject to the policy (not the table owner)
memberships (tenant_id, user_id, role, PRIMARY KEY (tenant_id, user_id))     -- read by the auth service
support_grants (tenant_id, staff_id, expires_at, reason)                      -- time-limited support access
```

Every table carries `tenant_id` first in its keys and indexes, which also keeps each tenant's rows together.

**Access patterns**

- Every request: the gateway verifies the token; the app sets `app.tenant_id` from the verified token on the database connection.
- Every query: row-level security adds `tenant_id = current_setting('app.tenant_id')` automatically, even if the code forgets the filter.
- Permission check: the auth service reads `memberships (tenant_id, user_id)` for the role, with decisions cached briefly.
- Support access: only through a `support_grants` row with an expiry and a reason, and logged.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **API gateway:** the one place that checks the token's signature and expiry, and passes the verified user and tenant on.
- **App servers × 4 (five recommended):** run the business logic with the tenant set on every database connection.
- **Auth service × 2:** decides what each role may do in a tenant.
- **SQL database:** shared tables with `tenant_id` in every key, protected by row-level security policies.

Client → **API gateway** (checks authentication) → **App servers** → **Auth service** (permissions) and **SQL database** (row-level tenant isolation).

**Request flow**

1. The gateway checks the token and rejects anything invalid with `401`.
2. The app asks the auth service whether this role may do this action (`403` if not).
3. It sets the tenant id from the token on the database connection.
4. The database returns only that tenant's rows, about 60 ms in total.

## 8. Deep-dive into the hardest parts

**Row-level security vs schema per tenant vs database per tenant.**

| | Row-level security | Schema per tenant | Database per tenant |
| --- | --- | --- | --- |
| Isolation | Policy in the database; one bug in the policy affects all | Separate tables; a wrong `search_path` leaks | Strongest: separate database and credentials |
| Cost | Lowest; shared resources | Medium | Highest: one database per tenant |
| Operations | One schema to migrate | Thousands of schemas to migrate | Thousands of databases to run, back up, upgrade |
| Noisy neighbors | Shared | Shared | Isolated |
| Fits | Many small tenants | Tens to hundreds of tenants | Large or regulated customers |

A common answer: **row-level security for most tenants**, and **a dedicated database** for the few large or regulated customers that require it.

**Where the tenant id comes from, and why never from the body.** It comes from the **verified token** (or the server-side session), set by the gateway after checking the signature. The request body, URL and headers are written by the client, so an attacker can put any tenant id there. If the server trusts them, changing one id in a request shows another company's data, which is exactly the bug in the scenario. The gateway strips any client-sent `X-Tenant-Id` header, and the app sets the database session's tenant only from the verified claim.

**Alternative considered:** a separate database per tenant. Isolation is the strongest possible, but thousands of databases mean thousands of migrations, backups and connection pools, which is expensive for small customers. It suits a few very large tenants, not all of them.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Central gateway and auth service:** consistent checks, but two more components on the path (and a few milliseconds).
- **Row-level security:** a strong safety net, but policies must be tested, and admin tools need an explicit way to bypass them safely.
- **Shared database:** cheap, but one tenant's heavy reports can slow others; the database is also a single point of failure without failover (writes 99.89% on the canvas).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Auth service down | Requests denied (fail closed) | Two copies; short-lived cached decisions. |
| Identity provider down | No new sign-ins; existing tokens work until expiry | Provider's own redundancy. |
| Database primary down | Errors | Add automatic failover. |
| A policy is missing on a new table | Possible leak | Migration check that fails the build if a tenant table has no policy. |

**Availability:** the question sets no availability target. Auth fails closed: if both auth copies are down, requests are denied rather than allowed, and short-lived cached decisions soften that. The database primary is the single point of failure; automatic failover is the next step.

**Security, privacy and abuse protections**

- **Fail closed:** if a permission can't be checked, deny.
- **Automated tests** that try to read other tenants' data through every endpoint.
- **Audit log** of all support access and permission changes.
- **Rate limits per tenant** so one tenant can't exhaust shared capacity.
- **Least privilege:** the app's database role can't disable row-level security.

## 10. Cover operations and validate the design

**What to watch**

- `401` and `403` rates (a spike can mean an attack or a broken release).
- Auth service latency and cache hit rate.
- Support access grants.
- Cross-tenant test results in CI, and database load (80%).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Authenticate every request | API gateway verifies tokens. |
| Central permissions | Auth service, roles per tenant. |
| Database isolates tenants | Row-level security on every tenant table. |
| Tenant id is trustworthy | From the verified token only. |
| 3,000 reads/s, 300 writes/s | Gateway 7%, auth 8%, app 82.5%, database 80%. |
| p99 ≤ 100 ms | Canvas estimate: 60 ms (about 40 ms with five app servers). |

**Summary:** authenticate once at the gateway, decide permissions in an auth service, take the tenant id only from the verified token, and let the database enforce tenant isolation with row-level security so a forgotten filter can't leak data.

**Next improvement:** a fifth app server and database failover, and a CI test that signs in as two tenants and checks that neither can read the other's data on every endpoint.

**Limitations:** shared database resources (noisy neighbors); the database lacks failover; row-level security protects data access, not every other kind of bug (for example, files in object storage need their own checks).

**If requirements grow:** a dedicated database for large tenants, per-tenant encryption keys, database failover, and a fifth app server.
