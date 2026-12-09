/**
 * Builds one JavaScript question: slug, learner-facing instructions, starter and solution files, tests.
 *
 * Two kinds of question:
 *  - script questions (runtime "javascript"): main.js runs in a Web Worker, and each test is
 *    inlined after the learner's code, so tests call the learner's functions directly;
 *  - page questions (runtime "web"): index.html + styles.css + script.js in the sandboxed preview,
 *    for DOM work. Tests run after the page loads; each mounts its own fresh copy of the markup
 *    and calls the learner's setup function on it.
 *
 * Code is written with the `js` tag: backslashes reach the learner unchanged, and the escaped
 * backtick (\`) and \${ that TypeScript needs are turned back into ` and ${.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise } from '../react-course/types';

export type JsRuntime = 'javascript' | 'web';
export interface JsExercise extends ReactExercise { runtime: JsRuntime }

/** Raw template tag: keeps escapes like "\n" as written, and un-escapes \` and \${. */
export const js = (strings: TemplateStringsArray, ...values: unknown[]) =>
  String.raw({ raw: strings.raw }, ...values).replace(/\\`/g, '`').replace(/\\\$\{/g, '${');

/**
 * Helpers every test can use. They are declared inside the test, so they never clash with the learner's names.
 *  _eq(got, want, what)      deep equality (arrays, objects, Map, Set, Date) with an "expected … got …" message
 *  _fn(typeof name, 'name')  fail clearly if the learner didn't define the function or class
 *  _forbid(['sort'], fn)     run fn with those built-ins switched off: "build it yourself" rules
 *  _throws(fn, what, re?)    fn must throw (optionally with a message matching re)
 *  _rejects(fn, what)        the promise fn() returns must reject; returns the error
 *  _clock()                  fake setTimeout / setInterval / Date.now / performance.now; await c.tick(ms); c.restore()
 */
const BASE = js`const _eqv = (a, b) => {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  if (a instanceof Map || a instanceof Set || b instanceof Map || b instanceof Set) {
    if (a.constructor !== b.constructor || a.size !== b.size) return false;
    const x = [...a], y = [...b];
    return x.every((v, i) => _eqv(v, y[i]));
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && _eqv(a[k], b[k]));
};
const _eq = (got, want, what) => {
  if (!_eqv(got, want)) throw new Error((what ? what + ': ' : '') + 'expected ' + __fmt(want, 1) + ', got ' + __fmt(got, 1));
};
const _fn = (type, name) => assert(type === 'function', 'Define ' + name + ' (a function or class with exactly that name).');
const _OFF = {
  sort: [Array.prototype, 'sort', 'sort()'], reverse: [Array.prototype, 'reverse', 'reverse()'],
  reduce: [Array.prototype, 'reduce', 'reduce()'], reduceRight: [Array.prototype, 'reduceRight', 'reduceRight()'],
  join: [Array.prototype, 'join', 'join()'], indexOf: [Array.prototype, 'indexOf', 'indexOf()'],
  lastIndexOf: [Array.prototype, 'lastIndexOf', 'lastIndexOf()'], findIndex: [Array.prototype, 'findIndex', 'findIndex()'],
  includes: [Array.prototype, 'includes', 'includes()'], flat: [Array.prototype, 'flat', 'flat()'], flatMap: [Array.prototype, 'flatMap', 'flatMap()'],
  map: [Array.prototype, 'map', 'Array.prototype.map()'], filter: [Array.prototype, 'filter', 'Array.prototype.filter()'],
  forEach: [Array.prototype, 'forEach', 'Array.prototype.forEach()'], toSorted: [Array.prototype, 'toSorted', 'toSorted()'],
  toReversed: [Array.prototype, 'toReversed', 'toReversed()'],
  max: [Math, 'max', 'Math.max()'], min: [Math, 'min', 'Math.min()'],
  trim: [String.prototype, 'trim', 'trim()'], trimStart: [String.prototype, 'trimStart', 'trimStart()'], trimEnd: [String.prototype, 'trimEnd', 'trimEnd()'],
  Set: [globalThis, 'Set', 'Set'], stringify: [JSON, 'stringify', 'JSON.stringify()'], parse: [JSON, 'parse', 'JSON.parse()'],
  structuredClone: [globalThis, 'structuredClone', 'structuredClone()'],
  groupBy: [Object, 'groupBy', 'Object.groupBy()'], fromEntries: [Object, 'fromEntries', 'Object.fromEntries()'],
  bind: [Function.prototype, 'bind', 'Function.prototype.bind()'], call: [Function.prototype, 'call', 'Function.prototype.call()'],
  apply: [Function.prototype, 'apply', 'Function.prototype.apply()'], all: [Promise, 'all', 'Promise.all()'],
  race: [Promise, 'race', 'Promise.race()'], allSettled: [Promise, 'allSettled', 'Promise.allSettled()'], any: [Promise, 'any', 'Promise.any()'],
};
const _forbid = (names, fn) => {
  const saved = names.map(n => [_OFF[n][0], _OFF[n][1], Object.getOwnPropertyDescriptor(_OFF[n][0], _OFF[n][1])]);
  let used = null;
  names.forEach(n => {
    const [obj, key, label] = _OFF[n];
    Object.defineProperty(obj, key, { configurable: true, writable: true, value: function () { used = used || label; throw new Error('Write this without ' + label + ': the question asks you to build it yourself.'); } });
  });
  const restore = () => { for (const [obj, key, d] of saved) { if (d) Object.defineProperty(obj, key, d); else delete obj[key]; } };
  const fail = e => { if (used) throw new Error('Write this without ' + used + ': the question asks you to build it yourself.'); throw e; };
  let out;
  try { out = fn(); } catch (e) { restore(); fail(e); }
  if (out && typeof out.then === 'function') return out.then(v => { restore(); if (used) fail(); return v; }, e => { restore(); fail(e); });
  restore();
  if (used) fail();
  return out;
};
const _throws = (fn, what, re) => {
  let err = null, threw = false;
  try { fn(); } catch (e) { threw = true; err = e; }
  assert(threw, what + ' should throw an error');
  if (re) assert(re.test(String(err && err.message)), what + ' threw "' + (err && err.message) + '", but the message should match ' + re);
  return err;
};
const _rejects = async (fn, what) => {
  let err = null, failed = false;
  try { await fn(); } catch (e) { failed = true; err = e; }
  assert(failed, what + ' should reject (throw inside the async function)');
  return err;
};
const _clock = () => {
  const g = globalThis, perf = g.performance;
  const real = { st: g.setTimeout, ct: g.clearTimeout, si: g.setInterval, ci: g.clearInterval, now: Date.now, pnow: perf && perf.now };
  let now = 1000000, seq = 0, timers = [];
  const add = (fn, ms, args, every) => { const id = ++seq; timers.push({ id, at: now + Math.max(0, Number(ms) || 0), fn, args, every }); return id; };
  const clear = id => { timers = timers.filter(t => t.id !== id); };
  g.setTimeout = (fn, ms, ...args) => add(fn, ms, args, 0);
  g.setInterval = (fn, ms, ...args) => add(fn, ms, args, Math.max(1, Number(ms) || 0));
  g.clearTimeout = clear; g.clearInterval = clear;
  Date.now = () => now;
  if (perf) perf.now = () => now;
  const flush = () => new Promise(r => real.st.call(g, r, 0));
  return {
    get now() { return now; },
    pending: () => timers.length,
    async tick(ms) {
      const end = now + (Number(ms) || 0);
      for (let guard = 0; guard < 10000; guard++) {
        await flush();
        let due = null;
        for (const t of timers) if (t.at <= end && (!due || t.at < due.at || (t.at === due.at && t.id < due.id))) due = t;
        if (!due) break;
        now = due.at;
        if (due.every) due.at = now + due.every; else clear(due.id);
        due.fn(...due.args);
      }
      now = end;
      await flush();
    },
    restore() {
      g.setTimeout = real.st; g.clearTimeout = real.ct; g.setInterval = real.si; g.clearInterval = real.ci;
      Date.now = real.now;
      if (perf) { if (real.pnow) delete perf.now; }
    },
  };
};`;

/** Extra helpers for page questions: a fresh, off-screen copy of the markup and simple user actions. */
const DOM = js`const _mount = html => {
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;left:-10000px;top:0;width:800px';
  box.innerHTML = html;
  document.body.appendChild(box);
  return box;
};
const _text = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
const _click = (el, what) => { assert(el, (what || 'The element') + ' was not found'); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
const _type = (input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); };
const _submit = form => {
  const ev = new Event('submit', { bubbles: true, cancelable: true });
  form.dispatchEvent(ev);
  assert(ev.defaultPrevented, 'Submitting the form reloads the page: call event.preventDefault() in the submit handler.');
};
const _key = (el, key, extra) => { const ev = new KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, extra || {})); el.dispatchEvent(ev); return ev; };`;

/** A script-question test: the shared helpers, then the test's own code. */
export const test = (name: string, code: string): ExerciseTest => ({ name, code: BASE + '\n' + code.trim() + '\n' });

/** A page-question test: shared + DOM helpers, then the test's own code. */
export const domTest = (name: string, code: string): ExerciseTest => ({ name, code: BASE + '\n' + DOM + '\n' + code.trim() + '\n' });

export const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };

interface BaseSpec {
  n: number;
  title: string;
  slug: string;
  topic: string;
  summary: string;
  /** The question, one sentence. */
  question: string;
  /** What exactly to write: shown as a list under the question. */
  details: string[];
  /** A short usage example shown as a code block. */
  example?: string;
  minutes?: number;
  starter: string;
  solution: string;
  tests: ExerciseTest[];
  hints: string[];
}
export type JsSpec = BaseSpec;
export interface PageSpec extends BaseSpec {
  /** The <body> markup of index.html (the same in the starter and the solution). */
  body: string;
  /** Extra CSS appended to the shared page styles. */
  css?: string;
}

const minutesFor = (level: LevelKey, m?: number) => m ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 25);
const slugFor = (level: LevelKey, s: BaseSpec) => `js-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`;
const instructionsFor = (s: BaseSpec, tail: string[]) => [
  `**Question:** ${s.question}`,
  '',
  ...s.details.map(d => `- ${d}`),
  ...(s.example ? ['', '```js', s.example.trim(), '```'] : []),
  '',
  ...tail,
].join('\n').trim();

/** A script question: main.js in a Web Worker (no page). */
export function question(level: LevelKey, s: JsSpec): JsExercise {
  const file = (code: string): ExerciseFile[] => [{ name: 'main.js', content: code.trim() + '\n' }];
  return {
    slug: slugFor(level, s),
    title: s.title,
    summary: s.summary,
    level,
    runtime: 'javascript',
    estimatedMinutes: minutesFor(level, s.minutes),
    tags: ['javascript-course', s.topic],
    instructions: instructionsFor(s, [
      'Write your code in **main.js**.',
      'Use **Run** to see what `console.log` prints, then **Run tests** to check your work.',
    ]),
    starterFiles: file(s.starter),
    solutionFiles: file(s.solution),
    tests: s.tests,
    hints: s.hints,
  };
}

const PAGE_CSS = `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 1.5rem;
  color: #1f2937;
  background: #f6f8fb;
}

button {
  font: inherit;
  padding: 0.4rem 0.9rem;
  border: 1px solid #c7d2fe;
  border-radius: 6px;
  background: white;
  cursor: pointer;
}

input,
select {
  font: inherit;
  padding: 0.4rem 0.6rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

.hidden {
  display: none;
}
`;

/** A page question: index.html + styles.css + script.js in the sandboxed preview. */
export function page(level: LevelKey, s: PageSpec): JsExercise {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${s.title}</title>
</head>
<body>
${s.body.trim().split('\n').map(l => '  ' + l).join('\n')}
</body>
</html>
`;
  const css = PAGE_CSS + (s.css ? '\n' + s.css.trim() + '\n' : '');
  const files = (script: string): ExerciseFile[] => [
    { name: 'index.html', content: html },
    { name: 'styles.css', content: css },
    { name: 'script.js', content: script.trim() + '\n' },
  ];
  return {
    slug: slugFor(level, s),
    title: s.title,
    summary: s.summary,
    level,
    runtime: 'web',
    estimatedMinutes: minutesFor(level, s.minutes),
    tags: ['javascript-course', 'dom', s.topic],
    instructions: instructionsFor(s, [
      'Write your code in **script.js**; the page is in **index.html**.',
      'Find elements **inside the element your function receives** (`root.querySelector(…)`), not with `document`: the tests call your function on fresh copies of the markup.',
      'Press **Run** to try the page in the Preview, then **Run tests**.',
    ]),
    starterFiles: files(s.starter),
    solutionFiles: files(s.solution),
    tests: s.tests,
    hints: s.hints,
  };
}
