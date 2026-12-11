# Plan: System design practice (design canvas + Run tests)

Status: **approved by the owner (10 Dec 2026), all §9 recommendations accepted.** Steps 0–5 built (10 Dec 2026), plus Medium and Advanced content. Step 6: Claude's own review done (tests, build, desktop and phone screenshots); the owner's review and the Atlas seed are still to do.
Date: 10 Dec 2026

## 1. Goal

Learners can draw a system design in the browser, then click **Run tests** and find out whether
it meets the question's requirements. They get the same feedback loop as the coding paths.

Drawing tools like Excalidraw and draw.io let you draw a broken design and say nothing.
That feedback is what would make this the best design tool for *learning*.

First version (v1):
1. A design canvas: drag blocks in, connect them, set each block's details.
2. A checks engine: load, bottlenecks, latency, availability, single points of failure.
3. Path "System Design: Beginner to Advanced" with the **Easy level (10 questions + notes)**.
4. A design playground (free canvas, saved like code playgrounds).

Later (v2+): traffic slider and failure simulation, plus the Medium and Advanced levels.

## 2. Key decision: a new runtime, not a new product

System design becomes a seventh hands-on runtime, `design`, next to javascript, typescript,
python, web, react and sql. Everything that already works for exercises is reused unchanged:

| Already built | Reused for design |
|---|---|
| `Exercise` (starter files, tests, level, folder) | Starter `design.json` = the diagram; tests = JS checks |
| `ExerciseFolder` (Easy/Medium/Advanced, notes, checklist, strict unlock order) | The System Design path |
| `ExerciseProgress`, `ExerciseActivity`, practice card, Workspace overview | Progress, "1 of N passed", 7-day practice |
| Notes reader + diagrams (`figures.ts`) | Easy-level notes with block diagrams |
| `Playground` (+ questions) | Design playground |
| Admin exercise + folder editors, "Test the solution/starter" | Authoring design questions |
| Client-side grading in a Web Worker (`runJavaScript`) | Running design checks |

Why: it's much less new code. Locks, progress and admin all keep working, and the path looks and
behaves like the other six from the first day.

### Files for a `design` exercise
- `design.json`: the diagram (blocks, connections, block details) plus the question's requirements.
- `answer.md`: the learner's write-up (requirements, estimates, API, data model, trade-offs). **Not graded** (see §9).

`RUNTIME_FILE_PATTERN.design = /^(design\.json|answer\.md)$/` and
`PLAYGROUND_FILES.design = ['design.json', 'answer.md']`.

## 3. The diagram format (`design.json`)

```json
{
  "version": 1,
  "requirements": { "readRps": 10000, "writeRps": 500, "p99Ms": 200, "availability": 99.9 },
  "nodes": [
    { "id": "n1", "type": "client", "x": 40,  "y": 200 },
    { "id": "n2", "type": "loadBalancer", "x": 220, "y": 200, "props": {} },
    { "id": "n3", "type": "appServer", "x": 400, "y": 200, "props": { "instances": 3 } },
    { "id": "n4", "type": "cache", "x": 580, "y": 120, "props": { "hitRate": 0.8 } },
    { "id": "n5", "type": "sqlDatabase", "x": 580, "y": 280, "props": { "replicas": 1 } }
  ],
  "edges": [
    { "id": "e1", "from": "n1", "to": "n2" },
    { "id": "e2", "from": "n2", "to": "n3" },
    { "id": "e3", "from": "n3", "to": "n4", "traffic": "reads" },
    { "id": "e4", "from": "n3", "to": "n5" }
  ]
}
```

- **Requirements come from the exercise's starter file**, never the learner's copy, so a learner
  can't make a question easier by editing them. The canvas shows them read-only on a "Requirements" card.
- API validation for `design` files: valid JSON, ≤50,000 chars (the existing `MAX_FILE_CHARS`),
  ≤60 blocks, ≤120 connections, known block types only, edges point at existing blocks.

## 4. Blocks (v1 catalogue)

Generic names only, no AWS/GCP/Azure logos. That keeps it vendor-neutral, and those names and
logos are other companies' trademarks.

| Block | Main details (learner can change) | Teaching defaults |
|---|---|---|
| Client (web/mobile) | none (source of traffic) | n/a |
| CDN | static share of traffic, hit rate | 0.9 hit rate, very high capacity |
| Load balancer | instances | 20,000 req/s each, 1 ms |
| App server | instances | 1,000 req/s each, 20 ms |
| Cache | instances, hit rate | 50,000 req/s each, 1 ms |
| SQL database | read replicas, failover on/off | primary 3,000 reads + 1,000 writes/s, 10 ms |
| NoSQL store | nodes | 10,000 req/s per node, 5 ms |
| Object storage | none | treated as managed, very high capacity |
| Message queue | none | 10,000 msg/s, 2 ms to enqueue |
| Worker | instances, job time | 50 jobs/s each |
| External service | latency, availability | 100 ms, 99.9% |

These are **round teaching numbers, not benchmarks**. The notes say so plainly and explain each one,
so learners know where they come from. All of them live in one file (`design-catalog.ts`) so they're
easy to tune.

## 5. Checks engine (`design-model.ts`)

A pure TypeScript module with no Angular. It turns a diagram plus requirements into an **analysis**:

1. **Traffic flow.** The client sends the read and write rates. A load balancer splits traffic evenly
   across what's behind it. A cache or CDN absorbs its hit rate of reads, and only misses continue.
   Writes skip caches. A queue passes messages to workers, so the write path only pays the enqueue time.
2. **Load per block.** Traffic ÷ (capacity × instances) gives utilisation. Over 100% means overloaded,
   and over 80% shows a warning.
3. **Latency.** Block latencies are added along each request path. Reads are weighted by cache hit rate.
   The slowest path is reported as the p99 estimate.
4. **Availability.** Instances of the same block count in parallel: 1 − (1 − a)ⁿ. Blocks along a path
   multiply in series.
5. **Structure.** It finds single points of failure (one instance on a required path), blocks that
   nothing connects to, a client that can't reach any data store, and loops.

How it's used:
- **On the canvas, live:** each block shows its utilisation colour as you build.
- **"Run"** shows the full analysis table (load, latency, availability per block), like the Console tab.
- **"Run tests"**: the client computes the analysis and passes `design`, `requirements` and `analysis`
  as plain JSON to the existing JS Web Worker. Test code is then just assertions, for example:

```js
// test: "The database is not overloaded"
const db = analysis.byType('sqlDatabase')[0];
_assert(db && db.utilisation <= 1, `The database is at ${Math.round(db.utilisation*100)}% of its capacity.`);
```

Small helpers go in a prelude (`_assert`, `_has(type)`, `_path(from, to)`, `_spof()`, `_meets(req)`), so
each test stays readable and well under the 10,000-char limit. Failure messages say **what to change**,
not just that something failed.

## 6. The canvas

**Library:** spike first on **@foblex/flow** (MIT, Angular-native; npm says latest 19.4.0 needs Angular ≥17.3).
The spike takes about 2 days and checks:
- It really runs on our Angular 18.2 and builds in production
- It works with touch
- How much it adds to the bundle (lazy-loaded on design routes only)
- Whether keyboard support is possible

If the spike fails, I'll build a custom SVG canvas, which takes longer. SVG inside component templates
is fine; only the `[innerHTML]` sanitizer strips SVG.

**Spike result (10 Dec 2026): use @foblex/flow, pinned to 19.4.0.** Tested on a scratch copy of the client
(Angular 18.2.14), driven with real Chrome input over CDP:
- Production build OK. Its partial-compilation metadata needs Angular ≥17.2, so the Angular 18 linker is fine.
- Lazy chunk: 381 kB raw / **77 kB gzipped**, loaded only on design routes.
- Passed: render, mouse drag, drag-to-connect, click-to-connect (`withConnectionFlow('click')`), touch drag,
  tap-to-connect, pinch zoom, add + undo/redo (`withFlowState()`), keyboard move via `withA11y()` (focus stays on
  `f-flow`; a live region announces "App server dropped at 520, 200"). Zero console errors.
- To handle in step 3:
  - Its default theme adds ~40 kB to the **global** CSS (47.5 → 87.9 kB). Load it only on design routes, or write
    our own small theme.
  - Pinch zoom is very sensitive (an 80 → 320px spread reached 4×). Clamp the zoom to roughly 0.5–2.
  - The library runs outside the Angular zone: use signals and new references (we already do).

**Must-haves in v1:**
- Block palette: drag onto the canvas, or tap/Enter to add at the centre
- Connect blocks by dragging between ports, **and** through a "Connect to…" menu in the details panel,
  for keyboard and touch users
- Select, move, delete, duplicate; pan/zoom; snap to grid; undo/redo (Ctrl/Cmd+Z)
- Details panel for the selected block; Requirements card; utilisation colours with a text label as well
  (never colour only)
- Autosave to localStorage like code exercises, then saved through the normal progress API
- "Reset" back to the starter diagram

**Phone (≤640px):** full editing with tap flows. Tap a block in the palette to add it; tap a block, then
"Connect to…" to connect. The details panel opens as a bottom sheet with 52px rows (the same pattern as
`lang-picker` and the status picker). Building is easier on a laptop, but phones must still work.

## 7. Screens

**Exercise page, `design` runtime:** same frame as code exercises (breadcrumb, title, level, "Exercise i of n").
- Left: Instructions / Hints (unchanged)
- Centre: tabs **Diagram** (canvas) | **Write-up** (`answer.md`, Monaco in markdown mode)
- Right: details panel (a drawer below 1024px)
- Bottom: **Analysis** (instead of Console) | **Tests**
- Buttons: Run (outlined), Run tests (blue), Reset

**Playground:** `/hands-on/playground?runtime=design`. A free canvas with no requirements, unless the
learner sets their own on the Requirements card, plus write-up and questions list as usual.

**/hands-on:** a System Design path card next to the others.

**Admin:** the exercise form gets the canvas for editing the starter and solution `design.json`,
plus a requirements editor. "Test the solution/starter code" works as-is because grading is client-side.

## 8. Easy level content (10 questions, 2 notes)

Notes (with diagrams):
1. **Building blocks.** What each block does and why it exists; requests per second; latency; what
   "utilisation" means.
2. **Back-of-envelope numbers.** The teaching numbers in §4, how to estimate load, availability maths
   (series vs parallel), single points of failure.

Questions (each has a starter diagram, requirements, hints, and a solution that passes):
1. **One server.** Connect a client to an app server and a database at 200 req/s.
2. **Two servers.** Add a load balancer and a second app server so one failure doesn't take the site down.
3. **Handle 4,000 req/s.** Work out how many app servers you need.
4. **Reads are heavy.** 10,000 reads/s but the database manages 3,000. Add a cache with a high enough hit rate.
5. **Read replicas.** Meet the read load without a cache by adding replicas, and see the trade-off.
6. **Images.** Serve images from object storage behind a CDN so they don't hit your servers.
7. **Slow work.** Sending emails takes 2 s. Move it to a queue and workers to meet p99 < 200 ms.
8. **Enough workers.** 300 jobs/s arrive. Size the worker pool so the queue doesn't grow.
9. **99.9% uptime.** Remove every single point of failure, including database failover.
10. **Put it together.** A small photo-sharing app that meets all the requirements at once.

Content lives in `api/scripts/design-course/` (same `question()` builder style as the other paths). The
seed is `scripts/seed-design-practice.ts` (`DESIGN_PRACTICE_*`), and it is **not run against Atlas
without your OK**.

## 9. Decisions for you

| # | Question | My recommendation |
|---|---|---|
| 1 | Free like the other paths? | **Yes.** Everything runs in the browser, so it costs nothing to run. |
| 2 | Grade the write-up? | **No in v1.** Auto-grading prose needs AI, which costs money per use. Use a self-review checklist instead, and consider optional AI review later. |
| 3 | Block names | **Generic** (Cache, SQL database…), not AWS/GCP. Vendor-neutral, and no trademark issues. |
| 4 | Phone | **Full editing with tap flows** (see §6). |
| 5 | Name on the site | Path: **"System Design: Beginner to Advanced"**. The tool itself: **"Design canvas"**. |

## 10. Build order

| Step | What | Done when |
|---|---|---|
| 0 | Canvas spike (@foblex/flow vs custom SVG) | Decision written into this doc |
| 1 | `design` runtime plumbing (API enum, file rules, design.json validation, playground files, folder accepts runtime; client model + CodeRunner case) | API + client tests pass; API needs a rebuild/restart |
| 2 | `design-catalog.ts` + `design-model.ts` + test prelude | Unit tests for flow, load, latency, availability, single points of failure, edge cases |
| 3 | Canvas component + details panel + Analysis/Tests tabs on the exercise page | Works with mouse, keyboard and touch; desktop + phone screenshots reviewed |
| 4 | Design playground + admin editor | Learner can save; admin can author and "Test the solution" |
| 5 | Easy notes + 10 questions | Every solution passes, every starter fails, and mutation checks fail as expected (e.g. remove the cache → fails) |
| 6 | Review | QA, UX and security reviewers; `docs/architecture.md` + `product-decisions.md` updated |

**Next after v1:** traffic slider and "kill this block" simulation; Medium (URL shortener, rate limiter,
news feed, chat, notifications); Advanced (sharding, consistent hashing, multi-region, idempotency,
back-pressure); then update the LinkedIn carousel with a design-canvas page.

## 11. Risks

- **The model is simplified.** Real systems are messier. To manage this, the notes say plainly that
  these are teaching estimates, and every check explains its maths in the Analysis tab.
- **Canvas library fit.** The spike (step 0) handles this before anything else depends on it.
- **Phone editing is hard.** Tap flows plus the "Connect to…" menu. If it's still awkward after the
  UX review, we fall back to view + edit details on phones and say "best on a laptop".
- **Bundle size.** The canvas is lazy-loaded only on design routes, like Monaco and Pyodide.
