## Detailed lesson notes: designing custom hooks

A good hook has a small, typed interface, cleans up everything it starts, and doesn't surprise the component that uses it.

### Stable identities

Functions a hook returns should keep their identity between renders (`useCallback`), so components can pass them to memoised children or list them in effect dependencies without causing extra work. When a function needs the **latest** props or state but must stay stable, keep the latest values in a ref:

```tsx
export function useLatestCallback<A extends unknown[], R>(fn: (...args: A) => R) {
  const ref = useRef(fn);
  useLayoutEffect(() => { ref.current = fn; });
  return useCallback((...args: A) => ref.current(...args), []);
}
```

### Dependencies on options objects

`useThing({ rootMargin: '100px' })` passes a **new object** on every render. If the effect depends on `options`, it restarts every render. Depend on the values instead:

```tsx
const { root = null, rootMargin = '0px', threshold = 0 } = options;
useEffect(() => { … }, [root, rootMargin, String(threshold)]);
```

### Subscriptions in hooks

Hooks that listen to the browser (`IntersectionObserver`, `matchMedia`, `resize`, keyboard shortcuts) follow one pattern: subscribe in an effect, return the unsubscribe, and list what the subscription depends on. When the value must be right in the **first** render (a media query), read it when the state starts, or use `useSyncExternalStore`:

```tsx
export function useMediaQuery(query: string) {
  const subscribe = useCallback((onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
```

### Controlled or uncontrolled

Reusable inputs often support both: the parent passes `value` + `onChange` (controlled), or only `defaultValue` (uncontrolled, the component keeps its own state). Decide once per render:

```tsx
const isControlled = value !== undefined;
const current = isControlled ? value : internal;
const setValue = (next: T) => { if (!isControlled) setInternal(next); onChange?.(next); };
```

### History (undo and redo)

Keep `{ past, present, future }` in **one** state object and change it with functional updates, so the three parts always agree and two quick changes don't lose each other.

## Detailed lesson notes: component APIs

### Accessible widgets

Custom widgets need the keyboard support and ARIA attributes that native elements have built in. The WAI-ARIA Authoring Practices describe each pattern; the essentials:

- **Combobox**: an input with `role="combobox"`, `aria-expanded`, `aria-controls` (the listbox id) and `aria-activedescendant` (the highlighted option's id). The list is `role="listbox"` with `role="option"` items. Arrow keys move the highlight, Enter selects, Escape closes. Focus stays in the input.
- **Dialog**: `role="dialog"`, `aria-modal="true"`, a name through `aria-labelledby`. Move focus inside when it opens, keep Tab inside (wrap from the last element to the first), close on Escape, and return focus to the element that opened it.
- **Tabs**: `role="tablist"`, `role="tab"` with `aria-selected` and `aria-controls`, `role="tabpanel"` with `aria-labelledby`. Arrow keys move between tabs; only the selected tab is in the Tab order (`tabIndex` 0, others -1).

`useId()` creates unique ids for wiring these attributes, even with several instances on a page.

### Compound components

A compound component is a set of parts that share state through context: `<Tabs>`, `<Tabs.List>`, `<Tabs.Tab>`, `<Tabs.Panel>`. The parent provides the state, the parts read it, and the user arranges them freely:

```tsx
const TabsContext = createContext<{ value: string; select: (v: string) => void } | null>(null);
function useTabs() {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error('Tabs parts must be used inside <Tabs>');
  return ctx;
}
export const Tabs = Object.assign(TabsRoot, { List, Tab, Panel });
```

### Polymorphic components and typed props

A `Button` that renders as `<button>` or `<a>` can type its props as a **union**, so each form only accepts its own HTML attributes:

```tsx
type AsButton = { as?: 'button' } & ButtonHTMLAttributes<HTMLButtonElement>;
type AsLink = { as: 'a'; href: string } & AnchorHTMLAttributes<HTMLAnchorElement>;
type ButtonProps = (AsButton | AsLink) & { variant?: 'primary' | 'secondary' };
```

Checking `props.as === 'a'` narrows the union inside the component.

### Render props

A field component that gives its child the props to spread (`children: (field) => ReactNode`) works with any control: input, select, textarea or a custom one, while it handles the label, hint and error ids.

## Detailed lesson notes: architecture

### Feature folders

Group code by **feature** (products, cart, account) instead of by kind (all components here, all hooks there). Inside a feature, separate:

- **types**: the shapes of the data,
- **api**: the only code that knows URLs and response formats,
- **state**: hooks and reducers, no markup,
- **ui**: components that get everything through props.

UI that only uses props is easy to reuse and test; pure state functions can be tested without rendering.

### Plugins and registries

A dashboard that accepts widget definitions (`{ type, title, defaultConfig, Component }`) can grow without changing its own code. A generic helper like `defineWidget<C>(def)` lets TypeScript check each widget's component against its config. Wrap each plugin in its own error boundary so one broken widget doesn't take down the page.

### Permissions

Describe roles and permissions with types (`Record<Role, Permission[]>`), check them through one `can(user, permission)` function, and hide what the user can't do. Also guard the action itself, checked when it runs, so a stale button or a forced click can't trigger it. The server must check again: the client only improves the experience.

### State machines

List the states explicitly and the events each one accepts. A `transition(state, event)` function that returns the same state for any other event makes impossible situations (paying twice, "loading" and "error" at once) impossible to express. Libraries such as XState go further, but a typed union and a `switch` get you most of the way.

### URL state

Filters, sorting and the current page belong in the URL: the view can be bookmarked, shared and restored with Back. Parse the URL with validation and defaults, write only non-default values, and treat the URL as the source of truth.

## Common mistakes

- Hooks that return new functions every render, or depend on inline options objects.
- Widgets that work with a mouse but not with a keyboard, or lack accessible names.
- Passing state into compound parts with `cloneElement` instead of context.
- Components that fetch, hold state and render all at once, so nothing can be reused or tested alone.
- Checking permissions only by hiding buttons.
