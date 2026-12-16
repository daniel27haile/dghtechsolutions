# An API gateway for microservices: model answer

## 1. Clarify the problem and scope

**What we are designing:** a single front door for a mobile app and a website that today call three backend services (users, orders and catalog) directly. Each service checks login tokens its own way, clients must know every service's address, and one buggy client can flood any service.

**Users and main use cases**

- The mobile app and the website call one address for everything.
- Each request is authenticated once, limited per client, and routed to the right service.
- Teams can change or move a service without shipping a new app.

**Facts from the question:** 6,000 reads/s and 600 writes/s, p99 of 100 ms or less, 99.9% availability.

**Assumptions**

- Traffic is spread about evenly over the three services *(assumption)*.
- Clients sign in with an identity provider and send a signed token (JWT) on every request *(assumption)*.
- A default limit of 50 requests/s per client is far above normal use (a person rarely exceeds 5) *(assumption)*.

**Out of scope:** splitting the monolith into services (already done), service-to-service calls inside the network, the identity provider itself.

## 2. Define requirements

**Functional requirements**

1. One public address; requests are routed by path (`/users/*`, `/orders/*`, `/catalog/*`).
2. Every request's token is checked once, at the edge; invalid tokens get `401`.
3. Each client has a rate limit; requests over it get `429`.
4. Services receive the verified user id and a request id, never the raw token.

**Non-functional requirements**

- **Scale:** 6,000 reads/s and 600 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*; the gateway should add only a few milliseconds.
- **Availability:** at least 99.9% *(from the question)*; the gateway is on every request, so it must never be a single point of failure.
- **Security:** one consistent token check; services are not reachable from the internet directly *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Total requests | 6,000 + 600 | 6,600 req/s | All through the gateway. |
| Gateway | 6,600 ÷ 50,000 | ≈ 13% | One managed gateway (many instances inside). |
| Rate-limit counters | 6,600 ÷ (2 × 50,000) | ≈ 7% | One counter update per request; two nodes for redundancy. |
| Per service | 6,600 ÷ 3 | 2,200 req/s | 2,000 reads + 200 writes each. |
| App servers per service | 2,200 ÷ (3 × 1,000) | ≈ 73% | Three instances each. |
| Database per service | 2,000 ÷ (2 × 3,000) + 200 ÷ 1,000 | 33% + 20% ≈ 53% | Primary + replica with failover. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Any request | gateway 5 + counter 1 + service 20 + database 10 | 36 ms, under 100 ms |
| Availability (canvas) | gateway, two counter nodes, 3 instances and a database with failover per service | ≈ 99.99% (target 99.9%) |

**What this tells us:** the gateway is cheap (13%) and adds about 6 ms. Its value isn't capacity: it is one place for authentication, limits and routing, so three services stop doing those jobs three different ways.

## 4. Identify the main flows

1. **Signed-in request.** The app calls `GET /orders/123` with its token; the gateway checks the token, takes one token from the client's bucket, routes to the orders service with the user id, and returns the response.
2. **Invalid or expired token.** The gateway answers `401` immediately; no service is called.
3. **Client over its limit.** The gateway answers `429` with `Retry-After`; the services never see the flood.
4. **A service moves or is split.** Only the gateway's routing table changes; apps keep calling the same address.

**Edge cases**

- **A service is down:** the gateway returns `503` for that path only; the other services keep working.
- **Slow service:** a per-route timeout (for example 2 s) stops one slow service from holding gateway connections.
- **Large uploads:** routed with higher size limits, or sent straight to object storage with a signed URL.
- **Old app versions:** the gateway can keep serving `/v1/*` routes while new apps use `/v2/*`.
- **Token revoked before it expires:** short token lifetimes (15 minutes) plus a small revocation list checked at the gateway.

## 5. Define APIs or system interfaces

**Public (clients):**

```
GET  https://api.example.com/catalog/products?category=shoes
GET  https://api.example.com/orders/123
POST https://api.example.com/orders            { items: [...] }
Authorization: Bearer <token>
```

Errors from the gateway: `401` (missing or invalid token), `429` with `Retry-After` (over the limit), `503` (service unavailable), `504` (service timed out).

**Gateway → service (internal):**

```
GET /orders/123
X-User-Id: 81
X-Request-Id: req-7f3c
```

The service trusts these headers only because it is reachable from the gateway alone (private network or mutual TLS).

**Routing table (configuration):**

```
/users/*    → users service     timeout 2 s
/orders/*   → orders service    timeout 2 s
/catalog/*  → catalog service   timeout 1 s, cacheable GETs
```

## 6. Define the data model

The gateway has almost no data of its own:

```
rl:{clientId}   → { tokens, updatedAt }       in the shared cache, TTL a few seconds
routes          → path prefix → service, timeout, limits   (configuration, versioned)
signing keys    → the identity provider's public keys, cached and refreshed
```

Each service keeps its own database (users, orders, catalog), as before.

**Access patterns**

- Every request: verify the token with cached public keys (no network call), then one atomic update of `rl:{clientId}` in the shared cache.
- Route lookup: in memory, from the versioned routing table.
- Each service: its own reads and writes, unchanged.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **API gateway:** the single public address; checks tokens, applies rate limits, routes by path and adds a request id.
- **Rate-limit counters (cache, 2 nodes):** a token bucket per client shared by every gateway instance.
- **Users, orders and catalog services (3 app servers each):** the business logic; each decides what the verified user may do with its data.
- **Users, orders and catalog databases (primary + replica with failover):** each service owns its own data.

Client → **API gateway** (auth, limits, routing) → users / orders / catalog services → their own databases. The gateway keeps its counters in a shared cache.

**Request flow**

1. The gateway verifies the token's signature and expiry with cached keys.
2. It updates the client's token bucket in the shared cache (about 1 ms); over the limit → `429`.
3. It routes by path to one service, adding `X-User-Id` and `X-Request-Id`.
4. The service checks permissions, uses its database and responds, about 36 ms in total.

## 8. Deep-dive into the hardest parts

**What belongs in the gateway, and what doesn't.** The gateway should do things that are the same for every service: TLS, token checks, rate limits, routing, request ids, maybe response compression. It must not contain business rules ("only the order's owner can cancel it"): those stay in the services, which know the data. A gateway that grows business logic becomes a second monolith that every team has to change.

**Authentication vs authorization.** The gateway proves **who** the caller is (authentication). Each service still decides **what** they may do (authorization): the orders service checks that order 123 belongs to user 81. Relying on the gateway alone would let any signed-in user read anyone's order.

**Keeping the gateway from being a single point of failure.** It is on every request, so it runs as many instances across zones behind DNS or a cloud load balancer (a managed gateway does this for you), with no state of its own: counters live in the shared cache, routes in configuration. If the counter cache fails, the gateway fails open with local limits rather than block everyone.

**Alternative considered:** a shared authentication library inside each service. It removes the extra hop, but every service must upgrade it in step, clients still need every address, and nothing protects a service from a flood before it reaches the service's own code.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **One front door:** consistent auth and limits, and freedom to move services, for an extra hop of about 6 ms.
- **Managed gateway:** less to run, but some lock-in to the provider's routing and plugin model.
- **Thin gateway:** easy to keep reliable, but cross-service features (combining two services into one response) belong in a separate "backend for frontend" service.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| One service down | That feature fails (`503`); the rest works | Health checks; the service's own failover. |
| Counter cache down | Requests continue with local limits | Second cache node; alert. |
| Bad routing change | Wrong service or errors on one path | Versioned config; roll back in seconds. |
| Identity provider down | No new sign-ins; existing tokens keep working until they expire | Cached signing keys. |

**Availability:** the gateway, two counter nodes, three instances per service and databases with failover give about **99.99%** on the canvas, above the 99.9% target, with no single point of failure.

**Security, privacy and abuse protections**

- **Services accept traffic only from the gateway** (private network or mutual TLS), so `X-User-Id` can't be forged from outside.
- **Short-lived tokens** and a revocation list for stolen ones.
- **Limits per client and per IP;** stricter limits on sign-in and password reset routes.
- **Request ids in every log line,** so one request can be followed through every service.

## 10. Cover operations and validate the design

**What to watch**

- Requests, errors and p99 per route (which service is unhealthy).
- `401` and `429` rates (attacks or a broken client release).
- Gateway latency added per request; counter cache latency.
- Routing configuration changes and their rollbacks.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| One address, routing by path | API gateway with a versioned routing table. |
| One consistent token check | Gateway verifies tokens; services receive the user id. |
| Limits per client | Token bucket per client in a shared cache. |
| 6,000 reads/s, 600 writes/s | Gateway 13%, counters 7%, services 73%, databases 53%. |
| p99 ≤ 100 ms | Canvas estimate: about 36 ms. |
| 99.9% availability | About 99.99% on the canvas; no single point of failure. |

**Summary:** put one thin API gateway in front of the services to check tokens, limit clients and route by path, keep authorization and business rules in each service, and keep the gateway stateless so it never becomes the weak point.

**Next improvement:** per-route caching for public catalog reads, and a "backend for frontend" for the mobile app's combined screens.

**Limitations:** every request pays an extra hop; the gateway's configuration is a shared change point that needs reviews and quick rollback.

**If requirements grow:** gateways in several regions, per-route limits and quotas by plan, and a service mesh for service-to-service traffic.
