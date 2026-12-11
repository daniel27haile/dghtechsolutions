/**
 * Diagrams for notes and instructions (HTML & CSS ones here; programming ones in figures-code.ts,
 * SQL in figures-sql.ts). A note writes a fence with the figure's name:
 *
 *   ```figure box-model
 *   ```
 *
 * and renderInstructions() puts the diagram there. Diagrams are plain HTML (div / span / code)
 * styled by figures.scss, so they stay sharp at any size, adapt to phones, and survive Angular's
 * [innerHTML] sanitizer (which strips SVG, iframes and style attributes). Several of them are real
 * CSS layouts (the flexbox, grid, auto-fit, subgrid and logical-property ones), so what the learner
 * sees is exactly what the CSS does.
 *
 * Each figure has a short accessible description (role="img" + aria-label on the drawing; the
 * drawing's own text is then not read piece by piece) and a visible caption.
 */

import { Figure, esc, inline, no, ok } from './figure-kit';
import { CODE_FIGURES } from './figures-code';
import { SQL_FIGURES } from './figures-sql';
import { DESIGN_FIGURES } from './figures-design';

export type { Figure } from './figure-kit';

const tag = (name: string) => `<span class="fg-tag">&lt;${name}&gt;</span>`;
const items = (n: number, cls = 'fg-item') => Array.from({ length: n }, (_, i) => `<span class="${cls}">${i + 1}</span>`).join('');

const CSS_FIGURES: Record<string, Figure> = {
  'box-model': {
    label: 'The box model: content in the middle, surrounded by padding, then border, then margin.',
    caption: '**The box model.** Every element is a box of four layers. This is a `.card` with `width: 300px; padding: 24px; border: 2px solid; margin: 16px` and `box-sizing: border-box`: the content gets what is left, 300 − 48 − 4 = 248px. DevTools draws the same picture, in the same colours, in its **Computed** tab.',
    html: `<div class="fg-bm">
  <div class="fg-bm__l fg-bm__margin"><span class="fg-bm__name">margin</span>${['t', 'r', 'b', 'l'].map(s => `<span class="fg-bm__v fg-bm__v--${s}">16</span>`).join('')}
    <div class="fg-bm__l fg-bm__border"><span class="fg-bm__name">border</span>${['t', 'r', 'b', 'l'].map(s => `<span class="fg-bm__v fg-bm__v--${s}">2</span>`).join('')}
      <div class="fg-bm__l fg-bm__padding"><span class="fg-bm__name">padding</span>${['t', 'r', 'b', 'l'].map(s => `<span class="fg-bm__v fg-bm__v--${s}">24</span>`).join('')}
        <div class="fg-bm__content"><span>content</span><span class="fg-bm__size">248 × auto</span></div>
      </div>
    </div>
  </div>
</div>
<div class="fg-legend"><span class="fg-key fg-key--margin">margin: space outside, transparent</span><span class="fg-key fg-key--border">border: the edge</span><span class="fg-key fg-key--padding">padding: space inside, shows the background</span><span class="fg-key fg-key--content">content: text and children</span></div>`,
  },

  'box-sizing': {
    label: 'With content-box a 300 pixel wide card with padding and border ends up 352 pixels wide; with border-box it is exactly 300 pixels.',
    caption: '**content-box vs border-box.** The same rule, `width: 300px; padding: 24px; border: 2px solid`. With the default `content-box`, padding and border are added to the width. With `border-box` they are taken from inside it, so the box is the width you wrote.',
    html: `<div class="fg-sz">
  <div class="fg-sz__row"><code>content-box</code>
    <div class="fg-sz__track"><div class="fg-sz__bar fg-sz__bar--full"><span class="fg-seg fg-seg--b"></span><span class="fg-seg fg-seg--p">24</span><span class="fg-seg fg-seg--c300">content 300</span><span class="fg-seg fg-seg--p">24</span><span class="fg-seg fg-seg--b"></span></div></div>
    <span class="fg-sz__total">352px wide ${no}</span></div>
  <div class="fg-sz__row"><code>border-box</code>
    <div class="fg-sz__track"><div class="fg-sz__bar fg-sz__bar--short"><span class="fg-seg fg-seg--b"></span><span class="fg-seg fg-seg--p">24</span><span class="fg-seg fg-seg--c248">content 248</span><span class="fg-seg fg-seg--p">24</span><span class="fg-seg fg-seg--b"></span></div></div>
    <span class="fg-sz__total">300px wide ${ok}</span></div>
</div>`,
  },

  'display': {
    label: 'Block boxes stack and take the full width; inline boxes flow inside a line of text; inline-block boxes sit in the line but keep their padding.',
    caption: '**display.** Block boxes start on a new line and fill the width. Inline boxes flow with the text, and their vertical padding overlaps the lines around them. Inline-block sits in the line like inline, but sizes like a block.',
    html: `<div class="fg-disp">
  <div class="fg-disp__col"><code>block</code>
    <div class="fg-disp__frame"><span class="fg-blk">${tag('h2')} heading</span><span class="fg-blk">${tag('p')} paragraph</span><span class="fg-blk">${tag('div')} box</span></div></div>
  <div class="fg-disp__col"><code>inline</code>
    <div class="fg-disp__frame fg-disp__text">Text with <span class="fg-inl">a link</span> and some <span class="fg-inl">bold words</span> that wrap onto the next line with the text.</div></div>
  <div class="fg-disp__col"><code>inline-block</code>
    <div class="fg-disp__frame fg-disp__text">Menu: <span class="fg-ib">Home</span> <span class="fg-ib">Shop</span> <span class="fg-ib">About</span> sits in the line and keeps its padding.</div></div>
</div>`,
  },

  'landmarks': {
    label: 'A page layout: header with nav at the top, main with an article and an aside, footer at the bottom.',
    caption: '**Landmarks.** Semantic elements name the regions of a page. Screen-reader users can jump straight to `<nav>` or `<main>`, and they look exactly like `<div>`s until you style them.',
    html: `<div class="fg-lm">
  <div class="fg-lm__header">${tag('header')}<div class="fg-lm__nav">${tag('nav')} Home · Shop · About</div></div>
  <div class="fg-lm__main">${tag('main')}
    <div class="fg-lm__row"><div class="fg-lm__article">${tag('article')}<span class="fg-muted">the page's own content, with the &lt;h1&gt;</span></div><div class="fg-lm__aside">${tag('aside')}<span class="fg-muted">related, separate</span></div></div>
  </div>
  <div class="fg-lm__footer">${tag('footer')}</div>
</div>`,
  },

  'heading-outline': {
    label: 'A heading outline: one h1, three h2 sections, and two h3 steps inside the last section. Skipping from h1 to h3 is wrong.',
    caption: '**A heading outline.** Headings work like a table of contents: one `<h1>`, then `<h2>` sections, then `<h3>` inside them, one level at a time. Screen-reader users jump between headings to skim the page.',
    html: `<div class="fg-ho">
  <div class="fg-ho__tree">
    <div class="fg-ho__h fg-ho__h--1"><span class="fg-lvl">h1</span>Learning to cook</div>
    <div class="fg-ho__h fg-ho__h--2"><span class="fg-lvl">h2</span>Tools</div>
    <div class="fg-ho__h fg-ho__h--2"><span class="fg-lvl">h2</span>Ingredients</div>
    <div class="fg-ho__h fg-ho__h--2"><span class="fg-lvl">h2</span>First recipe</div>
    <div class="fg-ho__h fg-ho__h--3"><span class="fg-lvl">h3</span>Prepare</div>
    <div class="fg-ho__h fg-ho__h--3"><span class="fg-lvl">h3</span>Cook</div>
  </div>
  <div class="fg-ho__bad">${no} <span class="fg-lvl">h1</span> → <span class="fg-lvl">h3</span> skips a level. Choose the level for the structure, and change the size in CSS.</div>
</div>`,
  },

  'specificity': {
    label: 'Specificity scores compared column by column: an ID selector beats any number of classes, and classes beat elements.',
    caption: '**Specificity.** Count IDs, then classes (and attributes and pseudo-classes), then elements, and compare from the left: the first column that differs decides. If two scores tie, the later rule wins. `!important` and cascade layers come before all of this.',
    html: `<div class="fg-sp">
  <div class="fg-sp__head"><span></span><span>IDs</span><span>classes</span><span>elements</span></div>
  <div class="fg-sp__row fg-sp__row--win"><code>#intro p</code><span class="fg-sp__n fg-sp__n--hot">1</span><span class="fg-sp__n">0</span><span class="fg-sp__n">1</span><span class="fg-sp__note">strongest: one ID beats any number of classes</span></div>
  <div class="fg-sp__row"><code>.intro .lead</code><span class="fg-sp__n">0</span><span class="fg-sp__n fg-sp__n--hot">2</span><span class="fg-sp__n">0</span><span class="fg-sp__note">beats every selector below</span></div>
  <div class="fg-sp__row"><code>.intro p</code><span class="fg-sp__n">0</span><span class="fg-sp__n fg-sp__n--hot">1</span><span class="fg-sp__n fg-sp__n--hot">1</span><span class="fg-sp__note">a tie in classes: elements decide</span></div>
  <div class="fg-sp__row"><code>.lead</code><span class="fg-sp__n">0</span><span class="fg-sp__n fg-sp__n--hot">1</span><span class="fg-sp__n">0</span><span class="fg-sp__note"></span></div>
  <div class="fg-sp__row"><code>p</code><span class="fg-sp__n">0</span><span class="fg-sp__n">0</span><span class="fg-sp__n fg-sp__n--hot">1</span><span class="fg-sp__note">weakest</span></div>
</div>`,
  },

  'contrast': {
    label: 'Contrast examples: light grey on white fails at 2.1 to 1; dark grey passes at 7.6 to 1; white on light blue fails; white on dark blue passes.',
    caption: '**Contrast.** Normal text needs at least **4.5:1** against its background, and large text and focus rings need 3:1. `#767676` is the lightest grey that passes on white.',
    html: `<div class="fg-ct">
  <div class="fg-ct__sw fg-ct__sw--1"><span class="fg-ct__txt">Aa Sample text</span><span class="fg-ct__meta">#b5b5b5 on white · 2.1:1 ${no}</span></div>
  <div class="fg-ct__sw fg-ct__sw--2"><span class="fg-ct__txt">Aa Sample text</span><span class="fg-ct__meta">#767676 on white · 4.5:1 ${ok} just</span></div>
  <div class="fg-ct__sw fg-ct__sw--3"><span class="fg-ct__txt">Aa Sample text</span><span class="fg-ct__meta">#4b5563 on white · 7.6:1 ${ok}</span></div>
  <div class="fg-ct__sw fg-ct__sw--4"><span class="fg-ct__txt">Aa Button</span><span class="fg-ct__meta">white on #93c5fd · 1.8:1 ${no}</span></div>
  <div class="fg-ct__sw fg-ct__sw--5"><span class="fg-ct__txt">Aa Button</span><span class="fg-ct__meta">white on #1d4ed8 · 6.7:1 ${ok}</span></div>
</div>`,
  },

  'flex-axes': {
    label: 'A flex container in a row: the main axis runs left to right and is controlled by justify-content; the cross axis runs top to bottom and is controlled by align-items.',
    caption: '**Flexbox axes.** `display: flex` lines the children up along the **main axis** (a row by default). `justify-content` places them along it, and `align-items` across it, on the **cross axis**. With `flex-direction: column` the two axes swap.',
    html: `<div class="fg-fa">
  <div class="fg-fa__main"><span class="fg-fa__arrow fg-fa__arrow--x"></span><span class="fg-fa__lbl">main axis → <code>justify-content</code></span></div>
  <div class="fg-fa__body">
    <div class="fg-fa__box">${items(3, 'fg-item fg-item--var')}</div>
    <div class="fg-fa__cross"><span class="fg-fa__arrow fg-fa__arrow--y"></span><span class="fg-fa__lbl fg-fa__lbl--y">cross axis ↓ <code>align-items</code></span></div>
  </div>
</div>`,
  },

  'justify-content': {
    label: 'Five rows showing how justify-content places three items: flex-start, center, space-between, space-around and space-evenly.',
    caption: '**justify-content** shares out the free space on the main axis. `gap` adds fixed space between items whichever value you choose.',
    html: `<div class="fg-jc">${['flex-start', 'center', 'space-between', 'space-around', 'space-evenly'].map(v =>
      `<div class="fg-jc__row"><code>${v}</code><div class="fg-jc__box fg-jc__box--${v}">${items(3)}</div></div>`).join('')}</div>`,
  },

  'align-items': {
    label: 'Four flex containers showing align-items: stretch makes items full height; flex-start, center and flex-end place items of different heights at the top, middle or bottom.',
    caption: '**align-items** places items on the cross axis. The default, `stretch`, makes them as tall as the row, which is why flex cards come out the same height.',
    html: `<div class="fg-ai">${['stretch', 'flex-start', 'center', 'flex-end'].map(v =>
      `<div class="fg-ai__col"><code>${v}</code><div class="fg-ai__box fg-ai__box--${v}"><span class="fg-item fg-ai__a">1</span><span class="fg-item fg-ai__b">2</span><span class="fg-item fg-ai__c">3</span></div></div>`).join('')}</div>`,
  },

  'flex-grow': {
    label: 'Three rows: items at their basis leave free space; with flex-grow 1 they share it equally; with grow values 1, 2 and 1 the middle item takes twice as much.',
    caption: '**flex-basis and flex-grow.** Items start at their `flex-basis`. Whatever space is left is shared out by `flex-grow`: 1 : 1 : 1 equally, 1 : 2 : 1 gives the middle item twice the share. `flex: 1 1 14rem` sets grow, shrink and basis in one go.',
    html: `<div class="fg-fg">
  <div class="fg-fg__row"><code>flex: 0 0 4rem</code><div class="fg-fg__box"><span class="fg-item fg-fg__base">1</span><span class="fg-item fg-fg__base">2</span><span class="fg-item fg-fg__base">3</span><span class="fg-fg__free">free space</span></div></div>
  <div class="fg-fg__row"><code>flex: 1 1 4rem</code><div class="fg-fg__box"><span class="fg-item fg-fg__g1">1</span><span class="fg-item fg-fg__g1">2</span><span class="fg-item fg-fg__g1">3</span></div></div>
  <div class="fg-fg__row"><code>grow 1 · 2 · 1</code><div class="fg-fg__box"><span class="fg-item fg-fg__g1">1</span><span class="fg-item fg-fg__g2">2</span><span class="fg-item fg-fg__g1">3</span></div></div>
</div>`,
  },

  'grid-lines': {
    label: 'A three-column, two-row grid with numbered lines from 1 to 4 across and 1 to 3 down; a gap between tracks; one item spanning from line 1 to 3.',
    caption: '**Grid lines and tracks.** Lines are numbered from 1, and negative numbers count from the end (`-1` is the last line). The spaces between lines are **tracks**, and `gap` is the space between tracks. `grid-column: 1 / 3` runs from line 1 to line 3, the same as `span 2`.',
    html: `<div class="fg-gl">
  <div class="fg-gl__nums"><span class="fg-gl__n fg-gl__n--1">1</span><span class="fg-gl__n fg-gl__n--2">2</span><span class="fg-gl__n fg-gl__n--3">3</span><span class="fg-gl__n fg-gl__n--4">4 <small>(−1)</small></span></div>
  <div class="fg-gl__wrap">
    <div class="fg-gl__rows"><span>1</span><span>2</span><span>3</span></div>
    <div class="fg-gl__grid">
      <span class="fg-gl__cell fg-gl__cell--span"><code>grid-column: 1 / 3</code></span>
      <span class="fg-gl__cell">track</span>
      <span class="fg-gl__cell">track</span><span class="fg-gl__cell fg-gl__cell--gap">← gap →</span><span class="fg-gl__cell">track</span>
    </div>
  </div>
</div>`,
  },

  'auto-fit': {
    label: 'The same grid with repeat auto-fit minmax in three widths: one column on a phone, two on a tablet, four on a laptop.',
    caption: '**repeat(auto-fit, minmax(12rem, 1fr)).** One rule, three screens: the browser fits as many columns as are at least 12rem wide, and the columns share what is left. There are no media queries.',
    html: `<div class="fg-af">
  <div class="fg-af__dev"><span class="fg-af__name">phone</span><div class="fg-af__screen fg-af__screen--s"><div class="fg-af__grid">${items(4, 'fg-af__card')}</div></div></div>
  <div class="fg-af__dev"><span class="fg-af__name">tablet</span><div class="fg-af__screen fg-af__screen--m"><div class="fg-af__grid">${items(4, 'fg-af__card')}</div></div></div>
  <div class="fg-af__dev"><span class="fg-af__name">laptop</span><div class="fg-af__screen fg-af__screen--l"><div class="fg-af__grid">${items(4, 'fg-af__card')}</div></div></div>
</div>`,
  },

  'mobile-first': {
    label: 'A ruler of screen widths: from 0 the base styles give one column, from 600 pixels a media query gives two columns, from 900 pixels another gives three.',
    caption: '**Mobile first.** The base styles are for the smallest screen. Each `min-width` query adds to the one before as the screen grows, and at 1000px both queries apply, with the later one winning.',
    html: `<div class="fg-mf">
  <div class="fg-mf__seg"><span class="fg-mf__at">0px</span><div class="fg-mf__cols fg-mf__cols--1"><span></span></div><code>base styles</code><span class="fg-muted">1 column</span></div>
  <div class="fg-mf__seg"><span class="fg-mf__at">600px</span><div class="fg-mf__cols fg-mf__cols--2"><span></span><span></span></div><code>@media (min-width: 600px)</code><span class="fg-muted">2 columns</span></div>
  <div class="fg-mf__seg"><span class="fg-mf__at">900px</span><div class="fg-mf__cols fg-mf__cols--3"><span></span><span></span><span></span></div><code>@media (min-width: 900px)</code><span class="fg-muted">3 columns</span></div>
</div>`,
  },

  'position': {
    label: 'Four position values: relative moves a box but keeps its original space; absolute places a box inside its positioned parent; fixed stays in the screen while the page scrolls; sticky scrolls until it reaches its top offset.',
    caption: '**position.** `relative` nudges a box and keeps its space (the dashed outline). `absolute` leaves the flow and is placed inside the nearest positioned ancestor, its **containing block**. `fixed` is placed in the screen. `sticky` scrolls normally until it reaches its `top`, then sticks.',
    html: `<div class="fg-pos">
  <div class="fg-pos__panel"><code>relative</code><div class="fg-pos__stage"><span class="fg-pos__ghost"></span><span class="fg-pos__box fg-pos__box--rel">top: 10px; left: 14px</span><span class="fg-pos__line"></span><span class="fg-pos__line"></span></div></div>
  <div class="fg-pos__panel"><code>absolute</code><div class="fg-pos__stage fg-pos__stage--cb"><span class="fg-pos__cb">parent: position: relative</span><span class="fg-pos__box fg-pos__box--abs">top: 8px; right: 8px</span><span class="fg-pos__line"></span><span class="fg-pos__line"></span></div></div>
  <div class="fg-pos__panel"><code>fixed</code><div class="fg-pos__stage fg-pos__stage--screen"><span class="fg-pos__cb">the screen</span><span class="fg-pos__line"></span><span class="fg-pos__line"></span><span class="fg-pos__line"></span><span class="fg-pos__box fg-pos__box--fix">bottom: 8px; right: 8px</span></div></div>
  <div class="fg-pos__panel"><code>sticky</code><div class="fg-pos__stage fg-pos__stage--scroll"><span class="fg-pos__box fg-pos__box--sticky">top: 0 (stuck)</span><span class="fg-pos__line"></span><span class="fg-pos__line"></span><span class="fg-pos__line"></span><span class="fg-pos__scroll">scrolled ↑</span></div></div>
</div>`,
  },

  'stacking': {
    label: 'Stacking contexts: a menu with z-index 100 inside a toolbar with z-index 0 still paints below a card with z-index 1, because z-index only competes inside the same context.',
    caption: '**Stacking contexts.** `z-index` only competes between siblings in the same context. The menu\'s 100 counts **inside** the toolbar, and the toolbar (0) loses to the card (1), so the menu paints underneath. To fix it, raise the toolbar.',
    html: `<div class="fg-st">
  <div class="fg-st__col"><span class="fg-st__title">What you wrote</span>
    <div class="fg-st__ctx">page (root context)
      <div class="fg-st__ctx fg-st__ctx--inner"><code>.toolbar</code> z-index: 0 <span class="fg-muted">(new context)</span>
        <div class="fg-st__leaf"><code>.menu</code> z-index: 100</div></div>
      <div class="fg-st__leaf"><code>.card</code> z-index: 1</div>
    </div></div>
  <div class="fg-st__col"><span class="fg-st__title">What paints on top</span>
    <div class="fg-st__stack"><div class="fg-st__layer fg-st__layer--top"><code>.card</code> 1</div><div class="fg-st__layer"><code>.toolbar</code> 0 <span class="fg-muted">and everything inside it, menu 100 included</span></div><div class="fg-st__layer fg-st__layer--base">page</div></div></div>
</div>`,
  },

  'grid-areas': {
    label: 'A page grid with named areas: header across the top, nav, main and aside in the middle row, footer across the bottom; on phones the same areas stack in one column.',
    caption: '**grid-template-areas.** Each string is a row, and repeating a name makes that area span. The layout is drawn in the CSS, while the HTML stays in reading order for keyboard and screen-reader users.',
    html: `<div class="fg-ga">
  <div class="fg-ga__code"><code>"header header header"</code><code>"nav    main   aside"</code><code>"footer footer footer"</code></div>
  <div class="fg-ga__grid"><span class="fg-ga__a fg-ga__a--header">header</span><span class="fg-ga__a fg-ga__a--nav">nav</span><span class="fg-ga__a fg-ga__a--main">main</span><span class="fg-ga__a fg-ga__a--aside">aside</span><span class="fg-ga__a fg-ga__a--footer">footer</span></div>
</div>`,
  },

  'container-query': {
    label: 'On one 1000 pixel screen, the same card is horizontal in the wide main column and stacked in the narrow sidebar, because a container query looks at the column, not the screen.',
    caption: '**Container queries.** A media query sees only the screen, which is the same for both cards. `@container (min-width: 30rem)` sees each card\'s column, so the card in the wide column changes layout and the one in the sidebar doesn\'t.',
    html: `<div class="fg-cq">
  <span class="fg-cq__screen">screen: 1000px, the same for both</span>
  <div class="fg-cq__layout">
    <div class="fg-cq__col fg-cq__col--main"><span class="fg-cq__lbl">main column · 40rem ${ok} query matches</span><div class="fg-cq__card fg-cq__card--h"><span class="fg-cq__img"></span><span class="fg-cq__txt"><b>Card</b><i></i><i></i></span></div></div>
    <div class="fg-cq__col fg-cq__col--side"><span class="fg-cq__lbl">sidebar · 16rem ${no}</span><div class="fg-cq__card"><span class="fg-cq__img"></span><span class="fg-cq__txt"><b>Card</b><i></i><i></i></span></div></div>
  </div>
</div>`,
  },

  'cascade-layers': {
    label: 'Cascade layers stacked from weakest to strongest: reset, base, components, utilities, and unlayered styles on top.',
    caption: '**Cascade layers.** Between layers only the order counts: a later layer wins, however specific the earlier rule is. Specificity is compared only inside a layer. Unlayered styles beat every layer.',
    html: `<div class="fg-cl">
  <div class="fg-cl__layer fg-cl__layer--un"><span>unlayered styles</span><span class="fg-muted">strongest</span></div>
  <div class="fg-cl__layer fg-cl__layer--4"><code>@layer utilities</code><span class="fg-muted"><code>.mt-0</code> (0,1,0) wins</span></div>
  <div class="fg-cl__layer fg-cl__layer--3"><code>@layer components</code><span class="fg-muted"><code>.card h2</code> (0,1,1) loses</span></div>
  <div class="fg-cl__layer fg-cl__layer--2"><code>@layer base</code></div>
  <div class="fg-cl__layer fg-cl__layer--1"><code>@layer reset</code><span class="fg-muted">weakest</span></div>
  <div class="fg-cl__order"><code>@layer reset, base, components, utilities;</code> sets the order once</div>
</div>`,
  },

  'logical': {
    label: 'Logical properties in a left-to-right box and a right-to-left box: inline-start is on the left in English and on the right in Arabic; block-start is at the top in both.',
    caption: '**Logical properties.** Inline is the direction text runs and block is the direction lines stack. `inline-start` is the left in English and the right in Arabic, so `padding-inline-start` or `margin-inline-end` flips by itself with `dir="rtl"`.',
    html: `<div class="fg-lg">${['ltr', 'rtl'].map(d => `<div class="fg-lg__box" dir="${d}">
    <span class="fg-lg__dir">${d === 'ltr' ? 'English · <bdi>dir="ltr"</bdi>' : 'العربية · <bdi>dir="rtl"</bdi>'}</span>
    <span class="fg-lg__e fg-lg__e--bs">block-start</span>
    <span class="fg-lg__e fg-lg__e--is">inline-start</span>
    <span class="fg-lg__e fg-lg__e--ie">inline-end</span>
    <span class="fg-lg__e fg-lg__e--be">block-end</span>
    <span class="fg-lg__flow" dir="ltr">${d === 'ltr' ? 'text runs →' : '← text runs'}</span>
  </div>`).join('')}</div>`,
  },

  'clamp': {
    label: 'A bar chart of heading size by screen width with clamp: 28 pixels up to about 400 pixels wide, growing to 48 pixels at about 1070 pixels wide, then staying at 48.',
    caption: '**clamp(1.75rem, 1rem + 3vw, 3rem).** Below about 400px the minimum (28px) applies; then the size grows with the screen; above about 1070px it stops at the maximum (48px). The `1rem` part keeps the text growing when the reader zooms.',
    html: `<div class="fg-cp">
  <div class="fg-cp__chart">
    <span class="fg-cp__line fg-cp__line--max">max 48px</span><span class="fg-cp__line fg-cp__line--min">min 28px</span>
    ${[[320, 28], [480, 30], [640, 35], [800, 40], [960, 45], [1120, 48], [1280, 48], [1440, 48]].map(([w, s]) =>
      `<div class="fg-cp__bar"><span class="fg-cp__fill fg-cp__fill--${s}"><span class="fg-cp__val">${s}</span></span><span class="fg-cp__w">${w}</span></div>`).join('')}
  </div>
  <div class="fg-cp__axis"><span>screen width (px) →</span></div>
</div>`,
  },

  'subgrid': {
    label: 'Three cards side by side. Without subgrid their texts and links start at different heights; with subgrid every row lines up across the cards.',
    caption: '**Subgrid.** Without it, every card lays out its own rows, so a long title pushes that card\'s text and link down. With `grid-template-rows: subgrid`, all cards share the parent grid\'s rows, so titles, texts and links line up.',
    html: `<div class="fg-sg">${['without', 'with'].map(k => `<div class="fg-sg__part"><code>${k === 'with' ? 'grid-template-rows: subgrid' : 'without subgrid'}</code>
    <div class="fg-sg__cards fg-sg__cards--${k}">
      <div class="fg-sg__card"><b>Notes</b><span class="fg-sg__p">Short text.</span><span class="fg-sg__a">Open →</span></div>
      <div class="fg-sg__card"><b>Calendar and reminders for the family</b><span class="fg-sg__p">A longer description that wraps.</span><span class="fg-sg__a">Open →</span></div>
      <div class="fg-sg__card"><b>Files</b><span class="fg-sg__p">Medium text here.</span><span class="fg-sg__a">Open →</span></div>
    </div></div>`).join('')}</div>`,
  },
};

/** Every diagram, by the name a note's fence uses. */
export const FIGURES: Record<string, Figure> = { ...CSS_FIGURES, ...CODE_FIGURES, ...SQL_FIGURES, ...DESIGN_FIGURES };

/** The names notes can use. */
export const figureNames = () => Object.keys(FIGURES);

/** The HTML for one figure, or a visible note for authors when the name is unknown. */
export function renderFigure(name: string): string {
  const f = FIGURES[name];
  if (!f) return `<p class="fig-missing">Unknown figure "${esc(name)}". Known figures: ${esc(figureNames().join(', '))}.</p>`;
  return `<figure class="fig fig--${esc(name)}"><div class="fig__art" role="img" aria-label="${esc(f.label)}">${f.html}</div><figcaption>${inline(f.caption)}</figcaption></figure>`;
}
