## Level overview

Welcome to the Easy level. HTML describes what each part of a page **is** (a heading, a list, a link, a form field), and CSS describes how it **looks**. This level teaches both from the start, with the habits professionals use: meaningful markup, accessible images and forms, and CSS you can reason about.

You don't need any experience. If you already build pages, use this level as a checklist: many sites in production still get questions 2, 5, 9 and 22 wrong.

### How the questions work

Every question has two files: **index.html** (the markup) and **styles.css** (the styles). **Run** shows your page in the **Preview**; **Run tests** checks it.

The tests read your HTML the way browsers and screen readers do, and they draw your page at set screen widths (for example 360px for a phone and 1000px for a laptop), so the size of your Preview doesn't matter. They also ignore your own system settings such as dark mode.

Here the editor adds styles.css to the page for you. On a real site you connect it in `<head>` with `<link rel="stylesheet" href="styles.css">`.

## What you will learn

- The lines every page needs, and why
- Headings, paragraphs and inline text meaning
- Links, images, lists and tables done right
- Landmarks: header, nav, main, article, aside, footer
- Forms with labels, the right input types and real buttons
- CSS foundations (in the next note): selectors, colour and contrast, type, the box model, units, display, centring, the cascade and focus styles

## The page skeleton

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Ada's bakery: fresh bread daily</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  …
</body>
</html>
```

- `<!doctype html>` switches the browser to standards mode. Without it, old "quirks" rules change how sizes are calculated.
- `lang` sets the language for screen-reader pronunciation, translation tools, spell-checking and hyphenation. Use `lang` on smaller parts too: `<p lang="am">…</p>`.
- `charset="utf-8"` must be in the first 1024 bytes of the file.
- The **viewport** tag stops phones from rendering a 980px desktop page and shrinking it. Never add `maximum-scale=1` or `user-scalable=no`: people need to zoom.
- `<title>` is the tab text, the bookmark name and the search-result headline. Make it unique per page, most specific part first.

## Text: headings and meaning

Headings form an outline. Screen-reader users jump between them (the H key) the way sighted users skim, and search engines use them to understand the page.

- One `<h1>` per page, describing the page.
- Go down one level at a time: `<h2>` sections, `<h3>` subsections. Going back up (h3 → h2) is fine.
- Pick the level for the structure and set the size in CSS. Never pick `<h4>` because it "looks right".
- Text belongs in `<p>`, not loose inside a `<div>`.

```figure heading-outline
```

Inline elements add meaning to words:

- `<strong>`: important or serious (not just bold, which is `<b>`)
- `<em>`: stress, as when speaking (not just italic, which is `<i>`)
- `<q>` and `<blockquote>`: a short or a long quotation
- `<abbr title="…">`: an abbreviation and what it stands for
- `<time datetime="2027-03-14">`: a date or time machines can read
- `<code>` and `<kbd>`: code, and keys the reader presses

`<b>` and `<i>` still exist for text that's styled differently without extra importance (a product name, a term in another language: `<i lang="la">et cetera</i>`).

## Links

```html
<a href="#contact">Contact</a>                         <!-- a section on this page (id="contact") -->
<a href="/pricing">Pricing</a>                         <!-- a page on this site -->
<a href="mailto:hello@example.com">Email us</a>        <!-- opens the email app -->
<a href="https://example.com" target="_blank" rel="noopener noreferrer">Partner site (opens in a new tab)</a>
```

- **Link text must make sense on its own**: "Download the 2027 price list", not "click here". Screen readers can list all links out of context.
- Open new tabs only when there's a reason (losing work, a PDF), and say so in the text. `rel="noopener"` stops the new page from controlling yours through `window.opener`. Modern browsers imply it for `_blank`, but writing it is still common practice.
- A link **goes somewhere**; a button **does something**. If it doesn't change the URL, it's a `<button>`.

## Images

```html
<figure>
  <img src="soup.jpg" alt="A bowl of red tomato soup with basil" width="800" height="600">
  <figcaption>Ready in 30 minutes</figcaption>
</figure>
<img src="divider.svg" alt="">
```

- `alt` is what the image **communicates**, in context. Describe a photo as you would over the phone; for a linked logo, the destination ("Home"); for a chart, its point ("Sales doubled in 2027").
- Decorative images get `alt=""`. A missing `alt` makes some screen readers read the file name.
- `width` and `height` let the browser reserve the space before the image loads (no layout shift). With `max-width: 100%; height: auto;` in CSS it still scales.
- `<figure>` + `<figcaption>` group media with a visible caption. The caption doesn't replace `alt`.
- Add `loading="lazy"` to images far down the page, never to the main image at the top.

## Lists and tables

- `<ul>` when order doesn't matter, `<ol>` when it does (it numbers itself: never type the numbers), `<dl>` for term–description pairs (`<dt>`, `<dd>`), such as glossaries, FAQs and metadata.
- Navigation menus are lists of links: `<nav><ul><li><a>`. Screen readers announce "list, 5 items", which helps.
- Lists can nest: put the inner `<ul>` **inside** an `<li>`.

Tables are for data with rows and columns, never for layout:

```html
<table>
  <caption>Class timetable for week 1</caption>
  <thead>
    <tr><th scope="col">Day</th><th scope="col">Morning</th></tr>
  </thead>
  <tbody>
    <tr><th scope="row">Monday</th><td>Maths</td></tr>
  </tbody>
</table>
```

`<caption>` names the table; `<th>` with `scope` lets screen readers announce "Monday, Morning: Maths" for each cell.

## Landmarks and semantic structure

```html
<header> … logo, <nav aria-label="Main"> … </nav> … </header>
<main>
  <article> … a self-contained piece … </article>
  <aside> … related, but separate … </aside>
</main>
<footer> … </footer>
```

- `<main>` appears once: the content unique to this page.
- `<nav>` is for major navigation blocks. With more than one, label them (`aria-label="Main"`, `aria-label="Footer"`).
- `<article>` makes sense on its own (a post, a product card, a comment). `<section>` is a themed group with a heading.
- `<div>` and `<span>` are still right when you only need a box for styling.

```figure landmarks
```

Semantic HTML is the cheapest accessibility you will ever get: the browser builds the **accessibility tree** from it, and keyboard support comes for free.

## Forms

```html
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="email" required>

<fieldset>
  <legend>Size</legend>
  <label><input type="radio" name="size" value="s"> Small</label>
  <label><input type="radio" name="size" value="m" checked> Medium</label>
</fieldset>

<button type="submit">Sign up</button>
```

- **Every field needs a label**, connected by `for`/`id` or by wrapping. A placeholder is not a label: it disappears when you type and is often low-contrast.
- `name` is the key sent with the form; radios in a group share one `name`.
- The right `type` (`email`, `tel`, `url`, `number`, `date`) gives the right phone keyboard and free validation.
- Group related controls (radio sets, an address) with `<fieldset>` and `<legend>`.
- Use `<button>`, never a clickable `<div>`. Inside a form, a button without a type submits it, so write `type="button"` for buttons that don't.
