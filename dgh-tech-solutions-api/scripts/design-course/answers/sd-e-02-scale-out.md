# Scale out with a load balancer: model answer

## 1. Clarify the problem and scope

**What we are designing:** the serving layer of a popular recipe site that has outgrown its single app server.

**Users and main use cases**

- Visitors browse and search recipes (reads).
- Signed-in cooks save favorites, rate recipes and post comments (writes).

**Facts from the question:** 3,000 requests a second in total (2,700 reads, 300 writes), and one app server handles about 1,000 requests a second.

**Assumptions**

- The traffic numbers are the busy-hour peak *(assumption)*.
- The database already has one read replica, as in the starting design *(from the starter)*.

**Out of scope:** search ranking, images (a CDN would serve those), recipe editing tools.

## 2. Define requirements

**Functional requirements**

1. Serve recipe pages and lists.
2. Accept favorites, ratings and comments.
3. Any app server instance can handle any request (needed so traffic can be spread freely).

**Non-functional requirements**

- **Scale:** 2,700 reads/s and 300 writes/s *(from the question)*.
- **Latency:** p99 of 200 ms or less *(from the question)*.
- **Headroom:** keep each app server under about 80% busy, because a busier server queues requests and slows down *(from the question's guidance)*.
- **Availability:** no target in the question. Surviving the loss of one app server is a welcome side effect *(assumption)*.
- **Durability:** a saved write survives an app server crash, because app servers keep no data; only the database stores it *(assumption)*.
- **Security:** only the load balancer is public; app servers and the database sit on a private network *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Total load | 2,700 + 300 | 3,000 req/s | Three times what one server handles. |
| Minimum instances | 3,000 ÷ 1,000 per instance | 3 | At 100% busy: no room for spikes or a failure. |
| Chosen instances | 3,000 ÷ (4 × 1,000) | 4 instances at 75% | Under 80%, and still works (at 100%) if one instance fails. |
| Load balancer | 3,000 ÷ 50,000 | 6% busy | One managed load balancer is plenty. |
| Database primary | 1,350 reads ÷ 3,000 + 300 writes ÷ 1,000 | 45% + 30% = 75% | The primary takes half the reads plus every write. |
| Database replica | 1,350 reads ÷ 3,000 | 45% | Shares the reads. |
| Latency (p99 estimate) | LB 2 ms + app 20 ms + database 10 ms | 32 ms | Well under 200 ms. |

The capacities are the canvas's round teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the bottleneck is the app tier. Four app servers behind a load balancer fix it; the database (with its replica) is already big enough, at 75% on the primary.

## 4. Identify the main flows

1. **View a recipe or a list.** The browser sends the request to the load balancer, which picks a healthy app server; the app server reads the recipe from the database (the primary or the replica) and returns the page.
2. **Favorite, rate or comment.** The request reaches any app server through the load balancer; the app server writes to the database primary; the next read shows the change.

**Edge cases**

- **A request lands on a different server than the last one:** fine, because the servers keep no session data in memory (stateless); the session travels in a signed cookie.
- **A user rates the same recipe twice:** the second rating replaces the first (one rating per user per recipe, a unique key).
- **Reading just after writing:** a read on the replica may miss the new comment for a moment; reads right after the user's own write go to the primary.
- **A server is being replaced:** the load balancer stops sending it traffic after a failed health check.

## 5. Define APIs or system interfaces

The interfaces don't change when we scale out, which is the point: clients don't know how many servers there are.

```
GET  /recipes/{id}                    → 200 { id, title, ingredients[], steps[], rating }
GET  /recipes?tag=vegan&cursor=…      → 200 { recipes: [...], nextCursor }
POST /recipes/{id}/favorite          → 204   (idempotent: favouriting twice changes nothing)
POST /recipes/{id}/comments { text }  → 201 { id }
```

Errors: `404` unknown recipe, `400` invalid comment, `401` not signed in. The load balancer adds a health-check endpoint on each server: `GET /health → 200` when the server can take traffic.

## 6. Define the data model

Unchanged by this question. The main tables, for context:

- `recipes(id PK, title, ingredients, steps, rating_avg, rating_count)`.
- `favorites(user_id, recipe_id, PRIMARY KEY (user_id, recipe_id))`: the composite key makes favouriting idempotent.
- `comments(id PK, recipe_id, user_id, text, created_at)`, index on `(recipe_id, created_at)` for "comments on this recipe, newest first".

**Sessions** are the important data decision here: they must **not** live in one app server's memory (see section 8). They live in a signed cookie, or in a shared store, so any server can read them.

**Access patterns**

- Open a recipe: `recipes` by primary key `id`, served by a read replica.
- Recipe comments, newest first: `comments WHERE recipe_id = ? ORDER BY created_at DESC LIMIT 20`, served by the `(recipe_id, created_at)` index.
- Favorite a recipe: `INSERT` into `favorites`; the composite primary key turns a repeat into a no-op.
- Every write (favorites, comments, ratings) goes to the primary.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** one address for clients; spreads requests across the app servers and stops sending to a server that fails its health check. Needed because 3,000 req/s is more than one server handles.
- **App server × 4:** run the application. Four keeps each at 75% busy (headroom requirement).
- **SQL database with 1 read replica:** the primary takes writes and half the reads; the replica takes the other half of the reads.

**Read flow**

1. The browser sends `GET /recipes/42` to the load balancer's address.
2. The load balancer picks a healthy app server (for example round robin: each server in turn).
3. The app server reads the recipe from the primary or the replica.
4. Total time: 2 + 20 + 10 = 32 ms.

**Write flow**

1. `POST /recipes/42/comments` reaches any app server through the load balancer.
2. The app server validates the comment and writes it to the **primary** (writes always go to the primary).
3. The primary copies the change to the replica a moment later.

## 8. Deep-dive into the hardest parts

**Horizontal vs vertical scaling**

- *Vertical scaling* (a bigger machine): no code changes, but every machine has a ceiling, it's still one machine (one failure = outage), and upgrading usually means a restart.
- *Horizontal scaling* (more machines behind a load balancer): grows almost without limit, survives one machine failing, and lets you deploy one server at a time. It needs a load balancer and stateless servers.

At 3× the capacity of one server, and with traffic still growing, horizontal scaling is the better fit. Vertical scaling is a fine first step when you're at, say, 1.2× and short of time.

**Stateless servers**

For the load balancer to send any request to any server, a server must not remember anything between requests that another server would need. The classic trap is the login session: if server A stores it in memory and the next request goes to server B, the user appears logged out. Options:

1. **Signed session cookie** (the session data, or a token, travels with every request; the server checks the signature). Simple, no extra store.
2. **Shared session store** (a cache or database all servers read). Works for larger sessions.
3. **Sticky sessions** (the load balancer sends a user to the same server every time). Avoid it: load spreads unevenly and a server failure still logs its users out.

We choose option 1 for this site.

**Alternative considered:** a bigger single server (vertical scaling). It needs no load balancer, but one machine three times as fast is expensive, still a single point of failure, and leaves no room for the traffic that is still growing. Four ordinary servers behind a load balancer meet the load with headroom and survive one failing.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **4 instances instead of 3:** 33% more servers, but under 80% busy and able to absorb one failure.
- **Load balancer:** one more component and a couple of milliseconds, in exchange for spreading load and health checks. It's a managed service, run on many machines by the provider.
- **Database at 75% on the primary:** fine today, but it's now the next bottleneck (see section 10).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One app server crashes | A few in-flight requests fail; retried requests succeed. | The health check removes it within seconds; the other 3 run at 100% until it's replaced. |
| Traffic spike above 4,000 req/s | Servers become overloaded and requests time out. | Add instances (or autoscale on CPU). |
| Database primary fails | Writes fail; reads from the replica may continue. | The replica can be promoted by hand. This design has **no automatic failover**, so the primary is still a single point of failure for writes. |

**Availability (estimated):** reads about 99.99% (four app servers and two database copies in parallel); writes about 99.89%, limited by the single primary (99.9%). No target was set, so this is acceptable.

**Security, privacy and abuse protections**

- **HTTPS ends at the load balancer;** the app servers sit in a private network and only accept traffic from it.
- **Signed session cookies** (HttpOnly, Secure), so any server can check them and the browser's scripts can't read them.
- **Rate limits** on comments and ratings per user, and server-side validation of every input.
- **The database is reachable only from the app servers.**

## 10. Cover operations and validate the design

**What to watch**

- Load balancer: requests/s, 5xx rate, number of healthy targets (alert if fewer than 4).
- App servers: CPU (alert above 80% for 10 minutes), p99 latency.
- Database: primary CPU and write rate, replica lag (how far behind the replica is).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Serve pages, accept writes | Same API, now on 4 servers. |
| Any instance handles any request | Stateless servers; sessions in a signed cookie. |
| 2,700 reads/s + 300 writes/s | App tier 75% busy; database primary 75%, replica 45%. |
| p99 ≤ 200 ms | Canvas estimate: about 32 ms. |
| Under ~80% busy | 75% on the app servers. |

**Summary:** a load balancer in front of four stateless app servers triples capacity with headroom, and the database with one replica keeps up.

**Next improvement:** the database primary (75%) is next to fill up. Add a cache for popular recipes to cut reads, then turn on automatic failover so a primary failure doesn't stop writes.

**Limitations:** the database primary still takes every write and half the reads; it has no failover, so it remains a single point of failure.

**If requirements grow:** add app servers (each adds 1,000 requests/s), more read replicas for reads, a cache for popular recipes, and database failover for availability.
