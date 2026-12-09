# DGH Tech Solutions

The website for DGH Tech Solutions (dghtechsolutions.com) has five parts:
- a public marketing site: services, resources, contact
- a learning platform: courses with Stripe checkout, study materials, in-browser coding exercises and a playground
- a personal workspace for signed-in users: tasks calendar, job applications, insights, study tracks, library
- an admin panel
- publisher accounts for study materials
- affiliate accounts: admin-created, their own coupon codes, commission ledger and payment confirmation (see docs/product-decisions.md)

| Path | What it is |
|---|---|
| `dgh-tech-solutions-api/` | Express 4 + TypeScript API, Mongoose 8 / MongoDB |
| `dgh-tech-solutions-client/` | Angular 18 standalone SPA |
| `docs/` | `architecture.md` (structure, APIs, data flow), `product-decisions.md` (confirmed features and UX rules) |
| `.claude/` | Agents, area rules, the safety hook, and tools: `visual-check`, `seed-demo`, plus course-authoring helpers `docx-extract`, `pdf-split`, `validate-draft` |
| `course-drafts/` | Gitignored. Course and question-bank drafts made by `dgh-course-author` from the owner's source material. |
| `docker-compose.yml`, `deploy/`, `DEPLOYMENT.md`, `DOCKER.md` | Production stack and ops docs |

@docs/architecture.md
@docs/product-decisions.md

Area-specific conventions load automatically from `.claude/rules/frontend.md` and `.claude/rules/backend.md`. `dgh-tech-solutions-client/src/README.md` is outdated; ignore it.

## Commands

**API** (`dgh-tech-solutions-api/`):
- `npm run dev`: dev server on :8000
- `npm run build`: `tsc` to `dist/`. `npm start` runs `dist/server.js`.
- Tests, with a local `mongod`:
  ```bash
  DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
  ```

**Client** (`dgh-tech-solutions-client/`):
- `npm start`: `ng serve` on :4200
- `npm run test:ci`: Karma, headless
- `npm run build:prod`: production build

**Visual check:** build the client, run a scratch API (port 8100, local MongoDB on 27099), then:
- `node .claude/tools/seed-demo.mjs` fills it with a stable demo learner's workspace.
- `node .claude/tools/visual-check.mjs --login demo.learner@example.test,demo-learner-pass-2026 …` takes the screenshots.

The full recipe is in `.claude/agents/dgh-ux-reviewer.md`.

CI (`.github/workflows/ci.yml`, Node 22) runs the API build and tests against `mongo:7`, then the client tests and production build. Docker images are built on PRs.

## Agents

| Agent | Role |
|---|---|
| `dgh-engineer` | Implements changes across the API and client |
| `dgh-qa-reviewer` | Read-only. Checks for regressions, test coverage and the build, for any feature. |
| `dgh-ux-reviewer` | Read-only. Takes screenshots at desktop and phone widths and checks the design rules, for visible UI changes. |
| `dgh-security-reviewer` | Read-only. Covers auth, payments, uploads, personal data and secrets. |
| `dgh-course-author` | Turns PDFs, Word files, screenshots or pasted text into a course or question-bank **draft** (`course-drafts/<name>/draft.json` + `review.md`). Never imports or publishes. |

Use the reviewers only when the change calls for them.

**Question-bank format** (from the models): multiple choice needs exactly four choices A–D and one correct letter. Flashcards are question, answer and explanation. There's no per-question topic or difficulty field. There's no bulk import yet, so reviewed drafts are entered through the admin panel, unpublished.

## Safety rules

The hook `.claude/hooks/guard-bash.mjs` (configured in `.claude/settings.json`) checks every Bash command before it runs. When it blocks one, follow its message and don't work around it. It blocks:
- hosted MongoDB connections
- API servers, scripts, tests and seeds without `DOTENV_CONFIG_PATH=/dev/null` and a literal local `MONGO_URI` (`TEST_MONGO_URI` for tests)
- pushes to `main`
- stopping processes on ports 8000 and 4200

The rules below still apply, because the hook cannot see everything.

- The MongoDB Atlas DB in `.env` is **shared production**. Never seed, test or run scripts against it.
  - Use a local `mongod` and `DOTENV_CONFIG_PATH=/dev/null`.
  - Test DB names must contain `test`.
- The owner usually has their own API (`node dist/server.js`, :8000) and `ng serve` (:4200) running. Never stop them.
  - Tell the owner to rebuild and restart the API after API changes, and to restart `ng serve` after `angular.json` changes.
- Never commit `.env` files or secrets. Commit only when asked, and branch off `main` first. CI on `main` deploys to production.
