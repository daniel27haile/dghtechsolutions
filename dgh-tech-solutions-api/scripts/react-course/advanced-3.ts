/**
 * Advanced level, questions 38–50: architecture (permissions, state machines, URL state), then
 * reliability, testing and rendering.
 */
import { js, question } from './build';
import { testPlus as t } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Advanced', s);

const QUIET = js`const quiet = async body => {
  const realError = console.error, realWarn = console.warn;
  console.error = () => {}; console.warn = () => {};
  try { return await body(); } finally { console.error = realError; console.warn = realWarn; }
};`;

/* ------------------------------------------------------------------------------------------------
 * Questions 45–47: the learner writes tests with a small provided toolkit (test-utils.tsx).
 * ---------------------------------------------------------------------------------------------- */

const TEST_UTILS = js`/**
 * A small testing toolkit, a bit like React Testing Library. You don't need to change this file.
 *
 *   render(<Component />)              → a screen: getByText, getByLabelText, getByRole(role, name?),
 *                                         queryByText, queryByRole, rerender(<Component />), unmount()
 *   click(el), typeInto(el, text), pressKey(el, 'Escape', { shiftKey: true })   (each waits for React)
 *   waitFor(() => expect(...))          → retries until the check stops throwing (half a second at most)
 *   expect(value).toBe / toEqual / toBeTruthy / toBeNull / toContain
 *   mockFn(impl?)                       → a function that records its calls in .calls
 *   deferred<T>()                       → a promise you resolve or reject yourself
 *   trackFocus()                        → .last() is the element focused most recently
 */
import type { ComponentType, ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

export type TestCase<P> = { name: string; run: (Subject: ComponentType<P>) => Promise<void> | void };
export type TestResult = { name: string; error: string | null };

const mounted: { root: Root; container: HTMLElement }[] = [];
const restorers: (() => void)[] = [];

export const nextTick = (ms = 0) => new Promise<void>(resolve => setTimeout(resolve, ms));
const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

function accessibleName(el: Element): string {
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) return clean(labelledBy.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' '));
  const label = el.getAttribute('aria-label');
  if (label) return clean(label);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    return clean(el.labels?.[0]?.textContent);
  }
  return clean(el.textContent);
}

function roleOf(el: Element): string | null {
  const explicit = el.getAttribute('role');
  if (explicit) return explicit;
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox' || el.type === 'radio') return el.type;
    if (el.type === 'button' || el.type === 'submit') return 'button';
    return 'textbox';
  }
  if (/^H[1-6]$/.test(el.tagName)) return 'heading';
  const roles: Record<string, string> = { BUTTON: 'button', A: 'link', TEXTAREA: 'textbox', SELECT: 'combobox', UL: 'list', OL: 'list', LI: 'listitem', DIALOG: 'dialog' };
  return roles[el.tagName] ?? null;
}

export interface Screen {
  container: HTMLElement;
  getByText(text: string): HTMLElement;
  queryByText(text: string): HTMLElement | null;
  getByLabelText(label: string): HTMLInputElement;
  getByRole(role: string, name?: string): HTMLElement;
  queryByRole(role: string, name?: string): HTMLElement | null;
  rerender(ui: ReactElement): void;
  unmount(): void;
}

export function render(ui: ReactElement): Screen {
  const container = document.createElement('div');
  container.style.cssText = 'position:absolute;left:-10000px;top:0;width:800px';
  document.body.appendChild(container);
  const root = createRoot(container);
  flushSync(() => root.render(ui));
  mounted.push({ root, container });

  const elements = () => Array.from(container.querySelectorAll<HTMLElement>('*'));
  const queryByText = (text: string) =>
    elements().find(el => clean(el.textContent) === text && !Array.from(el.children).some(child => clean(child.textContent) === text)) ?? null;
  const queryByRole = (role: string, name?: string) =>
    elements().find(el => roleOf(el) === role && (name === undefined || accessibleName(el) === name)) ?? null;
  const notFound = (what: string): never => { throw new Error('Could not find ' + what); };

  return {
    container,
    queryByText,
    getByText: text => queryByText(text) ?? notFound('the text "' + text + '"'),
    getByLabelText: label =>
      (elements().find(el => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) && accessibleName(el) === label) as HTMLInputElement | undefined)
      ?? notFound('a field labelled "' + label + '"'),
    queryByRole,
    getByRole: (role, name) => queryByRole(role, name) ?? notFound('role "' + role + '"' + (name === undefined ? '' : ' named "' + name + '"')),
    rerender: next => flushSync(() => root.render(next)),
    unmount: () => { root.unmount(); container.remove(); },
  };
}

export async function click(el: Element) {
  (el as HTMLElement).click();
  await nextTick();
}

export async function typeInto(el: Element, text: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, text);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  await nextTick();
}

export async function pressKey(el: Element, key: string, options: KeyboardEventInit = {}) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }));
  await nextTick();
}

export async function waitFor(check: () => unknown, timeout = 500): Promise<void> {
  const end = Date.now() + timeout;
  let lastError: unknown = new Error('waitFor timed out');
  while (Date.now() < end) {
    try {
      if (check() !== false) return;
      lastError = new Error('waitFor: the check kept returning false');
    } catch (e) {
      lastError = e;
    }
    await nextTick(10);
  }
  throw lastError;
}

const show = (v: unknown): string => {
  if (v instanceof Element) return '<' + v.tagName.toLowerCase() + '> "' + clean(v.textContent) + '"';
  try { return JSON.stringify(v) ?? String(v); } catch { return String(v); }
};

export function expect(actual: unknown) {
  const fail = (message: string): never => { throw new Error(message); };
  return {
    toBe: (expected: unknown) => { if (!Object.is(actual, expected)) fail('Expected ' + show(expected) + ' but got ' + show(actual)); },
    toEqual: (expected: unknown) => { if (show(actual) !== show(expected)) fail('Expected ' + show(expected) + ' but got ' + show(actual)); },
    toBeTruthy: () => { if (!actual) fail('Expected a truthy value but got ' + show(actual)); },
    toBeNull: () => { if (actual !== null) fail('Expected null but got ' + show(actual)); },
    toContain: (part: string) => { if (!String(actual).includes(part)) fail('Expected ' + show(actual) + ' to contain ' + show(part)); },
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mockFn<F extends (...args: any[]) => any>(impl?: F) {
  const calls: Parameters<F>[] = [];
  const fn = (...args: Parameters<F>) => {
    calls.push(args);
    return impl?.(...args);
  };
  return Object.assign(fn, { calls }) as unknown as F & { calls: Parameters<F>[] };
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

/** Records focus() calls (the preview frame doesn't always move document.activeElement). */
export function trackFocus() {
  const proto = HTMLElement.prototype;
  const real = proto.focus;
  let last: HTMLElement | null = null;
  proto.focus = function (this: HTMLElement, options?: FocusOptions) {
    last = this;
    return real.call(this, options);
  };
  const stop = () => { proto.focus = real; };
  restorers.push(stop);
  return { last: () => last, stop };
}

/** Unmounts everything render() mounted and stops focus tracking. runTests calls it after each test. */
export function cleanup() {
  while (restorers.length) restorers.pop()!();
  while (mounted.length) {
    const m = mounted.pop()!;
    try { m.root.unmount(); } catch { /* already unmounted */ }
    m.container.remove();
  }
}

export async function runTests<P>(tests: TestCase<P>[], Subject: ComponentType<P>): Promise<TestResult[]> {
  const results: TestResult[] = [];
  for (const test of tests) {
    let error: string | null = null;
    try {
      await test.run(Subject);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      cleanup();
    }
    results.push({ name: test.name, error });
  }
  return results;
}`;

/** Grading code: run the learner's tests against a component, with a time limit per test. */
const SUITE = js`const loadSuite = (file, min) => {
  const tests = fromFile(file, 'tests');
  assert(Array.isArray(tests), file + '.tsx should export an array named tests');
  assert(tests.length >= min, 'Write at least ' + min + ' tests (you have ' + tests.length + ')');
  for (const tc of tests) assert(tc && typeof tc.name === 'string' && typeof tc.run === 'function', 'Each test needs a name and a run function');
  return tests;
};
const runSuite = async (tests, Subject, stopAtFirstFailure) => {
  let cleanup = () => {};
  try { cleanup = fromFile('test-utils', 'cleanup'); } catch (e) {}
  const out = [];
  const realError = console.error;
  console.error = () => {};
  try {
    for (const tc of tests) {
      let error = null;
      try {
        await Promise.race([
          Promise.resolve().then(() => tc.run(Subject)),
          new Promise((_, reject) => setTimeout(() => reject(new Error('took longer than 1 second')), 1000)),
        ]);
      } catch (e) { error = (e && e.message) || String(e); }
      finally { try { cleanup(); } catch (e) {} }
      out.push({ name: tc.name, error });
      if (error && stopAtFirstFailure) break;
    }
  } finally { console.error = realError; }
  return out;
};`;

const PASS_ALL = js`const passAll = async (file, min, Subject) => {
  const results = await runSuite(loadSuite(file, min), Subject);
  const failed = results.filter(r => r.error);
  assert(failed.length === 0, 'Your tests should pass against the working component. Failing: ' + failed.map(r => '"' + r.name + '" (' + r.error + ')').join('; '));
};`;

const CATCHES = js`const catchesBug = async (file, min, Broken, what) => {
  const results = await runSuite(loadSuite(file, min), Broken, true);
  assert(results.some(r => r.error), 'None of your tests fails for a component that ' + what + '. Add a test that would catch it');
};`;

const LOGIN_BROKEN = js`const makeLoginForm = bug => function LoginForm({ onSubmit }) {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState(null);
  const [status, setStatus] = React.useState('idle');
  const submit = async e => {
    e.preventDefault();
    const trimmed = email.trim();
    if (bug !== 'email' && !trimmed.includes('@')) return setError('Enter a valid email');
    if (bug !== 'password' && password.length < 8) return setError('Password must be at least 8 characters');
    setError(null);
    setStatus('sending');
    try {
      await onSubmit(bug === 'values' ? { email: trimmed } : { email: trimmed, password });
      setStatus('done');
    } catch (err) {
      setStatus('idle');
      if (bug !== 'server') setError('Login failed: ' + (err && err.message));
    }
  };
  if (status === 'done') return h('p', { role: 'status' }, 'Welcome back!');
  return h('form', { onSubmit: submit, noValidate: true },
    h('label', null, 'Email ', h('input', { value: email, onChange: e => setEmail(e.target.value) })),
    h('label', null, 'Password ', h('input', { type: 'password', value: password, onChange: e => setPassword(e.target.value) })),
    error && h('p', { role: 'alert' }, error),
    h('button', { type: 'submit', disabled: status === 'sending' }, status === 'sending' ? 'Logging in…' : 'Log in'));
};`;

const PROFILE_BROKEN = js`const makeProfile = bug => function UserProfile({ userId, loadUser }) {
  const [state, setState] = React.useState({ status: 'loading' });
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    loadUser(userId).then(
      user => { if (active) setState({ status: 'ready', user }); },
      () => { if (active && bug !== 'error') setState({ status: 'error' }); });
    return () => { active = false; };
  }, bug === 'userId' ? [attempt] : [userId, loadUser, attempt]);
  if (state.status === 'loading') return bug === 'loading' ? null : h('p', { role: 'status' }, 'Loading user…');
  if (state.status === 'error') return h('div', null, h('p', { role: 'alert' }, 'Could not load user.'), h('button', { onClick: () => { if (bug !== 'retry') setAttempt(a => a + 1); } }, 'Try again'));
  return h('div', null, h('h2', null, state.user.name), h('p', null, state.user.email));
};`;

const DIALOG_BROKEN = js`const makeDialog = bug => function DeleteFileButton({ fileName, onDelete }) {
  const [open, setOpen] = React.useState(false);
  const openerRef = React.useRef(null);
  const dialogRef = React.useRef(null);
  const wasOpen = React.useRef(false);
  const titleId = React.useId();
  React.useEffect(() => {
    if (open) {
      if (bug !== 'initial') { const b = dialogRef.current.querySelector('button'); if (b) b.focus(); }
      wasOpen.current = true;
    } else if (wasOpen.current) {
      if (bug !== 'return') openerRef.current.focus();
      wasOpen.current = false;
    }
  }, [open]);
  const onKeyDown = e => {
    if (e.key === 'Escape') { if (bug !== 'escape') setOpen(false); return; }
    if (e.key !== 'Tab' || bug === 'trap') return;
    const buttons = Array.from(dialogRef.current.querySelectorAll('button'));
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
  };
  return h(React.Fragment, null,
    h('button', { ref: openerRef, onClick: () => setOpen(true) }, 'Delete ', fileName),
    open && h('div', { ref: dialogRef, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': bug === 'name' ? undefined : titleId, onKeyDown },
      h('h2', { id: titleId }, 'Delete ', fileName, '?'),
      h('button', { onClick: () => setOpen(false) }, 'Cancel'),
      h('button', { onClick: () => { onDelete(); setOpen(false); } }, 'Delete')));
};`;

/** App.tsx for a "write the tests" question: the component under test plus a button that runs the learner's tests. */
const testerApp = (imports: string, component: string, testsFile: string, subject: string, demo: string) => js`import { useState } from 'react';
${imports}
import { runTests } from './test-utils';
import type { TestResult } from './test-utils';
import { tests } from './${testsFile}';

// The component your tests check. Don't change it: the grader also runs your tests against broken copies.
${component}

export default function App() {
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    setResults(await runTests(tests, ${subject}));
    setRunning(false);
  };
  return (
    <div>
      <h2>Try it</h2>
      ${demo}
      <h2>My tests</h2>
      <button onClick={run} disabled={running}>{running ? 'Running…' : 'Run my tests'}</button>
      {results && (
        <ul className="results">
          {results.map(r => (
            <li key={r.name} className={r.error ? 'fail' : 'pass'}>
              {r.error ? '✗ ' : '✓ '}{r.name}{r.error ? ' — ' + r.error : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}`;

const testerNote = (file: string) => `Write your tests in **${file}.tsx** (export them as \`tests\`). **App.tsx** has the component under test (don't change it) and a **Run my tests** button; **test-utils.tsx** has the helpers. **Run tests** checks that your tests pass against the real component and that each broken copy fails at least one of them.`;

export const advancedPart3: ReactExercise[] = [
  q({
    n: 38, title: 'Permission-aware UI', slug: 'permission-aware-ui', topic: 'architecture', minutes: 40,
    summary: 'Show actions based on a typed permissions model and make sure hidden actions can\'t run.',
    question: 'Render actions based on a typed permissions model, and ensure unavailable actions cannot be triggered.',
    details: [
      'Export the types `Role` (`viewer`, `editor`, `admin`), `Permission` (`post:read`, `post:edit`, `post:publish`, `post:delete`) and `User` (`{ name, role }`), and `ROLE_PERMISSIONS`: viewers can read; editors can read and edit; admins can do everything',
      'Export `can(user, permission)`: `false` for no user or an unknown role. Export `PermissionProvider({ user, children })`, `usePermission(permission)` and `Can({ permission, children, fallback? })`, which renders its children only when allowed',
      'Hiding a button is not enough. Export `useGuardedAction(permission, action)`: it returns a stable function that runs `action(...args)` and returns `true` only if the **current** user is allowed at the moment it is called (even if the function was created when they had more rights); otherwise it does nothing and returns `false`',
      '`App` has a **Role** select and a post with **Edit**, **Publish** and **Delete** buttons shown by permission (**Only admins can delete posts.** when Delete is hidden). The actions show `<p role="status">` **Editing post**, **Post published** or **Post deleted**',
    ],
    exportsNote: 'Export `can`, `PermissionProvider`, `Can` and `useGuardedAction` as well as `App`.',
    starter: js`import { createContext, ReactNode, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';

export type Role = 'viewer' | 'editor' | 'admin';
export type Permission = 'post:read' | 'post:edit' | 'post:publish' | 'post:delete';
export type User = { name: string; role: Role };

export function can(user: User | null, permission: Permission): boolean {
  return true;
}

export default function App() {
  return (
    <div>
      <button>Edit</button>
      <button>Publish</button>
      <button>Delete</button>
    </div>
  );
}`,
    solution: js`import { createContext, ReactNode, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';

export type Role = 'viewer' | 'editor' | 'admin';
export type Permission = 'post:read' | 'post:edit' | 'post:publish' | 'post:delete';
export type User = { name: string; role: Role };

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  viewer: ['post:read'],
  editor: ['post:read', 'post:edit'],
  admin: ['post:read', 'post:edit', 'post:publish', 'post:delete'],
};

export function can(user: User | null, permission: Permission): boolean {
  if (!user) return false;
  const allowed: readonly Permission[] = ROLE_PERMISSIONS[user.role] ?? []; // an unknown role from the server gets nothing
  return allowed.includes(permission);
}

const UserContext = createContext<User | null>(null);

export function PermissionProvider({ user, children }: { user: User | null; children: ReactNode }) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function usePermission(permission: Permission): boolean {
  return can(useContext(UserContext), permission);
}

export function Can({ permission, children, fallback = null }: { permission: Permission; children: ReactNode; fallback?: ReactNode }) {
  return <>{usePermission(permission) ? children : fallback}</>;
}

/** The returned function checks the permission when it is called, using the latest user. */
export function useGuardedAction<A extends unknown[]>(permission: Permission, action: (...args: A) => void): (...args: A) => boolean {
  const user = useContext(UserContext);
  const latest = useRef({ user, action });
  useLayoutEffect(() => {
    latest.current = { user, action };
  });
  return useCallback((...args: A) => {
    if (!can(latest.current.user, permission)) return false;
    latest.current.action(...args);
    return true;
  }, [permission]);
}

const USERS: Record<Role, User> = {
  viewer: { name: 'Vera', role: 'viewer' },
  editor: { name: 'Eli', role: 'editor' },
  admin: { name: 'Ada', role: 'admin' },
};

function PostActions({ onMessage }: { onMessage: (message: string) => void }) {
  const edit = useGuardedAction('post:edit', () => onMessage('Editing post'));
  const publish = useGuardedAction('post:publish', () => onMessage('Post published'));
  const remove = useGuardedAction('post:delete', () => onMessage('Post deleted'));
  return (
    <div className="actions">
      <Can permission="post:edit"><button onClick={() => edit()}>Edit</button></Can>
      <Can permission="post:publish"><button onClick={() => publish()}>Publish</button></Can>
      <Can permission="post:delete" fallback={<p>Only admins can delete posts.</p>}>
        <button onClick={() => remove()}>Delete</button>
      </Can>
    </div>
  );
}

export default function App() {
  const [role, setRole] = useState<Role>('viewer');
  const [message, setMessage] = useState('');
  return (
    <PermissionProvider user={USERS[role]}>
      <label>
        Role
        <select value={role} onChange={e => { setRole(e.target.value as Role); setMessage(''); }}>
          <option value="viewer">Viewer</option>
          <option value="editor">Editor</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <article>
        <h2>Quarterly update</h2>
        <p>Sales grew 12% this quarter.</p>
      </article>
      <PostActions onMessage={setMessage} />
      {message && <p role="status">{message}</p>}
    </PermissionProvider>
  );
}`,
    tests: [
      t('can() follows the role permissions', js`const can = exported('can');
const viewer = { name: 'V', role: 'viewer' }, editor = { name: 'E', role: 'editor' }, admin = { name: 'A', role: 'admin' };
assert(can(viewer, 'post:read') && !can(viewer, 'post:edit'), 'Viewers can only read');
assert(can(editor, 'post:edit') && !can(editor, 'post:publish') && !can(editor, 'post:delete'), 'Editors can read and edit, nothing more');
assert(['post:read', 'post:edit', 'post:publish', 'post:delete'].every(p => can(admin, p)), 'Admins can do everything');
assertEqual(can(null, 'post:read'), false, 'No user: no permissions');
assertEqual(can({ name: 'X', role: 'superuser' }, 'post:read'), false, 'An unknown role gets no permissions (and must not crash)');`),
      t('Can shows children only when allowed', js`const PermissionProvider = component('PermissionProvider');
const Can = component('Can');
const v = await render(h(PermissionProvider, { user: { name: 'E', role: 'editor' } },
  h(Can, { permission: 'post:edit' }, h('button', null, 'Edit')),
  h(Can, { permission: 'post:delete', fallback: h('p', null, 'No access') }, h('button', null, 'Delete'))));
assert(hasButton(v, 'Edit'), 'An editor sees Edit');
assert(!hasButton(v, 'Delete'), 'An editor must not see Delete');
assert(texts(v, 'p').includes('No access'), 'Show the fallback instead');`),
      t('Guarded actions check the current user when called', js`const PermissionProvider = component('PermissionProvider');
const useGuardedAction = exported('useGuardedAction');
const calls = [];
let first = null, latest = null, setUser;
function Probe() {
  const del = useGuardedAction('post:delete', id => calls.push(id));
  if (!first) first = del;
  latest = del;
  return null;
}
function Root() {
  const [user, su] = React.useState({ name: 'A', role: 'admin' });
  setUser = su;
  return h(PermissionProvider, { user }, h(Probe));
}
await render(h(Root));
assertEqual(first(7), true, 'An admin\'s delete runs and returns true');
assertEqual(calls, [7], 'The action gets the arguments');
await act(() => setUser({ name: 'A', role: 'viewer' }));
assert(latest === first, 'The guarded function should keep the same identity between renders');
assertEqual(first(8), false, 'After the user loses the permission, the same function must not run the action (returns false)');
assertEqual(calls, [7], 'The action did not run');
await act(() => setUser(null));
assertEqual(first(9), false, 'No user: nothing runs');`),
      t('App shows actions by role', js`const v = await fresh();
const role = field(v, 'Role');
assert(!hasButton(v, 'Edit') && !hasButton(v, 'Delete'), 'A viewer sees no Edit or Delete');
assert(texts(v, 'p').includes('Only admins can delete posts.'), 'Explain why Delete is missing');
await typeInto(role, 'editor');
assert(hasButton(v, 'Edit') && !hasButton(v, 'Publish') && !hasButton(v, 'Delete'), 'An editor sees only Edit');
await click(button(v, 'Edit'));
assert(texts(v, '[role="status"]').includes('Editing post'), 'Edit shows "Editing post"');
await typeInto(role, 'admin');
await click(button(v, 'Delete'));
assert(texts(v, '[role="status"]').includes('Post deleted'), 'Delete shows "Post deleted"');`),
    ],
    hints: [
      'A `Record<Role, readonly Permission[]>` makes TypeScript check that every role has an entry and every permission is spelled right.',
      'Keep the latest user and action in a ref (updated in `useLayoutEffect`) and read them inside a `useCallback` function: stable identity, current rights.',
      'Hiding buttons is for the user; the server must check permissions too. The client-side guard protects against stale or forced clicks.',
    ],
  }),
  q({
    n: 39, title: 'Checkout state machine', slug: 'checkout-state-machine', topic: 'architecture', minutes: 45,
    summary: 'Model checkout as explicit states and transitions so impossible combinations can\'t happen.',
    question: 'Model a checkout flow with explicit states and valid transitions so impossible combinations cannot occur.',
    details: [
      'Export `CheckoutState`, a union on `status`: `cart`, `shipping` (`address`), `payment` (`address`), `processing` (`address`), `paid` (`address`, `orderId`) and `failed` (`address`, `error`). Export `initialState` (`{ status: \'cart\' }`)',
      'Export `transition(state, event)`. Events: `CHECKOUT` (cart → shipping with `address: \'\'`), `SUBMIT_ADDRESS` with `address` (shipping → payment, trimmed; ignored if blank), `BACK` (shipping → cart, payment → shipping, failed → payment), `PAY` (payment → processing), `PAYMENT_SUCCEEDED` with `orderId`, `PAYMENT_FAILED` with `error` (both only from processing) and `RETRY` (failed → processing)',
      'Any other event returns **the same state object** unchanged; `paid` accepts nothing',
      '`App({ pay })` uses `useReducer(transition, initialState)`. Buttons: **Checkout**; an **Address** field with **Back** and **Continue**; `<p>` **Ship to: …** with **Back** and **Pay now**; `<p role="status">` **Processing payment…** (no buttons); `<p role="alert">` **Payment failed: …** with **Try again** and **Back**; `<p>` **Order A-100 confirmed**. `pay(address)` returns a promise of the order id',
    ],
    exportsNote: 'Export `transition` and `initialState` as well as `App`. `App` takes an optional `pay` prop (use a fake one by default): the tests pass their own.',
    starter: js`import { useReducer, useState } from 'react';

export default function App() {
  const [step, setStep] = useState('cart');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  return <button onClick={() => setStep('shipping')}>Checkout</button>;
}`,
    solution: js`import { useReducer, useState } from 'react';

export type CheckoutState =
  | { status: 'cart' }
  | { status: 'shipping'; address: string }
  | { status: 'payment'; address: string }
  | { status: 'processing'; address: string }
  | { status: 'paid'; address: string; orderId: string }
  | { status: 'failed'; address: string; error: string };

export type CheckoutEvent =
  | { type: 'CHECKOUT' }
  | { type: 'SUBMIT_ADDRESS'; address: string }
  | { type: 'BACK' }
  | { type: 'PAY' }
  | { type: 'PAYMENT_SUCCEEDED'; orderId: string }
  | { type: 'PAYMENT_FAILED'; error: string }
  | { type: 'RETRY' };

export const initialState: CheckoutState = { status: 'cart' };

export function transition(state: CheckoutState, event: CheckoutEvent): CheckoutState {
  switch (state.status) {
    case 'cart':
      return event.type === 'CHECKOUT' ? { status: 'shipping', address: '' } : state;
    case 'shipping':
      if (event.type === 'BACK') return { status: 'cart' };
      if (event.type === 'SUBMIT_ADDRESS' && event.address.trim()) return { status: 'payment', address: event.address.trim() };
      return state;
    case 'payment':
      if (event.type === 'BACK') return { status: 'shipping', address: state.address };
      if (event.type === 'PAY') return { status: 'processing', address: state.address };
      return state;
    case 'processing':
      if (event.type === 'PAYMENT_SUCCEEDED') return { status: 'paid', address: state.address, orderId: event.orderId };
      if (event.type === 'PAYMENT_FAILED') return { status: 'failed', address: state.address, error: event.error };
      return state;
    case 'failed':
      if (event.type === 'RETRY') return { status: 'processing', address: state.address };
      if (event.type === 'BACK') return { status: 'payment', address: state.address };
      return state;
    case 'paid':
      return state;
  }
}

const fakePay = (address: string) =>
  new Promise<string>((resolve, reject) => setTimeout(() => (address.toLowerCase().includes('fail') ? reject(new Error('Card declined')) : resolve('A-' + Math.floor(Math.random() * 900 + 100))), 800));

export default function App({ pay = fakePay }: { pay?: (address: string) => Promise<string> }) {
  const [state, dispatch] = useReducer(transition, initialState);
  const [address, setAddress] = useState('');

  const charge = (to: string) => {
    pay(to).then(
      orderId => dispatch({ type: 'PAYMENT_SUCCEEDED', orderId }),
      (err: unknown) => dispatch({ type: 'PAYMENT_FAILED', error: err instanceof Error ? err.message : String(err) }),
    );
  };

  switch (state.status) {
    case 'cart':
      return <div><h2>Cart</h2><p>2 items</p><button onClick={() => dispatch({ type: 'CHECKOUT' })}>Checkout</button></div>;
    case 'shipping':
      return (
        <form onSubmit={e => { e.preventDefault(); dispatch({ type: 'SUBMIT_ADDRESS', address }); }}>
          <label>Address <input value={address} onChange={e => setAddress(e.target.value)} /></label>
          <button type="button" onClick={() => dispatch({ type: 'BACK' })}>Back</button>
          <button>Continue</button>
        </form>
      );
    case 'payment':
      return (
        <div>
          <p>Ship to: {state.address}</p>
          <button onClick={() => dispatch({ type: 'BACK' })}>Back</button>
          <button onClick={() => { dispatch({ type: 'PAY' }); charge(state.address); }}>Pay now</button>
        </div>
      );
    case 'processing':
      return <p role="status">Processing payment…</p>;
    case 'failed':
      return (
        <div>
          <p role="alert">Payment failed: {state.error}</p>
          <button onClick={() => { dispatch({ type: 'RETRY' }); charge(state.address); }}>Try again</button>
          <button onClick={() => dispatch({ type: 'BACK' })}>Back</button>
        </div>
      );
    case 'paid':
      return <p>Order {state.orderId} confirmed</p>;
  }
}`,
    tests: [
      t('transition follows the valid path', js`const transition = exported('transition');
const initialState = exported('initialState');
assertEqual(initialState, { status: 'cart' }, 'initialState');
let s = transition(initialState, { type: 'CHECKOUT' });
assertEqual(s, { status: 'shipping', address: '' }, 'CHECKOUT from cart');
s = transition(s, { type: 'SUBMIT_ADDRESS', address: '  12 Main St ' });
assertEqual(s, { status: 'payment', address: '12 Main St' }, 'SUBMIT_ADDRESS (trimmed)');
assertEqual(transition(s, { type: 'BACK' }), { status: 'shipping', address: '12 Main St' }, 'BACK from payment keeps the address');
s = transition(s, { type: 'PAY' });
assertEqual(s, { status: 'processing', address: '12 Main St' }, 'PAY');
const failed = transition(s, { type: 'PAYMENT_FAILED', error: 'Card declined' });
assertEqual(failed, { status: 'failed', address: '12 Main St', error: 'Card declined' }, 'PAYMENT_FAILED');
assertEqual(transition(failed, { type: 'RETRY' }), { status: 'processing', address: '12 Main St' }, 'RETRY');
assertEqual(transition(failed, { type: 'BACK' }), { status: 'payment', address: '12 Main St' }, 'BACK from failed');
assertEqual(transition(s, { type: 'PAYMENT_SUCCEEDED', orderId: 'A-1' }), { status: 'paid', address: '12 Main St', orderId: 'A-1' }, 'PAYMENT_SUCCEEDED');`),
      t('Impossible events change nothing', js`const transition = exported('transition');
const cases = [
  [{ status: 'cart' }, { type: 'PAY' }],
  [{ status: 'cart' }, { type: 'BACK' }],
  [{ status: 'shipping', address: '' }, { type: 'SUBMIT_ADDRESS', address: '   ' }],
  [{ status: 'shipping', address: '' }, { type: 'PAY' }],
  [{ status: 'payment', address: 'x' }, { type: 'PAYMENT_SUCCEEDED', orderId: 'A-1' }],
  [{ status: 'processing', address: 'x' }, { type: 'BACK' }],
  [{ status: 'processing', address: 'x' }, { type: 'PAY' }],
  [{ status: 'paid', address: 'x', orderId: 'A-1' }, { type: 'RETRY' }],
  [{ status: 'paid', address: 'x', orderId: 'A-1' }, { type: 'CHECKOUT' }],
];
for (const [state, event] of cases) {
  assert(transition(state, event) === state, event.type + ' in "' + state.status + '" is not allowed: return the same state object');
}`),
      t('App walks through checkout', js`let d = deferred();
const v = await render(h(appModule().default, { pay: () => d.promise }));
await click(button(v, 'Checkout'));
await typeInto(field(v, 'Address'), '12 Main St');
await pressSubmit(v, 'Continue');
assert(texts(v, 'p').includes('Ship to: 12 Main St'), 'After Continue, got: ' + texts(v, 'p').join(' | '));
await click(button(v, 'Pay now'));
assert(texts(v, '[role="status"]').includes('Processing payment…'), 'Show "Processing payment…"');
assertEqual(all(v, 'button').length, 0, 'No buttons while processing (you can\'t go back or pay twice)');
d.reject(new Error('Card declined'));
await waitFor(() => texts(v, '[role="alert"]').includes('Payment failed: Card declined'), 'Show the failure');
d = deferred();
await click(button(v, 'Try again'));
assert(texts(v, '[role="status"]').includes('Processing payment…'), 'Try again processes again');
d.resolve('A-100');
await waitFor(() => texts(v, 'p').includes('Order A-100 confirmed'), 'Show "Order A-100 confirmed"');`),
    ],
    hints: [
      'Switch on `state.status` first, then check the event: each case lists only the events that state accepts.',
      'Returning `state` itself for an ignored event lets `useReducer` skip the re-render.',
      'Data that only exists in some states (like `orderId`) lives on those union members, so TypeScript won\'t let you read it elsewhere.',
    ],
  }),
  q({
    n: 40, title: 'URL-backed filters', slug: 'url-filters', topic: 'architecture', minutes: 45,
    summary: 'Keep search, sort and page in the URL so the view can be bookmarked and restored.',
    question: 'Keep search, sorting, and pagination state in the URL so the view can be bookmarked and restored.',
    details: [
      'The URL is the source of truth. In the preview use the hash: `#/products?q=lamp&sort=price&page=2` (set it with `location.hash = …` and listen for `hashchange`)',
      'Export `parseFilters(hash)` → `{ q, sort, page }` with defaults `q: \'\'`, `sort: \'name\'`, `page: 1`. An unknown `sort` becomes `name`; a `page` that isn\'t a whole number of at least 1 becomes `1`. Export `toHash(filters)` → `#/products` plus only the non-default values (use `URLSearchParams`)',
      '`App` lists the given products, 5 per page, filtered by name (case-insensitive) and sorted by name or price (lowest first). It has a **Search** field, a **Sort** select (`name` / `price`), **Previous** / **Next** buttons (disabled at the ends) and `<p>` **Page 2 of 5**. Each item is `<li>` **Lamp 4 — $57**',
      'Changing the search or sort goes back to page 1. Opening a URL (or pressing Back) restores the whole view',
    ],
    exportsNote: 'Export `parseFilters` and `toHash` as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

const KINDS = ['Lamp', 'Chair', 'Desk'];
const PRODUCTS = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, name: KINDS[i % 3] + ' ' + (i + 1), price: ((i * 37) % 90) + 10 }));

export default function App() {
  const [q, setQ] = useState('');
  const visible = PRODUCTS.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <label>Search <input value={q} onChange={e => setQ(e.target.value)} /></label>
      <ul>{visible.map(p => <li key={p.id}>{p.name} — {'$' + p.price}</li>)}</ul>
    </div>
  );
}`,
    solution: js`import { useEffect, useState } from 'react';

const KINDS = ['Lamp', 'Chair', 'Desk'];
const PRODUCTS = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, name: KINDS[i % 3] + ' ' + (i + 1), price: ((i * 37) % 90) + 10 }));
const PAGE_SIZE = 5;

export type SortKey = 'name' | 'price';
export type Filters = { q: string; sort: SortKey; page: number };
export const DEFAULT_FILTERS: Filters = { q: '', sort: 'name', page: 1 };

export function parseFilters(hash: string): Filters {
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  const params = new URLSearchParams(query);
  const sort = params.get('sort');
  const page = Number(params.get('page'));
  return {
    q: params.get('q') ?? '',
    sort: sort === 'name' || sort === 'price' ? sort : 'name',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

export function toHash(filters: Filters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.sort !== DEFAULT_FILTERS.sort) params.set('sort', filters.sort);
  if (filters.page !== DEFAULT_FILTERS.page) params.set('page', String(filters.page));
  const query = params.toString();
  return '#/products' + (query ? '?' + query : '');
}

/** Filters live in the URL; state mirrors it so typing stays smooth. */
function useUrlFilters(): [Filters, (patch: Partial<Filters>) => void] {
  const [filters, setFilters] = useState(() => parseFilters(location.hash));
  useEffect(() => {
    const onChange = () => setFilters(parseFilters(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const update = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    location.hash = toHash(next);
  };
  return [filters, update];
}

export default function App() {
  const [filters, update] = useUrlFilters();
  const term = filters.q.trim().toLowerCase();
  const matches = PRODUCTS
    .filter(p => p.name.toLowerCase().includes(term))
    .sort((a, b) => (filters.sort === 'price' ? a.price - b.price : a.name.localeCompare(b.name)));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const shown = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <label>Search <input value={filters.q} onChange={e => update({ q: e.target.value, page: 1 })} /></label>
      <label>
        Sort
        <select value={filters.sort} onChange={e => update({ sort: e.target.value as SortKey, page: 1 })}>
          <option value="name">Name</option>
          <option value="price">Price</option>
        </select>
      </label>
      <ul>{shown.map(p => <li key={p.id}>{p.name} — {'$' + p.price}</li>)}</ul>
      <p>Page {page} of {pages}</p>
      <button disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Previous</button>
      <button disabled={page >= pages} onClick={() => update({ page: page + 1 })}>Next</button>
    </div>
  );
}`,
    tests: [
      t('parseFilters and toHash', js`const parseFilters = exported('parseFilters');
const toHash = exported('toHash');
assertEqual(parseFilters('#/products?q=desk+lamp&sort=price&page=3'), { q: 'desk lamp', sort: 'price', page: 3 }, 'Reads q, sort and page');
assertEqual(parseFilters(''), { q: '', sort: 'name', page: 1 }, 'An empty hash gives the defaults');
assertEqual(parseFilters('#/products?sort=colour&page=-2'), { q: '', sort: 'name', page: 1 }, 'Unknown sort and a negative page fall back to the defaults');
assertEqual(parseFilters('#/products?page=abc').page, 1, 'page=abc becomes 1');
assertEqual(parseFilters('#/products?page=2.5').page, 1, 'page=2.5 becomes 1');
assertEqual(toHash({ q: '', sort: 'name', page: 1 }), '#/products', 'Defaults are left out');
assertEqual(toHash({ q: '', sort: 'name', page: 2 }), '#/products?page=2', 'Only page');
const f = { q: 'desk lamp & more', sort: 'price', page: 2 };
assertEqual(parseFilters(toHash(f)), f, 'toHash then parseFilters gives the same filters back (encode the values)');`),
      t('Opening a URL restores the view', js`try {
  await setHash('#/products?q=lamp&sort=price&page=2');
  const v = await fresh();
  assertEqual(field(v, 'Search').value, 'lamp', 'The Search field shows q from the URL');
  assertEqual(field(v, 'Sort').value, 'price', 'The Sort select shows sort from the URL');
  assert(texts(v, 'p').includes('Page 2 of 2'), '8 lamps make 2 pages, got: ' + texts(v, 'p').join(' | '));
  const items = texts(v, 'li');
  assertEqual(items.length, 3, 'Page 2 shows the last 3 lamps');
  assert(items.every(s => s.startsWith('Lamp')), 'Only lamps, got: ' + items.join(' | '));
  const prices = items.map(s => Number(s.split('$')[1]));
  assert(prices.every((p, i) => i === 0 || prices[i - 1] <= p), 'Sorted by price, lowest first: ' + items.join(' | '));
  await setHash('#/products?q=desk');
  assertEqual(field(v, 'Search').value, 'desk', 'A URL change (like pressing Back) updates the view');
  assert(texts(v, 'li').every(s => s.startsWith('Desk')), 'Only desks now');
} finally { location.hash = ''; }`),
      t('Changing the view updates the URL', js`const parseFilters = exported('parseFilters');
try {
  await setHash('');
  const v = await fresh();
  assert(texts(v, 'p').includes('Page 1 of 5'), '23 products make 5 pages');
  assert(button(v, 'Previous').disabled, 'Previous is disabled on page 1');
  await click(button(v, 'Next'));
  await tick(20);
  assertEqual(parseFilters(location.hash).page, 2, 'Next puts page=2 in the URL (got "' + location.hash + '")');
  assert(texts(v, 'p').includes('Page 2 of 5'), 'and shows page 2');
  await typeInto(field(v, 'Search'), 'chair');
  await tick(20);
  assertEqual(parseFilters(location.hash), { q: 'chair', sort: 'name', page: 1 }, 'Searching puts q in the URL and goes back to page 1 (got "' + location.hash + '")');
  await typeInto(field(v, 'Sort'), 'price');
  await tick(20);
  assertEqual(parseFilters(location.hash).sort, 'price', 'Sorting puts sort in the URL');
  for (let i = 0; i < 3; i++) if (!button(v, 'Next').disabled) await click(button(v, 'Next'));
  assert(button(v, 'Next').disabled, 'Next is disabled on the last page');
} finally { location.hash = ''; }`),
    ],
    hints: [
      'Read the filters from the URL when the component starts, and again on every `hashchange` (that covers Back and Forward).',
      'When the user changes something, update state straight away **and** write `location.hash`: waiting for the event would make the input lag.',
      'In a real app with a router, the same idea uses `useSearchParams` (React Router) or `history.replaceState` for typing so each key press isn\'t a history entry.',
    ],
  }),
  q({
    n: 41, title: 'Error boundary with recovery', slug: 'error-boundary', topic: 'reliability', minutes: 35,
    summary: 'Catch rendering errors, show a fallback and let the user try again.',
    question: 'Build an error boundary that catches rendering errors and displays a recovery option.',
    details: [
      'Export the class `ErrorBoundary` with props `children`, `fallback(error, reset)` (a function returning what to show), `onError?(error, info)` and `resetKeys?` (an array)',
      'When a child throws while rendering, show `fallback(error, reset)` instead of the children and call `onError` with the error and React\'s `info` (`componentStack`). Content outside the boundary keeps working',
      '`reset()` clears the error and renders the children again (fresh). The boundary also resets by itself when any value in `resetKeys` changes',
      '`App` has a counter that throws **The counter crashed at 3** when it reaches 3 (button **Add one**, `<p>` **Count: 0**). Its fallback is `<div role="alert">` with **Something went wrong: …** and a **Try again** button',
    ],
    exportsNote: 'Export `ErrorBoundary` as well as `App`.',
    starter: js`import { Component, ErrorInfo, ReactNode, useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);
  if (count === 3) throw new Error('The counter crashed at 3');
  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Add one</button>
    </div>
  );
}

export default function App() {
  return <Counter />;
}`,
    solution: js`import { Component, ErrorInfo, ReactNode, useState } from 'react';

type ErrorBoundaryProps = {
  children: ReactNode;
  fallback: (error: Error, reset: () => void) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  resetKeys?: unknown[];
};
type ErrorBoundaryState = { error: Error | null };

const changed = (a: unknown[] = [], b: unknown[] = []) => a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.error && changed(prev.resetKeys, this.props.resetKeys)) this.reset();
  }

  reset = () => this.setState({ error: null });

  render() {
    return this.state.error ? this.props.fallback(this.state.error, this.reset) : this.props.children;
  }
}

function Counter() {
  const [count, setCount] = useState(0);
  if (count === 3) throw new Error('The counter crashed at 3');
  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Add one</button>
    </div>
  );
}

export default function App() {
  return (
    <div>
      <h2>Counter</h2>
      <ErrorBoundary
        fallback={(error, reset) => (
          <div role="alert">
            <p>Something went wrong: {error.message}</p>
            <button onClick={reset}>Try again</button>
          </div>
        )}
        onError={(error, info) => console.warn('Logged:', error.message, info.componentStack)}
      >
        <Counter />
      </ErrorBoundary>
    </div>
  );
}`,
    tests: [
      t('Catches a render error and shows the fallback', QUIET + js`
const ErrorBoundary = exported('ErrorBoundary');
await quiet(async () => {
  function Bomb() { throw new Error('Kaboom'); }
  const caught = [];
  const v = await render(h('div', null,
    h('p', { className: 'outside' }, 'Still here'),
    h(ErrorBoundary, { fallback: e => h('p', { className: 'fallback' }, 'Oops: ' + e.message), onError: (e, info) => caught.push([e.message, typeof (info && info.componentStack)]) }, h(Bomb))));
  assert(v.querySelector('.fallback'), 'The fallback should show when a child throws');
  assertEqual(txt(v.querySelector('.fallback')), 'Oops: Kaboom', 'fallback(error, reset) gets the error');
  assertEqual(txt(v.querySelector('.outside')), 'Still here', 'Content outside the boundary keeps working');
  assertEqual(caught, [['Kaboom', 'string']], 'onError gets the error and info (with componentStack)');
});`),
      t('reset renders the children again', QUIET + js`
const ErrorBoundary = exported('ErrorBoundary');
await quiet(async () => {
  let broken = true;
  function Flaky() { if (broken) throw new Error('Not yet'); return h('p', { className: 'ok' }, 'Working'); }
  const v = await render(h(ErrorBoundary, { fallback: (e, reset) => h('button', { onClick: reset }, 'Retry') }, h(Flaky)));
  assert(hasButton(v, 'Retry'), 'Fallback with a Retry button');
  broken = false;
  await click(button(v, 'Retry'));
  assert(v.querySelector('.ok'), 'After reset(), the children render again');
});`),
      t('resetKeys reset the boundary', QUIET + js`
const ErrorBoundary = exported('ErrorBoundary');
await quiet(async () => {
  let setKey;
  function Child({ k }) { if (k === 1) throw new Error('Bad key'); return h('p', { className: 'ok' }, 'Key ' + k); }
  function Parent() {
    const [k, sk] = React.useState(0);
    setKey = sk;
    return h(ErrorBoundary, { resetKeys: [k], fallback: () => h('p', { className: 'fallback' }, 'Failed') }, h(Child, { k }));
  }
  const v = await render(h(Parent));
  await act(() => setKey(1));
  assert(v.querySelector('.fallback'), 'Key 1 throws: fallback');
  await act(() => setKey(2));
  await tick();
  assertEqual(v.querySelector('.ok') && txt(v.querySelector('.ok')), 'Key 2', 'When a resetKeys value changes, the boundary resets by itself');
});`),
      t('App recovers from the crash', QUIET + js`
await quiet(async () => {
  const v = await fresh();
  for (let i = 0; i < 3; i++) await click(button(v, 'Add one'));
  const alert = one(v, '[role="alert"]', 'the role="alert" fallback');
  assert(txt(alert).includes('Something went wrong: The counter crashed at 3'), 'Fallback text, got: ' + txt(alert));
  assert(txt(v).includes('Counter'), 'The heading outside the boundary still shows');
  await click(button(v, 'Try again'));
  assert(texts(v, 'p').includes('Count: 0'), 'Try again shows a fresh counter at 0');
});`),
    ],
    hints: [
      'Error boundaries must be class components: `static getDerivedStateFromError(error)` returns the new state, `componentDidCatch(error, info)` is for logging.',
      'Clearing the error re-renders the children from scratch, so their state starts over.',
      'Compare the old and new `resetKeys` in `componentDidUpdate`. Boundaries don\'t catch errors in event handlers or async code: handle those with try/catch.',
    ],
  }),
  q({
    n: 42, title: 'Suspense data view', slug: 'suspense-view', topic: 'reliability', minutes: 35,
    summary: 'Load a chart component on demand with a useful fallback and a retry when loading fails.',
    question: 'Create a view that uses Suspense for a lazy-loaded component and provides a useful fallback.',
    details: [
      '`App({ loadChart })` takes the loader as a prop, defaulting to `() => import(\'./SalesChart\')`. The chart code loads only after **Show chart** is clicked (the button then reads **Hide chart**)',
      'While it loads, show `<div role="status" aria-live="polite">` **Loading chart…** (a skeleton is a nice touch)',
      'If loading fails, show `<p role="alert">` **Could not load the chart.** with a **Retry** button that calls the loader again (React caches a failed `lazy` component: make a new one for each attempt)',
    ],
    fileNote: 'Write your code in **App.tsx**; **SalesChart.tsx** is the component to load (you don\'t need to change it). Keep `export default function App()`: the tests render it with their own `loadChart`.',
    files: [
      { name: 'SalesChart.tsx', starter: js`const DATA = [
  { month: 'Jan', sales: 12 },
  { month: 'Feb', sales: 18 },
  { month: 'Mar', sales: 9 },
  { month: 'Apr', sales: 22 },
];

export default function SalesChart() {
  const max = Math.max(...DATA.map(d => d.sales));
  return (
    <figure>
      <h2>Sales chart</h2>
      {DATA.map(d => (
        <div key={d.month} className="bar-row">
          <span>{d.month}</span>
          <span className="bar" style={{ width: (d.sales / max) * 200 + 'px' }} />
          <span>{d.sales}</span>
        </div>
      ))}
    </figure>
  );
}` },
    ],
    starter: js`import { Component, ComponentType, lazy, ReactNode, Suspense, useMemo, useState } from 'react';
import SalesChart from './SalesChart';

export default function App() {
  const [show, setShow] = useState(false);
  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide chart' : 'Show chart'}</button>
      {show && <SalesChart />}
    </div>
  );
}`,
    solution: js`import { Component, ComponentType, lazy, ReactNode, Suspense, useMemo, useState } from 'react';

type Loader = () => Promise<{ default: ComponentType }>;

class LoadBoundary extends Component<{ onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div>
        <p role="alert">Could not load the chart.</p>
        <button onClick={this.props.onRetry}>Retry</button>
      </div>
    );
  }
}

function ChartSkeleton() {
  return (
    <div role="status" aria-live="polite" className="skeleton">
      Loading chart…
    </div>
  );
}

export default function App({ loadChart = () => import('./SalesChart') }: { loadChart?: Loader }) {
  const [show, setShow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A new lazy component per attempt: React remembers a failed one.
  const Chart = useMemo(() => lazy(loadChart), [loadChart, attempt]);

  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide chart' : 'Show chart'}</button>
      {show && (
        <LoadBoundary key={attempt} onRetry={() => setAttempt(a => a + 1)}>
          <Suspense fallback={<ChartSkeleton />}>
            <Chart />
          </Suspense>
        </LoadBoundary>
      )}
    </div>
  );
}`,
    tests: [
      t('Loads on demand with a fallback', js`const d = deferred();
let calls = 0;
const v = await render(h(appModule().default, { loadChart: () => { calls++; return d.promise; } }));
await tick(20);
assertEqual(calls, 0, 'The chart code should not load until Show chart is clicked');
await click(button(v, 'Show chart'));
assertEqual(calls, 1, 'Clicking Show chart loads it');
const status = one(v, '[role="status"]', 'a role="status" fallback');
assertEqual(txt(status), 'Loading chart…', 'Fallback text');
assertEqual(status.getAttribute('aria-live'), 'polite', 'aria-live="polite" on the fallback');
assert(hasButton(v, 'Hide chart'), 'The button now reads Hide chart');
d.resolve({ default: () => h('h2', null, 'Fake chart') });
await waitFor(() => texts(v, 'h2').includes('Fake chart'), 'The chart shows once loaded');
assertEqual(v.querySelector('[role="status"]'), null, 'The fallback is gone');`),
      t('A failed load can be retried', js`const realError = console.error;
console.error = () => {};
try {
  let calls = 0;
  const loader = () => { calls++; return calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve({ default: () => h('h2', null, 'Fake chart') }); };
  const v = await render(h(appModule().default, { loadChart: loader }));
  await click(button(v, 'Show chart'));
  await waitFor(() => texts(v, '[role="alert"]').includes('Could not load the chart.'), 'A failed load shows "Could not load the chart."');
  await click(button(v, 'Retry'));
  await waitFor(() => texts(v, 'h2').includes('Fake chart'), 'Retry loads the chart again (make a new lazy component for each attempt)');
  assertEqual(calls, 2, 'The loader was called again');
} finally { console.error = realError; }`),
      t('The real chart loads', js`const v = await fresh();
await click(button(v, 'Show chart'));
await waitFor(() => texts(v, 'h2').includes('Sales chart'), 'The default loader loads SalesChart.tsx');`),
    ],
    hints: [
      '`lazy(loader)` turns a function returning `import()` into a component; render it inside `<Suspense fallback={…}>`.',
      'An error boundary around the Suspense catches a failed load. Giving it `key={attempt}` resets it on retry.',
      'Create the lazy component with `useMemo` (or outside the component), never directly in render: a new one each render would load forever.',
    ],
  }),
  q({
    n: 43, title: 'Hydration-safe component', slug: 'hydration-safe', topic: 'rendering', minutes: 40,
    summary: 'Render the same thing on the server and the first client render, then use browser-only data.',
    question: 'Build a component that renders consistently on the server and client when using browser-only data.',
    details: [
      'A server has no `window`, so the HTML it sends can\'t contain the screen width. During hydration React expects the client\'s first render to match that HTML exactly',
      'Export `useHydrated(): boolean`: `false` on the server and during hydration, `true` after. Export `ScreenWidth`: `<p className="screen-width">` containing only **unknown** on the server/first render, then the width such as **1280px**, updating on `resize`. The tests hydrate it into this server HTML: `<p class="screen-width">unknown</p>`',
      'Export `ClientOnly({ children, fallback })`: renders `fallback` on the server and during hydration, then `children`',
      '`App` shows `ScreenWidth` and, inside `ClientOnly` (fallback **Detecting your time zone…**), **Your time zone: …** from `Intl.DateTimeFormat().resolvedOptions().timeZone`',
    ],
    exportsNote: 'Export `useHydrated`, `ScreenWidth` and `ClientOnly` as well as `App`.',
    starter: js`import { ReactNode, useEffect, useState, useSyncExternalStore } from 'react';

export function ScreenWidth() {
  return <p className="screen-width">{window.innerWidth + 'px'}</p>;
}

export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return <>{typeof window === 'undefined' ? fallback : children}</>;
}

export default function App() {
  return <ScreenWidth />;
}`,
    solution: js`import { ReactNode, useSyncExternalStore } from 'react';

const noSubscribe = () => () => {};

/** false on the server and while hydrating, true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

export function ScreenWidth() {
  // The third function is the server snapshot: React also uses it for the hydration render.
  const width = useSyncExternalStore(subscribeResize, () => window.innerWidth, () => null);
  return <p className="screen-width">{width === null ? 'unknown' : width + 'px'}</p>;
}

export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return <>{useHydrated() ? children : fallback}</>;
}

export default function App() {
  return (
    <div>
      <ScreenWidth />
      <ClientOnly fallback={<p>Detecting your time zone…</p>}>
        <p>Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
      </ClientOnly>
    </div>
  );
}`,
    tests: [
      t('ScreenWidth hydrates without a mismatch', js`const ScreenWidth = component('ScreenWidth');
const el = document.createElement('div');
el.style.cssText = 'position:absolute;left:-10000px;top:0';
el.innerHTML = '<p class="screen-width">unknown</p>';
document.body.appendChild(el);
const problems = [];
const realError = console.error;
console.error = (...a) => { const s = a.map(String).join(' '); if (/match|hydrat/i.test(s)) problems.push(s.slice(0, 160)); };
let root;
try {
  root = ReactDOM.hydrateRoot(el, h(ScreenWidth), { onRecoverableError: e => problems.push(String((e && e.message) || e).slice(0, 160)) });
  await waitFor(() => txt(el) === window.innerWidth + 'px', 'After hydrating, ScreenWidth should show the width: expected "' + window.innerWidth + 'px", got "' + txt(el) + '"');
  assertEqual(problems, [], 'Hydration should not report a mismatch: the first client render must match the server HTML <p class="screen-width">unknown</p>');
  const real = Object.getOwnPropertyDescriptor(window, 'innerWidth');
  try {
    Object.defineProperty(window, 'innerWidth', { value: 640, configurable: true });
    window.dispatchEvent(new Event('resize'));
    await waitFor(() => txt(el) === '640px', 'After a resize to 640px, show "640px" (got "' + txt(el) + '")');
  } finally { if (real) Object.defineProperty(window, 'innerWidth', real); else delete window.innerWidth; }
} finally { console.error = realError; if (root) root.unmount(); el.remove(); }`),
      t('ClientOnly hydrates the fallback, then the children', js`const ClientOnly = component('ClientOnly');
const el = document.createElement('div');
el.style.cssText = 'position:absolute;left:-10000px;top:0';
el.innerHTML = '<p>Loading map…</p>';
document.body.appendChild(el);
const problems = [];
const realError = console.error;
console.error = (...a) => { const s = a.map(String).join(' '); if (/match|hydrat/i.test(s)) problems.push(s.slice(0, 160)); };
let root;
try {
  root = ReactDOM.hydrateRoot(el, h(ClientOnly, { fallback: h('p', null, 'Loading map…') }, h('p', { className: 'map' }, 'Map')), { onRecoverableError: e => problems.push(String((e && e.message) || e).slice(0, 160)) });
  await waitFor(() => el.querySelector('.map'), 'After hydrating, ClientOnly should render its children');
  assertEqual(problems, [], 'Hydration should not report a mismatch: render the fallback first');
} finally { console.error = realError; if (root) root.unmount(); el.remove(); }`),
      t('useHydrated and App work in the browser', js`const useHydrated = exported('useHydrated');
const r = await renderHook(() => useHydrated());
await tick();
assertEqual(r.result.current, true, 'In a normal client render (no hydration) useHydrated() ends up true');
unmount();
const v = await fresh();
await waitFor(() => txt(v).includes('Your time zone:'), 'App shows the time zone');
assert(texts(v, 'p.screen-width').some(s => /^\d+px$/.test(s)), 'App shows the screen width');`),
    ],
    hints: [
      '`useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)`: React uses `getServerSnapshot` on the server **and** for the hydration render, then switches to `getSnapshot`.',
      'The classic alternative: `const [mounted, setMounted] = useState(false); useEffect(() => setMounted(true), []);` (effects never run on the server).',
      'Reading `window`, `localStorage`, `Date.now()` or `Math.random()` during render is what causes hydration mismatches.',
    ],
  }),
  q({
    n: 44, title: 'Strict Mode-safe subscription', slug: 'strict-mode-effect', topic: 'rendering', minutes: 30,
    summary: 'A chat subscription that stays correct when React runs setup and cleanup twice.',
    question: 'Implement a subscription effect that remains correct when React runs setup and cleanup more than once in development.',
    details: [
      'In development, `<StrictMode>` mounts each component, runs its effects, **cleans them up**, and runs them again. A correct effect undoes its own setup, so the second run leaves exactly one connection',
      'Export `ChatRoom({ roomId, server })` (`server` defaults to `chatServer` from **chat-server.tsx**). Connect with `server.connect(roomId, onMessage)` and disconnect in the cleanup. Show `<p>` **Connected to #general** and each message as an `<li>`',
      'Each message appears **once**, earlier messages stay, and changing `roomId` leaves only the new room\'s connection and starts with an empty list. After unmount there are no connections',
      'Don\'t "fix" the double run with a ref that skips the second setup: that leaves you with no connection at all. `App` renders inside `<StrictMode>` with a **Room** select and a **Message** form',
    ],
    exportsNote: 'Export `ChatRoom` as well as `App`.',
    fileNote: 'Write your code in **App.tsx**; **chat-server.tsx** is a fake chat server (you don\'t need to change it). Keep `export default function App()`. Export `ChatRoom`: the tests render it inside `<StrictMode>` with their own server.',
    files: [
      { name: 'chat-server.tsx', starter: js`export type Message = { id: number; text: string };
type Listener = (message: Message) => void;

/** A fake chat server. Each connect() adds one connection until its disconnect() is called. */
export function createChatServer() {
  const rooms = new Map<string, Set<Listener>>();
  let nextId = 1;
  return {
    connect(roomId: string, onMessage: Listener) {
      const listeners = rooms.get(roomId) ?? new Set<Listener>();
      rooms.set(roomId, listeners);
      const listener: Listener = m => onMessage(m);
      listeners.add(listener);
      return { disconnect: () => { listeners.delete(listener); } };
    },
    send(roomId: string, text: string) {
      const message = { id: nextId++, text };
      rooms.get(roomId)?.forEach(fn => fn(message));
    },
    /** One entry per open connection, e.g. ['general']. */
    activeConnections(): string[] {
      const out: string[] = [];
      rooms.forEach((listeners, room) => listeners.forEach(() => out.push(room)));
      return out;
    },
  };
}

export type ChatServer = ReturnType<typeof createChatServer>;
export const chatServer = createChatServer();` },
    ],
    starter: js`import { StrictMode, useEffect, useRef, useState } from 'react';
import { chatServer } from './chat-server';
import type { ChatServer, Message } from './chat-server';

export function ChatRoom({ roomId, server = chatServer }: { roomId: string; server?: ChatServer }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const connected = useRef(false);
  useEffect(() => {
    if (connected.current) return; // stop the effect running twice
    connected.current = true;
    server.connect(roomId, m => setMessages([...messages, m]));
  }, [roomId]);
  return (
    <div>
      <p>Connected to #{roomId}</p>
      <ul>{messages.map(m => <li key={m.id}>{m.text}</li>)}</ul>
    </div>
  );
}

export default function App() {
  return (
    <StrictMode>
      <ChatRoom roomId="general" />
    </StrictMode>
  );
}`,
    solution: js`import { StrictMode, useEffect, useState } from 'react';
import { chatServer } from './chat-server';
import type { ChatServer, Message } from './chat-server';

export function ChatRoom({ roomId, server = chatServer }: { roomId: string; server?: ChatServer }) {
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    setMessages([]); // a new room starts empty
    const connection = server.connect(roomId, m => setMessages(list => [...list, m]));
    return () => connection.disconnect(); // undo the setup: Strict Mode's extra run stays balanced
  }, [roomId, server]);

  return (
    <div>
      <p>Connected to #{roomId}</p>
      <ul>{messages.map(m => <li key={m.id}>{m.text}</li>)}</ul>
    </div>
  );
}

export default function App() {
  const [room, setRoom] = useState('general');
  const [text, setText] = useState('');
  return (
    <StrictMode>
      <label>
        Room
        <select value={room} onChange={e => setRoom(e.target.value)}>
          <option value="general">general</option>
          <option value="music">music</option>
          <option value="travel">travel</option>
        </select>
      </label>
      <ChatRoom roomId={room} />
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) chatServer.send(room, text.trim()); setText(''); }}>
        <label>Message <input value={text} onChange={e => setText(e.target.value)} /></label>
        <button>Send</button>
      </form>
    </StrictMode>
  );
}`,
    tests: [
      t('One connection under Strict Mode, each message once', js`const createChatServer = fromFile('chat-server', 'createChatServer');
const ChatRoom = component('ChatRoom');
const server = createChatServer();
const v = await render(h(React.StrictMode, null, h(ChatRoom, { roomId: 'general', server })));
await tick();
assert(texts(v, 'p').includes('Connected to #general'), 'Show "Connected to #general"');
assertEqual(server.activeConnections(), ['general'], 'Under Strict Mode there should be exactly one open connection (got ' + server.activeConnections().length + ')');
await act(() => server.send('general', 'Hi'));
await act(() => server.send('general', 'Anyone here?'));
assertEqual(texts(v, 'li'), ['Hi', 'Anyone here?'], 'Each message once, and earlier messages stay (use a functional update)');
unmount();
assertEqual(server.activeConnections(), [], 'No connection should stay open after unmount');`),
      t('Changing rooms switches the connection', js`const createChatServer = fromFile('chat-server', 'createChatServer');
const ChatRoom = component('ChatRoom');
const server = createChatServer();
let setRoom;
function Parent() { const [room, sr] = React.useState('general'); setRoom = sr; return h(ChatRoom, { roomId: room, server }); }
const v = await render(h(React.StrictMode, null, h(Parent)));
await act(() => server.send('general', 'Old news'));
await act(() => setRoom('music'));
await tick();
assertEqual(server.activeConnections(), ['music'], 'Only the new room should be connected');
assertEqual(texts(v, 'li'), [], 'A new room starts with an empty list');
await act(() => server.send('general', 'Not for you'));
await act(() => server.send('music', 'Play it loud'));
assertEqual(texts(v, 'li'), ['Play it loud'], 'Only messages from the current room');`),
      t('App sends messages', js`const v = await fresh();
await typeInto(field(v, 'Message'), 'Hello there');
await pressSubmit(v, 'Send');
assert(texts(v, 'li').includes('Hello there'), 'The sent message appears once, got: ' + texts(v, 'li').join(' | '));
assertEqual(texts(v, 'li').filter(s => s === 'Hello there').length, 1, 'Only once');`),
    ],
    hints: [
      'Return the disconnect from the effect: `return () => connection.disconnect();`. Then setup → cleanup → setup leaves one connection.',
      'Use `setMessages(list => [...list, m])`: the callback runs later, so `messages` from the render would be stale.',
      'List every value the effect uses (`roomId`, `server`) as a dependency. Strict Mode\'s double run only happens in development; it exists to surface missing cleanups.',
    ],
  }),
  q({
    n: 45, title: 'Component interaction tests', slug: 'test-login-form', topic: 'testing', minutes: 45,
    summary: 'Write tests for a login form\'s validation, submission and error states.',
    question: 'Test a form\'s validation, submission, and error states through user interactions.',
    details: [
      'The `LoginForm({ onSubmit })` in App.tsx has **Email** and **Password** fields and a **Log in** button. An email without `@` shows `<p role="alert">` **Enter a valid email**; a password under 8 characters shows **Password must be at least 8 characters**. In both cases `onSubmit` is not called',
      'A valid form calls `onSubmit({ email, password })` with the email trimmed; while it runs the button reads **Logging in…** (disabled). Success shows `<p role="status">` **Welcome back!**; a rejection shows **Login failed: <message>**',
      'In **login-form-tests.tsx**, export `tests`: at least **4** tests. Each gets the component as its argument (`run: async LoginForm => { … }`), renders it, and interacts like a user. Use `mockFn` and `deferred` instead of a real server',
      'Your tests must all pass for the real form, and each broken copy (one that accepts a bad email, one that accepts a short password, one that sends the wrong values, one that hides server errors) must fail at least one of them',
    ],
    fileNote: testerNote('login-form-tests'),
    files: [
      { name: 'test-utils.tsx', starter: TEST_UTILS },
      { name: 'login-form-tests.tsx', starter: js`import { click, deferred, expect, mockFn, render, typeInto, waitFor } from './test-utils';
import type { TestCase } from './test-utils';
import type { LoginFormProps, LoginValues } from './App';

export const tests: TestCase<LoginFormProps>[] = [
  {
    name: 'shows an error for an invalid email',
    run: async LoginForm => {
      const onSubmit = mockFn(async (_values: LoginValues) => {});
      const screen = render(<LoginForm onSubmit={onSubmit} />);
      await typeInto(screen.getByLabelText('Email'), 'not-an-email');
      await typeInto(screen.getByLabelText('Password'), 'long enough');
      await click(screen.getByRole('button', 'Log in'));
      expect(screen.getByRole('alert').textContent).toBe('Enter a valid email');
      expect(onSubmit.calls.length).toBe(0);
    },
  },
  // TODO: a short password, a successful login (values, "Logging in…", "Welcome back!"), a failed login
];`, solution: js`import { click, deferred, expect, mockFn, render, typeInto, waitFor } from './test-utils';
import type { Screen, TestCase } from './test-utils';
import type { LoginFormProps, LoginValues } from './App';

const fill = async (screen: Screen, email: string, password: string) => {
  await typeInto(screen.getByLabelText('Email'), email);
  await typeInto(screen.getByLabelText('Password'), password);
};

export const tests: TestCase<LoginFormProps>[] = [
  {
    name: 'shows an error for an invalid email',
    run: async LoginForm => {
      const onSubmit = mockFn(async (_values: LoginValues) => {});
      const screen = render(<LoginForm onSubmit={onSubmit} />);
      await fill(screen, 'not-an-email', 'long enough');
      await click(screen.getByRole('button', 'Log in'));
      expect(screen.getByRole('alert').textContent).toBe('Enter a valid email');
      expect(onSubmit.calls.length).toBe(0);
    },
  },
  {
    name: 'shows an error for a short password',
    run: async LoginForm => {
      const onSubmit = mockFn(async (_values: LoginValues) => {});
      const screen = render(<LoginForm onSubmit={onSubmit} />);
      await fill(screen, 'ana@example.com', 'short');
      await click(screen.getByRole('button', 'Log in'));
      expect(screen.getByRole('alert').textContent).toBe('Password must be at least 8 characters');
      expect(onSubmit.calls.length).toBe(0);
    },
  },
  {
    name: 'sends trimmed values, shows progress, then welcomes the user',
    run: async LoginForm => {
      const pending = deferred<void>();
      const onSubmit = mockFn((_values: LoginValues) => pending.promise);
      const screen = render(<LoginForm onSubmit={onSubmit} />);
      await fill(screen, '  ana@example.com ', 'correct horse');
      await click(screen.getByRole('button', 'Log in'));
      expect(onSubmit.calls).toEqual([[{ email: 'ana@example.com', password: 'correct horse' }]]);
      expect((screen.getByRole('button', 'Logging in…') as HTMLButtonElement).disabled).toBe(true);
      pending.resolve();
      await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Welcome back!'));
    },
  },
  {
    name: 'shows the server error when login fails',
    run: async LoginForm => {
      const onSubmit = mockFn(async (_values: LoginValues) => { throw new Error('Wrong password'); });
      const screen = render(<LoginForm onSubmit={onSubmit} />);
      await fill(screen, 'ana@example.com', 'correct horse');
      await click(screen.getByRole('button', 'Log in'));
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Login failed: Wrong password'));
      expect(screen.getByRole('button', 'Log in')).toBeTruthy();
    },
  },
];` },
    ],
    starter: testerApp(
      "import type { FormEvent } from 'react';",
      js`export type LoginValues = { email: string; password: string };
export type LoginFormProps = { onSubmit: (values: LoginValues) => Promise<void> };

export function LoginForm({ onSubmit }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed.includes('@')) return setError('Enter a valid email');
    if (password.length < 8) return setError('Password must be at least 8 characters');
    setError(null);
    setStatus('sending');
    try {
      await onSubmit({ email: trimmed, password });
      setStatus('done');
    } catch (err) {
      setStatus('idle');
      setError('Login failed: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  if (status === 'done') return <p role="status">Welcome back!</p>;
  return (
    <form onSubmit={submit} noValidate>
      <label>Email <input value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Password <input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={status === 'sending'}>{status === 'sending' ? 'Logging in…' : 'Log in'}</button>
    </form>
  );
}`,
      'login-form-tests', 'LoginForm',
      `<LoginForm onSubmit={async values => { await new Promise(r => setTimeout(r, 500)); if (values.password === 'wrong password') throw new Error('Wrong email or password'); }} />`),
    solution: '',
    tests: [
      t('Your tests pass against the working form', SUITE + PASS_ALL + js`
await passAll('login-form-tests', 4, exported('LoginForm'));`),
      t('Your tests catch a form that accepts a bad email', SUITE + CATCHES + LOGIN_BROKEN + js`
await catchesBug('login-form-tests', 4, makeLoginForm('email'), 'accepts an email without @');`),
      t('Your tests catch a form that accepts a short password', SUITE + CATCHES + LOGIN_BROKEN + js`
await catchesBug('login-form-tests', 4, makeLoginForm('password'), 'accepts a password under 8 characters');`),
      t('Your tests catch a form that sends the wrong values', SUITE + CATCHES + LOGIN_BROKEN + js`
await catchesBug('login-form-tests', 4, makeLoginForm('values'), 'calls onSubmit without the password');`),
      t('Your tests catch a form that hides server errors', SUITE + CATCHES + LOGIN_BROKEN + js`
await catchesBug('login-form-tests', 4, makeLoginForm('server'), 'shows nothing when onSubmit rejects');`),
    ],
    hints: [
      'Test like a user: find fields by their label and buttons by their name, type, click, then check what is on the screen.',
      'A `deferred()` promise lets you check the "Logging in…" state before you resolve it.',
      'After an async step, wrap the check in `await waitFor(() => expect(...))`. A good test fails for exactly one reason: give each behaviour its own test.',
    ],
  }),
  q({
    n: 46, title: 'Async UI tests', slug: 'test-async-ui', topic: 'testing', minutes: 45,
    summary: 'Test loading, success, failure and retry without real network calls.',
    question: 'Test loading, successful results, failed requests, and retry behavior without relying on real network calls.',
    details: [
      'The `UserProfile({ userId, loadUser })` in App.tsx calls `loadUser(userId)` (a function that returns a promise of `{ name, email }`) and shows `<p role="status">` **Loading user…**, then the name in an `<h2>` and the email in a `<p>`',
      'If the promise rejects it shows `<p role="alert">` **Could not load user.** and a **Try again** button that calls `loadUser` again. When `userId` changes it loads the new user',
      'In **user-profile-tests.tsx**, export at least **4** tests that pass a fake `loadUser` (`mockFn`, `deferred`, `Promise.reject`). Use `screen.rerender(…)` to change `userId`',
      'They must pass for the real component and catch broken copies that skip the loading message, never show the error, have a Try again button that does nothing, or ignore a new `userId`',
    ],
    fileNote: testerNote('user-profile-tests'),
    files: [
      { name: 'test-utils.tsx', starter: TEST_UTILS },
      { name: 'user-profile-tests.tsx', starter: js`import { click, deferred, expect, mockFn, render, waitFor } from './test-utils';
import type { TestCase } from './test-utils';
import type { User, UserProfileProps } from './App';

const ana: User = { name: 'Ana', email: 'ana@example.com' };

export const tests: TestCase<UserProfileProps>[] = [
  {
    name: 'shows a loading message first',
    run: async UserProfile => {
      const pending = deferred<User>();
      const loadUser = mockFn((_id: number) => pending.promise);
      const screen = render(<UserProfile userId={1} loadUser={loadUser} />);
      expect(screen.getByRole('status').textContent).toBe('Loading user…');
      pending.resolve(ana);
    },
  },
  // TODO: the user appears, an error shows, Try again works, a new userId loads the new user
];`, solution: js`import { click, deferred, expect, mockFn, render, waitFor } from './test-utils';
import type { TestCase } from './test-utils';
import type { User, UserProfileProps } from './App';

const ana: User = { name: 'Ana', email: 'ana@example.com' };
const ben: User = { name: 'Ben', email: 'ben@example.com' };

export const tests: TestCase<UserProfileProps>[] = [
  {
    name: 'shows a loading message, then the user',
    run: async UserProfile => {
      const pending = deferred<User>();
      const loadUser = mockFn((_id: number) => pending.promise);
      const screen = render(<UserProfile userId={1} loadUser={loadUser} />);
      expect(screen.getByRole('status').textContent).toBe('Loading user…');
      expect(loadUser.calls).toEqual([[1]]);
      pending.resolve(ana);
      await waitFor(() => screen.getByRole('heading', 'Ana'));
      expect(screen.getByText('ana@example.com')).toBeTruthy();
      expect(screen.queryByRole('status')).toBeNull();
    },
  },
  {
    name: 'shows an error when loading fails',
    run: async UserProfile => {
      const loadUser = mockFn((_id: number): Promise<User> => Promise.reject(new Error('offline')));
      const screen = render(<UserProfile userId={1} loadUser={loadUser} />);
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Could not load user.'));
      expect(screen.queryByRole('status')).toBeNull();
    },
  },
  {
    name: 'Try again loads the user after a failure',
    run: async UserProfile => {
      let attempt = 0;
      const loadUser = mockFn((_id: number): Promise<User> => (++attempt === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(ana)));
      const screen = render(<UserProfile userId={1} loadUser={loadUser} />);
      await waitFor(() => screen.getByRole('button', 'Try again'));
      await click(screen.getByRole('button', 'Try again'));
      await waitFor(() => screen.getByRole('heading', 'Ana'));
      expect(loadUser.calls.length).toBe(2);
    },
  },
  {
    name: 'loads the new user when userId changes',
    run: async UserProfile => {
      const loadUser = mockFn((id: number) => Promise.resolve(id === 1 ? ana : ben));
      const screen = render(<UserProfile userId={1} loadUser={loadUser} />);
      await waitFor(() => screen.getByRole('heading', 'Ana'));
      screen.rerender(<UserProfile userId={2} loadUser={loadUser} />);
      await waitFor(() => screen.getByRole('heading', 'Ben'));
      expect(loadUser.calls).toEqual([[1], [2]]);
    },
  },
];` },
    ],
    starter: testerApp(
      "import { useEffect } from 'react';",
      js`export type User = { name: string; email: string };
export type UserProfileProps = { userId: number; loadUser: (id: number) => Promise<User> };

type State = { status: 'loading' } | { status: 'ready'; user: User } | { status: 'error' };

export function UserProfile({ userId, loadUser }: UserProfileProps) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    loadUser(userId).then(
      user => { if (active) setState({ status: 'ready', user }); },
      () => { if (active) setState({ status: 'error' }); },
    );
    return () => { active = false; };
  }, [userId, loadUser, attempt]);

  if (state.status === 'loading') return <p role="status">Loading user…</p>;
  if (state.status === 'error') {
    return (
      <div>
        <p role="alert">Could not load user.</p>
        <button onClick={() => setAttempt(a => a + 1)}>Try again</button>
      </div>
    );
  }
  return (
    <div>
      <h2>{state.user.name}</h2>
      <p>{state.user.email}</p>
    </div>
  );
}

const DEMO_USERS: Record<number, User> = { 1: { name: 'Ana', email: 'ana@example.com' }, 2: { name: 'Ben', email: 'ben@example.com' } };
const demoLoad = (id: number) => new Promise<User>((resolve, reject) => setTimeout(() => (Math.random() < 0.3 ? reject(new Error('Network error')) : resolve(DEMO_USERS[id])), 600));`,
      'user-profile-tests', 'UserProfile',
      `<UserProfile userId={1} loadUser={demoLoad} />`),
    solution: '',
    tests: [
      t('Your tests pass against the working component', SUITE + PASS_ALL + js`
await passAll('user-profile-tests', 4, exported('UserProfile'));`),
      t('Your tests catch a component with no loading message', SUITE + CATCHES + PROFILE_BROKEN + js`
await catchesBug('user-profile-tests', 4, makeProfile('loading'), 'shows nothing while loading');`),
      t('Your tests catch a component that never shows the error', SUITE + CATCHES + PROFILE_BROKEN + js`
await catchesBug('user-profile-tests', 4, makeProfile('error'), 'stays on "Loading user…" when the request fails');`),
      t('Your tests catch a Try again button that does nothing', SUITE + CATCHES + PROFILE_BROKEN + js`
await catchesBug('user-profile-tests', 4, makeProfile('retry'), 'has a Try again button that does not load again');`),
      t('Your tests catch a component that ignores a new userId', SUITE + CATCHES + PROFILE_BROKEN + js`
await catchesBug('user-profile-tests', 4, makeProfile('userId'), 'keeps showing the first user when userId changes');`),
    ],
    hints: [
      'A `deferred()` promise keeps the component loading for as long as you like; resolve or reject it when your test is ready.',
      '`mockFn` records every call, so you can check how many times `loadUser` ran and with which id.',
      'Faking `loadUser` makes the tests fast and reliable: no network, no timing luck.',
    ],
  }),
  q({
    n: 47, title: 'Accessibility tests', slug: 'test-accessibility', topic: 'testing', minutes: 45,
    summary: 'Test a confirmation dialog for keyboard use, accessible names and focus.',
    question: 'Test a dialog or combobox for keyboard use, accessible names, and focus behavior.',
    details: [
      'The `DeleteFileButton({ fileName, onDelete })` in App.tsx renders a **Delete report.pdf** button. It opens a `role="dialog"` with `aria-modal="true"`, named by its heading **Delete report.pdf?**, with **Cancel** and **Delete** buttons',
      'Opening moves focus to **Cancel**. **Tab** on **Delete** wraps to **Cancel**, **Shift+Tab** on **Cancel** wraps to **Delete**. **Escape** closes it and focus returns to the opener. **Delete** calls `onDelete` and closes',
      'In **delete-dialog-tests.tsx**, export at least **4** tests. Find elements by role and accessible name (`getByRole(\'dialog\', \'Delete report.pdf?\')`) and use `trackFocus()` to see where focus went',
      'They must pass for the real component and catch broken copies that have no accessible name, don\'t move focus in, don\'t trap Tab, ignore Escape, or don\'t return focus',
    ],
    fileNote: testerNote('delete-dialog-tests'),
    files: [
      { name: 'test-utils.tsx', starter: TEST_UTILS },
      { name: 'delete-dialog-tests.tsx', starter: js`import { click, expect, mockFn, pressKey, render, trackFocus } from './test-utils';
import type { TestCase } from './test-utils';
import type { DeleteFileButtonProps } from './App';

export const tests: TestCase<DeleteFileButtonProps>[] = [
  {
    name: 'the dialog is named by its heading',
    run: async DeleteFileButton => {
      const screen = render(<DeleteFileButton fileName="report.pdf" onDelete={mockFn(() => {})} />);
      await click(screen.getByRole('button', 'Delete report.pdf'));
      const dialog = screen.getByRole('dialog', 'Delete report.pdf?');
      expect(dialog.getAttribute('aria-modal')).toBe('true');
    },
  },
  // TODO: focus moves in, Tab is trapped, Escape closes and returns focus, Delete calls onDelete
];`, solution: js`import { click, expect, mockFn, pressKey, render, trackFocus } from './test-utils';
import type { TestCase } from './test-utils';
import type { ComponentType } from 'react';
import type { DeleteFileButtonProps } from './App';

const open = async (DeleteFileButton: ComponentType<DeleteFileButtonProps>, onDelete = mockFn(() => {})) => {
  const focus = trackFocus();
  const screen = render(<DeleteFileButton fileName="report.pdf" onDelete={onDelete} />);
  const opener = screen.getByRole('button', 'Delete report.pdf');
  await click(opener);
  return { screen, focus, opener, onDelete };
};

export const tests: TestCase<DeleteFileButtonProps>[] = [
  {
    name: 'the dialog is named by its heading',
    run: async DeleteFileButton => {
      const { screen } = await open(DeleteFileButton);
      const dialog = screen.getByRole('dialog', 'Delete report.pdf?');
      expect(dialog.getAttribute('aria-modal')).toBe('true');
    },
  },
  {
    name: 'opening moves focus to Cancel',
    run: async DeleteFileButton => {
      const { screen, focus } = await open(DeleteFileButton);
      expect(focus.last()).toBe(screen.getByRole('button', 'Cancel'));
    },
  },
  {
    name: 'Tab and Shift+Tab stay inside the dialog',
    run: async DeleteFileButton => {
      const { screen, focus } = await open(DeleteFileButton);
      const cancel = screen.getByRole('button', 'Cancel');
      const remove = screen.getByRole('button', 'Delete');
      await pressKey(remove, 'Tab');
      expect(focus.last()).toBe(cancel);
      await pressKey(cancel, 'Tab', { shiftKey: true });
      expect(focus.last()).toBe(remove);
    },
  },
  {
    name: 'Escape closes the dialog and focus returns to the opener',
    run: async DeleteFileButton => {
      const { screen, focus, opener } = await open(DeleteFileButton);
      await pressKey(screen.getByRole('button', 'Cancel'), 'Escape');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(focus.last()).toBe(opener);
    },
  },
  {
    name: 'Delete calls onDelete and closes',
    run: async DeleteFileButton => {
      const { screen, onDelete } = await open(DeleteFileButton);
      await click(screen.getByRole('button', 'Delete'));
      expect(onDelete.calls.length).toBe(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  },
];` },
    ],
    starter: testerApp(
      "import { useEffect, useId, useRef } from 'react';\nimport type { KeyboardEvent } from 'react';",
      js`export type DeleteFileButtonProps = { fileName: string; onDelete: () => void };

export function DeleteFileButton({ fileName, onDelete }: DeleteFileButtonProps) {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (open) {
      dialogRef.current?.querySelector('button')?.focus();
      wasOpen.current = true;
    } else if (wasOpen.current) {
      openerRef.current?.focus();
      wasOpen.current = false;
    }
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const buttons = Array.from(dialogRef.current.querySelectorAll('button'));
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
  };

  return (
    <>
      <button ref={openerRef} onClick={() => setOpen(true)}>Delete {fileName}</button>
      {open && (
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="dialog" onKeyDown={onKeyDown}>
          <h2 id={titleId}>Delete {fileName}?</h2>
          <button onClick={() => setOpen(false)}>Cancel</button>
          <button onClick={() => { onDelete(); setOpen(false); }}>Delete</button>
        </div>
      )}
    </>
  );
}`,
      'delete-dialog-tests', 'DeleteFileButton',
      `<DeleteFileButton fileName="report.pdf" onDelete={() => alert('Deleted report.pdf')} />`),
    solution: '',
    tests: [
      t('Your tests pass against the working dialog', SUITE + PASS_ALL + js`
await passAll('delete-dialog-tests', 4, exported('DeleteFileButton'));`),
      t('Your tests catch a dialog without an accessible name', SUITE + CATCHES + DIALOG_BROKEN + js`
await catchesBug('delete-dialog-tests', 4, makeDialog('name'), 'has no accessible name (no aria-labelledby)');`),
      t('Your tests catch a dialog that doesn\'t move focus in', SUITE + CATCHES + DIALOG_BROKEN + js`
await catchesBug('delete-dialog-tests', 4, makeDialog('initial'), 'leaves focus outside when it opens');`),
      t('Your tests catch a dialog that doesn\'t trap Tab', SUITE + CATCHES + DIALOG_BROKEN + js`
await catchesBug('delete-dialog-tests', 4, makeDialog('trap'), 'lets Tab move focus out');`),
      t('Your tests catch a dialog that ignores Escape', SUITE + CATCHES + DIALOG_BROKEN + js`
await catchesBug('delete-dialog-tests', 4, makeDialog('escape'), 'does not close on Escape');`),
      t('Your tests catch a dialog that doesn\'t return focus', SUITE + CATCHES + DIALOG_BROKEN + js`
await catchesBug('delete-dialog-tests', 4, makeDialog('return'), 'does not return focus to the opener');`),
    ],
    hints: [
      '`getByRole(\'dialog\', \'Delete report.pdf?\')` only finds the dialog if it really has that accessible name, so the name check is built in.',
      'Call `trackFocus()` before opening the dialog, then compare `focus.last()` with the element you expect.',
      'Keyboard tests: `await pressKey(element, \'Tab\', { shiftKey: true })` sends the key to that element.',
    ],
  }),
  q({
    n: 48, title: 'Prevent memory leaks', slug: 'memory-leaks', topic: 'reliability', minutes: 35,
    summary: 'Find and fix leaked timers, listeners, subscriptions and requests.',
    question: 'Find and fix leaked timers, subscriptions, or requests in a component that mounts and unmounts repeatedly.',
    details: [
      '`LiveDashboard` in App.tsx shows the time (updated every second), the window width, a live price from `ticker` (in **ticker.tsx**) and **Visitors today** from `/api/stats`. Every time it unmounts it leaves things running',
      'Fix it so that after mounting and unmounting it many times, there are **no** running intervals, **no** `resize` listeners, **no** ticker subscriptions and **no** unfinished requests (abort them with an `AbortController`)',
      'It must still work: `<p>` **Price: $42.50** after the ticker sends 42.5, **Visitors today: 120** once loaded, and **Window: 1024px** following `resize`',
      'Keep `export function LiveDashboard()`. `App` has a **Hide dashboard** / **Show dashboard** button to try it',
    ],
    exportsNote: 'Keep `LiveDashboard` exported: the tests mount and unmount it many times.',
    fileNote: 'Write your code in **App.tsx**; **ticker.tsx** is a fake price feed (you don\'t need to change it). Keep `export default function App()` and `export function LiveDashboard()`.',
    files: [
      { name: 'ticker.tsx', starter: js`type Listener = (price: number) => void;
const listeners = new Set<Listener>();

/** A fake live price feed. subscribe() returns the function that unsubscribes. */
export const ticker = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  emit(price: number) {
    listeners.forEach(fn => fn(price));
  },
  listenerCount: () => listeners.size,
};` },
    ],
    starter: js`import { useEffect, useState } from 'react';
import { ticker } from './ticker';

export function LiveDashboard() {
  const [now, setNow] = useState(() => new Date());
  const [width, setWidth] = useState(() => window.innerWidth);
  const [price, setPrice] = useState<number | null>(null);
  const [visitors, setVisitors] = useState<number | null>(null);

  useEffect(() => {
    setInterval(() => setNow(new Date()), 1000);
  }, []);

  useEffect(() => {
    window.addEventListener('resize', () => setWidth(window.innerWidth));
  }, []);

  useEffect(() => {
    ticker.subscribe(setPrice);
  }, []);

  useEffect(() => {
    fetch('/api/stats')
      .then(res => res.json())
      .then((stats: { visitors: number }) => setVisitors(stats.visitors));
  }, []);

  return (
    <div className="dashboard">
      <p>Time: {now.toLocaleTimeString()}</p>
      <p>Window: {width}px</p>
      <p>Price: {price === null ? '…' : '$' + price.toFixed(2)}</p>
      <p>Visitors today: {visitors ?? '…'}</p>
    </div>
  );
}

export default function App() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = setInterval(() => ticker.emit(40 + Math.random() * 5), 1500);
    return () => clearInterval(id);
  }, []);
  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide dashboard' : 'Show dashboard'}</button>
      {show && <LiveDashboard />}
    </div>
  );
}`,
    solution: js`import { useEffect, useState } from 'react';
import { ticker } from './ticker';

export function LiveDashboard() {
  const [now, setNow] = useState(() => new Date());
  const [width, setWidth] = useState(() => window.innerWidth);
  const [price, setPrice] = useState<number | null>(null);
  const [visitors, setVisitors] = useState<number | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    // Keep a reference to the same function so it can be removed.
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // subscribe() returns the unsubscribe function: return it as the cleanup.
  useEffect(() => ticker.subscribe(setPrice), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/stats', { signal: controller.signal })
      .then(res => res.json())
      .then((stats: { visitors: number }) => setVisitors(stats.visitors))
      .catch(() => { /* aborted or offline: keep showing … */ });
    return () => controller.abort();
  }, []);

  return (
    <div className="dashboard">
      <p>Time: {now.toLocaleTimeString()}</p>
      <p>Window: {width}px</p>
      <p>Price: {price === null ? '…' : '$' + price.toFixed(2)}</p>
      <p>Visitors today: {visitors ?? '…'}</p>
    </div>
  );
}

export default function App() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = setInterval(() => ticker.emit(40 + Math.random() * 5), 1500);
    return () => clearInterval(id);
  }, []);
  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide dashboard' : 'Show dashboard'}</button>
      {show && <LiveDashboard />}
    </div>
  );
}`,
    tests: ((): ReturnType<typeof t>[] => {
      const SPY = js`const spyLeaks = () => {
  const realSet = window.setInterval, realClear = window.clearInterval;
  const realAdd = window.addEventListener, realRemove = window.removeEventListener;
  const intervals = new Set();
  const resize = [];
  window.setInterval = function (fn, ms, ...rest) { const id = realSet.call(window, fn, ms, ...rest); intervals.add(id); return id; };
  window.clearInterval = function (id) { intervals.delete(id); return realClear.call(window, id); };
  window.addEventListener = function (type, fn, opts) { if (type === 'resize') resize.push(fn); return realAdd.call(window, type, fn, opts); };
  window.removeEventListener = function (type, fn, opts) { if (type === 'resize') { const i = resize.indexOf(fn); if (i >= 0) resize.splice(i, 1); } return realRemove.call(window, type, fn, opts); };
  return {
    intervals, resize,
    restore() {
      for (const id of intervals) realClear.call(window, id);
      for (const fn of resize) realRemove.call(window, 'resize', fn);
      window.setInterval = realSet; window.clearInterval = realClear;
      window.addEventListener = realAdd; window.removeEventListener = realRemove;
    },
  };
};
const mountManyTimes = async n => {
  const LiveDashboard = component('LiveDashboard');
  for (let i = 0; i < n; i++) { await render(h(LiveDashboard)); unmount(); }
};`;
      return [
        t('No intervals keep running', SPY + js`
const spy = spyLeaks();
try {
  await withFetch(() => new Promise(() => {}), async () => {
    await mountManyTimes(5);
    assertEqual(spy.intervals.size, 0, 'After 5 mounts and unmounts, ' + spy.intervals.size + ' intervals are still running: clear the interval in the effect cleanup');
  });
} finally { spy.restore(); }`),
        t('No resize listeners are left behind', SPY + js`
const spy = spyLeaks();
try {
  await withFetch(() => new Promise(() => {}), async () => {
    await mountManyTimes(5);
    assertEqual(spy.resize.length, 0, 'After 5 mounts and unmounts, ' + spy.resize.length + ' resize listeners are still attached: remove the same function you added');
  });
} finally { spy.restore(); }`),
        t('No ticker subscriptions are left behind', SPY + js`
const ticker = fromFile('ticker', 'ticker');
const before = ticker.listenerCount();
const spy = spyLeaks();
try {
  await withFetch(() => new Promise(() => {}), async () => {
    await mountManyTimes(5);
    assertEqual(ticker.listenerCount() - before, 0, 'After 5 mounts and unmounts, ' + (ticker.listenerCount() - before) + ' ticker subscriptions are left: return the unsubscribe function from the effect');
  });
} finally { spy.restore(); }`),
        t('Unfinished requests are cancelled', SPY + js`
const spy = spyLeaks();
try {
  await withFetch(() => new Promise(() => {}), async calls => {
    await mountManyTimes(3);
    assert(calls.length >= 3, 'Each mount requests /api/stats');
    assert(calls.every(c => c.init.signal && c.init.signal.aborted), 'Every unfinished request should be aborted on unmount (pass an AbortController signal to fetch)');
  });
} finally { spy.restore(); }`),
        t('The dashboard still works', SPY + js`
const ticker = fromFile('ticker', 'ticker');
const LiveDashboard = component('LiveDashboard');
const spy = spyLeaks();
try {
  await withFetch(async () => json({ visitors: 120 }), async () => {
    const v = await render(h(LiveDashboard));
    await waitFor(() => texts(v, 'p').includes('Visitors today: 120'), 'Show "Visitors today: 120" once loaded');
    await act(() => ticker.emit(42.5));
    assert(texts(v, 'p').includes('Price: $42.50'), 'Show the ticker price, got: ' + texts(v, 'p').join(' | '));
    window.dispatchEvent(new Event('resize'));
    await tick();
    assert(texts(v, 'p').includes('Window: ' + window.innerWidth + 'px'), 'Show the window width');
    unmount();
  });
} finally { spy.restore(); }`),
      ];
    })(),
    hints: [
      'Every effect that starts something should return a cleanup that stops it: `clearInterval`, `removeEventListener`, unsubscribe, `controller.abort()`.',
      '`removeEventListener` needs the **same** function you passed to `addEventListener`: store it in a variable first.',
      'An aborted fetch rejects with an `AbortError`: catch it so it doesn\'t show up as an unhandled error.',
    ],
  }),
  q({
    n: 49, title: 'Profiler-guided fix', slug: 'profiler-fix', topic: 'performance', minutes: 35,
    summary: 'Use the React Profiler to find an unnecessary re-render and remove it.',
    question: 'Use the React Profiler to find an unnecessary rerender in a small app and reduce it. Explain the tradeoff.',
    details: [
      'The app has a **Note** field, an **Only under $20** checkbox, `<p>` **Selected: …**, and a long `ExpensiveList` wrapped in `<Profiler id="list">`. `App` takes an `onRender` prop and passes it to that Profiler (keep it there)',
      'Typing in **Note** re-renders the whole list even though the list doesn\'t use the note. Find out why (open the console: the default `onRender` logs each list render) and fix it so typing causes **no** list renders',
      'Selecting an item (its **Item 3** button) and toggling the checkbox must still update the list',
      'Add a comment starting with `// Tradeoff:` explaining what your fix costs (memo comparisons, more code, stale-closure risk) and when it is worth it',
    ],
    exportsNote: 'Keep `export default function App({ onRender })`: the tests pass their own `onRender` and count the list\'s renders.',
    starter: js`import { memo, Profiler, ProfilerOnRenderCallback, useCallback, useMemo, useState } from 'react';

type Item = { id: number; name: string; price: number };
const ITEMS: Item[] = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, name: 'Item ' + (i + 1), price: (i * 7) % 50 + 1 }));

const logRender: ProfilerOnRenderCallback = (id, phase, actualDuration) => {
  console.log(id + ' ' + phase + ' render took ' + actualDuration.toFixed(1) + 'ms');
};

type ListProps = { items: Item[]; selectedId: number | null; onSelect: (id: number) => void; onRender: ProfilerOnRenderCallback };

function ExpensiveList({ items, selectedId, onSelect, onRender }: ListProps) {
  return (
    <Profiler id="list" onRender={onRender}>
      <ul className="items">
        {items.map(item => (
          <li key={item.id} className={item.id === selectedId ? 'selected' : undefined}>
            <button onClick={() => onSelect(item.id)}>{item.name}</button> {'$' + item.price}
          </li>
        ))}
      </ul>
    </Profiler>
  );
}

export default function App({ onRender = logRender }: { onRender?: ProfilerOnRenderCallback }) {
  const [note, setNote] = useState('');
  const [onlyCheap, setOnlyCheap] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const visible = ITEMS.filter(item => !onlyCheap || item.price < 20);

  return (
    <div>
      <label>Note <input value={note} onChange={e => setNote(e.target.value)} /></label>
      <label><input type="checkbox" checked={onlyCheap} onChange={e => setOnlyCheap(e.target.checked)} /> Only under $20</label>
      <p>Selected: {selectedId ?? 'none'}</p>
      <ExpensiveList items={visible} selectedId={selectedId} onSelect={id => setSelectedId(id)} onRender={onRender} />
    </div>
  );
}`,
    solution: js`import { memo, Profiler, ProfilerOnRenderCallback, useCallback, useMemo, useState } from 'react';

type Item = { id: number; name: string; price: number };
const ITEMS: Item[] = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, name: 'Item ' + (i + 1), price: (i * 7) % 50 + 1 }));

const logRender: ProfilerOnRenderCallback = (id, phase, actualDuration) => {
  console.log(id + ' ' + phase + ' render took ' + actualDuration.toFixed(1) + 'ms');
};

type ListProps = { items: Item[]; selectedId: number | null; onSelect: (id: number) => void; onRender: ProfilerOnRenderCallback };

// The Profiler showed the list re-rendering on every key press in Note. Three things caused it:
// the list wasn't memoised, 'visible' was a new array each render, and 'onSelect' was a new function.
const ExpensiveList = memo(function ExpensiveList({ items, selectedId, onSelect, onRender }: ListProps) {
  return (
    <Profiler id="list" onRender={onRender}>
      <ul className="items">
        {items.map(item => (
          <li key={item.id} className={item.id === selectedId ? 'selected' : undefined}>
            <button onClick={() => onSelect(item.id)}>{item.name}</button> {'$' + item.price}
          </li>
        ))}
      </ul>
    </Profiler>
  );
});

// Tradeoff: memo compares props on every parent render, and useMemo/useCallback add code and
// dependency lists that can go stale if they are wrong. It pays off here because the list is
// large and the parent re-renders on every key press; for a small list it wouldn't be worth it.
// Another option is to move the Note state into its own component so App doesn't re-render at all.
export default function App({ onRender = logRender }: { onRender?: ProfilerOnRenderCallback }) {
  const [note, setNote] = useState('');
  const [onlyCheap, setOnlyCheap] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const visible = useMemo(() => ITEMS.filter(item => !onlyCheap || item.price < 20), [onlyCheap]);
  const select = useCallback((id: number) => setSelectedId(id), []);

  return (
    <div>
      <label>Note <input value={note} onChange={e => setNote(e.target.value)} /></label>
      <label><input type="checkbox" checked={onlyCheap} onChange={e => setOnlyCheap(e.target.checked)} /> Only under $20</label>
      <p>Selected: {selectedId ?? 'none'}</p>
      <ExpensiveList items={visible} selectedId={selectedId} onSelect={select} onRender={onRender} />
    </div>
  );
}`,
    tests: [
      t('Typing in Note doesn\'t re-render the list', js`const renders = [];
const onRender = id => { if (id === 'list') renders.push(id); };
const v = await render(h(appModule().default, { onRender }));
assert(renders.length >= 1, 'Keep the <Profiler id="list" onRender={onRender}> around the list (it reported no renders)');
const before = renders.length;
const note = field(v, 'Note');
for (const text of ['H', 'He', 'Hel', 'Hell', 'Hello']) await typeInto(note, text);
assertEqual(note.value, 'Hello', 'The Note field still works');
assertEqual(renders.length - before, 0, 'Typing 5 characters in Note re-rendered the list ' + (renders.length - before) + ' times: it should not re-render at all');`),
      t('The list still updates when it should', js`const renders = [];
const onRender = id => { if (id === 'list') renders.push(id); };
const v = await render(h(appModule().default, { onRender }));
let before = renders.length;
await click(button(v, 'Item 3'));
assert(texts(v, 'p').includes('Selected: 3'), 'Selecting an item still works');
assert(renders.length > before, 'Selecting an item re-renders the list (to highlight it)');
assertEqual(all(v, 'li').length, 300, '300 items at first');
await click(field(v, 'Only under $20'));
assert(all(v, 'li').length < 300 && all(v, 'li').length > 0, 'The checkbox filters the list');
await click(button(v, all(v, 'li button').map(txt)[0]));
before = renders.length;
await typeInto(field(v, 'Note'), 'still quiet');
assertEqual(renders.length, before, 'Typing after filtering and selecting still doesn\'t re-render the list');`),
    ],
    hints: [
      'A component re-renders whenever its parent does, unless it is wrapped in `memo` and all its props are the same (`Object.is`) as last time.',
      'Check every prop: `ITEMS.filter(...)` makes a new array on each render and `id => setSelectedId(id)` a new function. `useMemo` and `useCallback` keep them the same.',
      'The Profiler only reports when the list actually renders, so its log is a direct measure of your fix.',
    ],
  }),
  q({
    n: 50, title: 'Refactor a monolithic component', slug: 'refactor-monolith', topic: 'architecture', minutes: 50,
    summary: 'Split a large component into typed hooks and components without changing its behaviour.',
    question: 'Split a large component into smaller typed components and hooks while keeping its behavior unchanged.',
    details: [
      '**App.tsx** is one big todo component: add tasks (**New task**, **Add**), tick them off, **Delete Buy milk**, filter with **All** / **Active** / **Done** (`aria-pressed`), `<p>` **2 tasks left**, and **Clear done**. Its behaviour must stay exactly the same',
      '**use-todos.tsx**: `useTodos(initial)` returns `{ todos, visible, filter, setFilter, add(text), toggle(id), remove(id), clearDone(), remaining }`. `add` trims and ignores blank text; new ids are unique',
      '**todo-components.tsx**: `TodoForm({ onAdd })` (the form; it trims, ignores blank input and clears after adding), `TodoItem({ todo, onToggle, onDelete })` (the contents of one `<li>`: checkbox with the task as its label, and the delete button) and `TodoFilters({ filter, onChange })`. **todo-types.tsx** has the shared types',
      '**App.tsx** ends up short: it calls the hook and composes the components. Explain in a comment how you checked that the behaviour didn\'t change',
    ],
    fileNote: 'This question has several files. Start by reading **App.tsx**, then move the logic into **use-todos.tsx** and the markup into **todo-components.tsx** (the functions are already declared). Keep `export default function App()` in App.tsx.',
    files: [
      { name: 'todo-types.tsx', starter: js`export type Todo = { id: number; text: string; done: boolean };
export type Filter = 'all' | 'active' | 'done';` },
      { name: 'use-todos.tsx', starter: js`import { useCallback, useMemo, useRef, useState } from 'react';
import type { Filter, Todo } from './todo-types';

export function useTodos(initial: Todo[] = []) {
  throw new Error('Not written yet');
}`, solution: js`import { useCallback, useMemo, useRef, useState } from 'react';
import type { Filter, Todo } from './todo-types';

export function useTodos(initial: Todo[] = []) {
  const [todos, setTodos] = useState<Todo[]>(initial);
  const [filter, setFilter] = useState<Filter>('all');
  const nextId = useRef(Math.max(0, ...initial.map(t => t.id)) + 1);

  const add = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return false;
    const id = nextId.current++;
    setTodos(list => [...list, { id, text: clean, done: false }]);
    return true;
  }, []);
  const toggle = useCallback((id: number) => setTodos(list => list.map(t => (t.id === id ? { ...t, done: !t.done } : t))), []);
  const remove = useCallback((id: number) => setTodos(list => list.filter(t => t.id !== id)), []);
  const clearDone = useCallback(() => setTodos(list => list.filter(t => !t.done)), []);

  const visible = useMemo(
    () => todos.filter(t => (filter === 'all' ? true : filter === 'active' ? !t.done : t.done)),
    [todos, filter],
  );
  const remaining = todos.filter(t => !t.done).length;

  return { todos, visible, filter, setFilter, add, toggle, remove, clearDone, remaining };
}` },
      { name: 'todo-components.tsx', starter: js`import { FormEvent, useState } from 'react';
import type { Filter, Todo } from './todo-types';

export function TodoForm({ onAdd }: { onAdd: (text: string) => void }) {
  return null;
}

export function TodoItem({ todo, onToggle, onDelete }: { todo: Todo; onToggle: (id: number) => void; onDelete: (id: number) => void }) {
  return null;
}

export function TodoFilters({ filter, onChange }: { filter: Filter; onChange: (filter: Filter) => void }) {
  return null;
}`, solution: js`import { FormEvent, useState } from 'react';
import type { Filter, Todo } from './todo-types';

export function TodoForm({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onAdd(clean);
    setText('');
  };
  return (
    <form onSubmit={submit}>
      <label>New task <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button>Add</button>
    </form>
  );
}

export function TodoItem({ todo, onToggle, onDelete }: { todo: Todo; onToggle: (id: number) => void; onDelete: (id: number) => void }) {
  return (
    <>
      <label>
        <input type="checkbox" checked={todo.done} onChange={() => onToggle(todo.id)} /> {todo.text}
      </label>{' '}
      <button type="button" onClick={() => onDelete(todo.id)}>Delete {todo.text}</button>
    </>
  );
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
];

export function TodoFilters({ filter, onChange }: { filter: Filter; onChange: (filter: Filter) => void }) {
  return (
    <div className="filters">
      {FILTERS.map(f => (
        <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => onChange(f.value)}>{f.label}</button>
      ))}
    </div>
  );
}` },
    ],
    starter: js`import { FormEvent, useState } from 'react';

type Todo = { id: number; text: string; done: boolean };
type Filter = 'all' | 'active' | 'done';

const START: Todo[] = [
  { id: 1, text: 'Buy milk', done: false },
  { id: 2, text: 'Walk the dog', done: true },
  { id: 3, text: 'Read a book', done: false },
];

export default function App() {
  const [todos, setTodos] = useState<Todo[]>(START);
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const [nextId, setNextId] = useState(4);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    setTodos([...todos, { id: nextId, text: clean, done: false }]);
    setNextId(nextId + 1);
    setText('');
  };

  const visible = todos.filter(t => (filter === 'all' ? true : filter === 'active' ? !t.done : t.done));
  const left = todos.filter(t => !t.done).length;

  return (
    <div>
      <form onSubmit={add}>
        <label>New task <input value={text} onChange={e => setText(e.target.value)} /></label>
        <button>Add</button>
      </form>
      <div className="filters">
        {(['all', 'active', 'done'] as Filter[]).map(f => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'active' ? 'Active' : 'Done'}
          </button>
        ))}
      </div>
      <ul>
        {visible.map(t => (
          <li key={t.id}>
            <label>
              <input type="checkbox" checked={t.done} onChange={() => setTodos(todos.map(x => (x.id === t.id ? { ...x, done: !x.done } : x)))} /> {t.text}
            </label>{' '}
            <button type="button" onClick={() => setTodos(todos.filter(x => x.id !== t.id))}>Delete {t.text}</button>
          </li>
        ))}
      </ul>
      <p>{left} {left === 1 ? 'task' : 'tasks'} left</p>
      <button type="button" disabled={!todos.some(t => t.done)} onClick={() => setTodos(todos.filter(t => !t.done))}>Clear done</button>
    </div>
  );
}`,
    solution: js`import { useTodos } from './use-todos';
import { TodoFilters, TodoForm, TodoItem } from './todo-components';
import type { Todo } from './todo-types';

const START: Todo[] = [
  { id: 1, text: 'Buy milk', done: false },
  { id: 2, text: 'Walk the dog', done: true },
  { id: 3, text: 'Read a book', done: false },
];

// Same markup and behaviour as the original: the behaviour tests ran against the old App first,
// and passed unchanged against this one. Logic lives in useTodos, markup in todo-components.
export default function App() {
  const t = useTodos(START);
  return (
    <div>
      <TodoForm onAdd={t.add} />
      <TodoFilters filter={t.filter} onChange={t.setFilter} />
      <ul>
        {t.visible.map(todo => (
          <li key={todo.id}>
            <TodoItem todo={todo} onToggle={t.toggle} onDelete={t.remove} />
          </li>
        ))}
      </ul>
      <p>{t.remaining} {t.remaining === 1 ? 'task' : 'tasks'} left</p>
      <button type="button" disabled={!t.todos.some(x => x.done)} onClick={t.clearDone}>Clear done</button>
    </div>
  );
}`,
    tests: [
      t('Behaviour is unchanged', js`const v = await fresh();
const items = () => texts(v, 'li').map(s => s.replace(/\s*Delete .*$/, ''));
assertEqual(items(), ['Buy milk', 'Walk the dog', 'Read a book'], 'The three starting tasks');
assert(texts(v, 'p').includes('2 tasks left'), '2 tasks left');
await typeInto(field(v, 'New task'), '  Call mom  ');
await pressSubmit(v, 'Add');
assertEqual(items()[3], 'Call mom', 'Adding trims the text');
assertEqual(field(v, 'New task').value, '', 'The input clears');
await typeInto(field(v, 'New task'), '   ');
await pressSubmit(v, 'Add');
assertEqual(items().length, 4, 'Blank tasks are ignored');
await click(field(v, 'Buy milk'));
assert(texts(v, 'p').includes('2 tasks left'), 'Ticking Buy milk: 2 tasks left (Read a book, Call mom)');
await click(button(v, 'Done'));
assertEqual(button(v, 'Done').getAttribute('aria-pressed'), 'true', 'The Done filter is pressed');
assertEqual(items(), ['Buy milk', 'Walk the dog'], 'Done shows finished tasks');
await click(button(v, 'Active'));
assertEqual(items(), ['Read a book', 'Call mom'], 'Active shows unfinished tasks');
await click(button(v, 'All'));
await click(button(v, 'Delete Read a book'));
assert(!items().includes('Read a book'), 'Delete removes a task');
await click(button(v, 'Clear done'));
assertEqual(items(), ['Call mom'], 'Clear done removes finished tasks');
assert(button(v, 'Clear done').disabled, 'Clear done is disabled when nothing is done');
assert(texts(v, 'p').includes('1 task left'), '"1 task left" (singular)');`),
      t('useTodos holds the logic', js`const useTodos = fromFile('use-todos', 'useTodos');
const r = await renderHook(() => useTodos([{ id: 5, text: 'A', done: false }, { id: 6, text: 'B', done: true }]));
const cur = () => r.result.current;
assertEqual(cur().remaining, 1, 'remaining counts unfinished tasks');
await act(() => { cur().add('  C  '); cur().add('D'); });
assertEqual(cur().todos.map(t => t.text), ['A', 'B', 'C', 'D'], 'add trims; two adds in one event both count');
const ids = cur().todos.map(t => t.id);
assertEqual(new Set(ids).size, 4, 'New tasks get unique ids (not used by the starting tasks)');
await act(() => cur().add('   '));
assertEqual(cur().todos.length, 4, 'Blank text is ignored');
await act(() => cur().toggle(5));
assertEqual(cur().todos[0].done, true, 'toggle(id)');
await act(() => cur().setFilter('active'));
assertEqual(cur().visible.map(t => t.text), ['C', 'D'], 'visible follows the filter');
await act(() => cur().remove(ids[2]));
await act(() => cur().clearDone());
assertEqual(cur().todos.map(t => t.text), ['D'], 'remove and clearDone');`),
      t('TodoForm trims, ignores blanks and clears', js`const TodoForm = fromFile('todo-components', 'TodoForm');
const added = [];
const v = await render(h(TodoForm, { onAdd: text => added.push(text) }));
await typeInto(field(v, 'New task'), '  Read  ');
await pressSubmit(v, 'Add');
assertEqual(added, ['Read'], 'onAdd gets the trimmed text');
assertEqual(field(v, 'New task').value, '', 'The input clears');
await typeInto(field(v, 'New task'), '  ');
await pressSubmit(v, 'Add');
assertEqual(added, ['Read'], 'Blank input is ignored');`),
      t('TodoItem and TodoFilters only use their props', js`const TodoItem = fromFile('todo-components', 'TodoItem');
const TodoFilters = fromFile('todo-components', 'TodoFilters');
const toggled = [], deleted = [], picked = [];
const v = await render(h('ul', null, h('li', null, h(TodoItem, { todo: { id: 9, text: 'Water plants', done: true }, onToggle: id => toggled.push(id), onDelete: id => deleted.push(id) }))));
const box = field(v, 'Water plants');
assert(box.checked, 'The checkbox shows done');
await click(box);
assertEqual(toggled, [9], 'Ticking calls onToggle(id)');
await click(button(v, 'Delete Water plants'));
assertEqual(deleted, [9], 'Delete calls onDelete(id)');
const f = await render(h(TodoFilters, { filter: 'active', onChange: x => picked.push(x) }));
assertEqual(all(f, 'button').map(b => [txt(b), b.getAttribute('aria-pressed')]), [['All', 'false'], ['Active', 'true'], ['Done', 'false']], 'Filter buttons with aria-pressed');
await click(button(f, 'Done'));
assertEqual(picked, ['done'], 'Clicking a filter calls onChange');`),
    ],
    hints: [
      'Before moving anything, run the tests: the behaviour test passes for the original. Keep it passing after every small step.',
      'Move one piece at a time: first the state and handlers into `useTodos`, then the form, then one item, then the filters.',
      'Use functional updates (`setTodos(list => …)`) in the hook so callbacks can be stable and two quick actions don\'t lose each other.',
    ],
  }),
];

// Questions 45–47 give the learner the same App.tsx as the solution (only the tests file changes).
for (const ex of advancedPart3) {
  const app = ex.starterFiles[0];
  if (ex.solutionFiles[0].content.trim() === '') ex.solutionFiles[0] = { ...app };
}
