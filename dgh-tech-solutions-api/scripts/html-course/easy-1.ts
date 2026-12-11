/** Easy (Beginner) questions 1–13: HTML first. Page setup, text, links, images, lists, tables, landmarks, forms. */
import { js, question, test, type HtmlExercise } from './build';
import { DIVIDER, PHOTO } from './assets';

const L = 'Beginner' as const;
const BASE = `body {
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}`;

export const easyPart1: HtmlExercise[] = [
  question(L, {
    n: 1, title: 'Set up a proper page', slug: 'page-skeleton', topic: 'document',
    summary: 'Give a page its language, character set, viewport and title: the lines every page needs.',
    question: 'This page has an empty <head>. Fill in the lines every web page needs.',
    details: [
      'Add `lang="en"` to the `<html>` element, so screen readers and translators know the language.',
      'In `<head>`, add `<meta charset="utf-8">` so every character (é, ü, 你) shows correctly.',
      'Add `<meta name="viewport" content="width=device-width, initial-scale=1">` so phones show the page at their real width instead of a zoomed-out desktop page.',
      'Add a `<title>` with the text `My first page`: it\'s the text in the browser tab, in bookmarks and in search results.',
    ],
    example: '<!doctype html>\n<html lang="…">\n<head>\n  <meta charset="…">\n  …\n</head>',
    exampleLang: 'html',
    html: {
      starter: `<!doctype html>
<html>
<head>
</head>
<body>
  <h1>Hello, web</h1>
  <p>This is my first page.</p>
</body>
</html>`,
      solution: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>My first page</title>
</head>
<body>
  <h1>Hello, web</h1>
  <p>This is my first page.</p>
</body>
</html>`,
    },
    css: BASE,
    tests: [
      test('The <html> element has lang="en"', js`const lang = document.documentElement.getAttribute('lang');
assert(lang, 'Add a lang attribute to <html>: <html lang="en">');
assert(/^en(-|$)/i.test(lang), 'lang should be "en" (English), got "' + lang + '"');`),
      test('The page declares the UTF-8 character set', js`const m = document.querySelector('meta[charset]');
assert(m, 'Add <meta charset="utf-8"> inside <head>');
assert(/^utf-?8$/i.test(m.getAttribute('charset')), 'The charset should be utf-8, got "' + m.getAttribute('charset') + '"');`),
      test('The page has a mobile viewport meta tag', js`const m = document.querySelector('meta[name="viewport"]');
assert(m, 'Add <meta name="viewport" content="width=device-width, initial-scale=1">');
const c = (m.getAttribute('content') || '').replace(/\s+/g, '');
assert(/width=device-width/.test(c), 'The viewport content needs width=device-width');
assert(/initial-scale=1(\.0)?(,|$)/.test(c), 'The viewport content needs initial-scale=1');`),
      test('The page title is "My first page"', js`assert(document.title.trim(), 'Add a <title> inside <head>');
assertEqual(document.title.trim(), 'My first page', 'The title');`),
    ],
    hints: [
      'Everything except `lang` goes between `<head>` and `</head>`.',
      'The viewport line is the same on almost every site: copy it exactly as shown.',
      'The `<title>` is not shown on the page itself, only in the browser tab.',
    ],
  }),

  question(L, {
    n: 2, title: 'Give the page a heading outline', slug: 'headings', topic: 'text',
    summary: 'Turn fake headings into real <h1>–<h3> elements and paragraphs, with no skipped levels.',
    question: 'The "headings" on this page are just bold or big text. Rebuild the page with real headings and paragraphs.',
    details: [
      'One `<h1>` for the page: `Learning to cook`.',
      'An `<h2>` for each section: `Tools`, `Ingredients` and `First recipe`.',
      'Inside "First recipe", an `<h3>` for each step: `Prepare` and `Cook`.',
      'Put every sentence in a `<p>`. Don\'t skip levels (no `<h3>` straight after the `<h1>`).',
      'Headings are for structure, not size: screen-reader users jump between them like a table of contents. Change the size with CSS, never by picking a different level.',
    ],
    html: {
      starter: `<div class="title">Learning to cook</div>
<div>Cooking at home saves money and is fun.</div>
<b>Tools</b>
<div>A sharp knife, a cutting board and one good pan.</div>
<b>Ingredients</b>
<div>Start with eggs, rice, vegetables and olive oil.</div>
<b>First recipe</b>
<i>Prepare</i>
<div>Wash and chop the vegetables.</div>
<i>Cook</i>
<div>Fry everything in the pan for five minutes.</div>`,
      solution: `<h1>Learning to cook</h1>
<p>Cooking at home saves money and is fun.</p>
<h2>Tools</h2>
<p>A sharp knife, a cutting board and one good pan.</p>
<h2>Ingredients</h2>
<p>Start with eggs, rice, vegetables and olive oil.</p>
<h2>First recipe</h2>
<h3>Prepare</h3>
<p>Wash and chop the vegetables.</p>
<h3>Cook</h3>
<p>Fry everything in the pan for five minutes.</p>`,
    },
    css: {
      starter: BASE + `

.title {
  font-size: 2rem;
  font-weight: bold;
}`,
      solution: BASE,
    },
    tests: [
      test('There is exactly one <h1>: "Learning to cook"', js`const h1 = document.querySelectorAll('h1');
assert(h1.length === 1, 'The page needs exactly one <h1>, found ' + h1.length);
assertEqual(h1[0].textContent.trim(), 'Learning to cook', 'The <h1> text');`),
      test('The sections are <h2>: Tools, Ingredients, First recipe', js`const h2 = Array.from(document.querySelectorAll('h2')).map(h => h.textContent.trim());
assertEqual(h2, ['Tools', 'Ingredients', 'First recipe'], 'The <h2> headings');`),
      test('The steps are <h3> inside "First recipe"', js`const h3 = Array.from(document.querySelectorAll('h3'));
assertEqual(h3.map(h => h.textContent.trim()), ['Prepare', 'Cook'], 'The <h3> headings');
const recipe = Array.from(document.querySelectorAll('h2')).find(h => h.textContent.trim() === 'First recipe');
assert(recipe && h3.every(h => recipe.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING), 'The <h3> steps should come after the "First recipe" heading');`),
      test('No heading levels are skipped', js`const hs = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'));
assert(hs.length && hs[0].tagName === 'H1', 'The first heading should be the <h1>');
let prev = 1;
for (const h of hs) {
  const lvl = Number(h.tagName[1]);
  assert(lvl <= prev + 1, '<' + h.tagName.toLowerCase() + '> "' + h.textContent.trim() + '" skips a level: it follows an <h' + prev + '>');
  prev = lvl;
}`),
      test('Every sentence is in a <p>', js`const ps = Array.from(document.querySelectorAll('p')).map(p => p.textContent.trim());
['Cooking at home saves money and is fun.', 'Wash and chop the vegetables.', 'Fry everything in the pan for five minutes.'].forEach(s =>
  assert(ps.includes(s), 'Put "' + s + '" in its own <p>'));
assert(ps.length >= 5, 'Each of the 5 sentences should be a <p>, found ' + ps.length);`),
    ],
    hints: [
      'Replace `<div class="title">` with `<h1>`, each `<b>` with `<h2>`, each `<i>` with `<h3>` and each sentence `<div>` with `<p>`.',
      'Headings already look big and bold by default, so the `.title` rule is no longer needed.',
    ],
  }),

  question(L, {
    n: 3, title: 'Mark up meaning in text', slug: 'text-semantics', topic: 'text',
    summary: 'Use <strong>, <em>, <q>, <abbr> and <time> to say what words mean, not just how they look.',
    question: 'Add meaning to the words in this short article with the right inline elements.',
    details: [
      'Wrap `early` in `<em>`: stress, the way you\'d say it out loud.',
      'Wrap `must bring water` in `<strong>`: it\'s important. (`<b>` and `<i>` only change the look; `<strong>` and `<em>` carry meaning.)',
      'Wrap `Leave nothing but footprints.` in `<q>`, a short quotation. The browser adds the quote marks.',
      'Wrap `PCT` in `<abbr title="Pacific Crest Trail">` so people can find out what it stands for.',
      'Wrap `14 March 2027` in `<time datetime="2027-03-14">`, a date that machines (calendars, search engines) can read.',
    ],
    html: {
      starter: `<article>
  <h1>Pack for the hike</h1>
  <p>Start early. You must bring water: the trail has no taps.</p>
  <p>The guide says it best: Leave nothing but footprints.</p>
  <p>The hike follows the PCT for 12 km and starts on 14 March 2027.</p>
</article>`,
      solution: `<article>
  <h1>Pack for the hike</h1>
  <p>Start <em>early</em>. You <strong>must bring water</strong>: the trail has no taps.</p>
  <p>The guide says it best: <q>Leave nothing but footprints.</q></p>
  <p>The hike follows the <abbr title="Pacific Crest Trail">PCT</abbr> for 12 km and starts on <time datetime="2027-03-14">14 March 2027</time>.</p>
</article>`,
    },
    css: BASE,
    tests: [
      test('"early" is in <em> and "must bring water" in <strong>', js`const em = document.querySelector('em'), strong = document.querySelector('strong');
assert(em && em.textContent.trim() === 'early', 'Wrap just the word "early" in <em>');
assert(strong && strong.textContent.trim() === 'must bring water', 'Wrap "must bring water" in <strong>');`),
      test('The quotation is in <q>', js`const q = document.querySelector('q');
assert(q, 'Wrap "Leave nothing but footprints." in <q>');
assert(/^Leave nothing but footprints\.?$/.test(q.textContent.trim()), 'The <q> should contain the quote, got "' + q.textContent.trim() + '"');`),
      test('PCT is an <abbr> that explains itself', js`const a = document.querySelector('abbr');
assert(a && a.textContent.trim() === 'PCT', 'Wrap "PCT" in <abbr>');
assertEqual(a.getAttribute('title'), 'Pacific Crest Trail', 'The <abbr> title');`),
      test('The date is a machine-readable <time>', js`const t = document.querySelector('time');
assert(t && t.textContent.trim() === '14 March 2027', 'Wrap "14 March 2027" in <time>');
assertEqual(t.getAttribute('datetime'), '2027-03-14', 'The datetime attribute (year-month-day)');`),
    ],
    hints: [
      'Inline elements go around words inside the `<p>`: `You <strong>must bring water</strong>: …`.',
      'The `datetime` format is year-month-day with two digits for month and day: `2027-03-14`.',
    ],
  }),

  question(L, {
    n: 4, title: 'Add links that make sense', slug: 'links', topic: 'links',
    summary: 'Link to sections of the page, an email address and another site, with link text that says where it goes.',
    question: 'Add the links this bakery page needs.',
    details: [
      'In the `<nav>`, add a link `Menu` to the menu section (`href="#menu"`) and a link `Contact` to the contact section (`href="#contact"`). A `#` link jumps to the element with that `id`.',
      'Make `Write to us` a link to `mailto:hello@example.com`, which opens the visitor\'s email app.',
      'Replace `click here for our partner farm` with `visit our partner farm`, where only `our partner farm` is a link to `https://example.com/farm`. Link text should make sense on its own: screen-reader users often list all links, and "click here" tells them nothing.',
      'That partner link goes to another site: open it in a new tab with `target="_blank"` and add `rel="noopener noreferrer"`, which stops the new page from controlling yours.',
    ],
    html: {
      starter: `<header>
  <h1>Ada's bakery</h1>
  <nav>
    <!-- Add the two links here -->
  </nav>
</header>
<main>
  <section id="menu">
    <h2>Menu</h2>
    <p>Bread, cakes and pastries, baked every morning.</p>
  </section>
  <section id="contact">
    <h2>Contact</h2>
    <p>Write to us, or click here for our partner farm.</p>
  </section>
</main>`,
      solution: `<header>
  <h1>Ada's bakery</h1>
  <nav>
    <a href="#menu">Menu</a>
    <a href="#contact">Contact</a>
  </nav>
</header>
<main>
  <section id="menu">
    <h2>Menu</h2>
    <p>Bread, cakes and pastries, baked every morning.</p>
  </section>
  <section id="contact">
    <h2>Contact</h2>
    <p><a href="mailto:hello@example.com">Write to us</a>, or visit <a href="https://example.com/farm" target="_blank" rel="noopener noreferrer">our partner farm</a>.</p>
  </section>
</main>`,
    },
    css: BASE + `

nav a {
  margin-right: 1rem;
}`,
    tests: [
      test('The nav links jump to #menu and #contact', js`const links = Array.from(document.querySelectorAll('nav a'));
const find = t => links.find(a => a.textContent.trim() === t);
assert(find('Menu'), 'Add a link with the text "Menu" inside <nav>');
assert(find('Contact'), 'Add a link with the text "Contact" inside <nav>');
assertEqual(find('Menu').getAttribute('href'), '#menu', 'The Menu link href');
assertEqual(find('Contact').getAttribute('href'), '#contact', 'The Contact link href');
links.forEach(a => { const h = a.getAttribute('href') || ''; if (h.startsWith('#')) assert(document.getElementById(h.slice(1)), 'Nothing on the page has id="' + h.slice(1) + '"'); });`),
      test('"Write to us" is a mailto: link', js`const a = Array.from(document.querySelectorAll('a')).find(x => x.textContent.trim() === 'Write to us');
assert(a, 'Make "Write to us" a link');
assertEqual(a.getAttribute('href'), 'mailto:hello@example.com', 'Its href');`),
      test('The partner link has descriptive text', js`const a = document.querySelector('a[href="https://example.com/farm"]');
assert(a, 'Add a link to https://example.com/farm');
assertEqual(a.textContent.trim(), 'our partner farm', 'The link text');
assert(!/click here/i.test(document.querySelector('#contact').textContent), 'Remove "click here": say where the link goes instead');`),
      test('The external link opens safely in a new tab', js`const a = document.querySelector('a[href="https://example.com/farm"]');
assert(a, 'Add a link to https://example.com/farm');
assertEqual(a.getAttribute('target'), '_blank', 'Its target');
const rel = (a.getAttribute('rel') || '').split(/\s+/);
assert(rel.includes('noopener'), 'Add rel="noopener noreferrer" to the link that opens a new tab');`),
    ],
    hints: [
      'A link is `<a href="where">text</a>`. For a section on the same page, `where` is `#` plus the section\'s `id`.',
      'Only part of a sentence can be a link: `visit <a href="…">our partner farm</a>.`',
    ],
  }),

  question(L, {
    n: 5, title: 'Add images the right way', slug: 'images', topic: 'images',
    summary: 'Write useful alt text, mark decorative images, reserve space with width and height, and caption a figure.',
    question: 'Make the images on this recipe page accessible and well-behaved.',
    details: [
      'Give the soup photo useful `alt` text that describes it, for example `A bowl of red tomato soup`. Screen readers read it, and it shows if the image fails to load. Don\'t start with "Image of": the screen reader already says it\'s an image.',
      'Add `width="400"` and `height="300"` to the photo. The browser then reserves the space before the image loads, so the text doesn\'t jump.',
      'Wrap the photo in a `<figure>` with a `<figcaption>` that says `Ready in 30 minutes`.',
      'The `.divider` image is only decoration: give it an empty `alt=""` so screen readers skip it. (Leaving `alt` out is not the same: some screen readers then read the file name.)',
    ],
    html: {
      starter: `<article>
  <h1>Tomato soup</h1>
  <img src="${PHOTO}">
  <p>A warm, simple soup for cold days.</p>
  <img class="divider" src="${DIVIDER}">
  <p>Serves four.</p>
</article>`,
      solution: `<article>
  <h1>Tomato soup</h1>
  <figure>
    <img src="${PHOTO}" alt="A bowl of red tomato soup" width="400" height="300">
    <figcaption>Ready in 30 minutes</figcaption>
  </figure>
  <p>A warm, simple soup for cold days.</p>
  <img class="divider" src="${DIVIDER}" alt="">
  <p>Serves four.</p>
</article>`,
    },
    css: BASE + `

img {
  max-width: 100%;
  height: auto;
}

.divider {
  display: block;
  width: 160px;
}`,
    tests: [
      test('The photo has useful alt text', js`const img = document.querySelector('img:not(.divider)');
assert(img, 'Keep the soup photo on the page');
const alt = (img.getAttribute('alt') || '').trim();
assert(alt.length >= 10, 'Describe the photo in its alt text (a short sentence), got "' + alt + '"');
assert(!/^(image|picture|photo) of/i.test(alt), 'Don\'t start alt text with "Image of": describe what\'s in it');
assert(!/\.(png|jpe?g|svg|gif|webp)$/i.test(alt), 'Alt text should describe the image, not name a file');`),
      test('The photo has width and height', js`const img = document.querySelector('img:not(.divider)');
assertEqual(img.getAttribute('width'), '400', 'The width attribute');
assertEqual(img.getAttribute('height'), '300', 'The height attribute');`),
      test('The photo is in a <figure> with a caption', js`const img = document.querySelector('img:not(.divider)');
const fig = img.closest('figure');
assert(fig, 'Wrap the photo in <figure>');
const cap = fig.querySelector('figcaption');
assert(cap, 'Add a <figcaption> inside the <figure>');
assertEqual(cap.textContent.trim(), 'Ready in 30 minutes', 'The caption');`),
      test('The decorative divider has alt=""', js`const d = document.querySelector('img.divider');
assert(d, 'Keep the divider image');
assert(d.hasAttribute('alt'), 'Give the divider alt="" (an empty alt), so screen readers skip it');
assertEqual(d.getAttribute('alt'), '', 'The divider is decoration: its alt should be empty');`),
    ],
    hints: [
      'Good alt text is what you\'d say if you described the picture over the phone.',
      '`<figure>` holds the image and its `<figcaption>`; the figure replaces the bare `<img>` in the article.',
    ],
  }),

  question(L, {
    n: 6, title: 'Choose the right list', slug: 'lists', topic: 'lists',
    summary: 'Use <ul> for things, <ol> for steps and <dl> for terms and their meanings.',
    question: 'Turn the three paragraphs of this tea guide into the right kind of list.',
    details: [
      'Under "You need": a `<ul>` (order doesn\'t matter) with three items: `Tea leaves`, `Water` and `A cup`.',
      'Under "Steps": an `<ol>` (order matters) with the four steps. Don\'t type the numbers yourself: the `<ol>` adds them, and keeps them right when steps change.',
      'Under "Words": a `<dl>` (description list) with each word in a `<dt>` (`Steep`, `Infuser`) followed by its meaning in a `<dd>`.',
      'Screen readers announce lists and how many items they have, so real lists help everyone.',
    ],
    html: {
      starter: `<h1>Make tea</h1>
<h2>You need</h2>
<p>Tea leaves, water, a cup</p>
<h2>Steps</h2>
<p>1. Boil the water. 2. Add the leaves. 3. Wait three minutes. 4. Pour.</p>
<h2>Words</h2>
<p>Steep: leave the leaves in hot water. Infuser: a small basket that holds the leaves.</p>`,
      solution: `<h1>Make tea</h1>
<h2>You need</h2>
<ul>
  <li>Tea leaves</li>
  <li>Water</li>
  <li>A cup</li>
</ul>
<h2>Steps</h2>
<ol>
  <li>Boil the water.</li>
  <li>Add the leaves.</li>
  <li>Wait three minutes.</li>
  <li>Pour.</li>
</ol>
<h2>Words</h2>
<dl>
  <dt>Steep</dt>
  <dd>Leave the leaves in hot water.</dd>
  <dt>Infuser</dt>
  <dd>A small basket that holds the leaves.</dd>
</dl>`,
    },
    css: BASE + `

dt {
  font-weight: 600;
}`,
    tests: [
      test('"You need" is a <ul> with three items', js`const ul = document.querySelector('ul');
assert(ul, 'Add a <ul> under "You need"');
const items = Array.from(ul.querySelectorAll(':scope > li')).map(li => li.textContent.trim());
assertEqual(items, ['Tea leaves', 'Water', 'A cup'], 'The <ul> items');`),
      test('The steps are an <ol> without typed numbers', js`const ol = document.querySelector('ol');
assert(ol, 'Add an <ol> under "Steps"');
const items = Array.from(ol.querySelectorAll(':scope > li')).map(li => li.textContent.trim());
assert(items.length === 4, 'The <ol> needs 4 <li> steps, found ' + items.length);
assert(items.every(t => !/^\d/.test(t)), 'Remove the typed numbers ("1.", "2." …): the <ol> numbers the steps');
assertEqual(items[0], 'Boil the water.', 'The first step');`),
      test('The words are a <dl> of <dt> and <dd> pairs', js`const dl = document.querySelector('dl');
assert(dl, 'Add a <dl> under "Words"');
const dts = Array.from(dl.querySelectorAll('dt'));
assertEqual(dts.map(d => d.textContent.trim()), ['Steep', 'Infuser'], 'The <dt> terms');
dts.forEach(dt => {
  const dd = dt.nextElementSibling;
  assert(dd && dd.tagName === 'DD' && dd.textContent.trim(), 'Put the meaning of "' + dt.textContent.trim() + '" in a <dd> right after it');
});`),
    ],
    hints: [
      'Every list item is an `<li>`, directly inside its `<ul>` or `<ol>`.',
      'A `<dl>` alternates: `<dt>term</dt><dd>meaning</dd><dt>…</dt><dd>…</dd>`.',
    ],
  }),

  question(L, {
    n: 7, title: 'Build an accessible table', slug: 'tables', topic: 'tables',
    summary: 'Give a data table a caption, header cells with scope, thead and tbody, and readable borders.',
    question: 'Fix this timetable so it\'s a real data table, then give it borders.',
    details: [
      'Add `<caption>Class timetable for week 1</caption>` as the first thing inside `<table>`: it names the table for everyone.',
      'Put the first row in `<thead>` and make its cells `<th scope="col">` (remove the `<b>` tags). Put the other rows in `<tbody>`.',
      'In each body row, make the day cell a `<th scope="row">`. Screen readers then announce "Tuesday, Afternoon: Music" instead of just "Music".',
      'In styles.css: give the table `border-collapse: collapse`, and every `th` and `td` a `1px solid` border and some padding.',
      'Tables are for data in rows and columns. Never use them for page layout.',
    ],
    html: {
      starter: `<table>
  <tr><td><b>Day</b></td><td><b>Morning</b></td><td><b>Afternoon</b></td></tr>
  <tr><td>Monday</td><td>Maths</td><td>Art</td></tr>
  <tr><td>Tuesday</td><td>Science</td><td>Music</td></tr>
  <tr><td>Wednesday</td><td>History</td><td>Sport</td></tr>
</table>`,
      solution: `<table>
  <caption>Class timetable for week 1</caption>
  <thead>
    <tr><th scope="col">Day</th><th scope="col">Morning</th><th scope="col">Afternoon</th></tr>
  </thead>
  <tbody>
    <tr><th scope="row">Monday</th><td>Maths</td><td>Art</td></tr>
    <tr><th scope="row">Tuesday</th><td>Science</td><td>Music</td></tr>
    <tr><th scope="row">Wednesday</th><td>History</td><td>Sport</td></tr>
  </tbody>
</table>`,
    },
    css: {
      starter: BASE + `

caption {
  font-weight: 600;
  margin-bottom: 0.5rem;
}

/* Add the table borders here */`,
      solution: BASE + `

caption {
  font-weight: 600;
  margin-bottom: 0.5rem;
}

table {
  border-collapse: collapse;
}

th,
td {
  border: 1px solid #cbd5e1;
  padding: 0.5rem 0.75rem;
  text-align: left;
}`,
    },
    tests: [
      test('The table has a caption', js`const c = document.querySelector('table > caption');
assert(c, 'Add a <caption> as the first element inside <table>');
assertEqual(c.textContent.trim(), 'Class timetable for week 1', 'The caption');`),
      test('The header row is in <thead> with scope="col" cells', js`const ths = Array.from(document.querySelectorAll('table thead th'));
assertEqual(ths.map(t => t.textContent.trim()), ['Day', 'Morning', 'Afternoon'], 'The <th> cells in <thead>');
ths.forEach(t => assertEqual(t.getAttribute('scope'), 'col', 'scope of the "' + t.textContent.trim() + '" header'));
assert(!document.querySelector('table b'), 'Remove the <b> tags: <th> is already bold');`),
      test('Each body row starts with a scope="row" header', js`const rows = Array.from(document.querySelectorAll('table tbody tr'));
assert(rows.length === 3, 'Put the three day rows in <tbody>, found ' + rows.length + ' row(s) there');
rows.forEach(r => {
  const first = r.cells[0];
  assert(first.tagName === 'TH' && first.getAttribute('scope') === 'row', 'Make "' + first.textContent.trim() + '" a <th scope="row">');
});`),
      test('Cells have collapsed 1px borders', js`await _at(800, d => {
  const t = _q(d, 'table');
  assertEqual(_css(t, 'border-collapse'), 'collapse', 'table border-collapse');
  const td = _q(d, 'td');
  assert(_css(td, 'border-top-style') === 'solid' && _px(td, 'border-top-width') >= 1, 'Give every td a 1px solid border');
  assert(_px(td, 'padding-left') > 0, 'Give the cells some padding');
});`),
    ],
    hints: [
      'The structure is `<table>` → `<caption>`, `<thead>` (one `<tr>`), `<tbody>` (the other `<tr>`s).',
      'In CSS, `th, td { … }` styles both kinds of cell at once.',
    ],
  }),

  question(L, {
    n: 8, title: 'Replace divs with landmarks', slug: 'landmarks', topic: 'semantics',
    summary: 'Use <header>, <nav>, <main>, <article>, <aside> and <footer> so the page has a structure tools can use.',
    question: 'This page is built from <div>s. Swap them for the semantic elements that say what each part is.',
    details: [
      '`.header` → `<header>`, `.nav` → `<nav>`, `.main` → `<main>`, `.article` → `<article>`, `.aside` → `<aside>`, `.footer` → `<footer>`. Keep the class names, so the CSS still works.',
      'There should be only one `<main>`: the content that\'s unique to this page.',
      'These "landmarks" let screen-reader users jump straight to the navigation or the main content, and they help search engines too. They look exactly like `<div>`s: the difference is meaning.',
    ],
    html: {
      starter: `<div class="header">
  <p class="logo">Green Garden</p>
  <div class="nav">
    <a href="#tips">Tips</a>
    <a href="#facts">Facts</a>
  </div>
</div>
<div class="main">
  <div class="article" id="tips">
    <h1>Spring planting tips</h1>
    <p>Plant after the last frost, water in the morning and give seedlings plenty of light.</p>
  </div>
  <div class="aside" id="facts">
    <h2>Did you know?</h2>
    <p>Tomatoes are fruits, but they're cooked like vegetables.</p>
  </div>
</div>
<div class="footer">
  <p>© 2027 Green Garden</p>
</div>`,
      solution: `<header class="header">
  <p class="logo">Green Garden</p>
  <nav class="nav">
    <a href="#tips">Tips</a>
    <a href="#facts">Facts</a>
  </nav>
</header>
<main class="main">
  <article class="article" id="tips">
    <h1>Spring planting tips</h1>
    <p>Plant after the last frost, water in the morning and give seedlings plenty of light.</p>
  </article>
  <aside class="aside" id="facts">
    <h2>Did you know?</h2>
    <p>Tomatoes are fruits, but they're cooked like vegetables.</p>
  </aside>
</main>
<footer class="footer">
  <p>© 2027 Green Garden</p>
</footer>`,
    },
    css: BASE + `

.header,
.footer {
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 0.5rem;
}

.footer {
  border-bottom: 0;
  border-top: 1px solid #e5e7eb;
  margin-top: 2rem;
  padding-top: 0.5rem;
}

.logo {
  font-weight: 700;
}

.nav a {
  margin-right: 1rem;
}

.aside {
  background: #f0fdf4;
  padding: 0.5rem 1rem;
}`,
    tests: [
      test('The header holds the logo and a <nav>', js`const h = document.querySelector('header');
assert(h, 'Replace <div class="header"> with <header>');
assert(h.querySelector('.logo'), 'The logo belongs in the <header>');
const nav = h.querySelector('nav');
assert(nav, 'Replace <div class="nav"> with <nav>, inside the header');
assert(nav.querySelectorAll('a').length === 2, 'Keep both links in the <nav>');`),
      test('There is one <main> with an <article> and an <aside>', js`const mains = document.querySelectorAll('main');
assert(mains.length === 1, 'The page needs exactly one <main>, found ' + mains.length);
const art = mains[0].querySelector('article');
assert(art && art.querySelector('h1'), 'Replace <div class="article"> with <article> (it holds the <h1>)');
const aside = mains[0].querySelector('aside');
assert(aside && /Did you know/.test(aside.textContent), 'Replace <div class="aside"> with <aside>');`),
      test('The page ends with a <footer>', js`const f = document.querySelector('footer');
assert(f, 'Replace <div class="footer"> with <footer>');
assert(/Green Garden/.test(f.textContent), 'Keep the copyright line in the <footer>');
assert(!f.closest('main'), 'The footer goes after <main>, not inside it');`),
      test('No landmark is still a <div>', js`['header', 'nav', 'main', 'article', 'aside', 'footer'].forEach(c => {
  const el = document.querySelector('.' + c);
  assert(el, 'Keep class="' + c + '" on the <' + c + '>');
  assertEqual(el.tagName.toLowerCase(), c, 'The element with class "' + c + '"');
});`),
    ],
    hints: [
      'Change the tag name in both the opening and the closing tag: `<div class="main">…</div>` → `<main class="main">…</main>`.',
      '`<article>` is a self-contained piece (a post, a story); `<aside>` is related but separate (a tip box, a sidebar).',
    ],
  }),

  question(L, {
    n: 9, title: 'Label every form field', slug: 'form-labels', topic: 'forms',
    summary: 'Connect labels to inputs, choose input types, mark required fields and use a real submit button.',
    question: 'Rebuild this newsletter form so every field is labelled and the browser can help the visitor.',
    details: [
      'Three fields, each with a `<label for="…">` that matches the input\'s `id`: `Name` (id `name`), `Email` (id `email`) and `Phone (optional)` (id `phone`). Clicking a label then focuses its field, and screen readers read the label.',
      'Give each input a `name` (`name`, `email`, `phone`): it\'s the key the form sends.',
      'Use the right `type`: `text`, `email` and `tel`. Phones then show the right keyboard, and `email` checks the format for you.',
      'Make Name and Email `required`; Phone stays optional.',
      'Replace the `<div class="btn">` with `<button type="submit">Sign up</button>`. A div can\'t be reached with the keyboard and doesn\'t submit the form.',
      'Don\'t use `placeholder` as the label: it disappears as soon as someone types.',
    ],
    html: {
      starter: `<h1>Join the newsletter</h1>
<form action="#" method="post">
  Name
  <input>
  Email
  <input>
  Phone (optional)
  <input>
  <div class="btn">Sign up</div>
</form>`,
      solution: `<h1>Join the newsletter</h1>
<form action="#" method="post">
  <label for="name">Name</label>
  <input id="name" name="name" type="text" required>
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>
  <label for="phone">Phone (optional)</label>
  <input id="phone" name="phone" type="tel">
  <button type="submit">Sign up</button>
</form>`,
    },
    css: BASE + `

form {
  display: grid;
  gap: 0.5rem;
  max-width: 20rem;
}

input,
button {
  font: inherit;
  padding: 0.5rem;
}`,
    tests: [
      test('Every field has a connected label', js`[['name', 'Name'], ['email', 'Email'], ['phone', 'Phone']].forEach(([id, text]) => {
  const input = document.getElementById(id);
  assert(input && input.tagName === 'INPUT', 'Give the ' + text + ' input id="' + id + '"');
  assert(input.labels && input.labels.length, 'Add <label for="' + id + '"> for the ' + text + ' field');
  assert(input.labels[0].textContent.includes(text), 'The label for #' + id + ' should say "' + text + '"');
});`),
      test('Inputs have names and the right types', js`[['name', 'text'], ['email', 'email'], ['phone', 'tel']].forEach(([id, type]) => {
  const input = document.getElementById(id);
  assert(input, 'Missing input #' + id);
  assertEqual(input.getAttribute('name'), id, 'name of #' + id);
  assertEqual(input.type, type, 'type of #' + id);
});`),
      test('Name and Email are required, Phone is not', js`assert(document.getElementById('name') && document.getElementById('name').required, 'Make the Name field required');
assert(document.getElementById('email') && document.getElementById('email').required, 'Make the Email field required');
assert(document.getElementById('phone') && !document.getElementById('phone').required, 'Phone is optional: don\'t make it required');`),
      test('The form has a real submit button', js`const b = document.querySelector('form button');
assert(b, 'Add a <button> inside the form');
assertEqual(b.type, 'submit', 'The button type');
assertEqual(b.textContent.trim(), 'Sign up', 'The button text');
assert(!document.querySelector('.btn:not(button)'), 'Remove the <div class="btn">');`),
    ],
    hints: [
      'A pair looks like `<label for="email">Email</label>` and `<input id="email" name="email" type="email" required>`.',
      '`for` on the label and `id` on the input must be exactly the same text.',
    ],
  }),

  question(L, {
    n: 10, title: 'Radios, checkboxes, selects and text areas', slug: 'form-choices', topic: 'forms',
    summary: 'Group radio buttons in a fieldset with a legend, and add a checkbox, a select and a textarea, all labelled.',
    question: 'Fill in this pizza order form with the right kind of field for each choice.',
    details: [
      'A `<fieldset>` with `<legend>Size</legend>` holding three radio buttons (`type="radio"`), all with `name="size"` and the values `small`, `medium` and `large`, each with its own label. The same `name` makes them one group, so only one can be picked. Make `medium` `checked`.',
      'A checkbox `name="extras"` `value="cheese"` labelled `Extra cheese`.',
      'A `<select name="crust" id="crust">` labelled `Crust`, with options whose values are `thin`, `classic` and `stuffed`.',
      'A `<textarea name="notes" id="notes">` labelled `Delivery notes`, for longer text.',
      'Every field needs a label. You can also wrap the input inside the label: `<label><input type="radio" …> Small</label>`.',
    ],
    html: {
      starter: `<h1>Order a pizza</h1>
<form action="#">
  <!-- 1. Size: a fieldset with three radio buttons -->

  <!-- 2. A checkbox for extra cheese -->

  <!-- 3. A select for the crust -->

  <!-- 4. A textarea for delivery notes -->

  <button type="submit">Order</button>
</form>`,
      solution: `<h1>Order a pizza</h1>
<form action="#">
  <fieldset>
    <legend>Size</legend>
    <label><input type="radio" name="size" value="small"> Small</label>
    <label><input type="radio" name="size" value="medium" checked> Medium</label>
    <label><input type="radio" name="size" value="large"> Large</label>
  </fieldset>

  <label><input type="checkbox" name="extras" value="cheese"> Extra cheese</label>

  <label for="crust">Crust</label>
  <select id="crust" name="crust">
    <option value="thin">Thin</option>
    <option value="classic">Classic</option>
    <option value="stuffed">Stuffed</option>
  </select>

  <label for="notes">Delivery notes</label>
  <textarea id="notes" name="notes" rows="3"></textarea>

  <button type="submit">Order</button>
</form>`,
    },
    css: BASE + `

form {
  display: grid;
  gap: 0.75rem;
  max-width: 22rem;
}

fieldset {
  display: flex;
  gap: 1rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

select,
textarea,
button {
  font: inherit;
  padding: 0.4rem;
}`,
    tests: [
      test('The sizes are radios in a fieldset with a legend', js`const fs = document.querySelector('fieldset');
assert(fs, 'Add a <fieldset> for the size');
const legend = fs.querySelector('legend');
assert(legend && legend.textContent.trim() === 'Size', 'Give the fieldset <legend>Size</legend>');
const radios = Array.from(fs.querySelectorAll('input[type="radio"]'));
assertEqual(radios.map(r => r.value), ['small', 'medium', 'large'], 'The radio values');
assert(radios.every(r => r.name === 'size'), 'Give all three radios name="size" so they form one group');
assert(radios.every(r => r.labels && r.labels.length), 'Give every radio a label');
assert(radios[1].checked && !radios[0].checked && !radios[2].checked, 'Make only "medium" checked');`),
      test('Extra cheese is a labelled checkbox', js`const c = document.querySelector('input[type="checkbox"]');
assert(c, 'Add a checkbox');
assertEqual([c.name, c.value], ['extras', 'cheese'], 'The checkbox name and value');
assert(c.labels && c.labels.length && /Extra cheese/.test(c.labels[0].textContent), 'Label the checkbox "Extra cheese"');`),
      test('Crust is a labelled <select> with three options', js`const s = document.querySelector('select');
assert(s, 'Add a <select>');
assertEqual(s.name, 'crust', 'The select name');
assertEqual(Array.from(s.options).map(o => o.value), ['thin', 'classic', 'stuffed'], 'The option values');
assert(s.labels && s.labels.length && /Crust/.test(s.labels[0].textContent), 'Label the select "Crust"');`),
      test('Delivery notes is a labelled <textarea>', js`const t = document.querySelector('textarea');
assert(t, 'Add a <textarea>');
assertEqual(t.name, 'notes', 'The textarea name');
assert(t.labels && t.labels.length && /Delivery notes/.test(t.labels[0].textContent), 'Label the textarea "Delivery notes"');`),
    ],
    hints: [
      'Radios in one group share a `name` but each has its own `value`: the form sends `size=medium`.',
      '`checked` is a boolean attribute: write it on its own, `<input … checked>`.',
      'Options look like `<option value="thin">Thin</option>`: the value is sent, the text is shown.',
    ],
  }),

  question(L, {
    n: 11, title: 'Buttons do things, links go places', slug: 'buttons-vs-links', topic: 'semantics',
    summary: 'Replace clickable divs and spans with <button> and <a>, which work with the keyboard for free.',
    question: 'The controls on this photo album are fake. Make them real buttons and links.',
    details: [
      '`Previous photo` and `Next photo` do something on this page: make them `<button type="button" class="button">`.',
      '`Read the album story` takes you somewhere else: make it `<a class="link" href="story.html">`.',
      'Real buttons and links can be reached with Tab, pressed with Enter (and Space for buttons), and screen readers announce them. A `<div>` or `<span>` does none of that.',
      'In styles.css, give `.button` `cursor: pointer` and `font: inherit` (buttons don\'t inherit the page font by default).',
    ],
    html: {
      starter: `<h1>Photo album</h1>
<div class="toolbar">
  <div class="button">Previous photo</div>
  <div class="button">Next photo</div>
  <span class="link">Read the album story</span>
</div>`,
      solution: `<h1>Photo album</h1>
<div class="toolbar">
  <button type="button" class="button">Previous photo</button>
  <button type="button" class="button">Next photo</button>
  <a class="link" href="story.html">Read the album story</a>
</div>`,
    },
    css: {
      starter: BASE + `

.toolbar {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.button {
  padding: 0.5rem 1rem;
  border: 1px solid #94a3b8;
  border-radius: 6px;
  background: white;
}

.link {
  color: #1d4ed8;
  text-decoration: underline;
}`,
      solution: BASE + `

.toolbar {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.button {
  padding: 0.5rem 1rem;
  border: 1px solid #94a3b8;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  font: inherit;
}

.link {
  color: #1d4ed8;
  text-decoration: underline;
}`,
    },
    tests: [
      test('Previous and Next are <button type="button">', js`const bs = Array.from(document.querySelectorAll('.button'));
assertEqual(bs.map(b => b.textContent.trim()), ['Previous photo', 'Next photo'], 'The .button elements');
bs.forEach(b => {
  assert(b.tagName === 'BUTTON', 'Make "' + b.textContent.trim() + '" a <button>, not a <' + b.tagName.toLowerCase() + '>');
  assertEqual(b.getAttribute('type'), 'button', 'type of "' + b.textContent.trim() + '"');
});`),
      test('The story is a link with an href', js`const a = document.querySelector('.link');
assert(a && a.tagName === 'A', 'Make "Read the album story" an <a>');
assertEqual(a.getAttribute('href'), 'story.html', 'Its href');`),
      test('Buttons show a pointer and use the page font', js`await _at(800, d => {
  const b = _q(d, '.button');
  assertEqual(_css(b, 'cursor'), 'pointer', '.button cursor');
  assertEqual(_css(b, 'font-family'), _css(d.body, 'font-family'), 'The button font (use font: inherit)');
});`),
    ],
    hints: [
      'Use `type="button"` for buttons that aren\'t submitting a form; inside a form, a button without a type submits it.',
      'Ask yourself: does it change the URL? Then it\'s a link. Otherwise it\'s a button.',
    ],
  }),

  question(L, {
    n: 12, title: 'Your first CSS selectors', slug: 'selectors', topic: 'selectors',
    summary: 'Style elements with type, class, descendant and grouped selectors.',
    question: 'Write four CSS rules for this blog page, each with a different kind of selector.',
    details: [
      'A **type** selector: every `h2` gets `color: #1d4ed8`.',
      'A **class** selector: elements with `class="note"` get `background-color: #fef3c7`.',
      'A **descendant** selector: paragraphs inside an `article` (and only those) get `line-height: 1.8`.',
      'A **group**: `h1` and `h2` share one rule that sets `font-family: Georgia, serif`.',
    ],
    example: 'h2 { … }          /* type */\n.note { … }       /* class */\narticle p { … }   /* p inside article */\nh1, h2 { … }      /* group */',
    html: `<h1>Weekend notes</h1>
<p class="intro">Short thoughts from a slow weekend.</p>
<article>
  <h2>A walk in the park</h2>
  <p>The leaves were turning orange and the paths were quiet.</p>
  <p class="note">Bring a warm jacket next time.</p>
</article>
<article>
  <h2>Sunday baking</h2>
  <p>Banana bread is the best use of old bananas.</p>
</article>`,
    css: {
      starter: `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}

/* Write your four rules here */`,
      solution: `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
}

h2 {
  color: #1d4ed8;
}

.note {
  background-color: #fef3c7;
}

article p {
  line-height: 1.8;
}

h1,
h2 {
  font-family: Georgia, serif;
}`,
    },
    tests: [
      test('Every h2 is #1d4ed8', js`await _at(800, d => {
  _qa(d, 'h2').forEach(h => assertEqual(_css(h, 'color'), _rgb(d, '#1d4ed8'), 'h2 color'));
});`),
      test('.note has a #fef3c7 background', js`await _at(800, d => assertEqual(_css(_q(d, '.note'), 'background-color'), _rgb(d, '#fef3c7'), '.note background'));`),
      test('Only paragraphs inside an article get line-height 1.8', js`await _at(800, d => {
  const p = _q(d, 'article p');
  _near(_px(p, 'line-height'), 1.8 * _px(p, 'font-size'), 0.6, 'line-height of a paragraph in an article (px)');
  const intro = _q(d, '.intro');
  assert(Math.abs(_px(intro, 'line-height') - 1.8 * _px(intro, 'font-size')) > 0.6, 'The intro paragraph is not in an article: it should keep the normal line-height');
});`),
      test('h1 and h2 use Georgia', js`await _at(800, d => {
  ['h1', 'h2'].forEach(s => assert(/^Georgia,\s*serif$/i.test(_css(_q(d, s), 'font-family')), s + ' font-family should be Georgia, serif, got ' + _css(_q(d, s), 'font-family')));
});`),
    ],
    hints: [
      'A class selector starts with a dot: `.note`. A space between two selectors means "inside": `article p`.',
      'Separate selectors with a comma to give them the same rule: `h1, h2 { … }`.',
    ],
  }),

  question(L, {
    n: 13, title: 'Fix low-contrast colours', slug: 'colors-contrast', topic: 'colors',
    summary: 'Pick text and button colours that pass the WCAG contrast ratio of 4.5:1.',
    question: 'The text on this card is hard to read. Change the colours so every piece of text has enough contrast.',
    details: [
      'Contrast is how different the text colour is from the colour behind it, as a ratio from 1:1 (invisible) to 21:1 (black on white). Normal text needs at least **4.5:1** (WCAG AA).',
      'Change the colour of `.card p` so it passes on the white card, for example `#4b5563`.',
      'Change `.card .meta` (the small date line) so it passes too: small text needs it most.',
      'The button has white text: change its `background-color` so the white text passes, for example `#1d4ed8`.',
      'You can write colours as hex (`#4b5563`), `rgb(75 85 99)` or `hsl(220 14% 34%)`: they mean the same thing.',
    ],
    html: `<article class="card">
  <h2>Community garden day</h2>
  <p class="meta">Saturday, 10:00</p>
  <p>Bring gloves and a friend. We'll plant herbs and share lunch.</p>
  <button type="button">I'll come</button>
</article>`,
    css: {
      starter: BASE + `

body {
  background: #f3f4f6;
}

.card {
  background: #ffffff;
  padding: 1.5rem;
  border-radius: 8px;
  max-width: 22rem;
}

.card p {
  color: #b5b5b5;
}

.card .meta {
  color: #d1d5db;
  font-size: 0.875rem;
}

button {
  font: inherit;
  color: #ffffff;
  background-color: #93c5fd;
  border: 0;
  border-radius: 6px;
  padding: 0.5rem 1rem;
}`,
      solution: BASE + `

body {
  background: #f3f4f6;
}

.card {
  background: #ffffff;
  padding: 1.5rem;
  border-radius: 8px;
  max-width: 22rem;
}

.card p {
  color: #4b5563;
}

.card .meta {
  color: #4b5563;
  font-size: 0.875rem;
}

button {
  font: inherit;
  color: #ffffff;
  background-color: #1d4ed8;
  border: 0;
  border-radius: 6px;
  padding: 0.5rem 1rem;
}`,
    },
    tests: [
      test('The paragraph text has at least 4.5:1 contrast', js`const r = await _at(800, d => { const p = _q(d, '.card p:not(.meta)'); return [_css(p, 'color'), _bg(p)]; });
const c = _contrast(r[0], r[1]);
assert(c >= 4.5, 'The paragraph contrast is ' + c.toFixed(2) + ':1; it needs at least 4.5:1. Use a darker colour.');`),
      test('The small date text has at least 4.5:1 contrast', js`const r = await _at(800, d => { const p = _q(d, '.meta'); return [_css(p, 'color'), _bg(p)]; });
const c = _contrast(r[0], r[1]);
assert(c >= 4.5, 'The .meta contrast is ' + c.toFixed(2) + ':1; it needs at least 4.5:1.');`),
      test('The button text has at least 4.5:1 contrast', js`const r = await _at(800, d => { const b = _q(d, 'button'); return [_css(b, 'color'), _bg(b)]; });
const c = _contrast(r[0], r[1]);
assert(c >= 4.5, 'White text on the button has ' + c.toFixed(2) + ':1 contrast; use a darker background (4.5:1 or more).');`),
    ],
    hints: [
      'Darker greys pass on white: `#6b7280` just passes for normal text, `#4b5563` passes comfortably.',
      'Browser DevTools show the contrast ratio when you pick a colour for text.',
    ],
  }),
];
