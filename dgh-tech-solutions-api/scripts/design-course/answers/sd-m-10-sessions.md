# Storing user sessions: model answer

## 1. Clarify the problem and scope

**What we are designing:** where signed-in sessions live. Every request checks the user's session. Today sessions sit in each app server's memory, so a deployment signs everyone out, and users bounce between "signed in" and "signed out" as the load balancer sends them to different servers.

**Users and main use cases**

- A user signs in once and stays signed in across requests, servers and deployments.
- A user signs out, or is signed out everywhere (password change, stolen device).

**Facts from the question:** 8,000 reads/s (session checks), 200 writes/s (sign-ins, sign-outs, refreshes), p99 of 50 ms or less, availability of 99.9% or better.

**Assumptions**

- Sessions last 30 minutes of inactivity, extended on use *(assumption)*.
- About 500,000 active sessions at peak *(assumption)*.
- 99% of session lookups find a session *(assumption: the rest are expired or signed out)*.

**Out of scope:** the sign-in method itself (passwords, single sign-on, two-factor).

## 2. Define requirements

**Functional requirements**

1. Create a session on sign-in.
2. Check the session on every request.
3. Sign out one session, or all of a user's sessions.
4. Expire idle sessions.

**Non-functional requirements**

- **Scale:** 8,000 reads/s and 200 writes/s *(from the question)*.
- **Latency:** p99 of 50 ms or less *(from the question)*; the session check itself should be about 1 ms.
- **Availability:** at least 99.9% with no single point of failure *(from the question)*.
- **Stateless app servers:** any server can handle any request *(from the task)*.
- **Durability:** sessions survive restarts of app servers and of the session store *(from the task)*.
- **Security:** session ids are long random values, sent only in secure, HttpOnly cookies; sign-out takes effect immediately *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Session memory | 500,000 × ~500 B | ≈ 250 MB | Fits easily in memory. |
| Session store load | 8,200 ÷ (2 nodes × 50,000) | ≈ 8% | Two nodes, needed for availability rather than capacity. |
| Users database | 200 ÷ 1,000 | 20% | Only sign-ins (password checks) and session creation. |
| App servers | 8,200 ÷ 11,000 | ≈ 75% | 11 instances. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Request with session check | 2 + 20 + 1 | 23 ms, under 50 ms |
| Sign-in | 2 + 20 + 1 + 10 | 33 ms |
| Availability (canvas) | 11 app servers, 2 session nodes, database with failover | reads ≈ 99.99%, writes ≈ 99.98% |

**What this tells us:** all active sessions fit in about 250 MB, and checking one takes a single cache read, so a two-node session store is only about 8% busy. Its second node is for availability. Moving sessions out of the app servers' memory is what makes them stateless, and that fixes both the deploy sign-outs and the bouncing.

## 4. Identify the main flows

1. **Sign in.** The app checks the password, creates a random session id, stores it in the shared session cache with a TTL, and sets a secure cookie.
2. **Every request.** The app reads the cookie, looks up the session (about 1 ms), and extends its TTL now and then.
3. **Sign out (one or all devices).** Delete that session, or every session listed for the user.

**Edge cases**

- **Deploys and restarts:** sessions live in the cache, so no one is signed out.
- **Session cache node fails:** the replica takes over; at worst some users sign in again.
- **Password changed:** all other sessions are deleted.
- **Two tabs extending the TTL at once:** harmless; both set the same expiry.

## 5. Define APIs or system interfaces

```
POST /sessions { email, password }
201  Set-Cookie: sid=K3p…(256-bit random); Secure; HttpOnly; SameSite=Lax; Path=/
401  { "error": "invalid_credentials" }      429 too many attempts

DELETE /sessions/current            → 204   (sign out here)
DELETE /users/me/sessions           → 204   (sign out everywhere)
```

Every other request carries the `sid` cookie; the app looks it up. Missing or expired → `401`, and the client shows the sign-in page.

## 6. Define the data model

**Session store (replicated, persistent cache):**

```
key:   session:{sid}
value: { userId: 81, createdAt, lastSeenAt, ip, userAgent, roles: ["member"] }
TTL:   1,800 s (30 minutes), extended on use
```

```
key:   user_sessions:{userId}     →  set of sids   (for "sign out everywhere")
```

**What a session holds:** enough to authorize a request without a database call: the user id, roles, and when it was created and last used. No passwords or payment data.

**How long:** 30 minutes idle, and an absolute maximum (for example 7 days) after which the user must sign in again.

**Users database (SQL):** `users(id, email UNIQUE, password_hash, ...)`. It's used only at sign-in, so the App server → database link carries writes and sign-in reads only.

**Access patterns**

- Every request: `GET session:{sid}` (8,200/s), then extend the TTL at most once a minute.
- Sign-in: check `users` by email in the database, then `SET session:{sid}` and add the sid to `user_sessions:{userId}`.
- Sign out everywhere: read the set, delete each session.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** sends each request to any app server; no sticky sessions.
- **App servers × 11 (stateless):** keep nothing between requests; read the session from the store.
- **Session store (2 nodes, replicated, persistent):** holds every active session; survives a node failure and a restart.
- **Users database (primary + failover replica):** passwords and accounts, used only at sign-in.

Client → Load balancer → 11 **stateless** App servers → **Session store** (two nodes, replicated, persistent) for every request; Users database (primary + failover replica) only for sign-ins.

**Sign-in flow**

1. The user signs in; an app server checks the password against the users database.
2. It creates a random `sid` and writes `session:{sid}` to the session store (TTL 30 minutes).
3. It sets the cookie with the `sid`. About 33 ms.

**Every request**

1. Any app server reads `session:{sid}` from the store (about 1 ms).
2. If found, it extends the TTL (at most once a minute, to save writes) and continues; if not, it answers `401`.
3. About 23 ms in total, whichever server the load balancer picked.

**Sign out everywhere**

1. The app reads the set `user_sessions:{userId}`.
2. It deletes every `session:{sid}` in it, then the set itself.

"Stateless" means a server keeps nothing about a user between requests, so deployments, restarts and load-balancer choices no longer sign anyone out.

## 8. Deep-dive into the hardest parts

**Server-side sessions vs signed tokens (JWT)**

| | Server-side session (chosen) | Signed token (JWT) |
| --- | --- | --- |
| What the client holds | A random id | The data itself, signed by the server |
| Check per request | One store lookup (≈ 1 ms) | Verify the signature, no lookup |
| Sign out / sign out everywhere | Easy: delete the record; takes effect immediately | Hard: a token stays valid until it expires unless you keep a deny-list, which is a lookup again |
| Change roles instantly | Easy: update the record | Only after the token expires |
| Scaling | Needs a highly available store | No shared store needed |

For a product where "sign out everywhere" must work immediately, server-side sessions are simpler and safer. A common hybrid is a short-lived JWT (5 minutes) plus a refresh token checked against the server.

**Making the store survive restarts and failures.** A plain in-memory cache loses everything on restart, which signs everyone out again. So the session store:

- runs as **two or more nodes with replication**, so each session exists on two nodes;
- is **persistent** (for example append-only file writes), so a full restart reloads sessions;
- **fails over** automatically when a primary node dies.

Replication is usually asynchronous: a session created a moment before a node dies may be lost, and that user signs in again. That's acceptable; losing all sessions is not.

**Alternative considered:** keeping sessions in memory and using sticky sessions (the load balancer always sends a user to the same server). It stops the bouncing, but a deploy or crash still signs out that server's users, and load spreads unevenly. A shared store fixes both.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **One store lookup per request:** about 1 ms, in exchange for instant sign-out and simple app servers.
- **Persistent, replicated store:** more costly than a simple cache, but required by "survives restarts".
- **Sliding expiry:** convenient for users; the absolute 7-day maximum limits the risk from a stolen cookie.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| App server restart or deployment | Nothing | Stateless servers; sessions are in the store. |
| One session node down | Nothing (or a very recent session lost) | The replica takes over. |
| Whole session store restarts | Short pause | Persistence reloads sessions. |
| Users database down | Already signed-in users unaffected; new sign-ins wait for failover | Failover to the replica. |
| Stolen session cookie | Attacker uses the session | HttpOnly + Secure cookies, absolute expiry, sign out everywhere. |

**Availability:** eleven app servers, a two-node session store and a database with failover give about **99.99% for requests** and **99.98% for sign-ins** on the canvas. A session node failing doesn't sign anyone out, because the other node has a copy.

**Security, privacy and abuse protections**

- **Session ids are long and random,** sent only in HttpOnly, Secure, SameSite cookies.
- **New id on sign-in** (prevents session fixation); idle and absolute expiry.
- **Rate-limited login** and alerts on unusual sign-ins.

## 10. Cover operations and validate the design

**What to watch**

- Session store latency and memory.
- Replication lag between the session nodes, and failovers.
- `401` rate: a spike right after a deploy means sessions were lost.
- Sign-in rate and failed sign-ins (password guessing).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Create, check, sign out (everywhere) | Store records, a per-user index, deletes. |
| Expire idle sessions | TTL 1,800 s, extended on use; 7-day maximum. |
| Stateless app servers | Sessions only in the shared store. |
| Survives restarts | Two replicated, persistent nodes. |
| 8,000 reads/s, 200 writes/s | Store 8%, app 75%, database 20%. |
| p99 ≤ 50 ms | Canvas estimate: about 23 ms (33 ms for sign-in). |
| 99.9%, no SPOF | Canvas ≈ 99.98%+. |

**Summary:** move sessions out of app-server memory into a replicated, persistent store, so any server can serve any user, deployments don't sign people out, and sign-out works instantly.

**Next improvement:** a third session node across zones, and an "active sessions" page so users can sign out individual devices.

**Limitations:** every request depends on the session cache.

**If requirements grow:** a replicated session cache per region, or short-lived signed tokens with a revocation list.
