/** Advanced questions 14–25: production patterns. Forms, media, scrolling, nesting, intrinsic layout, print, components, colour, capstone. */
import { js, question, test, type HtmlExercise } from './build';
import { BANNER, PHOTO, PORTRAIT } from './assets';

const L = 'Advanced' as const;
const BASE = `*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}`;
const both = (starter: string, add: string) => ({ starter: BASE + starter, solution: BASE + starter + add });

export const advancedPart2: HtmlExercise[] = [
  question(L, {
    n: 14, title: 'Forms browsers can fill in', slug: 'autocomplete', topic: 'forms',
    summary: 'Use autocomplete tokens, input types and inputmode so browsers and phones fill and type for the visitor.',
    question: 'Make this checkout form fast to complete: let the browser autofill it and show the right phone keyboards.',
    details: [
      'Add `autocomplete` tokens: full name `name`, email `email`, phone `tel`, address `street-address`, postcode `postal-code`, country `country-name`. Browsers and password managers then fill the form in one tap, and it\'s a WCAG requirement (1.3.5) for personal data.',
      'Use `type="email"` and `type="tel"` for those fields.',
      'The 6-digit code from the text message: `inputmode="numeric"` (number keypad, without the problems of `type="number"`) and `autocomplete="one-time-code"` (phones offer the code from the SMS).',
      'Group the address fields in a `<fieldset>` with `<legend>Delivery address</legend>`.',
    ],
    html: {
      starter: `<form class="checkout" action="#">
  <label for="name">Full name</label>
  <input id="name" name="name">
  <label for="email">Email</label>
  <input id="email" name="email">
  <label for="phone">Phone</label>
  <input id="phone" name="phone">
  <label for="street">Street address</label>
  <input id="street" name="street">
  <label for="postcode">Postcode</label>
  <input id="postcode" name="postcode">
  <label for="country">Country</label>
  <input id="country" name="country">
  <label for="code">Code from the text message</label>
  <input id="code" name="code">
  <button type="submit">Pay</button>
</form>`,
      solution: `<form class="checkout" action="#">
  <label for="name">Full name</label>
  <input id="name" name="name" autocomplete="name">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" autocomplete="email">
  <label for="phone">Phone</label>
  <input id="phone" name="phone" type="tel" autocomplete="tel">
  <fieldset>
    <legend>Delivery address</legend>
    <label for="street">Street address</label>
    <input id="street" name="street" autocomplete="street-address">
    <label for="postcode">Postcode</label>
    <input id="postcode" name="postcode" autocomplete="postal-code">
    <label for="country">Country</label>
    <input id="country" name="country" autocomplete="country-name">
  </fieldset>
  <label for="code">Code from the text message</label>
  <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code">
  <button type="submit">Pay</button>
</form>`,
    },
    css: both(`

.checkout,
fieldset {
  display: grid;
  gap: 0.25rem;
  max-width: 24rem;
}

fieldset {
  margin: 0.75rem 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

input,
button {
  font: inherit;
  padding: 0.45rem;
  margin-bottom: 0.5rem;
}`, ''),
    tests: [
      test('Every field has the right autocomplete token', js`const want = { name: 'name', email: 'email', phone: 'tel', street: 'street-address', postcode: 'postal-code', country: 'country-name', code: 'one-time-code' };
Object.entries(want).forEach(([id, token]) => {
  const el = document.getElementById(id);
  assert(el, 'Keep the #' + id + ' field');
  assertEqual((el.getAttribute('autocomplete') || '').trim(), token, 'autocomplete on #' + id);
});`),
      test('Email and phone use their input types', js`assertEqual(document.getElementById('email').type, 'email', 'type of #email');
assertEqual(document.getElementById('phone').type, 'tel', 'type of #phone');`),
      test('The code field shows a number keypad', js`const c = document.getElementById('code');
assertEqual(c.getAttribute('inputmode'), 'numeric', 'inputmode of #code');
assert(c.type !== 'number', 'Use inputmode="numeric", not type="number", for codes');`),
      test('The address is a fieldset with a legend', js`const fs = document.querySelector('fieldset');
assert(fs, 'Group the address fields in a <fieldset>');
assert(fs.querySelector('legend') && fs.querySelector('legend').textContent.trim() === 'Delivery address', 'Add <legend>Delivery address</legend>');
['street', 'postcode', 'country'].forEach(id => assert(fs.contains(document.getElementById(id)), 'Put #' + id + ' inside the fieldset'));`),
    ],
    hints: [
      'The autocomplete tokens are fixed words from the HTML standard; the `name` attribute can be anything.',
      '`type="number"` adds spinner arrows and drops leading zeros, which is wrong for codes, card numbers and postcodes.',
    ],
  }),

  question(L, {
    n: 15, title: 'aspect-ratio and object-fit', slug: 'aspect-ratio', topic: 'images',
    summary: 'Reserve space for media with aspect-ratio and fill it without distortion using object-fit and object-position.',
    question: 'Give the video poster, the card images and the avatar fixed shapes that never distort.',
    details: [
      '`.embed`: `aspect-ratio: 16 / 9`. Its image fills it: `width: 100%; height: 100%; object-fit: cover;`. (This replaces the old `padding-top: 56.25%` trick.)',
      '`.card img`: `aspect-ratio: 4 / 3; width: 100%; object-fit: cover;`, so every card image has the same shape whatever the source.',
      '`.avatar`: `width: 4rem; aspect-ratio: 1; border-radius: 50%; object-fit: cover; object-position: top;`. The portrait is wide, so `object-position` chooses which part to keep.',
    ],
    widths: true,
    html: `<div class="embed"><img src="${BANNER}" alt="Video: a walk around the lake"></div>
<div class="cards">
  <article class="card"><img src="${PHOTO}" alt="Soup"><h2>Soup</h2></article>
  <article class="card"><img src="${BANNER}" alt="Lake"><h2>Lake</h2></article>
</div>
<img class="avatar" src="${BANNER}" alt="Ruth">`,
    css: both(`

.embed {
  max-width: 40rem;
  margin-bottom: 1rem;
  background: #0f172a;
}

.embed img,
.card img,
.avatar {
  display: block;
}

.cards {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
  max-width: 30rem;
  margin-bottom: 1rem;
}`, `

.embed {
  aspect-ratio: 16 / 9;
}

.embed img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
}

.avatar {
  width: 4rem;
  aspect-ratio: 1;
  border-radius: 50%;
  object-fit: cover;
  object-position: top;
}`),
    tests: [
      test('The embed is 16:9 at every width', js`for (const w of [360, 1000]) await _at(w, (d, w) => {
  const e = _r(_q(d, '.embed')), i = _r(_q(d, '.embed img'));
  _near(e.height, e.width * 9 / 16, 1, 'Embed height at ' + w + 'px (px)');
  _near(i.height, e.height, 1, 'The image should fill the embed (px)');
  assertEqual(_css(_q(d, '.embed img'), 'object-fit'), 'cover', 'Embed image object-fit');
}, { arg: w });`),
      test('Card images are all 4:3', js`await _at(1000, d => _qa(d, '.card img').forEach(i => {
  const r = _r(i);
  _near(r.height, r.width * 3 / 4, 1, 'Card image height (px)');
  assertEqual(_css(i, 'object-fit'), 'cover', 'Card image object-fit');
}));`),
      test('The avatar is a 4rem circle cropped from the top', js`await _at(1000, d => {
  const a = _q(d, '.avatar'), r = _r(a);
  _near(r.width, 64, 0.5, 'Avatar width (px)');
  _near(r.height, 64, 0.5, 'Avatar height (px)');
  assertEqual(_css(a, 'border-top-left-radius'), '50%', 'Avatar radius');
  assertEqual(_css(a, 'object-fit'), 'cover', 'Avatar object-fit');
  assert(/^50% 0%$|^center top$/.test(_css(a, 'object-position')), 'Give the avatar object-position: top, got ' + _css(a, 'object-position'));
});`),
    ],
    hints: [
      '`aspect-ratio` sets the height from the width; don\'t set both a width and a height on the same element.',
      '`object-fit` is to images what `background-size` is to backgrounds.',
    ],
  }),

  question(L, {
    n: 16, title: 'A scroll-snap carousel', slug: 'scroll-snap', topic: 'scrolling',
    summary: 'Build a swipeable, keyboard-scrollable carousel with flexbox, overflow and scroll snapping.',
    question: 'Turn this list of slides into a horizontal carousel that snaps to each slide, using only CSS.',
    details: [
      '`.carousel`: `display: flex; gap: 1rem; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain;` (the last one stops a swipe from turning into "browser back").',
      '`.slide`: `flex: 0 0 80%; scroll-snap-align: start;`. Each slide is 80% wide, so the next one peeks in and shows there\'s more.',
      'Make it accessible: the carousel gets `role="region"`, `aria-label="Featured trips"` and `tabindex="0"`, so keyboard users can focus it and scroll with the arrow keys.',
    ],
    widths: true,
    html: {
      starter: `<ul class="carousel">
  <li class="slide"><img src="${BANNER}" alt="Lake at dawn"><p>Lake weekend</p></li>
  <li class="slide"><img src="${PHOTO}" alt="Soup at a market stall"><p>Food market tour</p></li>
  <li class="slide"><img src="${PORTRAIT}" alt="Guide smiling"><p>Meet the guides</p></li>
</ul>`,
      solution: `<ul class="carousel" role="region" aria-label="Featured trips" tabindex="0">
  <li class="slide"><img src="${BANNER}" alt="Lake at dawn"><p>Lake weekend</p></li>
  <li class="slide"><img src="${PHOTO}" alt="Soup at a market stall"><p>Food market tour</p></li>
  <li class="slide"><img src="${PORTRAIT}" alt="Guide smiling"><p>Meet the guides</p></li>
</ul>`,
    },
    css: both(`

.carousel {
  list-style: none;
  margin: 0;
  padding: 0 0 0.5rem;
}

.slide img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 8px;
}`, `

.carousel {
  display: flex;
  gap: 1rem;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
}

.slide {
  flex: 0 0 80%;
  scroll-snap-align: start;
}`),
    tests: [
      test('The slides sit in a row, 80% wide', js`await _at(1000, d => {
  const c = _q(d, '.carousel'), s = _qa(d, '.slide').map(_r);
  assert(s.every(r => Math.abs(r.top - s[0].top) < 1), 'The slides should be in one row');
  _near(s[0].width, c.clientWidth * 0.8, 1, 'Slide width: 80% of the carousel (px)');
});`),
      test('The carousel scrolls and snaps, the page doesn\'t', js`await _at(360, d => {
  _noScroll(d);
  const c = _q(d, '.carousel');
  assert(c.scrollWidth > c.clientWidth && ['auto', 'scroll'].includes(_css(c, 'overflow-x')), 'The carousel should scroll sideways by itself (overflow-x: auto)');
  assert(/^x\s+mandatory$/.test(_css(c, 'scroll-snap-type')), 'Give the carousel scroll-snap-type: x mandatory');
  assertEqual(_css(_q(d, '.slide'), 'scroll-snap-align'), 'start', 'Slide scroll-snap-align');
  assertEqual(_css(c, 'overscroll-behavior-x'), 'contain', 'overscroll-behavior-x');
});`),
      test('The carousel is a labelled, focusable region', js`const c = document.querySelector('.carousel');
assertEqual(c.getAttribute('role'), 'region', 'role');
assertEqual(c.getAttribute('aria-label'), 'Featured trips', 'aria-label');
assertEqual(c.getAttribute('tabindex'), '0', 'tabindex');`),
    ],
    hints: [
      '`flex: 0 0 80%` means don\'t grow, don\'t shrink, start at 80%. Without the 0s, flexbox would squeeze all slides into view.',
      'Snap points are defined on the children (`scroll-snap-align`), snapping on the scroller (`scroll-snap-type`).',
    ],
  }),

  question(L, {
    n: 17, title: 'A sticky table of contents', slug: 'sticky-sidebar', topic: 'positioning',
    summary: 'Make a sidebar sticky inside a grid, and fix the stretch that stops sticky from working.',
    question: 'The table of contents has position: sticky but still scrolls away. Make it stay in view.',
    details: [
      'Grid items stretch to the height of their row by default. The `.toc` is already as tall as the whole article, so it has no room to stick.',
      'Give `.toc` `align-self: start`, so it\'s only as tall as its content, and `top: 1rem` so it sticks 1rem below the top of the screen.',
      'This is the most common reason "sticky doesn\'t work". The other is an ancestor with `overflow: hidden`.',
    ],
    widths: true,
    html: `<div class="layout">
  <nav class="toc" aria-label="On this page">
    <a href="#intro">Intro</a>
    <a href="#setup">Setup</a>
    <a href="#usage">Usage</a>
  </nav>
  <article class="content">
    <h1 id="intro">Getting started</h1>
    <p>Read this guide from top to bottom.</p>
    <div class="long"></div>
    <h2 id="setup">Setup</h2>
    <div class="long"></div>
    <h2 id="usage">Usage</h2>
  </article>
</div>`,
    css: {
      starter: BASE + `

.layout {
  display: grid;
  grid-template-columns: 12rem 1fr;
  gap: 2rem;
}

.toc {
  position: sticky;
  display: grid;
  gap: 0.5rem;
  padding: 1rem;
  background: #f1f5f9;
  border-radius: 8px;
}

.long {
  height: 1200px;
}`,
      solution: BASE + `

.layout {
  display: grid;
  grid-template-columns: 12rem 1fr;
  gap: 2rem;
}

.toc {
  position: sticky;
  top: 1rem;
  align-self: start;
  display: grid;
  gap: 0.5rem;
  padding: 1rem;
  background: #f1f5f9;
  border-radius: 8px;
}

.long {
  height: 1200px;
}`,
    },
    tests: [
      test('The table of contents stays 1rem from the top', js`await _at(1000, d => {
  const w = d.defaultView;
  w.scrollTo(0, 1500);
  try {
    assert(w.scrollY > 1000, 'The page should scroll');
    _near(_r(_q(d, '.toc')).top, 16, 1, 'TOC top after scrolling 1500px (px)');
  } finally { w.scrollTo(0, 0); }
}, { height: 700 });`),
      test('The sidebar is only as tall as its links', js`await _at(1000, d => {
  const toc = _q(d, '.toc');
  assertEqual(_css(toc, 'align-self'), 'start', '.toc align-self');
  assert(_r(toc).height < 300, 'The TOC is stretched to the article height: use align-self: start');
});`),
    ],
    hints: [
      'Sticky needs room to move inside its parent; a stretched item fills its parent completely.',
      'In flexbox, the same fix is `align-self: flex-start`.',
    ],
  }),

  question(L, {
    n: 18, title: 'Native CSS nesting', slug: 'nesting', topic: 'modern-css',
    summary: 'Rewrite flat component CSS as nested rules with &, including a nested media query.',
    question: 'Rewrite the `.card` rules as one nested block, with the same result.',
    details: [
      'Put every `.card …` rule inside the `.card { }` rule: `& h2 { … }` (or just `h2 { … }`), `.meta { … }`, `&:hover { … }`.',
      '`&` stands for the parent selector. It\'s required when the nested part is attached to the parent (`&:hover`, `&.is-active`), and optional before a descendant.',
      'Nest the media query too: `@media (min-width: 700px) { padding: 2rem; }` directly inside `.card`.',
      'Keep nesting shallow (one or two levels): deep nesting creates long, over-specific selectors.',
    ],
    widths: true,
    html: `<article class="card">
  <h2>Mountain cabin</h2>
  <p class="meta">Sleeps 4 · Wood stove</p>
  <p>A quiet place above the clouds.</p>
</article>`,
    css: {
      starter: BASE + `

.card {
  max-width: 24rem;
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  transition: box-shadow 200ms ease;
}

.card h2 {
  margin: 0;
  color: #0f766e;
}

.card .meta {
  margin: 0.25rem 0 0;
  font-size: 0.875rem;
  color: #4b5563;
}

.card:hover {
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.1);
}

@media (min-width: 700px) {
  .card {
    padding: 2rem;
  }
}`,
      solution: BASE + `

.card {
  max-width: 24rem;
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  transition: box-shadow 200ms ease;

  & h2 {
    margin: 0;
    color: #0f766e;
  }

  & .meta {
    margin: 0.25rem 0 0;
    font-size: 0.875rem;
    color: #4b5563;
  }

  &:hover {
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.1);
  }

  @media (min-width: 700px) {
    padding: 2rem;
  }
}`,
    },
    tests: [
      test('The card looks exactly the same', js`await _at(1000, d => {
  const c = _q(d, '.card');
  assertEqual(_css(_q(d, '.card h2'), 'color'), _rgb(d, '#0f766e'), 'Heading colour');
  _near(_px(_q(d, '.meta'), 'font-size'), 14, 0.1, '.meta font-size (px)');
  assertEqual(_px(c, 'padding-left'), 32, 'Padding at 1000px (px)');
  const undo = _state(c, 'hover');
  const sh = _css(c, 'box-shadow');
  undo();
  assert(sh !== 'none', 'The hover shadow should still work');
});
await _at(360, d => assertEqual(_px(_q(d, '.card'), 'padding-left'), 16, 'Padding at 360px (px)'));`),
      test('The card rules are nested in one block', js`const top = [];
Array.from(document.styleSheets).forEach(s => { try { Array.from(s.cssRules).forEach(r => top.push(r)); } catch (e) {} });
const card = top.find(r => r.selectorText === '.card');
assert(card, 'Keep a .card rule');
assert(card.cssRules && card.cssRules.length >= 4, 'Nest the h2, .meta, :hover and @media rules inside .card (found ' + (card.cssRules ? card.cssRules.length : 0) + ' nested)');
const flat = top.filter(r => r.selectorText && r.selectorText !== '.card' && /\.card/.test(r.selectorText));
assert(!flat.length, 'Move "' + (flat[0] && flat[0].selectorText) + '" inside the .card block');
assert(!top.some(r => r.media && Array.from(r.cssRules).some(x => /\.card/.test(x.selectorText || ''))), 'Nest the media query inside .card too');`),
    ],
    hints: [
      'A nested `@media` contains declarations directly: they apply to the parent selector.',
      'DevTools show nested rules expanded, so you can check the selectors they produce.',
    ],
  }),

  question(L, {
    n: 19, title: 'A sidebar layout with no media queries', slug: 'intrinsic-sidebar', topic: 'layout',
    summary: 'Build a sidebar that sits beside the content when there\'s room and wraps above it when there isn\'t, using flex-basis and flex-grow.',
    question: 'Make the filters sit beside the results on wide screens and above them on narrow ones, without media queries.',
    details: [
      '`.with-sidebar`: `display: flex; flex-wrap: wrap; gap: 1rem;`.',
      '`.sidebar`: `flex-basis: 15rem; flex-grow: 1;`, ideally 15rem wide.',
      '`.content`: `flex-basis: 0; flex-grow: 999; min-inline-size: 60%;`. It takes almost all the free space, and when it would get narrower than 60% of the row, it wraps, and both go full width.',
      'This "intrinsic" layout responds to the space the component has, wherever you put it, like a container query, without one.',
    ],
    widths: true,
    html: `<div class="with-sidebar">
  <aside class="sidebar">
    <h2>Filters</h2>
    <label><input type="checkbox"> In stock</label>
  </aside>
  <section class="content">
    <h2>Results</h2>
    <p>24 products match your filters.</p>
  </section>
</div>`,
    css: both(`

.sidebar,
.content {
  padding: 1rem;
  border-radius: 8px;
  background: #f8fafc;
}

h2 {
  margin-top: 0;
}`, `

.with-sidebar {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.sidebar {
  flex-basis: 15rem;
  flex-grow: 1;
}

.content {
  flex-basis: 0;
  flex-grow: 999;
  min-inline-size: 60%;
}`),
    tests: [
      test('Side by side on a laptop, sidebar about 15rem', js`await _at(1000, d => {
  const s = _r(_q(d, '.sidebar')), c = _r(_q(d, '.content')), box = _r(_q(d, '.with-sidebar'));
  assert(Math.abs(s.top - c.top) < 1 && s.right <= c.left, 'At 1000px the sidebar should be left of the content');
  _near(s.width, 240, 2, 'Sidebar width (px)');
  _near(c.right, box.right, 1, 'The content should fill the rest of the row (px)');
});`),
      test('Stacked and full width on a phone', js`await _at(360, d => {
  const s = _r(_q(d, '.sidebar')), c = _r(_q(d, '.content')), box = _r(_q(d, '.with-sidebar'));
  assert(c.top >= s.bottom - 1, 'At 360px the content should wrap below the sidebar');
  _near(s.width, box.width, 1, 'Sidebar width at 360px (px)');
  _near(c.width, box.width, 1, 'Content width at 360px (px)');
  _noScroll(d);
});`),
      test('No media or container queries', js`assert(!/@media|@container/.test(_cssText()), 'Do this one with flex-basis, flex-grow and min-inline-size only');`),
    ],
    hints: [
      'The huge `flex-grow: 999` makes the content take nearly all the free space, so the sidebar stays close to its 15rem basis.',
      '`min-inline-size` is the logical `min-width`.',
    ],
  }),

  question(L, {
    n: 20, title: 'A print stylesheet', slug: 'print', topic: 'media',
    summary: 'Make a page print cleanly: hide navigation and buttons, use black text, show link addresses, avoid awkward page breaks.',
    question: 'Make this recipe page print well.',
    details: [
      'Inside `@media print { … }`:',
      'Hide what makes no sense on paper: `nav`, `button` and `.no-print` get `display: none`.',
      '`body`: `color: black; background: white;` (saves ink and stays readable).',
      'Show where links go: `a[href^="http"]::after { content: " (" attr(href) ")"; }`.',
      'Keep each ingredient list together: `.ingredients { break-inside: avoid; }`.',
    ],
    html: `<nav aria-label="Main"><a href="#recipes">Recipes</a> · <a href="#about">About</a></nav>
<article>
  <h1>Lentil soup</h1>
  <button type="button">Save recipe</button>
  <ul class="ingredients"><li>200 g red lentils</li><li>1 onion</li><li>1 litre stock</li></ul>
  <p>Based on a recipe from <a href="https://example.com/grandma">Grandma's kitchen</a>.</p>
  <aside class="no-print">Sign up for our newsletter!</aside>
</article>`,
    css: both(`

body {
  background: #fffbeb;
  color: #422006;
}`, `

@media print {
  nav,
  button,
  .no-print {
    display: none;
  }

  body {
    color: black;
    background: white;
  }

  a[href^="http"]::after {
    content: " (" attr(href) ")";
  }

  .ingredients {
    break-inside: avoid;
  }
}`),
    tests: [
      test('Navigation, buttons and .no-print are hidden in print', js`await _at(800, d => {
  ['nav', 'button', '.no-print'].forEach(s => assertEqual(_css(_q(d, s), 'display'), 'none', s + ' display when printing'));
}, { print: true });
await _at(800, d => assert(_css(_q(d, 'nav'), 'display') !== 'none', 'On screen the nav should still show'));`),
      test('Print is black on white', js`await _at(800, d => {
  assertEqual(_css(d.body, 'color'), 'rgb(0, 0, 0)', 'Text colour when printing');
  assertEqual(_css(d.body, 'background-color'), 'rgb(255, 255, 255)', 'Background when printing');
}, { print: true });`),
      test('Printed links show their address', js`await _at(800, d => {
  const c = _css(_q(d, 'a[href^="http"]'), 'content', '::after');
  assert(/attr\(href\)|example\.com/.test(c), 'Add a[href^="http"]::after { content: " (" attr(href) ")" } in the print styles, got ' + c);
}, { print: true });
await _at(800, d => assert(!/attr|example/.test(_css(_q(d, 'a[href^="http"]'), 'content', '::after')), 'Only show addresses when printing'));`),
      test('The ingredient list doesn\'t split across pages', js`await _at(800, d => assertEqual(_css(_q(d, '.ingredients'), 'break-inside'), 'avoid', '.ingredients break-inside'), { print: true });`),
    ],
    hints: [
      'Try it: print preview (Ctrl/Cmd + P) on any page shows its print styles.',
      '`attr(href)` inserts the value of the element\'s own `href` attribute into the generated content.',
    ],
  }),

  question(L, {
    n: 21, title: 'An accessible toggle switch', slug: 'toggle-switch', topic: 'components',
    summary: 'Style a real checkbox as a switch with appearance: none, role="switch", :checked and :focus-visible.',
    question: 'Turn the checkbox into a switch that looks custom but keeps everything a real checkbox does.',
    details: [
      'Keep the `<input type="checkbox">` inside its label and add `role="switch"`, so screen readers say "on/off" instead of "checked".',
      '`.switch__input`: `appearance: none; width: 2.75rem; height: 1.5rem; border-radius: 999px; background: #94a3b8; position: relative; cursor: pointer;`, the track.',
      'The knob: `.switch__input::before { content: ""; position: absolute; top: 2px; left: 2px; width: 1.25rem; height: 1.25rem; border-radius: 50%; background: white; transition: transform 150ms; }`.',
      'On: `.switch__input:checked { background: #15803d; }` and `.switch__input:checked::before { transform: translateX(1.25rem); }`.',
      'Focus: `.switch__input:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }`. Because it\'s still a checkbox, Space toggles it, forms submit it and the label clicks it, with no JavaScript.',
    ],
    html: {
      starter: `<label class="switch">
  <input type="checkbox" class="switch__input" name="alerts" checked>
  Email alerts
</label>`,
      solution: `<label class="switch">
  <input type="checkbox" class="switch__input" name="alerts" role="switch" checked>
  Email alerts
</label>`,
    },
    css: both(`

.switch {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  cursor: pointer;
}`, `

.switch__input {
  appearance: none;
  position: relative;
  width: 2.75rem;
  height: 1.5rem;
  margin: 0;
  border-radius: 999px;
  background: #94a3b8;
  cursor: pointer;
}

.switch__input::before {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 50%;
  background: white;
  transition: transform 150ms;
}

.switch__input:checked {
  background: #15803d;
}

.switch__input:checked::before {
  transform: translateX(1.25rem);
}

.switch__input:focus-visible {
  outline: 3px solid #f59e0b;
  outline-offset: 2px;
}`),
    tests: [
      test('It is still a labelled checkbox, with role="switch"', js`const i = document.querySelector('.switch__input');
assert(i && i.type === 'checkbox', 'Keep the <input type="checkbox">');
assertEqual(i.getAttribute('role'), 'switch', 'role of the input');
assert(i.labels && i.labels.length && /Email alerts/.test(i.labels[0].textContent), 'Keep it inside its label');`),
      test('The track is a 44 × 24 pill', js`await _at(800, d => {
  const i = _q(d, '.switch__input'), r = _r(i);
  assertEqual(_css(i, 'appearance'), 'none', 'appearance');
  _near(r.width, 44, 0.5, 'Track width (px)');
  _near(r.height, 24, 0.5, 'Track height (px)');
});`),
      test('On and off look different', js`await _at(800, d => {
  const i = _q(d, '.switch__input');
  const read = () => { _settle(d); const m = _css(i, 'transform', '::before').match(/matrix\(([^)]+)\)/); return [_css(i, 'background-color'), m ? Number(m[1].split(',')[4]) : 0]; };
  i.checked = true;
  const on = read();
  i.checked = false;
  const off = read();
  i.checked = true;
  _settle(d);
  assertEqual(on[0], _rgb(d, '#15803d'), 'Track colour when on');
  assertEqual(off[0], _rgb(d, '#94a3b8'), 'Track colour when off');
  _near(on[1] - off[1], 20, 0.5, 'The knob should move 1.25rem when switched on (px)');
  assert(/["']{2}/.test(_css(i, 'content', '::before')), 'Draw the knob with ::before and content: ""');
});`),
      test('Keyboard focus shows an outline', js`await _at(800, d => {
  const i = _q(d, '.switch__input');
  const undo = _state(i, 'focus', 'focus-visible');
  const s = _css(i, 'outline-style'), w = _px(i, 'outline-width');
  undo();
  assert(s === 'solid' && w >= 2, 'Give the switch a visible :focus-visible outline');
});`),
    ],
    hints: [
      '`appearance: none` removes the native look but keeps the behaviour; `::before` works on it in modern browsers.',
      'Never rebuild a switch from `<div>`s: you\'d have to re-create keyboard support, form submission and the label click.',
    ],
  }),

  question(L, {
    n: 22, title: 'Typographic polish', slug: 'typography-polish', topic: 'typography',
    summary: 'Balance headings, align numbers with tabular figures, hyphenate long words and right-align numeric columns.',
    question: 'Apply the details that make text look professionally set.',
    details: [
      'Headings: `h1, h2 { text-wrap: balance; }`, so lines of similar length and no single word on the last line.',
      'Numbers in the table: `.stats td { font-variant-numeric: tabular-nums; text-align: end; }`. Every digit gets the same width, so columns of numbers line up.',
      'Body text: `p { hyphens: auto; }`, so long words can break at syllables on narrow screens. It needs the page\'s `lang` attribute, which tells the browser the hyphenation rules.',
      'Small details, big difference: these are the settings designers look for first.',
    ],
    html: `<h1>Quarterly results for the community energy cooperative</h1>
<p>Our neighbourhood solar installations outperformed expectations, despite an unusually cloudy springtime.</p>
<table class="stats">
  <caption>Energy produced (kWh)</caption>
  <tr><th scope="row">January</th><td>1,111</td></tr>
  <tr><th scope="row">February</th><td>18,409</td></tr>
  <tr><th scope="row">March</th><td>27,000</td></tr>
</table>`,
    css: both(`

h1 {
  max-width: 30rem;
}

.stats th,
.stats td {
  padding: 0.25rem 1rem;
}`, `

h1,
h2 {
  text-wrap: balance;
}

p {
  hyphens: auto;
}

.stats td {
  font-variant-numeric: tabular-nums;
  text-align: end;
}`),
    tests: [
      test('Headings are balanced', js`await _at(800, d => {
  const h = _q(d, 'h1');
  const v = _css(h, 'text-wrap-style') || _css(h, 'text-wrap');
  assert(/balance/.test(v), 'Give h1 text-wrap: balance, got ' + v);
});`),
      test('Numbers use tabular figures and align right', js`await _at(800, d => {
  const td = _q(d, '.stats td');
  assertEqual(_css(td, 'font-variant-numeric'), 'tabular-nums', 'font-variant-numeric of the number cells');
  assert(['end', 'right'].includes(_css(td, 'text-align')), 'Align the numbers to the end (right), got ' + _css(td, 'text-align'));
});`),
      test('Paragraphs hyphenate, with the language set', js`assert(document.documentElement.lang, 'The <html> element needs a lang attribute for hyphenation');
await _at(800, d => assertEqual(_css(_q(d, 'p'), 'hyphens'), 'auto', 'p hyphens'));`),
    ],
    hints: [
      '`text-wrap: balance` is meant for short text like headings; for long paragraphs browsers limit it.',
      'Many fonts have both proportional and tabular digits; `font-variant-numeric` picks between them.',
    ],
  }),

  question(L, {
    n: 23, title: 'Navigation that marks the current page', slug: 'aria-current', topic: 'accessibility',
    summary: 'Mark the current link with aria-current="page", style that attribute, and keep the nav usable on phones.',
    question: 'Mark the current page in this navigation in a way screen readers understand, and make the nav fit phones.',
    details: [
      'Replace `class="active"` with `aria-current="page"` on the Pricing link: screen readers announce "current page". Style the attribute: `.nav a[aria-current="page"] { font-weight: 700; border-bottom: 2px solid currentColor; }`.',
      'Name the landmark: `<nav class="nav" aria-label="Main">`. Pages often have several navs (main, footer, breadcrumbs).',
      'On phones the links don\'t fit: `.nav ul { display: flex; gap: 1rem; overflow-x: auto; white-space: nowrap; }` lets the list scroll sideways inside the nav while the page stays still.',
    ],
    widths: true,
    html: {
      starter: `<nav class="nav">
  <ul>
    <li><a href="#home">Home</a></li>
    <li><a href="#features">Features</a></li>
    <li><a href="#pricing" class="active">Pricing</a></li>
    <li><a href="#customers">Customers</a></li>
    <li><a href="#documentation">Documentation</a></li>
    <li><a href="#contact">Contact sales</a></li>
  </ul>
</nav>`,
      solution: `<nav class="nav" aria-label="Main">
  <ul>
    <li><a href="#home">Home</a></li>
    <li><a href="#features">Features</a></li>
    <li><a href="#pricing" aria-current="page">Pricing</a></li>
    <li><a href="#customers">Customers</a></li>
    <li><a href="#documentation">Documentation</a></li>
    <li><a href="#contact">Contact sales</a></li>
  </ul>
</nav>`,
    },
    css: {
      starter: BASE + `

.nav ul {
  list-style: none;
  margin: 0;
  padding: 0 0 0.5rem;
}

.nav a {
  display: inline-block;
  padding: 0.25rem 0;
  color: #1f2937;
  text-decoration: none;
}

.nav li {
  display: inline-block;
  margin-right: 1rem;
}

.active {
  font-weight: 700;
}`,
      solution: BASE + `

.nav ul {
  list-style: none;
  margin: 0;
  padding: 0 0 0.5rem;
  display: flex;
  gap: 1rem;
  overflow-x: auto;
  white-space: nowrap;
}

.nav a {
  display: inline-block;
  padding: 0.25rem 0;
  color: #1f2937;
  text-decoration: none;
}

.nav a[aria-current="page"] {
  font-weight: 700;
  border-bottom: 2px solid currentColor;
}`,
    },
    tests: [
      test('Only Pricing has aria-current="page"', js`const cur = Array.from(document.querySelectorAll('.nav [aria-current]'));
assert(cur.length === 1, 'Exactly one link should have aria-current, found ' + cur.length);
assertEqual([cur[0].textContent.trim(), cur[0].getAttribute('aria-current')], ['Pricing', 'page'], 'The current link');
assert(!document.querySelector('.nav .active'), 'Remove the active class: style [aria-current="page"] instead');`),
      test('The current link is bold and underlined', js`await _at(1000, d => {
  const a = _q(d, '.nav a[aria-current="page"]');
  assert(Number(_css(a, 'font-weight')) >= 700, 'Make the current link bold');
  assertEqual(_px(a, 'border-bottom-width'), 2, 'Current link bottom border (px)');
  assert(Number(_css(_q(d, '.nav a:not([aria-current])'), 'font-weight')) < 700, 'Other links stay normal');
});`),
      test('The nav is labelled "Main"', js`assertEqual(document.querySelector('nav.nav').getAttribute('aria-label'), 'Main', 'aria-label of the nav');`),
      test('On a phone the links scroll inside the nav', js`await _at(360, d => {
  _noScroll(d);
  const ul = _q(d, '.nav ul'), lis = _qa(d, '.nav li').map(_r);
  assert(lis.every(r => Math.abs(r.top - lis[0].top) < 1), 'Keep the links on one line (no wrapping)');
  assert(ul.scrollWidth > ul.clientWidth, 'The list should scroll sideways inside the nav at 360px');
});`),
    ],
    hints: [
      'An attribute selector keeps the style and the meaning in one place: you can\'t forget one of them.',
      '`aria-current` also takes `step`, `date`, `location` and `true` for other kinds of "current".',
    ],
  }),

  question(L, {
    n: 24, title: 'Derive colours with color-mix()', slug: 'color-mix', topic: 'theming',
    summary: 'Generate hover and tint colours from one brand variable with color-mix(), so a theme is one line.',
    question: 'Derive the button\'s hover colour and the soft badge colours from `--brand`, so changing one variable re-themes everything.',
    details: [
      '`.btn:hover`: `background-color: color-mix(in srgb, var(--brand), black 20%)`, the brand colour with 20% black mixed in.',
      '`.badge`: `background-color: color-mix(in srgb, var(--brand) 12%, white)` (a light tint) and `color: color-mix(in srgb, var(--brand), black 45%)` (a dark shade that stays readable on the tint).',
      'No hard-coded hex colours in those three declarations: when `--brand` changes, they follow. The tests switch `--brand` to red and check.',
      '`in oklch` mixes in a perceptual colour space and often gives nicer results; `in srgb` is predictable and fine here.',
    ],
    html: `<button type="button" class="btn">Upgrade</button>
<span class="badge">New</span>`,
    css: both(`

:root {
  --brand: #0d9488;
}

.btn {
  font: inherit;
  padding: 0.5rem 1rem;
  border: 0;
  border-radius: 6px;
  background-color: var(--brand);
  color: white;
}

.badge {
  margin-left: 0.5rem;
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  font-size: 0.875rem;
  font-weight: 600;
}`, `

.btn:hover {
  background-color: color-mix(in srgb, var(--brand), black 20%);
}

.badge {
  background-color: color-mix(in srgb, var(--brand) 12%, white);
  color: color-mix(in srgb, var(--brand), black 45%);
}`),
    tests: [
      test('Hover is a darker shade of the brand colour', js`await _at(800, d => {
  const b = _q(d, '.btn');
  const undo = _state(b, 'hover');
  const hover = _pix(d, _css(b, 'background-color'));
  undo();
  const brand = _pix(d, '#0d9488'), want = _pix(d, 'color-mix(in srgb, #0d9488, black 20%)');
  assert(_lum(hover) < _lum(brand), 'The hover colour should be darker than --brand');
  hover.forEach((v, i) => _near(v, want[i], 3, 'Hover colour channel ' + 'RGB'[i]));
});`),
      test('The badge has a light tint and a dark readable text', js`await _at(800, d => {
  const s = _q(d, '.badge');
  const bg = _pix(d, _css(s, 'background-color')), fg = _pix(d, _css(s, 'color'));
  assert(_lum(bg) > 0.75, 'The badge background should be a light tint of --brand');
  const ratio = (Math.max(_lum(bg), _lum(fg)) + 0.05) / (Math.min(_lum(bg), _lum(fg)) + 0.05);
  assert(ratio >= 4.5, 'Badge text contrast is ' + ratio.toFixed(2) + ':1; it needs 4.5:1');
});`),
      test('Everything follows a new --brand', js`await _at(800, d => {
  const root = d.documentElement, b = _q(d, '.btn'), s = _q(d, '.badge');
  root.style.setProperty('--brand', '#be123c');
  try {
    const undo = _state(b, 'hover');
    const hover = _pix(d, _css(b, 'background-color'));
    undo();
    const want = _pix(d, 'color-mix(in srgb, #be123c, black 20%)');
    hover.forEach((v, i) => _near(v, want[i], 3, 'Hover colour channel ' + 'RGB'[i] + ' after changing --brand'));
    const tint = _pix(d, _css(s, 'background-color'));
    assert(tint[0] > tint[1] + 5, 'The badge tint should turn reddish when --brand is red: use var(--brand) in color-mix()');
  } finally { root.style.removeProperty('--brand'); }
});`),
    ],
    hints: [
      '`color-mix(in srgb, A, B 20%)` = 80% A + 20% B. `color-mix(in srgb, A 12%, B)` = 12% A + 88% B.',
      'One variable and a few mixes make a whole palette: that\'s how many design systems build their tokens now.',
    ],
  }),

  question(L, {
    n: 25, title: 'Capstone: a production-ready landing page', slug: 'landing-page', topic: 'project',
    summary: 'Bring it all together: landmarks and a skip link, fluid type, a responsive grid, dark mode, reduced motion and visible focus.',
    question: 'Turn this unstyled landing page into one you\'d ship: accessible, responsive and respectful of user settings.',
    minutes: 40,
    details: [
      'Structure: a skip link as the first element (`<a class="skip-link" href="#main">Skip to content</a>`, shown on focus), `<header>` with `<nav aria-label="Main">`, `<main id="main">`, `<footer>`. Keep exactly one `<h1>`.',
      'Fluid heading: `h1` from `2rem` at phone widths to `3.5rem` on big screens, with `clamp()` and a `rem` + `vw` middle value.',
      'Features: `.features` is a grid of `repeat(auto-fit, minmax(15rem, 1fr))`, one column at 360px and three at 1000px.',
      'Theme: colours from custom properties (`--bg`, `--text`) with a dark version in `@media (prefers-color-scheme: dark)`; 4.5:1 text contrast in both.',
      'Motion: the hero fades in with an animation, which is switched off under `prefers-reduced-motion: reduce`.',
      'Focus: links show a visible `:focus-visible` outline. Nothing scrolls sideways at 360px.',
    ],
    widths: true,
    html: {
      starter: `<div class="top">
  <span class="logo">Tidy</span>
  <div class="links"><a href="#features">Features</a> <a href="#pricing">Pricing</a></div>
</div>
<div class="hero">
  <h1>Your week, finally organised</h1>
  <p>Tidy turns notes, tasks and events into one calm plan.</p>
  <a class="cta" href="#signup">Start free</a>
</div>
<div class="features" id="features">
  <div class="feature"><h2>Plan</h2><p>Drag tasks into your week.</p></div>
  <div class="feature"><h2>Focus</h2><p>One list for today, nothing else.</p></div>
  <div class="feature"><h2>Share</h2><p>Invite family or teammates.</p></div>
</div>
<div class="bottom">© 2027 Tidy</div>`,
      solution: `<a class="skip-link" href="#main">Skip to content</a>
<header class="top">
  <span class="logo">Tidy</span>
  <nav aria-label="Main"><a href="#features">Features</a> <a href="#pricing">Pricing</a></nav>
</header>
<main id="main">
  <section class="hero">
    <h1>Your week, finally organised</h1>
    <p>Tidy turns notes, tasks and events into one calm plan.</p>
    <a class="cta" href="#signup">Start free</a>
  </section>
  <section class="features" id="features" aria-label="Features">
    <article class="feature"><h2>Plan</h2><p>Drag tasks into your week.</p></article>
    <article class="feature"><h2>Focus</h2><p>One list for today, nothing else.</p></article>
    <article class="feature"><h2>Share</h2><p>Invite family or teammates.</p></article>
  </section>
</main>
<footer class="bottom">© 2027 Tidy</footer>`,
    },
    css: {
      starter: BASE,
      solution: `:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --text: #111827;
  --muted: #4b5563;
  --surface: #f3f4f6;
  --brand: #4338ca;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f172a;
    --text: #e5e7eb;
    --muted: #cbd5e1;
    --surface: #1e293b;
    --brand: #a5b4fc;
  }
}

` + BASE + `

body {
  background-color: var(--bg);
  color: var(--text);
}

a {
  color: var(--brand);
}

a:focus-visible {
  outline: 3px solid #f59e0b;
  outline-offset: 2px;
}

.skip-link {
  position: absolute;
  top: -3rem;
  left: 1rem;
  padding: 0.5rem 1rem;
  background: var(--text);
  color: var(--bg);
}

.skip-link:focus {
  top: 1rem;
}

.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.top nav {
  display: flex;
  gap: 1rem;
}

.logo {
  font-weight: 700;
}

@keyframes fade-in {
  from { opacity: 0; transform: translateY(0.5rem); }
  to { opacity: 1; transform: none; }
}

.hero {
  padding-block: 3rem;
  animation: fade-in 600ms ease-out;
}

h1 {
  font-size: clamp(2rem, 1.25rem + 3vw, 3.5rem);
  line-height: 1.1;
  text-wrap: balance;
}

.cta {
  display: inline-block;
  padding: 0.6rem 1.2rem;
  border-radius: 6px;
  background: var(--brand);
  color: var(--bg);
  text-decoration: none;
}

.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: 1rem;
}

.feature {
  padding: 1rem;
  border-radius: 8px;
  background: var(--surface);
}

.feature p {
  color: var(--muted);
}

.bottom {
  margin-top: 3rem;
  color: var(--muted);
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}`,
    },
    tests: [
      test('Landmarks, one h1 and a skip link', js`const first = document.body.querySelector('a, button, input');
assert(first && first.classList.contains('skip-link') && first.getAttribute('href') === '#main', 'Start <body> with <a class="skip-link" href="#main">');
assert(document.querySelector('main#main'), 'Wrap the content in <main id="main">');
assert(document.querySelector('header nav[aria-label]'), 'Put a labelled <nav aria-label="Main"> in a <header>');
assert(document.querySelector('footer'), 'Use <footer> for the copyright line');
assertEqual(document.querySelectorAll('h1').length, 1, 'Number of <h1>');
await _at(1000, d => {
  const s = _q(d, '.skip-link');
  assert(_r(s).bottom <= 0, 'Hide the skip link until it is focused');
  const undo = _state(s, 'focus', 'focus-visible');
  const top = _r(s).top;
  undo();
  assert(top >= 0, 'Show the skip link when it is focused');
});`),
      test('The heading is fluid from 2rem to 3.5rem', js`await _at(360, d => _near(_px(_q(d, 'h1'), 'font-size'), 32, 0.5, 'h1 at 360px (px)'));
await _at(1400, d => _near(_px(_q(d, 'h1'), 'font-size'), 56, 0.5, 'h1 at 1400px (px)'));
const mid = await _at(1000, d => _px(_q(d, 'h1'), 'font-size'));
assert(mid > 33 && mid < 56, 'At 1000px the h1 should be between the limits, got ' + mid + 'px');`),
      test('Features: one column on phones, three on laptops', js`const cols = async w => _at(w, d => { const f = _qa(d, '.feature').map(_r); return f.filter(r => Math.abs(r.top - f[0].top) < 1).length; });
assertEqual(await cols(360), 1, 'Feature columns at 360px');
assertEqual(await cols(1000), 3, 'Feature columns at 1000px');
await _at(360, d => _noScroll(d));`),
      test('Light and dark themes both have 4.5:1 text', js`const read = d => ({ bg: _bg(d.body), text: _css(d.body, 'color'), feat: [_css(_q(d, '.feature p'), 'color'), _bg(_q(d, '.feature p'))] });
const light = await _at(1000, read), dark = await _at(1000, read, { dark: true });
assert(light.bg !== dark.bg, 'Add a dark theme: the background should change with prefers-color-scheme: dark');
[['light', light], ['dark', dark]].forEach(([n, t]) => {
  assert(_contrast(t.text, t.bg) >= 4.5, 'Body text contrast in the ' + n + ' theme is ' + _contrast(t.text, t.bg).toFixed(2) + ':1');
  assert(_contrast(t.feat[0], t.feat[1]) >= 4.5, 'Feature text contrast in the ' + n + ' theme is ' + _contrast(t.feat[0], t.feat[1]).toFixed(2) + ':1');
});`),
      test('The hero animates, except with reduced motion', js`const name = await _at(1000, d => _css(_q(d, '.hero'), 'animation-name'));
assert(name && name !== 'none', 'Give .hero a fade-in animation');
const dur = await _at(1000, d => _css(_q(d, '.hero'), 'animation-duration'), { reducedMotion: true });
assert(parseFloat(dur) * (/ms/.test(dur) ? 0.001 : 1) <= 0.01, 'Switch the hero animation off with prefers-reduced-motion: reduce');`),
      test('Links show a focus outline', js`await _at(1000, d => {
  const a = _q(d, 'nav a');
  const undo = _state(a, 'focus', 'focus-visible');
  const s = _css(a, 'outline-style'), w = _px(a, 'outline-width');
  undo();
  assert(s !== 'none' && w >= 2, 'Give links a visible :focus-visible outline (2px or more)');
});`),
    ],
    hints: [
      'Work in passes: semantics first, then layout, then theme, then motion and focus. Run the tests after each pass.',
      'Most of what you need is in earlier answers: the skip link (Medium 23), clamp() (Advanced 4), auto-fit (Medium 6), dark mode (Advanced 8) and reduced motion (Advanced 9).',
    ],
  }),
];
