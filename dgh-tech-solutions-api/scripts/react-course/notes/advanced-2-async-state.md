## Detailed lesson notes: async data that stays correct

Most async bugs are about **time**: a response arrives after the user has moved on, two requests finish in the wrong order, or a component is gone when its data arrives.

### Races: only the latest request wins

When the query changes from "a" to "ab", the "a" request may finish **after** the "ab" one. Two common fixes:

```tsx
// 1. Cancel the old request
useEffect(() => {
  const controller = new AbortController();
  search(query, controller.signal).then(setResults).catch(() => {});
  return () => controller.abort();
}, [query]);

// 2. Ignore old answers (when you can't cancel)
const latest = useRef(0);
const run = async (q: string) => {
  const id = ++latest.current;
  const data = await search(q);
  if (id === latest.current) setResults(data);
};
```

Cancelling also saves bandwidth and is what you want when the user leaves the page. An aborted `fetch` rejects with an `AbortError`: catch it and don't show it as an error.

```figure react-race
```

### Stale-while-revalidate

Show cached data **immediately**, fetch fresh data in the background, then replace it. Keep the cache outside the component (a module-level `Map`) so it survives unmounts and is shared:

```tsx
const cache = new Map<string, unknown>();

export function useCachedFetch<T>(url: string) {
  const [data, setData] = useState<T | undefined>(() => cache.get(url) as T | undefined);
  const [isRefreshing, setRefreshing] = useState(false);
  useEffect(() => {
    let active = true;
    setData(cache.get(url) as T | undefined);
    setRefreshing(true);
    fetch(url).then(r => r.json()).then((fresh: T) => {
      cache.set(url, fresh);
      if (active) { setData(fresh); setRefreshing(false); }
    });
    return () => { active = false; };
  }, [url]);
  return { data, isRefreshing };
}
```

Libraries such as TanStack Query and SWR do this (plus retries, deduplication and invalidation) for you. Knowing how it works helps you use them well.

### Optimistic updates and concurrent edits

Update the UI first, remember the previous value, and roll back if the request fails. When several saves can be in flight, give each a **version number** and only accept a response for the newest version, so an older response can't overwrite the user's latest change:

```tsx
const version = useRef(0);
const save = async (title: string) => {
  const v = ++version.current;
  setTitle(title);
  try {
    const saved = await api.save(title);
    if (v === version.current) setTitle(saved.title);
  } catch {
    if (v === version.current) { setTitle(lastSaved.current); setError('Could not save'); }
  }
};
```

### Infinite scrolling

Put an empty "sentinel" element after the list and watch it with an `IntersectionObserver` (use `rootMargin` to start loading a bit before the end). Guard against duplicate requests with a ref, because state updates aren't visible until the next render:

```tsx
const loading = useRef(false);
const loadMore = async () => {
  if (loading.current || !hasMore) return;
  loading.current = true;
  try { const page = await fetchPage(next); setItems(i => [...i, ...page.items]); setHasMore(page.hasMore); }
  finally { loading.current = false; }
};
```

### Polling and visibility

Refresh every few seconds only while the tab is visible: listen for `visibilitychange`, stop the interval when `document.visibilityState === 'hidden'`, and refresh immediately when it becomes visible again.

### Offline queues

When `navigator.onLine` is false, save changes in a queue (state, plus a ref for the latest copy) and show them as pending. On the `online` event, send them in order, removing each one only after it succeeds.

## Detailed lesson notes: state management

### useReducer for workflows

When state has several fields that change together, or the next state depends on what happened (an **event**), a reducer keeps all the rules in one pure function:

```tsx
type State = { step: 1 | 2 | 3; values: Values; error: string | null; submitting: boolean };
type Action = { type: 'next' } | { type: 'back' } | { type: 'change'; field: keyof Values; value: string }
  | { type: 'submit' } | { type: 'failed'; error: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'next': return validate(state) ? { ...state, step: (state.step + 1) as State['step'], error: null } : { ...state, error: 'Fix the errors first' };
    case 'back': return { ...state, step: Math.max(1, state.step - 1) as State['step'] };
    // …
  }
}
```

A reducer is easy to test: call it with a state and an action and check the result, no rendering needed.

### Typed API layers

Put every request in one module of typed functions. Validate what the server sends (it is `unknown` until you check it) and return a consistent result instead of throwing:

```tsx
type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function getUser(id: number): Promise<Result<User>> {
  try {
    const res = await fetch('/api/users/' + id);
    if (!res.ok) return { ok: false, error: 'Request failed (' + res.status + ')' };
    const body: unknown = await res.json();
    return isUser(body) ? { ok: true, data: body } : { ok: false, error: 'Unexpected response' };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}
```

`isUser(x): x is User` is a **type guard**: after it returns true, TypeScript treats `x` as a `User`.

### External stores and useSyncExternalStore

State that lives outside React (a store module, the browser, a WebSocket) should be read with `useSyncExternalStore`. It subscribes, reads a snapshot, and makes sure every component sees the same value during a render:

```tsx
function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next: T) => { state = next; listeners.forEach(l => l()); },
    subscribe: (l: () => void) => { listeners.add(l); return () => listeners.delete(l); },
  };
}

function useStore<T>(store: ReturnType<typeof createStore<T>>) {
  return useSyncExternalStore(store.subscribe, store.get);
}
```

The snapshot must be the same value when nothing changed (don't return a new object from `get` each time), or React will re-render forever.

## Common mistakes

- Letting an old response overwrite newer data.
- Showing an aborted request as an error.
- Using state as a "request in progress" flag for guarding (it updates too late); use a ref.
- Trusting the shape of server data without checking it.
- Returning a new object from a store's snapshot function on every call.
