/** Easy (Beginner) questions 14–25: CSS foundations. Type, the box model, units, display, centring, the cascade, states. */
import { js, question, test, type HtmlExercise } from './build';
import { BANNER, PORTRAIT } from './assets';

const L = 'Beginner' as const;
const BASE = `body {
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}`;

export const easyPart2: HtmlExercise[] = [
  question(L, {
    n: 14, title: 'Readable typography', slug: 'typography', topic: 'typography',
    summary: 'Set a font stack, a comfortable text size, a unitless line height and a readable line length.',
    question: 'Make this article comfortable to read.',
    details: [
      'On `body`: a font stack that ends with a generic family, for example `font-family: system-ui, "Segoe UI", Roboto, sans-serif`. If the first font is missing, the browser tries the next.',
      'On `body`: `line-height: 1.6`, **without a unit**. A unitless line height is a multiplier that every element applies to its own font size; `1.6em` or `25px` would be fixed once and inherited as the same number of pixels everywhere.',
      'Paragraphs: `font-size: 1.125rem` (18px when the browser default is 16px).',
      'The `.post`: `max-width: 65ch` (about 65 characters per line). Long lines are tiring to read.',
      'The `h1`: a tighter `line-height` of `1.2`, because big text needs less space between lines.',
    ],
    html: `<article class="post">
  <h1>Why we read more slowly on screens</h1>
  <p>Reading on a screen is harder than reading on paper. Lines that run across a wide monitor make the eye work to find the start of the next line, and text that is too small or too tight makes every word a little effort.</p>
  <p>Good typography fixes most of this: a comfortable size, enough space between lines, and lines that are not too long.</p>
  <p><small>Published 3 May 2027 · 4 minute read</small></p>
</article>`,
    css: {
      starter: `body {
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}

h1 {
  font-size: 2.25rem;
}`,
      solution: `body {
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
  font-family: system-ui, "Segoe UI", Roboto, sans-serif;
  line-height: 1.6;
}

h1 {
  font-size: 2.25rem;
  line-height: 1.2;
}

p {
  font-size: 1.125rem;
}

.post {
  max-width: 65ch;
}`,
    },
    tests: [
      test('body has a font stack ending in a generic family', js`await _at(1000, d => {
  const f = _css(d.body, 'font-family');
  assert(f.split(',').length >= 2, 'List more than one font, separated by commas, got "' + f + '"');
  assert(/(^|,)\s*(sans-serif|serif|monospace|system-ui|ui-sans-serif|ui-serif)\s*$/i.test(f), 'End the font stack with a generic family such as sans-serif, got "' + f + '"');
});`),
      test('Paragraphs are 1.125rem (18px)', js`await _at(1000, d => _near(_px(_q(d, '.post p'), 'font-size'), 18, 0.1, 'Paragraph font-size (px)'));`),
      test('The line height is unitless 1.6', js`await _at(1000, d => {
  const p = _q(d, '.post p'), small = _q(d, '.post small');
  _near(_px(p, 'line-height'), 1.6 * _px(p, 'font-size'), 0.6, 'Paragraph line-height (px)');
  _near(_px(small, 'line-height'), 1.6 * _px(small, 'font-size'), 0.6, 'The <small> text line-height: set line-height: 1.6 without a unit, so each element multiplies its own font size (px)');
});`),
      test('The article is no wider than about 65 characters', js`await _at(1000, d => {
  const w = _r(_q(d, '.post')).width;
  assert(w <= 820, 'The .post is ' + Math.round(w) + 'px wide at a 1000px screen: give it max-width: 65ch');
  assert(w >= 400, 'The .post is only ' + Math.round(w) + 'px wide: 65ch should be around 600px');
});`),
      test('The h1 has a tighter line-height of 1.2', js`await _at(1000, d => { const h = _q(d, 'h1'); _near(_px(h, 'line-height'), 1.2 * _px(h, 'font-size'), 0.6, 'h1 line-height (px)'); });`),
    ],
    hints: [
      '`line-height: 1.6;` (no unit) on `body` is inherited as the number 1.6, so `<small>` text gets 1.6 × its own size.',
      '`ch` is the width of the "0" character in the current font, so `65ch` scales with the text.',
    ],
  }),

  question(L, {
    n: 15, title: 'The box model and border-box', slug: 'box-model', topic: 'box-model',
    summary: 'Use box-sizing: border-box so padding and borders stay inside an element\'s width, and space boxes with margin.',
    question: 'Each card should be exactly 300px wide, but it comes out wider. Fix the box model, then space the cards apart.',
    details: [
      'Every box has four layers: content, padding, border and margin. By default (`content-box`), `width` sets only the content, so 300px + 2 × 24px padding + 2 × 2px border = 352px.',
      'Add the standard rule `*, *::before, *::after { box-sizing: border-box; }`. Then `width` includes the padding and the border, and the card is 300px.',
      'Give `.card` a `margin-bottom` of `16px` so the cards don\'t touch.',
    ],
    example: '*,\n*::before,\n*::after {\n  box-sizing: border-box;\n}',
    html: `<article class="card">
  <h2>Basic</h2>
  <p>For trying things out.</p>
</article>
<article class="card">
  <h2>Pro</h2>
  <p>For daily work.</p>
</article>`,
    css: {
      starter: BASE + `

body {
  background: #f3f4f6;
}

.card {
  width: 300px;
  padding: 24px;
  border: 2px solid #cbd5e1;
  background: white;
}`,
      solution: `*,
*::before,
*::after {
  box-sizing: border-box;
}

` + BASE + `

body {
  background: #f3f4f6;
}

.card {
  width: 300px;
  padding: 24px;
  border: 2px solid #cbd5e1;
  background: white;
  margin-bottom: 16px;
}`,
    },
    tests: [
      test('Each card is exactly 300px wide', js`await _at(800, d => {
  _qa(d, '.card').forEach(c => _near(_r(c).width, 300, 0.5, 'Card width including padding and border (px)'));
});`),
      test('Every element uses border-box', js`await _at(800, d => {
  ['body', 'h2', 'p'].forEach(s => assertEqual(_css(_q(d, s), 'box-sizing'), 'border-box', s + ' box-sizing'));
  assertEqual(_css(_q(d, '.card'), 'box-sizing', '::before'), 'border-box', '::before box-sizing (include *::before in the rule)');
});`),
      test('The cards have 16px between them', js`await _at(800, d => {
  const [a, b] = _qa(d, '.card');
  _near(_r(b).top - _r(a).bottom, 16, 0.5, 'Space between the two cards (px)');
});`),
    ],
    hints: [
      'Put the `box-sizing` rule at the very top of styles.css. Almost every real project starts with it.',
      'The padding and border are still there with `border-box`: they just take space from inside the 300px.',
    ],
  }),

  question(L, {
    n: 16, title: 'rem, em and percentages', slug: 'units', topic: 'units',
    summary: 'Size text in rem so it follows the reader\'s settings, padding in em, and widths in percent.',
    question: 'Replace the fixed pixel sizes with relative units, so the page respects the reader\'s font-size setting.',
    details: [
      '`rem` is relative to the root (`<html>`) font size, usually 16px. People who need bigger text raise that size in their browser, and rem sizes grow with it; px sizes don\'t.',
      '`h1`: `2rem` instead of 32px. `p`: `1rem` instead of 16px.',
      '`.card`: `font-size: 1.25rem` instead of 20px, and `padding: 1.5em` instead of 30px. `em` is relative to the element\'s own font size, so the padding grows with the card\'s text.',
      '`.card`: `width: 50%` instead of 300px: half of its container, whatever its size.',
      'The tests change the root font size to 20px and check that everything grows with it.',
    ],
    widths: true,
    html: `<div class="wrap">
  <h1>Settings</h1>
  <p>Change how the app looks and feels.</p>
  <div class="card">
    <strong>Dark mode</strong> is now available.
  </div>
</div>`,
    css: {
      starter: `* {
  box-sizing: border-box;
}

body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 1.5rem;
}

.wrap {
  max-width: 40rem;
}

h1 {
  font-size: 32px;
}

p {
  font-size: 16px;
}

.card {
  font-size: 20px;
  padding: 30px;
  width: 300px;
  background: #eef2ff;
  border-radius: 8px;
}`,
      solution: `* {
  box-sizing: border-box;
}

body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 1.5rem;
}

.wrap {
  max-width: 40rem;
}

h1 {
  font-size: 2rem;
}

p {
  font-size: 1rem;
}

.card {
  font-size: 1.25rem;
  padding: 1.5em;
  width: 50%;
  background: #eef2ff;
  border-radius: 8px;
}`,
    },
    tests: [
      test('h1 and p grow with the root font size (rem)', js`await _at(1000, d => {
  const root = d.documentElement;
  root.style.fontSize = '20px';
  try {
    _near(_px(_q(d, 'h1'), 'font-size'), 40, 0.1, 'With a 20px root, the h1 font-size should be 2rem = 40px');
    _near(_px(_q(d, 'p'), 'font-size'), 20, 0.1, 'With a 20px root, the p font-size should be 1rem = 20px');
  } finally { root.style.fontSize = ''; }
});`),
      test('The card text is 1.25rem and its padding 1.5em', js`await _at(1000, d => {
  const root = d.documentElement, card = _q(d, '.card');
  root.style.fontSize = '20px';
  try {
    _near(_px(card, 'font-size'), 25, 0.1, 'With a 20px root, the card font-size should be 1.25rem = 25px');
    _near(_px(card, 'padding-left'), 37.5, 0.2, 'The card padding should be 1.5em = 1.5 × 25px');
  } finally { root.style.fontSize = ''; }
});`),
      test('The card is half as wide as its container', js`for (const w of [1000, 360]) {
  await _at(w, d => {
    const card = _q(d, '.card'), wrap = _q(d, '.wrap');
    _near(_r(card).width, _r(wrap).width / 2, 0.6, 'Card width at this screen width (px)');
  });
}`),
    ],
    hints: [
      'Divide the pixel value by 16 to get rem: 32px → 2rem.',
      'For the padding, divide by the card\'s own font size: 30px ÷ 20px = 1.5em.',
    ],
  }),

  question(L, {
    n: 17, title: 'block, inline and inline-block', slug: 'display', topic: 'display',
    summary: 'See how display changes the way boxes flow, take padding and hide content.',
    question: 'Lay out this small menu and the note under it using the display property.',
    details: [
      '**block** boxes (`<div>`, `<p>`, `<li>`) start on a new line and take the full width. **inline** boxes (`<a>`, `<span>`) sit inside a line of text, and their vertical padding doesn\'t push other lines away. **inline-block** sits in the line but behaves like a box.',
      'Put the menu items on one line: `.menu li { display: inline-block; }`.',
      'Make the links real boxes: `.menu a { display: inline-block; padding: 0.5rem 1rem; }`. Now the padding makes the menu taller instead of overlapping.',
      'Hide the sold-out notice completely, space included: `.sold-out { display: none; }`. (`visibility: hidden` would hide it but keep its space.)',
    ],
    html: `<nav>
  <ul class="menu">
    <li><a href="#home">Home</a></li>
    <li><a href="#shop">Shop</a></li>
    <li><a href="#about">About</a></li>
  </ul>
</nav>
<p class="sold-out">Sorry, everything is sold out.</p>
<p class="open">We're open until 6pm.</p>`,
    css: {
      starter: BASE + `

.menu {
  margin: 0;
  padding: 0;
  list-style: none;
  background: #eef2ff;
}

.menu a {
  color: #1e3a8a;
}`,
      solution: BASE + `

.menu {
  margin: 0;
  padding: 0;
  list-style: none;
  background: #eef2ff;
}

.menu li {
  display: inline-block;
}

.menu a {
  color: #1e3a8a;
  display: inline-block;
  padding: 0.5rem 1rem;
}

.sold-out {
  display: none;
}`,
    },
    tests: [
      test('The menu items sit on one line', js`await _at(800, d => {
  const lis = _qa(d, '.menu li');
  assert(lis.length === 3, 'Keep the three menu items');
  assert(lis.every(li => Math.abs(_r(li).top - _r(lis[0]).top) < 2), 'All three items should be on one line (display: inline-block on the li)');
  assert(_r(lis[1]).left > _r(lis[0]).left, 'The items should run left to right');
});`),
      test('The links are inline-block with padding', js`await _at(800, d => {
  const a = _q(d, '.menu a'), li = a.parentElement;
  assertEqual(_css(a, 'display'), 'inline-block', '.menu a display');
  assert(_px(a, 'padding-top') >= 7 && _px(a, 'padding-left') >= 15, 'Give the links padding: 0.5rem 1rem');
  assert(_r(li).height >= _r(a).height - 1, 'The menu should grow to fit the padded links');
});`),
      test('The sold-out notice is gone, space and all', js`await _at(800, d => {
  const s = _q(d, '.sold-out');
  assertEqual(_css(s, 'display'), 'none', '.sold-out display');
});`),
    ],
    hints: [
      'Try `display: inline` on the links first and look at the Preview: the padding overlaps the menu\'s background edges. That\'s why inline-block exists.',
      '`display: none` removes the box from the layout; screen readers skip it too.',
    ],
  }),

  question(L, {
    n: 18, title: 'Centre things', slug: 'centering', topic: 'layout',
    summary: 'Centre a block with max-width and auto margins, and centre text and inline content with text-align.',
    question: 'Centre the welcome card on the page, and centre its heading and button.',
    details: [
      'A block is centred horizontally by giving it a width limit and equal automatic side margins: `.card { max-width: 30rem; margin-inline: auto; }` (`margin: 0 auto` works too). Use `max-width`, not `width`, so the card can still shrink on a phone.',
      'Text and inline content (like a link) are centred inside their block with `text-align: center`. Centre the `h1` and the `.actions` paragraph.',
      'Leave the other paragraph left-aligned: long centred text is hard to read.',
    ],
    widths: true,
    html: `<main class="card">
  <h1>Welcome</h1>
  <p>This short guide shows you around in five minutes. You can skip any step and come back later.</p>
  <p class="actions"><a class="btn" href="#start">Get started</a></p>
</main>`,
    css: {
      starter: `* {
  box-sizing: border-box;
}

` + BASE + `

body {
  background: #f3f4f6;
}

.card {
  background: white;
  padding: 2rem;
  border-radius: 12px;
}

.btn {
  display: inline-block;
  padding: 0.6rem 1.2rem;
  background: #1d4ed8;
  color: white;
  border-radius: 6px;
  text-decoration: none;
}`,
      solution: `* {
  box-sizing: border-box;
}

` + BASE + `

body {
  background: #f3f4f6;
}

.card {
  background: white;
  padding: 2rem;
  border-radius: 12px;
  max-width: 30rem;
  margin-inline: auto;
}

h1,
.actions {
  text-align: center;
}

.btn {
  display: inline-block;
  padding: 0.6rem 1.2rem;
  background: #1d4ed8;
  color: white;
  border-radius: 6px;
  text-decoration: none;
}`,
    },
    tests: [
      test('The card is at most 30rem and centred', js`await _at(1000, d => {
  const r = _r(_q(d, '.card')), vw = d.documentElement.clientWidth;
  assert(r.width <= 481, 'The card is ' + Math.round(r.width) + 'px wide: give it max-width: 30rem (480px)');
  _near(r.left, vw - r.right, 1, 'The space left and right of the card should be equal (px)');
});`),
      test('The card still fits a phone screen', js`await _at(360, d => {
  _noScroll(d);
  assert(_r(_q(d, '.card')).width < 360, 'Use max-width (not width) so the card can shrink');
});`),
      test('The heading and the button are centred', js`await _at(1000, d => {
  assertEqual(_css(_q(d, 'h1'), 'text-align'), 'center', 'h1 text-align');
  const card = _r(_q(d, '.card')), btn = _r(_q(d, '.btn'));
  _near((btn.left + btn.right) / 2, (card.left + card.right) / 2, 1.5, 'The button should be centred in the card (px from centre)');
  assert(_css(_q(d, '.card p:not(.actions)'), 'text-align') !== 'center', 'Keep the long paragraph left-aligned');
});`),
    ],
    hints: [
      '`margin-inline: auto` sets the left and right margins to auto (in left-to-right languages): the leftover space is shared equally.',
      'The link is inline-block, so it\'s centred by `text-align: center` on its parent paragraph.',
    ],
  }),

  question(L, {
    n: 19, title: 'Stop sideways scrolling', slug: 'overflow', topic: 'responsive',
    summary: 'Keep images, long words and code inside a phone-width screen.',
    question: 'On a phone, this page scrolls sideways. Find the three things that are too wide and fix each one.',
    details: [
      'The banner image is 1200px wide. Give images `max-width: 100%` and `height: auto`, so they shrink to fit and keep their shape.',
      'The long gallery address has no spaces, so it can\'t wrap. Give `.url` `overflow-wrap: anywhere` so it may break between any two characters.',
      'The code line is in a `<pre>`, which never wraps. Give `pre` `overflow-x: auto`: the code box scrolls on its own and the page doesn\'t.',
      'Sideways scrolling on a phone is one of the most common bugs on the web. Check every page at 360px.',
    ],
    widths: true,
    html: `<article>
  <h1>Trip photos</h1>
  <img src="${BANNER}" alt="Green hills above a blue lake" width="1200" height="600">
  <p>Full gallery: <span class="url">https://example.com/galleries/2027/summertriptothemountainsandthelakes</span></p>
  <pre><code>npm install --save-dev photo-gallery-builder image-resizer-tool</code></pre>
</article>`,
    css: {
      starter: BASE + `

pre {
  background: #f3f4f6;
  padding: 1rem;
}`,
      solution: BASE + `

img {
  max-width: 100%;
  height: auto;
}

.url {
  overflow-wrap: anywhere;
}

pre {
  background: #f3f4f6;
  padding: 1rem;
  overflow-x: auto;
}`,
    },
    tests: [
      test('The page doesn\'t scroll sideways at 360px', js`await _at(360, d => _noScroll(d));`),
      test('The image shrinks and keeps its shape', js`await _at(360, d => {
  const img = _q(d, 'img'), box = _r(img.parentElement);
  const r = _r(img);
  assert(r.width <= box.width + 0.5, 'The image is ' + Math.round(r.width) + 'px wide: give img max-width: 100%');
  _near(r.height / r.width, 0.5, 0.02, 'Height ÷ width (2:1 image, use height: auto)');
});`),
      test('The long address may wrap', js`await _at(360, d => {
  const v = _css(_q(d, '.url'), 'overflow-wrap');
  assert(v === 'anywhere' || v === 'break-word', 'Give .url overflow-wrap: anywhere, got ' + v);
});`),
      test('The code box scrolls by itself', js`await _at(360, d => {
  const pre = _q(d, 'pre');
  assert(['auto', 'scroll'].includes(_css(pre, 'overflow-x')), 'Give pre overflow-x: auto');
  assert(pre.scrollWidth > pre.clientWidth, 'The <pre> should scroll inside itself at this width');
});`),
    ],
    hints: [
      'In DevTools, the element sticking out past the right edge is the culprit; at 360px you\'ll find three.',
      '`height: auto` matters because the `<img>` has a height attribute: without it the image would be squashed.',
    ],
  }),

  question(L, {
    n: 20, title: 'Win the cascade without !important', slug: 'specificity', topic: 'cascade',
    summary: 'Understand specificity, replace an ID selector with classes, and make the right rule win.',
    question: 'The lead paragraph should be dark, but an ID selector keeps it grey. Fix it without !important or IDs.',
    details: [
      'When two rules set the same property, the one with the higher **specificity** wins; if they tie, the later one wins. Specificity counts (IDs, classes, elements): `#intro p` is (1, 0, 1) and beats `.lead` (0, 1, 0) however late `.lead` comes.',
      'Add `class="intro"` to the section, and replace `#intro p` with `.intro p` (0, 1, 1).',
      'Then make the lead rule specific enough to win: `.intro .lead` (0, 2, 0).',
      'The lead paragraph should be `#111827`; the other intro paragraph stays `#6b7280`.',
      'No `!important` and no ID selectors: they win battles now and start wars later.',
    ],
    html: {
      starter: `<section id="intro">
  <p class="lead">Plan meals for the whole week in ten minutes.</p>
  <p>Pick recipes, get one shopping list, and stop wondering what's for dinner.</p>
</section>`,
      solution: `<section id="intro" class="intro">
  <p class="lead">Plan meals for the whole week in ten minutes.</p>
  <p>Pick recipes, get one shopping list, and stop wondering what's for dinner.</p>
</section>`,
    },
    css: {
      starter: BASE + `

#intro p {
  color: #6b7280;
}

.lead {
  color: #111827;
  font-size: 1.25rem;
}`,
      solution: BASE + `

.intro p {
  color: #6b7280;
}

.intro .lead {
  color: #111827;
  font-size: 1.25rem;
}`,
    },
    tests: [
      test('The lead paragraph is #111827', js`await _at(800, d => assertEqual(_css(_q(d, '.lead'), 'color'), _rgb(d, '#111827'), 'The .lead colour'));`),
      test('The other intro paragraph stays #6b7280', js`await _at(800, d => assertEqual(_css(_q(d, 'section p:not(.lead)'), 'color'), _rgb(d, '#6b7280'), 'The second paragraph colour'));`),
      test('No !important and no ID selectors', js`assert(!/!\s*important/i.test(_cssText()), 'Remove !important: fix it with specificity instead');
const ids = _rules(document).filter(r => /#[A-Za-z_-]/.test(r.selector));
assert(!ids.length, 'Don\'t use ID selectors: replace ' + (ids[0] && ids[0].selector) + ' with a class');`),
    ],
    hints: [
      'Count the parts: `.intro p` = one class + one element; `.intro .lead` = two classes, so it wins.',
      'The `id` can stay in the HTML (links like `#intro` still need it); just don\'t select it in CSS.',
    ],
  }),

  question(L, {
    n: 21, title: 'Let styles inherit', slug: 'inheritance', topic: 'cascade',
    summary: 'Set text styles once on body, make form controls inherit the font, and make links take their parent\'s colour.',
    question: 'Set the page\'s text styles in one place and make everything follow them.',
    details: [
      'Text properties (`font-family`, `font-size`, `color`, `line-height` …) are **inherited**: set them on `body` and every element inside gets them. Box properties (`padding`, `border`, `width` …) are not.',
      'On `body`: `font-family: Georgia, serif` and `font-size: 1.125rem`.',
      'Form controls are the exception: browsers give them their own font. Add `button, input { font: inherit; }` so they match the page.',
      'Links get their own colour from the browser too. In the dark footer, give links `color: inherit` so they take the footer\'s light text colour.',
    ],
    html: `<main>
  <h1>Contact us</h1>
  <form action="#">
    <label for="msg">Message</label>
    <input id="msg" name="msg" type="text">
    <button type="submit">Send</button>
  </form>
</main>
<footer class="site-footer">
  <p>Made with care. <a href="#top">Back to top</a></p>
</footer>`,
    css: {
      starter: `body {
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}

.site-footer {
  background: #1f2937;
  color: #f9fafb;
  padding: 1rem;
  margin-top: 2rem;
}`,
      solution: `body {
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
  font-family: Georgia, serif;
  font-size: 1.125rem;
}

button,
input {
  font: inherit;
}

.site-footer {
  background: #1f2937;
  color: #f9fafb;
  padding: 1rem;
  margin-top: 2rem;
}

.site-footer a {
  color: inherit;
}`,
    },
    tests: [
      test('The page text is Georgia at 1.125rem', js`await _at(800, d => {
  assert(/^Georgia/i.test(_css(_q(d, 'h1'), 'font-family')), 'Set font-family: Georgia, serif on body (the h1 inherits it)');
  _near(_px(_q(d, 'label'), 'font-size'), 18, 0.1, 'Label font-size, inherited from body (px)');
});`),
      test('The input and the button use the page font', js`await _at(800, d => {
  ['input', 'button'].forEach(s => {
    const el = _q(d, s);
    assert(/^Georgia/i.test(_css(el, 'font-family')), 'The ' + s + ' should use the page font: add font: inherit');
    _near(_px(el, 'font-size'), 18, 0.1, s + ' font-size (px)');
  });
});`),
      test('Footer links take the footer colour', js`await _at(800, d => {
  const f = _q(d, '.site-footer');
  assertEqual(_css(_q(d, '.site-footer a'), 'color'), _css(f, 'color'), 'Footer link colour');
});`),
    ],
    hints: [
      '`font: inherit` is a shorthand: it copies family, size, weight, style and line height from the parent.',
      '`color: inherit` means "use my parent\'s value", whatever it is, so the rule keeps working if the footer colour changes.',
    ],
  }),

  question(L, {
    n: 22, title: 'Hover and keyboard focus', slug: 'states', topic: 'states',
    summary: 'Style :hover, add a visible :focus-visible outline, and stop removing focus outlines.',
    question: 'This page hides the keyboard focus ring, which makes it unusable without a mouse. Fix that and add hover styles.',
    details: [
      'Delete the `*:focus { outline: none; }` rule. People who use the keyboard need to see where they are.',
      '`a:hover`: colour `#1e3a8a`. `.btn:hover`: background colour `#1e40af`.',
      'A clear focus style for both: `a:focus-visible, .btn:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }`. `:focus-visible` shows when the browser thinks a focus ring is needed (keyboard use), not on every mouse click.',
      'Never show something on hover only: touch screens have no hover.',
    ],
    html: `<p>New here? Read the <a href="#guide">getting started guide</a>.</p>
<button type="button" class="btn">Save changes</button>`,
    css: {
      starter: BASE + `

*:focus {
  outline: none;
}

a {
  color: #1d4ed8;
}

.btn {
  font: inherit;
  color: white;
  background-color: #2563eb;
  border: 0;
  border-radius: 6px;
  padding: 0.5rem 1rem;
  cursor: pointer;
}`,
      solution: BASE + `

a {
  color: #1d4ed8;
}

a:hover {
  color: #1e3a8a;
}

.btn {
  font: inherit;
  color: white;
  background-color: #2563eb;
  border: 0;
  border-radius: 6px;
  padding: 0.5rem 1rem;
  cursor: pointer;
}

.btn:hover {
  background-color: #1e40af;
}

a:focus-visible,
.btn:focus-visible {
  outline: 3px solid #f59e0b;
  outline-offset: 2px;
}`,
    },
    tests: [
      test('Hovered links and buttons change colour', js`await _at(800, d => {
  const a = _q(d, 'a'), b = _q(d, '.btn');
  let undo = _state(a, 'hover');
  const ac = _css(a, 'color'); undo();
  assertEqual(ac, _rgb(d, '#1e3a8a'), 'Link colour on hover');
  undo = _state(b, 'hover');
  const bc = _css(b, 'background-color'); undo();
  assertEqual(bc, _rgb(d, '#1e40af'), 'Button background on hover');
});`),
      test('Focused links and buttons show a 3px outline', js`await _at(800, d => {
  for (const sel of ['a', '.btn']) {
    const el = _q(d, sel);
    const undo = _state(el, 'focus', 'focus-visible');
    const style = _css(el, 'outline-style'), width = _px(el, 'outline-width'), color = _css(el, 'outline-color'), offset = _px(el, 'outline-offset');
    undo();
    assert(style === 'solid' && width === 3, sel + ' on keyboard focus: outline should be 3px solid, got ' + width + 'px ' + style);
    assertEqual(color, _rgb(d, '#f59e0b'), sel + ' outline colour');
    assertEqual(offset, 2, sel + ' outline-offset (px)');
  }
});`),
      test('No rule removes the focus outline', js`const bad = _rules(document).filter(r => r.rule.style.getPropertyValue('outline-style') === 'none' || /^0(px)?$/.test(r.rule.style.getPropertyValue('outline-width')));
assert(!bad.length, 'Delete the rule that removes outlines: ' + (bad[0] && bad[0].selector));`),
    ],
    hints: [
      'Selectors with a state: `a:hover { … }`, `.btn:focus-visible { … }`.',
      'Press Tab in the Preview to see your focus style, then hover with the mouse.',
    ],
  }),

  question(L, {
    n: 23, title: 'Borders, rounded corners and shadows', slug: 'borders-shadows', topic: 'decoration',
    summary: 'Style a card with a border, border-radius and a soft box-shadow, and make a round avatar.',
    question: 'Turn this plain block into a neat profile card.',
    details: [
      '`.card`: `border: 1px solid #e5e7eb`, `border-radius: 12px` and a soft shadow such as `box-shadow: 0 2px 8px rgb(0 0 0 / 0.08)` (x offset, y offset, blur, colour).',
      '`.avatar`: a 64px circle: `width: 64px; height: 64px; border-radius: 50%; object-fit: cover`. `50%` of each side makes a circle from a square.',
      'Keep shadows subtle: a light border plus a small shadow looks cleaner than a big dark one.',
    ],
    html: `<article class="card">
  <img class="avatar" src="${PORTRAIT}" alt="Lina Bekele smiling" width="64" height="64">
  <h2>Lina Bekele</h2>
  <p>Product designer in Addis Ababa.</p>
</article>`,
    css: {
      starter: BASE + `

body {
  background: #f3f4f6;
}

.card {
  background: white;
  padding: 1.5rem;
  max-width: 20rem;
}`,
      solution: BASE + `

body {
  background: #f3f4f6;
}

.card {
  background: white;
  padding: 1.5rem;
  max-width: 20rem;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.08);
}

.avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  object-fit: cover;
}`,
    },
    tests: [
      test('The card has a 1px #e5e7eb border', js`await _at(800, d => {
  const c = _q(d, '.card');
  assert(_px(c, 'border-top-width') === 1 && _css(c, 'border-top-style') === 'solid', 'Give .card border: 1px solid #e5e7eb');
  assertEqual(_css(c, 'border-top-color'), _rgb(d, '#e5e7eb'), 'Border colour');
});`),
      test('The card has 12px corners and a shadow', js`await _at(800, d => {
  const c = _q(d, '.card');
  assertEqual(_css(c, 'border-top-left-radius'), '12px', 'Corner radius');
  assert(_css(c, 'box-shadow') !== 'none', 'Give .card a box-shadow');
});`),
      test('The avatar is a 64px circle', js`await _at(800, d => {
  const a = _q(d, '.avatar'), r = _r(a);
  assert(Math.round(r.width) === 64 && Math.round(r.height) === 64, 'The avatar should be 64 × 64px, got ' + Math.round(r.width) + ' × ' + Math.round(r.height));
  assertEqual(_css(a, 'border-top-left-radius'), '50%', 'Avatar border-radius');
});`),
    ],
    hints: [
      '`box-shadow: 0 2px 8px rgb(0 0 0 / 0.08)`: no sideways offset, 2px down, 8px blur, black at 8% opacity.',
      '`object-fit: cover` crops an image to fill its box instead of stretching it.',
    ],
  }),

  question(L, {
    n: 24, title: 'Style lists', slug: 'list-styles', topic: 'lists',
    summary: 'Reset a navigation list, change numbering style and colour list markers with ::marker.',
    question: 'Style the three lists on this page, keeping them real lists.',
    details: [
      'The navigation is a list of links, which is right: keep the `<ul>`, but remove its bullets and spacing: `.nav-list { list-style: none; margin: 0; padding: 0; }`.',
      'Number the `.steps` list with Roman numerals: `list-style-type: upper-roman`.',
      'Colour the bullets of the `.checks` list green without changing the text: `.checks li::marker { color: #16a34a; }`.',
    ],
    html: `<nav aria-label="Main">
  <ul class="nav-list">
    <li><a href="#home">Home</a></li>
    <li><a href="#blog">Blog</a></li>
    <li><a href="#about">About</a></li>
  </ul>
</nav>
<h2>How to join</h2>
<ol class="steps">
  <li>Create an account.</li>
  <li>Pick your interests.</li>
  <li>Say hello.</li>
</ol>
<h2>What you get</h2>
<ul class="checks">
  <li>A weekly newsletter</li>
  <li>Early access to events</li>
  <li>Member discounts</li>
</ul>`,
    css: {
      starter: BASE,
      solution: BASE + `

.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.steps {
  list-style-type: upper-roman;
}

.checks li::marker {
  color: #16a34a;
}`,
    },
    tests: [
      test('The nav list has no bullets or spacing', js`await _at(800, d => {
  const ul = _q(d, '.nav-list');
  assertEqual(_css(ul, 'list-style-type'), 'none', '.nav-list list-style-type');
  assert(_px(ul, 'padding-left') === 0 && _px(ul, 'margin-top') === 0 && _px(ul, 'margin-bottom') === 0, 'Set the nav list margin and padding to 0');
});`),
      test('The steps use Roman numerals', js`await _at(800, d => assertEqual(_css(_q(d, '.steps'), 'list-style-type'), 'upper-roman', '.steps list-style-type'));`),
      test('The check bullets are green, the text is not', js`await _at(800, d => {
  const li = _q(d, '.checks li');
  assertEqual(_css(li, 'color', '::marker'), _rgb(d, '#16a34a'), 'The ::marker colour');
  assert(_css(li, 'color') !== _rgb(d, '#16a34a'), 'Only the marker should be green, not the text');
});`),
      test('The lists are still lists', js`assert(document.querySelector('nav ul.nav-list > li > a'), 'Keep the nav as <ul> → <li> → <a>');
assert(document.querySelectorAll('ol.steps > li').length === 3 && document.querySelectorAll('ul.checks > li').length === 3, 'Keep the steps and checks as lists');`),
    ],
    hints: [
      '`list-style: none` is the shorthand that removes the markers.',
      '`::marker` is a pseudo-element: the bullet or number of a list item.',
    ],
  }),

  question(L, {
    n: 25, title: 'Mini project: a profile card', slug: 'profile-card', topic: 'project',
    summary: 'Put the Easy level together: semantic markup, an accessible image, a link list and a centred, styled card.',
    question: 'Build a profile card page from scratch, using what you learned in this level.',
    details: [
      'Markup: an `<article class="profile">` holding an `<img class="profile__photo">` with useful alt text, an `<h1>` `Sara Tesfaye`, a `<p class="profile__role">` `Front-end developer`, and a `<ul class="profile__links">` of three links: `Portfolio` → `https://example.com`, `GitHub` → `https://github.com`, `Email` → `mailto:sara@example.com`.',
      'The card: `max-width: 22rem`, centred with automatic side margins, padding of at least 1rem, rounded corners of at least 8px.',
      'The photo: a 96px circle.',
      'The link list: no bullets, no left padding.',
      'At 360px wide nothing may stick out sideways.',
    ],
    widths: true,
    minutes: 20,
    html: {
      starter: `<!-- Build the profile card here -->`,
      solution: `<article class="profile">
  <img class="profile__photo" src="${PORTRAIT}" alt="Sara Tesfaye in front of a bookshelf" width="96" height="96">
  <h1>Sara Tesfaye</h1>
  <p class="profile__role">Front-end developer</p>
  <ul class="profile__links">
    <li><a href="https://example.com">Portfolio</a></li>
    <li><a href="https://github.com">GitHub</a></li>
    <li><a href="mailto:sara@example.com">Email</a></li>
  </ul>
</article>`,
    },
    css: {
      starter: `*,
*::before,
*::after {
  box-sizing: border-box;
}

` + BASE + `

body {
  background: #f3f4f6;
}`,
      solution: `*,
*::before,
*::after {
  box-sizing: border-box;
}

` + BASE + `

body {
  background: #f3f4f6;
}

.profile {
  max-width: 22rem;
  margin-inline: auto;
  padding: 1.5rem;
  background: white;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  text-align: center;
}

.profile__photo {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  object-fit: cover;
}

.profile h1 {
  margin: 0.5rem 0 0;
  font-size: 1.5rem;
}

.profile__role {
  margin-top: 0.25rem;
  color: #4b5563;
}

.profile__links {
  list-style: none;
  padding: 0;
  display: flex;
  justify-content: center;
  gap: 1rem;
}`,
    },
    tests: [
      test('The card has a photo, a name and a role', js`const card = document.querySelector('article.profile');
assert(card, 'Add <article class="profile">');
const img = card.querySelector('img.profile__photo');
assert(img, 'Add <img class="profile__photo"> inside the card');
assert((img.getAttribute('alt') || '').trim().length >= 5, 'Give the photo useful alt text');
const h1 = card.querySelector('h1');
assert(h1 && h1.textContent.trim() === 'Sara Tesfaye', 'Add <h1>Sara Tesfaye</h1>');
const role = card.querySelector('p.profile__role');
assert(role && role.textContent.trim() === 'Front-end developer', 'Add <p class="profile__role">Front-end developer</p>');`),
      test('The links are a list of three', js`const links = Array.from(document.querySelectorAll('ul.profile__links > li > a'));
assertEqual(links.map(a => [a.textContent.trim(), a.getAttribute('href')]), [['Portfolio', 'https://example.com'], ['GitHub', 'https://github.com'], ['Email', 'mailto:sara@example.com']], 'The links (text, href)');`),
      test('The card is 22rem at most, centred and rounded', js`await _at(1000, d => {
  const c = _q(d, '.profile'), r = _r(c), vw = d.documentElement.clientWidth;
  assert(r.width <= 353, 'The card is ' + Math.round(r.width) + 'px wide: give it max-width: 22rem');
  _near(r.left, vw - r.right, 1, 'Space left and right of the card (px)');
  assert(_px(c, 'padding-left') >= 16, 'Give the card at least 1rem of padding');
  assert(_px(c, 'border-top-left-radius') >= 8, 'Round the card corners (8px or more)');
});`),
      test('The photo is a 96px circle', js`await _at(1000, d => {
  const img = _q(d, '.profile__photo'), r = _r(img);
  assert(Math.round(r.width) === 96 && Math.round(r.height) === 96, 'The photo should be 96 × 96px, got ' + Math.round(r.width) + ' × ' + Math.round(r.height));
  assertEqual(_css(img, 'border-top-left-radius'), '50%', 'Photo border-radius');
});`),
      test('No bullets, and no sideways scroll on a phone', js`await _at(360, d => {
  const ul = _q(d, '.profile__links');
  assertEqual(_css(ul, 'list-style-type'), 'none', 'Link list bullets');
  assertEqual(_px(ul, 'padding-left'), 0, 'Link list left padding (px)');
  _noScroll(d);
});`),
    ],
    hints: [
      'Start with the markup and check it in the Preview before writing any CSS.',
      'Reuse what you wrote earlier: border-box (question 15), centring (18), a round image (23) and a list reset (24).',
    ],
  }),
];
