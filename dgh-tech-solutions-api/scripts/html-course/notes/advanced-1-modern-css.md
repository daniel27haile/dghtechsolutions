## Level overview

The Advanced level is modern CSS and production HTML: layouts that respond to their container, a cascade you control with layers, components that work in any language and any theme, and native HTML elements that replace a lot of JavaScript. It ends with a capstone that brings it all together.

Everything here works in current versions of Chrome, Edge, Firefox and Safari. Where a feature is newer, the note says so. Senior developers can read these notes on their own as a reference.

## What you will learn

- Named grid areas, subgrid, container queries and intrinsic layouts
- Fluid type with `clamp()`, and typographic details
- `:has()`, cascade layers, native nesting and logical properties
- Themes with custom properties and `color-mix()`; dark mode; reduced motion; print
- Keyframe animation, `<details>`, popovers, accessible tables, carousels and switches (next note)
- Forms that browsers can fill in

## Layout: areas, subgrid, containers

**Named areas** draw the layout in the CSS while the HTML stays in reading order:

```css
@media (min-width: 900px) {
  .page {
    display: grid;
    grid-template-columns: 12rem 1fr 14rem;
    grid-template-areas:
      "header header header"
      "nav    main   aside"
      "footer footer footer";
  }
  .page__main { grid-area: main; }
}
```

```figure grid-areas
```

Moving things visually with areas, `order` or `flex-direction: row-reverse` doesn't change the tab or reading order. Keep the source logical (WCAG 1.3.2).

**Subgrid** lets nested elements use the parent grid's tracks, so content lines up across siblings:

```css
.card { display: grid; grid-row: span 3; grid-template-rows: subgrid; }
```

```figure subgrid
```

**Container queries** respond to the space a component has, not to the screen:

```css
.sidebar, .main { container-type: inline-size; }
@container (min-width: 30rem) {
  .card { grid-template-columns: 10rem 1fr; }
}
```

- The query looks at the nearest ancestor container, never the element itself.
- `container-name` targets a specific one: `@container sidebar (min-width: 20rem)`.
- Container units: `cqi` is 1% of the container's inline size, so `font-size: clamp(1rem, 4cqi, 1.5rem)` scales with the card.
- Media queries for the page, container queries for components.

```figure container-query
```

**Intrinsic layouts** adapt with no queries at all:

```css
.with-sidebar { display: flex; flex-wrap: wrap; gap: 1rem; }
.sidebar { flex: 1 1 15rem; }
.content { flex: 999 1 0; min-inline-size: 60%; }
```

## Fluid type

```css
h1 { font-size: clamp(1.75rem, 1rem + 3vw, 3rem); }
```

```figure clamp
```

- `clamp(min, preferred, max)`: the preferred value scales with the viewport between the limits.
- Always mix `rem` into the preferred value. Pure `vw` text doesn't grow with zoom or the reader's font size, which fails WCAG 1.4.4.
- To aim for exact sizes: choose two widths (360px and 1280px) and the sizes there, then solve the line. The slope is (max − min) ÷ (1280 − 360) × 100 vw; the intercept goes in rem.
- `text-wrap: balance` evens out heading lines; `text-wrap: pretty` avoids single words on the last line of paragraphs (newer); `font-variant-numeric: tabular-nums` lines up numbers; `hyphens: auto` needs a correct `lang`.

## The modern cascade

**`:has()`** selects an element by what it contains or what follows it:

```css
.option:has(input:checked) { border-color: var(--brand); }
.field:has(input:required) label::after { content: " *"; }
form:has(:user-invalid) .submit { opacity: 0.6; }
h2:has(+ p) { margin-bottom: 0.25rem; }
```

It updates live as state changes. Keep the selectors scoped (`.field:has(…)` rather than `body:has(…)`) for performance and clarity.

**Cascade layers** make order beat specificity:

```css
@layer reset, base, components, utilities;
@layer components { .card h2 { margin-top: 1.5rem; } }
@layer utilities { .mt-0 { margin-top: 0; } }   /* wins, despite lower specificity */
```

- The first `@layer` statement fixes the order; later layers win.
- Unlayered styles beat all layers. For `!important` the order flips: early layers win, which protects resets.
- Import third-party CSS into a low layer: `@import url(lib.css) layer(vendor);`.

```figure cascade-layers
```

**Nesting** is native now:

```css
.card {
  padding: 1rem;
  & h2 { margin: 0; }
  &:hover { box-shadow: var(--shadow); }
  @media (min-width: 700px) { padding: 2rem; }
}
```

`&` is the parent selector, required when attaching (`&:hover`, `&.is-open`). A nested rule's specificity is like `:is(parent) child`. Keep it to one or two levels.

**Logical properties** follow the writing direction: `margin-inline`, `padding-block`, `inset-inline-start`, `border-inline-end`, `inline-size` (width), `block-size` (height), `text-align: start`. With them, a component works in Arabic or Hebrew (`dir="rtl"`) and in vertical writing modes with no extra CSS. New code should default to them.

```figure logical
```

## Themes and colour

```css
:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --text: #111827;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #0f172a; --text: #e5e7eb; }
}
:root[data-theme="dark"] { --bg: #0f172a; --text: #e5e7eb; }
body { background: var(--bg); color: var(--text); }
```

- Only the variables change between themes; components use **semantic** names (`--surface`, `--text-muted`), never `--blue-500`.
- `color-scheme` makes browser parts (scrollbars, form controls, the default canvas) match.
- Re-check contrast in each theme. Dark themes use dark blue-greys and light greys rather than pure black and white, and lighter, less saturated accent colours.
- `light-dark(#fff, #0f172a)` picks a value from `color-scheme` in one declaration (newer browsers).

**`color-mix()`** derives a palette from one colour:

```css
.btn:hover { background: color-mix(in srgb, var(--brand), black 20%); }
.badge { background: color-mix(in srgb, var(--brand) 12%, white); }
```

`in oklch` mixes perceptually (more even results); `oklch()` colours are good for building scales by changing only the lightness.

## User preferences

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

- Motion can cause dizziness and nausea for people with vestibular disorders (WCAG 2.3.3). Reduce or remove parallax, zooms and large movement. Keep useful feedback such as fades and colour changes, or slow it down.
- The alternative is opt-in: put motion inside `@media (prefers-reduced-motion: no-preference)`.
- Other preferences: `prefers-contrast: more`, `forced-colors: active` (Windows High Contrast: test that borders and focus rings still show; use `CanvasText` and other system colours), `prefers-reduced-transparency`.

## Print

```css
@media print {
  nav, button, .no-print { display: none; }
  body { color: black; background: white; }
  a[href^="http"]::after { content: " (" attr(href) ")"; }
  h2, h3 { break-after: avoid; }
  figure, .ingredients { break-inside: avoid; }
}
@page { margin: 2cm; }
```

Recipes, invoices, tickets and articles get printed (and saved as PDF) more than you'd think. Check print preview before shipping them.
