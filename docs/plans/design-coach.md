# System design workspace: the "coach" redesign

Status: v1 built (Dec 11 2026): all four ideas, status bar, Preview. v2 not started. Owner decided: Claude, on the owner's instruction to take ownership.
Follows [system-design-ide.md](system-design-ide.md) (canvas, engine, question bank are built).

## Problem

Learners on the design exercises and playground told us (and we saw in screenshots) that:

- The diagram, the brief and the write-up compete for space, and it isn't clear what to do first.
- The analysis says *what* is wrong ("SQL database: single point of failure") but not *where*
  on the diagram or *what to think about next*.
- There's nowhere to put the reasoning behind a block ("why a cache? what's the risk?") except the
  separate write-up, so the reasoning drifts away from the diagram.

## Inspiration (ideas, not looks)

- **Codemia's whiteboard**: prompt, write-up and diagram side by side with resizable dividers.
- **Tierslate**: explanations tied to parts of the diagram (walkthrough steps highlight shapes,
  risks pinned to shapes), plus a status bar and fit/zoom hints.

We keep DGH's own light style and our strength neither tool has: the live load/latency/availability
engine and graded checks.

## Design: four ideas

1. **Everything visible together.** The brief (left), the diagram (middle) and the write-up (right)
   stay on one screen. Both side panels can be resized and hidden; a hidden panel leaves a slim tab
   to bring it back. Fullscreen puts the diagram and write-up on the whole screen.
2. **Reasoning lives on the diagram.** Every block and connection gets "Your reasoning": *Why it's
   here*, *Requirement it supports*, *Trade-off or risk*. Blocks with reasoning show a marker. One
   click copies all of it into the write-up under "Design notes" (only that section is rewritten,
   between markers, so the learner's own text is never touched).
3. **A coach, not just a score.** Each analysis problem becomes a card: plain-language explanation,
   "Show on diagram" (selects, centres and pulses the block), and a hint *question* hidden behind
   "Need a hint?" (we ask, we don't hand over the answer). The selected block shows its own cards.
4. **A guided path for beginners.** A step bar over the canvas: *1 Understand → 2 Draw → 3 Explain →
   4 Review*. Each step has one sentence of guidance and one action button, ticks itself off from
   the diagram, and can be hidden (remembered).

Small extras: a status bar (zoom %, blocks, connections, selection, key hints) replaces the floating
hint line; the write-up gets a Write / Preview toggle.

## Data

`design.json` nodes and edges get an optional `note: { why?, supports?, risk? }` (each ≤ 160
characters, so 60 blocks still fit the 50,000-character file limit). The engine ignores it; the API
already accepts extra fields (`designFileProblem` only checks ids, types and sizes). No migration.

## Code

- `runtime/design/coach.ts` (new, pure): `coachFindings(doc, analysis)` → findings with targets,
  severity, explanation and hint question. Unit-tested.
- `runtime/design/notes.ts` (new, pure): `notesMarkdown(doc)`, `mergeNotesIntoWriteUp(md, doc)`.
- `runtime/design/editor.ts`: `setNote()`.
- `design-canvas`: reasoning fields, note marker, coach cards, `show(ids)`, guide bar, status bar,
  fullscreen.
- Exercise and playground pages: collapsible/resizable brief, coach cards in the Analysis tab,
  "Add diagram notes" and Preview in the write-up header.

## Later (v2)

- **Playable walkthrough**: numbered request-flow steps, each highlighting its blocks, with play /
  next. Stored as `walkthrough: [{ text, targets[] }]` in design.json.
- **Labelled regions** (dashed groups like "Edge", "Data").
- Author-written coach hints per question (admin form), overriding the generic ones.
