# DGH Tech Solutions

This is the source code for [dghtechsolutions.com](https://dghtechsolutions.com), a learning and services platform for people building a career in tech.

The site is built around three ideas: **Learn · Practise · Track**.

- **Learn.** Take courses, either self-paced or as part of a live cohort. Buy or download study materials such as PDFs, quizzes and flashcards.
- **Practise.** Write and run real code in the browser (JavaScript, TypeScript, Python, React, HTML/CSS and PostgreSQL). Nothing needs to be installed.
- **Track.** Use a personal workspace to plan study, manage tasks on a calendar, track job applications and interviews, and see job-search insights.

DGH Tech Solutions also offers its own services (technology packages), which the public site presents with a contact form.

---

## Contents

- [Who uses it](#who-uses-it)
- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Running it locally](#running-it-locally)
- [Configuration](#configuration)
- [Tests](#tests)
- [Deployment](#deployment)
- [Further documentation](#further-documentation)

---

## Who uses it

| Who | What they can do |
|---|---|
| **Visitors** | Browse services, courses, study materials and coding exercises; try the code playground; contact DGH. |
| **Learners** (free account) | Enrol in and take courses, buy study materials, save coding progress and playgrounds, and use the personal workspace. |
| **Admins** | Run the site: courses, enrolments, study materials, exercises, coupons, services, site text, messages, QR codes and settings. |
| **Publishers** | Upload and sell their own study materials, and see their sales and payouts. |
| **Affiliates** | Promote DGH with their own coupon codes, then track their commissions and confirm the payments they receive. |

Learners have their own sign-up and sign-in. Admins, publishers and affiliates share a separate admin login, and each role sees only its own area.

---

## Features

### Public site
- Home page with the Learn · Practise · Track overview, featured courses and study materials, and a live practice question
- Services (packages with "What's included"), About and Contact pages
- Privacy policy and terms
- QR-code short links (`/q/<slug>`) that redirect to any page and are managed from the admin panel

### Courses
- Self-paced courses and **live cohorts** that have start dates and limited seats
- Free or paid. A course with a price of 0 is free.
- Paid enrolment through **Stripe Checkout**
- A course player (`/learn/<slug>`) with video and text lessons and saved progress
- Preview lessons that anyone can watch before enrolling
- Lesson content and live meeting links are shown only to enrolled learners

### Study materials
- PDFs, quizzes and flashcards, free or paid
- Free previews of paid items (the first few PDF pages, quiz questions or flashcards)
- Cart, coupons and checkout
- Reviews and per-learner progress
- A quiz mode with inline explanations and keyboard shortcuts

### Hands-on coding (`/hands-on`)
- Exercises grouped by language. Each language has a learning path with Easy, Medium and Advanced levels, plus notes and checklists.
- Learning paths currently cover HTML & CSS, JavaScript, TypeScript, React (in TypeScript), Python and PostgreSQL, with hundreds of exercises.
- HTML & CSS exercises are checked by drawing your page at set screen widths (a phone and a laptop), so layouts, hover and focus styles, dark mode and reduced motion are tested as they really render.
- In TypeScript exercises, type errors count: a question passes only when the code has no type errors in strict mode.
- "Run tests" checks the learner's code. The solution unlocks after 3 test runs or a pass.
- A **playground** for free-form coding. Signed-in learners can save playgrounds, each holding up to 30 questions with their own notes and code.
- **All code runs in the learner's browser.** No code is sent to a server, so the feature costs nothing to run.

### Personal workspace (`/workspace`, signed-in learners)
- **My learning**: enrolled courses, progress and a practice summary
- **Library**: purchased and saved study materials
- **Study tracks**: study plans with tasks
- **Tasks**: a list and a calendar, coloured by status (overdue, today, upcoming, done), with optional due times
- **Job applications**: companies, stages, interview rounds and follow-ups, plus a short celebration when an application reaches *Offer*
- **Insights**: job-search figures by week, month, year or all time
- **Reminder bell** in the header for things that are due today or coming up

### Admin panel (`/admin`)
- Dashboard with visit analytics
- Management pages for courses and enrolments, study materials, exercises and exercise folders, learner progress, services, coupons, publishers and payouts, affiliates, QR codes, site content (home page text and hero image), contact messages and site settings
- A dashboard for publishers and a separate one for affiliates

---

## How it works

The project has two apps, a frontend and an API, backed by a MongoDB database.

```
Browser
  │
  ▼
Caddy (HTTPS)
  │
  ▼
nginx ── serves the Angular app (the pages people see)
  │      and forwards /api requests to ▼
  ▼
Express API (Node.js) ──► MongoDB Atlas   (all data)
                      ──► Stripe          (payments)
                      ──► Amazon S3       (uploaded files, PDFs, images)
```

1. The **client** is a single-page app built with Angular. It runs in the browser, draws every page and calls the API for data.
2. The **API** handles accounts, content, payments and uploads, and stores everything in MongoDB.
3. **Stripe** takes payments. After a successful payment, Stripe calls the API's webhook, and the API then unlocks the course or study material.
4. **S3** stores uploaded files. Paid PDFs are only ever served through short-lived signed links.
5. **Coding exercises** run entirely in the browser using bundled runtimes:

   | Language | Runs on |
   |---|---|
   | JavaScript / TypeScript | Web Worker |
   | Python | Pyodide (Python compiled to WebAssembly) |
   | HTML/CSS and React | Sandboxed iframe with React 18 |
   | PostgreSQL | PGlite (Postgres compiled to WebAssembly), with a fresh database on every run |
   | Code editor | Monaco (the editor used in VS Code) |

---

## Tech stack

| Area | Technology |
|---|---|
| Frontend | Angular 18 (standalone components, signals), TypeScript, SCSS |
| Backend | Node.js, Express 4, TypeScript |
| Database | MongoDB with Mongoose 8 |
| Auth | JWT, bcrypt password hashing |
| Payments | Stripe Checkout and webhooks |
| Files | Amazon S3 (any S3-compatible store works), pdf-lib for preview PDFs |
| Security | helmet, CORS, rate limiting, request sanitising, request size limits |
| Tests | Karma/Jasmine (client), `node:test` integration tests against a real MongoDB (API) |
| Hosting | Docker, nginx, Caddy (automatic HTTPS), DigitalOcean droplet |
| CI/CD | GitHub Actions |

---

## Repository layout

```
dghtechsolutions/
├── dgh-tech-solutions-client/   Angular frontend
│   └── src/app/
│       ├── pages/public/        Public pages, courses, hands-on, workspace
│       ├── pages/admin/         Admin panel
│       ├── core/                Services (API calls), guards, interceptors, business rules
│       ├── shared/components/   Navbar, footer, cards, dialogs, ...
│       └── layouts/             Public and admin page layouts
├── dgh-tech-solutions-api/      Express API
│   ├── server.ts                Entry point
│   ├── routes/ controllers/     One pair per area (courses, resources, payments, ...)
│   ├── models/                  Mongoose schemas
│   ├── middleware/              Auth, uploads, validation, errors
│   ├── services/                Shared logic (pricing, access, storage, previews, ...)
│   ├── scripts/                 Seeding, maintenance and practice-content builders
│   └── tests/                   Integration tests
├── deploy/                      Caddy config and stack env template
├── docker-compose.yml           Production stack
├── docs/                        Architecture and product decisions
└── .github/workflows/           CI and deployment
```

---

## Running it locally

### Requirements
- Node.js 22 (the API needs at least 18; CI and Docker use 22)
- A **local** MongoDB (`mongod`), or MongoDB in Docker
- Chrome, for the client tests

### 1. Start a local database

```bash
docker run -d --name dgh-mongo -p 27017:27017 mongo:7
```

> **Don't point local work at the production database.** The hosted MongoDB Atlas database holds live production data. Use a local database for development, seeding and tests.

### 2. Start the API

```bash
cd dgh-tech-solutions-api
npm install
# create .env (see Configuration below); at minimum:
#   MONGO_URI=mongodb://127.0.0.1:27017/dgh_dev
#   JWT_SECRET=<any random string of 32+ characters>
npm run dev            # http://localhost:8000/api  (health check: /api/health)
```

### 3. Start the client

```bash
cd dgh-tech-solutions-client
npm install
npm start              # http://localhost:4200
```

In development the client calls the API at `http://localhost:8000/api`.

### 4. Add data (optional)

An empty database gives you an empty site. These scripts fill a **local** database. `DOTENV_CONFIG_PATH=/dev/null` makes sure they ignore any `.env` file:

```bash
cd dgh-tech-solutions-api

# Creates an admin account plus demo services and site content.
# DESTRUCTIVE: it wipes admin users, services and site content first.
DOTENV_CONFIG_PATH=/dev/null SEED_CONFIRM_WIPE=yes ADMIN_SEED_PASSWORD='<12+ characters>' \
  MONGO_URI=mongodb://127.0.0.1:27017/dgh_dev npm run seed

# These add sample content and change nothing if the content already exists
DOTENV_CONFIG_PATH=/dev/null MONGO_URI=mongodb://127.0.0.1:27017/dgh_dev npx ts-node scripts/seed-courses.ts
```

The seed script refuses to run against a non-local database or when `NODE_ENV=production`. To change an admin's password later, run `npx ts-node scripts/reset-admin-password.ts <email>`. It uses the database in `.env`.

Learners can sign up at `/signup`. Admins sign in at `/admin/login`.

---

## Configuration

The API reads `dgh-tech-solutions-api/.env`. **Never commit this file.**

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Secret for signing sign-in tokens. Production requires 32+ characters. |
| `FRONTEND_URL` | In production | Public site URL, used for CORS and Stripe redirect links |
| `PORT` | No | API port (default `8000`) |
| `NODE_ENV` | No | `development` or `production` |
| `JWT_EXPIRES_IN` | No | Sign-in lifetime (default `7d`) |
| `STRIPE_SECRET_KEY` | For payments | Stripe API key |
| `STRIPE_WEBHOOK_SECRET` | For payments | Verifies that webhook calls really come from Stripe |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET` | For uploads | S3 storage. Without them, uploads return 503 and the rest of the site still works. |
| `AWS_S3_ENDPOINT`, `AWS_S3_FORCE_PATH_STYLE` | No | For S3-compatible storage other than AWS |
| `PUBLIC_API_URL` | No | Use when the API runs on a different domain from the site |
| `TRUST_PROXY` | No | Number of proxies in front of the API (default `1`; the Docker stack sets `3`: Cloudflare → Caddy → nginx) |
| `PUBLIC_CACHE_TTL_MS` | No | How long anonymous public reads are cached in memory (default `30000`; `0` turns it off) |
| `API_RATE_LIMIT_MAX` | No | Only for load tests on a staging copy; leave unset in production (default 1000 requests per 15 min per IP) |

In production the API checks these at startup and refuses to start if something essential is missing.

---

## Tests

```bash
# Client: unit tests, headless Chrome
cd dgh-tech-solutions-client
npm run test:ci

# API: integration tests that start the real server against a disposable database.
# The database name must contain "test"; the suite drops it before running.
cd dgh-tech-solutions-api
DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
```

`DOTENV_CONFIG_PATH=/dev/null` stops the tests from loading your real `.env`.

---

## Deployment

Production runs as three Docker containers on a DigitalOcean droplet: **Caddy** (HTTPS), **nginx with the frontend**, and the **API**. MongoDB Atlas, Stripe and S3 are external services.

1. **CI** (`.github/workflows/ci.yml`) runs on every push and pull request. It builds the API and runs its tests against MongoDB 7, then runs the client tests and the production build.
2. **Deploy** (`.github/workflows/deploy.yml`) runs only after CI passes on `main`. It builds and pushes both Docker images, updates the droplet, restarts the stack and checks that the live site responds.

**A merge to `main` goes to production.** Do your work on a branch.

Step-by-step server setup, rollback and troubleshooting are in [DEPLOYMENT.md](DEPLOYMENT.md) and [DOCKER.md](DOCKER.md).

---

## Further documentation

| File | Contents |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Detailed structure: API routers, auth, services, client folders, runtimes |
| [docs/product-decisions.md](docs/product-decisions.md) | Confirmed product and design rules (read these before changing UI or behaviour) |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Production deployment guide |
| [DOCKER.md](DOCKER.md) | Docker stack notes |
| [CLAUDE.md](CLAUDE.md) and `.claude/` | Context, rules, agents and safety hooks for Claude Code |

> `dgh-tech-solutions-client/src/README.md` is outdated. Use this file instead.

---

© DGH Tech Solutions. All rights reserved.
