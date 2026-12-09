/**
 * Medium level, questions 26–50: more lists, API requests and effects, routing (a small hash
 * router: the preview can't load packages), context, custom hooks and memoisation.
 */
import { js, question } from './build';
import { testPlus as t } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Intermediate', s);

export const mediumPart2: ReactExercise[] = [
  q({
    n: 26, title: 'Multi-select filters', slug: 'multi-select-filters', topic: 'lists',
    summary: 'Filter a product list by several selected categories at once.',
    question: 'Filter a product list by several selected categories.',
    details: [
      'A checkbox for each category (inside its `<label>`): **Electronics**, **Books**, **Kitchen**, **Garden**',
      'With no category checked, show every product; otherwise show the products in **any** checked category, as `<li>` items with the product name, in the original order',
      'Show a `<p>` reading **Showing 3 of 8**, and a **Clear filters** button that unchecks everything',
    ],
    starter: js`import { useState } from 'react';

type Category = 'Electronics' | 'Books' | 'Kitchen' | 'Garden';
type Product = { name: string; category: Category };

const CATEGORIES: Category[] = ['Electronics', 'Books', 'Kitchen', 'Garden'];
const PRODUCTS: Product[] = [
  { name: 'Headphones', category: 'Electronics' },
  { name: 'Novel', category: 'Books' },
  { name: 'Blender', category: 'Kitchen' },
  { name: 'Hose', category: 'Garden' },
  { name: 'Charger', category: 'Electronics' },
  { name: 'Atlas', category: 'Books' },
  { name: 'Spatula', category: 'Kitchen' },
  { name: 'Rake', category: 'Garden' },
];

export default function App() {
  return <ul>{PRODUCTS.map(p => <li key={p.name}>{p.name}</li>)}</ul>;
}`,
    solution: js`import { useState } from 'react';

type Category = 'Electronics' | 'Books' | 'Kitchen' | 'Garden';
type Product = { name: string; category: Category };

const CATEGORIES: Category[] = ['Electronics', 'Books', 'Kitchen', 'Garden'];
const PRODUCTS: Product[] = [
  { name: 'Headphones', category: 'Electronics' },
  { name: 'Novel', category: 'Books' },
  { name: 'Blender', category: 'Kitchen' },
  { name: 'Hose', category: 'Garden' },
  { name: 'Charger', category: 'Electronics' },
  { name: 'Atlas', category: 'Books' },
  { name: 'Spatula', category: 'Kitchen' },
  { name: 'Rake', category: 'Garden' },
];

export default function App() {
  const [selected, setSelected] = useState<Set<Category>>(new Set());
  const shown = selected.size === 0 ? PRODUCTS : PRODUCTS.filter(p => selected.has(p.category));

  function toggle(c: Category) {
    const next = new Set(selected);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    setSelected(next);
  }

  return (
    <div>
      <fieldset>
        <legend>Categories</legend>
        {CATEGORIES.map(c => (
          <label key={c}>
            <input type="checkbox" checked={selected.has(c)} onChange={() => toggle(c)} /> {c}
          </label>
        ))}
      </fieldset>
      <button onClick={() => setSelected(new Set())}>Clear filters</button>
      <p>Showing {shown.length} of {PRODUCTS.length}</p>
      <ul>{shown.map(p => <li key={p.name}>{p.name}</li>)}</ul>
    </div>
  );
}`,
    tests: [
      t('Shows everything with no filter', js`const v = await fresh();
assertEqual(all(v, 'li').length, 8, 'Products shown');
assert(texts(v, 'p').includes('Showing 8 of 8'), 'Should say "Showing 8 of 8"');`),
      t('Shows products in any checked category', js`const v = await fresh();
await click(field(v, 'Books'));
await click(field(v, 'Garden'));
assertEqual(texts(v, 'li'), ['Novel', 'Hose', 'Atlas', 'Rake'], 'Books or Garden products, in the original order');
assert(texts(v, 'p').includes('Showing 4 of 8'), 'Should say "Showing 4 of 8"');
await click(field(v, 'Books'));
assertEqual(texts(v, 'li'), ['Hose', 'Rake'], 'After unchecking Books');`),
      t('Clear filters', js`const v = await fresh();
await click(field(v, 'Kitchen'));
await click(button(v, 'Clear filters'));
assertEqual(field(v, 'Kitchen').checked, false, 'Kitchen unchecked');
assertEqual(all(v, 'li').length, 8, 'Everything shown again');`),
    ],
    hints: ['Store the checked categories (an array or a `Set`). A new `Set` must be created for each change so React sees new state.', '"Any checked category" is `selected.has(product.category)`.'],
  }),
  q({
    n: 27, title: 'Cart totals', slug: 'cart-totals', topic: 'lists',
    summary: 'Calculate each line total and the order total from prices and quantities.',
    question: 'Calculate each line total and the overall total from item prices and quantities.',
    details: [
      'A table with one row per item: name, unit price, a quantity input (`aria-label="Quantity for <name>"`, `min="0"`) and the line total',
      'Format money as **$59.97** (two decimals). A `<tfoot>` row shows **Total** and the overall total',
      'Do the maths in cents (whole numbers) so totals like 3 × $0.10 come out exactly. Empty or negative quantities count as 0',
    ],
    starter: js`import { useState } from 'react';

type Item = { name: string; price: number; quantity: number };

const START: Item[] = [
  { name: 'Notebook', price: 19.99, quantity: 3 },
  { name: 'Pen', price: 0.1, quantity: 3 },
  { name: 'Backpack', price: 45, quantity: 1 },
];

export default function App() {
  return (
    <table>
      <tbody>
        {START.map(i => <tr key={i.name}><td>{i.name}</td></tr>)}
      </tbody>
    </table>
  );
}`,
    solution: js`import { useState } from 'react';

type Item = { name: string; price: number; quantity: number };

const START: Item[] = [
  { name: 'Notebook', price: 19.99, quantity: 3 },
  { name: 'Pen', price: 0.1, quantity: 3 },
  { name: 'Backpack', price: 45, quantity: 1 },
];

const cents = (amount: number) => Math.round(amount * 100);
const money = (c: number) => '$' + (c / 100).toFixed(2);

export default function App() {
  const [items, setItems] = useState(START);
  const lineCents = (i: Item) => cents(i.price) * Math.max(0, i.quantity || 0);
  const total = items.reduce((sum, i) => sum + lineCents(i), 0);

  return (
    <table>
      <thead>
        <tr><th>Item</th><th>Price</th><th>Quantity</th><th>Line total</th></tr>
      </thead>
      <tbody>
        {items.map(i => (
          <tr key={i.name}>
            <td>{i.name}</td>
            <td>{money(cents(i.price))}</td>
            <td>
              <input
                type="number"
                min="0"
                aria-label={'Quantity for ' + i.name}
                value={Number.isNaN(i.quantity) ? '' : i.quantity}
                onChange={e => setItems(items.map(x => (x.name === i.name ? { ...x, quantity: e.target.valueAsNumber } : x)))}
              />
            </td>
            <td>{money(lineCents(i))}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr><td colSpan={3}>Total</td><td>{money(total)}</td></tr>
      </tfoot>
    </table>
  );
}`,
    tests: [
      t('Shows line totals and the total', js`const v = await fresh();
const rows = all(v, 'tbody tr');
assertEqual(rows.map(r => txt(r.cells[r.cells.length - 1])), ['$59.97', '$0.30', '$45.00'], 'Line totals');
const foot = one(v, 'tfoot', 'the table footer');
assert(txt(foot).includes('Total') && txt(foot).includes('$105.27'), 'The footer should show the total $105.27, got: ' + txt(foot));`),
      t('Totals follow the quantities', js`const v = await fresh();
await typeInto(field(v, 'Quantity for Backpack'), '2');
await typeInto(field(v, 'Quantity for Notebook'), '');
const rows = all(v, 'tbody tr');
assertEqual(rows.map(r => txt(r.cells[r.cells.length - 1])), ['$0.00', '$0.30', '$90.00'], 'Line totals');
assert(txt(one(v, 'tfoot')).includes('$90.30'), 'Total after the changes, got: ' + txt(one(v, 'tfoot')));`),
      t('Negative quantities count as zero', js`const v = await fresh();
await typeInto(field(v, 'Quantity for Pen'), '-4');
assert(txt(one(v, 'tfoot')).includes('$104.97'), 'A negative quantity should add nothing, got: ' + txt(one(v, 'tfoot')));`),
    ],
    hints: ['`Math.round(price * 100)` turns a price into whole cents.', 'Totals are derived: compute them with `reduce` during render, never store them in state.'],
  }),
  q({
    n: 28, title: 'Optimistic delete', slug: 'optimistic-delete', topic: 'lists',
    summary: 'Remove an item straight away, and put it back with an error if the request fails.',
    question: 'Remove an item from the UI immediately, then restore it and show an error if the simulated request fails.',
    details: [
      '`ItemList` takes `initialItems` (`{ id, name }[]`) and `deleteItem(id)`, which returns a promise (the simulated request)',
      'Each `<li>` shows the name and a **Delete** button. Clicking it removes the item **at once**, before the request finishes',
      'If the request fails, put the item back **in its original position** and show `<p role="alert">` **Couldn\'t delete <name>. It has been restored.**',
      '`App` uses a fake request that waits 500 ms and fails for any item called "Locked file"',
    ],
    exports: ['ItemList'],
    starter: js`import { useState } from 'react';

type Item = { id: number; name: string };
type Props = { initialItems: Item[]; deleteItem: (id: number) => Promise<void> };

export function ItemList({ initialItems, deleteItem }: Props) {
  return <ul>{initialItems.map(i => <li key={i.id}>{i.name}</li>)}</ul>;
}

const ITEMS: Item[] = [
  { id: 1, name: 'Report.pdf' },
  { id: 2, name: 'Locked file' },
  { id: 3, name: 'Photo.jpg' },
];

function fakeDelete(id: number) {
  return new Promise<void>((resolve, reject) =>
    setTimeout(() => (id === 2 ? reject(new Error('Locked')) : resolve()), 500),
  );
}

export default function App() {
  return <ItemList initialItems={ITEMS} deleteItem={fakeDelete} />;
}`,
    solution: js`import { useState } from 'react';

type Item = { id: number; name: string };
type Props = { initialItems: Item[]; deleteItem: (id: number) => Promise<void> };

export function ItemList({ initialItems, deleteItem }: Props) {
  const [items, setItems] = useState(initialItems);
  const [error, setError] = useState('');

  async function remove(item: Item) {
    const index = items.findIndex(i => i.id === item.id);
    setError('');
    setItems(current => current.filter(i => i.id !== item.id));
    try {
      await deleteItem(item.id);
    } catch {
      setItems(current => {
        const next = [...current];
        next.splice(Math.min(index, next.length), 0, item);
        return next;
      });
      setError("Couldn't delete " + item.name + '. It has been restored.');
    }
  }

  return (
    <div>
      {error && <p role="alert">{error}</p>}
      <ul>
        {items.map(i => (
          <li key={i.id}>
            {i.name} <button onClick={() => remove(i)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const ITEMS: Item[] = [
  { id: 1, name: 'Report.pdf' },
  { id: 2, name: 'Locked file' },
  { id: 3, name: 'Photo.jpg' },
];

function fakeDelete(id: number) {
  return new Promise<void>((resolve, reject) =>
    setTimeout(() => (id === 2 ? reject(new Error('Locked')) : resolve()), 500),
  );
}

export default function App() {
  return <ItemList initialItems={ITEMS} deleteItem={fakeDelete} />;
}`,
    tests: [
      t('Removes the item before the request finishes', js`const ItemList = component('ItemList');
const req = deferred();
let asked = null;
const v = await render(h(ItemList, { initialItems: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], deleteItem: id => { asked = id; return req.promise; } }));
await click(button(all(v, 'li')[0], 'Delete'));
assertEqual(asked, 1, 'deleteItem should get the id');
assertEqual(all(v, 'li').map(li => txt(li).replace(' Delete', '')), ['B'], 'Items while the request is running');
req.resolve();
await tick(10);
assertEqual(all(v, 'li').length, 1, 'Items after the request succeeds');
assertEqual(all(v, '[role="alert"]').length, 0, 'No error after success');`),
      t('Restores the item in place when the request fails', js`const ItemList = component('ItemList');
const req = deferred();
const v = await render(h(ItemList, { initialItems: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }], deleteItem: () => req.promise }));
await click(button(all(v, 'li')[1], 'Delete'));
req.reject(new Error('nope'));
await tick(10);
assertEqual(all(v, 'li').map(li => txt(li).replace(' Delete', '')), ['A', 'B', 'C'], 'Items after the failure');
assertEqual(texts(v, '[role="alert"]'), ["Couldn't delete B. It has been restored."], 'Error message');`),
      t('Another delete during a failing request keeps both changes', js`const ItemList = component('ItemList');
const first = deferred();
const v = await render(h(ItemList, { initialItems: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }], deleteItem: id => (id === 1 ? first.promise : Promise.resolve()) }));
await click(button(all(v, 'li')[0], 'Delete'));
await click(button(all(v, 'li')[1], 'Delete'));
first.reject(new Error('nope'));
await tick(10);
assertEqual(all(v, 'li').map(li => txt(li).replace(' Delete', '')), ['A', 'B'], 'A restored, C still deleted');`),
    ],
    hints: [
      'Remember the item and its index, remove it, then `await` the request inside `try`/`catch`.',
      'Use the functional form `setItems(current => ...)` when restoring: other deletes may have happened while waiting.',
    ],
  }),
  q({
    n: 29, title: 'Reorder with buttons', slug: 'move-up-down', topic: 'lists',
    summary: 'Change the order of list items with Move up and Move down buttons.',
    question: 'Add "Move up" and "Move down" controls to change the order of list items.',
    details: [
      'Show the items **Milk**, **Bread**, **Eggs**, **Butter** as `<li>`s. Each has a **Move up** and a **Move down** button with `aria-label`s like **Move Bread up** / **Move Bread down**',
      'Moving swaps the item with its neighbour. Disable **Move up** on the first item and **Move down** on the last',
      'After a move, show `<p role="status">` **Bread moved to position 1 of 4** for screen-reader users',
    ],
    starter: js`import { useState } from 'react';

export default function App() {
  const [items, setItems] = useState(['Milk', 'Bread', 'Eggs', 'Butter']);
  return <ol>{items.map(item => <li key={item}>{item}</li>)}</ol>;
}`,
    solution: js`import { useState } from 'react';

export default function App() {
  const [items, setItems] = useState(['Milk', 'Bread', 'Eggs', 'Butter']);
  const [message, setMessage] = useState('');

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    setMessage(items[index] + ' moved to position ' + (target + 1) + ' of ' + items.length);
  }

  return (
    <div>
      <ol>
        {items.map((item, i) => (
          <li key={item}>
            {item}{' '}
            <button aria-label={'Move ' + item + ' up'} disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
            <button aria-label={'Move ' + item + ' down'} disabled={i === items.length - 1} onClick={() => move(i, 1)}>Move down</button>
          </li>
        ))}
      </ol>
      <p role="status">{message}</p>
    </div>
  );
}`,
    tests: [
      t('Moves items up and down', js`const v = await fresh();
const order = () => all(v, 'li').map(li => li.firstChild.textContent.trim());
await click(one(v, '[aria-label="Move Bread up"]'));
assertEqual(order(), ['Bread', 'Milk', 'Eggs', 'Butter'], 'After moving Bread up');
await click(one(v, '[aria-label="Move Milk down"]'));
assertEqual(order(), ['Bread', 'Eggs', 'Milk', 'Butter'], 'After moving Milk down');`),
      t('Ends are disabled', js`const v = await fresh();
assertEqual(one(v, '[aria-label="Move Milk up"]').disabled, true, 'Move up on the first item');
assertEqual(one(v, '[aria-label="Move Butter down"]').disabled, true, 'Move down on the last item');
assertEqual(one(v, '[aria-label="Move Eggs up"]').disabled, false, 'Move up on a middle item');`),
      t('Announces the new position', js`const v = await fresh();
await click(one(v, '[aria-label="Move Eggs down"]'));
assertEqual(txt(one(v, '[role="status"]')), 'Eggs moved to position 4 of 4', 'Announcement');`),
    ],
    hints: ['Copy the array, swap two positions with destructuring `[a[i], a[j]] = [a[j], a[i]]`, then set the copy.', 'A `role="status"` element is read aloud by screen readers when its text changes.'],
  }),
  q({
    n: 30, title: 'Loading, empty, error and success', slug: 'results-states', topic: 'lists',
    summary: 'One results component that handles every state a request can be in.',
    question: 'Build a results component that displays loading, empty, error, and success states.',
    details: [
      '`Results` takes a `state` prop typed as a union: `{ status: "loading" }`, `{ status: "error"; message: string }` or `{ status: "success"; items: string[] }`, plus `onRetry()`',
      'Loading: `<p role="status">` **Loading results…**. Error: `<p role="alert">` with the message and a **Try again** button that calls `onRetry`',
      'Success with items: a `<ul>` of them. Success with no items: `<p>` **No results found**',
      '`App` shows buttons **Loading**, **Error**, **Empty** and **Success** that switch between example states',
    ],
    exports: ['Results'],
    starter: js`import { useState } from 'react';

export function Results() {
  return <p>Loading results…</p>;
}

export default function App() {
  return <Results />;
}`,
    solution: js`import { useState } from 'react';

type ResultsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; items: string[] };

export function Results({ state, onRetry }: { state: ResultsState; onRetry: () => void }) {
  switch (state.status) {
    case 'loading':
      return <p role="status">Loading results…</p>;
    case 'error':
      return (
        <div>
          <p role="alert">{state.message}</p>
          <button onClick={onRetry}>Try again</button>
        </div>
      );
    case 'success':
      return state.items.length === 0
        ? <p>No results found</p>
        : <ul>{state.items.map(item => <li key={item}>{item}</li>)}</ul>;
  }
}

const EXAMPLES: Record<string, ResultsState> = {
  Loading: { status: 'loading' },
  Error: { status: 'error', message: 'The server is not responding.' },
  Empty: { status: 'success', items: [] },
  Success: { status: 'success', items: ['First result', 'Second result'] },
};

export default function App() {
  const [state, setState] = useState<ResultsState>(EXAMPLES.Loading);
  return (
    <div>
      {Object.keys(EXAMPLES).map(name => (
        <button key={name} onClick={() => setState(EXAMPLES[name])}>{name}</button>
      ))}
      <Results state={state} onRetry={() => setState(EXAMPLES.Loading)} />
    </div>
  );
}`,
    tests: [
      t('Loading and error states', js`const Results = component('Results');
let v = await render(h(Results, { state: { status: 'loading' }, onRetry: () => {} }));
assertEqual(texts(v, '[role="status"]'), ['Loading results…'], 'Loading');
let retries = 0;
v = await render(h(Results, { state: { status: 'error', message: 'Server down' }, onRetry: () => { retries++; } }));
assertEqual(texts(v, '[role="alert"]'), ['Server down'], 'Error message');
await click(button(v, 'Try again'));
assertEqual(retries, 1, 'onRetry calls');`),
      t('Empty and success states', js`const Results = component('Results');
let v = await render(h(Results, { state: { status: 'success', items: [] }, onRetry: () => {} }));
assertEqual(texts(v, 'p'), ['No results found'], 'Empty');
v = await render(h(Results, { state: { status: 'success', items: ['a', 'b'] }, onRetry: () => {} }));
assertEqual(texts(v, 'li'), ['a', 'b'], 'Items');
assertEqual(all(v, '[role="status"], [role="alert"]').length, 0, 'No loading or error text with results');`),
      t('App switches between the states', js`const v = await fresh();
await click(button(v, 'Empty'));
assert(texts(v, 'p').includes('No results found'), 'Empty button');
await click(button(v, 'Error'));
assertEqual(all(v, '[role="alert"]').length, 1, 'Error button');
await click(button(v, 'Try again'));
assertEqual(all(v, '[role="status"]').length, 1, 'Try again shows loading');`),
    ],
    hints: ['A *discriminated union* (each shape has a different `status`) lets TypeScript know `message` exists only in the error state.', 'A `switch` on `state.status` handles each case once.'],
  }),
  q({
    n: 31, title: 'Fetch users with every state', slug: 'fetch-users-states', topic: 'api',
    summary: 'Fetch users and handle loading, failure and success properly.',
    question: 'Fetch users from a public API and display loading, error, and success states.',
    details: [
      'When the component appears, fetch `https://jsonplaceholder.typicode.com/users`',
      'While waiting: `<p role="status">` **Loading users…**. On success: a `<ul>` of names',
      'If the request fails or the response isn\'t OK (`response.ok` is false, such as a 500), show `<p role="alert">` **Could not load users**',
    ],
    starter: js`import { useEffect, useState } from 'react';

type User = { id: number; name: string };

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => {
    fetch('https://jsonplaceholder.typicode.com/users')
      .then(r => r.json())
      .then(setUsers);
  }, []);
  return <ul>{users.map(u => <li key={u.id}>{u.name}</li>)}</ul>;
}`,
    solution: js`import { useEffect, useState } from 'react';

type User = { id: number; name: string };
type State = { status: 'loading' } | { status: 'error' } | { status: 'success'; users: User[] };

export default function App() {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch('https://jsonplaceholder.typicode.com/users');
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const users: User[] = await response.json();
        if (active) setState({ status: 'success', users });
      } catch {
        if (active) setState({ status: 'error' });
      }
    }
    load();
    return () => { active = false; };
  }, []);

  if (state.status === 'loading') return <p role="status">Loading users…</p>;
  if (state.status === 'error') return <p role="alert">Could not load users</p>;
  return <ul>{state.users.map(u => <li key={u.id}>{u.name}</li>)}</ul>;
}`,
    tests: [
      t('Loading, then the names', js`await withFetch(async url => json([{ id: 1, name: 'Leanne' }, { id: 2, name: 'Ervin' }]), async calls => {
  const v = mount(h(appModule().default));
  assertEqual(texts(v, '[role="status"]'), ['Loading users…'], 'While waiting');
  await tick(20);
  assert(calls[0] && calls[0].url.includes('jsonplaceholder.typicode.com/users'), 'Should fetch the users URL');
  assertEqual(texts(v, 'li'), ['Leanne', 'Ervin'], 'Names');
  assertEqual(all(v, '[role="status"]').length, 0, 'The loading text should be gone');
});`),
      t('A 500 response is an error', js`await withFetch(async () => json({ message: 'boom' }, 500), async () => {
  const v = await fresh();
  await tick(20);
  assertEqual(texts(v, '[role="alert"]'), ['Could not load users'], 'Error for a 500 response');
});`),
      t('A network failure is an error', js`await withFetch(() => Promise.reject(new TypeError('Failed to fetch')), async () => {
  const v = await fresh();
  await tick(20);
  assertEqual(texts(v, '[role="alert"]'), ['Could not load users'], 'Error for a failed request');
});`),
    ],
    hints: ['`fetch` only rejects for network failures; check `response.ok` yourself for HTTP errors.', 'Good habit: set a flag `let active = true` in the effect and turn it off in the cleanup, and only set state while it is true. Then a response that arrives after the component is gone (or after something newer was requested) is ignored.'],
  }),
  q({
    n: 32, title: 'Debounced API search', slug: 'debounced-api-search', topic: 'api',
    summary: 'Search an API as the user types, without a request for every keystroke.',
    question: 'Fetch results based on a search term and avoid sending a request for every keystroke.',
    details: [
      '`ProductSearch` takes `delay` (milliseconds, default 400). It has an input with `aria-label="Search products"`',
      'Only after the text has stayed the same for `delay` ms, fetch `https://dummyjson.com/products/search?q=<term>` (trim the term and encode it with `encodeURIComponent`). The response looks like `{ "products": [{ "id": 1, "title": "Phone" }] }`',
      'Show the titles as `<li>` items. An empty term clears the results and sends nothing',
    ],
    exports: ['ProductSearch'],
    starter: js`import { useEffect, useState } from 'react';

export function ProductSearch({ delay = 400 }: { delay?: number }) {
  const [term, setTerm] = useState('');
  return <input aria-label="Search products" value={term} onChange={e => setTerm(e.target.value)} />;
}

export default function App() {
  return <ProductSearch />;
}`,
    solution: js`import { useEffect, useState } from 'react';

type Product = { id: number; title: string };

export function ProductSearch({ delay = 400 }: { delay?: number }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Product[]>([]);

  useEffect(() => {
    const query = term.trim();
    if (!query) {
      setResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const response = await fetch('https://dummyjson.com/products/search?q=' + encodeURIComponent(query));
      const data: { products: Product[] } = await response.json();
      if (active) setResults(data.products);
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, delay]);

  return (
    <div>
      <input aria-label="Search products" value={term} onChange={e => setTerm(e.target.value)} />
      <ul>{results.map(p => <li key={p.id}>{p.title}</li>)}</ul>
    </div>
  );
}

export default function App() {
  return <ProductSearch />;
}`,
    tests: [
      t('Sends one request after typing stops', js`const ProductSearch = component('ProductSearch');
await withFetch(async url => json({ products: [{ id: 1, title: 'Phone case' }] }), async calls => {
  const v = await render(h(ProductSearch, { delay: 40 }));
  for (const text of ['p', 'ph', 'pho', 'phone']) { await typeInto(field(v, 'Search products'), text); await tick(5); }
  assertEqual(calls.length, 0, 'Requests while still typing');
  await tick(80);
  assertEqual(calls.map(c => c.url), ['https://dummyjson.com/products/search?q=phone'], 'Requests after typing stops');
  assertEqual(texts(v, 'li'), ['Phone case'], 'Results');
});`),
      t('Encodes the term and ignores blank searches', js`const ProductSearch = component('ProductSearch');
await withFetch(async () => json({ products: [] }), async calls => {
  const v = await render(h(ProductSearch, { delay: 20 }));
  await typeInto(field(v, 'Search products'), '   ');
  await tick(50);
  assertEqual(calls.length, 0, 'Requests for a blank term');
  await typeInto(field(v, 'Search products'), ' red & blue ');
  await tick(50);
  assertEqual(calls.map(c => c.url), ['https://dummyjson.com/products/search?q=red%20%26%20blue'], 'Encoded, trimmed URL');
});`),
      t('Clearing the input clears the results', js`const ProductSearch = component('ProductSearch');
await withFetch(async () => json({ products: [{ id: 1, title: 'Lamp' }] }), async calls => {
  const v = await render(h(ProductSearch, { delay: 20 }));
  await typeInto(field(v, 'Search products'), 'lamp');
  await tick(50);
  assertEqual(texts(v, 'li'), ['Lamp'], 'Results');
  await typeInto(field(v, 'Search products'), '');
  await tick(50);
  assertEqual(texts(v, 'li'), [], 'Results after clearing');
  assertEqual(calls.length, 1, 'Requests in total');
});`),
    ],
    hints: ['Start a `setTimeout` in an effect that depends on the term; the cleanup clears it, so only the last keystroke\'s timer survives.', 'Also ignore a response that arrives after the term has changed.'],
  }),
  q({
    n: 33, title: 'Refresh button', slug: 'refresh-data', topic: 'api',
    summary: 'Fetch the latest data on demand and show that a request is in progress.',
    question: 'Add a refresh button that fetches the latest data and shows when the request is in progress.',
    details: [
      'On load, fetch `https://dummyjson.com/quotes/random` (it returns `{ "quote": "...", "author": "..." }`) and show `<blockquote>` with the quote and a `<p>` with **— <author>**',
      'A **Refresh** button fetches again. While any request is running, the button reads **Refreshing…**, is disabled, and the quote area has `aria-busy="true"`',
      'Keep showing the old quote while refreshing (don\'t blank the page)',
    ],
    starter: js`import { useEffect, useState } from 'react';

type Quote = { quote: string; author: string };

export default function App() {
  return <button>Refresh</button>;
}`,
    solution: js`import { useCallback, useEffect, useState } from 'react';

type Quote = { quote: string; author: string };

export default function App() {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('https://dummyjson.com/quotes/random');
      setQuote(await response.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div aria-busy={loading}>
        {quote && (
          <>
            <blockquote>{quote.quote}</blockquote>
            <p>— {quote.author}</p>
          </>
        )}
      </div>
      <button onClick={load} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>
  );
}`,
    tests: [
      t('Loads a quote', js`await withFetch(async () => json({ quote: 'Stay curious.', author: 'Ada' }), async calls => {
  const v = await fresh();
  await tick(20);
  assertEqual(calls[0] && calls[0].url, 'https://dummyjson.com/quotes/random', 'URL');
  assertEqual(txt(one(v, 'blockquote')), 'Stay curious.', 'Quote');
  assert(texts(v, 'p').includes('— Ada'), 'Author line');
});`),
      t('Shows progress while refreshing and keeps the old quote', js`let n = 0;
const second = deferred();
await withFetch(() => (++n === 1 ? Promise.resolve(json({ quote: 'One', author: 'A' })) : second.promise), async calls => {
  const v = await fresh();
  await tick(20);
  await click(button(v, 'Refresh'));
  const b = all(v, 'button')[0];
  assertEqual([txt(b), b.disabled], ['Refreshing…', true], 'Button while refreshing');
  assert(v.querySelector('[aria-busy="true"]'), 'The quote area should have aria-busy="true" while refreshing');
  assertEqual(txt(one(v, 'blockquote')), 'One', 'The old quote stays visible');
  second.resolve(json({ quote: 'Two', author: 'B' }));
  await tick(20);
  assertEqual(txt(one(v, 'blockquote')), 'Two', 'New quote');
  assertEqual(button(v, 'Refresh').disabled, false, 'Button enabled again');
  assertEqual(calls.length, 2, 'Requests');
});`),
    ],
    hints: ['Put the fetch in one function used by both the effect and the button.', 'Set `loading` to false in a `finally` block so it also resets after an error.'],
  }),
  q({
    n: 34, title: 'Fetch item details', slug: 'fetch-details', topic: 'api',
    summary: 'Show a list, and fetch an item\'s details when it is selected.',
    question: 'Display a list of items and fetch details when the user selects one.',
    details: [
      'Show buttons for three posts: **Post 1**, **Post 2**, **Post 3** (ids 1, 2, 3)',
      'Selecting one fetches `https://jsonplaceholder.typicode.com/posts/<id>` and shows its `title` in an `<h2>` and `body` in a `<p>`. Before any selection, show `<p>` **Choose a post**',
      'While loading, show `<p role="status">` **Loading post…**; on failure, `<p role="alert">` **Could not load the post**',
    ],
    starter: js`import { useEffect, useState } from 'react';

export default function App() {
  return (
    <div>
      <button>Post 1</button>
      <button>Post 2</button>
      <button>Post 3</button>
      <p>Choose a post</p>
    </div>
  );
}`,
    solution: js`import { useEffect, useState } from 'react';

type Post = { id: number; title: string; body: string };
type State = { status: 'idle' } | { status: 'loading' } | { status: 'error' } | { status: 'success'; post: Post };

export default function App() {
  const [id, setId] = useState<number | null>(null);
  const [state, setState] = useState<State>({ status: 'idle' });

  useEffect(() => {
    if (id === null) return;
    let active = true;
    setState({ status: 'loading' });
    fetch('https://jsonplaceholder.typicode.com/posts/' + id)
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then((post: Post) => { if (active) setState({ status: 'success', post }); })
      .catch(() => { if (active) setState({ status: 'error' }); });
    return () => { active = false; };
  }, [id]);

  return (
    <div>
      {[1, 2, 3].map(n => (
        <button key={n} aria-pressed={n === id} onClick={() => setId(n)}>Post {n}</button>
      ))}
      {state.status === 'idle' && <p>Choose a post</p>}
      {state.status === 'loading' && <p role="status">Loading post…</p>}
      {state.status === 'error' && <p role="alert">Could not load the post</p>}
      {state.status === 'success' && (
        <article>
          <h2>{state.post.title}</h2>
          <p>{state.post.body}</p>
        </article>
      )}
    </div>
  );
}`,
    tests: [
      t('Fetches the selected post', js`const req = deferred();
await withFetch(() => req.promise, async calls => {
  const v = await fresh();
  assert(texts(v, 'p').includes('Choose a post'), 'Before selecting');
  assertEqual(calls.length, 0, 'Requests before selecting');
  await click(button(v, 'Post 2'));
  assertEqual(calls.map(c => c.url), ['https://jsonplaceholder.typicode.com/posts/2'], 'Requests');
  await waitFor(() => texts(v, '[role="status"]').includes('Loading post…'), 'While loading, the page should show "Loading post…"');
  req.resolve(json({ id: 2, title: 'Second', body: 'Body two' }));
  await tick(20);
  assertEqual(txt(one(v, 'h2')), 'Second', 'Title');
  assert(texts(v, 'p').includes('Body two'), 'Body');
});`),
      t('Shows an error for a failed request', js`await withFetch(async () => json({}, 404), async () => {
  const v = await fresh();
  await click(button(v, 'Post 3'));
  await tick(20);
  assertEqual(texts(v, '[role="alert"]'), ['Could not load the post'], 'Error');
});`),
    ],
    hints: ['Store the selected id; an effect that depends on it does the fetching.', 'Model the request as one state value with a `status`, so loading, error and data can\'t disagree.'],
  }),
  q({
    n: 35, title: 'Ignore stale responses', slug: 'stale-requests', topic: 'api',
    summary: 'Make sure a slow, older response never replaces newer search results.',
    question: 'Ensure that a slow response for an earlier search does not replace newer search results.',
    details: [
      'An input with `aria-label="Search"`. Every change (non-empty, trimmed) fetches `https://dummyjson.com/products/search?q=<term>` straight away (no debounce in this question)',
      'Show the titles from `{ "products": [{ "id", "title" }] }` as `<li>` items',
      'Responses can arrive in any order: only the response for the **current** term may update the list. Also abort the previous request with an `AbortController` (pass its `signal` to `fetch`)',
    ],
    starter: js`import { useEffect, useState } from 'react';

type Product = { id: number; title: string };

export default function App() {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Product[]>([]);

  useEffect(() => {
    if (!term.trim()) return;
    fetch('https://dummyjson.com/products/search?q=' + encodeURIComponent(term.trim()))
      .then(r => r.json())
      .then(data => setResults(data.products));
  }, [term]);

  return (
    <div>
      <input aria-label="Search" value={term} onChange={e => setTerm(e.target.value)} />
      <ul>{results.map(p => <li key={p.id}>{p.title}</li>)}</ul>
    </div>
  );
}`,
    solution: js`import { useEffect, useState } from 'react';

type Product = { id: number; title: string };

export default function App() {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Product[]>([]);

  useEffect(() => {
    const query = term.trim();
    if (!query) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    let active = true;
    fetch('https://dummyjson.com/products/search?q=' + encodeURIComponent(query), { signal: controller.signal })
      .then(r => r.json())
      .then((data: { products: Product[] }) => { if (active) setResults(data.products); })
      .catch(error => { if (error.name !== 'AbortError') console.warn(error); });
    return () => {
      active = false;
      controller.abort();
    };
  }, [term]);

  return (
    <div>
      <input aria-label="Search" value={term} onChange={e => setTerm(e.target.value)} />
      <ul>{results.map(p => <li key={p.id}>{p.title}</li>)}</ul>
    </div>
  );
}`,
    tests: [
      t('A slow old response does not replace newer results', js`const pending = {};
await withFetch((url, init) => {
  const d = deferred();
  if (init.signal) init.signal.addEventListener('abort', () => d.reject(new DOMException('The request was aborted', 'AbortError')));
  pending[decodeURIComponent(url.split('q=')[1])] = d;
  return d.promise;
}, async () => {
  const v = await fresh();
  await typeInto(field(v, 'Search'), 'ph');
  await typeInto(field(v, 'Search'), 'phone');
  pending['phone'].resolve(json({ products: [{ id: 2, title: 'Phone' }] }));
  await tick(10);
  pending['ph'].resolve(json({ products: [{ id: 1, title: 'Photo frame' }] }));
  await tick(10);
  assertEqual(texts(v, 'li'), ['Phone'], 'Results after the old response arrives last');
});`),
      t('Aborts the previous request', js`const signals = [];
await withFetch((url, init) => { signals.push(init.signal); return new Promise(() => {}); }, async () => {
  const v = await fresh();
  await typeInto(field(v, 'Search'), 'a');
  await typeInto(field(v, 'Search'), 'ab');
  assert(signals[0] instanceof AbortSignal, 'Pass an AbortController signal to fetch: fetch(url, { signal })');
  assertEqual(signals.map(s => s.aborted), [true, false], 'Aborted requests (the old one only)');
});`),
      t('Shows results for the current term', js`await withFetch(async url => json({ products: [{ id: 1, title: 'Result for ' + decodeURIComponent(url.split('q=')[1]) }] }), async () => {
  const v = await fresh();
  await typeInto(field(v, 'Search'), 'lamp');
  await tick(20);
  assertEqual(texts(v, 'li'), ['Result for lamp'], 'Results');
});`),
    ],
    hints: [
      'Each effect run is one request. Its cleanup runs when the term changes: that is where you mark the request as stale.',
      '`const controller = new AbortController()`, `fetch(url, { signal: controller.signal })`, and `controller.abort()` in the cleanup. An aborted fetch rejects with an `AbortError`: ignore that one.',
    ],
  }),
  q({
    n: 36, title: 'Retry on error', slug: 'retry-request', topic: 'api',
    summary: 'Let the user repeat a failed request.',
    question: 'Add a retry button that repeats a failed API request.',
    details: [
      'Fetch `https://jsonplaceholder.typicode.com/todos/1` on load and show its `title` in a `<p>`',
      'If the request fails (network error or a response that isn\'t OK), show `<p role="alert">` **Something went wrong** and a **Retry** button',
      '**Retry** sends the request again, showing `<p role="status">` **Loading…** while it runs. Clear the error when the retry succeeds',
    ],
    starter: js`import { useEffect, useState } from 'react';

export default function App() {
  return <p role="status">Loading…</p>;
}`,
    solution: js`import { useEffect, useState } from 'react';

type State = { status: 'loading' } | { status: 'error' } | { status: 'success'; title: string };

export default function App() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    fetch('https://jsonplaceholder.typicode.com/todos/1')
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then((todo: { title: string }) => { if (active) setState({ status: 'success', title: todo.title }); })
      .catch(() => { if (active) setState({ status: 'error' }); });
    return () => { active = false; };
  }, [attempt]);

  if (state.status === 'loading') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <div>
        <p role="alert">Something went wrong</p>
        <button onClick={() => setAttempt(a => a + 1)}>Retry</button>
      </div>
    );
  }
  return <p>{state.title}</p>;
}`,
    tests: [
      t('Shows the error, then retries successfully', js`let n = 0;
await withFetch(async () => (++n === 1 ? json({}, 503) : json({ title: 'Buy milk' })), async calls => {
  const v = await fresh();
  await tick(20);
  assertEqual(texts(v, '[role="alert"]'), ['Something went wrong'], 'Error after a 503');
  await click(button(v, 'Retry'));
  await tick(20);
  assertEqual(calls.length, 2, 'Requests after Retry');
  assertEqual(calls[1].url, 'https://jsonplaceholder.typicode.com/todos/1', 'Retry URL');
  assert(texts(v, 'p').includes('Buy milk'), 'The title after a successful retry');
  assertEqual(all(v, '[role="alert"]').length, 0, 'The error should be gone');
});`),
      t('Shows loading during the retry, and can fail again', js`let n = 0;
const third = deferred();
await withFetch(() => (++n < 3 ? Promise.reject(new TypeError('offline')) : third.promise), async () => {
  const v = await fresh();
  await tick(20);
  await click(button(v, 'Retry'));
  await tick(20);
  assertEqual(texts(v, '[role="alert"]'), ['Something went wrong'], 'Error after the second failure');
  await click(button(v, 'Retry'));
  assertEqual(texts(v, '[role="status"]'), ['Loading…'], 'Loading during the retry');
  third.resolve(json({ title: 'Done' }));
  await tick(20);
  assert(texts(v, 'p').includes('Done'), 'Title after the third attempt');
});`),
    ],
    hints: ['A counter in state (`attempt`) that the effect depends on makes "run the effect again" easy: Retry just adds 1.', 'Check `response.ok`: `fetch` doesn\'t reject on HTTP errors.'],
  }),
  q({
    n: 37, title: 'Paginated API data', slug: 'paginated-api', topic: 'api',
    summary: 'Fetch one page of results at a time and move between pages.',
    question: 'Fetch one page of results at a time and update the UI when the user changes pages.',
    details: [
      'Fetch `https://dummyjson.com/products?limit=5&skip=<n>` for the current page (page 1 → skip 0, page 2 → skip 5…). The response is `{ "products": [{ "id", "title" }], "total": 23 }`',
      'Show the titles as `<li>` items, a `<p>` reading **Page 2 of 5** (from `total`), and **Previous** / **Next** buttons disabled at the ends and while a page is loading',
      'While loading, show `<p role="status">` **Loading…** and keep the previous page\'s items on screen',
    ],
    starter: js`import { useEffect, useState } from 'react';

const PAGE_SIZE = 5;

export default function App() {
  return <button>Next</button>;
}`,
    solution: js`import { useEffect, useState } from 'react';

type Product = { id: number; title: string };
const PAGE_SIZE = 5;

export default function App() {
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch('https://dummyjson.com/products?limit=' + PAGE_SIZE + '&skip=' + (page - 1) * PAGE_SIZE)
      .then(r => r.json())
      .then((data: { products: Product[]; total: number }) => {
        if (!active) return;
        setProducts(data.products);
        setTotal(data.total);
        setLoading(false);
      });
    return () => { active = false; };
  }, [page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      {loading && <p role="status">Loading…</p>}
      <ul>{products.map(p => <li key={p.id}>{p.title}</li>)}</ul>
      <p>Page {page} of {pageCount}</p>
      <button disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <button disabled={loading || page >= pageCount} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}`,
    tests: [
      t('Fetches the first page', js`await withFetch(async url => json({ products: [{ id: 1, title: 'P1' }, { id: 2, title: 'P2' }], total: 23 }), async calls => {
  const v = await fresh();
  await tick(20);
  assertEqual(calls[0].url, 'https://dummyjson.com/products?limit=5&skip=0', 'First request');
  assertEqual(texts(v, 'li'), ['P1', 'P2'], 'Items');
  assert(texts(v, 'p').includes('Page 1 of 5'), 'Should say "Page 1 of 5"');
  assertEqual(button(v, 'Previous').disabled, true, 'Previous disabled on page 1');
});`),
      t('Next fetches the next page and keeps old items while loading', js`const pages = {};
await withFetch(url => { const d = deferred(); pages[url.split('skip=')[1]] = d; return d.promise; }, async calls => {
  const v = await fresh();
  pages['0'].resolve(json({ products: [{ id: 1, title: 'First page item' }], total: 7 }));
  await tick(20);
  await click(button(v, 'Next'));
  assertEqual(calls[1] && calls[1].url, 'https://dummyjson.com/products?limit=5&skip=5', 'Second request');
  await waitFor(() => texts(v, '[role="status"]').includes('Loading…'), 'While the next page loads, the page should show "Loading…"');
  assertEqual(texts(v, 'li'), ['First page item'], 'Old items stay while loading');
  assertEqual(button(v, 'Next').disabled, true, 'Next disabled while loading');
  pages['5'].resolve(json({ products: [{ id: 6, title: 'Second page item' }], total: 7 }));
  await tick(20);
  assertEqual(texts(v, 'li'), ['Second page item'], 'New items');
  assert(texts(v, 'p').includes('Page 2 of 2'), 'Should say "Page 2 of 2"');
  assertEqual(button(v, 'Next').disabled, true, 'Next disabled on the last page');
});`),
    ],
    hints: ['The page number is the state; the effect depends on it and fetches that page.', 'Only replace the items when the new page arrives, so the old ones stay visible meanwhile.'],
  }),
  q({
    n: 38, title: 'Load more', slug: 'load-more', topic: 'api',
    summary: 'Append another page of results each time the user clicks "Load more".',
    question: 'Fetch and append another page of results when the user clicks "Load more."',
    details: [
      'On load, fetch `https://dummyjson.com/products?limit=5&skip=0`; each **Load more** click fetches the next 5 (`skip=5`, `skip=10`…) and **appends** them',
      'While loading, the button reads **Loading…** and is disabled (so a double click can\'t fetch the same page twice)',
      'Hide the button once every item is loaded (the response\'s `total`), and show `<p>` **You\'ve seen all 12 products**',
    ],
    starter: js`import { useEffect, useState } from 'react';

type Product = { id: number; title: string };

export default function App() {
  return <button>Load more</button>;
}`,
    solution: js`import { useCallback, useEffect, useState } from 'react';

type Product = { id: number; title: string };
const PAGE_SIZE = 5;

export default function App() {
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const loadPage = useCallback(async (skip: number) => {
    setLoading(true);
    try {
      const response = await fetch('https://dummyjson.com/products?limit=' + PAGE_SIZE + '&skip=' + skip);
      const data: { products: Product[]; total: number } = await response.json();
      setItems(current => [...current, ...data.products]);
      setTotal(data.total);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage(0);
  }, [loadPage]);

  const done = total !== null && items.length >= total;

  return (
    <div>
      <ul>{items.map(p => <li key={p.id}>{p.title}</li>)}</ul>
      {done ? (
        <p>You've seen all {total} products</p>
      ) : (
        <button disabled={loading} onClick={() => loadPage(items.length)}>{loading ? 'Loading…' : 'Load more'}</button>
      )}
    </div>
  );
}`,
    tests: [
      t('Appends pages until everything is loaded', js`const make = (skip, n) => Array.from({ length: n }, (_, i) => ({ id: skip + i + 1, title: 'Item ' + (skip + i + 1) }));
await withFetch(async url => { const skip = Number(url.split('skip=')[1]); return json({ products: make(skip, Math.min(5, 12 - skip)), total: 12 }); }, async calls => {
  const v = await fresh();
  await tick(20);
  assertEqual(all(v, 'li').length, 5, 'Items after the first page');
  await click(button(v, 'Load more'));
  await tick(20);
  assertEqual(all(v, 'li').length, 10, 'Items after Load more');
  assertEqual(calls.map(c => c.url.split('?')[1]), ['limit=5&skip=0', 'limit=5&skip=5'], 'Requests');
  await click(button(v, 'Load more'));
  await tick(20);
  assertEqual(texts(v, 'li').slice(-2), ['Item 11', 'Item 12'], 'Last items');
  assert(!hasButton(v, 'Load more'), 'The button should disappear when everything is loaded');
  assert(texts(v, 'p').includes("You've seen all 12 products"), 'End message');
});`),
      t('Double clicks fetch the page only once', js`let pending = null;
await withFetch(url => { const skip = Number(url.split('skip=')[1]); if (skip === 0) return Promise.resolve(json({ products: [{ id: 1, title: 'A' }], total: 9 })); pending = deferred(); return pending.promise; }, async calls => {
  const v = await fresh();
  await tick(20);
  const b = button(v, 'Load more');
  b.click();
  await tick();
  b.click();
  await tick();
  const now = all(v, 'button')[0];
  assertEqual([txt(now), now.disabled], ['Loading…', true], 'Button while loading');
  assertEqual(calls.length, 2, 'Requests after a double click');
});`),
    ],
    hints: ['The next `skip` is simply how many items you already have.', 'Append with the functional update `setItems(current => [...current, ...newItems])`.'],
  }),
  q({
    n: 39, title: 'Refresh on a timer', slug: 'refresh-interval', topic: 'api',
    summary: 'Fetch new data every few seconds, and stop when the component is removed.',
    question: 'Fetch data on a timer and stop the timer when the component is removed.',
    details: [
      '`LiveQuote` takes `interval` (milliseconds, default 10000). It fetches `https://dummyjson.com/quotes/random` when it appears and then every `interval` ms, showing the `quote` in a `<blockquote>`',
      'Show a `<p>` reading **Updated 3 times** (successful loads so far)',
      'Stop the timer when the component is removed, and ignore any response that arrives after that',
    ],
    exports: ['LiveQuote'],
    starter: js`import { useEffect, useState } from 'react';

export function LiveQuote({ interval = 10000 }: { interval?: number }) {
  return <blockquote />;
}

export default function App() {
  return <LiveQuote />;
}`,
    solution: js`import { useEffect, useState } from 'react';

export function LiveQuote({ interval = 10000 }: { interval?: number }) {
  const [quote, setQuote] = useState('');
  const [updates, setUpdates] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      const response = await fetch('https://dummyjson.com/quotes/random');
      const data: { quote: string } = await response.json();
      if (!active) return;
      setQuote(data.quote);
      setUpdates(n => n + 1);
    }
    load();
    const id = setInterval(load, interval);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [interval]);

  return (
    <div>
      <blockquote>{quote}</blockquote>
      <p>Updated {updates} times</p>
    </div>
  );
}

export default function App() {
  return <LiveQuote />;
}`,
    tests: [
      t('Fetches on mount and on every tick', js`const LiveQuote = component('LiveQuote');
let n = 0;
await withFetch(async () => json({ quote: 'Quote ' + (++n) }), async calls => {
  const v = await render(h(LiveQuote, { interval: 40 }));
  await tick(150);
  assert(calls.length >= 3, 'Expected at least 3 requests in 150 ms with a 40 ms interval, got ' + calls.length);
  assert(txt(one(v, 'blockquote')).startsWith('Quote '), 'The latest quote should be shown');
  assert(/^Updated \d+ times$/.test(texts(v, 'p')[0] || ''), 'Should show "Updated N times", got: ' + texts(v, 'p').join(' | '));
});`),
      t('Stops when removed', js`const LiveQuote = component('LiveQuote');
await withFetch(async () => json({ quote: 'Hi' }), async calls => {
  await render(h(LiveQuote, { interval: 30 }));
  await tick(70);
  unmount();
  const before = calls.length;
  await tick(120);
  assertEqual(calls.length, before, 'Requests after the component was removed');
});`),
    ],
    hints: ['Start the interval in an effect and return `() => clearInterval(id)`.', 'Put `interval` in the dependency array so a new interval prop restarts the timer.'],
  }),
  q({
    n: 40, title: 'Update the page title', slug: 'page-title', topic: 'api',
    summary: 'Set the browser tab title from the selected item, and restore it afterwards.',
    question: 'Set the browser tab title based on a selected item, and restore it when the component is removed.',
    details: [
      '`FruitPicker` shows buttons **Apple**, **Mango** and **Kiwi**. Selecting one sets `document.title` to **Mango – Fruit shop** (with an en dash –)',
      'Before anything is selected, leave the title as it was',
      'When `FruitPicker` is removed, put back the title the page had before it appeared. `App` has a **Hide picker** / **Show picker** button to try it',
    ],
    exports: ['FruitPicker'],
    starter: js`import { useEffect, useState } from 'react';

export function FruitPicker() {
  return (
    <div>
      <button>Apple</button>
      <button>Mango</button>
      <button>Kiwi</button>
    </div>
  );
}

export default function App() {
  return <FruitPicker />;
}`,
    solution: js`import { useEffect, useState } from 'react';

export function FruitPicker() {
  const [fruit, setFruit] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.title;
    return () => { document.title = previous; };
  }, []);

  useEffect(() => {
    if (fruit) document.title = fruit + ' – Fruit shop';
  }, [fruit]);

  return (
    <div>
      {['Apple', 'Mango', 'Kiwi'].map(f => (
        <button key={f} aria-pressed={f === fruit} onClick={() => setFruit(f)}>{f}</button>
      ))}
    </div>
  );
}

export default function App() {
  const [show, setShow] = useState(true);
  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide picker' : 'Show picker'}</button>
      {show && <FruitPicker />}
    </div>
  );
}`,
    tests: [
      t('Sets the title from the selection', js`const FruitPicker = component('FruitPicker');
const original = document.title;
try {
  document.title = 'Home';
  const v = await render(h(FruitPicker));
  assertEqual(document.title, 'Home', 'Title before selecting');
  await click(button(v, 'Mango'));
  assertEqual(document.title, 'Mango – Fruit shop', 'Title after selecting Mango');
  await click(button(v, 'Kiwi'));
  assertEqual(document.title, 'Kiwi – Fruit shop', 'Title after selecting Kiwi');
} finally { unmount(); document.title = original; }`),
      t('Restores the old title when removed', js`const FruitPicker = component('FruitPicker');
const original = document.title;
try {
  document.title = 'Before';
  const v = await render(h(FruitPicker));
  await click(button(v, 'Apple'));
  unmount();
  await tick();
  assertEqual(document.title, 'Before', 'Title after removing the picker');
} finally { document.title = original; }`),
    ],
    hints: ['Save `document.title` when the component mounts and restore it in that effect\'s cleanup.', 'A second effect that depends on the selection sets the new title.'],
  }),
  q({
    n: 41, title: 'Pages with a router', slug: 'hash-router-pages', topic: 'routing',
    summary: 'Home, About and Not Found pages driven by the URL.',
    question: 'Build Home, About, and Not Found pages driven by the URL.',
    details: [
      '**About this preview:** it can\'t install packages like React Router, so you build the small piece of a router you need. Routers like React Router\'s `HashRouter` work the same way underneath',
      'Write and export a hook `useHashPath()` that returns the part of `location.hash` after `#` (`"/"` when empty) and updates when the `hashchange` event fires',
      'Write a `Link` component that renders `<a href="#/about">` but handles the click itself: call `event.preventDefault()` and set `location.hash`. (Router `Link` components work like this. In this preview a plain hash link would reload the whole preview, because the preview page has no address of its own)',
      'Show a `<nav>` with links **Home** (`#/`) and **About** (`#/about`); the link for the current page has `aria-current="page"`',
      'Render `<h1>Home</h1>` for `/`, `<h1>About</h1>` for `/about`, and for anything else `<h1>Page not found</h1>` with a `Link` **Go home** (`#/`)',
    ],
    exportsNote: 'Export `useHashPath` as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

export function useHashPath() {
  return '/';
}

export default function App() {
  return <h1>Home</h1>;
}`,
    solution: js`import { useEffect, useState } from 'react';

const currentPath = () => location.hash.slice(1) || '/';

export function useHashPath() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const onChange = () => setPath(currentPath());
    window.addEventListener('hashchange', onChange);
    onChange();
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path;
}

function Link({ to, children, ...rest }: { to: string; children: string; 'aria-current'?: 'page' }) {
  return (
    <a href={'#' + to} {...rest} onClick={e => { e.preventDefault(); location.hash = to; }}>
      {children}
    </a>
  );
}

function NavLink({ to, children }: { to: string; children: string }) {
  const path = useHashPath();
  return <Link to={to} aria-current={path === to ? 'page' : undefined}>{children}</Link>;
}

export default function App() {
  const path = useHashPath();
  let page;
  if (path === '/') page = <h1>Home</h1>;
  else if (path === '/about') page = <h1>About</h1>;
  else page = (
    <div>
      <h1>Page not found</h1>
      <Link to="/">Go home</Link>
    </div>
  );

  return (
    <div>
      <nav>
        <NavLink to="/">Home</NavLink> <NavLink to="/about">About</NavLink>
      </nav>
      {page}
    </div>
  );
}`,
    tests: [
      t('Shows the page for the URL', js`try {
  await setHash('#/about');
  const v = await fresh();
  assertEqual(txt(one(v, 'h1')), 'About', 'Page for #/about');
  await setHash('#/');
  assertEqual(txt(one(v, 'h1')), 'Home', 'Page after the hash changes to #/');
  await setHash('#/missing');
  assertEqual(txt(one(v, 'h1')), 'Page not found', 'Page for an unknown path');
  assert(all(v, 'a').some(a => txt(a) === 'Go home' && a.getAttribute('href') === '#/'), 'The not-found page should link "Go home" to #/');
} finally { location.hash = ''; }`),
      t('Links navigate and mark the current page', js`try {
  await setHash('');
  const v = await fresh();
  assertEqual(txt(one(v, 'h1')), 'Home', 'Page with no hash');
  const link = name => all(v, 'nav a').find(a => txt(a) === name);
  assertEqual(link('Home').getAttribute('aria-current'), 'page', 'aria-current on Home');
  await clickLink(link('About'));
  assertEqual(txt(one(v, 'h1')), 'About', 'Page after clicking About');
  assertEqual([link('Home').getAttribute('aria-current'), link('About').getAttribute('aria-current')], [null, 'page'], 'aria-current after navigating');
} finally { location.hash = ''; }`),
      t('useHashPath follows the hash', js`const useHashPath = exported('useHashPath');
try {
  await setHash('#/settings/profile');
  const { result } = await renderHook(() => useHashPath());
  assertEqual(result.current, '/settings/profile', 'Path for #/settings/profile');
  await setHash('');
  assertEqual(result.current, '/', 'Path for an empty hash');
} finally { location.hash = ''; unmount(); }`),
    ],
    hints: [
      'Read `location.hash.slice(1)` (it starts with `#`), and fall back to `"/"`.',
      'Setting `location.hash` in your Link fires `hashchange`, so `useHashPath` picks up the change by itself.',
      'Subscribe to `hashchange` in an effect and unsubscribe in the cleanup, like any other browser event.',
    ],
  }),
  q({
    n: 42, title: 'Route parameters', slug: 'route-params', topic: 'routing',
    summary: 'A product details page that reads the product id from the URL.',
    question: 'Create a product details page that reads a product ID from the URL.',
    details: [
      'Write and export `matchRoute(pattern, path)`: patterns use `:name` for parameters (`"/products/:id"`). It returns an object of parameters (`{ id: "2" }`) if the path matches, otherwise `null`. Every part must match, and parameters match one non-empty part',
      'Use a hash URL and a `Link` component like question 41. `#/products` lists the products as links to `#/products/<id>`',
      '`#/products/2` shows `<h1>` with that product\'s name and a link **Back to products**. An id that doesn\'t exist shows `<h1>` **Product not found**',
    ],
    exportsNote: 'Export `matchRoute` as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

const PRODUCTS = [
  { id: 1, name: 'Desk' },
  { id: 2, name: 'Chair' },
  { id: 3, name: 'Shelf' },
];

export function matchRoute(pattern: string, path: string): Record<string, string> | null {
  return pattern === path ? {} : null;
}

export default function App() {
  return <h1>Products</h1>;
}`,
    solution: js`import { useEffect, useState } from 'react';

const PRODUCTS = [
  { id: 1, name: 'Desk' },
  { id: 2, name: 'Chair' },
  { id: 3, name: 'Shelf' },
];

export function matchRoute(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/').filter(Boolean);
  const got = path.split('/').filter(Boolean);
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith(':')) params[want[i].slice(1)] = decodeURIComponent(got[i]);
    else if (want[i] !== got[i]) return null;
  }
  return params;
}

function Link({ to, children }: { to: string; children: string }) {
  return <a href={'#' + to} onClick={e => { e.preventDefault(); location.hash = to; }}>{children}</a>;
}

function useHashPath() {
  const read = () => location.hash.slice(1) || '/';
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onChange = () => setPath(read());
    window.addEventListener('hashchange', onChange);
    onChange();
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path;
}

export default function App() {
  const path = useHashPath();
  const details = matchRoute('/products/:id', path);

  if (details) {
    const product = PRODUCTS.find(p => String(p.id) === details.id);
    return (
      <div>
        <h1>{product ? product.name : 'Product not found'}</h1>
        <Link to="/products">Back to products</Link>
      </div>
    );
  }

  return (
    <div>
      <h1>Products</h1>
      <ul>
        {PRODUCTS.map(p => (
          <li key={p.id}><Link to={'/products/' + p.id}>{p.name}</Link></li>
        ))}
      </ul>
    </div>
  );
}`,
    tests: [
      t('matchRoute extracts parameters', js`const matchRoute = exported('matchRoute');
assertEqual(matchRoute('/products/:id', '/products/42'), { id: '42' }, 'matchRoute("/products/:id", "/products/42")');
assertEqual(matchRoute('/users/:userId/posts/:postId', '/users/7/posts/9'), { userId: '7', postId: '9' }, 'Two parameters');
assertEqual(matchRoute('/about', '/about'), {}, 'A static route');
assertEqual(matchRoute('/products/:id', '/products'), null, 'Missing parameter');
assertEqual(matchRoute('/products/:id', '/products/1/edit'), null, 'Too many parts');
assertEqual(matchRoute('/products/:id', '/orders/1'), null, 'Different static part');`),
      t('Shows the product from the URL', js`try {
  await setHash('#/products/2');
  const v = await fresh();
  assertEqual(txt(one(v, 'h1')), 'Chair', 'Heading for #/products/2');
  assert(all(v, 'a').some(a => txt(a) === 'Back to products'), 'A "Back to products" link');
  await setHash('#/products/99');
  assertEqual(txt(one(v, 'h1')), 'Product not found', 'Heading for an unknown id');
} finally { location.hash = ''; }`),
      t('The list links to each product', js`try {
  await setHash('#/products');
  const v = await fresh();
  const links = all(v, 'li a');
  assertEqual(links.map(a => a.getAttribute('href')), ['#/products/1', '#/products/2', '#/products/3'], 'Product links');
  await clickLink(links[2]);
  assertEqual(txt(one(v, 'h1')), 'Shelf', 'After clicking Shelf');
} finally { location.hash = ''; }`),
    ],
    hints: ['Split both strings on `"/"`, drop empty parts, and compare them position by position.', 'URL parameters are always strings: compare with `String(product.id)`.'],
  }),
  q({
    n: 43, title: 'Protected page', slug: 'protected-page', topic: 'routing',
    summary: 'Show the dashboard only to a signed-in user; everyone else sees the login page.',
    question: 'Show a dashboard only when a simple logged-in state is true; otherwise, show a login page.',
    details: [
      'Export a `ProtectedRoute` component that takes `isLoggedIn`, `children` and `fallback`: it renders `children` when logged in, otherwise `fallback`',
      'The login page shows `<h1>` **Log in** and a **Log in** button. The dashboard shows `<h1>` **Dashboard** and a **Log out** button',
      '`App` keeps the logged-in state (starting logged out) and uses `ProtectedRoute` to choose what to show',
    ],
    exports: ['ProtectedRoute'],
    starter: js`import { ReactNode, useState } from 'react';

export function ProtectedRoute() {
  return null;
}

export default function App() {
  return <h1>Dashboard</h1>;
}`,
    solution: js`import { ReactNode, useState } from 'react';

type ProtectedRouteProps = { isLoggedIn: boolean; children: ReactNode; fallback: ReactNode };

export function ProtectedRoute({ isLoggedIn, children, fallback }: ProtectedRouteProps) {
  return <>{isLoggedIn ? children : fallback}</>;
}

function LoginPage({ onLogin }: { onLogin: () => void }) {
  return (
    <div>
      <h1>Log in</h1>
      <button onClick={onLogin}>Log in</button>
    </div>
  );
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  return (
    <div>
      <h1>Dashboard</h1>
      <button onClick={onLogout}>Log out</button>
    </div>
  );
}

export default function App() {
  const [isLoggedIn, setLoggedIn] = useState(false);
  return (
    <ProtectedRoute isLoggedIn={isLoggedIn} fallback={<LoginPage onLogin={() => setLoggedIn(true)} />}>
      <Dashboard onLogout={() => setLoggedIn(false)} />
    </ProtectedRoute>
  );
}`,
    tests: [
      t('ProtectedRoute chooses children or the fallback', js`const ProtectedRoute = component('ProtectedRoute');
let v = await render(h(ProtectedRoute, { isLoggedIn: true, fallback: h('p', null, 'Please log in') }, h('p', null, 'Secret')));
assertEqual(texts(v, 'p'), ['Secret'], 'Logged in');
v = await render(h(ProtectedRoute, { isLoggedIn: false, fallback: h('p', null, 'Please log in') }, h('p', null, 'Secret')));
assertEqual(texts(v, 'p'), ['Please log in'], 'Logged out');`),
      t('App logs in and out', js`const v = await fresh();
assertEqual(txt(one(v, 'h1')), 'Log in', 'Page when logged out');
assert(!txt(v).includes('Dashboard'), 'The dashboard must not show when logged out');
await click(button(v, 'Log in'));
assertEqual(txt(one(v, 'h1')), 'Dashboard', 'Page after logging in');
await click(button(v, 'Log out'));
assertEqual(txt(one(v, 'h1')), 'Log in', 'Page after logging out');`),
    ],
    hints: ['`ProtectedRoute` is tiny: a condition that returns one of two props.', 'Real apps also protect data on the server; hiding a page in the browser is only about what the user sees.'],
  }),
  q({
    n: 44, title: 'Shared theme', slug: 'theme-context', topic: 'context',
    summary: 'Use React Context so any component can read and toggle a light or dark theme.',
    question: 'Use React Context to let components read and toggle a shared light or dark theme.',
    details: [
      'Export `ThemeProvider` (holds the theme, starting **light**) and a hook `useTheme()` returning `{ theme, toggleTheme }`. `useTheme` outside a provider throws an `Error` with the message **useTheme must be used inside ThemeProvider**',
      'Export `ThemeToggle`: a button reading **Switch to dark theme** or **Switch to light theme**',
      'Export `Panel`: a `<div>` with the class `light` or `dark` and the text **The theme is light** / **dark**',
      '`App` renders a `ThemeProvider` with a `Panel` and a `ThemeToggle` nested inside other elements (no props passed to them)',
    ],
    exportsNote: 'Export `ThemeProvider`, `useTheme`, `ThemeToggle` and `Panel` as well as `App`.',
    starter: js`import { createContext, ReactNode, useContext, useState } from 'react';

export function ThemeProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useTheme() {
  return { theme: 'light', toggleTheme: () => {} };
}

export function ThemeToggle() {
  return <button>Switch to dark theme</button>;
}

export function Panel() {
  return <div className="light">The theme is light</div>;
}

export default function App() {
  return (
    <ThemeProvider>
      <Panel />
      <ThemeToggle />
    </ThemeProvider>
  );
}`,
    solution: js`import { createContext, ReactNode, useContext, useState } from 'react';

type Theme = 'light' | 'dark';
type ThemeValue = { theme: Theme; toggleTheme: () => void };

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');
  const toggleTheme = () => setTheme(t => (t === 'light' ? 'dark' : 'light'));
  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return <button onClick={toggleTheme}>Switch to {theme === 'light' ? 'dark' : 'light'} theme</button>;
}

export function Panel() {
  const { theme } = useTheme();
  return <div className={theme}>The theme is {theme}</div>;
}

export default function App() {
  return (
    <ThemeProvider>
      <main>
        <section>
          <Panel />
        </section>
        <footer>
          <ThemeToggle />
        </footer>
      </main>
    </ThemeProvider>
  );
}`,
    tests: [
      t('Components share and toggle the theme', js`const v = await fresh();
const panel = all(v, 'div').find(d => txt(d).startsWith('The theme is'));
assert(panel, 'Could not find the Panel');
assertEqual([panel.className, txt(panel)], ['light', 'The theme is light'], 'Panel at first');
await click(button(v, 'Switch to dark theme'));
const after = all(v, 'div').find(d => txt(d).startsWith('The theme is'));
assertEqual([after.className, txt(after)], ['dark', 'The theme is dark'], 'Panel after toggling');
assert(hasButton(v, 'Switch to light theme'), 'The toggle should now offer the light theme');`),
      t('Each provider has its own theme', js`const ThemeProvider = component('ThemeProvider'), Panel = component('Panel'), ThemeToggle = component('ThemeToggle');
const v = await render(h('div', null, h(ThemeProvider, null, h(Panel), h(ThemeToggle)), h(ThemeProvider, null, h(Panel))));
await click(button(v, 'Switch to dark theme'));
assertEqual(all(v, '.light, .dark').map(d => d.className), ['dark', 'light'], 'Panels in two providers');`),
      t('useTheme outside a provider throws a clear error', js`const Panel = component('Panel');
const realError = console.error;
console.error = () => {};
let message = '';
try {
  const el = document.createElement('div');
  const root = ReactDOM.createRoot(el);
  try { ReactDOM.flushSync(() => root.render(h(Panel))); } catch (e) { message = e.message; }
  root.unmount();
} finally { console.error = realError; }
assertEqual(message, 'useTheme must be used inside ThemeProvider', 'Error message');`),
    ],
    hints: [
      'Create the context with `createContext<ThemeValue | null>(null)`; `null` means "no provider".',
      'The custom hook checks for `null` and throws, so every component gets a typed, non-null value.',
    ],
  }),
  q({
    n: 45, title: 'Shared cart with context', slug: 'cart-context', topic: 'context',
    summary: 'Share cart items and actions between a product list and a cart summary.',
    question: 'Use Context to share cart items and actions between a product list and cart summary.',
    details: [
      'Export `CartProvider` and `useCart()`, which returns `{ items, addItem(product), removeItem(id), totalCount, totalPrice }` (`items` are `{ product, quantity }`). Outside a provider, `useCart` throws **useCart must be used inside CartProvider**',
      'Export `ProductList`: an `<li>` per product with the name and an **Add** button (aria-label **Add <name>**)',
      'Export `CartSummary`: a `<p>` reading **3 items · $27.50** (or **Your cart is empty**), and a `<ul>` with **<name> × <quantity>** and a **Remove** button per line',
      '`App` renders both inside one `CartProvider`, without passing cart props',
    ],
    exportsNote: 'Export `CartProvider`, `useCart`, `ProductList` and `CartSummary` as well as `App`.',
    starter: js`import { createContext, ReactNode, useContext, useState } from 'react';

type Product = { id: number; name: string; price: number };

const PRODUCTS: Product[] = [
  { id: 1, name: 'Tea', price: 4.5 },
  { id: 2, name: 'Coffee', price: 9 },
  { id: 3, name: 'Cocoa', price: 6 },
];

export function CartProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useCart() {
  return null;
}

export function ProductList() {
  return <ul>{PRODUCTS.map(p => <li key={p.id}>{p.name}</li>)}</ul>;
}

export function CartSummary() {
  return <p>Your cart is empty</p>;
}

export default function App() {
  return (
    <CartProvider>
      <ProductList />
      <CartSummary />
    </CartProvider>
  );
}`,
    solution: js`import { createContext, ReactNode, useContext, useState } from 'react';

type Product = { id: number; name: string; price: number };
type Line = { product: Product; quantity: number };
type CartValue = {
  items: Line[];
  addItem: (product: Product) => void;
  removeItem: (id: number) => void;
  totalCount: number;
  totalPrice: number;
};

const PRODUCTS: Product[] = [
  { id: 1, name: 'Tea', price: 4.5 },
  { id: 2, name: 'Coffee', price: 9 },
  { id: 3, name: 'Cocoa', price: 6 },
];

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Line[]>([]);

  const addItem = (product: Product) =>
    setItems(lines =>
      lines.some(l => l.product.id === product.id)
        ? lines.map(l => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...lines, { product, quantity: 1 }],
    );
  const removeItem = (id: number) => setItems(lines => lines.filter(l => l.product.id !== id));
  const totalCount = items.reduce((n, l) => n + l.quantity, 0);
  const totalPrice = items.reduce((sum, l) => sum + l.product.price * l.quantity, 0);

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, totalCount, totalPrice }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider');
  return value;
}

export function ProductList() {
  const { addItem } = useCart();
  return (
    <ul aria-label="Products">
      {PRODUCTS.map(p => (
        <li key={p.id}>
          {p.name} <button aria-label={'Add ' + p.name} onClick={() => addItem(p)}>Add</button>
        </li>
      ))}
    </ul>
  );
}

export function CartSummary() {
  const { items, removeItem, totalCount, totalPrice } = useCart();
  if (items.length === 0) return <p>Your cart is empty</p>;
  return (
    <section aria-label="Cart">
      <p>{totalCount} {totalCount === 1 ? 'item' : 'items'} · \${totalPrice.toFixed(2)}</p>
      <ul>
        {items.map(l => (
          <li key={l.product.id}>
            {l.product.name} × {l.quantity} <button onClick={() => removeItem(l.product.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function App() {
  return (
    <CartProvider>
      <ProductList />
      <CartSummary />
    </CartProvider>
  );
}`,
    tests: [
      t('Adding in the list updates the summary', js`const v = await fresh();
assert(texts(v, 'p').includes('Your cart is empty'), 'Empty at first');
await click(one(v, '[aria-label="Add Tea"]'));
await click(one(v, '[aria-label="Add Tea"]'));
await click(one(v, '[aria-label="Add Coffee"]'));
assert(texts(v, 'p').includes('3 items · $18.00'), 'Summary, got: ' + texts(v, 'p').join(' | '));
const lines = all(v, 'li').filter(li => txt(li).includes('×')).map(li => txt(li).replace(' Remove', ''));
assertEqual(lines, ['Tea × 2', 'Coffee × 1'], 'Cart lines');`),
      t('Removing a line', js`const v = await fresh();
await click(one(v, '[aria-label="Add Cocoa"]'));
await click(one(v, '[aria-label="Add Tea"]'));
const cocoa = all(v, 'li').find(li => txt(li).startsWith('Cocoa ×'));
await click(button(cocoa, 'Remove'));
assert(texts(v, 'p').includes('1 item · $4.50'), 'Summary after removing Cocoa, got: ' + texts(v, 'p').join(' | '));`),
      t('useCart outside a provider throws', js`const CartSummary = component('CartSummary');
const realError = console.error;
console.error = () => {};
let message = '';
try {
  const root = ReactDOM.createRoot(document.createElement('div'));
  try { ReactDOM.flushSync(() => root.render(h(CartSummary))); } catch (e) { message = e.message; }
  root.unmount();
} finally { console.error = realError; }
assertEqual(message, 'useCart must be used inside CartProvider', 'Error message');`),
    ],
    hints: ['Totals are derived from `items` inside the provider, so every consumer gets the same numbers.', 'The same `createContext(null)` + checking hook pattern as the theme question.'],
  }),
  q({
    n: 46, title: 'useToggle hook', slug: 'use-toggle', topic: 'hooks',
    summary: 'A custom hook for a boolean with toggle, set true and set false actions.',
    question: 'Create and use a hook that manages a boolean value with toggle, set true, and set false actions.',
    details: [
      'Export `useToggle(initial = false)` returning `[value, { toggle, setTrue, setFalse }]`',
      'The three actions must keep the **same identity** across renders (so they are safe in dependency arrays and for memoised children)',
      '`App` uses it for a **Show details** / **Hide details** button that shows a `<p>` with some details, and a **Close** button that always hides them',
    ],
    exportsNote: 'Export `useToggle` as well as `App`.',
    starter: js`import { useCallback, useMemo, useState } from 'react';

export function useToggle(initial = false) {
  const [value, setValue] = useState(initial);
  return [value, {}] as const;
}

export default function App() {
  return <button>Show details</button>;
}`,
    solution: js`import { useMemo, useState } from 'react';

type ToggleActions = { toggle: () => void; setTrue: () => void; setFalse: () => void };

export function useToggle(initial = false): [boolean, ToggleActions] {
  const [value, setValue] = useState(initial);
  const actions = useMemo<ToggleActions>(
    () => ({
      toggle: () => setValue(v => !v),
      setTrue: () => setValue(true),
      setFalse: () => setValue(false),
    }),
    [],
  );
  return [value, actions];
}

export default function App() {
  const [open, { toggle, setFalse }] = useToggle();
  return (
    <div>
      <button onClick={toggle}>{open ? 'Hide details' : 'Show details'}</button>
      {open && (
        <div>
          <p>Delivery takes two to four working days.</p>
          <button onClick={setFalse}>Close</button>
        </div>
      )}
    </div>
  );
}`,
    tests: [
      t('Toggles and sets the value', js`const useToggle = exported('useToggle');
const { result } = await renderHook(() => useToggle());
assertEqual(result.current[0], false, 'Default value');
await act(() => result.current[1].toggle());
assertEqual(result.current[0], true, 'After toggle');
await act(() => result.current[1].toggle());
await act(() => result.current[1].toggle());
assertEqual(result.current[0], true, 'After two more toggles');
await act(() => result.current[1].setFalse());
assertEqual(result.current[0], false, 'After setFalse');
await act(() => result.current[1].setTrue());
await act(() => result.current[1].setTrue());
assertEqual(result.current[0], true, 'After setTrue twice');`),
      t('Accepts an initial value and keeps stable actions', js`const useToggle = exported('useToggle');
const { result } = await renderHook(() => useToggle(true));
assertEqual(result.current[0], true, 'Initial value true');
const first = result.current[1];
await act(() => first.toggle());
const second = result.current[1];
assert(first.toggle === second.toggle && first.setTrue === second.setTrue && first.setFalse === second.setFalse, 'The actions should be the same functions after a re-render (useCallback or useMemo)');`),
      t('App uses the hook', js`const v = await fresh();
await click(button(v, 'Show details'));
assert(texts(v, 'p').length === 1, 'Details shown');
await click(button(v, 'Close'));
assertEqual(texts(v, 'p').length, 0, 'Close hides the details');
assert(hasButton(v, 'Show details'), 'The button should offer "Show details" again');`),
    ],
    hints: ['Use functional updates (`setValue(v => !v)`) so the actions never need the current value.', 'Create the actions once with `useMemo(() => ({ ... }), [])` (or three `useCallback`s).'],
  }),
  q({
    n: 47, title: 'useLocalStorage hook', slug: 'use-local-storage', topic: 'hooks',
    summary: 'A typed hook that remembers a value in local storage, and survives when storage is unavailable.',
    question: 'Create a typed hook that stores and reads a value from local storage.',
    details: [
      'Export `useLocalStorage<T>(key, initialValue, storage?)` returning `[value, setValue]` like `useState` (including functional updates). `storage` defaults to `window.localStorage`',
      'On first render, read the key and `JSON.parse` it; if it is missing or invalid, use `initialValue`. On every change, save `JSON.stringify(value)` under the key',
      'Storage can be unavailable (private browsing, full storage, or this preview, which blocks it): reading `window.localStorage` itself can throw. Then the hook must still work, keeping the value in memory',
      '`App` remembers a **Name** field and greets **Hello, Ana!**',
    ],
    exportsNote: 'Export `useLocalStorage` as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

export function useLocalStorage<T>(key: string, initialValue: T, storage?: Storage) {
  return useState(initialValue);
}

export default function App() {
  const [name, setName] = useLocalStorage('name', '');
  return <label>Name <input value={name} onChange={e => setName(e.target.value)} /></label>;
}`,
    solution: js`import { Dispatch, SetStateAction, useEffect, useState } from 'react';

function defaultStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked, for example in a sandboxed frame
  }
}

export function useLocalStorage<T>(key: string, initialValue: T, storage?: Storage): [T, Dispatch<SetStateAction<T>>] {
  const store = storage ?? defaultStorage();

  const [value, setValue] = useState<T>(() => {
    try {
      const saved = store?.getItem(key);
      return saved == null ? initialValue : (JSON.parse(saved) as T);
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      store?.setItem(key, JSON.stringify(value));
    } catch {
      // Storage is full or blocked: keep the value in memory only.
    }
  }, [key, value, store]);

  return [value, setValue];
}

export default function App() {
  const [name, setName] = useLocalStorage('name', '');
  return (
    <div>
      <label>Name <input value={name} onChange={e => setName(e.target.value)} /></label>
      {name && <p>Hello, {name}!</p>}
    </div>
  );
}`,
    tests: [
      t('Reads and saves JSON values', js`const useLocalStorage = exported('useLocalStorage');
const data = { prefs: JSON.stringify({ theme: 'dark', size: 2 }) };
const storage = { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; } };
const { result } = await renderHook(() => useLocalStorage('prefs', { theme: 'light', size: 1 }, storage));
assertEqual(result.current[0], { theme: 'dark', size: 2 }, 'Value read from storage');
await act(() => result.current[1]({ theme: 'light', size: 3 }));
assertEqual(JSON.parse(data.prefs), { theme: 'light', size: 3 }, 'Value saved to storage');
await act(() => result.current[1](p => ({ ...p, size: p.size + 1 })));
assertEqual(result.current[0].size, 4, 'Functional update');
assertEqual(JSON.parse(data.prefs).size, 4, 'Functional update saved');`),
      t('Missing or broken values use the initial value', js`const useLocalStorage = exported('useLocalStorage');
const data = { count: '{oops' };
const storage = { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
let r = await renderHook(() => useLocalStorage('count', 5, storage));
assertEqual(r.result.current[0], 5, 'Value for invalid JSON');
r = await renderHook(() => useLocalStorage('missing', 'start', storage));
assertEqual(r.result.current[0], 'start', 'Value for a missing key');
await tick();
assertEqual(data.missing, '"start"', 'The initial value is saved');`),
      t('Keeps working when storage throws', js`const useLocalStorage = exported('useLocalStorage');
const storage = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('QuotaExceededError'); } };
const { result } = await renderHook(() => useLocalStorage('k', 'a', storage));
assertEqual(result.current[0], 'a', 'Initial value when reading throws');
await act(() => result.current[1]('b'));
assertEqual(result.current[0], 'b', 'Value after setting when saving throws');`),
      t('App works in this preview, where localStorage is blocked', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
assert(texts(v, 'p').includes('Hello, Ana!'), 'Should greet "Hello, Ana!"');`),
    ],
    hints: [
      'Use the lazy form `useState(() => ...)` so storage is read only on the first render.',
      'Wrap every storage access, including reading `window.localStorage`, in `try`/`catch`.',
      'Save in an effect that depends on the key and the value.',
    ],
  }),
  q({
    n: 48, title: 'Debounced value hook', slug: 'use-debounced-value', topic: 'hooks',
    summary: 'A hook that returns a value only after it has stopped changing for a short delay.',
    question: 'Create a hook that returns a search value after it has remained unchanged for a short delay.',
    details: [
      'Export `useDebouncedValue<T>(value, delay)`. It starts as `value`, and only changes to a new value after `value` has stayed the same for `delay` ms',
      'Clear pending timers when the value changes and when the component is removed',
      '`App` has a **Search** field and shows `<p>` **Searching for: <debounced text>** using a 300 ms delay',
    ],
    exportsNote: 'Export `useDebouncedValue` as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

export function useDebouncedValue<T>(value: T, delay: number): T {
  return value;
}

export default function App() {
  const [text, setText] = useState('');
  return <label>Search <input value={text} onChange={e => setText(e.target.value)} /></label>;
}`,
    solution: js`import { useEffect, useState } from 'react';

export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export default function App() {
  const [text, setText] = useState('');
  const query = useDebouncedValue(text, 300);
  return (
    <div>
      <label>Search <input value={text} onChange={e => setText(e.target.value)} /></label>
      <p>Searching for: {query}</p>
    </div>
  );
}`,
    tests: [
      t('Waits for the value to settle', js`const useDebouncedValue = exported('useDebouncedValue');
const r = await renderHook(v => useDebouncedValue(v, 50), 'a');
assertEqual(r.result.current, 'a', 'Starts with the first value');
await r.rerender('ab');
await tick(20);
await r.rerender('abc');
await tick(30);
assertEqual(r.result.current, 'a', 'Still the old value 30 ms after the last change');
await tick(50);
assertEqual(r.result.current, 'abc', 'The latest value once it has settled');`),
      t('Intermediate values are skipped', js`const useDebouncedValue = exported('useDebouncedValue');
const seen = [];
const r = await renderHook(v => { const d = useDebouncedValue(v, 30); seen.push(d); return d; }, 1);
for (const n of [2, 3, 4]) { await r.rerender(n); await tick(5); }
await tick(80);
assertEqual(Array.from(new Set(seen)), [1, 4], 'Debounced values seen');`),
      t('App shows the debounced text', js`const v = await fresh();
await typeInto(field(v, 'Search'), 'lamp');
assert(texts(v, 'p').includes('Searching for:'), 'Right after typing, the debounced text should still be empty');
await tick(350);
assert(texts(v, 'p').includes('Searching for: lamp'), 'After 300 ms: "Searching for: lamp"');`),
    ],
    hints: ['One effect: start a timeout that copies `value` into state, and clear it in the cleanup.', 'Because the cleanup runs before the next effect, only the last change\'s timer survives.'],
  }),
  q({
    n: 49, title: 'Memoised filtered list', slug: 'use-memo-list', topic: 'performance',
    summary: 'Use useMemo so a filtered, sorted list isn\'t recalculated when unrelated state changes.',
    question: 'Use useMemo to avoid recalculating a filtered and sorted list when unrelated state changes.',
    details: [
      'Show 500 products (**Product 1** … **Product 500**, generated with a price each) filtered by a **Search** field and sorted by price, low to high. Show the first 10 matches as `<li>` items',
      'Count how often the filter-and-sort calculation runs: keep a counter in a ref, add 1 **inside** the calculation, and show `<p>` **Calculations: 1**',
      'A **Dark mode** checkbox changes unrelated state (it only switches a class). Toggling it must not run the calculation again; typing a new search must',
    ],
    starter: js`import { useMemo, useRef, useState } from 'react';

type Product = { id: number; name: string; price: number };

const PRODUCTS: Product[] = Array.from({ length: 500 }, (_, i) => ({
  id: i + 1,
  name: 'Product ' + (i + 1),
  price: ((i * 37) % 500) + 1,
}));

export default function App() {
  const [search, setSearch] = useState('');
  const [dark, setDark] = useState(false);
  const shown = PRODUCTS.filter(p => p.name.includes(search)).sort((a, b) => a.price - b.price);
  return (
    <div className={dark ? 'dark' : 'light'}>
      <label>Search <input value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Dark mode</label>
      <ul>{shown.slice(0, 10).map(p => <li key={p.id}>{p.name}</li>)}</ul>
    </div>
  );
}`,
    solution: js`import { useMemo, useRef, useState } from 'react';

type Product = { id: number; name: string; price: number };

const PRODUCTS: Product[] = Array.from({ length: 500 }, (_, i) => ({
  id: i + 1,
  name: 'Product ' + (i + 1),
  price: ((i * 37) % 500) + 1,
}));

export default function App() {
  const [search, setSearch] = useState('');
  const [dark, setDark] = useState(false);
  const calculations = useRef(0);

  const shown = useMemo(() => {
    calculations.current += 1;
    const term = search.trim().toLowerCase();
    return PRODUCTS.filter(p => p.name.toLowerCase().includes(term)).sort((a, b) => a.price - b.price);
  }, [search]);

  return (
    <div className={dark ? 'dark' : 'light'}>
      <label>Search <input value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Dark mode</label>
      <p>Calculations: {calculations.current}</p>
      <ul>{shown.slice(0, 10).map(p => <li key={p.id}>{p.name} (\${p.price})</li>)}</ul>
    </div>
  );
}`,
    tests: [
      t('Unrelated state does not recalculate', js`const v = await fresh();
const count = () => num(texts(v, 'p').find(p => p.startsWith('Calculations')) || 'none');
assertEqual(count(), 1, 'Calculations after the first render');
await click(field(v, 'Dark mode'));
await click(field(v, 'Dark mode'));
await click(field(v, 'Dark mode'));
assertEqual(count(), 1, 'Calculations after toggling dark mode three times');`),
      t('A new search recalculates once', js`const v = await fresh();
const count = () => num(texts(v, 'p').find(p => p.startsWith('Calculations')) || 'none');
await typeInto(field(v, 'Search'), 'Product 4');
assertEqual(count(), 2, 'Calculations after one search change');
assert(all(v, 'li').length > 0 && all(v, 'li').every(li => txt(li).startsWith('Product 4')), 'Items should match the search');`),
      t('Results are filtered and sorted by price', js`const v = await fresh();
await typeInto(field(v, 'Search'), 'Product 1');
const prices = all(v, 'li').map(li => num(txt(li).split('(')[1] || 'x'));
assertEqual(all(v, 'li').length, 10, 'First 10 matches');
assert(prices.every((p, i) => i === 0 || prices[i - 1] <= p), 'Prices should go from low to high, got: ' + prices.join(', '));`),
    ],
    hints: ['Wrap the filter and sort in `useMemo(() => ..., [search])`: it only re-runs when `search` changes.', 'Increment the ref **inside** the `useMemo` callback, so it counts calculations, not renders.', '`sort` changes the array it is called on; `filter` already made a new one, so sorting it is safe.'],
  }),
  q({
    n: 50, title: 'Memoised child component', slug: 'react-memo-callback', topic: 'performance',
    summary: 'Use React.memo and useCallback so a child button doesn\'t re-render for unrelated state.',
    question: 'Use React.memo and useCallback to prevent a child button from rerendering when its parent\'s unrelated state changes.',
    details: [
      'Export `CountButton`, wrapped in `memo`. It takes `onIncrement` and renders a `<button>` **Add one** and a `<p>` **Rendered 1 times**, counting its own renders with a ref (add 1 during each render)',
      '`App` shows `<p>` **Count: 0**, the `CountButton`, and a **Note** text field whose state has nothing to do with the button',
      'Typing in **Note** must not re-render `CountButton`. Clicking **Add one** still increases the count (and, since its props don\'t change, doesn\'t need to re-render the button either)',
    ],
    exports: ['CountButton'],
    starter: js`import { memo, useCallback, useRef, useState } from 'react';

export function CountButton({ onIncrement }: { onIncrement: () => void }) {
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <button onClick={onIncrement}>Add one</button>
      <p>Rendered {renders.current} times</p>
    </div>
  );
}

export default function App() {
  const [count, setCount] = useState(0);
  const [note, setNote] = useState('');
  return (
    <div>
      <p>Count: {count}</p>
      <CountButton onIncrement={() => setCount(count + 1)} />
      <label>Note <input value={note} onChange={e => setNote(e.target.value)} /></label>
    </div>
  );
}`,
    solution: js`import { memo, useCallback, useRef, useState } from 'react';

export const CountButton = memo(function CountButton({ onIncrement }: { onIncrement: () => void }) {
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <button onClick={onIncrement}>Add one</button>
      <p>Rendered {renders.current} times</p>
    </div>
  );
});

export default function App() {
  const [count, setCount] = useState(0);
  const [note, setNote] = useState('');
  const increment = useCallback(() => setCount(c => c + 1), []);
  return (
    <div>
      <p>Count: {count}</p>
      <CountButton onIncrement={increment} />
      <label>Note <input value={note} onChange={e => setNote(e.target.value)} /></label>
    </div>
  );
}`,
    tests: [
      t('Typing in Note does not re-render the button', js`const v = await fresh();
const renders = () => num(texts(v, 'p').find(p => p.startsWith('Rendered')) || 'none');
assertEqual(renders(), 1, 'Renders after mounting');
for (const text of ['h', 'he', 'hey']) await typeInto(field(v, 'Note'), text);
assertEqual(renders(), 1, 'Button renders after typing three characters in Note');`),
      t('The count still works', js`const v = await fresh();
await click(button(v, 'Add one'));
await click(button(v, 'Add one'));
assert(texts(v, 'p').includes('Count: 2'), 'Should say "Count: 2"');
const renders = num(texts(v, 'p').find(p => p.startsWith('Rendered')) || 'none');
assertEqual(renders, 1, 'Button renders after two clicks (a stable callback means its props never changed)');`),
      t('CountButton is memoised', js`const CountButton = exported('CountButton');
assert(CountButton && CountButton.$$typeof === Symbol.for('react.memo'), 'Wrap CountButton in memo(...)');`),
    ],
    hints: [
      '`memo(Component)` skips a re-render when every prop is the same as last time (compared with `Object.is`).',
      'An inline arrow function is a new function on every render, so `memo` alone isn\'t enough: wrap it in `useCallback`.',
      'With `setCount(c => c + 1)` the callback needs no dependencies, so it never changes.',
    ],
  }),
];
