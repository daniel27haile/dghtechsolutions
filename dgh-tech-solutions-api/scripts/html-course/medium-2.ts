/** Medium (Intermediate) questions 14–25: selectors, custom properties, motion, accessible patterns, responsive media. */
import { js, question, test, type HtmlExercise } from './build';
import { BANNER, PHOTO, PORTRAIT } from './assets';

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

export const mediumPart2: HtmlExercise[] = [
  question(L, {
    n: 14, title: 'Attribute selectors', slug: 'attribute-selectors', topic: 'selectors',
    summary: 'Select elements by their attributes: links to PDFs, external links and checkboxes.',
    question: 'Style these links and checkboxes based on their attributes, with no extra classes.',
    details: [
      'Links whose `href` ends in `.pdf` get ` (PDF)` after them: `a[href$=".pdf"]::after { content: " (PDF)"; }`. People like to know before they download.',
      'Links whose `href` starts with `https://` (other sites) are `color: #7c3aed`: `a[href^="https://"]`.',
      'Checkboxes are bigger and green: `input[type="checkbox"] { width: 1.25rem; height: 1.25rem; accent-color: #16a34a; }`. `accent-color` recolours native form controls.',
      '`[attr]` has it, `[attr="x"]` equals, `^=` starts with, `$=` ends with, `*=` contains.',
    ],
    html: `<ul class="downloads">
  <li><a href="files/menu.pdf">This week's menu</a></li>
  <li><a href="#allergens">Allergen table</a></li>
  <li><a href="https://example.com/farm">Our partner farm</a></li>
</ul>
<form action="#">
  <label><input type="checkbox" name="news"> Send me the menu every week</label>
  <label for="email">Email</label>
  <input id="email" type="email" name="email">
</form>`,
    css: both(`

form {
  display: grid;
  gap: 0.5rem;
  max-width: 20rem;
}

label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

input[type="email"] {
  font: inherit;
  padding: 0.4rem;
}`, `

a[href$=".pdf"]::after {
  content: " (PDF)";
}

a[href^="https://"] {
  color: #7c3aed;
}

input[type="checkbox"] {
  width: 1.25rem;
  height: 1.25rem;
  accent-color: #16a34a;
}`),
    tests: [
      test('PDF links say (PDF), other links don\'t', js`await _at(800, d => {
  const pdf = _q(d, 'a[href$=".pdf"]');
  assert(/\(PDF\)/.test(_css(pdf, 'content', '::after')), 'Give PDF links ::after content: " (PDF)"');
  const other = _q(d, 'a[href="#allergens"]');
  assert(!/PDF/.test(_css(other, 'content', '::after')), 'Only links ending in .pdf get the label');
});`),
      test('External links are #7c3aed', js`await _at(800, d => {
  assertEqual(_css(_q(d, 'a[href^="https://"]'), 'color'), _rgb(d, '#7c3aed'), 'External link colour');
  assert(_css(_q(d, 'a[href="#allergens"]'), 'color') !== _rgb(d, '#7c3aed'), 'Links on this site keep the normal colour');
});`),
      test('Checkboxes are 1.25rem and green', js`await _at(800, d => {
  const c = _q(d, 'input[type="checkbox"]');
  _near(_r(c).width, 20, 0.5, 'Checkbox width (px)');
  assertEqual(_css(c, 'accent-color'), _rgb(d, '#16a34a'), 'Checkbox accent-color');
  assert(_r(_q(d, '#email')).width > 40, 'The email input should not get the checkbox size');
});`),
      test('No classes were added to the links', js`assert(!document.querySelector('.downloads a[class]'), 'Select the links by their href, without classes');`),
    ],
    hints: [
      'Quote attribute values in selectors: `a[href$=".pdf"]`.',
      'A plain `input { width: 1.25rem }` would also shrink the email field: that\'s why `[type="checkbox"]` matters.',
    ],
  }),

  question(L, {
    n: 15, title: 'Theme with custom properties', slug: 'custom-properties', topic: 'custom-properties',
    summary: 'Define colours and sizes once as CSS variables and use them everywhere with var().',
    question: 'The brand colour and corner radius are repeated in many rules. Turn them into custom properties.',
    details: [
      'In `:root`, define `--brand: #0f766e;` and `--radius: 8px;`.',
      'Use them everywhere the values appear: `background-color: var(--brand)`, `border-radius: var(--radius)` and so on.',
      'Then one change to `--brand` restyles the button, the card border and the heading together. The tests change both variables and check that everything follows.',
      'Custom properties are inherited and can be changed per section or in a media query, which Sass variables can\'t do.',
    ],
    example: ':root {\n  --brand: #0f766e;\n}\n\n.btn {\n  background-color: var(--brand);\n}',
    html: `<article class="card">
  <h2>Join the reading club</h2>
  <p>One book a month, one cosy evening to talk about it.</p>
  <a class="btn" href="#join">Join now</a>
</article>`,
    css: {
      starter: BASE + `

.card {
  max-width: 22rem;
  padding: 1.25rem;
  border-top: 4px solid #0f766e;
  border-radius: 8px;
  background: #f8fafc;
}

.card h2 {
  color: #0f766e;
}

.btn {
  display: inline-block;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  background-color: #0f766e;
  color: white;
  text-decoration: none;
}`,
      solution: `:root {
  --brand: #0f766e;
  --radius: 8px;
}

` + BASE + `

.card {
  max-width: 22rem;
  padding: 1.25rem;
  border-top: 4px solid var(--brand);
  border-radius: var(--radius);
  background: #f8fafc;
}

.card h2 {
  color: var(--brand);
}

.btn {
  display: inline-block;
  padding: 0.5rem 1rem;
  border-radius: var(--radius);
  background-color: var(--brand);
  color: white;
  text-decoration: none;
}`,
    },
    tests: [
      test('--brand and --radius are defined on :root', js`await _at(800, d => {
  const s = d.defaultView.getComputedStyle(d.documentElement);
  assertEqual(_rgb(d, s.getPropertyValue('--brand').trim() || 'transparent'), _rgb(d, '#0f766e'), '--brand');
  assertEqual(s.getPropertyValue('--radius').trim(), '8px', '--radius');
});`),
      test('Changing --brand recolours everything', js`await _at(800, d => {
  const root = d.documentElement;
  root.style.setProperty('--brand', '#be123c');
  try {
    const want = _rgb(d, '#be123c');
    assertEqual(_css(_q(d, '.btn'), 'background-color'), want, 'Button background after changing --brand');
    assertEqual(_css(_q(d, '.card'), 'border-top-color'), want, 'Card border after changing --brand');
    assertEqual(_css(_q(d, '.card h2'), 'color'), want, 'Heading colour after changing --brand');
  } finally { root.style.removeProperty('--brand'); }
});`),
      test('Changing --radius rounds everything', js`await _at(800, d => {
  const root = d.documentElement;
  root.style.setProperty('--radius', '20px');
  try {
    assertEqual(_css(_q(d, '.btn'), 'border-top-left-radius'), '20px', 'Button radius after changing --radius');
    assertEqual(_css(_q(d, '.card'), 'border-top-left-radius'), '20px', 'Card radius after changing --radius');
  } finally { root.style.removeProperty('--radius'); }
});`),
    ],
    hints: [
      'Custom property names start with two dashes and are case-sensitive.',
      '`var(--brand, teal)` uses `teal` if `--brand` isn\'t set.',
    ],
  }),

  question(L, {
    n: 16, title: 'Smooth transitions', slug: 'transitions', topic: 'motion',
    summary: 'Animate hover changes with transition, naming the properties instead of using "all".',
    question: 'Make the button\'s hover change smooth instead of instant.',
    details: [
      'On hover the button gets a darker background (`#1e40af`) and moves up 2px (`transform: translateY(-2px)`).',
      'Add `transition: background-color 200ms ease, transform 200ms ease;` to `.btn` (the normal state, not the `:hover` rule), so it animates both ways.',
      'Name the properties instead of `transition: all`, which also animates things you didn\'t mean to and costs more.',
      'Keep it short: 150–300ms feels responsive. Animate `transform` and `opacity` when you can: they\'re cheap for the browser.',
    ],
    html: `<button type="button" class="btn">Add to basket</button>`,
    css: both(`

.btn {
  font: inherit;
  padding: 0.6rem 1.2rem;
  border: 0;
  border-radius: 6px;
  background-color: #2563eb;
  color: white;
  cursor: pointer;
}`, `

.btn {
  transition: background-color 200ms ease, transform 200ms ease;
}

.btn:hover {
  background-color: #1e40af;
  transform: translateY(-2px);
}`),
    tests: [
      test('Hover darkens the button and lifts it 2px', js`await _at(800, d => {
  const b = _q(d, '.btn');
  const undo = _state(b, 'hover');
  const bg = _css(b, 'background-color'), t = _css(b, 'transform');
  undo();
  assertEqual(bg, _rgb(d, '#1e40af'), 'Background on hover');
  const m = t.match(/matrix\(([^)]+)\)/);
  assert(m && Math.abs(Number(m[1].split(',')[5]) + 2) < 0.01, 'On hover, transform should be translateY(-2px), got ' + t);
});`),
      test('background-color and transform transition', js`await _at(800, d => {
  const b = _q(d, '.btn');
  const props = _css(b, 'transition-property').split(',').map(s => s.trim());
  const times = _css(b, 'transition-duration').split(',').map(s => parseFloat(s) * (/ms/.test(s) ? 1 : 1000));
  assert(!props.includes('all'), 'Name the properties instead of transition: all');
  ['background-color', 'transform'].forEach(p => {
    const i = props.indexOf(p);
    assert(i >= 0, 'Add a transition for ' + p + ' on .btn');
    const ms = times[i % times.length];
    assert(ms >= 100 && ms <= 500, p + ' should take 100–500ms, got ' + ms + 'ms');
  });
});`),
    ],
    hints: [
      'A transition on the normal state runs both when the hover starts and when it ends.',
      'Separate several transitions with commas.',
    ],
  }),

  question(L, {
    n: 17, title: 'Transforms', slug: 'transforms', topic: 'motion',
    summary: 'Scale, rotate and translate elements with transform, and clip a zoom with overflow: hidden.',
    question: 'Add three small effects with transform.',
    details: [
      'Photo card zoom: when `.photo-card` is hovered, its image grows to `scale(1.05)`. Give `.photo-card` `overflow: hidden` so the bigger image is clipped at the card\'s edges.',
      'Plus becomes a cross: when the toggle button has `aria-expanded="true"`, its `.icon` turns `rotate(45deg)`. Styling the ARIA state keeps the look and the meaning in sync.',
      'Transforms don\'t move other elements: the space the element takes in the layout stays the same.',
    ],
    html: `<figure class="photo-card">
  <img src="${PHOTO}" alt="A bowl of soup on a wooden table" width="400" height="300">
</figure>
<button type="button" class="toggle" aria-expanded="true">
  <span class="icon" aria-hidden="true">+</span> More options
</button>`,
    css: both(`

.photo-card {
  max-width: 20rem;
  margin: 0 0 1.5rem;
  border-radius: 12px;
}

.photo-card img {
  display: block;
  width: 100%;
  height: auto;
  transition: transform 300ms ease;
}

.toggle {
  font: inherit;
  padding: 0.4rem 0.8rem;
}

.icon {
  display: inline-block;
  transition: transform 200ms ease;
}`, `

.photo-card {
  overflow: hidden;
}

.photo-card:hover img {
  transform: scale(1.05);
}

.toggle[aria-expanded="true"] .icon {
  transform: rotate(45deg);
}`),
    tests: [
      test('Hovering the card zooms the image to 1.05', js`await _at(800, d => {
  const card = _q(d, '.photo-card'), img = _q(d, '.photo-card img');
  const undo = _state(card, 'hover');
  const t = _css(img, 'transform');
  undo();
  const m = t.match(/matrix\(([^)]+)\)/);
  assert(m && Math.abs(Number(m[1].split(',')[0]) - 1.05) < 0.001, 'On card hover the image should be scale(1.05), got ' + t);
  assertEqual(_css(_q(d, '.photo-card img'), 'transform'), 'none', 'Without hover the image is not scaled');
});`),
      test('The card clips the zoomed image', js`await _at(800, d => assertEqual(_css(_q(d, '.photo-card'), 'overflow-x'), 'hidden', '.photo-card overflow'));`),
      test('The icon rotates 45° when expanded', js`await _at(800, d => {
  const icon = _q(d, '.icon'), btn = _q(d, '.toggle');
  const m = _css(icon, 'transform').match(/matrix\(([^)]+)\)/);
  assert(m, 'Rotate the icon when aria-expanded="true"');
  const [a, b] = m[1].split(',').map(Number);
  _near(Math.atan2(b, a) * 180 / Math.PI, 45, 0.5, 'Icon rotation (degrees)');
  btn.setAttribute('aria-expanded', 'false');
  _css(icon, 'transform');
  _settle(d);
  const t2 = _css(icon, 'transform');
  btn.setAttribute('aria-expanded', 'true');
  _css(icon, 'transform');
  _settle(d);
  assertEqual(t2, 'none', 'With aria-expanded="false" the icon should not rotate');
});`),
    ],
    hints: [
      'The hover is on the card but the transform is on the image: `.photo-card:hover img`.',
      'An attribute selector can match ARIA attributes: `.toggle[aria-expanded="true"]`.',
    ],
  }),

  question(L, {
    n: 18, title: 'Accessible error messages', slug: 'form-errors', topic: 'forms',
    summary: 'Connect hints and errors to a field with aria-describedby, mark it with aria-invalid, and style that state.',
    question: 'This email field shows an error, but only sighted users can tell. Connect the hint and the error to the field and style the error state.',
    details: [
      'Give the hint `id="email-hint"` and the error `id="email-error"`, then add `aria-describedby="email-hint email-error"` to the input. Screen readers read them after the label.',
      'Add `aria-invalid="true"` to the input: it tells assistive tech the value is wrong.',
      'Start the error text with `Error:` so it doesn\'t rely on colour alone (some people can\'t see red).',
      'CSS: `input[aria-invalid="true"] { border-color: #b91c1c; }` and `.error { color: #b91c1c; }`. Styling the ARIA attribute means the look can never disagree with what screen readers hear.',
    ],
    html: {
      starter: `<form action="#" novalidate>
  <label for="email">Email</label>
  <p class="hint">We'll only use it to send your receipt.</p>
  <input id="email" name="email" type="email" value="sara@">
  <p class="error">Enter an email address like name@example.com.</p>
  <button type="submit">Pay</button>
</form>`,
      solution: `<form action="#" novalidate>
  <label for="email">Email</label>
  <p class="hint" id="email-hint">We'll only use it to send your receipt.</p>
  <input id="email" name="email" type="email" value="sara@" aria-invalid="true" aria-describedby="email-hint email-error">
  <p class="error" id="email-error">Error: Enter an email address like name@example.com.</p>
  <button type="submit">Pay</button>
</form>`,
    },
    css: both(`

form {
  display: grid;
  gap: 0.25rem;
  max-width: 22rem;
}

.hint,
.error {
  margin: 0;
  font-size: 0.875rem;
}

.hint {
  color: #4b5563;
}

input {
  font: inherit;
  padding: 0.5rem;
  border: 2px solid #94a3b8;
  border-radius: 6px;
}

button {
  font: inherit;
  margin-top: 0.75rem;
  padding: 0.5rem;
}`, `

input[aria-invalid="true"] {
  border-color: #b91c1c;
}

.error {
  color: #b91c1c;
}`),
    tests: [
      test('The input is described by the hint and the error', js`const input = document.getElementById('email');
const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
assert(ids.includes('email-hint') && ids.includes('email-error'), 'Set aria-describedby="email-hint email-error" on the input');
assert(document.getElementById('email-hint') && document.getElementById('email-hint').classList.contains('hint'), 'Give the hint id="email-hint"');
assert(document.getElementById('email-error') && document.getElementById('email-error').classList.contains('error'), 'Give the error id="email-error"');`),
      test('The input is marked aria-invalid', js`assertEqual(document.getElementById('email').getAttribute('aria-invalid'), 'true', 'aria-invalid on the input');`),
      test('The error says "Error:" and is readable red', js`const text = document.querySelector('.error').textContent.trim();
assert(/^Error:/.test(text), 'Start the error text with "Error:" so it doesn\'t rely on colour');
const r = await _at(800, d => { const e = _q(d, '.error'); return [_css(e, 'color'), _bg(e), _rgb(d, '#b91c1c')]; });
assertEqual(r[0], r[2], 'Error colour');
assert(_contrast(r[0], r[1]) >= 4.5, 'The error text needs 4.5:1 contrast');`),
      test('The invalid input has a red border', js`await _at(800, d => {
  assertEqual(_css(_q(d, '#email'), 'border-top-color'), _rgb(d, '#b91c1c'), 'Invalid input border colour');
});`),
    ],
    hints: [
      '`aria-describedby` takes a space-separated list of ids, read in that order.',
      'When the error is fixed, a script would remove `aria-invalid` (or set it to `false`) and the red border goes away by itself.',
    ],
  }),

  question(L, {
    n: 19, title: 'Responsive images', slug: 'responsive-images', topic: 'images',
    summary: 'Let the browser pick an image size with srcset and sizes, switch crops with <picture>, and crop thumbnails with object-fit.',
    question: 'Help the browser download the right image for each screen.',
    details: [
      'Article photo: add `srcset` with three widths and `sizes`: `srcset="photo-480.jpg 480w, photo-960.jpg 960w, photo-1440.jpg 1440w"` (use the image address given in the starter for each) and `sizes="(min-width: 800px) 50vw, 100vw"`. The browser picks the smallest file that looks sharp, saving data on phones.',
      'Hero: wrap the hero `<img>` in a `<picture>` and add `<source media="(min-width: 800px)" srcset="…wide image…">` before it. Wide screens get the wide crop; the `<img>` is the fallback and still needs its `alt`.',
      'Thumbnails: `.thumb { width: 100%; aspect-ratio: 1; object-fit: cover; }`, square crops that fill their cell without stretching.',
    ],
    widths: true,
    html: {
      starter: `<!-- Use these image addresses: -->
<!-- photo (all three srcset sizes): ${PHOTO} -->
<!-- wide hero: ${BANNER} -->
<img class="hero" src="${PORTRAIT}" alt="The team on the office steps">
<img class="photo" src="${PHOTO}" alt="Lunch on the terrace" width="480" height="360">
<div class="thumbs">
  <img class="thumb" src="${PHOTO}" alt="Soup">
  <img class="thumb" src="${BANNER}" alt="Lake">
  <img class="thumb" src="${PORTRAIT}" alt="Portrait">
</div>`,
      solution: `<picture>
  <source media="(min-width: 800px)" srcset="${BANNER}">
  <img class="hero" src="${PORTRAIT}" alt="The team on the office steps">
</picture>
<img class="photo" src="${PHOTO}" alt="Lunch on the terrace" width="480" height="360"
  srcset="${PHOTO} 480w, ${PHOTO} 960w, ${PHOTO} 1440w"
  sizes="(min-width: 800px) 50vw, 100vw">
<div class="thumbs">
  <img class="thumb" src="${PHOTO}" alt="Soup">
  <img class="thumb" src="${BANNER}" alt="Lake">
  <img class="thumb" src="${PORTRAIT}" alt="Portrait">
</div>`,
    },
    css: both(`

img {
  max-width: 100%;
  height: auto;
  display: block;
}

.hero {
  width: 100%;
  margin-bottom: 1rem;
}

.thumbs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  max-width: 24rem;
  margin-top: 1rem;
}`, `

.thumb {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}`),
    tests: [
      test('The photo has a srcset of widths and sizes', js`const img = document.querySelector('img.photo');
const cands = (img.getAttribute('srcset') || '').split(/,\s+/).filter(Boolean);
assert(cands.length >= 3, 'Give the photo a srcset with three candidates');
assert(cands.every(c => /\s\d+w$/.test(c.trim())), 'Each srcset candidate needs a width like 480w');
assert(/\(min-width:\s*800px\)\s*50vw\s*,\s*100vw/.test(img.getAttribute('sizes') || ''), 'Set sizes="(min-width: 800px) 50vw, 100vw"');`),
      test('The hero is a <picture> with a wide source', js`const img = document.querySelector('img.hero');
const pic = img.closest('picture');
assert(pic, 'Wrap the hero <img> in a <picture>');
const src = pic.querySelector('source');
assert(src && /\(min-width:\s*800px\)/.test(src.getAttribute('media') || ''), 'Add <source media="(min-width: 800px)" …> inside the <picture>');
assert(src.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING, 'The <source> goes before the <img>');
assert((img.getAttribute('alt') || '').trim(), 'The <img> keeps its alt text');`),
      test('Thumbnails are square crops', js`await _at(1000, d => {
  _qa(d, '.thumb').forEach(t => {
    const r = _r(t);
    _near(r.height, r.width, 1, 'Thumbnail height should equal its width (px)');
    assertEqual(_css(t, 'object-fit'), 'cover', 'Thumbnail object-fit');
  });
});`),
    ],
    hints: [
      'In `srcset`, `480w` tells the browser the file is 480 pixels wide; `sizes` tells it how wide the image will be shown.',
      'Without `object-fit: cover`, a square box would squash the wide image.',
    ],
  }),

  question(L, {
    n: 20, title: 'Lower specificity with :where() and :is()', slug: 'where-is', topic: 'cascade',
    summary: 'Use :where() for easy-to-override base styles and :is() to shorten grouped selectors.',
    question: 'The red "Delete" button stays grey because a card rule is too specific. Fix it with :where(), then tidy the heading rule with :is().',
    details: [
      '`.card .btn` (0, 2, 0) beats `.btn-danger` (0, 1, 0). Rewrite it as `:where(.card) .btn`. Everything inside `:where()` counts as zero, so it becomes (0, 1, 0), and the later `.btn-danger` rule wins.',
      'The Delete button is then `#b91c1c`; the Save button stays `#e5e7eb`.',
      'Replace the long `.card h2, .card h3, .card h4` selector with `.card :is(h2, h3, h4)`. `:is()` takes the specificity of its most specific argument, so it behaves the same, just shorter.',
      'No `!important`.',
    ],
    html: `<article class="card">
  <h2>Project files</h2>
  <h3>report-final.docx</h3>
  <button type="button" class="btn">Save</button>
  <button type="button" class="btn btn-danger">Delete</button>
</article>`,
    css: {
      starter: BASE + `

.card h2,
.card h3,
.card h4 {
  color: #0f172a;
  margin: 0 0 0.5rem;
}

.card .btn {
  font: inherit;
  padding: 0.4rem 0.9rem;
  border: 0;
  border-radius: 6px;
  background-color: #e5e7eb;
  color: #111827;
}

.btn-danger {
  background-color: #b91c1c;
  color: white;
}`,
      solution: BASE + `

.card :is(h2, h3, h4) {
  color: #0f172a;
  margin: 0 0 0.5rem;
}

:where(.card) .btn {
  font: inherit;
  padding: 0.4rem 0.9rem;
  border: 0;
  border-radius: 6px;
  background-color: #e5e7eb;
  color: #111827;
}

.btn-danger {
  background-color: #b91c1c;
  color: white;
}`,
    },
    tests: [
      test('Delete is red and Save stays grey', js`await _at(800, d => {
  assertEqual(_css(_q(d, '.btn-danger'), 'background-color'), _rgb(d, '#b91c1c'), 'Delete button background');
  assertEqual(_css(_q(d, '.btn-danger'), 'color'), 'rgb(255, 255, 255)', 'Delete button text');
  assertEqual(_css(_q(d, '.btn:not(.btn-danger)'), 'background-color'), _rgb(d, '#e5e7eb'), 'Save button background');
});`),
      test('The card button rule uses :where()', js`assert(_rules(document).some(r => /:where\(\s*\.card\s*\)\s*\.btn/.test(r.selector)), 'Write the button rule as :where(.card) .btn');
assert(!/!\s*important/i.test(_cssText()), 'No !important');`),
      test('The heading rule uses :is()', js`assert(_rules(document).some(r => /\.card\s+:is\(/.test(r.selector)), 'Write the heading rule as .card :is(h2, h3, h4)');
await _at(800, d => ['h2', 'h3'].forEach(h => assertEqual(_css(_q(d, h), 'color'), _rgb(d, '#0f172a'), h + ' colour')));`),
    ],
    hints: [
      '`:where()` is how CSS resets and libraries keep their styles easy to override.',
      'Specificity of `.card :is(h2, h3, h4)` is (0, 1, 1), the same as `.card h2`.',
    ],
  }),

  question(L, {
    n: 21, title: 'Truncate long text', slug: 'text-overflow', topic: 'typography',
    summary: 'Cut a title to one line with an ellipsis, and clamp an excerpt to three lines.',
    question: 'Keep the cards tidy when titles and excerpts are long.',
    details: [
      'One-line title with "…": `.card__title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`. All three are needed.',
      'Three-line excerpt: `.card__excerpt { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }`. Despite the prefix, this works in every modern browser.',
      'The full text is still in the HTML, so screen readers and search engines get all of it. Make sure the full text is available somewhere, for example on the article page.',
    ],
    html: `<article class="card">
  <h2 class="card__title">How we rebuilt our entire design system in six weeks without stopping work on new features</h2>
  <p class="card__excerpt">It started with a simple question from a new designer: which of our four button styles should I use? Nobody knew. We had grown fast, and every team had made its own components. This is the story of how we brought them together, what we learned about naming, and why we threw away our first version.</p>
</article>`,
    css: both(`

.card {
  max-width: 20rem;
  padding: 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.card__title {
  font-size: 1.125rem;
  line-height: 1.4;
  margin: 0 0 0.5rem;
}

.card__excerpt {
  margin: 0;
  line-height: 1.5;
}`, `

.card__title {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card__excerpt {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}`),
    tests: [
      test('The title is one line ending in an ellipsis', js`await _at(800, d => {
  const t = _q(d, '.card__title');
  _near(_r(t).height, _px(t, 'line-height'), 1, 'Title height should be one line (px)');
  assertEqual(_css(t, 'text-overflow'), 'ellipsis', 'Title text-overflow');
  assertEqual(_css(t, 'overflow-x'), 'hidden', 'Title overflow');
});`),
      test('The excerpt shows three lines', js`await _at(800, d => {
  const p = _q(d, '.card__excerpt');
  _near(_r(p).height, 3 * _px(p, 'line-height'), 2, 'Excerpt height should be three lines (px)');
});`),
      test('The full text is still in the page', js`assert(/first version\.$/.test(document.querySelector('.card__excerpt').textContent.trim()), 'Keep the whole excerpt in the HTML: CSS only hides the rest');`),
    ],
    hints: [
      '`text-overflow` only works when the text can\'t wrap (`nowrap`) and the overflow is hidden.',
      'The excerpt height is line-height × 3: 1.5 × 16px × 3 = 72px.',
    ],
  }),

  question(L, {
    n: 22, title: 'min(), max() and calc()', slug: 'css-math', topic: 'units',
    summary: 'Size a page container and its padding with min(), max() and calc() instead of breakpoints.',
    question: 'Size the page container with CSS math, so it works on any screen without media queries.',
    details: [
      '`.container`: `width: min(100% - 2rem, 60rem)` and `margin-inline: auto`. On a phone it\'s the screen width minus 1rem each side; on a big screen it stops at 60rem (960px).',
      '`.container`: `padding-block: max(1rem, 4vw)`, never less than 1rem, more on wide screens.',
      '`.sidebar-note`: `width: calc(100% - 3rem)`. `calc()` mixes units; `min()` and `max()` accept calculations directly.',
    ],
    widths: true,
    html: `<div class="container">
  <h1>Release notes</h1>
  <p>Version 4.2 brings faster search and a new export button.</p>
  <p class="sidebar-note">Tip: you can export to CSV or PDF.</p>
</div>`,
    css: {
      starter: BASE + `

body {
  padding: 0;
  background: #f8fafc;
}

.container {
  width: 960px;
  margin: 0 auto;
  background: white;
}

.sidebar-note {
  background: #ecfeff;
  padding: 0.5rem 1rem;
}`,
      solution: BASE + `

body {
  padding: 0;
  background: #f8fafc;
}

.container {
  width: min(100% - 2rem, 60rem);
  margin-inline: auto;
  padding-block: max(1rem, 4vw);
  background: white;
}

.sidebar-note {
  width: calc(100% - 3rem);
  background: #ecfeff;
  padding: 0.5rem 1rem;
}`,
    },
    tests: [
      test('The container is the screen minus 2rem on a phone', js`await _at(360, d => {
  _near(_r(_q(d, '.container')).width, 328, 0.5, 'Container width at 360px (px)');
  _noScroll(d);
});`),
      test('The container stops at 60rem and is centred', js`await _at(1400, d => {
  const r = _r(_q(d, '.container'));
  _near(r.width, 960, 0.5, 'Container width at 1400px (px)');
  _near(r.left, 1400 - r.right, 1, 'Space on each side (px)');
});`),
      test('The vertical padding is max(1rem, 4vw)', js`await _at(360, d => _near(_px(_q(d, '.container'), 'padding-top'), 16, 0.3, 'Padding at 360px: 1rem (px)'));
await _at(1400, d => _near(_px(_q(d, '.container'), 'padding-top'), 56, 0.3, 'Padding at 1400px: 4vw (px)'));`),
      test('The note is 3rem narrower than the container', js`await _at(1000, d => {
  const c = _q(d, '.container');
  const inner = _r(c).width - _px(c, 'padding-left') - _px(c, 'padding-right');
  _near(_r(_q(d, '.sidebar-note')).width, inner - 48, 0.5, 'Note width (px)');
});`),
    ],
    hints: [
      '`min(A, B)` picks the smaller value: on a phone `100% - 2rem` is smaller, on a big screen `60rem` is.',
      'Inside `calc()` the `+` and `-` signs need spaces around them.',
    ],
  }),

  question(L, {
    n: 23, title: 'Visually hidden text and a skip link', slug: 'skip-link', topic: 'accessibility',
    summary: 'Hide text from the eye but not from screen readers, and add a skip link that appears on focus.',
    question: 'Make the icon-only button understandable to screen readers, and let keyboard users skip the navigation.',
    details: [
      'Write a `.visually-hidden` class: hidden on screen, still read aloud. `display: none` would hide it from screen readers too. Use the standard pattern below.',
      'Put `<span class="visually-hidden">Search</span>` inside the icon button, so its accessible name is "Search".',
      'Add `<a class="skip-link" href="#main">Skip to main content</a>` as the **first** element in `<body>`, and give `<main>` `id="main"`.',
      'The skip link sits off-screen (`position: absolute; top: -3rem; left: 1rem;`) and slides in when focused (`.skip-link:focus { top: 1rem; }`). Keyboard users press Tab once and can jump past the navigation.',
    ],
    example: '.visually-hidden {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  margin: -1px;\n  padding: 0;\n  overflow: hidden;\n  clip-path: inset(50%);\n  white-space: nowrap;\n  border: 0;\n}',
    html: {
      starter: `<header class="top">
  <nav aria-label="Main">
    <a href="#news">News</a>
    <a href="#sport">Sport</a>
    <a href="#weather">Weather</a>
  </nav>
  <button type="button" class="icon-btn">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2"/></svg>
  </button>
</header>
<main>
  <h1>Today's headlines</h1>
  <p>Rain is expected in the afternoon.</p>
</main>`,
      solution: `<a class="skip-link" href="#main">Skip to main content</a>
<header class="top">
  <nav aria-label="Main">
    <a href="#news">News</a>
    <a href="#sport">Sport</a>
    <a href="#weather">Weather</a>
  </nav>
  <button type="button" class="icon-btn">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2"/></svg>
    <span class="visually-hidden">Search</span>
  </button>
</header>
<main id="main">
  <h1>Today's headlines</h1>
  <p>Rain is expected in the afternoon.</p>
</main>`,
    },
    css: both(`

.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.top nav a {
  margin-right: 1rem;
}

.icon-btn {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
}`, `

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
}

.skip-link {
  position: absolute;
  top: -3rem;
  left: 1rem;
  padding: 0.5rem 1rem;
  background: #111827;
  color: white;
}

.skip-link:focus {
  top: 1rem;
}`),
    tests: [
      test('The icon button is named "Search"', js`const b = document.querySelector('.icon-btn');
const span = b.querySelector('.visually-hidden');
assert(span && span.textContent.trim() === 'Search', 'Add <span class="visually-hidden">Search</span> inside the button');
await _at(800, d => {
  const s = _q(d, '.icon-btn .visually-hidden'), r = _r(s);
  assert(_css(s, 'display') !== 'none' && _css(s, 'visibility') !== 'hidden', 'Don\'t use display: none or visibility: hidden: screen readers would skip it');
  assert(r.width <= 1 && r.height <= 1, 'The hidden text should take 1px or less, got ' + r.width + ' × ' + r.height);
  assert(_r(_q(d, '.icon-btn')).width < 60, 'The button should stay icon-sized');
});`),
      test('The skip link comes first and targets <main>', js`const first = document.body.querySelector('a, button, input, select, textarea');
assert(first && first.classList.contains('skip-link'), 'Make the skip link the first focusable element in <body>');
assertEqual(first.getAttribute('href'), '#main', 'Skip link href');
const main = document.getElementById('main');
assert(main && main.tagName === 'MAIN', 'Give <main> id="main"');`),
      test('The skip link is hidden until it gets focus', js`await _at(800, d => {
  const s = _q(d, '.skip-link');
  assert(_r(s).bottom <= 0, 'Move the skip link off-screen (above the top) when it isn\'t focused');
  const undo = _state(s, 'focus', 'focus-visible');
  const r = _r(s);
  undo();
  assert(r.top >= 0 && r.bottom <= 900 && r.height > 0, 'When focused, the skip link should be on screen');
});`),
    ],
    hints: [
      'Never hide a focusable element with `display: none` if it should be reachable: the skip link moves instead.',
      'Press Tab in the Preview to see the skip link appear.',
    ],
  }),

  question(L, {
    n: 24, title: 'A form that adapts its layout', slug: 'form-layout', topic: 'responsive',
    summary: 'Stack labels above fields on phones and put them side by side on wider screens with grid.',
    question: 'Lay out this settings form: labels above the fields on phones, beside them from 700px.',
    details: [
      'Each `.field` is a grid with `gap: 0.25rem`, so on phones the label sits on top and the input fills the width.',
      'From `@media (min-width: 700px)`: `.field { grid-template-columns: 10rem 1fr; align-items: center; }`, a fixed label column and a flexible field column.',
      'Labels above fields are the easiest to scan on phones, and they never get cut off.',
    ],
    widths: true,
    html: `<form class="settings" action="#">
  <div class="field">
    <label for="display-name">Display name</label>
    <input id="display-name" name="display-name">
  </div>
  <div class="field">
    <label for="city">City</label>
    <input id="city" name="city">
  </div>
  <div class="field">
    <label for="lang">Language</label>
    <select id="lang" name="lang"><option>English</option><option>Amharic</option></select>
  </div>
</form>`,
    css: both(`

.settings {
  max-width: 40rem;
}

.field {
  margin-bottom: 1rem;
}

input,
select {
  font: inherit;
  padding: 0.5rem;
  border: 1px solid #94a3b8;
  border-radius: 6px;
}`, `

.field {
  display: grid;
  gap: 0.25rem;
}

@media (min-width: 700px) {
  .field {
    grid-template-columns: 10rem 1fr;
    align-items: center;
  }
}`),
    tests: [
      test('On a phone labels sit above full-width fields', js`await _at(360, d => {
  _qa(d, '.field').forEach(f => {
    const l = _r(_q(f, 'label')), i = _r(_q(f, 'input, select'));
    assert(l.bottom <= i.top + 1, 'At 360px the label should be above its field');
    _near(i.width, _r(f).width, 1, 'At 360px the field should fill the width (px)');
  });
  _noScroll(d);
});`),
      test('From 700px labels sit beside the fields', js`await _at(1000, d => {
  _qa(d, '.field').forEach(f => {
    const l = _r(_q(f, 'label')), i = _r(_q(f, 'input, select'));
    assert(l.right <= i.left + 1, 'At 1000px the label should be to the left of its field');
    _near((l.top + l.bottom) / 2, (i.top + i.bottom) / 2, 2, 'Label and field should be centred on the same line (px)');
    _near(i.left - _r(f).left - _px(f, 'column-gap'), 160, 1.5, 'The label column should be 10rem (px)');
  });
});`),
    ],
    hints: [
      'A grid with one column (the default) stacks its children, exactly what phones need.',
      'All three fields line up because each `.field` uses the same `10rem` column.',
    ],
  }),

  question(L, {
    n: 25, title: 'Mini project: a pricing section', slug: 'pricing', topic: 'project',
    summary: 'Combine grid, flexbox, custom properties and states to build a responsive pricing section.',
    question: 'Build the layout of this pricing section, which has three plans.',
    details: [
      'Define `--brand: #4338ca` on `:root`, and use it for the featured plan\'s border and the buttons\' background.',
      '`.plans`: a grid with `repeat(auto-fit, minmax(16rem, 1fr))` and `gap: 1.5rem`, giving one column on phones and three on laptops.',
      'Each `.plan` is a flex column (`display: flex; flex-direction: column`). Its button gets `margin-top: auto`, so all three buttons line up at the bottom even though the plans have different feature lists.',
      '`.plan--featured`: `border: 2px solid var(--brand)`.',
      'The feature lists have no bullets and no left padding. The buttons fill the plan\'s width.',
    ],
    widths: true,
    minutes: 25,
    html: `<section class="plans">
  <article class="plan">
    <h2>Starter</h2>
    <p class="price">€0</p>
    <ul class="features"><li>1 project</li><li>Community help</li></ul>
    <a class="btn" href="#starter">Choose Starter</a>
  </article>
  <article class="plan plan--featured">
    <h2>Team</h2>
    <p class="price">€12</p>
    <ul class="features"><li>10 projects</li><li>Shared folders</li><li>Email help</li><li>Version history</li></ul>
    <a class="btn" href="#team">Choose Team</a>
  </article>
  <article class="plan">
    <h2>Business</h2>
    <p class="price">€29</p>
    <ul class="features"><li>Unlimited projects</li><li>Single sign-on</li><li>Phone help</li></ul>
    <a class="btn" href="#business">Choose Business</a>
  </article>
</section>`,
    css: {
      starter: BASE + `

.plan {
  padding: 1.5rem;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
}

.price {
  font-size: 2rem;
  font-weight: 700;
  margin: 0;
}

.btn {
  padding: 0.6rem 1rem;
  border-radius: 6px;
  color: white;
  text-align: center;
  text-decoration: none;
}`,
      solution: `:root {
  --brand: #4338ca;
}

` + BASE + `

.plans {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 1.5rem;
}

.plan {
  display: flex;
  flex-direction: column;
  padding: 1.5rem;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
}

.plan--featured {
  border: 2px solid var(--brand);
}

.price {
  font-size: 2rem;
  font-weight: 700;
  margin: 0;
}

.features {
  list-style: none;
  padding: 0;
}

.btn {
  margin-top: auto;
  padding: 0.6rem 1rem;
  border-radius: 6px;
  background-color: var(--brand);
  color: white;
  text-align: center;
  text-decoration: none;
}

.btn:hover {
  background-color: #3730a3;
}`,
    },
    tests: [
      test('One column on a phone, three on a laptop', js`const cols = async w => _at(w, d => { const p = _qa(d, '.plan').map(_r); return p.filter(r => Math.abs(r.top - p[0].top) < 1).length; });
assertEqual(await cols(360), 1, 'Plans per row at 360px');
assertEqual(await cols(1000), 3, 'Plans per row at 1000px');
await _at(360, d => _noScroll(d));`),
      test('The buttons line up at the bottom', js`await _at(1000, d => {
  const plans = _qa(d, '.plan');
  const bottoms = plans.map(p => _r(_q(p, '.btn')).bottom);
  bottoms.forEach(b => _near(b, bottoms[0], 1, 'Button bottoms should line up (px)'));
  plans.forEach(p => _near(_r(_q(p, '.btn')).width, _r(p).width - _px(p, 'padding-left') - _px(p, 'padding-right') - _px(p, 'border-left-width') * 2, 1, 'The button should fill the plan width (px)'));
});`),
      test('The featured border and buttons use --brand', js`await _at(1000, d => {
  const root = d.documentElement;
  root.style.setProperty('--brand', '#be123c');
  try {
    const want = _rgb(d, '#be123c'), f = _q(d, '.plan--featured');
    assertEqual(_css(f, 'border-top-color'), want, 'Featured border colour after changing --brand');
    assertEqual(_px(f, 'border-top-width'), 2, 'Featured border width (px)');
    assertEqual(_css(_q(d, '.btn'), 'background-color'), want, 'Button background after changing --brand');
  } finally { root.style.removeProperty('--brand'); }
});`),
      test('The feature lists have no bullets', js`await _at(1000, d => _qa(d, '.features').forEach(u => {
  assertEqual(_css(u, 'list-style-type'), 'none', 'Feature list bullets');
  assertEqual(_px(u, 'padding-left'), 0, 'Feature list left padding (px)');
}));`),
    ],
    hints: [
      'Grid makes the three plans equally tall; flexbox inside each plan pushes its button to the bottom.',
      '`margin-top: auto` in a flex column takes all the free space above the item.',
    ],
  }),
];
