## How CSS works

A CSS rule is a **selector** (which elements) and **declarations** (property: value):

```css
h2 {
  color: #1d4ed8;
  margin-block: 1.5rem 0.5rem;
}
```

The browser collects every rule that matches an element and decides, property by property, which value wins. That decision is the **cascade**. Most "CSS doesn't work" moments are a different rule winning, and DevTools (right-click → Inspect → Styles) shows which one, crossing out the losers.

Start every stylesheet with the box-sizing rule:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}
```

## Selectors

```css
p { }                 /* type: every <p> */
.note { }             /* class: class="note" */
#intro { }            /* id: avoid for styling, it is too strong */
article p { }         /* descendant: a p anywhere inside an article */
ul > li { }           /* child: only direct children */
h2 + p { }            /* the p right after an h2 */
h1, h2 { }            /* group: same rule for both */
a:hover { }           /* pseudo-class: a state */
li::marker { }        /* pseudo-element: a generated part */
[type="email"] { }    /* attribute */
```

Style mostly with **classes**: reusable, easy to read, and low specificity. Name them after what something is (`.card`, `.price`), not how it looks (`.blue-text`).

## Colour and contrast

Colours can be written as `#1d4ed8`, `rgb(29 78 216)`, `hsl(224 76% 48%)` or a keyword. Add transparency with a fourth value: `rgb(0 0 0 / 0.1)`.

**Contrast** is the difference in brightness between text and its background, from 1:1 to 21:1. WCAG level AA requires:

- **4.5:1** for normal text;
- **3:1** for large text (24px, or 19px bold) and for the edges of controls and focus indicators.

Light grey on white is the most common accessibility failure on the web. `#767676` is the lightest grey that passes on white; `#4b5563` passes comfortably. Never use colour alone to carry meaning: add text or an icon ("Error: …").

```figure contrast
```

## Typography

```css
body {
  font-family: system-ui, "Segoe UI", Roboto, sans-serif;
  font-size: 1rem;
  line-height: 1.6;
}
.post { max-width: 65ch; }
h1 { line-height: 1.2; }
```

- A font **stack** lists fallbacks and ends with a generic family (`sans-serif`, `serif`, `monospace`).
- **Unitless line-height** is inherited as a multiplier, so every element gets 1.6 × its own size. `1.6em` or `24px` is computed once and inherited as pixels, so big headings get cramped and small text loose.
- Keep lines around 45–75 characters (`max-width: 65ch`).
- Body text of at least 16px; headings tighter (1.1–1.3).

## The box model

Every element is a box: **content**, then **padding**, then **border**, then **margin**.

```figure box-model
```

- With the default `box-sizing: content-box`, `width` is the content only, and padding and border are added on top. With `border-box`, `width` includes them, which is far easier to reason about.
- **Padding** is space inside the border (it shows the background); **margin** is space outside.
- Vertical margins between blocks **collapse**: 24px below one paragraph and 16px above the next gives 24px, not 40. They don't collapse inside flex or grid containers, which is one reason `gap` is often simpler.
- Shorthands go clockwise from the top: `margin: 1rem 2rem` (top/bottom, left/right). The logical versions `margin-block` and `margin-inline` (top/bottom and the two sides) are covered in Advanced.

```figure box-sizing
```

## Units

- `px`: fixed. Fine for borders and small details.
- `rem`: relative to the root font size (16px by default). Use it for font sizes and most spacing, because it follows the reader's browser setting. A 20px root makes `2rem` 40px.
- `em`: relative to the element's own font size. Good for padding that should grow with the text (buttons).
- `%`: relative to the parent (for width, the parent's width).
- `vw` / `vh`: 1% of the viewport width / height. On phones prefer `dvh`, which follows the browser bars.
- `ch`: the width of "0" in the current font. Good for line length.

## Display and flow

- **block**: starts on a new line and fills the width (`div`, `p`, `h1`, `li`, `section`).
- **inline**: flows inside a line of text; `width`, `height` and vertical margins don't apply, and vertical padding overlaps neighbouring lines (`a`, `span`, `strong`).
- **inline-block**: sits in the line like inline, sizes like a block.
- **none**: removed from layout and from screen readers.
- **flex** and **grid**: layout modes for children (Medium level).

`visibility: hidden` hides a box but keeps its space; `display: none` removes it.

```figure display
```

## Centring

```css
.card { max-width: 30rem; margin-inline: auto; }    /* a block, horizontally */
.title { text-align: center; }                      /* text and inline content */
.box { display: grid; place-items: center; }        /* anything, both ways (Medium) */
```

`margin: auto` needs a width limit: a full-width block has no space left to share. Use `max-width`, so the block still shrinks on phones.

## Overflow

Most sideways scrolling on phones comes from one of these:

- images wider than the screen: `img { max-width: 100%; height: auto; }`;
- long unbroken strings (links, emails): `overflow-wrap: anywhere`;
- code blocks and tables: put `overflow-x: auto` on the block itself, so it scrolls instead of the page;
- fixed widths: `width: 400px` → `max-width: 400px`.

Test every page at 360px wide.

## The cascade, specificity and inheritance

When rules conflict, the browser compares, in order:

- First, **origin and importance**: the user's and the author's `!important` beat normal styles.
- Then **specificity**: (IDs, classes/attributes/pseudo-classes, elements). `#nav a` = (1, 0, 1) beats `.menu .link` = (0, 2, 0); the first column is compared first.
- Last, **order**: with equal specificity, the later rule wins.

(Cascade layers come between 1 and 2; see Advanced.)

```figure specificity
```

Keep specificity low and flat: classes, one or two levels. Avoid IDs in CSS and `!important`. Each one forces the next fix to be even stronger.

**Inheritance**: text properties (`color`, `font-*`, `line-height`, `text-align`, `visibility`) pass down to children; box properties (`margin`, `padding`, `border`, `width`, `background`) don't. Set text styles once on `body`. Form controls don't inherit fonts by default, hence `button, input, select, textarea { font: inherit; }`. The keywords `inherit`, `initial` and `unset` let you choose.

## States and focus

```css
a:hover { color: #1e3a8a; }
a:focus-visible,
button:focus-visible {
  outline: 3px solid #f59e0b;
  outline-offset: 2px;
}
```

- **Never** write `outline: none` without a replacement. Keyboard users rely on the focus ring to know where they are (WCAG 2.4.7).
- `:focus-visible` shows the ring when it's useful (keyboard), not after every mouse click; `:focus` matches every time.
- A focus indicator needs 3:1 contrast against what's around it.
- Hover is a bonus: touch screens can't hover, so nothing important may appear on hover only.
- Order for links: `:link`, `:visited`, `:hover`, `:focus-visible`, `:active` ("LVHFA"), because later rules win ties.
