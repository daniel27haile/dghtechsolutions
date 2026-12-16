# A personal notes app: model answer

## 1. Clarify the problem and scope

**What we are designing:** a notes app where people sign in and create, edit, view and delete their own notes.

**Users and main use cases**

- A signed-in user lists their notes, opens one, edits it, deletes it.
- A user signs in and out.

**Facts from the question:** sessions are currently kept in server memory, and the design has single points of failure. The load is 800 reads/s and 200 writes/s.

**Assumptions**

- Notes are private: no sharing *(assumption)*.
- A note is plain text up to 100 KB; the average is 2 KB *(assumption)*.
- About 1 million users, each with about 100 notes *(assumption, for storage)*.
- Sign-in itself (passwords, reset emails) is handled by an existing login component *(assumption)*.

**Out of scope:** sharing, attachments, offline editing and syncing between devices.

## 2. Define requirements

**Functional requirements**

1. Sign in; every request after that is tied to the signed-in user.
2. Create, list, view, edit and delete your own notes.
3. Nobody can read or change another user's notes.

**Non-functional requirements**

- **Scale:** 800 reads/s and 200 writes/s *(from the question)*.
- **Latency:** p99 of 150 ms or less *(from the question)*.
- **Availability:** 99.9% *(from the question)*, with no single point of failure *(from the task)*.
- **Durability:** a saved note is never lost *(assumption; it's someone's writing)*.
- **Security:** HTTPS everywhere; sessions can't be forged *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App load | 1,000 req/s ÷ (2 × 1,000) | 50% per instance | Two instances suffice; if one fails, the other runs at 100% (tight, but survives). |
| Database primary | 400 reads ÷ 3,000 + 200 writes ÷ 1,000 | 13% + 20% ≈ 33% | One primary handles all writes easily. |
| Storage | 1 M users × 100 notes × 2 KB | ≈ 200 GB | Fits one SQL database. |
| Latency (p99 estimate) | LB 2 + app 20 + database 10 | 32 ms | Meets 150 ms. |
| Availability (writes) | 0.9999 × (1 − 0.005²) × 0.9999 | ≈ 99.98% | Meets 99.9%. |
| Availability (reads) | same, reads from either database copy | ≈ 99.99% | Meets 99.9%. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the load is modest (app servers 50% busy, database 33%), so one database is enough for capacity. The parts that matter are elsewhere: two app servers and a database replica with failover to reach 99.9%, and an index on `(user_id, updated_at)` so a user's list stays fast as the notes table grows to hundreds of millions of rows.

## 4. Identify the main flows

1. **Sign in.** The user sends email and password; the app server checks them and returns a signed session cookie.
2. **List or open notes.** Each request carries the cookie; the app server reads the user id from it and fetches only that user's notes.
3. **Create, edit or delete a note.** The app server checks the note belongs to the user, then writes the change to the database primary.

**Edge cases**

- **Editing the same note on two devices:** each save carries the note's version; a save based on an old version gets 409 and the app shows the newer text.
- **Opening someone else's note id:** returns 404 (not 403), so ids reveal nothing.
- **Session expired:** 401; the app asks the user to sign in again without losing the unsaved text.
- **Deleting by mistake:** notes are soft-deleted for 30 days and can be restored *(assumption)*.

## 5. Define APIs or system interfaces

All endpoints need a valid session; the user is taken from the session, never from the request body.

| Method and path | Body | Success | Errors |
| --- | --- | --- | --- |
| `GET /notes?cursor=…` | | `200 { notes: [{ id, title, updatedAt }], nextCursor }` | `401` |
| `GET /notes/{id}` | | `200 { id, title, body, updatedAt }` | `401`, `404` |
| `POST /notes` | `{ title, body }` | `201 { id, updatedAt }` | `400`, `401` |
| `PUT /notes/{id}` | `{ title, body, updatedAt }` | `200 { updatedAt }` | `400`, `401`, `404`, `409` |
| `DELETE /notes/{id}` | | `204` | `401`, `404` |

- **404 for someone else's note**, not 403: a 403 would confirm that the note exists.
- **409 Conflict** on `PUT` if the note changed since the client loaded it (the client sends the `updatedAt` it saw). This stops an old browser tab silently overwriting newer edits.
- `PUT` and `DELETE` are naturally idempotent: repeating them has the same effect.

## 6. Define the data model

```
users(id PK, email UNIQUE, password_hash, created_at)
notes(
  id          bigint PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id),
  title       varchar(200),
  body        text,
  updated_at  timestamp NOT NULL
)
INDEX notes_user_updated ON notes (user_id, updated_at DESC)
```

**Access patterns**

- List: `WHERE user_id = :me ORDER BY updated_at DESC LIMIT 50`, served by the index.
- Open, edit, delete: `WHERE id = :id AND user_id = :me`. The `user_id` condition is what enforces privacy.

**Sessions:** a signed session token in an HTTP-only, secure cookie *(choice explained in section 8)*. Nothing about the session is stored in an app server's memory.

**Why SQL:** structured, per-user data, simple queries, transactions, and 200 GB is comfortable for one database.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads requests over the app servers and health-checks them.
- **App server × 2, stateless:** any server can handle any request because the session travels with the request (the signed cookie). Two copies remove the app tier's single point of failure.
- **SQL database with 1 replica and automatic failover:** survives the primary failing (availability requirement).

**Read flow (open a note)**

1. The browser sends `GET /notes/42` with the session cookie.
2. The load balancer forwards it to either app server.
3. The server checks the cookie's signature and expiry and gets `user_id = 7`.
4. It runs `SELECT … WHERE id = 42 AND user_id = 7`. No row → `404`.
5. About 32 ms in total.

**Write flow (edit)**

1. `PUT /notes/42` with the new text and the `updatedAt` the client saw.
2. The server runs `UPDATE notes SET … WHERE id = 42 AND user_id = 7 AND updated_at = :seen`.
3. One row updated → `200`; zero rows → check whether it's missing (`404`) or changed (`409`).

## 8. Deep-dive into the hardest parts

**Making the servers stateless**

With sessions in memory, a user who signed in on server A appears logged out when the load balancer sends the next request to server B, and a crash or deploy logs out everyone on that server. Options:

| Option | How it works | Fit |
| --- | --- | --- |
| Signed session cookie (chosen) | The server signs `{ userId, expiry }`; any server can verify it. | No extra store; simple. Sign-out needs a short expiry or a revoke list. |
| Shared session store (cache or database) | The cookie holds a random id; servers look it up. | Easy to revoke sessions; adds one lookup per request and a component to keep available. |
| Sticky sessions | The load balancer pins a user to one server. | Avoid: uneven load, and a server failure still logs people out. |

We choose the signed cookie (HTTP-only so page scripts can't read it, Secure so it only travels over HTTPS, short expiry with silent refresh).

**Stopping users reading each other's notes**

Authorization is done in the query itself: every query includes `user_id = :me`, where `:me` comes from the verified session. A common bug is trusting an id from the URL or the body. Tests should try to open another user's note and expect `404`.

**Alternative considered:** keeping sessions in each app server's memory (simple, no cookie signing). Rejected: the load balancer may send the next request to the other server, which would not know the user, and a server restart would sign everyone out. A signed session cookie works with any server.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Signed cookies:** no session store to run, but revoking a session before it expires needs a small deny-list. Short expiries (for example 1 hour, refreshed automatically) limit the risk.
- **Two app servers:** enough for redundancy. If one fails, the other runs at 100%, which is acceptable for the short time until it's replaced; a third would add headroom.
- **Asynchronous replication:** a database failover could lose the last moment of edits; acceptable for this app, and a client can resend.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One app server | Nothing (sessions aren't lost: they're in the cookie) | Health check removes it. |
| Database primary | About 30 s of failed saves; reading continues | Automatic failover; the editor retries the save. |
| Two tabs editing one note | The older tab gets `409` and is asked to reload | Optimistic locking with `updated_at`. |

**Availability:** load balancer 99.99% × two app servers side by side (1 − 0.005²) × database with failover 99.99% gives about **99.98% for writes** and **99.99% for reads**, above the 99.9% target. A failover pauses writes for a few seconds; the client retries.

**Security, privacy and abuse protections**

- **Every query filters by the signed-in user's id** taken from the session, never from the request body.
- **Passwords hashed** with a slow algorithm (bcrypt or Argon2); login attempts rate-limited.
- **Cookies are HttpOnly, Secure and SameSite,** which protects against stolen sessions and cross-site requests.
- **Notes are private data:** encrypted at rest and in backups; staff access is logged.

## 10. Cover operations and validate the design

**What to watch**

- Error rate (5xx) and p99 per endpoint; alert if 5xx is above 1% for 5 minutes or p99 above 200 ms.
- Healthy app servers behind the load balancer; alert if fewer than 2.
- Database: replication lag (alert above a few seconds), failover events, primary CPU.
- `401` and `404` rates: a sudden spike can mean someone guessing note ids, or a client bug.
- Logs: one line per request with user id, route, status and time; never the note text.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Sign in, CRUD on notes | Five endpoints with session checks. |
| Only your own notes | `user_id = :me` in every query; `404` otherwise. |
| 800 reads/s, 200 writes/s | App 50% busy; database primary about 33%. |
| p99 ≤ 150 ms | Canvas estimate: about 32 ms. |
| 99.9%, no single point of failure | 2 stateless app servers, database failover: ≈ 99.98%. |
| Durability | Database on disk with a replica. |

**Summary:** stateless app servers (sessions in signed cookies) behind a load balancer, plus a failover database, give a simple, private and highly available notes app.

**Next improvement:** add a third app server for headroom, full-text search over notes, and daily backups for recovering accidentally deleted notes.

**Limitations:** one database primary takes all writes; no sharing between users and no offline editing.

**If requirements grow:** more app servers and read replicas; shard by user id when one primary is not enough; add sharing with explicit permissions.
