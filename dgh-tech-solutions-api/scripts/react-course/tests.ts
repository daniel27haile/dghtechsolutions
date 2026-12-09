/**
 * Test building blocks for the React questions. Tests run in the preview iframe after the
 * learner's App has mounted (see buildReactDocument in the client): `React`, `ReactDOM`,
 * `assert`, `assertEqual`, `tick` and `__load` (the learner's modules) are available.
 *
 * Each test mounts its own fresh copy of the component, off screen, so tests don't depend
 * on each other or on what the learner clicked in the preview. Failure messages describe
 * what the page shows; they never contain the code that would fix it.
 */
import type { ExerciseTest } from './types';

const PRELUDE = String.raw`
const h = React.createElement;
const txt = el => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
const appModule = () => __load('./App');
const component = name => {
  const c = appModule()[name];
  assert(typeof c === 'function', 'App.jsx should export a component named ' + name + ' (export function ' + name + ' ...)');
  return c;
};
const unmount = () => {
  if (window.__view) { window.__view.root.unmount(); window.__view.el.remove(); window.__view = null; }
};
const mount = element => {
  unmount();
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;left:-10000px;top:0;width:800px';
  document.body.appendChild(el);
  const root = ReactDOM.createRoot(el);
  ReactDOM.flushSync(() => root.render(element));
  window.__view = { root, el };
  return el;
};
const render = async element => { const v = mount(element); await tick(); return v; };
const fresh = () => {
  const m = appModule();
  const App = m.default || m.App;
  assert(typeof App === 'function', 'Keep the default export: export default function App() { ... }');
  return render(h(App));
};
const all = (v, sel) => Array.from(v.querySelectorAll(sel));
const texts = (v, sel) => all(v, sel).map(txt);
const one = (v, sel, what) => { const el = v.querySelector(sel); assert(el, 'Could not find ' + (what || sel) + ' on the page'); return el; };
const button = (v, label) => {
  const b = all(v, 'button').find(x => txt(x) === label);
  assert(b, 'Could not find a button with the text "' + label + '"');
  return b;
};
const hasButton = (v, label) => all(v, 'button').some(x => txt(x) === label);
const click = async el => { el.click(); await tick(); };
const typeInto = async (el, value) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  await tick();
};
// A form submit that nothing handles would reload the preview and stop the tests: catch it here and fail clearly.
if (!window.__submitGuard) {
  window.__submitGuard = true;
  window.addEventListener('submit', e => { window.__reloaded = !e.defaultPrevented; e.preventDefault(); });
}
const pressSubmit = async (v, label) => {
  window.__reloaded = false;
  await click(button(v, label));
  assert(!window.__reloaded, 'Submitting the form reloaded the page. Stop the browser default in your submit handler (event.preventDefault())');
};
`;

/** A test: `code` runs after the shared helpers above. */
export const test = (name: string, code: string): ExerciseTest => ({ name, code: `${PRELUDE}\n${code.trim()}\n` });

/** The helpers' source, for the verification harness. */
export const TEST_PRELUDE = PRELUDE;

/**
 * Extra helpers for the Medium and Advanced levels (added after PRELUDE, so Easy tests are unchanged).
 * Every helper that replaces a browser global restores it, even when the test fails.
 */
const EXTRA = String.raw`
const num = s => Number((String(s).match(/-?\d+(?:\.\d+)?/) || [NaN])[0]);
const exported = name => {
  const x = appModule()[name];
  assert(x !== undefined, 'App.tsx should export ' + name + ' (for example export function ' + name + ' ...)');
  return x;
};
const fromFile = (file, name) => {
  let m;
  try { m = __load('./' + file); } catch (e) { assert(false, 'Could not load ' + file + '.tsx: ' + (e && e.message)); }
  assert(m[name] !== undefined, file + '.tsx should export ' + name);
  return m[name];
};
const field = (v, label) => {
  const controls = all(v, 'input,select,textarea');
  const byAria = controls.find(el => el.getAttribute('aria-label') === label);
  if (byAria) return byAria;
  const lab = all(v, 'label').find(l => txt(l).replace(/\s*\*$/, '').startsWith(label));
  assert(lab, 'Could not find a field labelled "' + label + '"');
  const el = lab.control || (lab.htmlFor ? document.getElementById(lab.htmlFor) : null);
  assert(el, 'The label "' + label + '" should be connected to its field (put the field inside the <label>, or use htmlFor and id)');
  return el;
};
const hasField = (v, label) => { try { field(v, label); return true; } catch (e) { return false; } };
const json = (data, status) => {
  const s = status || 200;
  return { ok: s >= 200 && s < 300, status: s, json: () => Promise.resolve(data), text: () => Promise.resolve(JSON.stringify(data)) };
};
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
// Replace fetch while body runs: impl(url, init, callNumber) returns the response promise. calls lists every request.
const withFetch = async (impl, body) => {
  const real = window.fetch;
  const calls = [];
  window.fetch = (url, init) => { calls.push({ url: String(url), init: init || {} }); return impl(String(url), init || {}, calls.length); };
  try { return await body(calls); } finally { window.fetch = real; }
};
const pressKey = async (el, key, opts) => {
  el.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: key, bubbles: true, cancelable: true }, opts || {})));
  await tick();
};
const waitFor = async (fn, what, ms) => {
  const end = Date.now() + (ms || 1500);
  let last = null;
  while (Date.now() < end) {
    try { if (fn()) return; last = null; } catch (e) { last = e; }
    await tick(10);
  }
  if (last) throw last;
  assert(false, what);
};
// Focus spy: in the preview, document.activeElement doesn't follow focus(), so record focus() calls instead.
const focusSpy = () => {
  const proto = HTMLElement.prototype;
  const real = proto.focus;
  const log = [];
  proto.focus = function (o) { log.push(this); return real.call(this, o); };
  return { log, last: () => log[log.length - 1], restore: () => { proto.focus = real; } };
};
const setHash = async hash => { location.hash = hash; await tick(30); };
// Click a link without letting the browser follow it: in the preview, a followed link would replace the whole page.
const clickLink = async a => {
  let prevented = null;
  const guard = e => { prevented = e.defaultPrevented; e.preventDefault(); };
  window.addEventListener('click', guard);
  try { a.click(); } finally { window.removeEventListener('click', guard); }
  await tick(30);
  assert(prevented, 'Clicking the link "' + txt(a) + '" would reload the preview. In your Link component, call event.preventDefault() and set location.hash yourself');
};
// Render a hook inside a tiny component. result.current is the hook's latest return value.
const renderHook = async (hook, initialProps) => {
  const result = { current: undefined, renders: 0 };
  let setProps = null;
  function HookProbe() {
    const [p, sp] = React.useState({ v: initialProps });
    setProps = sp;
    result.current = hook(p.v);
    result.renders++;
    return null;
  }
  await render(h(HookProbe));
  return { result, rerender: async next => { ReactDOM.flushSync(() => setProps({ v: next })); await tick(); } };
};
const act = async fn => { let r; ReactDOM.flushSync(() => { r = fn(); }); await tick(); if (r && r.then) { await r; await tick(); } };
`;

/** A Medium/Advanced test: shared helpers, the extra helpers, then `code`. */
export const testPlus = (name: string, code: string): ExerciseTest => ({ name, code: `${PRELUDE}\n${EXTRA}\n${code.trim()}\n` });

/** The extra helpers' source, for the verification harness. */
export const TEST_EXTRA = EXTRA;
