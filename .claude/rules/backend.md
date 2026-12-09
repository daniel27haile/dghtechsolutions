---
paths:
  - "dgh-tech-solutions-api/**"
---

# Backend conventions (Express API)

## Structure
- `routes/<area>.ts` wires the middleware, `controllers/<area>Controller.ts` holds the handlers, and `models/<Name>.ts` holds the Mongoose schemas. Logic shared between controllers goes in `services/`.
- A new router must be mounted in `server.ts` under `/api/<area>`. If it needs a body over 10kb, add a scoped `express.json({ limit })` *before* the global parser, as courses admin, exercises and playgrounds do.
- Responses are `{ success: true, data }` or `{ success: false, message }`. Validation failures return 400 with a human-readable message. Unexpected errors go to `next(err)`, and `errorHandler` maps them.

## Auth and access
- **Admin routes:** `protect` + `requireAdmin`, or `requireAdminOrPublisher` where publishers are allowed. Publishers only ever see their own items.
- **Learner routes:** `protectUser`. Use `optionalUserAuth` for public endpoints that personalise for signed-in users.
- Scope every learner query by the owner (see `ownerId(req)` in `userTaskController.ts`). Never trust ids from the body for ownership.

## Data handling
- Input arrives already sanitised by `sanitizeBody`, which drops keys that start with `$` or contain `.`, so store multi-file code as arrays rather than objects keyed by filename. The query parser is `'simple'`, so query values are strings.
- Whitelist the fields a handler accepts; never spread `req.body` into a model.
- **Public responses never include:** secrets, Stripe ids, signed URLs for paid files, lesson content or meeting URLs for learners without an active enrollment, or other users' data.
- Mongo `limit(0)` means "no limit". Guard against it when a limit can be 0.
- Learner "today" comes from the browser's local day. The server accepts only ±1 day of UTC (see `learnerDay`).
- Optional time fields are "HH:mm" strings, validated. An empty string clears them.

## Payments and files
- Stripe webhooks use the raw body mounted before the JSON parser. Course purchases carry `type: 'course'` in the Stripe metadata.
- File fields accept only storage keys, or https URLs (http is also allowed outside production) (`checkFileFields`). Go through `services/storage.ts`, not the S3 SDK directly.

## Tests and scripts
- Every behaviour change gets a case in `tests/*.integration.test.ts`. The tests spawn the real server against `TEST_MONGO_URI`, and the DB name must contain `test`.
  ```bash
  DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
  ```
- To run the API locally from source, use `npx ts-node --files server.ts`. The `--files` flag is needed for `types/express.d.ts`.
- New seed and backfill scripts must refuse remote or production databases unless explicitly allowed, as `scripts/seed.ts` does, or must be non-destructive.
- Run `npm run build` (tsc) before reporting. The owner runs `dist/server.js`, so tell them to rebuild and restart.
