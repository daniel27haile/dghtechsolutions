## Detailed lesson notes: reliability

### Error boundaries

An error thrown while rendering unmounts the whole app unless an **error boundary** above it catches it. Boundaries are class components:

```tsx
class ErrorBoundary extends Component<{ fallback: (error: Error, reset: () => void) => ReactNode; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { reportError(error, info.componentStack); }
  reset = () => this.setState({ error: null });
  render() { return this.state.error ? this.props.fallback(this.state.error, this.reset) : this.props.children; }
}
```

- Resetting renders the children again from scratch. A `resetKeys` prop lets the boundary reset itself when, say, the user navigates.
- Boundaries catch errors in **rendering**, not in event handlers or async code: handle those with `try`/`catch` and state.
- Place boundaries around independent areas (a widget, a route) so a failure stays small.

### Suspense

`<Suspense fallback={…}>` shows the fallback while something inside is loading: a `lazy` component's code, or data from a Suspense-enabled library. Make the fallback useful: keep the layout (a skeleton the size of the content), and announce it with `role="status"`. Put an error boundary around it for failed loads. A failed `lazy` component stays failed, so a retry needs a new one.

### Hydration

With server rendering (Next.js, Remix), the server sends HTML, and React **hydrates** it in the browser by rendering the same components and attaching to the existing markup. The first client render must produce exactly the server's HTML. Anything only the browser knows (window size, `localStorage`, the user's time zone, `Date.now()`, `Math.random()`) must wait until after hydration:

```tsx
const subscribeNothing = () => () => {};
export function useHydrated() {
  // false on the server and during hydration, true afterwards
  return useSyncExternalStore(subscribeNothing, () => true, () => false);
}
```

A `ClientOnly` component renders a fallback until `useHydrated()` is true. The classic version uses `useEffect(() => setMounted(true), [])`, since effects never run on the server.

### Strict Mode

In development, `<StrictMode>` renders components twice and runs every effect's setup, cleanup and setup again. It exposes effects that don't clean up after themselves. The right fix is always a correct cleanup, never a ref that skips the second run:

```tsx
useEffect(() => {
  const connection = server.connect(roomId, m => setMessages(list => [...list, m]));
  return () => connection.disconnect();
}, [roomId]);
```

### Memory leaks

A component that unmounts while something it started is still running leaks: timers keep firing, listeners keep holding the component's state, subscriptions keep pushing data, requests keep downloading. Every effect that **starts** something returns a cleanup that **stops** it: `clearInterval`, `removeEventListener` (with the same function), unsubscribe, `controller.abort()`. Mount and unmount the component many times and check that nothing piles up.

### Profiling a real problem

Use the Profiler to find components that render when they shouldn't, ask *why* (DevTools can record "why did this render"), fix the cause, and confirm the render is gone. Write down the tradeoff: memoisation adds comparisons and code, and moving state changes the structure. Prefer the simplest fix that removes the measured cost.

### Refactoring safely

Before splitting a large component, make sure tests describe its behaviour from the outside (what the user does and sees). Then move one piece at a time (state into a hook, markup into components) and run the tests after each step. If the tests don't change and still pass, the behaviour didn't change.

## Detailed lesson notes: testing React components

### Test like a user

Good component tests render the component, interact with it the way a user would, and check what appears on the screen. They don't reach into state or call internal functions:

```tsx
const onSubmit = mockFn(async (_values: LoginValues) => {});
const screen = render(<LoginForm onSubmit={onSubmit} />);
await typeInto(screen.getByLabelText('Email'), 'not-an-email');
await click(screen.getByRole('button', 'Log in'));
expect(screen.getByRole('alert').textContent).toBe('Enter a valid email');
expect(onSubmit.calls.length).toBe(0);
```

Finding elements by **role and accessible name** (`getByRole('button', 'Log in')`, `getByLabelText('Email')`) tests accessibility at the same time: if a screen reader couldn't find the button, neither can the test.

Questions 45 to 47 give you a small toolkit, **test-utils.tsx**, that works like React Testing Library (the standard tool, used with Vitest or Jest in real projects). The names are close, so what you learn carries over.

### Async tests

- Replace the network with a fake: pass a function in as a prop, or mock `fetch`. Real network calls make tests slow and flaky.
- A **deferred** promise (one you resolve yourself) lets you check the loading state, then resolve and check the result.
- After anything async, wait for the expected result with `waitFor` instead of a fixed sleep.

### Accessibility tests

Check the things a keyboard and screen reader user depends on: every control has a name, dialogs are named and modal, focus moves into a dialog and back out, Tab stays inside, Escape closes. Tools like axe can find many issues automatically; keyboard behaviour still needs tests like these.

### What makes a good test suite

- Each test checks **one** behaviour and has a name that says which.
- The suite would **fail** if the behaviour broke. That's how questions 45 to 47 grade you: your tests run against broken copies of the component, and each copy must fail at least one test.
- Tests don't depend on each other or on timing luck.

## Common mistakes

- No error boundary, so one bad render blanks the whole page.
- Reading browser-only data during render in a server-rendered app.
- "Fixing" Strict Mode double effects with a ref instead of a cleanup.
- Removing an event listener with a different function than the one added.
- Tests that check implementation details (state, class names) instead of what the user sees, or that pass even when the feature is broken.
