## Level overview

The Medium level is about **layout** and the patterns real interfaces are made of: flexbox and grid, responsive design, positioning and stacking, more powerful selectors, custom properties, motion, and accessible components such as error messages and skip links.

You should be comfortable with the Easy level: semantic HTML, selectors, the box model and the cascade. As before, the tests draw your page at set widths (360px, 700px, 1000px …), so resize the Preview as much as you like.

## What you will learn

- Flexbox: rows, alignment, wrapping and the `flex` shorthand
- Grid: tracks, `fr`, `repeat()`, `auto-fit` with `minmax()`, spanning
- Mobile-first media queries
- `position` (relative, absolute, sticky, fixed), `z-index` and stacking contexts
- Pseudo-elements, structural pseudo-classes, attribute selectors, `:is()` and `:where()` (next note)
- Custom properties, transitions and transforms, accessible forms and hidden text, responsive images, CSS math (next note)

## Flexbox

Flexbox lays out a container's **direct children** along one axis.

```figure flex-axes
```

```css
.toolbar {
  display: flex;
  flex-direction: row;          /* the main axis; column stacks them */
  justify-content: space-between; /* along the main axis */
  align-items: center;          /* across it */
  gap: 1rem;
  flex-wrap: wrap;              /* allow new lines */
}
```

```figure justify-content
```

```figure align-items
```

Each item has three sizing properties, usually set with the `flex` shorthand:

- `flex-grow`: how much of the **free** space it takes (0 = none);
- `flex-shrink`: whether it may shrink below its basis (1 by default, which is why icons get squashed: set `flex-shrink: 0`);
- `flex-basis`: its starting size before growing or shrinking.

Common values: `flex: 1` (share the space equally, basis 0), `flex: 1 1 14rem` (start at 14rem, grow and shrink: with wrapping, this gives responsive cards), `flex: none` (keep the natural size).

```figure flex-grow
```

Useful patterns:

- **Push one item to the end**: `margin-left: auto` on it, or `flex: 1` on the item before it.
- **Media object**: icon with `flex-shrink: 0`, text with `flex: 1`.
- **Sticky footer**: `body { min-height: 100dvh; display: flex; flex-direction: column; } main { flex: 1; }`.
- **Equal-height cards**: flex items stretch across the axis by default (`align-items: stretch`).

Watch out: a flex item won't shrink below its content's minimum width. A long word or URL can overflow, and `min-width: 0` on the item fixes it.

## Grid

Grid places children in rows **and** columns.

```css
.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}
```

- `fr` shares out the free space: `2fr 1fr` gives two thirds and one third.
- `repeat(3, 1fr)` is `1fr 1fr 1fr`.
- Items fill cells row by row; extra rows are created automatically (`grid-auto-rows` sizes them).
- `gap` (or `row-gap` / `column-gap`) is the space between tracks, never at the edges.

**Responsive without media queries:**

```css
.cards { grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
```

"As many columns as fit, each at least 12rem, sharing the rest." `auto-fill` keeps empty tracks when there are few items; `auto-fit` collapses them so the items stretch. Use `minmax(min(12rem, 100%), 1fr)` if a container can be narrower than 12rem.

```figure auto-fit
```

**Placing items** by line numbers (lines are numbered from 1; negative numbers count from the end):

```css
.header  { grid-column: 1 / -1; }   /* first line to last: full width */
.feature { grid-column: span 2; grid-row: span 2; }
```

```figure grid-lines
```

Grid or flexbox? Flexbox when content decides the size and things flow in one direction (toolbars, tags, a media object). Grid when you design the rows and columns first (galleries, page layouts, forms that line up). They combine freely: a grid of cards, each card a flex column.

## Responsive design and media queries

**Mobile first**: write the base styles for small screens, then add `min-width` queries as space grows.

```css
.posts { display: grid; gap: 1rem; }

@media (min-width: 600px) {
  .posts { grid-template-columns: repeat(2, 1fr); }
}
@media (min-width: 900px) {
  .posts { grid-template-columns: repeat(3, 1fr); }
}
```

```figure mobile-first
```

- Small screens get the least CSS, and each query only adds to the one before. Order matters: at 1000px both match, and the later one wins.
- Choose breakpoints where **your content** breaks, not by device names.
- Media queries can also test user preferences and input: `(prefers-color-scheme: dark)`, `(prefers-reduced-motion: reduce)`, `(hover: hover)`, `(pointer: coarse)`. Advanced covers these.
- Prefer layouts that adapt by themselves (`auto-fit`, `flex-wrap`, `clamp()`, container queries) and use media queries for the big changes.

## Positioning

- `static`: the default, normal flow.
- `relative`: stays in the flow; `top`/`left` nudge it visually. Its main job is to make the element the **containing block** for absolutely positioned children.
- `absolute`: taken out of the flow and placed relative to the nearest positioned ancestor (`inset: 0.5rem 0.5rem auto auto` = top, right, bottom, left).
- `fixed`: relative to the viewport; stays put while the page scrolls. It can cover content, so leave space for it.
- `sticky`: normal flow until it reaches its `top` offset while scrolling, then sticks inside its parent.

```figure position
```

Sticky fails when: there's no `top` (or `bottom`); an ancestor has `overflow: hidden`, `auto` or `scroll`; or the element is as tall as its parent (a stretched grid or flex item, fixed with `align-self: start`).

## z-index and stacking contexts

`z-index` orders positioned (and flex and grid) elements, but **only among siblings in the same stacking context**. A new context is created by, among others:

- `position` (not static) together with a `z-index` other than `auto`;
- `opacity` below 1, `transform`, `filter`, `isolation: isolate`;
- `position: fixed` or `sticky`.

Children can never rise above their context's parent. If a dropdown with `z-index: 9999` hides behind a card with `z-index: 1`, look up the tree for an ancestor that started a context, and raise **that**. Keep a small scale (1, 10, 100) instead of an arms race, and use `isolation: isolate` on components so their insides can't leak.

```figure stacking
```

Popovers and `<dialog>` opened with `showModal()` go into the browser's **top layer**, above every z-index (Advanced).
