# Notification preferences without lost updates: model answer

## 1. Clarify the problem and scope

**What we are designing:** storage and an API for users' notification preferences (email on/off, push on/off, quiet hours…). Users change them from their phone and laptop; when two changes land together, one quietly overwrites the other.

**Users and main use cases**

- A user views and changes their preferences from any device.
- The notification system reads preferences before sending.

**Facts from the question:** 1,000 reads/s, 200 writes/s, p99 of 100 ms or less, availability of 99.9% or better.

**Assumptions**

- About 10 preferences per user *(assumption)*.
- Conflicts are rare (the same user editing on two devices within a second or two) but must never be silent *(assumption)*.

**Out of scope:** sending the notifications themselves.

## 2. Define requirements

**Functional requirements**

1. Read a user's preferences.
2. Change one or more preferences.
3. Never silently lose a concurrent change *(from the question)*.

**Non-functional requirements**

- **Scale:** 1,000 reads/s and 200 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** at least 99.9% with no single point of failure *(from the question and task)*.
- **Consistency:** after a successful change, the user sees it on their next read *(assumption: read from the primary)*.
- **Security:** a user can change only their own preferences *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Database load | 1,000 ÷ (2 × 3,000) + 200 ÷ 1,000 | 17% + 20% ≈ 37% | Primary + replica with failover; room to spare. |
| App servers | 1,200 ÷ 2,000 | 60% | Two instances (also needed for no single point of failure). |
| Conflict retries | rare (well under 1% of writes) | | Optimistic concurrency's retry cost is negligible. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write | 2 + 20 + 10 | 32 ms, under 100 ms |
| Availability (canvas) | 2 app servers, database with failover | reads ≈ 99.99%, writes ≈ 99.98% |

**What this tells us:** the load is light (database 37%, app servers 60%), and conflicts are rare, so the design doesn't need locks or extra capacity. What it needs is a version check on every update so that the rare conflict is detected instead of silently overwriting a change.

## 4. Identify the main flows

1. **Read preferences.** The app returns the user's preferences with their current version.
2. **Change a preference.** The client sends the change with the version it read; the database updates only if the version still matches, and adds 1.
3. **Conflict.** If another device saved first, the update matches no row; the app returns 409 with the latest values, and the client reapplies the user's change and retries.

**Edge cases**

- **Two devices change different settings at once:** with per-field updates (PATCH), the client simply retries on 409 and both changes survive.
- **Two devices change the same setting:** the later retry wins, but only after seeing the other value (no silent loss).
- **A user with no saved preferences:** defaults are returned with version 0.
- **Retries after a timeout:** the client re-reads first, so it never overwrites with stale data.

## 5. Define APIs or system interfaces

```
GET   /me/preferences
200 { "version": 7, "emailDigest": true, "pushMarketing": false, "quietHours": "22:00-07:00" }
ETag: "7"

PATCH /me/preferences
If-Match: "7"
{ "pushMarketing": true }
200 { "version": 8, ... }
409 { "error": "version_conflict", "current": { "version": 8, ... } }
```

- **ETag / If-Match** carries the version the client last saw. A mismatch means someone else changed the preferences first.
- `PATCH` sends only the changed fields, not the whole object, which already avoids overwriting fields the client didn't touch.
- Errors: `409` conflict (the client re-applies its change on the new version), `400` invalid value, `401` not signed in.

## 6. Define the data model

**Option chosen: one row per preference.**

```
preferences(
  user_id     bigint NOT NULL,
  name        text NOT NULL,          -- 'emailDigest', 'pushMarketing', ...
  value       text NOT NULL,
  version     int NOT NULL,
  updated_at  timestamp NOT NULL,
  PRIMARY KEY (user_id, name)
)
```

Reading all preferences is one indexed range read on `user_id`. A per-user `version` (the highest of the rows, or a separate `preference_sets(user_id, version)` row) backs the ETag.

**Access patterns**

- Read preferences: `preferences WHERE user_id = ?`, one indexed range read; the highest `version` becomes the ETag.
- Change one preference: `UPDATE preferences SET value = ?, version = version + 1 WHERE user_id = ? AND name = ? AND version = ?`; 0 rows changed means a conflict (`409`).
- A preference never set: no row; the default is returned with version 0, and the first save inserts it.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads requests from phones and laptops over the app servers.
- **App servers × 2:** check `If-Match`, run the version-checked update and return `409` with the current values on a conflict.
- **SQL database (primary + failover replica):** stores one row per preference with its version; the failover replica keeps it available.

Client → Load balancer → 2 App servers → SQL database (primary + replica with automatic failover), with **optimistic concurrency** set on the database.

**Write flow**

1. The client sends the changed fields with `If-Match: <version>`.
2. The app updates with a version check (section 8).
3. If no row matched → `409` with the current values. The client re-applies the user's change on the fresh values (or shows "changed on another device").

**Read flow**

1. The app asks for `GET /me/preferences`.
2. The app server reads the user's preference rows and returns them with the version as an `ETag`.
3. About 32 ms in total (2 + 20 + 10).

## 8. Deep-dive into the hardest parts

**Two concurrent updates, step by step.** Both devices read version 7: `emailDigest = true, pushMarketing = false`.

*Last-write-wins (the bug):*

1. Phone sends the **whole object** with `emailDigest = false`.
2. Laptop sends the **whole object** with `pushMarketing = true` (and the old `emailDigest = true`).
3. The laptop's write lands last: `emailDigest` is back to `true`. The phone's change is **silently lost**.

*Optimistic concurrency (the fix):*

```
UPDATE preference_sets SET version = 8, ... WHERE user_id = ? AND version = 7
```

1. Phone's update matches version 7 → succeeds, version becomes 8.
2. Laptop's update says `version = 7` → matches **0 rows** → `409`.
3. Laptop reloads (version 8, `emailDigest = false`), re-applies `pushMarketing = true` → version 9. Both changes survive.

"Optimistic" means we don't lock in advance; we assume conflicts are rare and check at write time. **Row locks** (`SELECT … FOR UPDATE`, which makes the second writer wait) would also prevent the lost update. But they hold locks during the request, and they don't help when the conflict spans two separate HTTP requests (read on one screen, save later). Version checks do.

**Would one row per preference avoid most conflicts?** Yes. If the phone changes `emailDigest` and the laptop changes `pushMarketing`, they update **different rows**, so there's no conflict to detect. A true conflict remains only when both change the *same* preference, and then the version check on that row (`WHERE user_id = ? AND name = ? AND version = ?`) catches it. Combined with `PATCH` (only changed fields), this makes 409s very rare.

**Alternative considered:** last-write-wins with the whole object (what the app did before). It is the simplest, but a save from one device overwrites changes made on another without anyone noticing, which is exactly the bug in the question.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Optimistic concurrency:** no locks and fast in the normal case; clients must handle `409` (reload and retry).
- **Row per preference:** fewer conflicts and easy to add new preferences; reading needs a few rows instead of one (cheap with the primary key).
- **Primary + failover replica:** needed for 99.9% with no single point of failure; costs a second database machine.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Concurrent edits | One device gets `409` and re-applies | Version check; nothing lost silently. |
| Primary database down | Writes pause for seconds during failover | Automatic failover; client retries. |
| Replica lag after failover | Possibly a very recent change missing if replication was asynchronous | Use synchronous replication to the standby, or accept the small risk and let users re-save. |
| One app server down | The other runs at about 120% at peak | Add a third instance to survive a failure at peak. |

**Availability:** load balancer 99.99% × two app servers (99.9975%) × database with failover 99.99% gives about **99.98% for writes** and **99.99% for reads** on the canvas, above the 99.9% target.

**Security, privacy and abuse protections**

- **Users change only their own preferences** (user id from the session).
- **Legal settings** (marketing consent) are logged with time and source for compliance.
- **Validation** of quiet hours and channel values.

## 10. Cover operations and validate the design

**What to watch**

- `409` rate: a sudden rise suggests a client bug sending stale versions.
- Write p99 (alert above 100 ms) and error rate.
- Database failovers and replication lag.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Read and change preferences | `GET` and `PATCH` with ETag. |
| No silently lost changes | Optimistic concurrency (version check) + `409`. |
| 1,000 reads/s, 200 writes/s | Database 37%, app 60%. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms. |
| 99.9%, no single point of failure | Two app servers, database failover; canvas ≈ 99.98%+. |

**Summary:** send only changed fields, store one row per preference, and guard every update with a version check so concurrent changes are either merged or reported, never lost.

**Next improvement:** a third app server for headroom, and synchronous replication to the standby so a failover can't lose a just-saved change.

**Limitations:** conflicts are resolved by retrying, which suits low write rates.

**If requirements grow:** cache preferences for the notification service, and per-channel preference records.
