## Detailed lesson notes: lists, filters and tables

### Filter, sort and page during render

Keep the **inputs** in state (search text, sort column, page number) and compute the rows you show from them on every render:

```tsx
const [query, setQuery] = useState('');
const [sortBy, setSortBy] = useState<'name' | 'price'>('name');
const [page, setPage] = useState(1);
const PAGE_SIZE = 5;

const term = query.trim().toLowerCase();
const matches = PRODUCTS
  .filter(p => p.name.toLowerCase().includes(term))
  .sort((a, b) => (sortBy === 'price' ? a.price - b.price : a.name.localeCompare(b.name)));
const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
```

- `.sort` changes the array it is called on. `.filter` already made a new array above, so sorting it is safe. To sort state directly, copy it first: `[...items].sort(…)`.
- When the search or the page size changes, go back to page 1, or the user may land on a page that no longer exists.
- Disable **Previous** on the first page and **Next** on the last.
- Show something useful when nothing matches ("No products match").

### Accessible tables

Use real table elements: `<table>`, `<thead>`, `<th>`, `<tbody>`, `<td>`. A sortable column header tells assistive technology its state with `aria-sort`:

```tsx
<th aria-sort={sortBy === 'name' ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
  <button onClick={() => toggleSort('name')}>Name</button>
</th>
```

### Selecting rows

Store a `Set` (or array) of selected **ids**. "Select all" is checked when every visible row is selected, and **indeterminate** (the dash) when only some are. `indeterminate` can only be set from JavaScript, through a ref:

```tsx
const allRef = useRef<HTMLInputElement>(null);
useEffect(() => {
  if (allRef.current) allRef.current.indeterminate = selected.size > 0 && selected.size < rows.length;
});
```

### Expandable rows and accordions

Keep the **id** of the open item (`string | null`), or a set of ids if several can be open. Give the toggle button `aria-expanded` so screen readers know whether the content is showing.

### Optimistic updates

To make the page feel fast, change the UI **before** the server answers, then undo the change if the request fails:

```tsx
const remove = async (id: number) => {
  const before = items;
  setItems(items.filter(i => i.id !== id));    // optimistic
  try {
    await deleteItem(id);
  } catch {
    setItems(before);                          // roll back
    setError('Could not delete. Please try again.');
  }
};
```

## Detailed lesson notes: data from an API

### Loading, data and error

Every request has three outcomes to show: still loading, the data, or an error. A small union keeps them apart:

```tsx
type State<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };
```

TypeScript only lets you read `data` after you've checked `status === 'success'`, so you can't forget the loading and error cases.

### Fetching in an effect

```tsx
useEffect(() => {
  const controller = new AbortController();
  setState({ status: 'loading' });
  fetch('/api/users', { signal: controller.signal })
    .then(res => {
      if (!res.ok) throw new Error('Request failed: ' + res.status);
      return res.json();
    })
    .then((users: User[]) => setState({ status: 'success', data: users }))
    .catch(err => {
      if (controller.signal.aborted) return;   // we cancelled it: not an error to show
      setState({ status: 'error', message: err.message });
    });
  return () => controller.abort();
}, [reloadCount]);
```

- `fetch` only rejects for network failures. A 404 or 500 still resolves: check `res.ok` yourself.
- The cleanup **aborts** the request when the component unmounts or the effect runs again. That also solves **stale responses**: when the user types "ab" after "a", the "a" request is cancelled, so its late answer can't overwrite the "ab" results.
- To **refresh** or **retry**, change something the effect depends on, like a `reloadCount` number.

### Debouncing

Searching on every key press sends many requests. Wait until the user pauses, about 300 ms:

```tsx
const [query, setQuery] = useState('');
const [debounced, setDebounced] = useState('');
useEffect(() => {
  const id = setTimeout(() => setDebounced(query), 300);
  return () => clearTimeout(id);       // a new key press cancels the old timer
}, [query]);
// fetch when `debounced` changes, not `query`
```

```figure debounce-throttle
```

### Pagination and "load more"

For pages from a server, keep `page` in state and include it in the URL (`/api/posts?page=2`). For "load more", **append** the new results to the old ones, and remember whether there are more to load. Disable the button while a request is running so a double click can't load the same page twice.

### Polling

To refresh data every few seconds, start an interval in an effect and clear it in the cleanup:

```tsx
useEffect(() => {
  const id = setInterval(loadQuote, 5000);
  return () => clearInterval(id);
}, []);
```

### Testing code that fetches

The tests in this level replace `fetch` with a fake one that returns whatever the test needs: data, an error, or a promise that never resolves (to check the loading state). That's why your component should call plain `fetch(url)` and show each state clearly. In your own projects you would do the same with a mocking tool.

## Common mistakes

- Forgetting the error state, or forgetting to check `res.ok`.
- Making the effect function `async` (it must return nothing or a cleanup function).
- Not cancelling requests, so a slow old response replaces newer data.
- Fetching on every key press without a debounce.
- Leaving the "Loading…" message on screen after an error.
