/** Advanced questions 1–13: modern layout and the modern cascade, user preferences, native interactive HTML. */
import { js, question, test, type HtmlExercise } from './build';
import { BANNER, PHOTO } from './assets';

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
const VH = `

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}`;

export const advancedPart1: HtmlExercise[] = [
  question(L, {
    n: 1, title: 'Page layout with grid-template-areas', slug: 'grid-areas', topic: 'grid',
    summary: 'Name grid areas to build a header / nav / main / aside / footer layout that stacks on phones.',
    question: 'Build the classic page layout with named grid areas: stacked on phones, three columns from 900px.',
    details: [
      'On phones, keep the normal flow: the five parts stack in source order (header, nav, main, aside, footer).',
      'From `@media (min-width: 900px)`, make `.page` a grid with `grid-template-columns: 12rem 1fr 14rem`, `gap: 1rem` and these areas:',
      '`"header header header" "nav main aside" "footer footer footer"`. Give each part its area: `.page__header { grid-area: header; }` and so on.',
      'The areas draw the layout as text in your CSS. Keep the HTML in a logical reading order: screen readers and keyboard users follow the source, not the grid.',
    ],
    example: '.page {\n  grid-template-areas:\n    "header header header"\n    "nav    main   aside"\n    "footer footer footer";\n}',
    widths: true,
    html: `<div class="page">
  <header class="page__header">Daily Planet</header>
  <nav class="page__nav" aria-label="Sections">World · Science · Culture</nav>
  <main class="page__main"><h1>Comet visible tonight</h1><p>Look north-west an hour after sunset.</p></main>
  <aside class="page__aside">Weather: clear skies</aside>
  <footer class="page__footer">© 2027 Daily Planet</footer>
</div>`,
    css: both(`

.page > * {
  padding: 1rem;
  border-radius: 8px;
  background: #f1f5f9;
}

.page > * + * {
  margin-top: 1rem;
}`, `

@media (min-width: 900px) {
  .page {
    display: grid;
    grid-template-columns: 12rem 1fr 14rem;
    grid-template-areas:
      "header header header"
      "nav    main   aside"
      "footer footer footer";
    gap: 1rem;
  }

  .page > * + * {
    margin-top: 0;
  }

  .page__header { grid-area: header; }
  .page__nav { grid-area: nav; }
  .page__main { grid-area: main; }
  .page__aside { grid-area: aside; }
  .page__footer { grid-area: footer; }
}`),
    tests: [
      test('At 1000px: header and footer span, three columns between', js`await _at(1000, d => {
  const page = _r(_q(d, '.page'));
  const [h, n, m, a, f] = ['header', 'nav', 'main', 'aside', 'footer'].map(p => _r(_q(d, '.page__' + p)));
  _near(h.width, page.width, 1, 'Header width (px)');
  _near(f.width, page.width, 1, 'Footer width (px)');
  assert(Math.abs(n.top - m.top) < 1 && Math.abs(m.top - a.top) < 1, 'Nav, main and aside should share one row');
  assert(n.right <= m.left && m.right <= a.left, 'The order across should be nav, main, aside');
  _near(n.width, 192, 1, 'Nav column: 12rem (px)');
  _near(a.width, 224, 1, 'Aside column: 14rem (px)');
  assert(f.top >= m.bottom, 'The footer goes below the middle row');
});`),
      test('The grid uses named areas', js`await _at(1000, d => {
  const v = _css(_q(d, '.page'), 'grid-template-areas');
  assert(/header/.test(v) && /aside/.test(v), 'Use grid-template-areas on .page, got ' + v);
  assertEqual(_css(_q(d, '.page__main'), 'grid-area').split('/')[0].trim(), 'main', 'grid-area of .page__main');
});`),
      test('On a phone the parts stack in source order', js`await _at(360, d => {
  const rs = ['header', 'nav', 'main', 'aside', 'footer'].map(p => _r(_q(d, '.page__' + p)));
  for (let i = 1; i < rs.length; i++) assert(rs[i].top >= rs[i - 1].bottom - 1, 'At 360px each part should sit below the previous one');
  const w = _r(_q(d, '.page')).width;
  rs.forEach(r => _near(r.width, w, 1, 'Full width at 360px (px)'));
  _noScroll(d);
});`),
    ],
    hints: [
      'Each string in `grid-template-areas` is one row; repeating a name makes that area span.',
      'Inside the grid, `gap` replaces the margins between the parts: reset the `margin-top`.',
    ],
  }),

  question(L, {
    n: 2, title: 'Align card contents with subgrid', slug: 'subgrid', topic: 'grid',
    summary: 'Use grid-template-rows: subgrid so titles, text and links line up across cards of different lengths.',
    question: 'The cards have titles and texts of different lengths, so their parts don\'t line up. Make them line up with subgrid.',
    details: [
      '`.cards` is a grid (one column on phones, three from 800px; already done).',
      'Make each `.card` span three rows of that grid and use them for its own children: `display: grid; grid-row: span 3; grid-template-rows: subgrid; gap: 0.5rem;`.',
      'Now every title sits in row 1, every text in row 2 and every link in row 3, and each row is as tall as its tallest card, so the texts start at the same height and the links line up.',
      'Before subgrid, this needed fixed heights or JavaScript.',
    ],
    widths: true,
    html: `<section class="cards">
  <article class="card">
    <h2>Notes</h2>
    <p>Write things down.</p>
    <a href="#notes">Open notes</a>
  </article>
  <article class="card">
    <h2>Calendar and reminders for the whole family</h2>
    <p>Plan the week together, share events and get a reminder before anything important.</p>
    <a href="#calendar">Open calendar</a>
  </article>
  <article class="card">
    <h2>Files</h2>
    <p>Keep documents in one place and find them by name, date or type, on any device.</p>
    <a href="#files">Open files</a>
  </article>
</section>`,
    css: both(`

.cards {
  display: grid;
  gap: 1rem;
}

@media (min-width: 800px) {
  .cards {
    grid-template-columns: repeat(3, 1fr);
  }
}

.card {
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.card h2,
.card p {
  margin: 0;
}

.card h2 {
  font-size: 1.125rem;
}`, `

.card {
  display: grid;
  grid-row: span 3;
  grid-template-rows: subgrid;
  gap: 0.5rem;
}`),
    tests: [
      test('Texts start at the same height in every card', js`await _at(1000, d => {
  const ps = _qa(d, '.card p').map(p => _r(p).top);
  ps.forEach(t => _near(t, ps[0], 1, 'Top of each card\'s text (px)'));
});`),
      test('The links line up across the cards', js`await _at(1000, d => {
  const as = _qa(d, '.card a').map(a => _r(a).top);
  as.forEach(t => _near(t, as[0], 1, 'Top of each card\'s link (px)'));
});`),
      test('Each card uses subgrid rows', js`assert(_rules(document).some(r => /subgrid/.test(r.rule.style.getPropertyValue('grid-template-rows'))), 'Give .card grid-template-rows: subgrid');
await _at(360, d => _noScroll(d));`),
    ],
    hints: [
      'The card must span as many rows as it has children (3), or the subgrid has nowhere to put them.',
      'The card\'s `gap` overrides the parent\'s row gap inside the card.',
    ],
  }),

  question(L, {
    n: 3, title: 'Container queries', slug: 'container-queries', topic: 'responsive',
    summary: 'Make a card change layout based on the space it has, not the screen width, with container queries.',
    question: 'The same card appears in the wide main column and the narrow sidebar. Make it horizontal only where it has room.',
    details: [
      'Make the two columns containers: `.main-col, .side-col { container-type: inline-size; }`.',
      'By default the card stacks (image on top). Add `@container (min-width: 30rem) { .card { display: grid; grid-template-columns: 10rem 1fr; gap: 1rem; align-items: start; } }`.',
      'At a 1000px screen the card in the main column is horizontal and the one in the sidebar is stacked, on the same page at the same time. A media query can\'t do that: it only knows the screen width.',
    ],
    widths: true,
    html: `<div class="layout">
  <section class="main-col">
    <article class="card">
      <img src="${PHOTO}" alt="Bowls of soup on a table" width="400" height="300">
      <div><h2>Soup of the week</h2><p>Roasted tomato with basil and a slice of sourdough.</p></div>
    </article>
  </section>
  <aside class="side-col">
    <article class="card">
      <img src="${BANNER}" alt="Hills by a lake" width="400" height="200">
      <div><h2>Weekend walk</h2><p>Join us at the lake on Saturday.</p></div>
    </article>
  </aside>
</div>`,
    css: both(`

.layout {
  display: grid;
  gap: 1.5rem;
}

@media (min-width: 800px) {
  .layout {
    grid-template-columns: 1fr 16rem;
  }
}

.card {
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.card img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 6px;
}

.card h2 {
  margin: 0.5rem 0 0.25rem;
  font-size: 1.125rem;
}`, `

.main-col,
.side-col {
  container-type: inline-size;
}

@container (min-width: 30rem) {
  .card {
    display: grid;
    grid-template-columns: 10rem 1fr;
    gap: 1rem;
    align-items: start;
  }
}`),
    tests: [
      test('At 1000px the main card is horizontal', js`await _at(1000, d => {
  const card = _q(d, '.main-col .card'), img = _r(_q(card, 'img')), body = _r(_q(card, 'div'));
  assert(img.right <= body.left + 1 && Math.abs(img.top - body.top) < 20, 'In the wide column the image should sit to the left of the text');
  _near(img.width, 160, 1, 'Image column: 10rem (px)');
});`),
      test('At 1000px the sidebar card stays stacked', js`await _at(1000, d => {
  const card = _q(d, '.side-col .card'), img = _r(_q(card, 'img')), body = _r(_q(card, 'div'));
  assert(body.top >= img.bottom - 1, 'In the narrow sidebar the image should be above the text');
});`),
      test('The columns are inline-size containers', js`await _at(1000, d => {
  ['.main-col', '.side-col'].forEach(s => assertEqual(_css(_q(d, s), 'container-type'), 'inline-size', s + ' container-type'));
});
assert(/@container/.test(_cssText()), 'Use an @container query');`),
      test('On a phone both cards stack', js`await _at(360, d => {
  _qa(d, '.card').forEach(c => assert(_r(_q(c, 'div')).top >= _r(_q(c, 'img')).bottom - 1, 'At 360px every card should be stacked'));
  _noScroll(d);
});`),
    ],
    hints: [
      'A container query looks at the nearest ancestor with `container-type`, so the card itself must not be the container.',
      '`inline-size` means the width (in horizontal writing).',
    ],
  }),

  question(L, {
    n: 4, title: 'Fluid type with clamp()', slug: 'fluid-type', topic: 'typography',
    summary: 'Scale headings smoothly between a minimum and a maximum size with clamp(), in a way that still respects zoom.',
    question: 'Make the heading grow smoothly with the screen: 1.75rem on phones up to 3rem on big screens.',
    details: [
      '`h1 { font-size: clamp(1.75rem, 1rem + 3vw, 3rem); }`: never below 1.75rem, never above 3rem, and in between it grows with the screen width.',
      'Mix `rem` into the middle value (`1rem + 3vw`). With `vw` alone, the text wouldn\'t grow when someone zooms or raises their font size, an accessibility failure (WCAG 1.4.4).',
      'Do the same for `.lead`: `clamp(1.125rem, 1rem + 0.5vw, 1.375rem)`.',
    ],
    widths: true,
    html: `<header>
  <h1>Learn to code in your browser</h1>
  <p class="lead">Short lessons, real exercises, and no setup.</p>
</header>`,
    css: {
      starter: BASE + `

h1 {
  font-size: 3rem;
  line-height: 1.1;
}

.lead {
  font-size: 1.375rem;
}`,
      solution: BASE + `

h1 {
  font-size: clamp(1.75rem, 1rem + 3vw, 3rem);
  line-height: 1.1;
}

.lead {
  font-size: clamp(1.125rem, 1rem + 0.5vw, 1.375rem);
}`,
    },
    tests: [
      test('The heading is 1.75rem on a phone and 3rem on a big screen', js`await _at(360, d => _near(_px(_q(d, 'h1'), 'font-size'), 28, 0.3, 'h1 at 360px (px)'));
await _at(1400, d => _near(_px(_q(d, 'h1'), 'font-size'), 48, 0.3, 'h1 at 1400px (px)'));`),
      test('In between, the heading grows with the screen', js`const s = await _at(800, d => _px(_q(d, 'h1'), 'font-size'));
assert(s > 30 && s < 46, 'At 800px the h1 should be between the two limits (it\'s ' + s + 'px): use a vw value in the middle of clamp()');`),
      test('The heading still grows with the reader\'s font size', js`await _at(800, d => {
  const h = _q(d, 'h1'), before = _px(h, 'font-size');
  d.documentElement.style.fontSize = '20px';
  const after = _px(h, 'font-size');
  d.documentElement.style.fontSize = '';
  assert(after > before + 1, 'With a bigger root font size the h1 should grow: add rem to the middle value (1rem + 3vw)');
});`),
      test('The lead text is fluid between 1.125rem and 1.375rem', js`await _at(360, d => _near(_px(_q(d, '.lead'), 'font-size'), 18, 0.3, '.lead at 360px (px)'));
await _at(1400, d => _near(_px(_q(d, '.lead'), 'font-size'), 22, 0.3, '.lead at 1400px (px)'));`),
    ],
    hints: [
      '`clamp(MIN, PREFERRED, MAX)`: the preferred value is used while it stays between the limits.',
      'At 800px, `1rem + 3vw` is 16 + 24 = 40px.',
    ],
  }),

  question(L, {
    n: 5, title: 'Style parents with :has()', slug: 'has-selector', topic: 'selectors',
    summary: 'Use :has() to style an element based on what it contains: a selected radio card, a required field\'s label.',
    question: 'Highlight the selected plan and mark required fields, using :has() instead of extra classes.',
    details: [
      'The plan whose radio is checked gets `border-color: #4f46e5` and `background-color: #eef2ff`: `.option:has(input:checked)`.',
      'Labels of fields that contain a required input get ` *` after them: `.field:has(input:required) label::after { content: " *"; }`.',
      '`:has()` is the "parent selector" CSS lacked for 25 years: it matches an element if something inside it (or after it) matches. It updates live as the radio changes, with no JavaScript.',
    ],
    html: `<form action="#">
  <fieldset class="options">
    <legend>Plan</legend>
    <label class="option"><input type="radio" name="plan" value="monthly"> Monthly</label>
    <label class="option"><input type="radio" name="plan" value="yearly" checked> Yearly (save 20%)</label>
  </fieldset>
  <div class="field">
    <label for="card-name">Name on card</label>
    <input id="card-name" name="card-name" required>
  </div>
  <div class="field">
    <label for="coupon">Coupon</label>
    <input id="coupon" name="coupon">
  </div>
</form>`,
    css: both(`

.options {
  display: grid;
  gap: 0.5rem;
  max-width: 22rem;
  border: 0;
  padding: 0;
}

.option {
  display: flex;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border: 2px solid #e5e7eb;
  border-radius: 8px;
  cursor: pointer;
}

.field {
  display: grid;
  gap: 0.25rem;
  max-width: 22rem;
  margin-top: 1rem;
}

input:not([type]) {
  font: inherit;
  padding: 0.4rem;
}`, `

.option:has(input:checked) {
  border-color: #4f46e5;
  background-color: #eef2ff;
}

.field:has(input:required) label::after {
  content: " *";
}`),
    tests: [
      test('The checked plan is highlighted', js`await _at(800, d => {
  const [m, y] = _qa(d, '.option');
  assertEqual(_css(y, 'border-top-color'), _rgb(d, '#4f46e5'), 'Border of the checked option');
  assertEqual(_css(y, 'background-color'), _rgb(d, '#eef2ff'), 'Background of the checked option');
  assert(_css(m, 'border-top-color') !== _rgb(d, '#4f46e5'), 'Only the checked option is highlighted');
});`),
      test('The highlight follows the selection', js`await _at(800, d => {
  const [m, y] = _qa(d, '.option');
  _q(m, 'input').checked = true;
  _settle(d);
  try {
    assertEqual(_css(m, 'border-top-color'), _rgb(d, '#4f46e5'), 'After choosing Monthly, its border');
    assert(_css(y, 'border-top-color') !== _rgb(d, '#4f46e5'), 'After choosing Monthly, Yearly is no longer highlighted');
  } finally { _q(y, 'input').checked = true; _settle(d); }
});`),
      test('Only required fields get an asterisk', js`await _at(800, d => {
  const [req, opt] = _qa(d, '.field label');
  assert(/\*/.test(_css(req, 'content', '::after')), 'The "Name on card" label should end with " *"');
  assert(!/\*/.test(_css(opt, 'content', '::after')), 'The optional Coupon label gets no asterisk');
});`),
      test('No classes were added for the state', js`assert(!document.querySelector('.option[class~="selected"], .option[class~="active"], .field[class~="required"]'), 'Use :has() instead of state classes');`),
    ],
    hints: [
      '`.option:has(input:checked)` = "an .option that contains a checked input".',
      '`:has()` takes any selector, including pseudo-classes like `:required`, `:invalid` or `:focus-visible`.',
    ],
  }),

  question(L, {
    n: 6, title: 'Cascade layers', slug: 'cascade-layers', topic: 'cascade',
    summary: 'Organise CSS into @layer reset, base, components and utilities, so layer order beats specificity.',
    question: 'The `.mt-0` utility can\'t beat `.card h2`. Put the styles in cascade layers, so utilities always win.',
    details: [
      'Declare the order once at the top: `@layer reset, base, components, utilities;`. Later layers win over earlier ones, **whatever the specificity**.',
      'Wrap the rules: the `*` margin reset in `@layer reset { … }`, the body styles in `base`, the `.card` rules in `components`, and `.mt-0` in `utilities`.',
      'Every rule should be in a layer. Unlayered styles beat all layers, which is useful for overrides but surprising if it happens by accident.',
      'The first card\'s heading (with `.mt-0`) then has no top margin; the second keeps `1.5rem`. No `!important`.',
    ],
    example: '@layer reset, base, components, utilities;\n\n@layer components {\n  .card h2 { … }\n}',
    html: `<article class="card">
  <h2 class="mt-0">Flush heading</h2>
  <p>This heading sits at the top of the card.</p>
</article>
<article class="card">
  <h2>Normal heading</h2>
  <p>This one keeps its space.</p>
</article>`,
    css: {
      starter: `* {
  margin: 0;
}

body {
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  padding: 1.5rem;
  color: #1f2937;
}

.card {
  padding: 0 1rem 1rem;
  margin-bottom: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.card h2 {
  margin-top: 1.5rem;
  margin-bottom: 0.5rem;
}

.mt-0 {
  margin-top: 0;
}`,
      solution: `@layer reset, base, components, utilities;

@layer reset {
  * {
    margin: 0;
  }
}

@layer base {
  body {
    font-family: system-ui, sans-serif;
    line-height: 1.5;
    padding: 1.5rem;
    color: #1f2937;
  }
}

@layer components {
  .card {
    padding: 0 1rem 1rem;
    margin-bottom: 1rem;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
  }

  .card h2 {
    margin-top: 1.5rem;
    margin-bottom: 0.5rem;
  }
}

@layer utilities {
  .mt-0 {
    margin-top: 0;
  }
}`,
    },
    tests: [
      test('The utility wins: the first heading has no top margin', js`await _at(800, d => {
  const [a, b] = _qa(d, '.card h2');
  assertEqual(_px(a, 'margin-top'), 0, 'margin-top of the heading with .mt-0 (px)');
  assertEqual(_px(b, 'margin-top'), 24, 'margin-top of the other heading (px)');
});`),
      test('The layer order is declared up front', js`const css = _cssText().trim();
const m = css.match(/^@layer\s+([^;{]+);/);
assert(m, 'Start styles.css with @layer reset, base, components, utilities;');
assertEqual(m[1].split(',').map(s => s.trim()), ['reset', 'base', 'components', 'utilities'], 'Layer order');`),
      test('Every rule is inside a layer', js`const loose = _rules(document).filter(r => !r.at.some(a => /^LayerBlock/.test(a)));
assert(!loose.length, 'Put every rule in a layer: ' + (loose[0] && loose[0].selector) + ' is not in one');
assert(!/!\s*important/i.test(_cssText()), 'No !important');`),
    ],
    hints: [
      'Inside a layer, specificity works as usual; between layers, only the order counts.',
      'You can add to a layer in several places: `@layer components { … }` twice is fine.',
    ],
  }),

  question(L, {
    n: 7, title: 'Logical properties for any language', slug: 'logical-properties', topic: 'i18n',
    summary: 'Use inline/block logical properties so a component mirrors itself in right-to-left languages.',
    question: 'This note component is built with left/right properties, so it breaks in Arabic. Rebuild it with logical properties.',
    details: [
      '"Inline" is the direction text runs (left→right in English, right→left in Arabic); "block" is the direction lines stack. `start` and `end` follow the text direction.',
      '`.note`: replace `padding-left` with `padding-inline-start: 2.75rem`.',
      '`.note__icon`: replace `left` with `inset-inline-start: 0.75rem` (and `top` with `inset-block-start: 0.75rem`).',
      '`.note__tag`: replace `margin-right` with `margin-inline-end: 0.5rem`, and `text-align: left` on `.note` with `text-align: start`.',
      'The second note has `dir="rtl"`: when you\'re done, its icon and padding are on the right with no extra CSS.',
    ],
    html: `<aside class="note">
  <span class="note__icon" aria-hidden="true">i</span>
  <span class="note__tag">Tip</span> Save your work often.
</aside>
<aside class="note" dir="rtl" lang="ar">
  <span class="note__icon" aria-hidden="true">i</span>
  <span class="note__tag">نصيحة</span> احفظ عملك باستمرار.
</aside>`,
    css: {
      starter: BASE + `

.note {
  position: relative;
  max-width: 24rem;
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  padding-left: 2.75rem;
  text-align: left;
  background: #f0f9ff;
  border-radius: 8px;
}

.note__icon {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  width: 1.5rem;
  height: 1.5rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #0369a1;
  color: white;
  font-weight: 700;
}

.note__tag {
  margin-right: 0.5rem;
  font-weight: 700;
}`,
      solution: BASE + `

.note {
  position: relative;
  max-width: 24rem;
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  padding-inline-start: 2.75rem;
  text-align: start;
  background: #f0f9ff;
  border-radius: 8px;
}

.note__icon {
  position: absolute;
  inset-block-start: 0.75rem;
  inset-inline-start: 0.75rem;
  width: 1.5rem;
  height: 1.5rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #0369a1;
  color: white;
  font-weight: 700;
}

.note__tag {
  margin-inline-end: 0.5rem;
  font-weight: 700;
}`,
    },
    tests: [
      test('In the RTL note the icon sits on the right', js`await _at(800, d => {
  const n = _q(d, '.note[dir="rtl"]'), icon = _r(_q(n, '.note__icon')), r = _r(n);
  _near(r.right - icon.right, 12, 1, 'Icon distance from the right edge of the RTL note (px)');
});`),
      test('The padding follows the text direction', js`await _at(800, d => {
  const [ltr, rtl] = _qa(d, '.note');
  _near(_px(ltr, 'padding-left'), 44, 0.5, 'LTR note: padding on the left (px)');
  _near(_px(rtl, 'padding-right'), 44, 0.5, 'RTL note: padding on the right (px)');
  _near(_px(rtl, 'padding-left'), 16, 0.5, 'RTL note: normal padding on the left (px)');
  _near(_px(_q(rtl, '.note__tag'), 'margin-left'), 8, 0.5, 'RTL tag: space on its end side (left) (px)');
});`),
      test('No physical left/right properties are left', js`const text = _cssText();
assert(!/(^|[;{\s])(padding-left|padding-right|margin-left|margin-right|left|right)\s*:/m.test(text), 'Replace left/right properties with logical ones (inline-start / inline-end)');
assert(!/text-align\s*:\s*left/.test(text), 'Use text-align: start');`),
    ],
    hints: [
      '`padding: 0.75rem 1rem` is fine: the same on both sides. Only the one-sided properties need changing.',
      '`inset-inline-start` is the logical `left` (in LTR) for positioned elements.',
    ],
  }),

  question(L, {
    n: 8, title: 'Dark mode with custom properties', slug: 'dark-mode', topic: 'theming',
    summary: 'Build light and dark themes from custom properties, follow the OS with prefers-color-scheme, and allow a manual override.',
    question: 'Give this page a dark theme that follows the reader\'s system setting, plus a manual dark switch.',
    details: [
      'In `:root`, define the light theme: `--bg: #ffffff; --text: #111827; --surface: #f3f4f6; --link: #1d4ed8;` and `color-scheme: light dark` (dark scrollbars and form controls in dark mode).',
      'Use the variables: `body` gets `background-color: var(--bg)` and `color: var(--text)`, `.card` gets `var(--surface)`, links get `var(--link)`.',
      'In `@media (prefers-color-scheme: dark)`, override them: `--bg: #0f172a; --text: #e5e7eb; --surface: #1e293b; --link: #93c5fd;`.',
      'A site switch would set `<html data-theme="dark">`: apply the same dark values for `:root[data-theme="dark"]`, even when the system is light.',
      'Check contrast in both themes: pure white on pure black is harsh, so use soft dark blues and light greys.',
    ],
    html: `<main>
  <h1>Night reading</h1>
  <article class="card">
    <p>Dark themes are easier on the eyes at night. <a href="#more">Read more</a></p>
  </article>
</main>`,
    css: {
      starter: BASE + `

body {
  background-color: #ffffff;
  color: #111827;
}

.card {
  padding: 1rem;
  border-radius: 8px;
  background-color: #f3f4f6;
}

a {
  color: #1d4ed8;
}`,
      solution: `:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --text: #111827;
  --surface: #f3f4f6;
  --link: #1d4ed8;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f172a;
    --text: #e5e7eb;
    --surface: #1e293b;
    --link: #93c5fd;
  }
}

:root[data-theme="dark"] {
  --bg: #0f172a;
  --text: #e5e7eb;
  --surface: #1e293b;
  --link: #93c5fd;
}

` + BASE + `

body {
  background-color: var(--bg);
  color: var(--text);
}

.card {
  padding: 1rem;
  border-radius: 8px;
  background-color: var(--surface);
}

a {
  color: var(--link);
}`,
    },
    tests: [
      test('The light theme uses the light colours', js`await _at(800, d => {
  assertEqual(_css(d.body, 'background-color'), _rgb(d, '#ffffff'), 'Light background');
  assertEqual(_css(d.body, 'color'), _rgb(d, '#111827'), 'Light text');
  assert(/light/.test(_css(d.documentElement, 'color-scheme')) && /dark/.test(_css(d.documentElement, 'color-scheme')), 'Set color-scheme: light dark on :root');
});`),
      test('A dark system setting switches to the dark colours', js`const r = await _at(800, d => ({
  bg: _css(d.body, 'background-color'), text: _css(d.body, 'color'), card: _css(_q(d, '.card'), 'background-color'), link: _css(_q(d, 'a'), 'color'),
  want: [_rgb(d, '#0f172a'), _rgb(d, '#e5e7eb'), _rgb(d, '#1e293b'), _rgb(d, '#93c5fd')],
}), { dark: true });
assertEqual([r.bg, r.text, r.card, r.link], r.want, 'Dark theme colours (background, text, card, link)');
assert(_contrast(r.text, r.bg) >= 4.5 && _contrast(r.link, r.card) >= 4.5, 'Text and links need 4.5:1 contrast in the dark theme');`),
      test('data-theme="dark" forces the dark theme', js`await _at(800, d => {
  d.documentElement.setAttribute('data-theme', 'dark');
  try {
    assertEqual(_css(d.body, 'background-color'), _rgb(d, '#0f172a'), 'Background with data-theme="dark" on a light system');
  } finally { d.documentElement.removeAttribute('data-theme'); }
});`),
      test('Colours come from custom properties', js`await _at(800, d => {
  d.documentElement.style.setProperty('--bg', '#fef3c7');
  try { assertEqual(_css(d.body, 'background-color'), _rgb(d, '#fef3c7'), 'body background should use var(--bg)'); }
  finally { d.documentElement.style.removeProperty('--bg'); }
});`),
    ],
    hints: [
      'Only the variables change between themes; the rules that use them are written once.',
      'The tests switch the system theme for you, whatever your own setting is.',
    ],
  }),

  question(L, {
    n: 9, title: 'Respect reduced motion', slug: 'reduced-motion', topic: 'accessibility',
    summary: 'Turn off animations, transitions and smooth scrolling for people who ask for less motion.',
    question: 'Some readers get dizzy from motion. Switch it off when their system asks for reduced motion.',
    details: [
      'Keep the animations for everyone else. Inside `@media (prefers-reduced-motion: reduce)`, add:',
      '`*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }`',
      'This is one of the few good uses of `!important`: a user preference should beat every component.',
      'A near-zero duration (rather than `animation: none`) still fires `animationend` and `transitionend` events, so scripts that wait for them keep working.',
    ],
    html: `<div class="banner">Welcome back!</div>
<button type="button" class="btn">Continue</button>
<p><a href="#bottom">Jump to the end</a></p>`,
    css: both(`

html {
  scroll-behavior: smooth;
}

@keyframes slide-in {
  from { transform: translateY(-1rem); opacity: 0; }
  to { transform: none; opacity: 1; }
}

.banner {
  padding: 1rem;
  margin-bottom: 1rem;
  border-radius: 8px;
  background: #ecfdf5;
  animation: slide-in 600ms ease-out;
}

.btn {
  font: inherit;
  padding: 0.5rem 1rem;
  transition: transform 300ms ease, background-color 300ms ease;
}

.btn:hover {
  transform: scale(1.05);
}`, `

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}`),
    tests: [
      test('Motion stays on by default', js`await _at(800, d => {
  assertEqual(_css(_q(d, '.banner'), 'animation-name'), 'slide-in', 'Banner animation without the setting');
  assertEqual(_css(d.documentElement, 'scroll-behavior'), 'smooth', 'Smooth scrolling without the setting');
});`),
      test('Reduced motion stops animations and transitions', js`await _at(800, d => {
  const secs = v => Math.max(...v.split(',').map(s => parseFloat(s) * (/ms/.test(s) ? 0.001 : 1)));
  assert(secs(_css(_q(d, '.banner'), 'animation-duration')) <= 0.01, 'With reduced motion the banner animation should last about 0.01ms');
  assertEqual(_css(_q(d, '.banner'), 'animation-iteration-count'), '1', 'Animation iterations with reduced motion');
  assert(secs(_css(_q(d, '.btn'), 'transition-duration')) <= 0.01, 'With reduced motion the button transition should last about 0.01ms');
}, { reducedMotion: true });`),
      test('Reduced motion turns off smooth scrolling', js`await _at(800, d => assertEqual(_css(d.documentElement, 'scroll-behavior'), 'auto', 'scroll-behavior with reduced motion'), { reducedMotion: true });`),
    ],
    hints: [
      'The `*` selector inside the media query reaches every element; add `::before` and `::after` because they can animate too.',
      'The tests turn the "reduce motion" setting on for you.',
    ],
  }),

  question(L, {
    n: 10, title: 'An accessible loading spinner', slug: 'keyframes', topic: 'motion',
    summary: 'Animate a spinner with @keyframes and announce the loading state with role="status".',
    question: 'Make the spinner spin, and make sure screen-reader users also know something is loading.',
    details: [
      'Define `@keyframes spin { to { transform: rotate(360deg); } }`.',
      '`.spinner`: `animation: spin 0.8s linear infinite`, a constant speed forever.',
      'Give the wrapper `role="status"`: it\'s a live region, so screen readers announce text that appears in it. Put the message `Loading results…` in a `.visually-hidden` span inside it, and give the spinner `aria-hidden="true"` (it\'s decoration).',
      'For reduced motion, slow it down rather than stopping it (`animation-duration: 2s`), so it still shows that something is happening.',
    ],
    html: {
      starter: `<div class="loading">
  <span class="spinner"></span>
</div>`,
      solution: `<div class="loading" role="status">
  <span class="spinner" aria-hidden="true"></span>
  <span class="visually-hidden">Loading results…</span>
</div>`,
    },
    css: both(VH + `

.spinner {
  display: block;
  width: 2rem;
  height: 2rem;
  border: 3px solid #e5e7eb;
  border-top-color: #4f46e5;
  border-radius: 50%;
}`, `

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.spinner {
  animation: spin 0.8s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation-duration: 2s;
  }
}`),
    tests: [
      test('A spin keyframes rule rotates 360°', js`const kf = [];
const walk = list => Array.from(list || []).forEach(r => { if (r.constructor.name === 'CSSKeyframesRule') kf.push(r); else if (r.cssRules) walk(r.cssRules); });
Array.from(document.styleSheets).forEach(s => { try { walk(s.cssRules); } catch (e) {} });
const spin = kf.find(k => k.name === 'spin');
assert(spin, 'Add @keyframes spin');
assert(/rotate\(\s*360deg\s*\)|rotate\(\s*1turn\s*\)/.test(spin.cssText), 'The spin keyframes should rotate to 360deg');`),
      test('The spinner spins linearly forever', js`await _at(800, d => {
  const s = _q(d, '.spinner');
  assertEqual(_css(s, 'animation-name'), 'spin', 'Spinner animation-name');
  assertEqual(_css(s, 'animation-iteration-count'), 'infinite', 'Spinner iterations');
  assertEqual(_css(s, 'animation-timing-function'), 'linear', 'Spinner timing function');
  const t = parseFloat(_css(s, 'animation-duration'));
  assert(t >= 0.4 && t <= 1.5, 'One turn should take about 0.8s, got ' + t + 's');
});`),
      test('Screen readers hear "Loading results…"', js`const box = document.querySelector('.loading');
assertEqual(box.getAttribute('role'), 'status', 'role of .loading');
const msg = box.querySelector('.visually-hidden');
assert(msg && /Loading results/.test(msg.textContent), 'Add <span class="visually-hidden">Loading results…</span> inside .loading');
assertEqual(document.querySelector('.spinner').getAttribute('aria-hidden'), 'true', 'The spinner is decoration: aria-hidden');`),
      test('Reduced motion slows the spinner down', js`await _at(800, d => {
  const s = _q(d, '.spinner');
  assertEqual(_css(s, 'animation-iteration-count'), 'infinite', 'It still spins');
  assert(parseFloat(_css(s, 'animation-duration')) >= 1.5, 'With reduced motion, slow it to about 2s per turn');
}, { reducedMotion: true });`),
    ],
    hints: [
      'With only a `to` frame, the animation starts from the element\'s normal state (no rotation).',
      'Live regions work best when they exist in the page before the message changes.',
    ],
  }),

  question(L, {
    n: 11, title: 'A FAQ with <details>', slug: 'details-summary', topic: 'interactive-html',
    summary: 'Build an accessible accordion with <details> and <summary>, and style its open state and marker.',
    question: 'Turn this FAQ into collapsible questions with no JavaScript.',
    details: [
      'Each question becomes `<details class="faq"><summary>Question</summary><p>Answer</p></details>`. Open the first one by default with the `open` attribute.',
      'It works with the keyboard (Enter or Space on the summary) and screen readers announce "expanded" or "collapsed", all built in.',
      'Replace the default triangle: `summary { list-style: none; cursor: pointer; }` (plus `summary::-webkit-details-marker { display: none; }` for Safari), then `summary::after { content: "+"; }` and `.faq[open] summary::after { content: "−"; }`.',
      'Want only one open at a time? Give all of them the same `name` attribute (`name="faq"`): supported in current browsers.',
    ],
    html: {
      starter: `<h1>Questions</h1>
<h3>Can I cancel any time?</h3>
<p>Yes. Cancel from your account page and you won't be charged again.</p>
<h3>Do you offer refunds?</h3>
<p>Within 14 days of purchase, no questions asked.</p>
<h3>Is my data private?</h3>
<p>We never sell your data, and you can export or delete it whenever you like.</p>`,
      solution: `<h1>Questions</h1>
<details class="faq" name="faq" open>
  <summary>Can I cancel any time?</summary>
  <p>Yes. Cancel from your account page and you won't be charged again.</p>
</details>
<details class="faq" name="faq">
  <summary>Do you offer refunds?</summary>
  <p>Within 14 days of purchase, no questions asked.</p>
</details>
<details class="faq" name="faq">
  <summary>Is my data private?</summary>
  <p>We never sell your data, and you can export or delete it whenever you like.</p>
</details>`,
    },
    css: both(`

.faq {
  max-width: 32rem;
  border-bottom: 1px solid #e5e7eb;
  padding: 0.75rem 0;
}

.faq p {
  margin: 0.5rem 0 0;
}`, `

summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  font-weight: 600;
}

summary::-webkit-details-marker {
  display: none;
}

summary::after {
  content: "+";
}

.faq[open] summary::after {
  content: "−";
}`),
    tests: [
      test('Each question is a <details> with a <summary>', js`const ds = Array.from(document.querySelectorAll('details.faq'));
assert(ds.length === 3, 'Make each of the 3 questions a <details class="faq">, found ' + ds.length);
assertEqual(ds.map(d => (d.querySelector(':scope > summary') || {}).textContent || '').map(t => t.trim()), ['Can I cancel any time?', 'Do you offer refunds?', 'Is my data private?'], 'The <summary> texts');
assert(ds.every(d => d.querySelector(':scope > p')), 'Put each answer in a <p> inside its <details>');`),
      test('Only the first question starts open', js`const ds = Array.from(document.querySelectorAll('details.faq'));
assertEqual(ds.map(d => d.open), [true, false, false], 'Which questions are open');`),
      test('The marker shows + when closed and − when open', js`await _at(800, d => {
  const [a, b] = _qa(d, 'details.faq summary');
  assertEqual(_css(a, 'cursor'), 'pointer', 'summary cursor');
  assertEqual(_css(a, 'list-style-type'), 'none', 'Hide the default triangle (list-style: none)');
  assert(/["']\+["']/.test(_css(b, 'content', '::after')), 'A closed question shows "+" (summary::after)');
  assert(/["'][−-]["']/.test(_css(a, 'content', '::after')), 'An open question shows "−" (.faq[open] summary::after)');
});`),
    ],
    hints: [
      '`<summary>` must be the first child of `<details>`.',
      '`[open]` is an attribute selector: the browser adds and removes the attribute as people toggle.',
    ],
  }),

  question(L, {
    n: 12, title: 'A popover menu without JavaScript', slug: 'popover', topic: 'interactive-html',
    summary: 'Use the popover attribute and popovertarget to open a menu that closes on Escape or an outside click.',
    question: 'Make the Share button open the share menu as a popover, with no JavaScript.',
    details: [
      'Give the menu `id="share-menu"` and the `popover` attribute. Remove the `hidden` class: popovers are hidden until opened.',
      'Give the button `popovertarget="share-menu"`. Clicking it toggles the menu; Escape and clicking outside close it. The browser handles focus and puts the popover on the top layer, above every z-index.',
      'Style it: `#share-menu { padding: 0.5rem; border: 1px solid #cbd5e1; border-radius: 8px; }` and a light backdrop: `#share-menu::backdrop { background: rgb(15 23 42 / 0.2); }`.',
      'For a modal dialog that traps focus, use `<dialog>` with `showModal()` instead.',
    ],
    html: {
      starter: `<button type="button" class="share">Share</button>
<div class="menu hidden">
  <a href="#copy">Copy link</a>
  <a href="#email">Email</a>
  <a href="#print">Print</a>
</div>`,
      solution: `<button type="button" class="share" popovertarget="share-menu">Share</button>
<div class="menu" id="share-menu" popover>
  <a href="#copy">Copy link</a>
  <a href="#email">Email</a>
  <a href="#print">Print</a>
</div>`,
    },
    css: both(`

.hidden {
  display: none;
}

.share {
  font: inherit;
  padding: 0.4rem 0.9rem;
}

.menu a {
  display: block;
  padding: 0.4rem 0.75rem;
}`, `

#share-menu {
  padding: 0.5rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
}

#share-menu::backdrop {
  background: rgb(15 23 42 / 0.2);
}`),
    tests: [
      test('The button targets a popover menu', js`const btn = document.querySelector('.share');
const id = btn.getAttribute('popovertarget');
assert(id, 'Give the button popovertarget="share-menu"');
const menu = document.getElementById(id);
assert(menu && menu.classList.contains('menu'), 'popovertarget should be the id of the menu (share-menu)');
assert(menu.hasAttribute('popover'), 'Give the menu the popover attribute');
assert(!menu.classList.contains('hidden'), 'Remove the hidden class: the popover hides itself');`),
      test('The menu opens and closes as a popover', js`await _at(800, d => {
  const m = _q(d, '#share-menu');
  assertEqual(_css(m, 'display'), 'none', 'The menu is hidden before it opens');
  m.showPopover();
  try {
    assert(m.matches(':popover-open'), 'The menu should open as a popover');
    assert(_css(m, 'display') !== 'none' && _r(m).height > 0, 'The open menu should be visible');
  } finally { m.hidePopover(); }
});`),
      test('The menu and its backdrop are styled', js`await _at(800, d => {
  const m = _q(d, '#share-menu');
  m.showPopover();
  try {
    assertEqual(_css(m, 'border-top-left-radius'), '8px', 'Menu corner radius');
    assertEqual(_css(m, 'border-top-color'), _rgb(d, '#cbd5e1'), 'Menu border colour');
    assert(_css(m, 'background-color', '::backdrop') !== 'rgba(0, 0, 0, 0)', 'Give the ::backdrop a light tint');
  } finally { m.hidePopover(); }
});`),
    ],
    hints: [
      'Two attributes and no script: `popover` on the menu, `popovertarget` on the button.',
      'Popovers are centred by default; anchor positioning can place them next to their button in newer browsers.',
    ],
  }),

  question(L, {
    n: 13, title: 'A wide table on a small screen', slug: 'responsive-table', topic: 'tables',
    summary: 'Let a wide table scroll in a labelled, keyboard-focusable region, with a sticky first column.',
    question: 'This price table is too wide for phones. Let it scroll on its own, accessibly, with the product names always visible.',
    details: [
      'Wrap the table in `<div class="table-wrap" role="region" aria-labelledby="prices-caption" tabindex="0">`, and give the caption `id="prices-caption"`.',
      '`tabindex="0"` lets keyboard users focus the box and scroll it with the arrow keys; `role="region"` plus the label tells screen readers what it is.',
      '`.table-wrap { overflow-x: auto; }`, and a visible focus style: `.table-wrap:focus-visible { outline: 3px solid #f59e0b; }`.',
      'Make the first column sticky: `tbody th, thead th:first-child { position: sticky; left: 0; background: white; }`, so the product names stay put while the prices scroll.',
    ],
    widths: true,
    html: {
      starter: `<table>
  <caption>Prices by region</caption>
  <thead>
    <tr><th scope="col">Product</th><th scope="col">Europe</th><th scope="col">Africa</th><th scope="col">Asia</th><th scope="col">Americas</th><th scope="col">Oceania</th></tr>
  </thead>
  <tbody>
    <tr><th scope="row">Basic plan</th><td>€5.00</td><td>€3.00</td><td>€4.00</td><td>€5.50</td><td>€5.20</td></tr>
    <tr><th scope="row">Team plan</th><td>€12.00</td><td>€8.00</td><td>€10.00</td><td>€13.00</td><td>€12.50</td></tr>
  </tbody>
</table>`,
      solution: `<div class="table-wrap" role="region" aria-labelledby="prices-caption" tabindex="0">
  <table>
    <caption id="prices-caption">Prices by region</caption>
    <thead>
      <tr><th scope="col">Product</th><th scope="col">Europe</th><th scope="col">Africa</th><th scope="col">Asia</th><th scope="col">Americas</th><th scope="col">Oceania</th></tr>
    </thead>
    <tbody>
      <tr><th scope="row">Basic plan</th><td>€5.00</td><td>€3.00</td><td>€4.00</td><td>€5.50</td><td>€5.20</td></tr>
      <tr><th scope="row">Team plan</th><td>€12.00</td><td>€8.00</td><td>€10.00</td><td>€13.00</td><td>€12.50</td></tr>
    </tbody>
  </table>
</div>`,
    },
    css: both(`

table {
  border-collapse: collapse;
  white-space: nowrap;
}

caption {
  text-align: start;
  font-weight: 600;
  padding-bottom: 0.5rem;
}

th,
td {
  padding: 0.5rem 1.25rem;
  border-bottom: 1px solid #e5e7eb;
  text-align: start;
}`, `

.table-wrap {
  overflow-x: auto;
}

.table-wrap:focus-visible {
  outline: 3px solid #f59e0b;
}

tbody th,
thead th:first-child {
  position: sticky;
  left: 0;
  background: white;
}`),
    tests: [
      test('The table scrolls inside its box, not the page', js`await _at(360, d => {
  _noScroll(d);
  const w = _q(d, '.table-wrap');
  assert(['auto', 'scroll'].includes(_css(w, 'overflow-x')), 'Give .table-wrap overflow-x: auto');
  assert(w.scrollWidth > w.clientWidth, 'At 360px the table should scroll inside .table-wrap');
});`),
      test('The scroll box is a labelled, focusable region', js`const w = document.querySelector('.table-wrap');
assert(w && w.querySelector('table'), 'Wrap the table in <div class="table-wrap">');
assertEqual(w.getAttribute('role'), 'region', 'role of .table-wrap');
assertEqual(w.getAttribute('tabindex'), '0', 'tabindex of .table-wrap');
const id = w.getAttribute('aria-labelledby');
const cap = id && document.getElementById(id);
assert(cap && cap.tagName === 'CAPTION', 'Point aria-labelledby at the caption\'s id (prices-caption)');
await _at(360, d => {
  const el = _q(d, '.table-wrap');
  const undo = _state(el, 'focus', 'focus-visible');
  const o = _css(el, 'outline-style');
  undo();
  assert(o !== 'none', 'Give .table-wrap a visible :focus-visible outline');
});`),
      test('Product names stay visible while scrolling', js`await _at(360, d => {
  const w = _q(d, '.table-wrap'), th = _q(d, 'tbody th');
  w.scrollLeft = 200;
  try {
    assert(w.scrollLeft > 50, 'The table should scroll');
    _near(_r(th).left, _r(w).left, 1, 'The first column should stick to the left edge (px)');
    assert(_css(th, 'background-color') !== 'rgba(0, 0, 0, 0)', 'Give the sticky cells a background, or the prices show through');
  } finally { w.scrollLeft = 0; }
});`),
    ],
    hints: [
      'Only make scroll boxes focusable when they actually scroll; here they do on phones.',
      'Sticky cells need a background colour, or the scrolling cells show through them.',
    ],
  }),
];
