# Product decisions

These decisions were confirmed with the product owner. Treat them as requirements: keep them when changing nearby code, and ask before reversing one. Add new decisions here when they're made, with the month.

## Positioning and look

- DGH is a commercial learning and services platform. The core message is **Learn · Practise · Track**, shown as the home page pillars. The pillars are never a swipe row: on ≤960px they stack as compact rows.
- **Design should look plain and professional, never "AI-generated."**
  - No gradient text, glow blobs, floating chips, fake metrics, script fonts, emoji, uppercase eyebrow labels, or coloured left-border accent stripes on rows or chips.
  - Saturated gradients have been flattened. Use line icons, not emoji.
- **Type:** Inter for headings and body (Manrope was removed). Use the tokens in `src/styles.scss` with a maximum weight of 700.
- **Mobile first.**
  - Collections (courses, study materials) are a grid on desktop and a horizontal scroll-snap rail on ≤760px.
  - Custom menus become bottom sheets with 52px rows on ≤640px, and form fields use 16px text on phones.
  - Pages must not scroll horizontally. Grid children that hold scrolling strips need `min-width: 0`.
- **Full-width workspace pages.** The owner flagged right-side white space caused by a max-width on Insights.
- Prices are **USD only**.

## Home page

- Hero right side, in priority order:
  1. the admin hero image (Site Content → Hero image; the owner relies on it)
  2. a live practice question from a real quiz
  3. upcoming courses
  4. nothing, with the copy going full width
- CMS hero title and subtitle override the default copy.
- Stats come from real catalog counts, and zero counts are hidden.
- The closing banner switches to "Keep going" when the user is signed in.

## Courses and study materials

- **Course** is the only course entity. Free or paid is worked out per format: price 0 means free. Study materials are **Resources**.
- Lessons have stable `_id`s. Course progress lives on the Enrollment and is **recomputed against the course's current lessons**. Admin edits that add or remove lessons resync progress.
- Lesson content and the live-cohort `meetingUrl` are served only to learners with an active enrollment.
- Paid items offer a free preview sized by the admin field `previewPageLimit` (PDF pages, quiz questions or flashcards; 0 means no preview). Lessons flagged `isPreview` open in a "Watch preview" dialog.
- After sign-in, users return to the page they came from (`safeReturnUrl`). The default landing page is `/workspace/courses` ("My learning").

## Hands-on coding

- **Free and in-browser only.** There is no paid or third-party code execution. Java and Angular exercises were deferred for that reason; revisit only if the owner asks.
- The learner-facing wording is "Run tests" / "Tests". Code identifiers still say "check".
- The solution unlocks after 3 test runs or a pass.
- No points, badges or guilt-inducing streaks. The practice card shows plain progress.
- "Next exercise" stays in the same language.
- A JavaScript path folder may also hold "web" exercises (an HTML page plus `script.js`) for DOM questions, which need a real page. Every other folder holds only its own language (`folderAcceptsRuntime`, API and client).
- Run button colours: an outlined Run and a blue Run tests. Green would clash with "passed".
- **Touch screens** (Dec 8 2026): the code editor and playground fields use 16px text on any touch screen, because iOS Safari zooms the page in on smaller fields. The playground language picker is a bottom sheet on phones in portrait and landscape; elsewhere it's a menu that opens on the side of the button with room.
- **Questions in a playground** (Dec 8 2026): a saved playground holds up to 30 questions, each with its own title, notes, code and a "done" tick, so a learner can keep one playground (e.g. "array-pg") per topic. You name a playground when you save it; afterwards the pencil next to the name renames it, and the "⋯" menu has Rename, Duplicate and Delete. Saved playgrounds are picked from a custom "Your playgrounds" list (name, language, questions done, date), not a native select, because phones draw a native select's options in small system text. On phones the question list, the playground list and the "⋯" menu are bottom sheets with 52px rows. Playgrounds saved before this change open with their code and notes as "Question 1"; this happens on first open and doesn't change their "updated" date, so no migration script is needed.
- **TypeScript path** (Dec 8 2026, the owner's 75 questions): folder `typescript-beginner-to-advanced` (sortOrder 17), 25 questions per level, content in `api/scripts/ts-course/`, seeded with `scripts/seed-ts-practice.ts` (`TS_PRACTICE_*`). **Type errors count**: every TypeScript question ends with a "No type errors" test, and questions about types add a "Type checks: leave these lines as they are" block (`Expect<Equal<…>>`, `// @ts-expect-error`) at the bottom of main.ts. The runner passes the editor's strict-mode errors to tests as `__typeErrors`; JavaScript runs are unchanged. Every TypeScript file is its own module (`moduleDetection: force`), so a learner's code never clashes with the solution tab or browser globals, and files can `import` from each other (`buildModuleProgram`, tests read exports with `__load('./name')`).
- **HTML & CSS path** (Dec 9 2026, content designed by Claude with full ownership from the owner): folder `html-css-beginner-to-advanced` (runtime `web`, sortOrder 12, so it sits before JavaScript as the natural first step), 25 questions per level, content in `api/scripts/html-course/`, seeded with `scripts/seed-html-practice.ts` (`HTML_PRACTICE_*`). Every question is index.html + styles.css. Easy = semantic HTML, accessible images/forms/tables and CSS foundations; Medium = flexbox, grid, media queries, positioning/stacking, selectors, custom properties, motion, accessible patterns; Advanced = grid areas, subgrid, container queries, clamp(), :has(), layers, nesting, logical properties, dark mode, reduced motion, print, native components (details, popover), and a capstone. **Tests check real rendering, not CSS text**: `_at(width, fn)` renders a script-free copy of the learner's page in an off-screen frame of an exact width and runs the check inside it (the preview is an opaque-origin sandbox, so the frame posts results back). The copy forces light/no-preference unless a test asks for dark, reduced motion or print, and turns `:hover`/`:focus-visible`/… into classes, so results never depend on the learner's Preview size or OS settings. Verified: all 75 solutions pass and starters fail in headless Chrome, also under emulated dark mode + reduced motion and a 320px preview.
- **Diagrams in notes** (Dec 9 2026, extended to every path the same day): a ```` ```figure name ```` fence in any hands-on note, exercise instructions, course lesson notes (`/learn`) or the admin previews renders a built-in diagram. Registry: `client/.../hands-on/runtime/figures.ts` (HTML & CSS diagrams) merging `figures-code.ts` (JavaScript, Python, React, TypeScript, plus shared ideas like references, recursion and async timelines, with `py-` variants where the code differs) and `figures-sql.ts`. Building blocks (boxes, chips, arrows, panels, 12-column timelines, trees, nested layers, array cells, tables) live in `figure-kit.ts` with styles in `figures-code.scss`; `figures.scss` is imported globally because notes go through `[innerHTML]`. Diagrams are plain HTML + CSS, never SVG, inline styles or images, because Angular's sanitizer strips those; the spec runs every figure through the real sanitizer. Each has an `aria-label` description and a caption; an unknown name shows a visible "Unknown figure" line. 63 diagrams, used in 74 places across the six paths, placed only where a picture explains the idea faster than text and not repeated across levels. To add one: an entry in the right figures file, styles only if the kit doesn't cover it, and a fence in the note.
- **System Design path** (Dec 10 2026; the owner's question bank from ChatGPT, reworked by Claude with full ownership): folder `system-design-beginner-to-advanced` (runtime `design`, sortOrder 40, free), Easy 20 / Medium 25 / Advanced 30 questions, content in `api/scripts/design-course/`, seeded with `scripts/seed-design-practice.ts` (`DESIGN_PRACTICE_*`). Changes from the bank: the ten Easy "foundation" questions (what is a server, latency vs throughput…) became the Easy notes, because they're concepts to read rather than designs to draw; every other question became a scenario with numeric requirements (reads/writes per second, p99, availability) so the diagram can be checked. A few were merged or reshaped so that each tests something the model can check (e.g. "design for 99.99%" became 99.95% in one region, plus a separate two-region question at 99.99%). Each question has a diagram (graded by tests) and a seven-step write-up (`answer.md`, ungraded) with a model answer. Block names are generic (no vendor names). The analysis is a teaching model with published round numbers (the Easy notes list them). Read replicas without automatic failover still count as a single point of failure, because writes stop if the primary fails. The design canvas (layout revised Dec 10 2026 after the owner found separate tabs hard to follow; inspiration: Codemia's resizable notes + diagram split): the diagram and the write-up sit side by side with a draggable divider (remembered per browser, can be hidden), and the side panel switches between "Write-up" and "JSON" (JSON edits update the canvas live). "Add block" opens a block menu; the selected block's settings float over the canvas; while nothing is selected a foldable "Requirements & estimate" card shows (folded on exercises, open in the playground, where it becomes "Your targets" and the learner sets the numbers). The Console tab is called "Analysis" and shows a live estimate. Phones stack canvas, write-up and Analysis, with "Connect to…" instead of dragging. Placeholder text in the playground follows the chosen language, and design pages say "design" where code pages say "code". The first view fits the diagram but never zooms below 75%, so blocks stay readable on a phone (you pan to see the rest).
- **"What's inside" level preview** (Dec 10 2026, the owner's idea): on the /hands-on path cards, hovering, focusing or tapping an Easy/Medium/Advanced tile shows that level's main topics (up to 6, plus "+ N more topics in the notes"), its question and notes counts, and "Unlocks when you finish X" for locked levels, so learners can see what's ahead without unlocking it. Topics are worked out from the level's own notes, so there is nothing extra to write: the "## What you will learn" bullets, or else the "## Detailed lesson notes: X" headings, or else the other non-generic headings (`api/services/levelHighlights.ts`, cached per folder until its `updatedAt` changes; note bodies are never sent). The card is no longer one big link: the title link stretches over the card and the tiles are buttons above it. Mouse: hover shows, click keeps it open. Touch/keyboard: tap/focus shows, tap/Enter again or Escape or pressing elsewhere closes. It opens above the tiles, or below when the card is near the top of the screen.

## Workspace

**Reminders (header bell).**
- In-app only; an email digest was suggested as a later step.
- Unseen reminders sit in a "New" section at the top. The badge counts every unseen reminder.

**My Tasks calendar.**
- Colours by status: red for overdue, blue for due today, green for upcoming, and gray struck-through for done.
- A plain dot legend sits above the grid.
- Tasks may have an optional time.

**Interviews on the calendar.**
- Interview rounds from Job Applications appear as purple pills showing "time + company". Clicking one opens the application.
- Cancelled rounds are hidden, completed rounds show as gray history, and past scheduled rounds prompt "Log how it went".

**Job application stages** (`core/utils/application-stages.ts`).
- The **ended stages** are Offer, Rejected, Withdrawn and No Response.
  - Ended applications are never offered or shown an upcoming interview anywhere (form, "+ Schedule round", bell, calendar, overview).
  - Their history is kept.
- Follow-up reminders stop only for **Rejected and Withdrawn**.
- "Interview scheduled" requires an interview date unless one is already scheduled.

**Offer milestone.**
- A celebration dialog shows **once**, when a save moves an application **into** Offer.
  - It includes a short confetti burst (skipped when reduced motion is on), a sincere note, "Before you say yes" steps, and a count of other open applications.
- The overview shows a dismissible congratulations card.

**Job Search Insights.**
- A plain figures strip, a single-series bar chart, and a pipeline that links to filtered applications.
- Period tabs (Week / Month / Year / All time) with ‹ › arrows and "Today". Clicking the period label opens a quick picker (month grid, year grid, date, and shortcut chips).
- There is deliberately no free date-range picker.

**Status picker.** A coloured pill with a caret. It is a grouped menu on desktop and a bottom sheet on phones.

## Admin

- **Visit analytics use UTC.** The dashboard's This week / month / year counters and the 7-day chart all use UTC day boundaries (weeks start on Monday), so the numbers always agree with each other whatever time zone the server runs in.
- **Dashboard stat cards** (visits, Courses, Messages) use line icons and sentence-case labels in a fixed 3-column grid (2 columns on tablets and phones; no icon on phones).
- **No Projects feature** (removed Dec 7 2026, owner's decision). It had no public page: home "Recent client work" and the Services work list are hard-coded. The admin pages, the `/projects/:slug` page and `/api/projects` are gone. The `projects` Mongo collection was left untouched.
- **Services = packages.** Admin edits only what the public package card shows: title, short description, "What's included" (`features`, one per line), published and order. Full description, image, icon and featured were removed because nothing showed them.
- **Site Settings** keep only fields the site reads: business name (reply templates), logo name (logo alt text), footer line, contact, social links and publisher payouts. Founder name, domain, logo URLs and meta description/keywords were removed; the logos are fixed image files, and the meta tags live in index.html.
- Admin buttons use the global `btn btn--primary` / `btn--secondary` classes. The single-dash `btn-primary` is only styled where a component defines it locally.

## Affiliates

Added Dec 7 2026. People who promote DGH with their own coupon code and earn a commission.

- **The role is called "Affiliate".** Affiliates are admin users with `role: 'affiliate'`. The admin creates each account after approving the person; there is no public sign-up. Affiliates use the normal admin login but only see **My dashboard** (`/admin/affiliate-dashboard`). Every other admin route redirects them there, and the API answers 403.
- **Coupons belong to one affiliate** (coupon `scope: 'affiliate'`). Each coupon has a customer discount, an affiliate commission (% of the sale or a fixed amount per order), a start date, an end date (required) and an optional usage limit. These coupons are managed only under Affiliates. The general Coupons page hides them and refuses to edit or delete them, so the commission history stays intact.
- **What can be promoted.** DGH-owned items are open to every affiliate. For their own items, a publisher chooses No affiliates (the default), All affiliates, or Only the affiliates I choose. The affiliate dashboard lists exactly what their coupon works on.
- **Commission is worked out on what the customer pays** after the coupon discount. There is no commission on free orders, or when an affiliate buys with their own code.
- **Who pays commission on publisher items** is agreed per publisher (admin sets it on the Publishers page): the publisher pays it from their earnings, DGH pays it, or it is split in proportion to each side's share of the sale. A change applies to sales from then on; past orders keep the split they were sold with.
- **Today coupons work on study-material checkout only.** Courses, premium features and full My Learning access will become promotable when they can be bought with a coupon.
- **Balance.** Earned = commissions not reversed. Paid = payments the affiliate confirmed. Waiting = payments recorded but not yet confirmed (or disputed). Owed = earned − paid − waiting. An affiliate can request up to what is owed minus an open request, and can have only one open payment request at a time.
- **Payments are bank transfers made outside the site.** The admin records each one (amount up to what is owed, method, reference required for bank transfers, date). The affiliate then confirms receipt or reports a problem with a reason. The admin replies, and the payment goes back to waiting for confirmation. Payments are never edited or deleted. A payment that isn't confirmed can be voided with a reason. Every step is kept in the payment's timeline, which both sides see as the record if there is a dispute.
- **Commissions can be reversed** (for example after a refund) with a reason. They stay in the history, crossed out.
- **Requests.** Affiliates can ask for a coupon renewal or change (one open request per coupon) and for payment. A payment request is closed by recording the payment or by declining it.
- **Deactivating an affiliate** turns off all their coupons and signs them out. Their history and balance are kept.
- Affiliates never see customer emails or order ids. The admin sees the customer email on each commission.

## Data and safety

- The Atlas database is shared production. Sample exercises were seeded into it only with the owner's explicit OK. Ask before any write to it.
- Never return secrets, signed paid-file URLs or Stripe ids in public responses. Publishers and affiliates are limited to their own areas; admin-only routes use `requireAdmin`.
