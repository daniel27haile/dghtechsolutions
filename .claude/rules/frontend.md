---
paths:
  - "dgh-tech-solutions-client/**"
---

# Frontend conventions (Angular client)

## Components
- Components are standalone. State lives in signals, with `computed()` for derived values and `effect()` only for side effects. Use `input()`/`output()` and the new control flow (`@if`, `@for` with `track`, `@let`).
- Both inline templates and `templateUrl` files exist. Follow what the file you're editing already uses.
- A form value read inside `computed()` must itself be a signal. A past bug came from wrapping a plain form value in `computed()`, which never updated.
- New pages are lazy-loaded in `app.routes.ts`. Learner-only routes use `userAuthGuard`; admin routes sit under the admin layout guards.

## Logic
- Put business rules in pure functions in `core/utils/` with a `*.spec.ts` beside them, and keep components thin. Reuse the existing rules instead of re-deriving them:
  - `application-stages.ts`: `isEndedStage`, `followUpsStopped`
  - `job-insights.ts`, `calendar-interviews.ts`, `due-alerts.ts`, `offer.ts`
  - `dates.ts`: `localDay`, `calendarDay`, `formatCalendarDate`, `formatClockTime`
  - `return-url.ts`: `safeReturnUrl`
- Dates the user picks are **local calendar days** ("YYYY-MM-DD"). Use `localDay()`, `calendarDay()` and `formatCalendarDate()` from `dates.ts`, not `toISOString()` slicing, which shifts days across timezones.
- Services wrap the API under `environment.apiUrl`. `jwt.interceptor` attaches tokens. After writes to tasks, job applications or study tracks, `due-alerts.interceptor` refreshes the bell.
- Deep links use query params (`?app=`, `?status=`, `?view=calendar&date=`), which the page removes after use.

## Styling
- Use the tokens in `src/styles.scss`:
  - colour: `--brand`, `--ink`, `--ink-2`, `--body`, `--muted`, `--line`, `--line-2`, `--surface`, `--surface-2`, `--success`, `--warning`, `--danger`
  - type: `--fs-*`, `--fw-*`
  - shape: `--radius*`, `--shadow*`
  Don't hard-code new colours or fonts.
- Follow the "plain, professional" rules in `docs/product-decisions.md`: no gradient text, glow, emoji, uppercase eyebrows or coloured left-border stripes.
- On phones (≤640px):
  - Form fields use 16px text (prevents iOS zoom).
  - Menus become bottom sheets with 52px rows. Copy the pattern in `pages/public/hands-on/lang-picker` and `workspace-applications/status-picker`.
  - Nothing may cause horizontal page scroll.
- The global CSS strips list markers. Set `list-style: decimal` on ordered lists that need numbers.

## Accessibility
- Custom menus and dialogs support the keyboard (arrows, Home/End, Enter/Space, Escape) and return focus to their trigger.
- Use the right `aria-*` roles. Icon-only buttons get `aria-label`.
- Charts get an sr-only table. Animations respect `prefers-reduced-motion`.

## Verify
- In `dgh-tech-solutions-client/`, run `npm run test:ci` and `npx ng build --configuration production`.
- For visible changes, also take screenshots at 1440 and 390 wide with `.claude/tools/visual-check.mjs`.
