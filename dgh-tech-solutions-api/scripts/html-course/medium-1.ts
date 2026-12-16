/** Medium (Intermediate) questions 1–13: layout. Flexbox, grid, media queries, positioning, stacking, selectors. */
import { js, question, test, type HtmlExercise } from './build';

const L = 'Intermediate' as const;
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

export const mediumPart1: HtmlExercise[] = [
  question(L, {
    n: 1, title: 'A header bar with flexbox', slug: 'flex-header', topic: 'flexbox',
    summary: 'Use display: flex, justify-content, align-items and gap to lay out a site header.',
    question: 'Lay out this site header in one row: logo on the left, links in the middle, the sign-up button on the right.',
    details: [
      '`.site-header`: `display: flex`, `justify-content: space-between` (spread the three children out), `align-items: center` (line them up vertically) and `gap: 1rem`.',
      '`.nav-links`: also a flex row, with `gap: 1.5rem` between the links. Remove its bullets and spacing (`list-style: none; margin: 0; padding: 0`).',
      'Flexbox lays children out along one line (the **main axis**, a row by default). `justify-content` places them along that line, `align-items` across it.',
    ],
    widths: true,
    html: `<header class="site-header">
  <a class="logo" href="#home">Brightside</a>
  <nav aria-label="Main">
    <ul class="nav-links">
      <li><a href="#features">Features</a></li>
      <li><a href="#pricing">Pricing</a></li>
      <li><a href="#help">Help</a></li>
    </ul>
  </nav>
  <a class="cta" href="#signup">Sign up</a>
</header>`,
    css: both(`

.site-header {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #e5e7eb;
}

.logo {
  font-size: 1.375rem;
  font-weight: 700;
  color: #111827;
  text-decoration: none;
}

.cta {
  padding: 0.5rem 1rem;
  border-radius: 6px;
  background: #1d4ed8;
  color: white;
  text-decoration: none;
}`, `

.site-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.nav-links {
  display: flex;
  gap: 1.5rem;
  list-style: none;
  margin: 0;
  padding: 0;
}`),
    tests: [
      test('Logo, nav and button share one row, centered', js`await _at(1000, d => {
  const els = [_q(d, '.logo'), _q(d, 'nav'), _q(d, '.cta')].map(_r);
  const mid = r => (r.top + r.bottom) / 2;
  els.forEach((r, i) => _near(mid(r), mid(els[0]), 1.5, 'Vertical center of item ' + (i + 1) + ' compared with the logo (px)'));
  assert(els[0].right <= els[1].left && els[1].right <= els[2].left, 'The order should be logo, links, button, left to right');
});`),
      test('The logo and the button sit at the two ends', js`await _at(1000, d => {
  const h = _q(d, '.site-header'), hr = _r(h);
  _near(_r(_q(d, '.logo')).left, hr.left + _px(h, 'padding-left'), 1, 'Logo distance from the left edge (px)');
  _near(_r(_q(d, '.cta')).right, hr.right - _px(h, 'padding-right'), 1, 'Button distance from the right edge (px)');
});`),
      test('The links are a row with 1.5rem gaps', js`await _at(1000, d => {
  const lis = _qa(d, '.nav-links li').map(_r);
  assert(lis.every(r => Math.abs(r.top - lis[0].top) < 1), 'Put the links in one row: display: flex on .nav-links');
  _near(lis[1].left - lis[0].right, 24, 1, 'Gap between the links (px)');
  assertEqual(_css(_q(d, '.nav-links'), 'list-style-type'), 'none', 'Link bullets');
});`),
    ],
    hints: [
      'Flex only affects direct children: `.site-header`\'s children are the logo, the `<nav>` and the button; the links are children of `.nav-links`.',
      '`gap` adds space between flex items without adding it at the edges.',
    ],
  }),

  question(L, {
    n: 2, title: 'Cards that wrap', slug: 'flex-wrap', topic: 'flexbox',
    summary: 'Use flex-wrap and the flex shorthand so cards fill a row on wide screens and stack on phones.',
    question: 'Make these feature cards sit side by side when there\'s room, and wrap onto new lines when there isn\'t.',
    details: [
      '`.cards`: `display: flex`, `flex-wrap: wrap` and `gap: 1rem`.',
      '`.card`: `flex: 1 1 14rem`. That\'s grow, shrink and basis: start at 14rem wide, grow to share leftover space, shrink if needed. When fewer than 14rem fit, the card wraps.',
      'At 1000px the three cards fill one row with equal widths; at 360px each card takes the full width.',
    ],
    widths: true,
    html: `<section class="cards">
  <article class="card"><h2>Fast</h2><p>Pages load in under a second.</p></article>
  <article class="card"><h2>Private</h2><p>Your data stays on your device.</p></article>
  <article class="card"><h2>Friendly</h2><p>Help from real people, every day.</p></article>
</section>`,
    css: both(`

.card {
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}`, `

.cards {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.card {
  flex: 1 1 14rem;
}`),
    tests: [
      test('At 1000px the cards fill one row equally', js`await _at(1000, d => {
  const cards = _qa(d, '.card').map(_r), box = _r(_q(d, '.cards'));
  assert(cards.every(r => Math.abs(r.top - cards[0].top) < 1), 'At 1000px all three cards should be in one row');
  cards.forEach(r => _near(r.width, cards[0].width, 1, 'Card widths should be equal (px)'));
  _near(cards[2].right, box.right, 1, 'The cards should grow to fill the row (gap at the right, px)');
  _near(cards[1].left - cards[0].right, 16, 1, 'Gap between cards (px)');
});`),
      test('At 360px the cards stack at full width', js`await _at(360, d => {
  const cards = _qa(d, '.card').map(_r), box = _r(_q(d, '.cards'));
  assert(cards[1].top > cards[0].bottom - 1 && cards[2].top > cards[1].bottom - 1, 'At 360px the cards should wrap onto separate lines (flex-wrap: wrap)');
  cards.forEach(r => _near(r.width, box.width, 1, 'Card width at 360px (px)'));
  _noScroll(d);
});`),
    ],
    hints: [
      'Without `flex-wrap: wrap`, flex items squeeze onto one line however narrow the screen.',
      '`flex: 1 1 14rem` is one line; it replaces setting a `width`.',
    ],
  }),

  question(L, {
    n: 3, title: 'A list row with a pushed-right button', slug: 'flex-align', topic: 'flexbox',
    summary: 'Align an icon, text and an action in a row; stop the icon shrinking; push the button to the end.',
    question: 'Lay out each row of this shopping list: icon, text, and the Remove button at the far right.',
    details: [
      '`.item`: `display: flex`, `align-items: center` and `gap: 1rem`.',
      '`.item__icon`: `flex-shrink: 0` so the 48px icon never gets squashed on a narrow screen.',
      '`.item__body`: `flex: 1` so the text takes all the space that\'s left, which pushes the button to the end. (`margin-left: auto` on the button does the same.)',
    ],
    widths: true,
    html: `<ul class="list">
  <li class="item">
    <span class="item__icon" aria-hidden="true">🍎</span>
    <div class="item__body">
      <h3>Apples</h3>
      <p>Six green apples for the pie, the sour kind if they have them.</p>
    </div>
    <button type="button" class="item__action">Remove</button>
  </li>
  <li class="item">
    <span class="item__icon" aria-hidden="true">🥛</span>
    <div class="item__body">
      <h3>Milk</h3>
      <p>One litre.</p>
    </div>
    <button type="button" class="item__action">Remove</button>
  </li>
</ul>`,
    css: both(`

.list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.item {
  padding: 0.75rem;
  border-bottom: 1px solid #e5e7eb;
}

.item h3,
.item p {
  margin: 0;
}

.item__icon {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  font-size: 1.5rem;
  background: #f3f4f6;
  border-radius: 8px;
}

.item__action {
  font: inherit;
  padding: 0.4rem 0.8rem;
}`, `

.item {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.item__icon {
  flex-shrink: 0;
}

.item__body {
  flex: 1;
}`),
    tests: [
      test('Icon, text and button share a row, centered', js`await _at(1000, d => {
  const item = _q(d, '.item'), icon = _r(_q(item, '.item__icon')), body = _r(_q(item, '.item__body')), btn = _r(_q(item, '.item__action'));
  assert(icon.right <= body.left && body.right <= btn.left, 'The icon, the text and the button should sit side by side');
  const mid = r => (r.top + r.bottom) / 2;
  _near(mid(btn), mid(_r(item)), 1.5, 'The button should be centered vertically in the row (px)');
});`),
      test('The button sits at the far right', js`await _at(1000, d => {
  _qa(d, '.item').forEach(item => {
    const right = _r(item).right - _px(item, 'padding-right');
    _near(_r(_q(item, '.item__action')).right, right, 1, 'Remove button distance from the right edge (px)');
  });
});`),
      test('The icon stays 48px wide on a phone', js`await _at(360, d => {
  _qa(d, '.item__icon').forEach(i => _near(_r(i).width, 48, 0.5, 'Icon width at 360px (px)'));
  _noScroll(d);
});`),
    ],
    hints: [
      'Flex items may shrink below their `width` by default (`flex-shrink: 1`); that\'s what squashes the icon next to long text.',
      'Leftover space goes to items with `flex-grow`; `flex: 1` sets it to 1.',
    ],
  }),

  question(L, {
    n: 4, title: 'A footer that stays at the bottom', slug: 'sticky-footer', topic: 'flexbox',
    summary: 'Make a short page fill the screen with a column flex layout, so the footer sits at the bottom.',
    question: 'On short pages the footer floats halfway up the screen. Keep it at the bottom.',
    details: [
      '`body`: `min-height: 100vh` (at least the screen height; `100dvh` also follows phone browser bars), `display: flex` and `flex-direction: column`.',
      '`main`: `flex: 1`, so it grows to take the free space and pushes the footer down.',
      'Don\'t use `position: fixed` or `absolute` for the footer: on long pages it would cover the content. With flexbox, a long page simply pushes the footer further down.',
    ],
    widths: true,
    html: `<header class="top">Notes</header>
<main>
  <h1>All caught up</h1>
  <p>You have no new notes.</p>
</main>
<footer class="bottom">© 2027 Notes</footer>`,
    css: both(`

body {
  padding: 0;
}

.top,
.bottom {
  padding: 1rem;
  background: #f3f4f6;
}

main {
  padding: 1rem;
}`, `

body {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

main {
  flex: 1;
}`),
    tests: [
      test('On a short page the footer touches the bottom', js`await _at(800, d => {
  _near(_r(_q(d, 'footer')).bottom, 700, 1, 'Footer bottom on a 700px tall screen (px)');
}, { height: 700 });`),
      test('On a long page the footer comes after the content', js`await _at(800, d => {
  const main = _q(d, 'main');
  const extra = d.createElement('div');
  extra.style.height = '1500px';
  main.appendChild(extra);
  try {
    const f = _r(_q(d, 'footer')), m = _r(main);
    assert(f.top >= m.bottom - 1, 'The footer covers the content on a long page: don\'t use position fixed/absolute, use flexbox');
    assert(d.documentElement.scrollHeight > 700, 'A long page should scroll');
  } finally { extra.remove(); }
}, { height: 700 });`),
    ],
    hints: [
      'In a column flex container, `flex: 1` makes an item grow vertically.',
      '`min-height` (not `height`) lets the page grow taller than the screen when it has more content.',
    ],
  }),

  question(L, {
    n: 5, title: 'A three-column grid', slug: 'grid-basics', topic: 'grid',
    summary: 'Use display: grid, grid-template-columns with fr units, repeat() and gap.',
    question: 'Arrange these six photos in a grid of three equal columns.',
    details: [
      '`.gallery`: `display: grid`, `grid-template-columns: repeat(3, 1fr)` and `gap: 1rem`.',
      '`fr` is a fraction of the free space: three `1fr` columns are equal. `repeat(3, 1fr)` is short for `1fr 1fr 1fr`.',
      'Grid works in two dimensions (rows and columns at once); flexbox in one. Items flow into the next free cell, row by row.',
    ],
    widths: true,
    html: `<section class="gallery">
  <div class="tile">1</div>
  <div class="tile">2</div>
  <div class="tile">3</div>
  <div class="tile">4</div>
  <div class="tile">5</div>
  <div class="tile">6</div>
</section>`,
    css: both(`

.tile {
  height: 6rem;
  display: grid;
  place-items: center;
  background: #dbeafe;
  border-radius: 8px;
  font-weight: 700;
}`, `

.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}`),
    tests: [
      test('The tiles form three equal columns', js`await _at(1000, d => {
  const t = _qa(d, '.tile').map(_r);
  assert(Math.abs(t[0].top - t[2].top) < 1 && t[3].top > t[0].bottom - 1, 'Tiles 1–3 should form the first row and tiles 4–6 the second');
  t.forEach(r => _near(r.width, t[0].width, 1, 'All tiles should be the same width (px)'));
  _near(t[0].width * 3 + 32, _r(_q(d, '.gallery')).width, 1.5, 'Three tiles plus two gaps should fill the grid (px)');
});`),
      test('The gap is 1rem both ways', js`await _at(1000, d => {
  const t = _qa(d, '.tile').map(_r);
  _near(t[1].left - t[0].right, 16, 1, 'Gap between columns (px)');
  _near(t[3].top - t[0].bottom, 16, 1, 'Gap between rows (px)');
});`),
    ],
    hints: [
      '`gap` works the same in grid as in flexbox, for rows and columns.',
      'You don\'t need to give the tiles a width: the columns size them.',
    ],
  }),

  question(L, {
    n: 6, title: 'A responsive grid with no media queries', slug: 'grid-auto-fit', topic: 'grid',
    summary: 'Use repeat(auto-fit, minmax()) so the number of columns adapts to the space.',
    question: 'Make this product grid show as many columns as fit, with no media queries.',
    details: [
      '`.products`: `display: grid`, `gap: 1rem`, and `grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr))`.',
      'Read it as: "as many columns as fit (`auto-fit`), each at least 12rem and at most an equal share (`1fr`)". One column on a phone, four on a laptop, with no breakpoints.',
      'Don\'t use `@media` in this question.',
    ],
    widths: true,
    html: `<section class="products">
  <article class="product"><h2>Lamp</h2><p>€39</p></article>
  <article class="product"><h2>Chair</h2><p>€89</p></article>
  <article class="product"><h2>Rug</h2><p>€59</p></article>
  <article class="product"><h2>Shelf</h2><p>€49</p></article>
  <article class="product"><h2>Mirror</h2><p>€69</p></article>
</section>`,
    css: both(`

.product {
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}`, `

.products {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 1rem;
}`),
    tests: [
      test('One column on a phone', js`await _at(360, d => {
  const p = _qa(d, '.product').map(_r);
  assert(p.every(r => Math.abs(r.left - p[0].left) < 1), 'At 360px the products should be in one column');
  _noScroll(d);
});`),
      test('Several equal columns on a laptop', js`await _at(1000, d => {
  const p = _qa(d, '.product').map(_r);
  const cols = p.filter(r => Math.abs(r.top - p[0].top) < 1).length;
  assert(cols >= 3, 'At 1000px at least 3 products should share the first row, found ' + cols);
  p.forEach(r => assert(r.width >= 191, 'Each column should be at least 12rem wide, got ' + Math.round(r.width) + 'px'));
});`),
      test('No media queries', js`assert(!/@media/i.test(_cssText()), 'Solve this one without @media: auto-fit and minmax() adapt by themselves');`),
    ],
    hints: [
      '`minmax(12rem, 1fr)` = never narrower than 12rem, otherwise share the space equally.',
      '`auto-fill` keeps empty columns when there are few items; `auto-fit` collapses them so the items stretch.',
    ],
  }),

  question(L, {
    n: 7, title: 'Spanning grid cells', slug: 'grid-span', topic: 'grid',
    summary: 'Place grid items across several columns and rows with grid-column and grid-row.',
    question: 'In this dashboard grid, make the heading span the full width and the revenue tile span two columns and two rows.',
    details: [
      '`.wide` (the heading): `grid-column: 1 / -1`, from the first line to the last. Lines are numbered from 1; `-1` is the last line, so this works for any number of columns.',
      '`.feature` (the Revenue tile): `grid-column: span 2` and `grid-row: span 2`.',
      'The other tiles flow around it automatically.',
    ],
    widths: true,
    html: `<section class="dashboard">
  <h2 class="wide">This week</h2>
  <div class="tile feature">Revenue</div>
  <div class="tile">Orders</div>
  <div class="tile">Visitors</div>
  <div class="tile">Refunds</div>
  <div class="tile">Reviews</div>
</section>`,
    css: both(`

.dashboard {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-auto-rows: minmax(5rem, auto);
  gap: 1rem;
}

.wide {
  margin: 0;
}

.tile {
  padding: 1rem;
  background: #ecfdf5;
  border-radius: 8px;
}`, `

.wide {
  grid-column: 1 / -1;
}

.feature {
  grid-column: span 2;
  grid-row: span 2;
}`),
    tests: [
      test('The heading spans the whole grid', js`await _at(1000, d => _near(_r(_q(d, '.wide')).width, _r(_q(d, '.dashboard')).width, 1, 'Heading width (px)'));`),
      test('Revenue spans two columns and two rows', js`await _at(1000, d => {
  const f = _r(_q(d, '.feature')), t = _r(_q(d, '.tile:not(.feature)'));
  _near(f.width, t.width * 2 + 16, 1.5, 'Revenue width: two columns plus a gap (px)');
  _near(f.height, t.height * 2 + 16, 1.5, 'Revenue height: two rows plus a gap (px)');
});`),
      test('The other tiles fill in beside it', js`await _at(1000, d => {
  const f = _r(_q(d, '.feature'));
  const others = _qa(d, '.tile:not(.feature)').map(_r);
  assert(others.slice(0, 4).every(r => r.left >= f.right - 1 && r.top < f.bottom), 'The four small tiles should fill the 2 × 2 space to the right of Revenue');
});`),
    ],
    hints: [
      '`span 2` means "take two tracks from wherever you are placed".',
      'Use DevTools\' grid overlay to see the line numbers.',
    ],
  }),

  question(L, {
    n: 8, title: 'Mobile-first media queries', slug: 'media-queries', topic: 'responsive',
    summary: 'Write the phone layout first, then add columns at wider screens with min-width media queries.',
    question: 'Show the posts in one column on phones, two from 600px and three from 900px.',
    details: [
      'Mobile first: the normal rules (outside any media query) are for the smallest screen. `.posts` is a grid with one column and `gap: 1rem`.',
      '`@media (min-width: 600px)` → two columns. `@media (min-width: 900px)` → three columns.',
      'Use `min-width` queries only: each one adds to the layout as the screen grows. Small screens get the least CSS, and the order of the rules matters.',
    ],
    example: '.posts { … one column … }\n\n@media (min-width: 600px) {\n  .posts { … }\n}',
    widths: true,
    html: `<section class="posts">
  <article class="post"><h2>Spring</h2><p>New season, new plans.</p></article>
  <article class="post"><h2>Summer</h2><p>Long days by the sea.</p></article>
  <article class="post"><h2>Autumn</h2><p>Soup weather is back.</p></article>
  <article class="post"><h2>Winter</h2><p>Quiet evenings with a book.</p></article>
</section>`,
    css: both(`

.post {
  padding: 1rem;
  background: #fef9c3;
  border-radius: 8px;
}`, `

.posts {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 600px) {
  .posts {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 900px) {
  .posts {
    grid-template-columns: repeat(3, 1fr);
  }
}`),
    tests: [
      test('One, two, then three columns', js`const cols = async w => _at(w, d => {
  const p = _qa(d, '.post').map(_r);
  return p.filter(r => Math.abs(r.top - p[0].top) < 1).length;
});
assertEqual(await cols(360), 1, 'Columns at 360px');
assertEqual(await cols(700), 2, 'Columns at 700px');
assertEqual(await cols(1000), 3, 'Columns at 1000px');`),
      test('The posts have 1rem gaps and no sideways scroll', js`await _at(700, d => {
  const p = _qa(d, '.post').map(_r);
  _near(p[1].left - p[0].right, 16, 1, 'Gap between columns (px)');
});
await _at(360, d => _noScroll(d));`),
      test('The media queries are mobile first (min-width)', js`const at = _rules(document).flatMap(r => r.at).filter(a => /^Media/.test(a));
assert(at.length >= 2, 'Add two @media (min-width: …) queries');
assert(at.every(a => /min-width/.test(a) && !/max-width/.test(a)), 'Use min-width queries (mobile first), got: ' + at.join(', '));`),
    ],
    hints: [
      'The 900px query comes after the 600px one: at 1000px both match, and the later rule wins.',
      'Tip: resize the Preview to watch the columns change.',
    ],
  }),

  question(L, {
    n: 9, title: 'Position a badge in a corner', slug: 'positioning', topic: 'positioning',
    summary: 'Use position: relative on a parent and position: absolute on a child to place it in a corner.',
    question: 'Put the "New" badge in the top-right corner of the product card.',
    details: [
      '`.product`: `position: relative`. It does nothing visible, but it makes the card the reference box (the **containing block**) for absolutely positioned children.',
      '`.badge`: `position: absolute; top: 0.5rem; right: 0.5rem;`, 8px from the card\'s top and right edges.',
      'An absolute element is taken out of the normal flow: the other content acts as if it isn\'t there.',
      'Without a positioned parent, `top` and `right` would be measured from the page instead.',
    ],
    html: `<article class="product">
  <span class="badge">New</span>
  <h2>Travel mug</h2>
  <p>Keeps coffee hot for six hours.</p>
</article>`,
    css: both(`

.product {
  max-width: 18rem;
  margin-top: 3rem;
  padding: 1.25rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.badge {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: #fde68a;
  font-size: 0.875rem;
  font-weight: 600;
}`, `

.product {
  position: relative;
}

.badge {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
}`),
    tests: [
      test('The badge is 8px from the card\'s top-right corner', js`await _at(800, d => {
  const c = _r(_q(d, '.product')), b = _r(_q(d, '.badge'));
  _near(b.top - c.top, 8, 1, 'Badge distance from the card top (px)');
  _near(c.right - b.right, 8, 1, 'Badge distance from the card right (px)');
});`),
      test('The card is the containing block', js`await _at(800, d => {
  assertEqual(_css(_q(d, '.product'), 'position'), 'relative', '.product position');
  assertEqual(_css(_q(d, '.badge'), 'position'), 'absolute', '.badge position');
});`),
      test('The badge doesn\'t push the heading down', js`await _at(800, d => {
  const c = _q(d, '.product'), h = _q(d, 'h2');
  _near(_r(h).top - _r(c).top, _px(c, 'border-top-width') + _px(c, 'padding-top') + _px(h, 'margin-top'), 1, 'The heading should start at the top of the card, as if the badge weren\'t there (px)');
});`),
    ],
    hints: [
      '"relative on the parent, absolute on the child" is one of the most used patterns in CSS.',
      '`inset: 0.5rem 0.5rem auto auto` is a shorthand for top, right, bottom, left.',
    ],
  }),

  question(L, {
    n: 10, title: 'A sticky header', slug: 'sticky', topic: 'positioning',
    summary: 'Keep a header visible while the page scrolls with position: sticky, a background and z-index.',
    question: 'Keep the site header at the top of the screen while the page scrolls.',
    details: [
      '`.site-header`: `position: sticky; top: 0;`. It scrolls normally until it reaches the top, then sticks there.',
      'Give it a solid `background` (white) so the content doesn\'t show through, and `z-index: 10` so it stays above the content that scrolls under it.',
      'Sticky only works if no ancestor has `overflow: hidden` or `auto` between it and the scrolling page.',
    ],
    html: `<header class="site-header"><strong>Field notes</strong></header>
<main>
  <h1>Birds of the valley</h1>
  <p>Scroll down: the header should stay put.</p>
  <div class="tall"></div>
  <p>The end.</p>
</main>`,
    css: both(`

body {
  padding: 0;
}

.site-header {
  padding: 1rem;
  border-bottom: 1px solid #e5e7eb;
}

main {
  padding: 1rem;
}

.tall {
  height: 2000px;
  background: linear-gradient(#ecfeff, #cffafe);
  position: relative;
}`, `

.site-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background: white;
}`),
    tests: [
      test('The header stays at the top when you scroll', js`await _at(800, d => {
  const w = d.defaultView;
  w.scrollTo(0, 900);
  try {
    assert(w.scrollY > 800, 'The page should scroll');
    _near(_r(_q(d, '.site-header')).top, 0, 1, 'Header top after scrolling 900px (px)');
  } finally { w.scrollTo(0, 0); }
}, { height: 600 });`),
      test('The header is opaque and above the content', js`await _at(800, d => {
  const h = _q(d, '.site-header');
  assertEqual(_css(h, 'background-color'), 'rgb(255, 255, 255)', 'Header background');
  assert(Number(_css(h, 'z-index')) >= 1, 'Give the header a z-index (such as 10)');
  const w = d.defaultView;
  w.scrollTo(0, 900);
  try {
    const r = _r(h), el = d.elementFromPoint(r.left + 5, r.top + r.height / 2);
    assert(el && (el === h || h.contains(el)), 'Scrolled content covers the header: give it z-index: 10');
  } finally { w.scrollTo(0, 0); }
}, { height: 600 });`),
    ],
    hints: [
      '`top: 0` is required: sticky needs to know where to stick.',
      'The `.tall` block is `position: relative`, which puts it above a non-positioned header. The z-index fixes that.',
    ],
  }),

  question(L, {
    n: 11, title: 'z-index and stacking contexts', slug: 'stacking', topic: 'positioning',
    summary: 'Fix a menu that opens behind the next card by understanding stacking contexts.',
    question: 'The open menu disappears behind the card below it. Make it appear on top.',
    details: [
      '`z-index` only orders elements **within the same stacking context**. An element with `position` and a `z-index` (and a few other things, like `opacity` below 1) starts a new context, and its children can never rise above it.',
      'Here `.toolbar` has `z-index: 0`, so the menu\'s z-index only counts inside the toolbar, and the whole toolbar sits below `.card` (`z-index: 1`).',
      'Fix it at the right level: give `.toolbar` a z-index higher than the card\'s (for example `2`).',
    ],
    html: `<div class="toolbar">
  <button type="button" class="menu-button" aria-expanded="true" aria-controls="menu">Sort by</button>
  <ul class="menu" id="menu">
    <li><a href="#newest">Newest</a></li>
    <li><a href="#oldest">Oldest</a></li>
    <li><a href="#popular">Most popular</a></li>
  </ul>
</div>
<article class="card">
  <h2>Results</h2>
  <p>Twelve recipes match your search.</p>
</article>`,
    css: {
      starter: BASE + `

.toolbar {
  position: relative;
  z-index: 0;
}

.menu-button {
  font: inherit;
  padding: 0.4rem 0.8rem;
}

.menu {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 100;
  width: 12rem;
  margin: 0.25rem 0 0;
  padding: 0.5rem 0;
  list-style: none;
  background: white;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
}

.menu a {
  display: block;
  padding: 0.4rem 1rem;
}

.card {
  position: relative;
  z-index: 1;
  margin-top: 1rem;
  padding: 1rem;
  background: #eef2ff;
  border-radius: 8px;
}`,
      solution: BASE + `

.toolbar {
  position: relative;
  z-index: 2;
}

.menu-button {
  font: inherit;
  padding: 0.4rem 0.8rem;
}

.menu {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 100;
  width: 12rem;
  margin: 0.25rem 0 0;
  padding: 0.5rem 0;
  list-style: none;
  background: white;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
}

.menu a {
  display: block;
  padding: 0.4rem 1rem;
}

.card {
  position: relative;
  z-index: 1;
  margin-top: 1rem;
  padding: 1rem;
  background: #eef2ff;
  border-radius: 8px;
}`,
    },
    tests: [
      test('The menu is on top of the card', js`await _at(800, d => {
  const card = _r(_q(d, '.card'));
  const links = _qa(d, '.menu a');
  const over = links.map(_r).find(r => r.top + r.height / 2 > card.top && r.top + r.height / 2 < card.bottom);
  assert(over, 'The menu should overlap the card (keep its position)');
  const el = d.elementFromPoint(over.left + 10, over.top + over.height / 2);
  assert(el && el.closest('.menu'), 'The card covers the menu. Raise the toolbar\'s z-index above the card\'s.');
});`),
      test('The card is still clickable where the menu isn\'t', js`await _at(800, d => {
  const card = _r(_q(d, '.card')), menu = _r(_q(d, '.menu'));
  const x = Math.min(card.right - 10, menu.right + 40), y = card.bottom - 8;
  const el = d.elementFromPoint(x, y);
  assert(el && el.closest('.card'), 'Something covers the card outside the menu');
});`),
    ],
    hints: [
      'Raising `.menu`\'s z-index further can\'t help: 100 or 9999, it\'s still inside the toolbar\'s context.',
      'DevTools\' Layers panel (or the "3D view" in Edge) shows stacking contexts.',
    ],
  }),

  question(L, {
    n: 12, title: '::before and ::after', slug: 'pseudo-elements', topic: 'selectors',
    summary: 'Add decorative content with ::before and ::after, without changing the HTML.',
    question: 'Add the small extras this form and tip box need, using pseudo-elements.',
    details: [
      'Labels with the class `required` get a red asterisk after them: `.required::after { content: " *"; color: #b91c1c; }`. The input\'s `required` attribute stays the real signal for browsers and screen readers.',
      'The `.tip` box gets the word `Tip: ` in bold before its text: `.tip::before { content: "Tip: "; font-weight: 700; }`.',
      'Pseudo-elements need `content` to appear, even if it\'s empty (`content: ""`). Use them for decoration: generated text can\'t be selected and isn\'t always read by screen readers.',
    ],
    html: `<form action="#">
  <label class="required" for="name">Name</label>
  <input id="name" name="name" required>
  <label for="nick">Nickname</label>
  <input id="nick" name="nick">
</form>
<p class="tip">You can change your nickname later.</p>`,
    css: both(`

form {
  display: grid;
  gap: 0.25rem;
  max-width: 18rem;
}

input {
  font: inherit;
  padding: 0.4rem;
  margin-bottom: 0.75rem;
}

.tip {
  padding: 0.75rem 1rem;
  background: #f0f9ff;
  border-radius: 6px;
}`, `

.required::after {
  content: " *";
  color: #b91c1c;
}

.tip::before {
  content: "Tip: ";
  font-weight: 700;
}`),
    tests: [
      test('Required labels end with a red asterisk', js`await _at(800, d => {
  const req = _q(d, 'label.required');
  const c = _css(req, 'content', '::after');
  assert(/^["']\s*\*\s*["']$/.test(c), 'Give .required::after content: " *", got ' + c);
  assertEqual(_css(req, 'color', '::after'), _rgb(d, '#b91c1c'), 'Asterisk color');
  const other = _q(d, 'label:not(.required)');
  assert(['none', 'normal'].includes(_css(other, 'content', '::after')), 'Only labels with the required class get an asterisk');
});`),
      test('The tip starts with a bold "Tip: "', js`await _at(800, d => {
  const t = _q(d, '.tip');
  const c = _css(t, 'content', '::before');
  assert(/^["']Tip:\s*["']$/.test(c), 'Give .tip::before content: "Tip: ", got ' + c);
  assert(Number(_css(t, 'font-weight', '::before')) >= 700, 'Make "Tip: " bold (font-weight: 700)');
});`),
      test('The HTML is unchanged', js`assert(!/\*/.test(document.querySelector('label.required').textContent), 'Don\'t type the asterisk into the HTML: add it with CSS');
assert(!/^Tip:/.test(document.querySelector('.tip').textContent.trim()), 'Don\'t type "Tip:" into the HTML: add it with CSS');`),
    ],
    hints: [
      'The value of `content` is a string in quotes; the space goes inside: `" *"`.',
      'Write `::after` with two colons: the modern way to tell pseudo-elements from pseudo-classes.',
    ],
  }),

  question(L, {
    n: 13, title: 'Structural pseudo-classes', slug: 'nth-child', topic: 'selectors',
    summary: 'Stripe table rows with :nth-child, and style first, last and "all but" items with :first-child and :not().',
    question: 'Style the table and the list using their position, without adding classes.',
    details: [
      'Zebra stripes: every even row of the table body gets `background-color: #f3f4f6`: `tbody tr:nth-child(even)`.',
      'In the `.steps` list, every item except the last gets a bottom border, `1px solid #e5e7eb`: `.steps li:not(:last-child)`.',
      'The first step is bold (`font-weight: 700`): `.steps li:first-child`.',
      '`:nth-child()` also takes formulas: `odd`, `3n` (every third), `n + 4` (from the fourth on).',
    ],
    html: `<table class="scores">
  <thead><tr><th scope="col">Player</th><th scope="col">Points</th></tr></thead>
  <tbody>
    <tr><td>Abebe</td><td>42</td></tr>
    <tr><td>Maya</td><td>38</td></tr>
    <tr><td>Leo</td><td>35</td></tr>
    <tr><td>Hana</td><td>31</td></tr>
  </tbody>
</table>
<ol class="steps">
  <li>Warm up</li>
  <li>Run 5 km</li>
  <li>Stretch</li>
</ol>`,
    css: both(`

.scores {
  border-collapse: collapse;
  margin-bottom: 1.5rem;
}

.scores th,
.scores td {
  padding: 0.4rem 1rem;
  text-align: left;
}

.steps li {
  padding: 0.5rem 0;
}`, `

tbody tr:nth-child(even) {
  background-color: #f3f4f6;
}

.steps li:not(:last-child) {
  border-bottom: 1px solid #e5e7eb;
}

.steps li:first-child {
  font-weight: 700;
}`),
    tests: [
      test('Even body rows are striped', js`await _at(800, d => {
  const rows = _qa(d, 'tbody tr').map(r => _css(r, 'background-color'));
  const gray = _rgb(d, '#f3f4f6');
  assertEqual(rows.map(c => c === gray), [false, true, false, true], 'Which rows are #f3f4f6 (rows 2 and 4)');
});`),
      test('Every step but the last has a bottom border', js`await _at(800, d => {
  const lis = _qa(d, '.steps li');
  assertEqual(lis.map(li => _px(li, 'border-bottom-width')), [1, 1, 0], 'Bottom border widths of the steps (px)');
  assertEqual(_css(lis[0], 'border-bottom-color'), _rgb(d, '#e5e7eb'), 'Border color');
});`),
      test('The first step is bold', js`await _at(800, d => {
  const lis = _qa(d, '.steps li');
  assert(Number(_css(lis[0], 'font-weight')) >= 700, 'Make the first step bold');
  assert(Number(_css(lis[1], 'font-weight')) < 700, 'Only the first step should be bold');
});`),
      test('No classes were added for this', js`assert(!document.querySelector('tbody tr[class], .steps li[class]'), 'Do it with :nth-child, :first-child and :not(): no classes on the rows or items');`),
    ],
    hints: [
      'Counting starts at 1: `:nth-child(even)` is the 2nd, 4th, … child.',
      '`:not(:last-child)` avoids a "remove the border again" rule.',
    ],
  }),
];
