## Level overview

Welcome to the Easy level. System design is deciding which parts a software system needs, how they connect, and why, so that it does what users need at the size it has to handle. You don't write code here: you draw designs and check them against requirements.

By the end of this level you will turn a short product idea into clear requirements, draw a design that meets them, and explain why each block is there. You need no special background. Knowing roughly what a website, a server and a database are is enough.

### How the questions work

Every question is a short scenario with **requirements**: how many reads and writes per second, how fast responses must be (p99 latency) and sometimes how available the system must be.

You build the design on the **canvas**. Add blocks such as Client, Load balancer, App server and SQL database, connect them, and change their settings (how many instances, cache hit rate, read replicas…). The **Analysis** tab estimates the load on every block, the latency, the availability and any single points of failure, using simple, published numbers (see the next note).

**Run tests** checks your diagram: that every block is connected, nothing is overloaded, the targets are met, and the question's own checks pass. Each question also has a **write-up** (answer.md) with seven headings. It isn't graded, but writing it is how you practise explaining a design, which is half of every system design interview. The model answer shows the key points to compare with.

## What you will learn

- What system design is, and the seven steps for any design question
- Functional and non-functional requirements
- Latency and throughput, and why p99 matters
- Designing a simple API
- The client–server–database pattern
- Vertical and horizontal scaling, load balancers and stateless servers
- Databases, indexes, caches, queues and availability (in the next note)

## The seven steps

Use the same steps for every question, from a guestbook to a global payment system. The write-up template follows them.

- **Requirements.** What must it do (features)? How big, fast and reliable must it be?
- **Estimates.** Requests per second, data size, read/write ratio. Rough numbers are fine.
- **API.** The main endpoints or operations, with their inputs and outputs.
- **Data model.** The main tables or records and their keys.
- **High-level design.** The blocks and connections: what you draw on the canvas.
- **Deep dive.** The one or two hardest parts: the bottleneck, the tricky consistency rule.
- **Trade-offs and failures.** What you chose, what you gave up, and what happens when each part fails.

## Requirements

**Functional requirements** are the features: "users can shorten a URL", "visitors can search products". **Non-functional requirements** are the qualities: how many users, how fast, how available, how consistent, how secure.

Ask about both before drawing anything. A notes app for 100 people and one for 100 million people have the same features and completely different designs. In these questions the non-functional requirements are given as numbers:

- **Reads/s and writes/s**: how much traffic arrives. Most apps read far more than they write.
- **p99 latency**: 99% of requests must finish within this time.
- **Availability**: the share of time the system works, such as 99.9%.

## Latency and throughput

**Latency** is how long one request takes. **Throughput** is how many requests the system handles per second. They are different: a motorway with more lanes carries more cars (throughput) without making any car faster (latency).

```figure sd-latency-throughput
```

Averages hide pain, so designers use percentiles. **p99 = 200 ms** means 99 out of 100 requests finish within 200 ms. The slowest 1% are often your most active users, who make the most requests.

Latency adds up along a path: a request that passes a load balancer (2 ms), an app server (20 ms) and a database (10 ms) takes about 32 ms. Throughput is limited by the busiest block: a chain is as strong as its weakest link.

## APIs

An API is the contract between the client and the server. For most questions a few REST endpoints are enough:

```text
POST /links            { long_url }         → 201 { code, short_url }
GET  /{code}                                → 301 redirect to long_url
GET  /links?owner=me&cursor=…               → 200 { items, next_cursor }
```

Good habits: nouns for resources, the right method (GET reads, POST creates, PUT/PATCH updates, DELETE removes), clear status codes (201 created, 400 bad input, 404 not found, 409 conflict, 429 too many requests), pagination for lists, and validation on the server. Never trust what the browser sends.

## Client, server and database

Almost every web app starts with three blocks:

```figure sd-request-path
```

- The **client** (browser or app) shows the page and sends requests.
- The **app server** runs your code: it checks input and permissions, applies the business rules, and talks to the database.
- The **database** stores data durably, so it survives restarts.

The client never talks to the database directly. A browser holding database credentials could read or delete everything, so only the server, which checks every request, connects to it.

## Scaling: vertical and horizontal

When one server can't keep up, you have two options.

```figure sd-vertical-horizontal
```

**Vertical scaling** means a bigger machine: more CPU, more memory. It's simple and needs no code changes, but there is a largest machine, it gets expensive, and it is still one machine that can fail.

**Horizontal scaling** means more machines doing the same job. In theory there is no limit, and if one fails the others carry on. It needs two things:

- A **load balancer** in front, which spreads requests across the servers and stops sending to one that fails its health check.
- **Stateless** servers: no user data kept in a server's own memory. Sessions, uploads and carts live in shared stores, so any server can handle any request and servers can be added or removed at any time.

On the canvas, an App server handles about **1,000 requests/s per instance**. For 3,300 requests/s you need at least 4 instances; 5 leaves room for one to fail. Running at more than 80% of capacity makes a block **busy** (queues form and latency doubles); over 100% it's **overloaded** and requests fail.

## A worked example

"A guestbook: 100 reads/s, 10 writes/s, p99 under 200 ms."

- Requirements: read messages, post a message; small traffic, no availability target.
- Estimates: 110 requests/s, a few MB of text per year.
- API: GET /messages, POST /messages { name, text }.
- Data: messages(id, name, text, created_at).
- Design: Client → App server → SQL database. One instance handles 110 req/s easily.
- Trade-offs: one server is a single point of failure, which is fine for a hobby site. If it must stay up, add a second instance and a load balancer.

## Common mistakes

- Drawing before asking about requirements, then designing for the wrong size.
- Adding every block you know "just in case". Each block should solve a problem you can name.
- Forgetting the write path: reads and writes often need different solutions.
- Keeping state (sessions, files) on one app server, which makes scaling out impossible.
- Using averages instead of p99 latency.
