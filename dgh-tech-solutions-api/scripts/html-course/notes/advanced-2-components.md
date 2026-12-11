## Native HTML first

The browser ships accessible, keyboard-ready components. Reach for them before writing JavaScript:

- `<details>` / `<summary>`: disclosure and accordion. Give a group the same `name` for one-open-at-a-time.
- `popover` + `popovertarget`: menus, tooltips-on-click and toasts. Escape and clicking outside close them; they render in the **top layer**, above every z-index.
- `<dialog>` with `showModal()`: a modal that traps focus, closes on Escape and makes the rest of the page inert. Style the backdrop with `::backdrop`.
- `<input type="checkbox" role="switch">`: a toggle.
- `<input list="…">` + `<datalist>`: simple suggestions.
- `inert` on a container: makes everything inside unfocusable and hidden from assistive tech (behind drawers, for example).

A rebuilt `<div>` version must re-create keyboard handling, focus management, ARIA states and form participation, which is how most accessibility bugs are born. The first rule of ARIA: don't use ARIA if a native element does the job.

## Disclosure, popover and dialog

```html
<details class="faq" name="faq" open>
  <summary>Can I cancel any time?</summary>
  <p>Yes, from your account page.</p>
</details>

<button popovertarget="share-menu">Share</button>
<div id="share-menu" popover> … </div>

<dialog id="confirm">
  <form method="dialog">
    <p>Delete this file?</p>
    <button value="cancel">Cancel</button> <button value="ok">Delete</button>
  </form>
</dialog>
```

- Style `<details>` with `[open]`. Remove the default marker with `summary { list-style: none; }` and `summary::-webkit-details-marker { display: none; }`, and draw your own with `::after`.
- `popover="manual"` doesn't close on outside clicks (toasts). `:popover-open` matches the open state.
- `<form method="dialog">` closes the dialog and sets `dialog.returnValue` with no script.
- Open and close animations: `@starting-style` and `transition-behavior: allow-discrete` (newer browsers) can animate from `display: none`.

## Keyframe animation

```css
@keyframes spin { to { transform: rotate(360deg); } }
.spinner { animation: spin 0.8s linear infinite; }
```

- The `animation` shorthand covers name, duration, timing function, delay, iteration count, direction and fill mode (`forwards` keeps the last frame).
- With only `to` (or `from`), the other end is the element's current style.
- A loading indicator needs words for screen readers: a `role="status"` live region containing visually hidden text, with the spinner `aria-hidden="true"`.
- Prefer `transform` and `opacity`. Pause or slow decorative loops under `prefers-reduced-motion`, and never flash more than three times per second (WCAG 2.3.1).

## Tables, carousels and scroll

**Wide tables**: let the table scroll in its own box, not the page:

```html
<div class="table-wrap" role="region" aria-labelledby="cap" tabindex="0">
  <table><caption id="cap">Prices by region</caption> … </table>
</div>
```

`tabindex="0"` makes the box keyboard-scrollable; the role and label explain it. Make the first column sticky (`position: sticky; left: 0;` with a background) so rows keep their names.

**Carousels** with scroll snap:

```css
.carousel {
  display: flex; gap: 1rem;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
}
.slide { flex: 0 0 80%; scroll-snap-align: start; }
```

Let the next slide peek in, label the region, and never auto-advance without a pause button (WCAG 2.2.2). `scroll-padding-top` on `html` stops a sticky header from covering `#anchor` targets; `scrollbar-gutter: stable` prevents layout jumps when scrollbars appear.

**Sticky sidebars** inside grid or flex need `align-self: start`, or the stretched item has no room to stick.

## Custom controls done right

A switch keeps the real checkbox and restyles it:

```css
.switch__input {
  appearance: none;
  width: 2.75rem; height: 1.5rem;
  border-radius: 999px;
  background: #94a3b8;
  position: relative;
}
.switch__input::before { content: ""; position: absolute; inset: 2px auto auto 2px;
  width: 1.25rem; height: 1.25rem; border-radius: 50%; background: white; }
.switch__input:checked { background: #15803d; }
.switch__input:checked::before { transform: translateX(1.25rem); }
.switch__input:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }
```

- `appearance: none` removes the native look and keeps the behaviour: Space toggles it, forms submit it, the label clicks it.
- `accent-color: #16a34a` restyles native checkboxes, radios, range sliders and progress bars in one line, often all you need.
- Keep targets at least 24 × 24px (WCAG 2.5.8), ideally 44px on touch screens.
- State is shown with more than colour: the knob moves.

## Forms browsers can fill

```html
<input id="email" name="email" type="email" autocomplete="email">
<input id="code" name="code" inputmode="numeric" autocomplete="one-time-code">
```

- `autocomplete` tokens (`name`, `email`, `tel`, `street-address`, `postal-code`, `country-name`, `cc-number`, `new-password`, `current-password`, `one-time-code` …) enable autofill and password managers, and are required for personal data (WCAG 1.3.5).
- `inputmode` picks the on-screen keyboard (`numeric`, `decimal`, `email`, `tel`, `url`, `search`) without changing validation. Codes, card numbers and postcodes are text with `inputmode="numeric"`, not `type="number"`.
- `enterkeyhint="next"` / `"send"` labels the phone's Enter key.
- Group with `<fieldset>`/`<legend>`; don't ask for the same thing twice (WCAG 3.3.7); show errors next to the field and in a summary at the top for long forms.

## Navigation and current state

```html
<nav aria-label="Main">
  <a href="/pricing" aria-current="page">Pricing</a>
</nav>
```

```css
nav a[aria-current="page"] { font-weight: 700; border-bottom: 2px solid currentColor; }
```

- `aria-current="page"` tells screen readers which link is the current page; styling the attribute keeps the look and the meaning in one place.
- Label every `<nav>` when there's more than one.
- On phones, a horizontally scrolling list (`overflow-x: auto; white-space: nowrap`) is a simple, accessible alternative to a hamburger menu for a few links.

## A professional checklist

Before shipping any page:

- Valid, semantic HTML: one `<h1>`, landmarks, labelled forms, real buttons and links, `lang` set.
- Keyboard: everything reachable with Tab in a logical order, a visible focus everywhere, a skip link, no keyboard traps.
- Screen reader: meaningful `alt`, names for icon buttons, errors and status messages announced.
- Visual: 4.5:1 text contrast, no information by colour alone, text resizable to 200%, nothing broken at 320px wide (WCAG 1.4.10 reflow).
- Preferences: dark mode, reduced motion, forced colours and print checked.
- Performance: images sized (`width`/`height` or `aspect-ratio`), `loading="lazy"` below the fold, modern formats, little unused CSS, animations on `transform` and `opacity`.
- Tools: DevTools' Accessibility pane and Lighthouse, an axe browser extension, and 5 minutes with a real screen reader (VoiceOver: Cmd + F5; NVDA on Windows).
