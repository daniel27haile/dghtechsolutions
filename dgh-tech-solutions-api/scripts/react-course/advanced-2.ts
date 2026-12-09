/**
 * Advanced level, questions 26–37: more custom hooks, then architecture and component design.
 */
import { js, question } from './build';
import { testPlus as t } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Advanced', s);

/** Test code: a fake IntersectionObserver the test controls. */
const FAKE_IO = js`const fakeIO = () => {
  const real = window.IntersectionObserver;
  const list = [];
  window.IntersectionObserver = class {
    constructor(cb, options) { this.cb = cb; this.options = options || {}; this.targets = []; this.disconnected = false; list.push(this); }
    observe(t) { this.targets.push(t); }
    unobserve(t) { this.targets = this.targets.filter(x => x !== t); }
    disconnect() { this.disconnected = true; this.targets = []; }
    takeRecords() { return []; }
  };
  const live = () => list.filter(o => !o.disconnected && o.targets.length);
  return {
    list, live,
    fire: (target, isIntersecting) => { for (const o of live()) if (o.targets.includes(target)) o.cb([{ target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 }], o); },
    restore: () => { window.IntersectionObserver = real; },
  };
};`;

/** Test code: a fake window.matchMedia. state maps a query to whether it matches. */
const FAKE_MEDIA = js`const fakeMedia = initial => {
  const real = window.matchMedia;
  const state = Object.assign({}, initial);
  const mqls = [];
  window.matchMedia = query => {
    const listeners = new Set();
    const m = {
      media: query, onchange: null, listeners,
      get matches() { return !!state[query]; },
      addEventListener: (type, fn) => { if (type === 'change') listeners.add(fn); },
      removeEventListener: (type, fn) => { if (type === 'change') listeners.delete(fn); },
      addListener: fn => listeners.add(fn),
      removeListener: fn => listeners.delete(fn),
      dispatchEvent: () => true,
    };
    mqls.push(m);
    return m;
  };
  return {
    set: (query, value) => { state[query] = value; for (const m of mqls) if (m.media === query) for (const fn of Array.from(m.listeners)) fn({ matches: value, media: query }); },
    listening: query => mqls.filter(m => m.media === query).reduce((n, m) => n + m.listeners.size, 0),
    restore: () => { window.matchMedia = real; },
  };
};`;

/** Test code: an error boundary for tests that expect a component to throw. */
const CATCH = js`class Catch extends React.Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() { return this.state.error ? h('p', { className: 'caught' }, String(this.state.error.message)) : this.props.children; }
}`;

const blur = js`const blur = async el => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); await tick(); };`;

export const advancedPart2: ReactExercise[] = [
  q({
    n: 26, title: 'Intersection observer hook', slug: 'use-in-view', topic: 'hooks', minutes: 30,
    summary: 'A reusable hook that tells a component when an element enters or leaves the viewport.',
    question: 'Create a reusable hook that reports when an element enters or leaves the viewport.',
    details: [
      'Export `useInView(ref: RefObject<Element>, options?: IntersectionObserverInit): boolean`. It observes `ref.current` with an `IntersectionObserver` and returns `true` while the element is intersecting',
      'Pass `options` (`root`, `rootMargin`, `threshold`) to the observer. Re-rendering with **the same** option values must keep the same observer (an options object written inline is a new object on every render, so depend on its values). Changing a value replaces the observer',
      'Disconnect the observer when the component unmounts',
      '`App` puts a `.target` box below a tall spacer and shows `<p role="status">` **Target is in view** / **Target is out of view**',
    ],
    exportsNote: 'Export `useInView` as well as `App`.',
    starter: js`import { RefObject, useEffect, useRef, useState } from 'react';

export function useInView(ref: RefObject<Element>, options?: IntersectionObserverInit): boolean {
  return false;
}

export default function App() {
  return (
    <div>
      <div style={{ height: 1200 }}>Scroll down</div>
      <div className="target">Target box</div>
    </div>
  );
}`,
    solution: js`import { RefObject, useEffect, useRef, useState } from 'react';

export function useInView(ref: RefObject<Element>, options: IntersectionObserverInit = {}): boolean {
  const [inView, setInView] = useState(false);
  const { root = null, rootMargin = '0px', threshold = 0 } = options;
  // An array threshold would be a new array each render: compare its numbers instead.
  const thresholdKey = Array.isArray(threshold) ? threshold.join(',') : String(threshold);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const thresholds = thresholdKey.split(',').map(Number);
    const observer = new IntersectionObserver(
      entries => setInView(entries[entries.length - 1].isIntersecting),
      { root, rootMargin, threshold: thresholds },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, root, rootMargin, thresholdKey]);

  return inView;
}

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { rootMargin: '0px 0px -50px 0px' });
  return (
    <div>
      <p role="status" style={{ position: 'sticky', top: 0, background: 'white' }}>
        {inView ? 'Target is in view' : 'Target is out of view'}
      </p>
      <div style={{ height: 1200 }}>Scroll down</div>
      <div ref={ref} className={'target' + (inView ? ' visible' : '')}>Target box</div>
    </div>
  );
}`,
    tests: [
      t('App reports when the target enters and leaves', FAKE_IO + js`
const io = fakeIO();
try {
  const v = await fresh();
  const target = one(v, '.target', 'the .target box');
  assert(io.live().some(o => o.targets.includes(target)), 'The .target box should be observed by an IntersectionObserver');
  const status = () => txt(one(v, '[role="status"]'));
  assertEqual(status(), 'Target is out of view', 'At first');
  await act(() => io.fire(target, true));
  assertEqual(status(), 'Target is in view', 'After the target enters the viewport');
  await act(() => io.fire(target, false));
  assertEqual(status(), 'Target is out of view', 'After it leaves again');
} finally { unmount(); io.restore(); }`),
      t('Uses the options, keeps one observer and cleans up', FAKE_IO + js`
const io = fakeIO();
try {
  const useInView = exported('useInView');
  let setMargin, force;
  function Probe() {
    const [margin, sm] = React.useState('100px');
    const [, f] = React.useState(0);
    setMargin = sm; force = f;
    const ref = React.useRef(null);
    const inView = useInView(ref, { rootMargin: margin, threshold: [0, 0.5] });
    return h('div', { ref }, inView ? 'yes' : 'no');
  }
  await render(h(Probe));
  assertEqual(io.live().length, 1, 'One observer should be watching the element');
  assertEqual(io.live()[0].options.rootMargin, '100px', 'Pass the options to the IntersectionObserver');
  await act(() => force(n => n + 1));
  assertEqual(io.list.length, 1, 'Re-rendering with the same option values should keep the same observer (an inline options object is new on every render: depend on its values)');
  await act(() => setMargin('200px'));
  assertEqual(io.live().length, 1, 'After rootMargin changes, the old observer should be disconnected and one new observer watching');
  assertEqual(io.live()[0].options.rootMargin, '200px', 'The new observer uses the new rootMargin');
  unmount();
  assertEqual(io.live().length, 0, 'After unmount no observer should still be watching');
} finally { unmount(); io.restore(); }`),
    ],
    hints: [
      'Create the observer in `useEffect`, call `observe(ref.current)`, and return `() => observer.disconnect()`.',
      'Destructure `rootMargin`, `root` and `threshold` and list those in the dependency array instead of the whole `options` object.',
      'An array `threshold` is a new array each render too: turn it into a string such as `threshold.join(\',\')` for the dependency.',
    ],
  }),
  q({
    n: 27, title: 'Media query hook', slug: 'use-media-query', topic: 'hooks', minutes: 25,
    summary: 'Track a CSS media query in React and clean up its listener.',
    question: 'Create a hook that tracks a media query and cleans up its event listener.',
    details: [
      'Export `useMediaQuery(query: string): boolean`. It returns whether `window.matchMedia(query)` matches, and the **first render already has the right value** (no flash of the wrong layout)',
      'It updates when the media query\'s `change` event fires, removes its listener on unmount, and when `query` changes it stops listening to the old query and follows the new one',
      'On the server there is no `window`: return `false` there (with `useSyncExternalStore`, that is the third argument)',
      '`App` shows `<p>` **Layout: wide** / **Layout: narrow** for `(min-width: 800px)` and `<p>` **Theme: dark** / **Theme: light** for `(prefers-color-scheme: dark)`',
    ],
    exportsNote: 'Export `useMediaQuery` as well as `App`.',
    starter: js`import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export function useMediaQuery(query: string): boolean {
  return false;
}

export default function App() {
  return <p>Layout: narrow</p>;
}`,
    solution: js`import { useCallback, useSyncExternalStore } from 'react';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false, // server render: no window
  );
}

export default function App() {
  const wide = useMediaQuery('(min-width: 800px)');
  const dark = useMediaQuery('(prefers-color-scheme: dark)');
  return (
    <div>
      <p>Layout: {wide ? 'wide' : 'narrow'}</p>
      <p>Theme: {dark ? 'dark' : 'light'}</p>
    </div>
  );
}`,
    tests: [
      t('Has the right value from the first render and follows changes', FAKE_MEDIA + js`
const m = fakeMedia({ '(min-width: 800px)': true });
try {
  const useMediaQuery = exported('useMediaQuery');
  const seen = [];
  const r = await renderHook(q => { const v = useMediaQuery(q); seen.push(v); return v; }, '(min-width: 800px)');
  assertEqual(seen[0], true, 'The first render should already return true for a matching query (read matchMedia(query).matches when the state starts)');
  await act(() => m.set('(min-width: 800px)', false));
  assertEqual(r.result.current, false, 'After the media query stops matching');
  await act(() => m.set('(min-width: 800px)', true));
  assertEqual(r.result.current, true, 'After it matches again');
} finally { unmount(); m.restore(); }`),
      t('Switches queries and removes listeners', FAKE_MEDIA + js`
const m = fakeMedia({ '(min-width: 800px)': false, '(max-width: 400px)': true });
try {
  const useMediaQuery = exported('useMediaQuery');
  const r = await renderHook(q => useMediaQuery(q), '(min-width: 800px)');
  assertEqual(m.listening('(min-width: 800px)'), 1, 'Listen for "change" events with one listener');
  await r.rerender('(max-width: 400px)');
  await tick();
  assertEqual(m.listening('(min-width: 800px)'), 0, 'When the query changes, remove the listener from the old query');
  assertEqual(m.listening('(max-width: 400px)'), 1, 'and listen to the new query');
  assertEqual(r.result.current, true, 'The value should follow the new query');
  unmount();
  assertEqual(m.listening('(max-width: 400px)'), 0, 'Unmounting should remove the listener');
} finally { unmount(); m.restore(); }`),
      t('App shows layout and theme', FAKE_MEDIA + js`
const m = fakeMedia({ '(min-width: 800px)': false, '(prefers-color-scheme: dark)': true });
try {
  const v = await fresh();
  assert(texts(v, 'p').includes('Layout: narrow'), 'Narrow screen, got: ' + texts(v, 'p').join(' | '));
  assert(texts(v, 'p').includes('Theme: dark'), 'Dark theme, got: ' + texts(v, 'p').join(' | '));
  await act(() => m.set('(min-width: 800px)', true));
  assert(texts(v, 'p').includes('Layout: wide'), 'After the screen gets wider');
} finally { unmount(); m.restore(); }`),
    ],
    hints: [
      '`useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` fits well: subscribe adds the "change" listener and returns a function that removes it.',
      'Wrap `subscribe` in `useCallback` with `[query]`: a new subscribe function makes React resubscribe.',
      'With `useState` + `useEffect` instead: start the state with `() => window.matchMedia(query).matches`, and in the effect read `.matches` again before adding the listener (the query may have changed).',
    ],
  }),
  q({
    n: 28, title: 'Composable form hook', slug: 'use-form', topic: 'hooks', minutes: 45,
    summary: 'A typed form hook that tracks values, touched fields, validation errors and submit status.',
    question: 'Build a form hook that tracks values, touched fields, validation errors, and submit status with TypeScript.',
    details: [
      'Export `useForm<T extends Record<string, string>>({ initialValues, validate, onSubmit })`. `validate(values)` returns an object of error messages by field name; `onSubmit(values)` may return a promise',
      'It returns `{ values, errors, touched, status, submitError, setValue(name, value), setTouched(name), handleSubmit(event?) }`. `errors` is **derived** from the current values (not stored); `touched` starts as `{}`; `status` is `\'idle\' | \'submitting\' | \'success\' | \'error\'`',
      '`handleSubmit` calls `event.preventDefault()` if given, marks **every** field touched, and stops if there are errors. Otherwise status becomes **submitting**, then **success**, or **error** with `submitError` set to the error message. A second submit while one is running is ignored',
      '`App({ onSubmit })` is a sign-up form with **Email** and **Password** fields and a **Sign up** button (**Signing up…** while submitting). A field\'s error shows only once it is touched (blurred, or after a submit). After success it shows **Thanks for signing up!**',
    ],
    exportsNote: 'Export `useForm` as well as `App`. `App` takes an optional `onSubmit` prop (use a fake one by default): the tests pass their own.',
    starter: js`import { FormEvent, useRef, useState } from 'react';

type Errors<T> = Partial<Record<keyof T, string>>;

export function useForm<T extends Record<string, string>>(options: {
  initialValues: T;
  validate: (values: T) => Errors<T>;
  onSubmit: (values: T) => Promise<void> | void;
}) {
  const [values, setValues] = useState(options.initialValues);
  return { values };
}

export default function App() {
  return <form><button>Sign up</button></form>;
}`,
    solution: js`import { FormEvent, useRef, useState } from 'react';

type Errors<T> = Partial<Record<keyof T, string>>;
type Touched<T> = Partial<Record<keyof T, boolean>>;
export type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

export function useForm<T extends Record<string, string>>(options: {
  initialValues: T;
  validate: (values: T) => Errors<T>;
  onSubmit: (values: T) => Promise<void> | void;
}) {
  const [values, setValues] = useState<T>(options.initialValues);
  const [touched, setTouchedState] = useState<Touched<T>>({});
  const [status, setStatus] = useState<SubmitStatus>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const running = useRef(false);

  // Derived on every render, so errors can never be out of date with values.
  const errors = options.validate(values);
  const hasErrors = Object.values(errors).some(Boolean);

  const setValue = (name: keyof T, value: string) => setValues(v => ({ ...v, [name]: value }));
  const setTouched = (name: keyof T) => setTouchedState(t => ({ ...t, [name]: true }));

  const handleSubmit = async (event?: { preventDefault(): void }) => {
    event?.preventDefault();
    if (running.current) return;
    const all: Touched<T> = {};
    for (const key of Object.keys(values) as (keyof T)[]) all[key] = true;
    setTouchedState(all);
    if (hasErrors) return;
    running.current = true;
    setStatus('submitting');
    setSubmitError(null);
    try {
      await options.onSubmit(values);
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      running.current = false;
    }
  };

  return { values, errors, touched, status, submitError, setValue, setTouched, handleSubmit };
}

type SignUp = { email: string; password: string };

const fakeSignUp = (values: SignUp) => new Promise<void>(resolve => setTimeout(resolve, 500));

export default function App({ onSubmit = fakeSignUp }: { onSubmit?: (values: SignUp) => Promise<void> | void }) {
  const form = useForm<SignUp>({
    initialValues: { email: '', password: '' },
    validate: v => ({
      email: v.email.includes('@') ? undefined : 'Enter a valid email',
      password: v.password.length >= 8 ? undefined : 'Use at least 8 characters',
    }),
    onSubmit,
  });
  const shown = (name: keyof SignUp) => (form.touched[name] ? form.errors[name] : undefined);

  if (form.status === 'success') return <p role="status">Thanks for signing up!</p>;

  return (
    <form onSubmit={form.handleSubmit} noValidate>
      <label>
        Email
        <input value={form.values.email} onChange={e => form.setValue('email', e.target.value)} onBlur={() => form.setTouched('email')} />
      </label>
      {shown('email') && <p className="error">{shown('email')}</p>}
      <label>
        Password
        <input type="password" value={form.values.password} onChange={e => form.setValue('password', e.target.value)} onBlur={() => form.setTouched('password')} />
      </label>
      {shown('password') && <p className="error">{shown('password')}</p>}
      {form.submitError && <p role="alert">{form.submitError}</p>}
      <button disabled={form.status === 'submitting'}>{form.status === 'submitting' ? 'Signing up…' : 'Sign up'}</button>
    </form>
  );
}`,
    tests: [
      t('Tracks values, derived errors and touched fields', js`const useForm = exported('useForm');
const validate = v => { const e = {}; if (!v.email.includes('@')) e.email = 'Enter a valid email'; if (v.password.length < 8) e.password = 'Too short'; return e; };
const r = await renderHook(() => useForm({ initialValues: { email: '', password: '' }, validate, onSubmit: () => {} }));
assertEqual(r.result.current.values, { email: '', password: '' }, 'values start as initialValues');
assertEqual(r.result.current.touched, {}, 'No field is touched at first');
assertEqual(r.result.current.errors.email, 'Enter a valid email', 'errors come from validate(values)');
await act(() => r.result.current.setValue('email', 'ana@example.com'));
assertEqual(r.result.current.values.email, 'ana@example.com', 'setValue updates one field');
assertEqual(r.result.current.values.password, '', 'and keeps the others');
assert(!r.result.current.errors.email, 'The email error should go away once the value is valid');
await act(() => r.result.current.setTouched('password'));
assertEqual(r.result.current.touched, { password: true }, 'setTouched marks one field');`),
      t('An invalid submit touches every field and does not send', js`const useForm = exported('useForm');
const validate = v => (v.password.length < 8 ? { password: 'Too short' } : {});
let calls = 0;
const r = await renderHook(() => useForm({ initialValues: { email: 'x', password: '' }, validate, onSubmit: () => { calls++; } }));
let prevented = false;
await act(() => r.result.current.handleSubmit({ preventDefault: () => { prevented = true; } }));
assert(prevented, 'handleSubmit(event) should call event.preventDefault()');
assertEqual(calls, 0, 'onSubmit must not run while there are errors');
assertEqual(r.result.current.touched, { email: true, password: true }, 'Submitting marks every field as touched, so all errors show');
assertEqual(r.result.current.status, 'idle', 'status stays "idle"');`),
      t('Tracks submit status and ignores double submits', js`const useForm = exported('useForm');
const d = deferred();
const got = [];
const r = await renderHook(() => useForm({ initialValues: { email: 'ana@example.com' }, validate: () => ({}), onSubmit: v => { got.push(v); return d.promise; } }));
let first;
await act(() => { first = r.result.current.handleSubmit(); });
assertEqual(r.result.current.status, 'submitting', 'status while onSubmit is running');
await act(() => { r.result.current.handleSubmit(); });
assertEqual(got.length, 1, 'A second submit while the first is running should be ignored');
assertEqual(got[0], { email: 'ana@example.com' }, 'onSubmit gets the values');
d.resolve();
await first;
await tick();
assertEqual(r.result.current.status, 'success', 'status after onSubmit resolves');
unmount();
const r2 = await renderHook(() => useForm({ initialValues: { email: 'a@b.c' }, validate: () => ({}), onSubmit: () => Promise.reject(new Error('Server down')) }));
await act(() => r2.result.current.handleSubmit());
assertEqual(r2.result.current.status, 'error', 'status after onSubmit rejects');
assertEqual(r2.result.current.submitError, 'Server down', 'submitError is the error message');
await act(() => r2.result.current.handleSubmit());
assertEqual(r2.result.current.status, 'error', 'After a failure the form can be submitted again');`),
      t('App shows errors only for touched fields', blur + js`
const got = [];
const v = await render(h(appModule().default, { onSubmit: values => { got.push(values); } }));
const email = field(v, 'Email');
await typeInto(email, 'ana');
assertEqual(texts(v, '.error').length, 0, 'No error should show while the user is still typing (the field is not touched yet)');
await blur(email);
assert(texts(v, '.error').includes('Enter a valid email'), 'After leaving the Email field its error should show, got: ' + texts(v, '.error').join(' | '));
assert(!texts(v, '.error').includes('Use at least 8 characters'), 'The untouched Password field should not show its error yet');
await pressSubmit(v, 'Sign up');
assert(texts(v, '.error').includes('Use at least 8 characters'), 'After submitting, every error shows');
assertEqual(got.length, 0, 'Nothing is sent while there are errors');
await typeInto(field(v, 'Email'), 'ana@example.com');
await typeInto(field(v, 'Password'), 'correct horse');
await pressSubmit(v, 'Sign up');
await waitFor(() => txt(v).includes('Thanks for signing up!'), 'After a valid submit, show "Thanks for signing up!"');
assertEqual(got, [{ email: 'ana@example.com', password: 'correct horse' }], 'onSubmit gets the values');`),
    ],
    hints: [
      'Compute `errors` with `validate(values)` during render instead of keeping it in state: it can never be out of date.',
      'A ref (`useRef(false)`) is a good "already submitting" flag: it changes straight away, before React re-renders.',
      'React\'s `onBlur` is how a field becomes touched. `noValidate` on the form stops the browser\'s own messages.',
    ],
  }),
  q({
    n: 29, title: 'Undo and redo hook', slug: 'use-undo-redo', topic: 'hooks', minutes: 35,
    summary: 'Keep a value\'s history so the user can undo and redo changes.',
    question: 'Create a hook that manages a value\'s history and supports undo and redo actions.',
    details: [
      'Export `useUndoRedo<T>(initial: T, options?: { limit?: number })`, returning `{ value, set, undo, redo, canUndo, canRedo }`',
      '`set(next)` accepts a value or an updater function `(prev) => next`. Setting the **same** value (`Object.is`) records nothing; a new change clears the redo history. Two `set` calls in the same event must both be recorded',
      'Keep at most `limit` (default 100) past values. `undo`/`redo` do nothing when there is nothing to undo/redo. `set`, `undo` and `redo` keep the same identity across renders',
      '`App` has a **Note** textarea with **Undo** and **Redo** buttons, each disabled when it can\'t be used',
    ],
    exportsNote: 'Export `useUndoRedo` as well as `App`.',
    starter: js`import { useCallback, useState } from 'react';

export function useUndoRedo<T>(initial: T, options: { limit?: number } = {}) {
  const [value, setValue] = useState(initial);
  return { value, set: setValue, undo: () => {}, redo: () => {}, canUndo: false, canRedo: false };
}

export default function App() {
  const { value, set } = useUndoRedo('');
  return (
    <label>
      Note
      <textarea value={value} onChange={e => set(e.target.value)} />
    </label>
  );
}`,
    solution: js`import { useCallback, useState } from 'react';

type History<T> = { past: T[]; present: T; future: T[] };

export function useUndoRedo<T>(initial: T, { limit = 100 }: { limit?: number } = {}) {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });

  // Every change goes through a functional update, so two set() calls in one event both count.
  const set = useCallback((next: T | ((prev: T) => T)) => {
    setHistory(h => {
      const value = typeof next === 'function' ? (next as (prev: T) => T)(h.present) : next;
      if (Object.is(value, h.present)) return h;
      return { past: [...h.past, h.present].slice(-limit), present: value, future: [] };
    });
  }, [limit]);

  const undo = useCallback(() => {
    setHistory(h => h.past.length === 0 ? h : {
      past: h.past.slice(0, -1),
      present: h.past[h.past.length - 1],
      future: [h.present, ...h.future],
    });
  }, []);

  const redo = useCallback(() => {
    setHistory(h => h.future.length === 0 ? h : {
      past: [...h.past, h.present],
      present: h.future[0],
      future: h.future.slice(1),
    });
  }, []);

  return { value: history.present, set, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}

export default function App() {
  const { value, set, undo, redo, canUndo, canRedo } = useUndoRedo('');
  return (
    <div>
      <label>
        Note
        <textarea value={value} onChange={e => set(e.target.value)} />
      </label>
      <div>
        <button onClick={undo} disabled={!canUndo}>Undo</button>
        <button onClick={redo} disabled={!canRedo}>Redo</button>
      </div>
    </div>
  );
}`,
    tests: [
      t('Undoes and redoes changes', js`const useUndoRedo = exported('useUndoRedo');
const r = await renderHook(() => useUndoRedo(0));
const cur = () => r.result.current;
assertEqual(cur().canUndo, false, 'Nothing to undo at first');
await act(() => cur().set(1));
await act(() => cur().set(2));
assertEqual(cur().value, 2, 'After set(1) and set(2)');
await act(() => cur().undo());
assertEqual(cur().value, 1, 'After one undo');
assertEqual(cur().canRedo, true, 'canRedo after undo');
await act(() => cur().undo());
assertEqual(cur().value, 0, 'After two undos');
assertEqual(cur().canUndo, false, 'Back at the start, canUndo is false');
await act(() => cur().undo());
assertEqual(cur().value, 0, 'Undo with nothing to undo changes nothing');
await act(() => cur().redo());
assertEqual(cur().value, 1, 'After redo');`),
      t('Handles same values, updaters, batching and new changes', js`const useUndoRedo = exported('useUndoRedo');
const r = await renderHook(() => useUndoRedo(0));
const cur = () => r.result.current;
await act(() => { cur().set(1); cur().set(2); });
assertEqual(cur().value, 2, 'Two set() calls in one event');
await act(() => cur().undo());
assertEqual(cur().value, 1, 'Both calls should be recorded: undo goes back to 1 (use functional state updates)');
await act(() => cur().set(5));
assertEqual(cur().canRedo, false, 'A new change clears the redo history');
await act(() => cur().set(5));
await act(() => cur().undo());
assertEqual(cur().value, 1, 'Setting the same value again should not add a history step');
await act(() => cur().set(n => n + 10));
assertEqual(cur().value, 11, 'set accepts an updater function');`),
      t('Respects the limit and keeps stable functions', js`const useUndoRedo = exported('useUndoRedo');
const r = await renderHook(() => useUndoRedo('a', { limit: 2 }));
const cur = () => r.result.current;
const first = { set: cur().set, undo: cur().undo, redo: cur().redo };
for (const x of ['b', 'c', 'd']) await act(() => cur().set(x));
assert(cur().set === first.set && cur().undo === first.undo && cur().redo === first.redo, 'set, undo and redo should keep the same identity between renders (useCallback)');
for (let i = 0; i < 3; i++) await act(() => cur().undo());
assertEqual(cur().value, 'b', 'With limit 2 only two steps can be undone');`),
      t('App enables Undo and Redo at the right times', js`const v = await fresh();
assert(button(v, 'Undo').disabled && button(v, 'Redo').disabled, 'Both buttons start disabled');
await typeInto(field(v, 'Note'), 'Hello');
await typeInto(field(v, 'Note'), 'Hello there');
assert(!button(v, 'Undo').disabled, 'Undo is enabled after typing');
await click(button(v, 'Undo'));
assertEqual(field(v, 'Note').value, 'Hello', 'After Undo');
assert(!button(v, 'Redo').disabled, 'Redo is enabled after an undo');
await click(button(v, 'Redo'));
assertEqual(field(v, 'Note').value, 'Hello there', 'After Redo');
assert(button(v, 'Redo').disabled, 'Redo is disabled again');`),
    ],
    hints: [
      'Keep one state object `{ past, present, future }` so the three always change together.',
      'Write every change as `setHistory(h => ...)`: two calls in one click then build on each other instead of both reading the same old state.',
      '`.slice(-limit)` keeps the last `limit` items of an array.',
    ],
  }),
  q({
    n: 30, title: 'Controlled and uncontrolled component', slug: 'controllable-switch', topic: 'hooks', minutes: 30,
    summary: 'A Switch that works with a parent-owned value or with its own internal state.',
    question: 'Build a reusable component that can accept a controlled value or manage its own internal state.',
    details: [
      'Export `useControllableState<T>({ value, defaultValue, onChange })` returning `[current, setValue]`. When `value` is not `undefined` the component is **controlled**: `current` is `value` and `setValue` only calls `onChange`. Otherwise it keeps its own state (starting at `defaultValue`) and still calls `onChange`',
      'Export `Switch` with props `label`, `checked?`, `defaultChecked?` (default `false`), `onChange?(checked)` and `disabled?`. It renders `<button type="button" role="switch" aria-checked={…}>` with the label as its text',
      '`App` shows an uncontrolled **Wi-Fi** switch (on by default) and a controlled **Bluetooth** switch whose state lives in `App`, with `<p>` **Bluetooth is on** / **Bluetooth is off** and a **Turn Bluetooth off** button',
    ],
    exportsNote: 'Export `useControllableState` and `Switch` as well as `App`: the tests use them with their own props.',
    starter: js`import { useCallback, useState } from 'react';

export function useControllableState<T>(props: { value?: T; defaultValue: T; onChange?: (value: T) => void }): [T, (value: T) => void] {
  const [state, setState] = useState(props.defaultValue);
  return [state, setState];
}

type SwitchProps = { label: string; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; disabled?: boolean };

export function Switch({ label }: SwitchProps) {
  return <button type="button">{label}</button>;
}

export default function App() {
  return <Switch label="Wi-Fi" />;
}`,
    solution: js`import { useCallback, useState } from 'react';

export function useControllableState<T>({ value, defaultValue, onChange }: {
  value?: T;
  defaultValue: T;
  onChange?: (value: T) => void;
}): [T, (value: T) => void] {
  const [internal, setInternal] = useState(defaultValue);
  const isControlled = value !== undefined;
  const current = isControlled ? value : internal;

  const setValue = useCallback((next: T) => {
    if (!isControlled) setInternal(next);
    onChange?.(next);
  }, [isControlled, onChange]);

  return [current as T, setValue];
}

type SwitchProps = { label: string; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; disabled?: boolean };

export function Switch({ label, checked, defaultChecked = false, onChange, disabled }: SwitchProps) {
  const [on, setOn] = useControllableState({ value: checked, defaultValue: defaultChecked, onChange });
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className={on ? 'switch on' : 'switch'} onClick={() => setOn(!on)}>
      {label}
    </button>
  );
}

export default function App() {
  const [bluetooth, setBluetooth] = useState(false);
  return (
    <div>
      <Switch label="Wi-Fi" defaultChecked />
      <Switch label="Bluetooth" checked={bluetooth} onChange={setBluetooth} />
      <p>Bluetooth is {bluetooth ? 'on' : 'off'}</p>
      <button onClick={() => setBluetooth(false)}>Turn Bluetooth off</button>
    </div>
  );
}`,
    tests: [
      t('Uncontrolled: keeps its own state', js`const Switch = component('Switch');
const got = [];
const v = await render(h(Switch, { label: 'Wi-Fi', defaultChecked: true, onChange: c => got.push(c) }));
const sw = one(v, '[role="switch"]', 'a role="switch" button');
assertEqual(txt(sw), 'Wi-Fi', 'The label is the switch text');
assertEqual(sw.getAttribute('aria-checked'), 'true', 'defaultChecked: true starts on');
await click(sw);
assertEqual(one(v, '[role="switch"]').getAttribute('aria-checked'), 'false', 'Clicking turns an uncontrolled switch off');
assertEqual(got, [false], 'and calls onChange(false)');`),
      t('Controlled: the parent owns the value', js`const Switch = component('Switch');
const got = [];
let v = await render(h(Switch, { label: 'Bluetooth', checked: false, onChange: c => got.push(c) }));
await click(one(v, '[role="switch"]'));
assertEqual(one(v, '[role="switch"]').getAttribute('aria-checked'), 'false', 'A controlled switch must not change by itself: the parent did not update checked');
assertEqual(got, [true], 'but it asks the parent with onChange(true)');
let setOutside;
function Parent() { const [on, setOn] = React.useState(false); setOutside = setOn; return h(Switch, { label: 'Bluetooth', checked: on, onChange: setOn }); }
v = await render(h(Parent));
await click(one(v, '[role="switch"]'));
assertEqual(one(v, '[role="switch"]').getAttribute('aria-checked'), 'true', 'When the parent updates, the switch follows');
await act(() => setOutside(false));
assertEqual(one(v, '[role="switch"]').getAttribute('aria-checked'), 'false', 'The parent can change it from outside');`),
      t('useControllableState works on its own', js`const useControllableState = exported('useControllableState');
const r = await renderHook(() => useControllableState({ defaultValue: 1 }));
await act(() => r.result.current[1](2));
assertEqual(r.result.current[0], 2, 'Uncontrolled: setValue updates the value');
unmount();
const got = [];
const r2 = await renderHook(() => useControllableState({ value: 5, defaultValue: 0, onChange: x => got.push(x) }));
await act(() => r2.result.current[1](6));
assertEqual(r2.result.current[0], 5, 'Controlled: the value stays what the parent passed');
assertEqual(got, [6], 'Controlled: onChange gets the new value');`),
      t('App has an uncontrolled and a controlled switch', js`const v = await fresh();
const sws = all(v, '[role="switch"]');
assertEqual(sws.map(txt), ['Wi-Fi', 'Bluetooth'], 'Two switches');
assertEqual(sws[0].getAttribute('aria-checked'), 'true', 'Wi-Fi starts on');
await click(sws[1]);
assert(texts(v, 'p').includes('Bluetooth is on'), 'After turning Bluetooth on');
await click(button(v, 'Turn Bluetooth off'));
assertEqual(all(v, '[role="switch"]')[1].getAttribute('aria-checked'), 'false', 'The App button turns the Bluetooth switch off');
assert(texts(v, 'p').includes('Bluetooth is off'), 'and the text follows');`),
    ],
    hints: [
      'Decide once per render: `const isControlled = value !== undefined`.',
      'Keep internal state even when controlled (hooks can\'t be called conditionally); just ignore it then.',
      'Libraries often warn in development when a component switches between controlled and uncontrolled: it usually means a bug in the parent.',
    ],
  }),
  q({
    n: 31, title: 'Accessible combobox', slug: 'accessible-combobox', topic: 'architecture', minutes: 45,
    summary: 'A searchable dropdown with keyboard navigation and the right ARIA attributes.',
    question: 'Build a searchable dropdown with keyboard navigation, selection, and ARIA attributes.',
    details: [
      'Export `Combobox` with props `label`, `options: string[]` and `onSelect?(option)`. Render a `<label>` connected to an `<input role="combobox">`; typing filters the options (case-insensitive "contains") and opens the list',
      'The list is `<ul role="listbox">` (its `id` is the input\'s `aria-controls`) with `<li role="option">` items, each with an `id`. The input has `aria-expanded` (true only while the list shows) and `aria-activedescendant` pointing at the highlighted option; the highlighted option has `aria-selected="true"`',
      '**ArrowDown**/**ArrowUp** move the highlight (wrapping around; ArrowDown also opens a closed list). **Enter** picks the highlighted option: the input shows it, the list closes and `onSelect` is called. Clicking an option picks it too. **Escape** closes the list, and a second Escape clears the text',
      'When nothing matches, show `<p>` **No matches**. `App` uses it for a **Country** picker and shows `<p>` **Selected: …** (**Selected: none** at first)',
    ],
    exports: ['Combobox'],
    starter: js`import { KeyboardEvent, useId, useState } from 'react';

type ComboboxProps = { label: string; options: string[]; onSelect?: (option: string) => void };

export function Combobox({ label, options, onSelect }: ComboboxProps) {
  const [query, setQuery] = useState('');
  return (
    <div>
      <label>{label}</label>
      <input value={query} onChange={e => setQuery(e.target.value)} />
    </div>
  );
}

export default function App() {
  return <Combobox label="Country" options={['Canada', 'Chile', 'Ethiopia', 'Kenya']} />;
}`,
    solution: js`import { KeyboardEvent, useId, useState } from 'react';

type ComboboxProps = { label: string; options: string[]; onSelect?: (option: string) => void };

export function Combobox({ label, options, onSelect }: ComboboxProps) {
  const id = useId();
  const listId = id + '-list';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const term = query.trim().toLowerCase();
  const matches = options.filter(o => o.toLowerCase().includes(term));
  const expanded = open && matches.length > 0;
  const optionId = (i: number) => id + '-option-' + i;

  const choose = (option: string) => {
    setQuery(option);
    setOpen(false);
    setActive(-1);
    onSelect?.(option);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) { setOpen(true); setActive(0); return; }
      setActive(i => (matches.length ? (i + 1) % matches.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive(i => (matches.length ? (i <= 0 ? matches.length - 1 : i - 1) : -1));
    } else if (e.key === 'Enter') {
      if (expanded && active >= 0 && matches[active]) {
        e.preventDefault();
        choose(matches[active]);
      }
    } else if (e.key === 'Escape') {
      if (open) setOpen(false);
      else setQuery('');
      setActive(-1);
    }
  };

  return (
    <div className="combobox">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {expanded && (
        <ul role="listbox" id={listId} aria-label={label}>
          {matches.map((option, i) => (
            <li
              key={option}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : undefined}
              onMouseDown={e => e.preventDefault()} // keep focus in the input
              onClick={() => choose(option)}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
      {open && matches.length === 0 && <p>No matches</p>}
    </div>
  );
}

const COUNTRIES = ['Canada', 'Chile', 'Ethiopia', 'Eritrea', 'Kenya', 'Mexico'];

export default function App() {
  const [country, setCountry] = useState<string | null>(null);
  return (
    <div>
      <Combobox label="Country" options={COUNTRIES} onSelect={setCountry} />
      <p>Selected: {country ?? 'none'}</p>
    </div>
  );
}`,
    tests: [
      t('Has the combobox roles and filters as you type', js`const Combobox = component('Combobox');
const v = await render(h(Combobox, { label: 'Fruit', options: ['Apple', 'Banana', 'Cherry', 'Blueberry'] }));
const input = field(v, 'Fruit');
assertEqual(input.getAttribute('role'), 'combobox', 'The input needs role="combobox"');
assertEqual(input.getAttribute('aria-expanded'), 'false', 'aria-expanded is "false" while the list is closed');
await typeInto(input, 'B');
assertEqual(input.getAttribute('aria-expanded'), 'true', 'Typing opens the list: aria-expanded "true"');
const list = one(v, '[role="listbox"]', 'a role="listbox" list');
assert(list.id && input.getAttribute('aria-controls') === list.id, 'The input\'s aria-controls should be the listbox id');
assertEqual(texts(list, '[role="option"]'), ['Banana', 'Blueberry'], 'Options containing "B" (case-insensitive)');
await typeInto(input, 'xyz');
assert(texts(v, 'p').includes('No matches'), 'Show "No matches" when nothing matches');
assertEqual(input.getAttribute('aria-expanded'), 'false', 'With no options, aria-expanded is "false"');`),
      t('Arrow keys move the highlight and Enter picks', js`const Combobox = component('Combobox');
const got = [];
const v = await render(h(Combobox, { label: 'Fruit', options: ['Apple', 'Banana', 'Cherry', 'Blueberry'], onSelect: o => got.push(o) }));
const input = field(v, 'Fruit');
await typeInto(input, 'b');
const activeText = () => { const id = input.getAttribute('aria-activedescendant'); const el = id && document.getElementById(id); return el ? txt(el) : null; };
await pressKey(input, 'ArrowDown');
assertEqual(activeText(), 'Banana', 'ArrowDown highlights the first option (aria-activedescendant)');
assertEqual(one(v, '[role="option"][aria-selected="true"]').textContent, 'Banana', 'The highlighted option has aria-selected="true"');
await pressKey(input, 'ArrowDown');
assertEqual(activeText(), 'Blueberry', 'Second ArrowDown');
await pressKey(input, 'ArrowDown');
assertEqual(activeText(), 'Banana', 'ArrowDown on the last option wraps to the first');
await pressKey(input, 'ArrowUp');
assertEqual(activeText(), 'Blueberry', 'ArrowUp on the first option wraps to the last');
await pressKey(input, 'Enter');
assertEqual(input.value, 'Blueberry', 'Enter puts the option in the input');
assertEqual(v.querySelector('[role="listbox"]'), null, 'and closes the list');
assertEqual(got, ['Blueberry'], 'and calls onSelect');`),
      t('Escape and clicking work', js`const Combobox = component('Combobox');
const got = [];
const v = await render(h(Combobox, { label: 'Fruit', options: ['Apple', 'Banana'], onSelect: o => got.push(o) }));
const input = field(v, 'Fruit');
await typeInto(input, 'a');
await pressKey(input, 'Escape');
assertEqual(v.querySelector('[role="listbox"]'), null, 'Escape closes the list');
assertEqual(input.value, 'a', 'The first Escape keeps the text');
await pressKey(input, 'Escape');
assertEqual(input.value, '', 'A second Escape clears the text');
await pressKey(input, 'ArrowDown');
assert(v.querySelector('[role="listbox"]'), 'ArrowDown opens a closed list');
await click(all(v, '[role="option"]').find(o => txt(o) === 'Banana'));
assertEqual(input.value, 'Banana', 'Clicking an option picks it');
assertEqual(got, ['Banana'], 'Clicking calls onSelect');`),
      t('App shows the selected country', js`const v = await fresh();
assert(texts(v, 'p').includes('Selected: none'), 'At first');
const input = field(v, 'Country');
await typeInto(input, 'eth');
await pressKey(input, 'ArrowDown');
await pressKey(input, 'Enter');
assert(texts(v, 'p').includes('Selected: Ethiopia'), 'After picking Ethiopia, got: ' + texts(v, 'p').join(' | '));`),
    ],
    hints: [
      'Keep `query`, `open` and the highlighted index in state; compute the matching options from `query`.',
      '`useId()` gives a unique id: build the input, listbox and option ids from it.',
      'Focus stays in the input the whole time: `aria-activedescendant` tells screen readers which option is highlighted.',
    ],
  }),
  q({
    n: 32, title: 'Accessible dialog', slug: 'accessible-dialog', topic: 'architecture', minutes: 40,
    summary: 'A modal that traps focus, closes on Escape and returns focus to its opener.',
    question: 'Create a modal that traps focus, closes on Escape, returns focus to the opener, and supports typed content.',
    details: [
      'Export `Dialog` with typed props `open`, `title`, `onClose()`, `returnFocusRef: RefObject<HTMLElement>` and `children`. When `open` is false it renders nothing',
      'When open: `<div role="dialog" aria-modal="true" aria-labelledby=…>` pointing at an `<h2>` with the title. Move focus to the first focusable element inside (or the dialog itself)',
      '**Tab** on the last focusable element moves focus to the first; **Shift+Tab** on the first moves to the last (call `preventDefault()`); Tab elsewhere is left to the browser. **Escape** calls `onClose`',
      'When the dialog closes, focus goes back to `returnFocusRef.current` (the button that opened it). `App` lists files with **Delete report.pdf**-style buttons; the dialog asks **Delete report.pdf?** with **Cancel** and **Delete**',
    ],
    exports: ['Dialog'],
    starter: js`import { KeyboardEvent, ReactNode, RefObject, useEffect, useId, useRef, useState } from 'react';

type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement>;
  children: ReactNode;
};

export function Dialog({ open, title, children }: DialogProps) {
  if (!open) return null;
  return (
    <div className="dialog">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export default function App() {
  return <button>Delete report.pdf</button>;
}`,
    solution: js`import { KeyboardEvent, ReactNode, RefObject, useEffect, useId, useRef, useState } from 'react';

type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement>;
  children: ReactNode;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({ open, title, onClose, returnFocusRef, children }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const first = ref.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? ref.current)?.focus();
    const opener = returnFocusRef.current;
    return () => opener?.focus(); // runs when the dialog closes (or unmounts)
  }, [open, returnFocusRef]);

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !ref.current) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (e.target === first || e.target === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && e.target === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="backdrop">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="dialog" onKeyDown={onKeyDown}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

type FileItem = { id: number; name: string };

export default function App() {
  const [files, setFiles] = useState<FileItem[]>([{ id: 1, name: 'report.pdf' }, { id: 2, name: 'photo.png' }]);
  const [pending, setPending] = useState<FileItem | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <div>
      <ul>
        {files.map(f => (
          <li key={f.id}>
            {f.name}{' '}
            <button onClick={e => { openerRef.current = e.currentTarget; setPending(f); }}>Delete {f.name}</button>
          </li>
        ))}
      </ul>
      <Dialog open={pending !== null} title={'Delete ' + (pending?.name ?? '') + '?'} onClose={() => setPending(null)} returnFocusRef={openerRef}>
        <p>This can't be undone.</p>
        <button onClick={() => setPending(null)}>Cancel</button>
        <button onClick={() => { setFiles(fs => fs.filter(x => x.id !== pending?.id)); setPending(null); }}>Delete</button>
      </Dialog>
    </div>
  );
}`,
    tests: [
      t('Opens with an accessible name and moves focus inside', js`const Dialog = component('Dialog');
const spy = focusSpy();
try {
  let open;
  function Harness() {
    const [isOpen, setOpen] = React.useState(false);
    open = () => setOpen(true);
    const opener = React.useRef(null);
    return h('div', null,
      h('button', { ref: opener, onClick: () => setOpen(true) }, 'Open settings'),
      h(Dialog, { open: isOpen, title: 'Settings', onClose: () => setOpen(false), returnFocusRef: opener },
        h('input', { 'aria-label': 'Name' }), h('button', null, 'Save'), h('button', null, 'Cancel')));
  }
  const v = await render(h(Harness));
  assertEqual(document.querySelector('[role="dialog"]'), null, 'Nothing renders while open is false');
  await click(button(v, 'Open settings'));
  const d = one(document, '[role="dialog"]', 'a role="dialog" element');
  assertEqual(d.getAttribute('aria-modal'), 'true', 'aria-modal="true"');
  const labelEl = document.getElementById(d.getAttribute('aria-labelledby') || '-');
  assert(labelEl && txt(labelEl) === 'Settings', 'aria-labelledby should point at the title, so the dialog is called "Settings"');
  assert(spy.last() === field(d, 'Name'), 'Opening the dialog should move focus to the first focusable element (the Name input)');
} finally { spy.restore(); }`),
      t('Traps Tab inside and closes on Escape, returning focus', js`const Dialog = component('Dialog');
const spy = focusSpy();
try {
  let closes = 0;
  function Harness() {
    const [isOpen, setOpen] = React.useState(false);
    const opener = React.useRef(null);
    return h('div', null,
      h('button', { ref: opener, onClick: () => setOpen(true) }, 'Open settings'),
      h(Dialog, { open: isOpen, title: 'Settings', onClose: () => { closes++; setOpen(false); }, returnFocusRef: opener },
        h('input', { 'aria-label': 'Name' }), h('button', null, 'Save'), h('button', null, 'Cancel')));
  }
  const v = await render(h(Harness));
  await click(button(v, 'Open settings'));
  const d = one(document, '[role="dialog"]');
  const name = field(d, 'Name');
  await pressKey(button(d, 'Cancel'), 'Tab');
  assert(spy.last() === name, 'Tab on the last element (Cancel) should move focus to the first (Name)');
  await pressKey(name, 'Tab', { shiftKey: true });
  assert(spy.last() === button(d, 'Cancel'), 'Shift+Tab on the first element should move focus to the last (Cancel)');
  const before = spy.log.length;
  await pressKey(button(d, 'Save'), 'Tab');
  assertEqual(spy.log.length, before, 'Tab on a middle element should be left to the browser');
  await pressKey(name, 'Escape');
  assertEqual(closes, 1, 'Escape should call onClose');
  assertEqual(document.querySelector('[role="dialog"]'), null, 'The dialog is gone');
  assert(spy.last() === button(v, 'Open settings'), 'After closing, focus goes back to the button that opened the dialog');
} finally { spy.restore(); }`),
      t('App deletes a file after confirming', js`const v = await fresh();
await click(button(v, 'Delete report.pdf'));
const d = one(document, '[role="dialog"]', 'the dialog');
assert(txt(d).includes('Delete report.pdf?'), 'The dialog asks "Delete report.pdf?"');
await click(button(d, 'Cancel'));
assert(texts(v, 'li').some(t => t.startsWith('report.pdf')), 'Cancel keeps the file');
await click(button(v, 'Delete report.pdf'));
await click(button(one(document, '[role="dialog"]'), 'Delete'));
assert(!texts(v, 'li').some(t => t.startsWith('report.pdf')), 'Delete removes the file');
assertEqual(document.querySelector('[role="dialog"]'), null, 'and closes the dialog');`),
    ],
    hints: [
      'Do the focus work in a `useEffect` that depends on `open`: focus the first element, and return a cleanup that focuses the opener.',
      'For the trap, handle `onKeyDown` on the dialog: find all focusable elements with `querySelectorAll`, then compare `event.target` with the first and last.',
      'Real apps often render the dialog into `document.body` with `createPortal`, so parent styles (overflow, z-index) can\'t clip it.',
    ],
  }),
  q({
    n: 33, title: 'Compound Tabs component', slug: 'compound-tabs', topic: 'architecture', minutes: 40,
    summary: 'A Tabs API with Tabs.List, Tabs.Tab and Tabs.Panel sharing state through context.',
    question: 'Build a Tabs API such as <Tabs>, <Tabs.List>, and <Tabs.Panel> with shared state.',
    details: [
      'Export `Tabs` with `Tabs.List` (prop `label`), `Tabs.Tab` (prop `value`) and `Tabs.Panel` (prop `value`) attached to it. `Tabs` takes `defaultValue`. The parts share state through **context**, so panels may be nested anywhere inside `<Tabs>`',
      '`Tabs.List` renders `role="tablist"` with `aria-label`; each tab is a `<button role="tab">` with `aria-selected`, an `id`, and `aria-controls` = its panel\'s id. Only the selected panel renders: `role="tabpanel"` with `aria-labelledby` = its tab\'s id',
      'Clicking a tab selects it. In the tab list, **ArrowRight**/**ArrowLeft** select and focus the next/previous tab (wrapping), **Home**/**End** the first/last. The selected tab has `tabIndex={0}`, the others `-1`',
      'Using `Tabs.Tab` (or the other parts) outside `<Tabs>` throws an error whose message mentions **Tabs**',
    ],
    exportsNote: 'Export `Tabs` (with `Tabs.List`, `Tabs.Tab` and `Tabs.Panel` attached) as well as `App`.',
    starter: js`import { createContext, KeyboardEvent, ReactNode, useContext, useId, useState } from 'react';

function TabsRoot({ defaultValue, children }: { defaultValue: string; children: ReactNode }) {
  return <div className="tabs">{children}</div>;
}

export const Tabs = TabsRoot;

export default function App() {
  return <Tabs defaultValue="account">Tabs go here</Tabs>;
}`,
    solution: js`import { createContext, KeyboardEvent, ReactNode, useContext, useId, useMemo, useState } from 'react';

type TabsContextValue = { value: string; select: (value: string) => void; baseId: string };

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(part: string) {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error('<' + part + '> must be used inside <Tabs>');
  return ctx;
}

const tabId = (base: string, value: string) => base + '-tab-' + value;
const panelId = (base: string, value: string) => base + '-panel-' + value;

function TabsRoot({ defaultValue, children }: { defaultValue: string; children: ReactNode }) {
  const [value, setValue] = useState(defaultValue);
  const baseId = useId();
  const ctx = useMemo(() => ({ value, select: setValue, baseId }), [value, baseId]);
  return (
    <TabsContext.Provider value={ctx}>
      <div className="tabs">{children}</div>
    </TabsContext.Provider>
  );
}

function List({ label, children }: { label: string; children: ReactNode }) {
  const { select } = useTabs('Tabs.List');
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])'));
    const i = tabs.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0
      : e.key === 'End' ? tabs.length - 1
      : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    select(tabs[next].dataset.value!);
  };
  return <div role="tablist" aria-label={label} onKeyDown={onKeyDown}>{children}</div>;
}

function Tab({ value, children }: { value: string; children: ReactNode }) {
  const ctx = useTabs('Tabs.Tab');
  const selected = ctx.value === value;
  return (
    <button
      type="button"
      role="tab"
      id={tabId(ctx.baseId, value)}
      aria-selected={selected}
      aria-controls={panelId(ctx.baseId, value)}
      tabIndex={selected ? 0 : -1}
      data-value={value}
      onClick={() => ctx.select(value)}
    >
      {children}
    </button>
  );
}

function Panel({ value, children }: { value: string; children: ReactNode }) {
  const ctx = useTabs('Tabs.Panel');
  if (ctx.value !== value) return null;
  return (
    <div role="tabpanel" id={panelId(ctx.baseId, value)} aria-labelledby={tabId(ctx.baseId, value)} tabIndex={0}>
      {children}
    </div>
  );
}

export const Tabs = Object.assign(TabsRoot, { List, Tab, Panel });

export default function App() {
  return (
    <Tabs defaultValue="account">
      <Tabs.List label="Settings">
        <Tabs.Tab value="account">Account</Tabs.Tab>
        <Tabs.Tab value="billing">Billing</Tabs.Tab>
        <Tabs.Tab value="team">Team</Tabs.Tab>
      </Tabs.List>
      <section>
        <Tabs.Panel value="account"><p>Your name and email.</p></Tabs.Panel>
        <Tabs.Panel value="billing"><p>Your plan and invoices.</p></Tabs.Panel>
        <Tabs.Panel value="team"><p>People in your team.</p></Tabs.Panel>
      </section>
    </Tabs>
  );
}`,
    tests: [
      t('Parts share state and are wired with ARIA', js`const Tabs = exported('Tabs');
assert(Tabs.List && Tabs.Tab && Tabs.Panel, 'Attach the parts to Tabs: Tabs.List, Tabs.Tab and Tabs.Panel');
const v = await render(h(Tabs, { defaultValue: 'b' },
  h(Tabs.List, { label: 'Settings' }, h(Tabs.Tab, { value: 'a' }, 'Account'), h(Tabs.Tab, { value: 'b' }, 'Billing')),
  h('section', null, h('div', null, h(Tabs.Panel, { value: 'a' }, 'Account panel')), h(Tabs.Panel, { value: 'b' }, 'Billing panel'))));
const list = one(v, '[role="tablist"]', 'a role="tablist" element');
assertEqual(list.getAttribute('aria-label'), 'Settings', 'The tablist has aria-label');
const tabs = all(v, '[role="tab"]');
assertEqual(tabs.map(txt), ['Account', 'Billing'], 'Two tabs');
assertEqual(tabs.map(t => t.getAttribute('aria-selected')), ['false', 'true'], 'defaultValue "b" selects Billing');
const panels = all(v, '[role="tabpanel"]');
assertEqual(panels.map(txt), ['Billing panel'], 'Only the selected panel renders');
assert(tabs[1].id && panels[0].getAttribute('aria-labelledby') === tabs[1].id, 'The panel\'s aria-labelledby is its tab\'s id');
assert(panels[0].id && tabs[1].getAttribute('aria-controls') === panels[0].id, 'The tab\'s aria-controls is its panel\'s id');
await click(tabs[0]);
assertEqual(texts(v, '[role="tabpanel"]'), ['Account panel'], 'Clicking Account shows its panel (even though it is nested deeper)');`),
      t('Arrow keys, Home and End move between tabs', js`const Tabs = exported('Tabs');
const spy = focusSpy();
try {
  const v = await render(h(Tabs, { defaultValue: 'a' },
    h(Tabs.List, { label: 'Pick' }, h(Tabs.Tab, { value: 'a' }, 'One'), h(Tabs.Tab, { value: 'b' }, 'Two'), h(Tabs.Tab, { value: 'c' }, 'Three')),
    h(Tabs.Panel, { value: 'a' }, 'P1'), h(Tabs.Panel, { value: 'b' }, 'P2'), h(Tabs.Panel, { value: 'c' }, 'P3')));
  const tab = name => all(v, '[role="tab"]').find(t => txt(t) === name);
  assertEqual(all(v, '[role="tab"]').map(t => t.tabIndex), [0, -1, -1], 'Selected tab has tabIndex 0, the others -1');
  await pressKey(tab('One'), 'ArrowRight');
  assertEqual(texts(v, '[role="tabpanel"]'), ['P2'], 'ArrowRight selects the next tab');
  assert(spy.last() === tab('Two'), 'and moves focus to it');
  await pressKey(tab('Two'), 'ArrowLeft');
  await pressKey(tab('One'), 'ArrowLeft');
  assertEqual(texts(v, '[role="tabpanel"]'), ['P3'], 'ArrowLeft on the first tab wraps to the last');
  await pressKey(tab('Three'), 'Home');
  assertEqual(texts(v, '[role="tabpanel"]'), ['P1'], 'Home selects the first tab');
  await pressKey(tab('One'), 'End');
  assertEqual(texts(v, '[role="tabpanel"]'), ['P3'], 'End selects the last tab');
} finally { spy.restore(); }`),
      t('Parts used outside Tabs give a clear error', CATCH + js`
const Tabs = exported('Tabs');
const realError = console.error;
console.error = () => {};
try {
  const v = await render(h(Catch, null, h(Tabs.Tab, { value: 'x' }, 'X')));
  const caught = v.querySelector('.caught');
  assert(caught, 'Rendering Tabs.Tab outside <Tabs> should throw an error');
  assert(txt(caught).includes('Tabs'), 'The error message should mention Tabs, got: ' + txt(caught));
} finally { console.error = realError; }`),
    ],
    hints: [
      'Create a context holding `{ value, select }`; `Tabs` provides it and every part reads it with `useContext`.',
      'A small `useTabs()` helper can read the context and throw when it is `null`.',
      '`export const Tabs = Object.assign(TabsRoot, { List, Tab, Panel })` attaches the parts and keeps their types.',
    ],
  }),
  q({
    n: 34, title: 'Polymorphic button', slug: 'polymorphic-button', topic: 'architecture', minutes: 30,
    summary: 'One typed Button that renders a <button> or an <a> with the right HTML props.',
    question: 'Create a typed component that can render as a button or link while preserving the correct HTML props.',
    details: [
      'Export `Button`. With no `as` prop (or `as="button"`) it renders a `<button>` that accepts every button prop and defaults to `type="button"`. With `as="a"` it renders an `<a>` that requires `href` and accepts every anchor prop (`target`, `rel`, …)',
      'Type the props as a **union**, so `<Button as="a">` without `href`, or `href` on a real button, is a type error (try it: the editor underlines it)',
      'Both get `className` **btn btn-primary** (from `variant`: `primary` (default), `secondary` or `danger`), plus any `className` you pass',
      'A link has no `disabled` attribute: for `<Button as="a" disabled>` render `aria-disabled="true"`, drop the `href`, and stop clicks (`preventDefault`, no `onClick`)',
    ],
    exports: ['Button'],
    starter: js`import { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';

export function Button(props: { children: ReactNode }) {
  return <button>{props.children}</button>;
}

export default function App() {
  return <Button>Save</Button>;
}`,
    solution: js`import { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'danger';
type Common = { variant?: Variant; children: ReactNode };
type AsButton = Common & ButtonHTMLAttributes<HTMLButtonElement> & { as?: 'button' };
type AsLink = Common & AnchorHTMLAttributes<HTMLAnchorElement> & { as: 'a'; href: string; disabled?: boolean };
export type ButtonProps = AsButton | AsLink;

export function Button(props: ButtonProps) {
  const className = ['btn', 'btn-' + (props.variant ?? 'primary'), props.className].filter(Boolean).join(' ');

  if (props.as === 'a') {
    const { as, variant, disabled, href, onClick, ...rest } = props;
    const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
      if (disabled) { e.preventDefault(); return; }
      onClick?.(e);
    };
    return <a {...rest} href={disabled ? undefined : href} aria-disabled={disabled || undefined} className={className} onClick={handleClick} />;
  }

  const { as, variant, type = 'button', ...rest } = props;
  return <button {...rest} type={type} className={className} />;
}

export default function App() {
  return (
    <div>
      <Button onClick={() => alert('Saved')}>Save</Button>{' '}
      <Button variant="secondary" as="a" href="https://react.dev" target="_blank" rel="noreferrer">React docs</Button>{' '}
      <Button variant="danger" as="a" href="#/delete" disabled>Delete (disabled link)</Button>
    </div>
  );
}`,
    tests: [
      t('Renders a button by default', js`const Button = component('Button');
let clicks = 0;
const v = await render(h(Button, { onClick: () => clicks++, 'aria-label': 'Save draft' }, 'Save'));
const b = one(v, 'button', 'a <button>');
assertEqual(b.getAttribute('type'), 'button', 'Default to type="button" (so it never submits a form by accident)');
assertEqual(b.className, 'btn btn-primary', 'className "btn btn-primary" by default');
assertEqual(b.getAttribute('aria-label'), 'Save draft', 'Other button props are passed through');
await click(b);
assertEqual(clicks, 1, 'onClick works');
const v2 = await render(h(Button, { type: 'submit', disabled: true, variant: 'danger', className: 'wide' }, 'Go'));
const b2 = one(v2, 'button');
assertEqual(b2.getAttribute('type'), 'submit', 'type can be overridden');
assert(b2.disabled, 'disabled is passed to the button');
assertEqual(b2.className, 'btn btn-danger wide', 'variant and an extra className');`),
      t('Renders a link with as="a"', js`const Button = component('Button');
let clicks = 0;
const v = await render(h(Button, { as: 'a', href: '#/docs', target: '_blank', rel: 'noreferrer', variant: 'secondary', onClick: e => { e.preventDefault(); clicks++; } }, 'Docs'));
assertEqual(v.querySelector('button'), null, 'as="a" should not render a <button>');
const a = one(v, 'a', 'an <a>');
assertEqual(a.getAttribute('href'), '#/docs', 'href');
assertEqual(a.getAttribute('target'), '_blank', 'Anchor props such as target are passed through');
assertEqual(a.getAttribute('rel'), 'noreferrer', 'rel too');
assertEqual(a.getAttribute('type'), null, 'A link should not get a type attribute');
assertEqual(a.className, 'btn btn-secondary', 'Links get the same classes');
assertEqual(a.getAttribute('as'), null, 'Don\'t pass the as prop to the DOM');
await click(a);
assertEqual(clicks, 1, 'onClick works on links');`),
      t('A disabled link can\'t be used', js`const Button = component('Button');
let clicks = 0;
const v = await render(h(Button, { as: 'a', href: '#/delete', disabled: true, onClick: () => clicks++ }, 'Delete'));
const a = one(v, 'a', 'an <a>');
assertEqual(a.getAttribute('aria-disabled'), 'true', 'aria-disabled="true"');
assertEqual(a.getAttribute('href'), null, 'Drop the href so the link goes nowhere');
assertEqual(a.getAttribute('disabled'), null, 'Links have no disabled attribute');
let prevented = null;
const guard = e => { prevented = e.defaultPrevented; e.preventDefault(); };
window.addEventListener('click', guard);
try { a.click(); } finally { window.removeEventListener('click', guard); }
await tick();
assertEqual(clicks, 0, 'onClick must not run for a disabled link');
assert(prevented, 'Call preventDefault() when a disabled link is clicked');`),
    ],
    hints: [
      'Two prop types joined with `|`: one with `as?: \'button\'` plus `ButtonHTMLAttributes<HTMLButtonElement>`, one with `as: \'a\'` plus `AnchorHTMLAttributes<HTMLAnchorElement>` and `href: string`.',
      'Checking `props.as === \'a\'` narrows the union, so TypeScript knows which props you have in each branch.',
      'Pull `as` and `variant` out with destructuring before spreading the rest onto the element.',
    ],
  }),
  q({
    n: 35, title: 'Accessible form field', slug: 'form-field', topic: 'architecture', minutes: 30,
    summary: 'A reusable field that connects its label, input, hint and error message for assistive technology.',
    question: 'Design a reusable field component that connects a label, input, hint, and error message accessibly.',
    details: [
      'Export `FormField` with props `label`, `hint?`, `error?`, `required?` and `children`, a **function** that receives the props to spread on the control: `{ id, \'aria-describedby\', \'aria-invalid\', \'aria-required\' }`',
      'Use `useId()` so every field has unique ids. The `<label>` has `htmlFor` = the control\'s id; a required field shows ` *` (with `aria-hidden="true"`) and gives the control `aria-required`',
      'The hint is a `<p>` and the error a `<p role="alert">`, each with an id. `aria-describedby` lists the hint id, then the error id (only those that exist); `aria-invalid` is `true` only when there is an error',
      '`App` is a sign-up form using `FormField` for **Username** (hint **3–20 letters or numbers**) and **Email**. Submitting empty shows **Username is required** and **Email is required**',
    ],
    exports: ['FormField'],
    starter: js`import { FormEvent, ReactNode, useId, useState } from 'react';

type FieldProps = { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; 'aria-required'?: true };

type FormFieldProps = { label: string; hint?: string; error?: string; required?: boolean; children: (field: FieldProps) => ReactNode };

export function FormField({ label, children }: FormFieldProps) {
  return (
    <div className="field">
      <label>{label}</label>
      {children({ id: '' })}
    </div>
  );
}

export default function App() {
  return <FormField label="Username">{field => <input {...field} />}</FormField>;
}`,
    solution: js`import { FormEvent, ReactNode, useId, useState } from 'react';

type FieldProps = { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; 'aria-required'?: true };

type FormFieldProps = { label: string; hint?: string; error?: string; required?: boolean; children: (field: FieldProps) => ReactNode };

export function FormField({ label, hint, error, required, children }: FormFieldProps) {
  const id = useId();
  const hintId = hint ? id + '-hint' : undefined;
  const errorId = error ? id + '-error' : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={'field' + (error ? ' has-error' : '')}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required ? true : undefined,
      })}
      {hint && <p id={hintId} className="hint">{hint}</p>}
      {error && <p id={errorId} className="error" role="alert">{error}</p>}
    </div>
  );
}

export default function App() {
  const [values, setValues] = useState({ username: '', email: '' });
  const [errors, setErrors] = useState<{ username?: string; email?: string }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setErrors({
      username: values.username.trim() ? undefined : 'Username is required',
      email: values.email.trim() ? undefined : 'Email is required',
    });
  };

  return (
    <form onSubmit={submit} noValidate>
      <FormField label="Username" hint="3–20 letters or numbers" error={errors.username} required>
        {field => <input {...field} value={values.username} onChange={e => setValues({ ...values, username: e.target.value })} />}
      </FormField>
      <FormField label="Email" error={errors.email} required>
        {field => <input {...field} type="email" value={values.email} onChange={e => setValues({ ...values, email: e.target.value })} />}
      </FormField>
      <button>Create account</button>
    </form>
  );
}`,
    tests: [
      t('Connects the label and hint', js`const FormField = component('FormField');
const v = await render(h(FormField, { label: 'Username', hint: '3–20 letters' }, f => h('input', f)));
const input = field(v, 'Username');
const ids = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
assertEqual(ids.map(id => txt(document.getElementById(id))), ['3–20 letters'], 'aria-describedby should point at the hint');
assertEqual(input.getAttribute('aria-invalid'), null, 'No aria-invalid without an error');
const v2 = await render(h(FormField, { label: 'Nickname' }, f => h('input', f)));
assertEqual(field(v2, 'Nickname').getAttribute('aria-describedby'), null, 'With no hint and no error, leave aria-describedby off');`),
      t('Describes the error and marks the field invalid', js`const FormField = component('FormField');
const v = await render(h(FormField, { label: 'Username', hint: '3–20 letters', error: 'Username is taken' }, f => h('input', f)));
const input = field(v, 'Username');
const ids = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
assertEqual(ids.map(id => txt(document.getElementById(id))), ['3–20 letters', 'Username is taken'], 'aria-describedby lists the hint, then the error');
assertEqual(input.getAttribute('aria-invalid'), 'true', 'aria-invalid="true" when there is an error');
assertEqual(document.getElementById(ids[1]).getAttribute('role'), 'alert', 'The error has role="alert"');`),
      t('Unique ids, required fields and other controls', js`const FormField = component('FormField');
const v = await render(h('div', null,
  h(FormField, { label: 'Email', required: true }, f => h('input', f)),
  h(FormField, { label: 'Country' }, f => h('select', f, h('option', null, 'Kenya'))),
  h(FormField, { label: 'Bio' }, f => h('textarea', f))));
const ids = ['Email', 'Country', 'Bio'].map(l => field(v, l).id);
assertEqual(new Set(ids).size, 3, 'Each field needs its own id (use useId)');
assertEqual(field(v, 'Email').getAttribute('aria-required'), 'true', 'A required field gives its control aria-required');
const star = all(v, 'label span').find(s => txt(s) === '*');
assert(star && star.getAttribute('aria-hidden') === 'true', 'A required field shows " *" inside the label, with aria-hidden="true"');
assertEqual(field(v, 'Country').tagName, 'SELECT', 'Works with a select');
assertEqual(field(v, 'Bio').tagName, 'TEXTAREA', 'Works with a textarea');`),
      t('App shows connected errors', js`const v = await fresh();
await pressSubmit(v, 'Create account');
const desc = label => (field(v, label).getAttribute('aria-describedby') || '').split(' ').filter(Boolean).map(id => txt(document.getElementById(id)));
assertEqual(desc('Username'), ['3–20 letters or numbers', 'Username is required'], 'Username: hint and error');
assertEqual(desc('Email'), ['Email is required'], 'Email: error only');`),
    ],
    hints: [
      'Build every id from one `useId()`: `id + \'-hint\'`, `id + \'-error\'`.',
      '`[hintId, errorId].filter(Boolean).join(\' \')` gives the describedby list; use `|| undefined` so an empty list leaves the attribute off.',
      'A render-prop child (`children: (field) => ReactNode`) lets the field work with any control: input, select, textarea, or a custom one.',
    ],
  }),
  q({
    n: 36, title: 'Feature-based structure', slug: 'feature-structure', topic: 'architecture', minutes: 50,
    summary: 'Split a small shop app into feature files for types, API calls, state and UI.',
    question: 'Organize a small app by features, separating UI, types, API calls, and state.',
    details: [
      '**products-types.tsx** (given) has the `Product` type. **products-api.tsx**: `fetchProducts(signal?)` gets `/api/products`, throws **Could not load products** if the response is not OK, and **Unexpected product data** unless every item has a number `id`, string `name` and number `priceCents`',
      '**products-state.tsx**: `useProducts()` returns `{ status: \'loading\' | \'ready\' | \'error\', products, error, reload }`, cancels its request on unmount, and `reload()` fetches again. **products-ui.tsx**: `ProductList({ products, onAdd })` renders `<li>` **Desk lamp — $24.50** with an **Add Desk lamp** button. It only gets data through props (no fetching)',
      '**cart.tsx** (a small feature, so state and UI share a file): `cartReducer(items, action)` with actions `{ type: \'add\', product }` (adding again raises `quantity`) and `{ type: \'remove\', id }`, `cartTotalCents(items)`, and `CartSummary({ items, onRemove })` showing `<p>` **Cart is empty** or **2 items · $49.00** and a **Remove Desk lamp** button per item. `formatPrice(cents)` → **$24.50** lives in **products-ui.tsx** and the cart imports it',
      '**App.tsx** only wires the features together: loading text **Loading products…**, the error with a **Try again** button, the list and the cart. Explain in a comment why each piece lives where it does',
    ],
    noStyles: true,
    fileNote: 'This question has several files: right now everything is in **App.tsx**. Move each piece into its file (they already exist with the functions to write) and keep `export default function App()` in App.tsx. There are no folders in the editor, so file names start with the feature: in a real project `products-api.tsx` would be `src/features/products/api.ts`.',
    files: [
      { name: 'products-types.tsx', starter: js`export interface Product {
  id: number;
  name: string;
  priceCents: number;
}

export type ProductsStatus = 'loading' | 'ready' | 'error';` },
      { name: 'products-api.tsx', starter: js`import type { Product } from './products-types';

export async function fetchProducts(signal?: AbortSignal): Promise<Product[]> {
  throw new Error('Not written yet');
}`, solution: js`import type { Product } from './products-types';

// API layer: the only file that knows the URL and the response format.
function isProduct(x: unknown): x is Product {
  const p = x as Product;
  return typeof p === 'object' && p !== null && typeof p.id === 'number' && typeof p.name === 'string' && typeof p.priceCents === 'number';
}

export async function fetchProducts(signal?: AbortSignal): Promise<Product[]> {
  const res = await fetch('/api/products', { signal });
  if (!res.ok) throw new Error('Could not load products');
  const data: unknown = await res.json();
  if (!Array.isArray(data) || !data.every(isProduct)) throw new Error('Unexpected product data');
  return data;
}` },
      { name: 'products-state.tsx', starter: js`import { useCallback, useEffect, useState } from 'react';
import { fetchProducts } from './products-api';
import type { Product, ProductsStatus } from './products-types';

export function useProducts(): { status: ProductsStatus; products: Product[]; error: string | null; reload: () => void } {
  throw new Error('Not written yet');
}`, solution: js`import { useCallback, useEffect, useState } from 'react';
import { fetchProducts } from './products-api';
import type { Product, ProductsStatus } from './products-types';

// State layer: loading, data and errors for the products feature, with no markup.
export function useProducts(): { status: ProductsStatus; products: Product[]; error: string | null; reload: () => void } {
  const [status, setStatus] = useState<ProductsStatus>('loading');
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    fetchProducts(controller.signal)
      .then(list => { setProducts(list); setStatus('ready'); })
      .catch(err => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : String(err));
        setStatus('error');
      });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt(a => a + 1), []);
  return { status, products, error, reload };
}` },
      { name: 'products-ui.tsx', starter: js`import type { Product } from './products-types';

export function formatPrice(cents: number): string {
  return '';
}

export function ProductList({ products, onAdd }: { products: Product[]; onAdd: (product: Product) => void }) {
  return null;
}`, solution: js`import type { Product } from './products-types';

/** Shared formatting (the cart uses it too). In a bigger app it would move to a shared folder. */
export function formatPrice(cents: number): string {
  return '$' + (cents / 100).toFixed(2);
}

// UI layer: gets everything through props, so it is easy to reuse and to test.
export function ProductList({ products, onAdd }: { products: Product[]; onAdd: (product: Product) => void }) {
  return (
    <ul className="products">
      {products.map(p => (
        <li key={p.id}>
          {p.name} — {formatPrice(p.priceCents)} <button onClick={() => onAdd(p)}>Add {p.name}</button>
        </li>
      ))}
    </ul>
  );
}` },
      { name: 'cart.tsx', starter: js`import { formatPrice } from './products-ui';
import type { Product } from './products-types';

export type CartItem = { product: Product; quantity: number };
export type CartAction = { type: 'add'; product: Product } | { type: 'remove'; id: number };

export function cartReducer(items: CartItem[], action: CartAction): CartItem[] {
  return items;
}

export function cartTotalCents(items: CartItem[]): number {
  return 0;
}

export function CartSummary({ items, onRemove }: { items: CartItem[]; onRemove: (id: number) => void }) {
  return null;
}`, solution: js`import { formatPrice } from './products-ui';
import type { Product } from './products-types';

// The cart is a small feature, so its state and UI share one file for now.
// When it grows, it splits the same way products did (cart-state.tsx, cart-ui.tsx…).
export type CartItem = { product: Product; quantity: number };
export type CartAction = { type: 'add'; product: Product } | { type: 'remove'; id: number };

// Pure functions: they can be tested without rendering anything.
export function cartReducer(items: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case 'add': {
      const found = items.find(i => i.product.id === action.product.id);
      if (found) return items.map(i => (i === found ? { ...i, quantity: i.quantity + 1 } : i));
      return [...items, { product: action.product, quantity: 1 }];
    }
    case 'remove':
      return items.filter(i => i.product.id !== action.id);
  }
}

export function cartTotalCents(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.product.priceCents * i.quantity, 0);
}

export function CartSummary({ items, onRemove }: { items: CartItem[]; onRemove: (id: number) => void }) {
  const count = items.reduce((n, i) => n + i.quantity, 0);
  if (count === 0) return <p>Cart is empty</p>;
  return (
    <div className="cart">
      <p>{count} {count === 1 ? 'item' : 'items'} · {formatPrice(cartTotalCents(items))}</p>
      <ul>
        {items.map(i => (
          <li key={i.product.id}>
            {i.product.name} × {i.quantity} <button onClick={() => onRemove(i.product.id)}>Remove {i.product.name}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}` },
    ],
    starter: js`import { useEffect, useState } from 'react';

type Product = { id: number; name: string; priceCents: number };
type CartItem = { product: Product; quantity: number };

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState('loading');
  const [cart, setCart] = useState<CartItem[]>([]);

  useEffect(() => {
    fetch('/api/products')
      .then(res => res.json())
      .then(data => { setProducts(data); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, []);

  const add = (product: Product) => {
    const found = cart.find(i => i.product.id === product.id);
    setCart(found ? cart.map(i => (i === found ? { ...i, quantity: i.quantity + 1 } : i)) : [...cart, { product, quantity: 1 }]);
  };
  const count = cart.reduce((n, i) => n + i.quantity, 0);
  const total = cart.reduce((s, i) => s + i.product.priceCents * i.quantity, 0);

  if (status === 'loading') return <p>Loading products…</p>;
  if (status === 'error') return <p>Could not load products</p>;
  return (
    <div>
      <ul>
        {products.map(p => (
          <li key={p.id}>{p.name} — {'$' + (p.priceCents / 100).toFixed(2)} <button onClick={() => add(p)}>Add {p.name}</button></li>
        ))}
      </ul>
      <p>{count === 0 ? 'Cart is empty' : count + ' items · $' + (total / 100).toFixed(2)}</p>
    </div>
  );
}`,
    solution: js`import { useReducer } from 'react';
import { useProducts } from './products-state';
import { ProductList } from './products-ui';
import { cartReducer, CartSummary } from './cart';

// App only connects the features: products (data + list) and cart (state + summary).
// Each feature keeps its types, API calls, state and UI in its own files, so a change
// to the API or the cart touches one place, and pure parts can be tested on their own.
export default function App() {
  const products = useProducts();
  const [cart, dispatch] = useReducer(cartReducer, []);

  return (
    <div>
      <h1>Shop</h1>
      {products.status === 'loading' && <p>Loading products…</p>}
      {products.status === 'error' && (
        <p role="alert">
          {products.error} <button onClick={products.reload}>Try again</button>
        </p>
      )}
      {products.status === 'ready' && <ProductList products={products.products} onAdd={product => dispatch({ type: 'add', product })} />}
      <CartSummary items={cart} onRemove={id => dispatch({ type: 'remove', id })} />
    </div>
  );
}`,
    tests: [
      t('products-api fetches and validates', js`const fetchProducts = fromFile('products-api', 'fetchProducts');
const lamp = { id: 1, name: 'Desk lamp', priceCents: 2450 };
await withFetch(async () => json([lamp]), async calls => {
  assertEqual(await fetchProducts(), [lamp], 'fetchProducts() returns the products');
  assertEqual(calls[0].url, '/api/products', 'It requests /api/products');
});
await withFetch(async () => json({ message: 'nope' }, 500), async () => {
  let msg = null;
  try { await fetchProducts(); } catch (e) { msg = e.message; }
  assertEqual(msg, 'Could not load products', 'A response that is not OK rejects with "Could not load products"');
});
await withFetch(async () => json([{ id: '1', name: 'Desk lamp' }]), async () => {
  let msg = null;
  try { await fetchProducts(); } catch (e) { msg = e.message; }
  assertEqual(msg, 'Unexpected product data', 'Items with the wrong shape reject with "Unexpected product data"');
});`),
      t('useProducts tracks loading, data, errors and reload', js`const useProducts = fromFile('products-state', 'useProducts');
const lamp = { id: 1, name: 'Desk lamp', priceCents: 2450 };
await withFetch(async (url, init, n) => (n === 1 ? json(null, 503) : json([lamp])), async calls => {
  const r = await renderHook(() => useProducts());
  await waitFor(() => r.result.current.status !== 'loading', 'useProducts should leave the "loading" status');
  assertEqual(r.result.current.status, 'error', 'A failed request gives status "error"');
  assertEqual(r.result.current.error, 'Could not load products', 'and the error message');
  await act(() => r.result.current.reload());
  await waitFor(() => r.result.current.status === 'ready', 'After reload() the products load');
  assertEqual(r.result.current.products, [lamp], 'products');
  assertEqual(calls.length, 2, 'reload() fetches once more');
  unmount();
});
await withFetch(() => new Promise(() => {}), async calls => {
  await renderHook(() => useProducts());
  unmount();
  assert(calls[0].init.signal && calls[0].init.signal.aborted, 'Cancel the request (AbortController) when the component unmounts');
});`),
      t('Cart state and price formatting are pure functions', js`const cartReducer = fromFile('cart', 'cartReducer');
const cartTotalCents = fromFile('cart', 'cartTotalCents');
const formatPrice = fromFile('products-ui', 'formatPrice');
const lamp = { id: 1, name: 'Desk lamp', priceCents: 2450 };
const mug = { id: 2, name: 'Mug', priceCents: 900 };
let items = cartReducer([], { type: 'add', product: lamp });
const before = items;
items = cartReducer(items, { type: 'add', product: lamp });
assertEqual(before[0].quantity, 1, 'Don\'t change the old state: return a new array');
items = cartReducer(items, { type: 'add', product: mug });
assertEqual(items.map(i => [i.product.name, i.quantity]), [['Desk lamp', 2], ['Mug', 1]], 'Adding a product again raises its quantity');
assertEqual(cartTotalCents(items), 5800, 'cartTotalCents');
items = cartReducer(items, { type: 'remove', id: 1 });
assertEqual(items.map(i => i.product.name), ['Mug'], 'remove');
assertEqual(formatPrice(2450), '$24.50', 'formatPrice(2450)');
assertEqual(formatPrice(5), '$0.05', 'formatPrice(5)');`),
      t('UI components only use their props', js`const ProductList = fromFile('products-ui', 'ProductList');
const CartSummary = fromFile('cart', 'CartSummary');
const lamp = { id: 1, name: 'Desk lamp', priceCents: 2450 };
await withFetch(() => { throw new Error('UI components should not fetch'); }, async calls => {
  const added = [];
  const v = await render(h(ProductList, { products: [lamp], onAdd: p => added.push(p) }));
  assert(texts(v, 'li')[0].startsWith('Desk lamp — $24.50'), 'Each product shows "Desk lamp — $24.50", got: ' + texts(v, 'li').join(' | '));
  await click(button(v, 'Add Desk lamp'));
  assertEqual(added, [lamp], 'Clicking Add calls onAdd(product)');
  assertEqual(calls.length, 0, 'ProductList should not fetch: it gets products through props');
  const removed = [];
  let c = await render(h(CartSummary, { items: [], onRemove: id => removed.push(id) }));
  assert(texts(c, 'p').includes('Cart is empty'), 'Empty cart');
  c = await render(h(CartSummary, { items: [{ product: lamp, quantity: 2 }], onRemove: id => removed.push(id) }));
  assert(texts(c, 'p').includes('2 items · $49.00'), 'Cart summary, got: ' + texts(c, 'p').join(' | '));
  await click(button(c, 'Remove Desk lamp'));
  assertEqual(removed, [1], 'Remove calls onRemove(id)');
});`),
      t('App wires the features together', js`const lamp = { id: 1, name: 'Desk lamp', priceCents: 2450 };
const d = deferred();
await withFetch(() => d.promise, async () => {
  const v = await fresh();
  assert(txt(v).includes('Loading products…'), 'Show "Loading products…" while the request is running');
  d.resolve(json([lamp]));
  await waitFor(() => hasButton(v, 'Add Desk lamp'), 'The products should show');
  await click(button(v, 'Add Desk lamp'));
  await click(button(v, 'Add Desk lamp'));
  assert(texts(v, 'p').includes('2 items · $49.00'), 'The cart updates, got: ' + texts(v, 'p').join(' | '));
  unmount();
});
await withFetch(async (url, init, n) => (n === 1 ? json(null, 500) : json([lamp])), async () => {
  const v = await fresh();
  await waitFor(() => hasButton(v, 'Try again'), 'A failed load shows a "Try again" button');
  assert(txt(v).includes('Could not load products'), 'and the error');
  await click(button(v, 'Try again'));
  await waitFor(() => hasButton(v, 'Add Desk lamp'), 'Try again loads the products');
});`),
    ],
    hints: [
      'Start with the pure pieces (formatPrice, cartReducer), then the API function, then the hook, then the UI, and finally shrink App.',
      'Imports between files use the file name without the extension: `import { fetchProducts } from \'./products-api\'`.',
      'A rule of thumb: UI files don\'t fetch, API files don\'t render, and state files hold no markup.',
    ],
  }),
  q({
    n: 37, title: 'Plugin-based dashboard', slug: 'plugin-dashboard', topic: 'architecture', minutes: 40,
    summary: 'A dashboard that renders typed widget plugins through one shared interface.',
    question: 'Build a dashboard that accepts typed widget definitions and renders each widget through a shared interface.',
    details: [
      'Export the type `WidgetDefinition<C>` = `{ type: string; title: string; defaultConfig: C; Component: ComponentType<{ config: C }> }` and `defineWidget<C>(def)`, which returns `def` unchanged (it exists so TypeScript checks `Component` against `defaultConfig`)',
      'Export `Dashboard({ widgets, layout })`. `layout` is a list of `{ id, type, config? }`. For each item, in order, render a `<section>` whose `aria-labelledby` points at an `<h2>` with the widget\'s title, and render its `Component` with `config` = `defaultConfig` merged with the item\'s `config`',
      'A layout item with no matching widget renders a section titled **Unknown widget** with the text **No widget called "weather"**. A widget that throws while rendering shows `<p role="alert">` **This widget failed to load.** in its own section; the other widgets keep working',
      '`App` registers at least three widgets of your own (for example a counter, a note and a stats widget) and lays them out',
    ],
    exportsNote: 'Export `defineWidget` and `Dashboard` as well as `App`.',
    starter: js`import { Component, ComponentType, ErrorInfo, ReactNode, useId, useState } from 'react';

export interface WidgetDefinition<C> {
  type: string;
  title: string;
  defaultConfig: C;
  Component: ComponentType<{ config: C }>;
}

export function defineWidget<C>(def: WidgetDefinition<C>): WidgetDefinition<C> {
  return def;
}

export type LayoutItem = { id: string; type: string; config?: Record<string, unknown> };

export function Dashboard({ widgets, layout }: { widgets: WidgetDefinition<any>[]; layout: LayoutItem[] }) {
  return <div className="dashboard" />;
}

export default function App() {
  return <Dashboard widgets={[]} layout={[]} />;
}`,
    solution: js`import { Component, ComponentType, ErrorInfo, ReactNode, useId, useMemo, useState } from 'react';

export interface WidgetDefinition<C> {
  type: string;
  title: string;
  defaultConfig: C;
  Component: ComponentType<{ config: C }>;
}

/** Returns the definition unchanged; TypeScript infers C from defaultConfig and checks Component against it. */
export function defineWidget<C>(def: WidgetDefinition<C>): WidgetDefinition<C> {
  return def;
}

// Each widget has its own config type; a list of different widgets needs the widest type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyWidget = WidgetDefinition<any>;
export type LayoutItem = { id: string; type: string; config?: Record<string, unknown> };

class WidgetBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.warn('Widget failed:', error.message, info.componentStack); }
  render() { return this.state.failed ? <p role="alert">This widget failed to load.</p> : this.props.children; }
}

function WidgetFrame({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="widget" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <WidgetBoundary>{children}</WidgetBoundary>
    </section>
  );
}

export function Dashboard({ widgets, layout }: { widgets: AnyWidget[]; layout: LayoutItem[] }) {
  const registry = useMemo(() => new Map(widgets.map(w => [w.type, w])), [widgets]);
  return (
    <div className="dashboard">
      {layout.map(item => {
        const def = registry.get(item.type);
        if (!def) {
          return (
            <WidgetFrame key={item.id} title="Unknown widget">
              <p>No widget called "{item.type}"</p>
            </WidgetFrame>
          );
        }
        const Widget = def.Component;
        return (
          <WidgetFrame key={item.id} title={def.title}>
            <Widget config={{ ...def.defaultConfig, ...item.config }} />
          </WidgetFrame>
        );
      })}
    </div>
  );
}

const counter = defineWidget({
  type: 'counter',
  title: 'Counter',
  defaultConfig: { start: 0, step: 1 },
  Component: ({ config }) => {
    const [n, setN] = useState(config.start);
    return <button onClick={() => setN(n + config.step)}>Count: {n}</button>;
  },
});

const note = defineWidget({
  type: 'note',
  title: 'Note',
  defaultConfig: { text: 'Nothing yet' },
  Component: ({ config }) => <p>{config.text}</p>,
});

const stats = defineWidget({
  type: 'stats',
  title: 'Weekly sales',
  defaultConfig: { values: [3, 5, 2] as number[] },
  Component: ({ config }) => <p>Total: {config.values.reduce((a, b) => a + b, 0)}</p>,
});

export default function App() {
  return (
    <Dashboard
      widgets={[counter, note, stats]}
      layout={[
        { id: '1', type: 'counter', config: { step: 5 } },
        { id: '2', type: 'note', config: { text: 'Ship the dashboard on Friday' } },
        { id: '3', type: 'stats' },
      ]}
    />
  );
}`,
    tests: [
      t('Renders each widget in a labelled section with merged config', js`const defineWidget = exported('defineWidget');
const Dashboard = component('Dashboard');
const greeting = { type: 'greeting', title: 'Greeting', defaultConfig: { name: 'world', mark: '!' }, Component: ({ config }) => h('p', null, 'Hello ' + config.name + config.mark) };
assert(defineWidget(greeting) === greeting, 'defineWidget(def) returns the same definition');
const v = await render(h(Dashboard, { widgets: [greeting], layout: [{ id: 'a', type: 'greeting' }, { id: 'b', type: 'greeting', config: { name: 'Ana' } }] }));
const sections = all(v, 'section');
assertEqual(sections.length, 2, 'One section per layout item');
for (const s of sections) {
  const label = document.getElementById(s.getAttribute('aria-labelledby') || '-');
  assert(label && label.tagName === 'H2' && txt(label) === 'Greeting', 'Each section\'s aria-labelledby points at an <h2> with the widget title');
}
assertEqual(sections.map(s => txt(s.querySelector('p'))), ['Hello world!', 'Hello Ana!'], 'config = defaultConfig merged with the layout item\'s config');`),
      t('Unknown widgets get a placeholder', js`const Dashboard = component('Dashboard');
const note = { type: 'note', title: 'Note', defaultConfig: { text: 'Hi' }, Component: ({ config }) => h('p', null, config.text) };
const v = await render(h(Dashboard, { widgets: [note], layout: [{ id: '1', type: 'weather' }, { id: '2', type: 'note' }] }));
const sections = all(v, 'section');
assertEqual(sections.length, 2, 'Both layout items get a section');
assertEqual(txt(sections[0].querySelector('h2')), 'Unknown widget', 'Title for an unknown widget');
assert(txt(sections[0]).includes('No widget called "weather"'), 'Explain which widget is missing');
assert(txt(sections[1]).includes('Hi'), 'The other widget still renders');`),
      t('A crashing widget doesn\'t break the dashboard', js`const Dashboard = component('Dashboard');
const realError = console.error;
const realWarn = console.warn;
console.error = () => {};
console.warn = () => {};
try {
  const broken = { type: 'broken', title: 'Broken', defaultConfig: {}, Component: () => { throw new Error('boom'); } };
  const ok = { type: 'ok', title: 'Fine', defaultConfig: {}, Component: () => h('p', null, 'All good') };
  const v = await render(h(Dashboard, { widgets: [broken, ok], layout: [{ id: '1', type: 'broken' }, { id: '2', type: 'ok' }] }));
  const sections = all(v, 'section');
  assertEqual(sections.length, 2, 'Both sections still render');
  assert(txt(sections[0]).includes('This widget failed to load.'), 'The broken widget shows "This widget failed to load."');
  assertEqual(sections[0].querySelector('[role="alert"]') && txt(sections[0].querySelector('[role="alert"]')), 'This widget failed to load.', 'with role="alert", inside its own section');
  assert(txt(sections[1]).includes('All good'), 'The other widget keeps working');
} finally { console.error = realError; console.warn = realWarn; }`),
      t('App registers widgets', js`const v = await fresh();
assert(all(v, 'section').length >= 3, 'App should lay out at least three widgets');
assert(all(v, 'section h2').every(h2 => txt(h2) && txt(h2) !== 'Unknown widget'), 'Every widget in the App layout should be registered');`),
    ],
    hints: [
      '`defineWidget` is just `return def`: its generic parameter makes TypeScript infer the config type from `defaultConfig`.',
      'Look widgets up in a `Map` from type to definition. Merge configs with `{ ...def.defaultConfig, ...item.config }`.',
      'Wrap each widget in its own small error boundary (a class component with `getDerivedStateFromError`) so one failure stays contained.',
    ],
  }),
];
