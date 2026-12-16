# Managing and rotating secrets: model answer

## 1. Clarify the problem and scope

**What we are designing:** how services get and rotate their secrets. Today the database passwords and the email provider's API key sit in a config file in the repository; a contractor who left last year still knows them, and changing them means redeploying everything.

**Users and main use cases**

- App servers need the database password; workers need the email provider key.
- Engineers rotate secrets regularly, and immediately after a leak.
- Security staff audit who read which secret.

**Facts from the question:** 1,000 reads/s, 100 writes/s, p99 of 100 ms or less; rotation every 90 days or less.

**Assumptions**

- Services run on a cloud platform that gives each one an identity (for example an IAM role) *(assumption)*.
- Rotation every 30 days *(assumption; stricter than the 90-day requirement)*.

**Out of scope:** user passwords (a different problem: hashing).

## 2. Define requirements

**Functional requirements**

1. Store every secret in a secrets manager, not in code or config files.
2. Services fetch secrets at start-up using their platform identity.
3. Rotate secrets at least every 90 days, without downtime.
4. Revoke a leaked secret quickly.
5. Record every secret read.

**Non-functional requirements**

- **Security:** least privilege (each service reads only its secrets); no secret in the repository *(from the scenario)*.
- **Availability:** rotation and a secrets manager blip must not cause outages *(assumption)*.
- **Scale and latency:** 1,000 reads/s, 100 writes/s, p99 ≤ 100 ms *(from the question)*; secrets are fetched rarely, not per request.
- **Auditability:** every read and change logged *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Secret reads | 5 instances × a few secrets ÷ 5-minute refresh | ≈ 0.05/s | Negligible load on the secrets manager. |
| App servers | 1,100 ÷ (2 × 1,000) | 55% | |
| Database | 1,000 ÷ 6,000 + 100 ÷ 1,000 | 17% + 10% = 27% | |
| Workers | 100 ÷ (3 × 50) | 67% | |
| Rotation window | both credentials valid while services refresh | ≈ 10 minutes | Longer than the cache refresh (5 minutes). |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read | LB 2 + app 20 + SQL 10 | 32 ms, under 100 ms |
| Write (and queue an email) | 2 + 20 + 10 + enqueue 5 | 37 ms |

Secrets are not fetched on the request path, so they add no latency.

**What this tells us:** the secrets manager's load is tiny (about 0.05 reads a second with a 5-minute cache), so the design is about process, not capacity. The one number that matters is the rotation window: both credentials stay valid for about 10 minutes, longer than the 5-minute cache refresh, so every service picks up the new secret before the old one is revoked.

## 4. Identify the main flows

1. **Start-up.** A service authenticates to the secrets manager with its platform identity, reads only the secrets it is allowed, and keeps them in memory (refreshing every 5 minutes).
2. **Normal requests.** App servers use the cached database credential; workers use the cached email key.
3. **Rotation (every 30 days).** The secrets manager creates a new credential, keeps both valid, services pick up the new one on their next refresh, then the old one is revoked.
4. **Leak response.** Rotate immediately (same flow, shorter window) and check the audit log for use of the old secret.

**Edge cases**

- **A service still using the old password when it is revoked:** connections fail. Prevent by keeping both valid longer than the refresh interval, and by retrying once with a freshly fetched secret on an authentication error.
- **Secrets manager unavailable:** services keep their cached secrets; new instances can't start until it returns (alert).
- **A secret accidentally logged:** log redaction, and rotate it.
- **The old repository still contains secrets in its history:** rewrite history and, more importantly, rotate every exposed secret (assume they are known).

## 5. Define APIs or system interfaces

```
Service → secrets manager (authenticated by the service's platform identity, no stored credential):
GET /secrets/prod/orders-db        → 200 { username, password, version: "v14" }
GET /secrets/prod/email-api-key    → 403 (the app servers aren't allowed this one)

Rotation (run by the secrets manager on schedule):
1. createSecret(v15)   2. setSecret in the database (new user or password)   3. testSecret   4. finishSecret (v15 current, v14 previous)
5. after the overlap window: revoke v14
```

## 6. Define the data model

- **Secret:** `name` (`prod/orders-db`), `versions` (current, previous), `rotation_days: 30`, `last_rotated_at`.
- **Access policy:** `orders-app` role → read `prod/orders-db`; `email-worker` role → read `prod/email-api-key`. Nothing else.
- **Audit record:** `who (role), which secret, which version, when, from where`.

For the database, use **two database users** (`app_a`, `app_b`) and rotate them alternately, so one is always valid while the other changes.

**Access patterns**

- Start-up: a service authenticates with its platform identity and reads its secrets.
- Every 5 minutes: refresh the cached secrets; on an authentication error, refresh at once and retry.
- Rotation: set a new password on the idle database user (`app_b` while `app_a` is in use), publish it, wait 10 minutes, then retire the old one.
- Every read is written to the audit log with the identity that made it.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 2:** serve requests using database credentials from the secrets manager.
- **Queue and workers × 3:** send emails using the provider key from the secrets manager.
- **Secrets manager:** stores every secret, rotates them every 30 days and logs each read; services authenticate with platform identity.
- **Database (two app users, `app_a` and `app_b`):** rotated alternately, so one is always valid.
- **Email provider:** its API key is rotated the same way.

- **Serving:** Client → LB → App servers → Database; App → Queue → Workers → Email provider.
- **Secrets:** App servers and Workers → **Secrets manager** (rotation every 30 days), authenticated by platform identity.

**Rotating the database password**

1. The secrets manager sets a new password on the idle user (`app_b`).
2. It publishes `app_b` as the current credential.
3. Services pick it up within 5 minutes and open new connections with it.
4. After the 10-minute window, it disables `app_a`'s password; the next rotation goes the other way.

## 8. Deep-dive into the hardest parts

**Rotating a database password without downtime.** Changing a password in place breaks every service still using the old one. Instead, have **two valid credentials during the switch**:

1. The database has two users, `app_a` (in use) and `app_b`.
2. Rotation sets a new password on `app_b` and stores it as the current secret.
3. Services refresh within 5 minutes and open new connections as `app_b`; existing connections finish their work.
4. After the overlap window, `app_a`'s password is changed (it becomes the spare for next time).

At every moment at least one valid credential is in use, so nothing fails. The same idea works for API keys: providers let you have two active keys; create the new one, switch, delete the old one.

**How services prove who they are (no secret to get secrets).** If a service needed a password to read the secrets manager, that password would itself be a secret in a file: the same problem again. Instead, the platform gives each workload an **identity** (an IAM role, a Kubernetes service account) with short-lived credentials it rotates automatically. The secrets manager trusts that identity and checks the access policy. No long-lived credential is stored anywhere.

**Alternative considered:** keep secrets in encrypted config files and rotate them by redeploying. It is better than plain text in the repository, but the decryption key is itself a secret in a file, every rotation still means redeploying everything, and nobody can see who read which secret.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Secrets manager:** central control, rotation and audit, but one more dependency (mitigated by caching).
- **Frequent rotation:** a leaked secret is useful for less time, but rotation must be fully automated and tested.
- **Caching secrets in memory:** resilience to brief outages, but a revoked secret keeps working in a service until its next refresh (5 minutes).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Secrets manager down | Nothing (cached secrets) | New instances wait; alert. |
| Rotation fails halfway | Nothing (old credential still valid) | Rotation retries; alert after a failure. |
| A service misses the refresh | Its database connections fail after revocation | Retry with a fresh secret on auth errors; longer overlap. |
| Secret leaked | Nothing yet | Immediate rotation; audit log review. |

**Availability:** the question sets no availability target. Services cache their secrets, so a secrets-manager outage doesn't affect running instances; only new instances wait. A rotation that fails halfway leaves the old credential valid, so it never breaks traffic.

**Security, privacy and abuse protections**

- **Least privilege:** each service reads only its own secrets; engineers don't read production secrets day to day.
- **Remove secrets from the repository and its history,** and add a secret scanner to CI so it doesn't happen again.
- **Rotate everything the contractor knew, now;** remove leavers' access on their last day as a standard process.
- **Audit and alert** on unusual secret reads (a new identity, an unusual time).

## 10. Cover operations and validate the design

**What to watch**

- Age of each secret (alert past 30 days).
- Rotation successes and failures.
- Secret reads by identity.
- Authentication errors at the database and email provider after rotations; secret-scanner findings in CI.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| App servers and workers use a secrets manager | App → secrets manager, Workers → secrets manager. |
| Rotation ≤ 90 days | Every 30 days, automated. |
| No downtime on rotation | Two valid credentials during the switch. |
| No stored secret to get secrets | Platform identity. |
| 1,000 reads/s, 100 writes/s | App 55%, database 27%, workers 67%. |
| p99 ≤ 100 ms | Canvas estimates: 32 ms reads, 37 ms writes. |

**Summary:** move every secret into a secrets manager, let services authenticate with their platform identity, cache secrets briefly, rotate automatically with two valid credentials during each switch, audit every read, and rotate everything that was ever in the repository.

**Next improvement:** short-lived, generated database credentials (a new user per service instance, valid for hours) instead of rotated shared passwords.

**Limitations:** cached secrets stay usable for minutes after revocation; the secrets manager is a dependency for starting new instances.

**If requirements grow:** dynamic, short-lived database credentials issued per service (minutes instead of days), and the same approach for certificates.
