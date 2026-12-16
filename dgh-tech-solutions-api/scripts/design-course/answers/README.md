# Model answers for the System Design questions

One file per question, named after its slug (`sd-e-01-client-server-database.md`). `build.ts` puts the
file in the solution's `answer.md`. The learner sees it formatted (tables, lists, the diagram) when
they open the solution.

## Rules (the owner's standard: ten steps, Dec 11 2026)

Every answer follows the same ten steps, in this order, so a learner who wrote their own answer first can
check it step by step. Never skip a step.

1. **Problem scope and assumptions** (clarify): who uses it and the main use cases; in and out of scope;
   facts from the question kept apart from assumptions.
2. **Requirements**: *Functional* and *Non-functional* as two separate lists (scale, latency, availability,
   consistency, durability, security, cost where they matter). Measurable targets from the question are
   stated as facts; our own are labeled *(assumption)*.
3. **Estimates**: only numbers that change the design (peak requests/s, read/write ratio, storage,
   bandwidth, growth), with formulas, units and what each implies.
4. **Main flows**: the most important user actions and how data moves for each, then **Edge cases**
   (duplicates, missing data, retries, races, limits).
5. **API or system interfaces**: endpoints, events, commands or operations with inputs, outputs and
   important errors, covering every in-scope function. Not HTTP for everything.
6. **Data model**: records, keys, indexes, access patterns, and how the model supports the APIs and load.
7. **High-level design**: `{{diagram}}` (replaced by a Mermaid diagram generated from the graded solution,
   so it always matches, plus the build-it-on-the-canvas steps), then the read, write or event paths.
   Simplest design first.
8. **Deep dives**: one or two hardest parts: how it works, alternatives considered, why this one.
9. **Trade-offs, failures and protections**: costs and benefits of the main choices; failures, retries,
   timeouts, recovery, degraded operation; then **Security, privacy and abuse protections**.
10. **Operations and validation**: metrics and alerts (latency, errors, saturation, lag); a table checking
    every requirement; summary; **Limitations:**; **If requirements grow:**.

Quality (merged with the owner's second standard, Dec 11 2026):

- Never skip a section. If one barely applies, say why in a line.
- Requirements: cover scale, latency, availability, consistency, durability, security and cost where they
  matter. Never present an invented target as a fact; label it *(assumption)*.
- Estimates: only quantities that change the design. Show formulas and units, say when a result is
  approximate, and say where each capacity figure comes from (the question, an assumption, or the
  canvas's teaching numbers).
- APIs: cover every in-scope function, with important errors (409, 404, 429…).
- Latency: never turn averages into a p99 claim. The p99 quoted is **the canvas's p99 estimate** (it adds
  each block's time along the slowest path, counting cache misses when 1% or more of requests miss), and
  real p99 must be measured.
- Never claim a guarantee (exactly once, no data loss, strong consistency) without explaining what
  provides it.
- The numbers must agree with the graded solution and the canvas teaching numbers: app server 1,000 req/s,
  20 ms, 99.5%; SQL 3,000 reads/s per copy, 1,000 writes/s, 10 ms, 99.9% or 99.99% with failover; cache
  50,000/s, 1 ms; load balancer 50,000/s, 2 ms; … Get exact loads, latencies and availability from
  `node --require ts-node/register/transpile-only ../.claude/tools/dump-design-questions.cjs <dir>`.
- No component without a requirement or estimate behind it. Mention a choice's trade-off where you
  introduce it, then summarize in section 8.
- Explain each term the first time. Plain language. Keep requirements, estimates, APIs, data model,
  diagram, flows, failures and summary consistent.
