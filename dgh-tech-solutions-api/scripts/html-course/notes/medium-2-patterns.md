## More selectors

**Pseudo-elements** style generated parts of an element:

```css
.required::after { content: " *"; color: #b91c1c; }
.tip::before { content: "Tip: "; font-weight: 700; }
li::marker { color: #16a34a; }
::selection { background: #fde68a; }
input::placeholder { color: #6b7280; }
```

`::before` and `::after` need `content` (an empty `""` for pure decoration). Generated text can't be selected, and screen readers don't always read it, so keep real information in the HTML.

**Structural pseudo-classes** select by position:

```css
tbody tr:nth-child(even) { }    /* 2, 4, 6 … (also odd, 3n, n + 4, -n + 3) */
li:first-child { }  li:last-child { }
li:not(:last-child) { }         /* everything but the last */
p:only-child { }  h2:first-of-type { }
.empty:empty { }                /* no children, not even text */
```

**Attribute selectors**: `[attr]` has it, `="x"` equals, `^="x"` starts with, `$="x"` ends with, `*="x"` contains. Styling ARIA and state attributes (`[aria-expanded="true"]`, `[aria-current="page"]`, `[disabled]`) keeps the look in sync with the meaning.

**`:is()` and `:where()`** take a list of selectors:

```css
.card :is(h2, h3, h4) { }   /* specificity of its strongest argument: (0, 1, 1) */
:where(.card) .btn { }      /* :where() always counts zero: (0, 1, 0) */
```

Use `:where()` for base and reset styles that should be easy to override. Both are "forgiving": one invalid selector in the list doesn't break the rule.

## Custom properties

```css
:root {
  --brand: #0f766e;
  --radius: 8px;
  --space: 1rem;
}
.btn {
  background-color: var(--brand);
  border-radius: var(--radius);
  padding: calc(var(--space) / 2) var(--space);
}
.danger-zone { --brand: #b91c1c; }   /* everything inside turns red */
```

- They're inherited and live in the page, so you can change them per component, in media queries, or from JavaScript (`el.style.setProperty('--brand', …)`). Sass variables can't do any of that.
- `var(--x, fallback)` gives a default.
- Names are case-sensitive. An invalid value makes the property fall back to its inherited or initial value, not to the previous declaration.
- Use them for design tokens (colours, spacing, radii, font sizes) and theming.

## Transitions and transforms

```css
.btn {
  transition: background-color 200ms ease, transform 200ms ease;
}
.btn:hover {
  background-color: #1e40af;
  transform: translateY(-2px);
}
```

- Put `transition` on the **normal** state, so it runs both ways.
- Name the properties; `transition: all` animates things you didn't plan, such as layout changes.
- 150–300ms for small UI changes. `ease-out` feels responsive for things that enter.
- Animate `transform` and `opacity`: the browser can run them on the GPU without recalculating layout. Animating `width`, `height`, `top` or `margin` is slower.
- `transform` functions: `translate()`, `scale()`, `rotate()`, `skew()`. They don't affect layout: other elements don't move. `transform-origin` sets the pivot.
- To clip a zooming image, give its container `overflow: hidden`.
- Respect `prefers-reduced-motion` (Advanced 9).

## Accessible forms

- **Describe** fields with `aria-describedby="hint-id error-id"`: screen readers read the hint and the error after the label.
- Mark a wrong value with `aria-invalid="true"`, and style that attribute so the look and the meaning can't disagree.
- Error text says what is wrong **and how to fix it** ("Enter an email address like name@example.com"), starts with "Error:" or has an icon, and never relies on colour alone.
- Keep labels visible above fields. On phones, labels above inputs scan best; side-by-side labels need a fixed label column (grid: `grid-template-columns: 10rem 1fr`).
- `:user-invalid` (supported in current browsers) matches only after the user has interacted, unlike `:invalid`, which shouts at empty forms on load.

## Hidden text and skip links

Hide visually but keep for screen readers:

```css
.visually-hidden {
  position: absolute;
  width: 1px; height: 1px;
  margin: -1px; padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
```

Use it for icon-only buttons (`<button><svg aria-hidden="true">…</svg><span class="visually-hidden">Search</span></button>`) or extra context ("Read more <span class="visually-hidden">about pricing</span>"). An `aria-label` on the button also works.

- `display: none` and `visibility: hidden` hide from **everyone**, screen readers included. `aria-hidden="true"` hides from screen readers only (decorative icons); never put it on something focusable.
- A **skip link** is the first focusable element: `<a class="skip-link" href="#main">Skip to main content</a>`. It's off-screen until focused (`.skip-link:focus { top: 1rem; }`), and lets keyboard users jump past repeated navigation (WCAG 2.4.1).

## Responsive images

```html
<img src="photo-960.jpg"
     srcset="photo-480.jpg 480w, photo-960.jpg 960w, photo-1440.jpg 1440w"
     sizes="(min-width: 800px) 50vw, 100vw"
     alt="Lunch on the terrace" width="960" height="720">

<picture>
  <source media="(min-width: 800px)" srcset="hero-wide.jpg">
  <source type="image/avif" srcset="hero.avif">
  <img src="hero.jpg" alt="The team on the office steps">
</picture>
```

- `srcset` with `w` descriptors lists the files and their widths; `sizes` says how wide the image will be shown. The browser picks the best file for the screen and pixel density.
- `<picture>` is for **art direction** (a different crop per layout) or new formats (`type="image/avif"`). The `<img>` inside is required and carries the `alt`.
- `object-fit: cover` crops an image to fill its box without stretching; `object-position` picks which part stays.

## Text overflow and CSS math

```css
.title {                         /* one line with … */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.excerpt {                       /* three lines */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
```

Truncation hides content: make sure the full text is available elsewhere, and avoid it for important information.

```css
.container {
  width: min(100% - 2rem, 60rem);   /* phone: screen minus 2rem; big screens: 60rem */
  margin-inline: auto;
  padding-block: max(1rem, 4vw);    /* never less than 1rem */
}
.note { width: calc(100% - 3rem); }
```

`min()`, `max()`, `clamp()` and `calc()` mix units and replace many media queries. Inside `calc()`, spaces around `+` and `-` are required.
