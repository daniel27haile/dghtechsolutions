/**
 * Builds one HTML & CSS question: slug, learner-facing instructions, starter and solution files, tests.
 *
 * Every question is a page question (runtime "web"): index.html + styles.css in the sandboxed preview.
 * The learner writes the markup and the styles; tests run after the page has loaded.
 *
 * Tests never depend on how wide the learner's Preview happens to be.
 * `await _at(width, d => { … })` renders a copy of the learner's page (their HTML and CSS, no scripts)
 * in an off-screen frame of exactly that width and runs the function inside it, with `d` = that
 * page's document. The function can assert (a failure comes back as the test's message) or return
 * a value (numbers, strings, plain objects). It runs in the frame, so it can't see the test's
 * variables: pass data in with { arg } and read it as the second parameter.
 * So tests check real layout ("the cards sit in one row at 1000px and stack at 360px"). The copy
 * also makes the page deterministic:
 *  - prefers-color-scheme and prefers-reduced-motion are forced (light / no-preference unless a test
 *    asks for { dark: true } or { reducedMotion: true }), so the learner's own OS settings don't matter;
 *  - { print: true } applies print styles;
 *  - :hover, :focus, :focus-visible, :focus-within and :active become classes (.dgh-hover …), so
 *    `_state(el, 'hover')` shows the styles a hovered element gets, with the real cascade.
 * (The preview is a sandboxed frame with an opaque origin, so it can't read a nested frame's
 * document directly; the frame runs the check and posts the result back.)
 *
 * Code is written with the `js` tag from the JavaScript course: backslashes reach the learner
 * unchanged, and the escaped backtick (\`) and \${ are turned back into ` and ${.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise } from '../react-course/types';
import { LEVEL_PREFIX, js } from '../js-course/build';

export { js };

export interface HtmlExercise extends ReactExercise { runtime: 'web' }

/**
 * Helpers a test can use. Only the helpers a test mentions (and what they need) are added to it,
 * which keeps each test well under the 10,000-character limit.
 *  _at(width, fn, opts?)  run fn(d, arg) in the learner's page rendered at that width (frames are reused
 *                         within a run). opts: { height, dark, reducedMotion, print, fresh, arg }
 * These run inside fn (or in the test itself, on the live preview's document):
 *  _q(d, sel, what?)      d.querySelector(sel), failing with a clear message when it's missing
 *  _qa(d, sel)            all matches, as an array
 *  _text(el)              text content with whitespace collapsed
 *  _css(el, prop, pseudo?) computed value, e.g. _css(btn, 'background-color'), _css(label, 'content', '::after')
 *  _px(el, prop, pseudo?) computed value as a number of pixels
 *  _r(el)                 getBoundingClientRect()
 *  _rgb(d, color)         any CSS colour as the browser computes it: _rgb(d, '#fff') → 'rgb(255, 255, 255)'
 *  _contrast(a, b)        contrast ratio of two computed colours (WCAG)
 *  _pix(d, color)         any colour (also color-mix(), oklch() …) as the [r, g, b] it paints in sRGB
 *  _lum([r, g, b])        relative luminance, 0 (black) to 1 (white)
 *  _bg(el)                the colour actually behind an element (first non-transparent background up the tree)
 *  _state(el, ...states)  add 'hover' / 'focus' / 'focus-visible' / 'focus-within' / 'active'; returns undo()
 *  _settle(d)             finish running transitions, so computed styles show end values
 *  _rules(d)              every style rule, flattened: { selector, rule, at: ['Media (min-width: 600px)', …] }.
 *                         Use it in the test itself, as _rules(document): inside _at the CSS is rewritten.
 *  _cssText()             the learner's CSS without comments (in the test itself, not inside _at)
 *  _noScroll(d, what)     the page must not scroll sideways
 *  _near(got, want, tol, what) numbers within a tolerance
 */
const HELPERS: { name: string; deps: string[]; code: string }[] = [
  { name: '_settle', deps: [], code: js`const _settle = d => {
  d.getAnimations().forEach(a => { if ('transitionProperty' in a) { try { a.finish(); } catch (e) {} } });
};` },
  { name: '_q', deps: [], code: js`const _q = (d, sel, what) => {
  const el = d.querySelector(sel);
  assert(el, (what || 'An element matching "' + sel + '"') + ' was not found');
  return el;
};` },
  { name: '_qa', deps: [], code: js`const _qa = (d, sel) => Array.from(d.querySelectorAll(sel));` },
  { name: '_text', deps: [], code: js`const _text = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();` },
  { name: '_css', deps: [], code: js`const _css = (el, prop, pseudo) => el.ownerDocument.defaultView.getComputedStyle(el, pseudo || null).getPropertyValue(prop).trim();` },
  { name: '_px', deps: ['_css'], code: js`const _px = (el, prop, pseudo) => parseFloat(_css(el, prop, pseudo)) || 0;` },
  { name: '_r', deps: [], code: js`const _r = el => el.getBoundingClientRect();` },
  { name: '_rgb', deps: [], code: js`const _rgb = (d, color) => {
  const i = d.createElement('i');
  i.style.color = color;
  d.body.appendChild(i);
  const v = d.defaultView.getComputedStyle(i).color;
  i.remove();
  return v;
};` },
  { name: '_pix', deps: [], code: js`const _pix = (d, color) => {
  const c = d.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
};` },
  { name: '_lum', deps: [], code: js`const _lum = rgb => {
  const [r, g, b] = rgb.map(x => { x = x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};` },
  { name: '_contrast', deps: [], code: js`const _contrast = (a, b) => {
  const lum = c => {
    const m = String(c).match(/[\d.]+/g) || [0, 0, 0];
    const [r, g, b] = m.slice(0, 3).map(x => { x = Number(x) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};` },
  { name: '_bg', deps: ['_css'], code: js`const _bg = el => {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const c = _css(n, 'background-color');
    if (c && c !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(c)) return c;
  }
  return 'rgb(255, 255, 255)';
};` },
  { name: '_state', deps: ['_settle'], code: js`const _state = (el, ...states) => {
  const d = el.ownerDocument;
  states.forEach(s => el.classList.add('dgh-' + s));
  d.defaultView.getComputedStyle(el).color;
  _settle(d);
  return () => { states.forEach(s => el.classList.remove('dgh-' + s)); d.defaultView.getComputedStyle(el).color; _settle(d); };
};` },
  { name: '_rules', deps: [], code: js`const _rules = d => {
  const out = [];
  const walk = (list, at, parent) => {
    for (const r of Array.from(list || [])) {
      const kind = r.constructor.name.replace(/^CSS|Rule$/g, '');
      if (kind === 'Keyframes') continue;
      let sel = null;
      if (typeof r.selectorText === 'string') {
        sel = r.selectorText;
        if (parent) sel = sel.indexOf('&') >= 0 ? sel.replace(/&/g, ':is(' + parent + ')') : ':is(' + parent + ') ' + sel;
        out.push({ selector: sel, rule: r, at });
      }
      if (r.cssRules) walk(r.cssRules, sel ? at : at.concat(kind + ' ' + (r.conditionText || r.name || '')), sel || parent);
    }
  };
  Array.from(d.styleSheets).forEach(s => { try { walk(s.cssRules, [], null); } catch (e) {} });
  return out;
};` },
  { name: '_cssText', deps: [], code: js`const _cssText = () => Array.from(document.querySelectorAll('style')).map(s => s.textContent).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');` },
  { name: '_noScroll', deps: [], code: js`const _noScroll = (d, what) => {
  const w = d.documentElement.scrollWidth, c = d.documentElement.clientWidth;
  assert(w <= c + 1, (what || 'The page') + ' scrolls sideways: it is ' + w + 'px wide in a ' + c + 'px screen. Something is wider than the screen.');
};` },
  { name: '_near', deps: [], code: js`const _near = (got, want, tol, what) => {
  assert(Math.abs(got - want) <= tol, what + ': expected about ' + Math.round(want * 10) / 10 + ', got ' + Math.round(got * 10) / 10);
};` },
];

/** Runs a function inside an off-screen copy of the learner's page (see the header comment). */
const AT = js`const _at = async (width, fn, opts) => {
  opts = opts || {};
  const height = opts.height || 900;
  const key = [width, height, !!opts.dark, !!opts.reducedMotion, !!opts.print].join('|');
  const cache = window.__dghViews || (window.__dghViews = {});
  let frame = cache[key];
  if (!frame || opts.fresh) {
    const on = '(min-width: 0px)', off = '(max-width: 0px)';
    const media = q => {
      q = q.replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/g, opts.dark ? on : off)
        .replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/g, opts.dark ? off : on)
        .replace(/\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/g, opts.reducedMotion ? on : off)
        .replace(/\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/g, opts.reducedMotion ? off : on)
        .replace(/\(\s*(any-)?hover\s*:\s*hover\s*\)/g, on).replace(/\(\s*(any-)?hover\s*:\s*none\s*\)/g, off)
        .replace(/\(\s*(any-)?pointer\s*:\s*fine\s*\)/g, on).replace(/\(\s*(any-)?pointer\s*:\s*(coarse|none)\s*\)/g, off);
      if (opts.print) q = q.replace(/\bprint\b/g, '@P@').replace(/\bscreen\b/g, 'print').replace(/@P@/g, 'all');
      return q;
    };
    const fix = css => css.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@media([^{;]*)\{/g, (m, q) => '@media' + media(q) + '{')
      .replace(/:hover\b/g, '.dgh-hover').replace(/:focus-visible\b/g, '.dgh-focus-visible')
      .replace(/:focus-within\b/g, '.dgh-focus-within').replace(/:focus(?![\w-])/g, '.dgh-focus')
      .replace(/:active\b/g, '.dgh-active');
    const root = document.documentElement.cloneNode(true);
    root.querySelectorAll('script, iframe[data-dgh-view]').forEach(n => n.remove());
    root.querySelectorAll('style').forEach(s => { s.textContent = fix(s.textContent); });
    root.querySelectorAll('[style]').forEach(n => n.setAttribute('style', fix(n.getAttribute('style'))));
    const head = root.querySelector('head') || root;
    const base = document.createElement('style');
    base.textContent = 'html{scrollbar-width:none}::-webkit-scrollbar{display:none}';
    const boot = document.createElement('script');
    boot.textContent = 'function assert(c, m) { if (!c) throw new Error(m || "Assertion failed"); }\n'
      + 'function assertEqual(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m ? m + ": " : "") + "expected " + JSON.stringify(b) + ", got " + JSON.stringify(a)); }\n'
      + 'addEventListener("message", async function (e) { var m = e.data; if (!m || m.dghRun !== 1) return;'
      + ' try { var AF = Object.getPrototypeOf(async function () {}).constructor;'
      + ' var value = await new AF("d", "arg", m.helpers + "\\nreturn (" + m.fn + ")(d, arg);")(document, m.arg);'
      + ' parent.postMessage({ dghDone: m.id, ok: true, value: value === undefined ? null : value }, "*"); }'
      + ' catch (err) { parent.postMessage({ dghDone: m.id, ok: false, message: err && err.message ? err.message : String(err) }, "*"); } });';
    head.insertBefore(boot, head.firstChild);
    head.insertBefore(base, head.firstChild);
    frame = document.createElement('iframe');
    frame.setAttribute('data-dgh-view', '');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:absolute!important;left:-30000px!important;top:0!important;border:0!important;margin:0!important;'
      + 'max-width:none!important;min-width:0!important;width:' + width + 'px!important;height:' + height + 'px!important';
    const loaded = new Promise(r => frame.addEventListener('load', r, { once: true }));
    frame.srcdoc = '<!doctype html>' + root.outerHTML;
    document.body.appendChild(frame);
    await loaded;
    cache[key] = frame;
  }
  const id = Math.random().toString(36).slice(2);
  return new Promise((resolve, reject) => {
    const done = (fnc, v) => { clearTimeout(timer); removeEventListener('message', on); fnc(v); };
    const on = e => {
      if (e.source !== frame.contentWindow || !e.data || e.data.dghDone !== id) return;
      e.data.ok ? done(resolve, e.data.value) : done(reject, new Error(e.data.message));
    };
    const timer = setTimeout(() => done(reject, new Error('The test could not finish checking your page.')), 3000);
    addEventListener('message', on);
    frame.contentWindow.postMessage({ dghRun: 1, id, fn: String(fn), helpers: __H, arg: opts.arg }, '*');
  });
};`;

/** The helpers `code` uses (called or passed, as in `.map(_r)`), with their dependencies, in definition order. */
function helpersFor(code: string): typeof HELPERS {
  const need = new Set<string>();
  const add = (name: string) => {
    if (need.has(name)) return;
    need.add(name);
    HELPERS.find(h => h.name === name)!.deps.forEach(add);
  };
  for (const h of HELPERS) if (new RegExp(`(^|[^\\w$])${h.name}(?![\\w$])`).test(code)) add(h.name);
  return HELPERS.filter(h => need.has(h.name));
}

/**
 * A test: the helpers it uses, then its own code. The helpers are kept as one string (__H): the
 * test defines them from it, and _at sends the same string to the page copy it checks.
 */
export const test = (name: string, code: string): ExerciseTest => {
  const body = code.trim();
  const used = helpersFor(body);
  const usesAt = /(^|[^\w$])_at\(/.test(body);
  const lines: string[] = [];
  if (used.length || usesAt) lines.push(`const __H = ${JSON.stringify(used.map(h => h.code).join('\n'))};`);
  if (used.length) lines.push(`const { ${used.map(h => h.name).join(', ')} } = new Function(__H + '\\nreturn { ${used.map(h => h.name).join(', ')} };')();`);
  if (usesAt) lines.push(AT);
  lines.push(body);
  return { name, code: lines.join('\n') + '\n' };
};

/** A value that is the same in the starter and the solution, or differs. */
export type Pair = string | { starter: string; solution: string };

export interface HtmlSpec {
  n: number;
  title: string;
  slug: string;
  topic: string;
  summary: string;
  /** The question, one sentence. */
  question: string;
  /** What exactly to do: shown as a list under the question. */
  details: string[];
  /** A short example shown as a code block. */
  example?: string;
  exampleLang?: 'html' | 'css';
  minutes?: number;
  /**
   * index.html: the contents of <body>, wrapped in a standard page (doctype, lang, charset,
   * viewport, title). A value that starts with "<!doctype" is used as the whole file.
   */
  html: Pair;
  css: Pair;
  /** Put a line about set screen widths under the question (for layout questions). */
  widths?: boolean;
  tests: ExerciseTest[];
  hints: string[];
}

const minutesFor = (level: LevelKey, m?: number) => m ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 20);
const pick = (p: Pair, which: 'starter' | 'solution') => (typeof p === 'string' ? p : p[which]);

function page(title: string, body: string): string {
  if (/^\s*<!doctype/i.test(body)) return body.trim() + '\n';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
</head>
<body>
${body.trim().split('\n').map(l => (l ? '  ' + l : l)).join('\n')}
</body>
</html>
`;
}

export function question(level: LevelKey, s: HtmlSpec): HtmlExercise {
  const files = (which: 'starter' | 'solution'): ExerciseFile[] => [
    { name: 'index.html', content: page(s.title, pick(s.html, which)) },
    { name: 'styles.css', content: pick(s.css, which).trim() + '\n' },
  ];
  return {
    slug: `html-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    runtime: 'web',
    estimatedMinutes: minutesFor(level, s.minutes),
    tags: ['html-css-course', s.topic],
    instructions: [
      `**Question:** ${s.question}`,
      '',
      ...s.details.map(d => `- ${d}`),
      ...(s.example ? ['', '```' + (s.exampleLang ?? 'css'), s.example.trim(), '```'] : []),
      '',
      'Write your markup in **index.html** and your styles in **styles.css**.',
      'Press **Run** to see your page in the **Preview**, then **Run tests**.',
      ...(s.widths ? ['The tests draw your page at set screen widths (such as 360px for a phone and 1000px for a laptop), so the size of your Preview doesn\'t matter.'] : []),
    ].join('\n').trim(),
    starterFiles: files('starter'),
    solutionFiles: files('solution'),
    tests: s.tests,
    hints: s.hints,
  };
}
