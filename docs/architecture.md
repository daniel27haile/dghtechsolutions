# Architecture

## Production

```
Browser ──► Caddy :80/:443 (TLS, deploy/Caddyfile)
              └─► frontend container: nginx serves the Angular build, proxies /api
                    └─► backend container: Express API on :8000
                          └─► MongoDB Atlas (external)
                          └─► S3 (uploads), Stripe (checkout + webhook)
```

- The images are `<DOCKERHUB_USERNAME>/dgh-backend` and `dgh-frontend` (`docker-compose.yml`).
- `.github/workflows/deploy.yml` runs after the **CI** workflow completes on `main`. It builds and pushes both images, copies the stack config to the DigitalOcean droplet, restarts it, and smoke-tests the public site.
- `DEPLOYMENT.md` and `DOCKER.md` are the operational docs. `deploy/stack.env.example` lists the stack variables.

## API (`dgh-tech-solutions-api/`)

**Entry point:** `server.ts`. It sets things up in this order:
1. `dotenv`, then `validateEnv()` (`config/env.ts`). Production refuses to start without `MONGO_URI`, a JWT secret of 32+ characters, `FRONTEND_URL`, or with S3 partly configured.
2. The `'simple'` query parser, `helmet` (no CSP; the API serves no pages), and CORS. In production, CORS allows `FRONTEND_URL` and dghtechsolutions.com.
3. `express.raw` for `/api/payments/webhook` (Stripe signature check). This must come before the JSON parser.
4. JSON body limits: 256kb for `/api/courses/admin`, `/api/exercises` and `/api/playgrounds`; 10kb for everything else.
5. `sanitizeBody`, then `apiLimiter` on `/api/`.
6. `/api/health` (reports DB state), then the routers, the 404 handler and `errorHandler`.
7. `GET /q/:slug` is the public QR redirect, outside `/api`.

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
| `pdfPreview.ts` | First-N-pages preview PDFs (pdf-lib) |
| `storage.ts` | S3 keys and signed URLs |
| `auditLog.ts` | Audit logging |

**Scripts** (`scripts/`):
- `seed.ts` is destructive and guarded.
- `seed-courses.ts` and `seed-exercises.ts` add samples and change nothing if data exists.
- `preflight.ts`, `backfill-item-counts.ts`, `reset-admin-password.ts`.

**Tests:** `tests/*.integration.test.ts` (node:test) start the real server against `TEST_MONGO_URI`. The DB name must contain `test`, and the suites drop that DB first.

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
| Python | Pyodide 314.0.8 in a module worker |
| Web / React | React 18.3.1 UMD in a sandboxed iframe |
| PostgreSQL | PGlite 0.5.16 in a module worker, fresh DB per run |

- `angular.json` copies these runtimes into versioned `assets/vendor/<name>-<version>/` folders. When upgrading one, update `package.json`, `angular.json` and the loader path together.
- Grading is client-side.

**Styling:** global tokens and resets live in `src/styles.scss`. Components carry their own SCSS.
