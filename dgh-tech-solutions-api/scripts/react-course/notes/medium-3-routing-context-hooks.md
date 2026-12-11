## Detailed lesson notes: routing

Real apps use a routing library (React Router, the Next.js router…). The preview can't load one, and it also can't change the page's real address, so these questions build a tiny router on the **hash**: the part of the URL after `#`. The ideas are exactly the ones routers use.

### Reading the current path

```tsx
function useHashPath() {
  const read = () => location.hash.slice(1) || '/';   // '#/about' → '/about'
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onChange = () => setPath(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path;
}
```

The **Back** and **Forward** buttons change the hash too, so they work for free.

### Links

In the preview a plain `<a href="#/about">` reloads the whole frame. Write a `Link` component that stops the default and sets the hash itself:

```tsx
function Link({ to, children }: { to: string; children: ReactNode }) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    location.hash = to;
  };
  return <a href={'#' + to} onClick={go}>{children}</a>;
}
```

Keep the `href`: it shows where the link goes, and screen readers announce it as a link.

### Choosing what to show

```tsx
const path = useHashPath();
if (path === '/') return <Home />;
if (path === '/about') return <About />;
const match = path.match(/^\/users\/(\d+)$/);
if (match) return <UserPage id={Number(match[1])} />;
return <NotFound />;
```

A **protected route** checks a condition (is the user logged in?) and shows a login message, or redirects by setting `location.hash`, instead of the page.

## Detailed lesson notes: context

Passing a prop through five components that don't use it ("prop drilling") gets tiring. **Context** lets any component below a provider read a value directly:

```tsx
type Theme = 'light' | 'dark';
type ThemeValue = { theme: Theme; toggle: () => void };

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');
  const value = useMemo(() => ({ theme, toggle: () => setTheme(t => (t === 'light' ? 'dark' : 'light')) }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
```

- Start the context with `null` and throw a clear error in the hook: forgetting the provider then fails loudly instead of silently using a default.
- Every component that reads the context re-renders when the value changes. `useMemo` keeps the value object the same while `theme` hasn't changed.
- Context is for values many components need (theme, current user, cart). For data only one or two components use, props are simpler.

```figure react-context
```

## Detailed lesson notes: custom hooks

A custom hook is a function whose name starts with `use` and that calls other hooks. It lets several components share **logic** (each gets its own state):

```tsx
export function useToggle(initial = false): [boolean, () => void] {
  const [on, setOn] = useState(initial);
  const toggle = useCallback(() => setOn(v => !v), []);
  return [on, toggle];
}

const [open, toggleOpen] = useToggle();
```

- Return an array `[value, action]` when there are one or two things (easy to rename), or an object when there are more.
- Pass in what the hook needs instead of reaching for globals. A `useLocalStorage(key, initial, storage)` hook that takes the storage object can be tested with a fake one, and keeps working when real storage is blocked (as in the preview, or in some private browsing modes): wrap `getItem`/`setItem` in `try`/`catch`.
- A `useDebouncedValue(value, delay)` hook wraps the debounce effect from the previous note.

## Detailed lesson notes: memoisation

React re-renders a component when its state changes or its parent re-renders. That is usually fast enough. When it isn't:

- `useMemo(() => expensive(items), [items])` remembers a **value** until its dependencies change.
- `useCallback(fn, [deps])` remembers a **function**, so it keeps the same identity between renders.
- `memo(Component)` skips re-rendering a component when all its props are the same as last time.

They work together: a `memo` child only skips renders if the functions and objects you pass it keep their identity, which is what `useCallback` and `useMemo` are for. Measure before adding them; they cost a comparison on every render and make the code longer.

## Common mistakes

- Using `<a href>` without a click handler in the preview, which reloads the frame.
- Creating a new context value object on every render, re-rendering every consumer.
- Calling a hook inside a condition or a loop.
- A custom hook that touches `localStorage` without handling errors.
- Adding `useMemo` everywhere "for speed" without measuring.
