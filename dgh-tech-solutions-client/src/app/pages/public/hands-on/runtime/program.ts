/**
 * Pure builders for the hands-on runners. Nothing here executes code: these
 * functions only assemble the program text (Web Worker) or the HTML document
 * (sandboxed preview iframe) that the runners execute.
 */
import { ExerciseFile, ExerciseTest } from '../../../../core/models/exercise';

/** Versioned vendor paths (see angular.json assets). Version in the path = safe long-term caching. */
export const VENDOR = {
  monaco:   'assets/vendor/monaco-0.52.2/vs',
  pyodide:  'assets/vendor/pyodide-314.0.8/pyodide.mjs',
  react:    'assets/vendor/react-18.3.1/react.development.js',
  reactDom: 'assets/vendor/react-18.3.1/react-dom.development.js',
  pglite:   'assets/vendor/pglite-0.5.16/index.js',
};

/** Saved files laid over the starter files (unknown names ignored, missing ones from the starter). */
export function mergeFiles(starter: ExerciseFile[], saved: ExerciseFile[] | null | undefined): ExerciseFile[] {
  return starter.map(s => ({ name: s.name, content: saved?.find(f => f.name === s.name)?.content ?? s.content }));
}

export const absoluteUrl = (path: string, base = document.baseURI): string => new URL(path, base).href;

/**
 * A table shown in the console (Python `display(df)` or `print(df)`): values already formatted as text; null = missing.
 * `kind` is DataFrame, Series or ndarray (a NumPy array); `dtype` the type of a Series or array; `numeric[i]`
 * whether column i holds numbers. An array has its `shape`, and its header and index are positions (`headerIsIndex`).
 */
export interface LogTable {
  columns: string[]; rows: (string | null)[][]; rowCount: number; index: boolean; nullText: string;
  kind?: 'DataFrame' | 'Series' | 'ndarray'; dtype?: string | null; numeric?: boolean[];
  shape?: number[]; headerIsIndex?: boolean;
}

/**
 * One console entry: a line of text, or (Python data libraries) a table or a chart.
 * `image` is a data: URL of a PNG drawn by matplotlib in the worker.
 */
/** `transient`: a status line ("Starting Python…") that the page removes once the run has finished. */
export interface LogLine { level: 'log' | 'info' | 'warn' | 'error'; text: string; table?: LogTable; image?: string; alt?: string; transient?: boolean; }
export interface TestResult { name: string; ok: boolean; message: string; }

/**
 * Helpers available to learner code and tests in the Worker and the preview:
 * console capture, value formatting, assert / assertEqual / tick.
 * `__send` must be defined before this runs.
 */
export const SHARED_HELPERS = String.raw`
function __fmt(v, d) {
  d = d || 0;
  if (typeof v === 'string') return d ? JSON.stringify(v) : v;
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'function') return '[Function' + (v.name ? ': ' + v.name : '') + ']';
  if (typeof v === 'bigint') return String(v) + 'n';
  if (typeof v !== 'object') return String(v);
  if (v instanceof Error) return v.name + ': ' + v.message;
  if (typeof Element !== 'undefined' && v instanceof Element) return '<' + v.tagName.toLowerCase() + '>';
  if (d > 3) return Array.isArray(v) ? '[Array]' : '[Object]';
  try {
    if (Array.isArray(v)) return '[' + v.map(function (x) { return __fmt(x, d + 1); }).join(', ') + ']';
    if (v instanceof Map) return 'Map(' + v.size + ') {' + Array.from(v).map(function (e) { return __fmt(e[0], d + 1) + ' => ' + __fmt(e[1], d + 1); }).join(', ') + '}';
    if (v instanceof Set) return 'Set(' + v.size + ') {' + Array.from(v).map(function (x) { return __fmt(x, d + 1); }).join(', ') + '}';
    var name = v.constructor && v.constructor !== Object && v.constructor.name ? v.constructor.name + ' ' : '';
    var keys = Object.keys(v);
    return name + '{' + (keys.length ? ' ' + keys.map(function (k) { return k + ': ' + __fmt(v[k], d + 1); }).join(', ') + ' ' : '') + '}';
  } catch (e) { return String(v); }
}
function __errText(e) {
  if (e && typeof e === 'object' && 'message' in e) return (e.name || 'Error') + ': ' + e.message;
  return 'Error: ' + __fmt(e);
}
['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
  console[level] = function () {
    __send({ t: 'log', level: level === 'debug' ? 'log' : level, text: Array.prototype.map.call(arguments, function (a) { return __fmt(a); }).join(' ') });
  };
});
function __eq(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  var ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(function (k) { return Object.prototype.hasOwnProperty.call(b, k) && __eq(a[k], b[k]); });
}
function assert(condition, message) { if (!condition) throw new Error(message || 'Assertion failed'); }
function assertEqual(actual, expected, message) {
  if (!__eq(actual, expected)) throw new Error((message ? message + ': ' : '') + 'expected ' + __fmt(expected, 1) + ', got ' + __fmt(actual, 1));
}
function tick(ms) { return new Promise(function (r) { setTimeout(r, ms || 0); }); }
async function __test(i, fn) {
  try { await fn(); __send({ t: 'test', i: i, ok: true, message: '' }); }
  catch (e) { __send({ t: 'test', i: i, ok: false, message: e && e.message ? e.message : __errText(e) }); }
}
`;

/**
 * JavaScript / TypeScript program for the Worker: learner sources (already JS)
 * followed by each test inline, so tests can call the learner's functions and
 * read their top-level variables.
 */
export function buildScriptProgram(sources: string[], tests: ExerciseTest[] | null, typeErrors?: string[]): string {
  const body = sources.join('\n;\n');
  if (!tests?.length) return body;
  return `${body}\n;\n${inlineTests(tests, typeErrors)}`;
}

/**
 * Tests, run one after another. TypeScript runs also pass the editor's type errors as
 * `__typeErrors` (file:line:col message), so a test can require type-correct code.
 */
function inlineTests(tests: ExerciseTest[], typeErrors?: string[]): string {
  const inline = tests.map((t, i) => `await __test(${i}, async () => {\n${t.code}\n});`).join('\n');
  const errors = typeErrors ? `var __typeErrors = ${JSON.stringify(typeErrors)};\n` : '';
  return `/* ── tests ── */\n${errors}${inline}`;
}

/**
 * TypeScript files that import from each other: compiled CommonJS modules and a tiny require()
 * for './name' imports. main.ts (or the first file) runs first; tests load the learner's modules
 * with __load('./math') and read their exports.
 */
export function buildModuleProgram(modules: { name: string; code: string }[], tests: ExerciseTest[] | null, typeErrors?: string[]): string {
  const key = (name: string) => './' + name.replace(/\.(ts|js)$/, '');
  const registry = modules.map(m => `${JSON.stringify(key(m.name))}: function (module, exports, require) {\n${m.code}\n}`).join(',\n');
  const entry = key(modules.find(m => m.name === 'main.ts')?.name ?? modules[0]?.name ?? 'main.ts');
  const loader = `var __defs = {${registry}};
var __cache = {};
function __load(id) {
  var k = String(id).replace(/\\.(ts|js)$/, '');
  if (k.indexOf('./') !== 0) k = './' + k;
  if (__cache[k]) return __cache[k].exports;
  if (!__defs[k]) throw new Error('Cannot find module "' + id + '". Import your own files as "./name" (without .ts).');
  var mod = { exports: {} };
  __cache[k] = mod;
  __defs[k](mod, mod.exports, __load);
  return mod.exports;
}
__load(${JSON.stringify(entry)});`;
  if (!tests?.length) return loader;
  return `${loader}\n;\n${inlineTests(tests, typeErrors)}`;
}

/** True when compiled code imports one of the learner's own files (a relative require). */
export const importsLocalFile = (compiled: string) => /\brequire\(\s*["']\.\.?\//.test(compiled);

/** Make text safe inside an inline <script> (a literal "</script" would end the element). */
export function scriptSafe(code: string): string {
  return code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}

/** JSON that can sit inside an inline <script>. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Bridge script for the preview iframe: posts logs / test results to the parent with a per-run nonce. */
function previewBridge(nonce: string, tests: ExerciseTest[] | null, startTests: string): string {
  return `
(function () {
  var __nonce = ${jsonForScript(nonce)};
  window.__send = function (m) { m.nonce = __nonce; parent.postMessage(m, '*'); };
})();
${SHARED_HELPERS}
window.addEventListener('error', function (e) { __send({ t: 'log', level: 'error', text: e.message || 'Script error' }); });
window.addEventListener('unhandledrejection', function (e) { __send({ t: 'log', level: 'error', text: 'Unhandled promise rejection: ' + __errText(e.reason) }); });
window.__runTests = async function () {
  var tests = ${jsonForScript(tests ?? [])};
  var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  for (var i = 0; i < tests.length; i++) {
    var fn;
    try { fn = new AsyncFunction(tests[i].code); }
    catch (e) { __send({ t: 'test', i: i, ok: false, message: 'Test could not run: ' + __errText(e) }); continue; }
    await __test(i, fn);
  }
  __send({ t: 'done' });
};
${startTests}
`;
}

const DONE_AFTER_LOAD = `
window.addEventListener('load', function () {
  setTimeout(function () { window.__runTests(); }, 50);
});`;

/** Insert `html` before the first match of `tag` (case-insensitive), or fall back. */
function insertBefore(doc: string, tag: RegExp, html: string, fallback: (d: string) => string): string {
  const m = tag.exec(doc);
  return m ? doc.slice(0, m.index) + html + doc.slice(m.index) : fallback(doc);
}

/**
 * HTML & CSS exercise: the learner's index.html with their CSS in <head> and
 * JS at the end of <body>. Tests run after the page has loaded.
 */
export function buildWebDocument(files: { name: string; content: string }[], tests: ExerciseTest[] | null, nonce: string): string {
  const html = files.find(f => f.name.endsWith('.html'))?.content ?? '<!doctype html><html><head></head><body></body></html>';
  const css = files.filter(f => f.name.endsWith('.css')).map(f => f.content).join('\n');
  const js = files.filter(f => f.name.endsWith('.js'));

  const bridge = `<script>${scriptSafe(previewBridge(nonce, tests, DONE_AFTER_LOAD))}</script>`;
  const style = css ? `<style>${css.replace(/<\/(style)/gi, '<\\/$1')}</style>` : '';
  const tail = js.map(f => `<script>${scriptSafe(f.content)}\n//# sourceURL=${f.name}</script>`).join('');

  // The bridge goes first in <head> so it runs before any learner script.
  const headOpen = /<head(\s[^>]*)?>/i.exec(html);
  let doc = headOpen
    ? html.slice(0, headOpen.index + headOpen[0].length) + bridge + html.slice(headOpen.index + headOpen[0].length)
    : insertBefore(html, /<body[\s>]/i, `<head>${bridge}</head>`, d => bridge + d);
  // Learner CSS last in <head> (after their own <style>/<link>), learner JS last in <body>.
  doc = insertBefore(doc, /<\/head\s*>/i, style, d => insertBefore(d, /<body[\s>]/i, style, x => style + x));
  doc = insertBefore(doc, /<\/body\s*>/i, tail, d => d + tail);
  return doc;
}

/**
 * React exercise: compiled CommonJS modules, a tiny require() that maps
 * 'react' / 'react-dom' to the UMD globals, and App (default export) mounted into #root.
 * Tests get that require() as window.__load.
 */
export function buildReactDocument(
  modules: { name: string; code: string }[],
  css: string,
  tests: ExerciseTest[] | null,
  nonce: string,
  vendor: { react: string; reactDom: string },
): string {
  const registry = modules.map(m => {
    const id = './' + m.name.replace(/\.(jsx|tsx|js|ts)$/, '');
    return `${jsonForScript(id)}: function (module, exports, require) {\n${m.code}\n}`;
  }).join(',\n');

  const app = `
(function () {
  var defs = {${registry}};
  var cache = {};
  function req(id) {
    if (id === 'react') return window.React;
    if (id === 'react-dom' || id === 'react-dom/client') return window.ReactDOM;
    var key = id.replace(/\\.(jsx|tsx|js|ts)$/, '');
    if (key.indexOf('./') !== 0) key = './' + key;
    if (/\\.css$/.test(id)) return {};
    if (cache[key]) return cache[key].exports;
    if (!defs[key]) throw new Error('Cannot find module "' + id + '"');
    var module = { exports: {} };
    cache[key] = module;
    defs[key](module, module.exports, req);
    return module.exports;
  }
  // Tests can load the learner's modules (e.g. __load('./App').Button) and render components with their own props.
  window.__load = req;
  try {
    var mod = req('./App');
    var App = mod.default || mod.App;
    if (typeof App !== 'function') throw new Error('App.jsx must export a component: export default function App() { ... }');
    var root = ReactDOM.createRoot(document.getElementById('root'));
    ReactDOM.flushSync(function () { root.render(React.createElement(App)); });
  } catch (e) {
    console.error(__errText(e));
  }
  setTimeout(function () { window.__runTests(); }, 30);
})();`;

  return `<!doctype html><html><head><meta charset="utf-8">
<script>${scriptSafe(previewBridge(nonce, tests, ''))}</script>
<script src="${vendor.react}"></script>
<script src="${vendor.reactDom}"></script>
${css ? `<style>${css.replace(/<\/(style)/gi, '<\\/$1')}</style>` : ''}
</head><body><div id="root"></div>
<script>${scriptSafe(app)}</script>
</body></html>`;
}
