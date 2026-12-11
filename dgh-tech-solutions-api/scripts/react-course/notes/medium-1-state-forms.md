## Level overview

Welcome to the Medium level. In Easy you built single components. Here you build small features: several components that share state, forms with real validation, tables you can sort and page through, data loaded from an API, simple routing, context and your own hooks.

The questions are bigger, so each one takes around 20 minutes. Read the whole question first, then the list of details: the tests check each detail, and the failure messages tell you which one is missing.

For every question, get into the habit of answering three things before you call it done:

1. **State choices.** What is in state, where does it live, and why? What is derived from it instead of stored?
2. **Edge cases.** Empty lists, blank input, a double click, a request that fails or arrives late.
3. **Testing.** How would you prove it works? The tests are a good model: they act like a user (type, click) and check what is on the screen.

## How the preview works at this level

- Questions may have **several files** (tabs above the editor). Import between them with `import { Thing } from './Thing'` (no extension).
- Tests mount a fresh copy of your component **off screen** for each test, sometimes with their own props. That's why some questions ask you to export a component and describe its props with a `type`.
- `localStorage` is **blocked** in the preview (it runs in a sandbox). Questions that need storage pass it in as a parameter, which is good design anyway: it makes the code easy to test.
- Tests have a short time limit. Don't use long timers in your solution (a debounce of 300 ms is fine).

## Detailed lesson notes: designing state

### Keep the minimum in state

Store only what you can't compute. A cart needs its items; the total, the item count and "is the cart empty?" are **derived** and should be calculated during render:

```tsx
type CartItem = { id: number; name: string; priceCents: number; quantity: number };

function Cart({ items }: { items: CartItem[] }) {
  const totalCents = items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0);
  const count = items.reduce((n, i) => n + i.quantity, 0);
  return <p>{count} items · ${(totalCents / 100).toFixed(2)}</p>;
}
```

If you also stored `total` in state, every change would have to update two things, and sooner or later one would be forgotten. Money is easiest to get right in **cents** (whole numbers), formatted only for display.

### Lift state up to the closest common parent

When two components need the same data, move the state to their nearest shared parent and pass it down with props. The children tell the parent about changes through callback props:

```tsx
function ProductPage() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  return (
    <>
      <ProductList products={PRODUCTS} selectedId={selectedId} onSelect={setSelectedId} />
      <ProductDetails product={PRODUCTS.find(p => p.id === selectedId) ?? null} />
    </>
  );
}
```

Store the **id** of the selected item, not a copy of the item: the copy would go stale if the list changed.

```figure react-data-flow
```

### Objects and arrays in state: always make new ones

React compares state by reference. Changing an object in place (`task.done = true`) doesn't tell React anything changed. Make a new array or object instead:

```tsx
setTasks(tasks => tasks.map(t => (t.id === id ? { ...t, done: !t.done } : t))); // update one
setTasks(tasks => tasks.filter(t => t.id !== id));                             // remove one
setTasks(tasks => [...tasks, { id: Date.now(), text, done: false }]);            // add one
```

The **functional update** form `setTasks(tasks => …)` always works on the latest state, even if you call it twice in one click.

### Union types for state that has modes

When a component can be in one of a few situations, describe them with a union instead of several booleans that could contradict each other:

```tsx
type Status = 'idle' | 'loading' | 'success' | 'error';
const [status, setStatus] = useState<Status>('idle');
```

With `isLoading` and `hasError` as two booleans, "loading and error at the same time" is possible. With one union it can't happen.

```figure state-machine
```

### Keeping history (undo)

To undo, keep the previous values in an array. Push the current value before each change, and pop it to undo:

```tsx
const [text, setText] = useState('');
const [history, setHistory] = useState<string[]>([]);

const change = (next: string) => { setHistory(h => [...h, text]); setText(next); };
const undo = () => {
  if (history.length === 0) return;
  setText(history[history.length - 1]);
  setHistory(h => h.slice(0, -1));
};
```

## Detailed lesson notes: forms

### One state object for a form

A form with many fields is easier with one object in state and one change handler:

```tsx
type Values = { name: string; email: string };
const [values, setValues] = useState<Values>({ name: '', email: '' });

const onChange = (e: ChangeEvent<HTMLInputElement>) =>
  setValues(v => ({ ...v, [e.target.name]: e.target.value }));

<input name="email" value={values.email} onChange={onChange} />
```

`ChangeEvent` is imported from `react` as a type: `import { ChangeEvent } from 'react'`.

### Validation: derive the errors

Compute the errors from the values. Decide **when to show** them separately, usually after the first submit or after the user leaves a field:

```tsx
const errors = {
  name: values.name.trim() ? '' : 'Name is required',
  email: values.email.includes('@') ? '' : 'Enter a valid email',
};
const hasErrors = Object.values(errors).some(Boolean);
const [submitted, setSubmitted] = useState(false);

const submit = (e: FormEvent) => {
  e.preventDefault();          // stop the page reload
  setSubmitted(true);
  if (hasErrors) return;
  // send the values…
};

{submitted && errors.email && <p className="error">{errors.email}</p>}
```

Trim text before checking it: `'   '` is not a name. Add `noValidate` to the `<form>` when you show your own messages, so the browser doesn't show its own as well.

### Multi-step forms

Keep one `step` number and all the values in the parent. Each step only shows its own fields; **Back** keeps what was typed because the values live above the steps:

```tsx
const [step, setStep] = useState(1);
const next = () => { if (stepIsValid(step, values)) setStep(s => s + 1); };
```

### Dirty state and reset

A form is **dirty** when its values differ from the starting values. Keep the starting values and compare:

```tsx
const initial = { name: 'Ana', city: 'Denver' };
const [values, setValues] = useState(initial);
const dirty = JSON.stringify(values) !== JSON.stringify(initial);
const reset = () => setValues(initial);
```

### Lists of fields

For a dynamic list (several phone numbers), keep an array of objects with a stable `id`, and use that `id` as the `key`. Using the index as the key breaks when an item in the middle is removed: React reuses the wrong input.

### Files

An `<input type="file">` is uncontrolled: read `e.target.files?.[0]`. To preview an image, `URL.createObjectURL(file)` gives a temporary URL. Release it with `URL.revokeObjectURL(url)` when it is no longer needed, in an effect cleanup.

## Common mistakes

- Storing derived values (totals, filtered lists, "is valid") in state.
- Changing arrays or objects in place instead of making new ones.
- Using the array index as `key` in a list that can be reordered or have items removed.
- Forgetting `e.preventDefault()` in a submit handler: the page reloads and everything is lost.
- Showing every error before the user has typed anything.
