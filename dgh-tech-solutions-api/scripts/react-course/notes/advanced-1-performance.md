## Level overview

Welcome to the Advanced level. The questions here look like the work in a real product team: making big lists fast, keeping async data correct, designing reusable hooks and components, structuring an app, and making it reliable and tested.

Each question takes 30 to 50 minutes. Many have several files, and several ask you to export hooks or components that the tests use on their own. Read the details carefully: they are the specification.

For every task, explain three things, in a comment or to yourself, before you move on:

1. **Your state choices**: what is state, what is derived, what lives in a ref, what lives in the URL or a store, and why.
2. **The edge cases you handled**: empty data, rapid clicks, slow or failed requests, unmounting mid-request, keyboard-only users.
3. **How you would test it**: what a user does and what they should see. The tests in each question show one way; questions 45 to 47 ask you to write tests yourself.

### Preview notes for this level

- Tests run with a short time limit, off screen, and some replace browser features with fakes they control: `fetch`, `IntersectionObserver`, `matchMedia`, timers, `document.visibilityState`, `navigator.onLine`. Use the standard browser APIs and the tests can drive them.
- In the preview, `document.activeElement` doesn't always follow `.focus()` calls, so focus tests record your `.focus()` calls instead. Move focus with `element.focus()`.
- `localStorage` and `history.pushState` are blocked by the sandbox. Use the hash (`location.hash`) for URL state, and pass storage in as a parameter.
- React runs in **development mode**, so `<StrictMode>` really runs effects twice.

## Detailed lesson notes: how React renders

A **render** is React calling your component function to find out what it should show. A **commit** is React applying the differences to the page. A component renders when:

- its state changes,
- its parent renders (even if its props didn't change),
- a context it reads changes.

Rendering is usually cheap. It becomes a problem when a big subtree renders on every key press, or a component does expensive work during render.

```figure react-rerender
```

### Measure first: the Profiler

```tsx
import { Profiler, ProfilerOnRenderCallback } from 'react';

const onRender: ProfilerOnRenderCallback = (id, phase, actualDuration) => {
  console.log(id, phase, actualDuration.toFixed(1) + 'ms');
};

<Profiler id="list" onRender={onRender}>
  <BigList items={items} />
</Profiler>
```

`onRender` is called each time something inside the Profiler commits. The React DevTools **Profiler** tab shows the same data visually, plus *why* each component rendered. Always measure, change one thing, and measure again.

### memo, useMemo and useCallback

```tsx
const Row = memo(function Row({ item, onSelect }: RowProps) { … });

const visible = useMemo(() => items.filter(matches), [items, query]);
const select = useCallback((id: number) => setSelectedId(id), []);
```

`memo` skips a render when every prop is `Object.is`-equal to last time. A new array or function created in the parent's render is never equal, so `memo` only works together with `useMemo`/`useCallback` (or with values that are stable anyway, like state setters).

The tradeoff: every memoised component compares props on each parent render, and dependency arrays are one more thing to get wrong. Use them where the Profiler shows a real cost.

Often a better fix is **structure**: move state down into the component that uses it (a search box that owns its own text doesn't re-render the list beside it), or pass expensive children as `children` so they are created by a parent that doesn't re-render.

### Splitting context

Every consumer of a context re-renders when its value changes. If a context holds both a value that changes often (`count`) and functions that never change (`increment`), components that only need the functions still re-render. Split them into two contexts:

```tsx
const CountContext = createContext(0);
const ActionsContext = createContext<{ increment: () => void } | null>(null);

function CounterProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const actions = useMemo(() => ({ increment: () => setCount(c => c + 1) }), []);
  return (
    <ActionsContext.Provider value={actions}>
      <CountContext.Provider value={count}>{children}</CountContext.Provider>
    </ActionsContext.Provider>
  );
}
```

## Detailed lesson notes: concurrent rendering

React 18 can treat some updates as **urgent** (typing, clicking) and others as **transitions** that can wait and be interrupted.

```tsx
const [text, setText] = useState('');
const [filter, setFilter] = useState('');
const [isPending, startTransition] = useTransition();

const onChange = (e: ChangeEvent<HTMLInputElement>) => {
  setText(e.target.value);                              // urgent: the input updates now
  startTransition(() => setFilter(e.target.value));     // can wait: the big list follows
};

{isPending && <p role="status">Updating…</p>}
<Results filter={filter} />   {/* memo, so urgent renders skip it */}
```

`useDeferredValue(value)` does the same from the reading side: it gives you a copy of `value` that lags behind during heavy renders. Compare `value !== deferred` to show that the content is stale (dim it, set `aria-busy`).

Use a transition for navigation too: wrapping a tab change in `startTransition` keeps the old tab on screen (and interactive) while the new one renders, instead of freezing.

## Detailed lesson notes: loading less

### Virtualisation

A list of 10,000 rows doesn't need 10,000 DOM nodes: only the rows in view. Give a scroll container a fixed height, track `scrollTop`, and render only the visible slice inside a spacer as tall as the whole list:

```tsx
const ROW = 32, HEIGHT = 320;
const [scrollTop, setScrollTop] = useState(0);
const first = Math.floor(scrollTop / ROW);
const count = Math.ceil(HEIGHT / ROW) + 1;
const visible = rows.slice(first, first + count);

<div className="viewport" style={{ height: HEIGHT, overflowY: 'auto' }} onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
  <div style={{ height: rows.length * ROW, position: 'relative' }}>
    {visible.map((row, i) => (
      <div key={row.id} role="row" style={{ position: 'absolute', top: (first + i) * ROW, height: ROW }}>…</div>
    ))}
  </div>
</div>
```

Libraries like TanStack Virtual handle variable heights and more; the idea is the same.

### Code splitting with lazy and Suspense

```tsx
const Reports = lazy(() => import('./Reports'));

<Suspense fallback={<p role="status">Loading page…</p>}>
  <Reports />
</Suspense>
```

The page's code is downloaded the first time it renders. Create lazy components at the top level of a module (or in `useMemo`), never inside render.

### Images

`<img loading="lazy">` lets the browser skip images that are off screen. Always give `width` and `height` so the layout doesn't jump when an image arrives, show a placeholder until `onLoad`, and handle `onError`.

### Stable event listeners

An effect that adds a window listener and depends on changing state re-adds the listener on every change. Keep the latest value in a ref instead, and add the listener once:

```tsx
const stepRef = useRef(step);
useEffect(() => { stepRef.current = step; });
useEffect(() => {
  const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowUp') setCount(c => c + stepRef.current); };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}, []);
```

## Common mistakes

- Optimising without measuring, or measuring without changing only one thing at a time.
- Wrapping a component in `memo` but passing it a new array or function every render.
- Creating `lazy(...)` components inside a component body.
- Rendering thousands of rows when only twenty are visible.
- Re-registering listeners on every render because the effect depends on changing state.
