# Architecture

## Production

```
Browser ──► Cloudflare (recommended: CDN + DDoS shield; DEPLOYMENT.md §12.1)
  ──► Caddy :80/:443 (TLS, deploy/Caddyfile; trusts X-Forwarded-For only from Cloudflare's IPs)
              └─► frontend container: nginx serves the Angular build, proxies /api
                    └─► backend container: Express API on :8000
                          └─► MongoDB Atlas (external)
                          └─► S3 (uploads), Stripe (checkout + webhook)
```

- The images are `<DOCKERHUB_USERNAME>/dgh-backend` and `dgh-frontend` (`docker-compose.yml`).
- `.github/workflows/deploy.yml` runs after the **CI** workflow completes on `main`. It builds and pushes both images, copies the stack config to the DigitalOcean droplet, restarts it, and smoke-tests the public site.
- Client IPs (rate limiting) come from X-Forwarded-For with `TRUST_PROXY=3` (Cloudflare → Caddy → nginx). It is right without Cloudflare too, because Caddy drops the header from anyone but Cloudflare.
- nginx caches hashed bundles and everything under `/assets/vendor/` (versioned engine folders: Pyodide, PGlite, Monaco) for a year; `index.html` is `no-cache`.
- `deploy/load-test.mjs` simulates visitors browsing the public site (local or staging only); results and how to run it are in `DEPLOYMENT.md` §12.1.
- `DEPLOYMENT.md` and `DOCKER.md` are the operational docs. `deploy/stack.env.example` lists the stack variables.

## API (`dgh-tech-solutions-api/`)

**Entry point:** `server.ts`. It sets things up in this order:
1. `dotenv`, then `validateEnv()` (`config/env.ts`). Production refuses to start without `MONGO_URI`, a JWT secret of 32+ characters, `FRONTEND_URL`, or with S3 partly configured.
2. The `'simple'` query parser, `helmet` (no CSP; the API serves no pages), and CORS. In production, CORS allows `FRONTEND_URL` and dghtechsolutions.com.
3. `express.raw` for `/api/payments/webhook` (Stripe signature check). This must come before the JSON parser.
4. JSON body limits: 256kb for `/api/courses/admin`, `/api/exercises` and `/api/playgrounds`; 10kb for everything else.
5. `sanitizeBody`, then `apiLimiter` on `/api/` (1000 requests per 15 min per IP; `API_RATE_LIMIT_MAX` raises it for load tests only).
6. `publicCache` (`middleware/publicCache.ts`) on settings, content, services, courses, resources and reviews: anonymous GETs (no Authorization header) are answered from memory for `PUBLIC_CACHE_TTL_MS` (30 s; 0 = off), only 200 JSON is stored, and any successful write under the same prefix clears that area. Writes elsewhere that change these data name the areas they clear in `server.ts` (reviews → resources, payments → courses). If you add a public endpoint whose data another router changes, add it there. Responses carry `X-Cache: HIT/MISS`. The cache is per process.
7. `/api/health` (reports DB state), then the routers, the 404 handler and `errorHandler`.
8. `GET /q/:slug` is the public QR redirect, outside `/api`.

**Routers** (`routes/*.ts` → `controllers/*Controller.ts`):

| Area | Mount path(s) |
|---|---|
| Site content | `/api/auth` (admin login), `services`, `content`, `contact`, `settings`, `analytics` |
| Study materials and commerce | `resources`, `reviews`, `progress`, `cart`, `coupons`, `payments`, `payouts`, `publishers`, `affiliates`, `upload`, `qr-codes` |
| Learning | `courses`, `exercises`, `playgrounds` |
| Site users | `users` (register/login/me) |
| Workspace | `tasks`, `job-applications`, `workspace` (insights), `study-tracks` |

**Auth:** there are two separate identities.
- **Admins and publishers.** Middleware in `middleware/auth.ts`: `protect`, then `requireAdmin` / `requireAdminOrPublisher` / `requireAffiliate` / `restrictTo(...)`. Affiliates (`role: 'affiliate'`) only reach `/api/affiliates/me*`; their commission ledger lives in `services/affiliateLedger.ts` (commission planned at checkout, recorded once when the order is paid) with `AffiliateCommission`, `AffiliatePayment` (immutable, with an events timeline) and `AffiliateRequest` models. The client stores them as `dgh_token` / `dgh_admin`.
- **Site users (learners).** Middleware in `middleware/userAuth.ts`: `protectUser`, or `optionalUserAuth` for public pages that personalise. The client stores them as `dgh_user_token` / `dgh_user`.

**Errors:** controllers call `next(err)` or reply with `{ success: false, message }`. `errorHandler` maps Mongoose `ValidationError`, `CastError` and duplicate-key errors to 400, and maps body parse and size errors to 400/413.

**Shared services** (`services/`):

| File | What it does |
|---|---|
| `applicationStages.ts` | Job application stage rules |
| `couponPricing.ts` | Scoped coupons; `resourcePrice()` |
| `courseAccess.ts` | Unlocks linked resources for enrolled learners |
| `pdfPreview.ts` | First-N-pages preview PDFs (pdf-lib). At most 2 build at once with 20 queued (more → 503 `Retry-After`); one build is shared by everyone asking for the same preview; finished previews are kept within 40 MB, keyed by resource `updatedAt`. |
| `storage.ts` | S3 keys and signed URLs |
| `auditLog.ts` | Audit logging |

**Scripts** (`scripts/`):
- `seed.ts` is destructive and guarded.
- `seed-courses.ts` adds sample courses and changes nothing if data exists.
- `render-og-image.ts` re-renders the site-wide link-preview image (client `src/assets/og-image.png`) with the share-card design.
- `remove-standalone-exercises.ts` lists exercises outside a practice path (every question belongs to a path); `STANDALONE_DELETE=yes` deletes them with their learner saves, and a remote `MONGO_URI` needs `STANDALONE_ALLOW_REMOTE=yes`.
- Practice path seeds (`seed-*-practice.ts`, content in `scripts/<path>-course/`) add a folder and its questions unpublished, and change nothing that exists unless `*_UPDATE=yes`. `seed-design-practice.ts` adds the System Design path; check its content with `node --require ts-node/register/transpile-only ../.claude/tools/verify-design-course.cjs` (every solution passes, every starter fails).
- `preflight.ts`, `backfill-item-counts.ts`, `reset-admin-password.ts`.

**Tests:** `tests/*.integration.test.ts` (node:test) start the real server against `TEST_MONGO_URI`. The DB name must contain `test`, and the suites drop that DB first, so `npm test` runs the files one at a time (`--test-concurrency=1`); parallel files would wipe each other's data.

## Client (`dgh-tech-solutions-client/`)

Angular 18 standalone with lazy routes in `app.routes.ts`, preloaded by `core/routing/selective-preloading.strategy.ts`.

| Folder | Contents |
|---|---|
| `core/services/` | One service per API area. `MyLearningService` is the shared store of enrollments. `due-alerts.service.ts` feeds the header bell. |
| `core/utils/` | Pure business rules with specs: `application-stages`, `job-insights`, `calendar-interviews`, `due-alerts`, `offer`, `dates`, `return-url`, `video` |
| `core/guards/` | `auth.guard` / `admin-only.guard` (admin), `user-auth.guard` (learner), `unsaved-changes.guard` |
| `core/interceptors/` | `jwt.interceptor`; `due-alerts.interceptor` refreshes the bell after writes to tasks, job applications and study tracks |
| `layouts/` | `public-layout`, `admin-layout` |
| `pages/public/` | home, about, services, contact, courses, course-detail, enroll, learn (player), learning-hub (served at `/resources`: courses + study materials tabs), resources, hands-on, workspace, auth pages, legal pages |
| `pages/public/workspace/` | overview, courses (My learning), library, study-track, tasks (list + calendar), applications, insights, profile |
| `pages/public/hands-on/` | exercise list and track view, exercise page, playground (with `playground-picker` and `question-list`), `runtime/` (CodeRunner, runners, tracks), `lang-picker` |
| `pages/admin/` | dashboard, courses and enrollments, exercises, resources, coupons, payouts, publishers, publisher-dashboard, affiliates (list, new, detail), affiliate-dashboard, progress, services, messages, qr-codes, site-content, settings |
| `shared/components/` | navbar, footer, notification-bell, toast, course cards, offer-celebration, practice-card, lang-icon, … |

**API base:** `environment.apiUrl` is `http://localhost:8000/api` in dev and `/api` in prod (same origin through nginx).

**In-browser code runtimes** (hands-on and playground; no server-side execution):

| Runtime | How it runs |
|---|---|
| Editor | Monaco 0.52.2 (AMD) |
| JavaScript / TypeScript | Web Worker |
| Python | Pyodide 314.0.8 in a module worker, plus NumPy, pandas, Matplotlib and scikit-learn loaded on import (allowlist: `hands-on/runtime/py-packages.json`) |
| Web / React | React 18.3.1 UMD in a sandboxed iframe |
| PostgreSQL | PGlite 0.5.16 in a module worker, fresh DB per run |
| System design | `runtime/design/`: the diagram (`design.json`) is analysed in the page by a pure TypeScript model, then the tests run in the JavaScript worker |

- `angular.json` copies these runtimes into versioned `assets/vendor/<name>-<version>/` folders. When upgrading one, update `package.json`, `angular.json` and the loader path together.
- The Python data-library wheels (about 36 MB) are not in npm. `client/scripts/pyodide-packages/fetch.mjs` (`npm run pyodide:packages`, run by `prestart`/`prebuild`) downloads the allowlist's dependency closure from the Pyodide CDN into `client/vendor/pyodide-packages/` (git-ignored), checks each file's SHA-256 against `pyodide-lock.json`, and `angular.json` copies them into `assets/vendor/pyodide-314.0.8/`. The client build therefore needs network access the first time; later builds reuse the verified files. Running `ng serve` directly skips the hook, so run `npm run pyodide:packages` once first. `ng serve` reads `angular.json` only at start: a server started before the wheels or the asset entry existed answers their URLs with `index.html`, so restart it. The runner checks what Pyodide actually installed (`loadPackage` doesn't throw on a failed download) and tells the learner which library couldn't be downloaded; the details go to the browser console.
- Grading is client-side.
- System design runs (`runtime/design/`): `catalog.ts` lists the 19 block types with their capacity, latency and availability and their settings; `model.ts` (`analyseDesign`) works out traffic, load, latency, availability and single points of failure; `prelude.ts` gives the tests helpers (`checkLoad`, `reaches`, `edgesBetween`…) over `design` and `analysis`. Requirements come from the exercise's starter `design.json`. `answer.md` is a write-up and isn't graded. The API validates `design.json` (`designFileProblem` in `models/Exercise.ts`). `editor.ts` holds the pure canvas edits (add, connect, move, settings; each returns a new document) and `summary.ts` the plain-language estimate lines. `coach.ts` (`coachFindings`) turns the analysis into coach cards (what's wrong, which blocks, a hint question) and `notes.ts` turns the reasoning on blocks and connections (`note: { why, supports, risk }` in `design.json`, ignored by the engine) into the write-up's "Design notes" section between `<!-- design-notes:start/end -->` markers.
- Design canvas (`hands-on/design-canvas/`): built on `@foblex/flow` (pinned 19.4.0, MIT) in classic mode: the app owns the `DesignDoc` and the library only renders it and reports gestures. Pages load it with `@defer`, so the library (~420 kB raw) downloads only on design pages. Every edit is written back to `design.json` in the editor model, so saving, Reset, the solution view and tests work as for code files. The exercise page, the playground and the admin exercise form ("Edit on canvas") all use it. Its styles are a small theme of our own (encapsulation off, every rule under `.dc`), not the library's global theme. It also holds the beginner guide bar (Understand → Draw → Explain → Review; `[guide]="false"` in the admin form), "Your reasoning" fields, the coach panel (`coach-cards.component.ts`, also used by the pages' Analysis tab), `show(ids)` (select, centre, pulse), a status bar and fullscreen (the nearest `[data-dc-fullscreen]` element, so the write-up comes along). The left panel of the exercise and playground pages can be resized and hidden (`split-pane/brief-panel.ts` + `appSplitHandle side="before"`).
- TypeScript runs compile each file with Monaco's TypeScript service (strict, `moduleDetection: force`). Tests see the type errors as `__typeErrors`. Files that import each other run through `buildModuleProgram`; otherwise all files and the tests share one scope (`buildScriptProgram`).
- HTML & CSS path tests (api/scripts/html-course/build.ts) use `_at(width, fn)`: a script-free copy of the learner's page is rendered in a nested off-screen iframe of that width and the check runs inside it, posting its result back (the preview's opaque origin blocks reading the nested document directly). Media preferences are forced and state pseudo-classes become classes, so results are deterministic.

**Search engines and errors:**
- `core/services/seo.service.ts` runs on every navigation: the canonical link and `og:url` point at the page itself (`SITE_URL` + path, no query), the description comes from the route's `data.description` (or the default), and routes with `data.noindex` (accounts, checkout, workspace, admin, not found) get `robots: noindex`. Pages that load content (course, path, question, study material) call `setDescription()` when it arrives and `markNotFound()` on a 404.
- Unknown addresses render `pages/public/not-found` (the last route, `**`, inside the public layout). It must stay last: a wildcard earlier would also catch `/admin/...`.
- `GET /sitemap.xml` is built by the API (`controllers/sitemapController.ts`) from published paths, levels, questions, courses and study materials, cached 10 minutes; nginx sends `/sitemap.xml` there. There is no static sitemap file any more.
- `core/errors/reporting-error-handler.ts` replaces Angular's error handler: in production it posts each distinct browser error (message, stack, path; at most 5 per page load) to `POST /api/client-errors`, which logs one JSON line `{"level":"error","msg":"client error",…}` (no IP, user or query string; rate-limited). When a tab on an old version can't load a replaced lazy page after a deploy, it reloads once (not again within a minute).

**Styling:** global tokens and resets live in `src/styles.scss`. Components carry their own SCSS.
