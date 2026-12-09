/**
 * Advanced level, questions 1–25: performance and rendering, async data and state
 * management, custom hooks and React APIs.
 */
import { js, question } from './build';
import { testPlus as t } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Advanced', s);

/** Test code: set an input's value and fire the input event, without waiting for React. */
const TYPE_NOW = js`const typeNow = (el, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
// Let React finish urgent work (it runs in microtasks) but not low-priority work (it runs in later tasks).
const urgentOnly = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };`;

export const advancedPart1: ReactExercise[] = [
  q({
    n: 1, title: 'Virtualised data table', slug: 'virtualized-table', topic: 'performance', minutes: 45,
    summary: 'Render 10,000 rows by only putting the visible ones in the page, with sorting and selection.',
    question: 'Render 10,000 rows while keeping scrolling responsive. Add sorting and row selection.',
    details: [
      '`VirtualTable` takes `rows` (`{ id, name, age }[]`), `rowHeight` (default 32) and `height` (default 320)',
      'Above the scroll area, a header with sort buttons **Name** and **Age** (first click ascending, second descending) and a `<p>` reading **3 selected**',
      'The scroll area is `<div className="viewport">` with that height and `overflow: auto`. Inside, one element as tall as all rows together, and only the rows in view plus 5 extra above and below, each a `<div role="row">` positioned at `index × rowHeight`',
      'Each row shows the name, the age and a checkbox with `aria-label="Select <name>"`. Selection is kept by id, so it survives sorting and scrolling',
    ],
    exports: ['VirtualTable'],
    starter: js`import { useMemo, useState } from 'react';

type Row = { id: number; name: string; age: number };
type Props = { rows: Row[]; rowHeight?: number; height?: number };

export function VirtualTable({ rows, rowHeight = 32, height = 320 }: Props) {
  return (
    <div className="viewport" style={{ height, overflow: 'auto' }}>
      {rows.map(r => (
        <div role="row" key={r.id}>{r.name} {r.age}</div>
      ))}
    </div>
  );
}

const ROWS: Row[] = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, name: 'User ' + (i + 1), age: 18 + ((i * 7) % 60) }));

export default function App() {
  return <VirtualTable rows={ROWS} />;
}`,
    solution: js`import { useMemo, useState } from 'react';

type Row = { id: number; name: string; age: number };
type Props = { rows: Row[]; rowHeight?: number; height?: number };
type Sort = { key: 'name' | 'age'; dir: 1 | -1 } | null;

const OVERSCAN = 5;

export function VirtualTable({ rows, rowHeight = 32, height = 320 }: Props) {
  const [scrollTop, setScrollTop] = useState(0);
  const [sort, setSort] = useState<Sort>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const copy = [...rows];
    copy.sort((a, b) =>
      (sort.key === 'age' ? a.age - b.age : a.name.localeCompare(b.name, undefined, { numeric: true })) * sort.dir,
    );
    return copy;
  }, [rows, sort]);

  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
  const last = Math.min(sorted.length, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN);
  const visible = sorted.slice(first, last);

  function sortBy(key: 'name' | 'age') {
    setSort(s => (s && s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  }

  function toggle(id: number) {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div>
      <div className="header">
        <button onClick={() => sortBy('name')}>Name</button>
        <button onClick={() => sortBy('age')}>Age</button>
        <p>{selected.size} selected</p>
      </div>
      <div className="viewport" style={{ height, overflow: 'auto', position: 'relative' }} onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
        <div style={{ height: sorted.length * rowHeight, position: 'relative' }}>
          {visible.map((row, i) => (
            <div
              role="row"
              key={row.id}
              style={{ position: 'absolute', top: (first + i) * rowHeight, height: rowHeight, left: 0, right: 0 }}
            >
              <input type="checkbox" aria-label={'Select ' + row.name} checked={selected.has(row.id)} onChange={() => toggle(row.id)} />
              {' '}{row.name} · {row.age}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const ROWS: Row[] = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, name: 'User ' + (i + 1), age: 18 + ((i * 7) % 60) }));

export default function App() {
  return <VirtualTable rows={ROWS} />;
}`,
    tests: [
      t('Only a few rows are in the page', js`const VirtualTable = component('VirtualTable');
const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, name: 'User ' + (i + 1), age: 20 + (i % 50) }));
const v = await render(h(VirtualTable, { rows, rowHeight: 32, height: 320 }));
const count = all(v, '.viewport [role="row"]').length;
assert(count >= 10 && count <= 30, 'Expected between 10 and 30 rows in the page for a 320px viewport, got ' + count);
assert(txt(all(v, '.viewport [role="row"]')[0]).includes('User 1'), 'The first row should be User 1');
const viewport = one(v, '.viewport');
assert(viewport.scrollHeight >= 10000 * 32 - 10, 'The scroll area should be as tall as all the rows (about 320000px), got ' + viewport.scrollHeight);`),
      t('Scrolling shows the right rows', js`const VirtualTable = component('VirtualTable');
const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, name: 'User ' + (i + 1), age: 30 }));
const v = await render(h(VirtualTable, { rows }));
const viewport = one(v, '.viewport');
viewport.scrollTop = 5000 * 32;
viewport.dispatchEvent(new Event('scroll'));
await tick(20);
const names = all(v, '.viewport [role="row"]').map(txt);
assert(names.some(n => n.includes('User 5001 ')), 'Row "User 5001" should be rendered after scrolling to it');
assert(!names.some(n => n.includes('User 1 ')), 'Row "User 1" should no longer be rendered');
const row = all(v, '.viewport [role="row"]').find(r => txt(r).includes('User 5001 '));
assertEqual(parseFloat(row.style.top), 5000 * 32, 'The top position of row 5001');`),
      t('Sorting and selection', js`const VirtualTable = component('VirtualTable');
const rows = [{ id: 1, name: 'Cy', age: 40 }, { id: 2, name: 'Ana', age: 25 }, { id: 3, name: 'Ben', age: 33 }];
const v = await render(h(VirtualTable, { rows }));
const names = () => all(v, '.viewport [role="row"]').map(r => txt(r).split(' · ')[0]);
await click(button(v, 'Name'));
assertEqual(names(), ['Ana', 'Ben', 'Cy'], 'Sorted by name');
await click(button(v, 'Age'));
await click(button(v, 'Age'));
assertEqual(names(), ['Cy', 'Ben', 'Ana'], 'Sorted by age, descending');
await click(field(v, 'Select Ben'));
await click(button(v, 'Name'));
assertEqual(field(v, 'Select Ben').checked, true, 'Ben stays selected after sorting');
assert(texts(v, 'p').includes('1 selected'), 'Should say "1 selected"');`),
    ],
    hints: [
      'Store `scrollTop` from the viewport\'s `onScroll`. First visible row = `Math.floor(scrollTop / rowHeight)`; add the overscan on both sides.',
      'An inner element with `height: rows.length × rowHeight` gives the scroll bar its full length; rows are absolutely positioned inside it.',
      'Sort a copy with `useMemo`, so scrolling (which changes state often) doesn\'t sort 10,000 rows each time.',
    ],
  }),
  q({
    n: 2, title: 'Large searchable list', slug: 'large-searchable-list', topic: 'performance', minutes: 35,
    summary: 'Filter thousands of items while the input stays responsive, using a transition.',
    question: 'Build a list with thousands of items. Keep typing responsive while filtering the results.',
    details: [
      'Show 5,000 items (**Item 1** … **Item 5000**) and an input with `aria-label="Filter items"`',
      'Typing updates the input straight away (urgent update). Update the filter text used by the list inside `startTransition` from `useTransition` (low priority), so React can keep the input responsive while it renders the list',
      'While the list is behind the input, show `<p role="status">` **Updating…**. Show at most the first 200 matches as `<li>` items, and a `<p>` with the total, such as **111 matches**',
    ],
    starter: js`import { useState, useTransition } from 'react';

const ITEMS = Array.from({ length: 5000 }, (_, i) => 'Item ' + (i + 1));

export default function App() {
  const [text, setText] = useState('');
  const matches = ITEMS.filter(item => item.includes(text));
  return (
    <div>
      <input aria-label="Filter items" value={text} onChange={e => setText(e.target.value)} />
      <ul>{matches.slice(0, 200).map(item => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}`,
    solution: js`import { memo, useState, useTransition } from 'react';

const ITEMS = Array.from({ length: 5000 }, (_, i) => 'Item ' + (i + 1));

const Results = memo(function Results({ filter }: { filter: string }) {
  const term = filter.trim().toLowerCase();
  const matches = ITEMS.filter(item => item.toLowerCase().includes(term));
  return (
    <div>
      <p>{matches.length} matches</p>
      <ul>{matches.slice(0, 200).map(item => <li key={item}>{item}</li>)}</ul>
    </div>
  );
});

export default function App() {
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('');
  const [isPending, startTransition] = useTransition();

  return (
    <div>
      <input
        aria-label="Filter items"
        value={text}
        onChange={e => {
          setText(e.target.value);
          const next = e.target.value;
          startTransition(() => setFilter(next));
        }}
      />
      {isPending && <p role="status">Updating…</p>}
      <Results filter={filter} />
    </div>
  );
}`,
    tests: [
      t('The input updates first, the list follows', TYPE_NOW + js`
const v = await fresh();
const input = field(v, 'Filter items');
typeNow(input, 'Item 42');
await urgentOnly();
assertEqual(input.value, 'Item 42', 'The input should update straight away');
assertEqual(all(v, 'li').length, 200, 'The list should not be filtered in the same (urgent) render as the input');
assert(texts(v, '[role="status"]').includes('Updating…'), 'Show "Updating…" while the list is behind');
await waitFor(() => all(v, 'li').length === 111, 'The list should catch up: "Item 42" matches 111 items (Item 42, Item 420–429, Item 4200–4299)');
assertEqual(all(v, '[role="status"]').length, 0, '"Updating…" should disappear');`),
      t('Filters all 5,000 items', js`const v = await fresh();
await typeInto(field(v, 'Filter items'), '1');
await waitFor(() => texts(v, 'p').includes('2084 matches'), 'Items containing "1": expected "2084 matches", got ' + texts(v, 'p').join(' | '));
assertEqual(all(v, 'li').length, 200, 'At most 200 items shown');`),
    ],
    hints: [
      'Keep two pieces of state: the input text (urgent) and the filter the list uses (set inside `startTransition`).',
      '`useTransition` returns `[isPending, startTransition]`; `isPending` is true while the transition hasn\'t finished.',
      'Putting the list in a `memo` component means urgent renders (typing) don\'t re-render it with the old filter.',
    ],
  }),
  q({
    n: 3, title: 'Verify skipped renders with the Profiler', slug: 'profile-renders', topic: 'performance', minutes: 30,
    summary: 'Stop a child from re-rendering for unrelated parent state, and prove it with React\'s Profiler.',
    question: 'Create a parent and child where unrelated parent state changes do not rerender the child. Verify it.',
    details: [
      'Export `Chart`, which takes `color` and `onRender`, and wraps what it shows in `<Profiler id="Chart" onRender={onRender}>`. It shows a `<p>` **Chart in <color>**',
      '`App` takes an optional `onRender` prop (default: a function that logs `id`, `phase` and `actualDuration` to the console). It has a **Note** text field (unrelated state) and a **Change colour** button that switches between **blue** and **green**',
      'Typing in **Note** must not re-render `Chart` (so its Profiler reports nothing). Changing the colour must re-render it once',
      'Add a comment at the top of `App.tsx` explaining how you verified it',
    ],
    exportsNote: 'Export `Chart` as well as `App`. The tests render `App` with their own `onRender` and count the Profiler\'s reports.',
    starter: js`import { memo, Profiler, ProfilerOnRenderCallback, useState } from 'react';

const logRender: ProfilerOnRenderCallback = (id, phase, actualDuration) => {
  console.log(id, phase, actualDuration.toFixed(2) + ' ms');
};

export function Chart({ color, onRender }: { color: string; onRender: ProfilerOnRenderCallback }) {
  return <p>Chart in {color}</p>;
}

export default function App({ onRender = logRender }: { onRender?: ProfilerOnRenderCallback }) {
  const [note, setNote] = useState('');
  const [color, setColor] = useState('blue');
  return (
    <div>
      <label>Note <input value={note} onChange={e => setNote(e.target.value)} /></label>
      <button onClick={() => setColor(color === 'blue' ? 'green' : 'blue')}>Change colour</button>
      <Chart color={color} onRender={onRender} />
    </div>
  );
}`,
    solution: js`// Verified with React's Profiler: Chart wraps its output in <Profiler id="Chart">, which reports
// every render of Chart. Typing in Note re-renders App but produces no "Chart" report, because
// memo() skips Chart when its props (color and the stable onRender) are unchanged.
import { memo, Profiler, ProfilerOnRenderCallback, useState } from 'react';

const logRender: ProfilerOnRenderCallback = (id, phase, actualDuration) => {
  console.log(id, phase, actualDuration.toFixed(2) + ' ms');
};

export const Chart = memo(function Chart({ color, onRender }: { color: string; onRender: ProfilerOnRenderCallback }) {
  return (
    <Profiler id="Chart" onRender={onRender}>
      <p>Chart in {color}</p>
    </Profiler>
  );
});

export default function App({ onRender = logRender }: { onRender?: ProfilerOnRenderCallback }) {
  const [note, setNote] = useState('');
  const [color, setColor] = useState('blue');
  return (
    <div>
      <label>Note <input value={note} onChange={e => setNote(e.target.value)} /></label>
      <button onClick={() => setColor(color === 'blue' ? 'green' : 'blue')}>Change colour</button>
      <Chart color={color} onRender={onRender} />
    </div>
  );
}`,
    tests: [
      t('Typing in Note does not re-render Chart', js`const App = appModule().default;
const reports = [];
const onRender = (id, phase) => reports.push(id + ':' + phase);
const v = await render(h(App, { onRender }));
assertEqual(reports, ['Chart:mount'], 'Profiler reports after mounting');
for (const text of ['a', 'ab', 'abc']) await typeInto(field(v, 'Note'), text);
assertEqual(reports, ['Chart:mount'], 'Profiler reports after typing three characters');`),
      t('Changing the colour re-renders Chart once', js`const App = appModule().default;
const reports = [];
const v = await render(h(App, { onRender: (id, phase) => reports.push(id + ':' + phase) }));
await click(button(v, 'Change colour'));
assertEqual(reports, ['Chart:mount', 'Chart:update'], 'Profiler reports');
assert(texts(v, 'p').includes('Chart in green'), 'Should say "Chart in green"');`),
    ],
    hints: [
      'Put the `<Profiler>` **inside** `Chart`: if `Chart` is skipped, its Profiler isn\'t visited, so it reports nothing.',
      '`memo` compares props with `Object.is`. `color` is a string and `onRender` comes from App\'s props, so both stay the same while you type.',
    ],
  }),
  q({
    n: 4, title: 'Split context for fewer re-renders', slug: 'split-context', topic: 'performance', minutes: 35,
    summary: 'Separate state and actions into two contexts so components only re-render for what they use.',
    question: 'Split a context-based state setup so that components only rerender for the values they use.',
    details: [
      'Export `CounterProvider` with **two** contexts: one for the count, one for the actions `{ increment, reset }`. The actions object must never change identity',
      'Export hooks `useCount()` and `useCounterActions()`, and components `CountDisplay` (a `<p>` **Count: 3**) and `Controls` (buttons **Add one** and **Reset**)',
      'Both components count their own renders with a ref and show it: `<p>` **Display renders: 2** and `<p>` **Controls renders: 1**',
      'Clicking the buttons re-renders `CountDisplay` but never `Controls`, which only uses the actions',
    ],
    exportsNote: 'Export `CounterProvider`, `useCount`, `useCounterActions`, `CountDisplay` and `Controls` as well as `App`.',
    starter: js`import { createContext, ReactNode, useContext, useMemo, useRef, useState } from 'react';

type CounterValue = { count: number; increment: () => void; reset: () => void };
const CounterContext = createContext<CounterValue | null>(null);

export function CounterProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const value = { count, increment: () => setCount(count + 1), reset: () => setCount(0) };
  return <CounterContext.Provider value={value}>{children}</CounterContext.Provider>;
}

export function useCount() {
  return useContext(CounterContext)!.count;
}

export function useCounterActions() {
  const { increment, reset } = useContext(CounterContext)!;
  return { increment, reset };
}

export function CountDisplay() {
  const count = useCount();
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <p>Count: {count}</p>
      <p>Display renders: {renders.current}</p>
    </div>
  );
}

export function Controls() {
  const { increment, reset } = useCounterActions();
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <button onClick={increment}>Add one</button>
      <button onClick={reset}>Reset</button>
      <p>Controls renders: {renders.current}</p>
    </div>
  );
}

export default function App() {
  return (
    <CounterProvider>
      <CountDisplay />
      <Controls />
    </CounterProvider>
  );
}`,
    solution: js`import { createContext, ReactNode, useContext, useMemo, useRef, useState } from 'react';

type Actions = { increment: () => void; reset: () => void };
const CountContext = createContext<number | null>(null);
const ActionsContext = createContext<Actions | null>(null);

export function CounterProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const actions = useMemo<Actions>(() => ({
    increment: () => setCount(c => c + 1),
    reset: () => setCount(0),
  }), []);
  return (
    <ActionsContext.Provider value={actions}>
      <CountContext.Provider value={count}>{children}</CountContext.Provider>
    </ActionsContext.Provider>
  );
}

export function useCount() {
  const count = useContext(CountContext);
  if (count === null) throw new Error('useCount must be used inside CounterProvider');
  return count;
}

export function useCounterActions() {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useCounterActions must be used inside CounterProvider');
  return actions;
}

export function CountDisplay() {
  const count = useCount();
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <p>Count: {count}</p>
      <p>Display renders: {renders.current}</p>
    </div>
  );
}

export function Controls() {
  const { increment, reset } = useCounterActions();
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <button onClick={increment}>Add one</button>
      <button onClick={reset}>Reset</button>
      <p>Controls renders: {renders.current}</p>
    </div>
  );
}

export default function App() {
  return (
    <CounterProvider>
      <CountDisplay />
      <Controls />
    </CounterProvider>
  );
}`,
    tests: [
      t('Controls never re-renders', js`const v = await fresh();
const read = prefix => num(texts(v, 'p').find(p => p.startsWith(prefix)) || 'none');
await click(button(v, 'Add one'));
await click(button(v, 'Add one'));
await click(button(v, 'Add one'));
assertEqual(read('Count:'), 3, 'Count');
assertEqual(read('Display renders:'), 4, 'CountDisplay renders (mount + 3 updates)');
assertEqual(read('Controls renders:'), 1, 'Controls renders');
await click(button(v, 'Reset'));
assertEqual([read('Count:'), read('Controls renders:')], [0, 1], '(count, Controls renders) after Reset');`),
      t('The actions keep their identity', js`const CounterProvider = component('CounterProvider');
const useCounterActions = exported('useCounterActions');
const useCount = exported('useCount');
const seen = [];
function Probe() { const a = useCounterActions(); const c = useCount(); seen.push(a); return h('button', { onClick: a.increment }, 'inc ' + c); }
const v = await render(h(CounterProvider, null, h(Probe)));
await click(all(v, 'button')[0]);
await click(all(v, 'button')[0]);
assertEqual(txt(all(v, 'button')[0]), 'inc 2', 'Count after two increments');
assert(seen.length >= 3 && seen.every(a => a === seen[0]), 'useCounterActions() should return the same object on every render (useMemo)');`),
    ],
    hints: [
      'Every component that calls `useContext(X)` re-renders when X\'s value changes. So put the changing count and the never-changing actions in different contexts.',
      'Create the actions once with `useMemo(() => ({ ... }), [])` and functional updates like `setCount(c => c + 1)`.',
      '`App` passes `CountDisplay` and `Controls` as `children`, so the provider re-rendering doesn\'t re-render them by itself.',
    ],
  }),
  q({
    n: 5, title: 'Measure memoisation', slug: 'measure-memo', topic: 'performance', minutes: 35,
    summary: 'Build the same computed list with and without useMemo, and measure the difference.',
    question: 'Build two versions of a computed product list, one using useMemo and one without. Measure whether memoization helps.',
    details: [
      'Export `WithoutMemo` and `WithMemo`. Both take `products` (`{ id, name, price }[]`) and `maxPrice`, and show the products at or under `maxPrice`, sorted by price, as a `<p>` **2,000 products** (use `toLocaleString("en-US")`)',
      'Each has its own **Highlight** checkbox (unrelated state that only adds a class)',
      'Each counts its calculations with a ref (add 1 inside the calculation) and times the last one with `performance.now()`: `<p>` **Calculations: 3** and `<p>` **Last calculation: 1.4 ms** (one decimal)',
      '`App` renders both side by side with 20,000 generated products and a shared **Max price** number field. Add a comment saying what you measured',
    ],
    exportsNote: 'Export `WithoutMemo` and `WithMemo` as well as `App`.',
    starter: js`import { useMemo, useRef, useState } from 'react';

type Product = { id: number; name: string; price: number };
type Props = { products: Product[]; maxPrice: number };

export function WithoutMemo({ products, maxPrice }: Props) {
  return <p>0 products</p>;
}

export function WithMemo({ products, maxPrice }: Props) {
  return <p>0 products</p>;
}

const PRODUCTS: Product[] = Array.from({ length: 20000 }, (_, i) => ({ id: i, name: 'Product ' + i, price: (i * 7919) % 1000 }));

export default function App() {
  return (
    <div>
      <WithoutMemo products={PRODUCTS} maxPrice={500} />
      <WithMemo products={PRODUCTS} maxPrice={500} />
    </div>
  );
}`,
    solution: js`// Measured: toggling Highlight re-renders the component. WithoutMemo recalculates every time
// (Calculations goes up, a few ms each with 20,000 products); WithMemo keeps the same count and
// only recalculates when products or maxPrice change. For tiny lists the difference wouldn't matter.
import { useMemo, useRef, useState } from 'react';

type Product = { id: number; name: string; price: number };
type Props = { products: Product[]; maxPrice: number };

function filterAndSort(products: Product[], maxPrice: number) {
  return products.filter(p => p.price <= maxPrice).sort((a, b) => a.price - b.price);
}

function Report({ title, count, calculations, ms, highlight, onHighlight }: {
  title: string; count: number; calculations: number; ms: number; highlight: boolean; onHighlight: (v: boolean) => void;
}) {
  return (
    <section className={highlight ? 'card dark' : 'card'}>
      <h3>{title}</h3>
      <label><input type="checkbox" checked={highlight} onChange={e => onHighlight(e.target.checked)} /> Highlight</label>
      <p>{count.toLocaleString('en-US')} products</p>
      <p>Calculations: {calculations}</p>
      <p>Last calculation: {ms.toFixed(1)} ms</p>
    </section>
  );
}

export function WithoutMemo({ products, maxPrice }: Props) {
  const [highlight, setHighlight] = useState(false);
  const calculations = useRef(0);
  const ms = useRef(0);
  const start = performance.now();
  calculations.current += 1;
  const shown = filterAndSort(products, maxPrice);
  ms.current = performance.now() - start;
  return <Report title="Without useMemo" count={shown.length} calculations={calculations.current} ms={ms.current} highlight={highlight} onHighlight={setHighlight} />;
}

export function WithMemo({ products, maxPrice }: Props) {
  const [highlight, setHighlight] = useState(false);
  const calculations = useRef(0);
  const ms = useRef(0);
  const shown = useMemo(() => {
    const start = performance.now();
    calculations.current += 1;
    const result = filterAndSort(products, maxPrice);
    ms.current = performance.now() - start;
    return result;
  }, [products, maxPrice]);
  return <Report title="With useMemo" count={shown.length} calculations={calculations.current} ms={ms.current} highlight={highlight} onHighlight={setHighlight} />;
}

const PRODUCTS: Product[] = Array.from({ length: 20000 }, (_, i) => ({ id: i, name: 'Product ' + i, price: (i * 7919) % 1000 }));

export default function App() {
  const [maxPrice, setMaxPrice] = useState(500);
  return (
    <div>
      <label>Max price <input type="number" value={maxPrice} onChange={e => setMaxPrice(e.target.valueAsNumber || 0)} /></label>
      <div style={{ display: 'flex', gap: '1rem' }}>
        <WithoutMemo products={PRODUCTS} maxPrice={maxPrice} />
        <WithMemo products={PRODUCTS} maxPrice={maxPrice} />
      </div>
    </div>
  );
}`,
    tests: [
      t('Unrelated state: WithoutMemo recalculates, WithMemo does not', js`const products = Array.from({ length: 3000 }, (_, i) => ({ id: i, name: 'P' + i, price: i % 100 }));
for (const [name, expected] of [['WithoutMemo', 4], ['WithMemo', 1]]) {
  const C = component(name);
  const v = await render(h(C, { products, maxPrice: 49 }));
  const box = all(v, 'input[type="checkbox"]')[0];
  assert(box, name + ' should have a Highlight checkbox');
  for (let i = 0; i < 3; i++) await click(box);
  const calc = num(texts(v, 'p').find(p => p.startsWith('Calculations')) || 'none');
  assertEqual(calc, expected, name + ' calculations after toggling Highlight three times');
  assert(texts(v, 'p').includes('1,500 products'), name + ' should show "1,500 products", got: ' + texts(v, 'p').join(' | '));
  assert(texts(v, 'p').some(p => /^Last calculation: \d+\.\d ms$/.test(p)), name + ' should show "Last calculation: N.N ms"');
}`),
      t('Changing maxPrice recalculates both', js`const products = Array.from({ length: 100 }, (_, i) => ({ id: i, name: 'P' + i, price: i }));
for (const name of ['WithoutMemo', 'WithMemo']) {
  const C = component(name);
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = ReactDOM.createRoot(el);
  ReactDOM.flushSync(() => root.render(h(C, { products, maxPrice: 9 })));
  ReactDOM.flushSync(() => root.render(h(C, { products, maxPrice: 19 })));
  const ps = Array.from(el.querySelectorAll('p')).map(txt);
  root.unmount(); el.remove();
  assert(ps.includes('20 products'), name + ' with maxPrice 19 should show "20 products"');
  assertEqual(num(ps.find(p => p.startsWith('Calculations')) || 'none'), 2, name + ' calculations after one maxPrice change');
}`),
    ],
    hints: [
      'Count inside the calculation (inside the `useMemo` callback for the memoised version), so the number means "calculations", not "renders".',
      '`performance.now()` before and after the calculation gives its time in milliseconds.',
      'Memoisation has a cost too (storing results, comparing dependencies). Measure before adding it everywhere.',
    ],
  }),
  q({
    n: 6, title: 'Deferred search results', slug: 'deferred-value', topic: 'performance', minutes: 30,
    summary: 'Use useDeferredValue so the input stays responsive while expensive results render.',
    question: 'Use useDeferredValue to keep a search input responsive while rendering expensive results.',
    details: [
      'An input with `aria-label="Search"` and a memoised `SlowResults` component that receives the **deferred** query (from `useDeferredValue`) and renders 300 matching rows from a generated list of words',
      '`SlowResults` shows `<h2>` **Results for "<query>"** (`Results for ""` at first) above the rows',
      'While the deferred query is behind the input, give the results wrapper `aria-busy="true"` and `opacity: 0.5`',
    ],
    starter: js`import { memo, useDeferredValue, useState } from 'react';

const WORDS = Array.from({ length: 3000 }, (_, i) => 'word' + i);

function SlowResults({ query }: { query: string }) {
  const rows = WORDS.filter(w => w.includes(query)).slice(0, 300);
  return (
    <div>
      <h2>Results for "{query}"</h2>
      <ul>{rows.map(w => <li key={w}>{w}</li>)}</ul>
    </div>
  );
}

export default function App() {
  const [query, setQuery] = useState('');
  return (
    <div>
      <input aria-label="Search" value={query} onChange={e => setQuery(e.target.value)} />
      <SlowResults query={query} />
    </div>
  );
}`,
    solution: js`import { memo, useDeferredValue, useState } from 'react';

const WORDS = Array.from({ length: 3000 }, (_, i) => 'word' + i);

const SlowResults = memo(function SlowResults({ query }: { query: string }) {
  const rows = WORDS.filter(w => w.includes(query)).slice(0, 300);
  return (
    <div>
      <h2>Results for "{query}"</h2>
      <ul>{rows.map(w => <li key={w}>{w}</li>)}</ul>
    </div>
  );
});

export default function App() {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const stale = query !== deferredQuery;
  return (
    <div>
      <input aria-label="Search" value={query} onChange={e => setQuery(e.target.value)} />
      <div aria-busy={stale} style={{ opacity: stale ? 0.5 : 1 }}>
        <SlowResults query={deferredQuery} />
      </div>
    </div>
  );
}`,
    tests: [
      t('Results lag behind the input, then catch up', TYPE_NOW + js`
const v = await fresh();
const input = field(v, 'Search');
typeNow(input, 'word12');
await urgentOnly();
assertEqual(input.value, 'word12', 'The input should update straight away');
assertEqual(txt(one(v, 'h2')), 'Results for ""', 'The results should still show the old query in the urgent render');
const busy = v.querySelector('[aria-busy="true"]');
assert(busy, 'The results wrapper should have aria-busy="true" while it is behind');
assertEqual(busy.style.opacity, '0.5', 'Opacity while behind');
await waitFor(() => txt(one(v, 'h2')) === 'Results for "word12"', 'The results should catch up with the input');
assert(!v.querySelector('[aria-busy="true"]'), 'aria-busy should be gone once the results caught up');`),
      t('Shows the matching rows', js`const v = await fresh();
await typeInto(field(v, 'Search'), 'word299');
await waitFor(() => txt(one(v, 'h2')) === 'Results for "word299"', 'Results should update');
assertEqual(texts(v, 'li'), ['word299', 'word2990', 'word2991', 'word2992', 'word2993', 'word2994', 'word2995', 'word2996', 'word2997', 'word2998', 'word2999'], 'Rows');`),
    ],
    hints: [
      '`const deferredQuery = useDeferredValue(query)` first returns the old value, then re-renders in the background with the new one.',
      '`SlowResults` must be wrapped in `memo`: otherwise the urgent render would still re-render it.',
      '`query !== deferredQuery` tells you the results are stale.',
    ],
  }),
  q({
    n: 7, title: 'Transition-based navigation', slug: 'transition-navigation', topic: 'performance', minutes: 30,
    summary: 'Use useTransition so the current screen stays usable while a slower screen is prepared.',
    question: 'Use useTransition to keep the current screen responsive while preparing a slower screen.',
    details: [
      'Tabs as buttons **Home**, **Reports** and **Settings** (the current one has `aria-pressed="true"`), and below them the screen for the current tab with an `<h2>` naming it',
      'The Reports screen is slow: it renders 1,500 rows. Switch tabs inside `startTransition`, so the old screen stays visible and interactive while the new one renders',
      'While a switch is pending, show `<p role="status">` **Loading <tab>…** (for example **Loading Reports…**)',
    ],
    starter: js`import { useState, useTransition } from 'react';

type Tab = 'Home' | 'Reports' | 'Settings';

function Reports() {
  const rows = Array.from({ length: 1500 }, (_, i) => <li key={i}>Report row {i + 1}</li>);
  return <div><h2>Reports</h2><ul>{rows}</ul></div>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Home');
  return (
    <div>
      {(['Home', 'Reports', 'Settings'] as Tab[]).map(t => (
        <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>
      ))}
      {tab === 'Home' && <h2>Home</h2>}
      {tab === 'Reports' && <Reports />}
      {tab === 'Settings' && <h2>Settings</h2>}
    </div>
  );
}`,
    solution: js`import { useState, useTransition } from 'react';

type Tab = 'Home' | 'Reports' | 'Settings';

function Reports() {
  const rows = Array.from({ length: 1500 }, (_, i) => <li key={i}>Report row {i + 1}</li>);
  return <div><h2>Reports</h2><ul>{rows}</ul></div>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Home');
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const [isPending, startTransition] = useTransition();

  function select(next: Tab) {
    setPendingTab(next);
    startTransition(() => setTab(next));
  }

  return (
    <div>
      {(['Home', 'Reports', 'Settings'] as Tab[]).map(t => (
        <button key={t} aria-pressed={t === tab} onClick={() => select(t)}>{t}</button>
      ))}
      {isPending && pendingTab && <p role="status">Loading {pendingTab}…</p>}
      {tab === 'Home' && <h2>Home</h2>}
      {tab === 'Reports' && <Reports />}
      {tab === 'Settings' && <h2>Settings</h2>}
    </div>
  );
}`,
    tests: [
      t('The old screen stays while the new one is prepared', TYPE_NOW + js`
const v = await fresh();
button(v, 'Reports').click();
await urgentOnly();
assertEqual(txt(one(v, 'h2')), 'Home', 'The Home screen should stay visible while Reports is prepared');
assertEqual(texts(v, '[role="status"]'), ['Loading Reports…'], 'Pending message');
await waitFor(() => txt(one(v, 'h2')) === 'Reports', 'The Reports screen should appear');
assertEqual(all(v, '[role="status"]').length, 0, 'The pending message should disappear');
assertEqual(button(v, 'Reports').getAttribute('aria-pressed'), 'true', 'aria-pressed on Reports');
assertEqual(all(v, 'li').length, 1500, 'Report rows');`),
      t('Switching back works too', js`const v = await fresh();
await click(button(v, 'Settings'));
await waitFor(() => txt(one(v, 'h2')) === 'Settings', 'Settings should appear');
await click(button(v, 'Home'));
await waitFor(() => txt(one(v, 'h2')) === 'Home', 'Home should appear');`),
    ],
    hints: [
      '`const [isPending, startTransition] = useTransition()`, then `startTransition(() => setTab(next))`.',
      'Remember which tab is loading in a separate (urgent) state so the message can name it.',
    ],
  }),
  q({
    n: 8, title: 'Lazy-loaded routes', slug: 'lazy-routes', topic: 'performance', minutes: 35,
    summary: 'Load each page\'s code only when it is first visited, with a loading fallback.',
    question: 'Split a multi-page app into route-level bundles and show a loading fallback while a route loads.',
    details: [
      'The pages are in their own files: **Home.tsx**, **Reports.tsx** and **Settings.tsx** (already written; each records when its code runs). Don\'t import them normally in **App.tsx**',
      'Load them with `lazy(() => import(\'./Reports\'))` and render the current page inside `<Suspense fallback={<p role="status">Loading page…</p>}>`',
      'Route with the hash like the Medium router questions: `#/` Home, `#/reports` Reports, `#/settings` Settings, with a `<nav>` of `Link`s that call `event.preventDefault()` and set `location.hash`',
    ],
    fileNote: 'Write your code in **App.tsx**; the page files are ready to use. Keep `export default function App()`.',
    files: [
      { name: 'Home.tsx', starter: js`// Don't change this line: the tests use it to see when this page's code is loaded.
((window as any).__pagesLoaded ??= []).push('Home');

export default function Home() {
  return <h1>Home</h1>;
}` },
      { name: 'Reports.tsx', starter: js`// Don't change this line: the tests use it to see when this page's code is loaded.
((window as any).__pagesLoaded ??= []).push('Reports');

export default function Reports() {
  return (
    <div>
      <h1>Reports</h1>
      <p>Revenue is up 12% this quarter.</p>
    </div>
  );
}` },
      { name: 'Settings.tsx', starter: js`// Don't change this line: the tests use it to see when this page's code is loaded.
((window as any).__pagesLoaded ??= []).push('Settings');

export default function Settings() {
  return <h1>Settings</h1>;
}` },
    ],
    starter: js`import { lazy, Suspense, useEffect, useState } from 'react';
import Home from './Home';
import Reports from './Reports';
import Settings from './Settings';

export default function App() {
  return <Home />;
}`,
    solution: js`import { lazy, MouseEvent, ReactNode, Suspense, useEffect, useState } from 'react';

const Home = lazy(() => import('./Home'));
const Reports = lazy(() => import('./Reports'));
const Settings = lazy(() => import('./Settings'));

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

function Link({ to, children }: { to: string; children: ReactNode }) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    location.hash = to;
  };
  return <a href={'#' + to} onClick={go}>{children}</a>;
}

export default function App() {
  const path = useHashPath();
  const Page = path === '/reports' ? Reports : path === '/settings' ? Settings : Home;
  return (
    <div>
      <nav>
        <Link to="/">Home</Link> <Link to="/reports">Reports</Link> <Link to="/settings">Settings</Link>
      </nav>
      <Suspense fallback={<p role="status">Loading page…</p>}>
        <Page />
      </Suspense>
    </div>
  );
}`,
    tests: [
      t('A page\'s code loads only when it is visited', js`try {
  const loaded = () => (window.__pagesLoaded || []).slice();
  assert(!loaded().includes('Reports') && !loaded().includes('Settings'), 'Reports and Settings should not load until they are visited (loaded so far: ' + loaded().join(', ') + '). Use lazy(() => import(...)) instead of importing them at the top');
  await setHash('');
  const v = await fresh();
  await waitFor(() => v.querySelector('h1'), 'The Home page should show');
  // Navigate with a synchronous render, so the fallback is on screen before the page's code arrives.
  location.hash = '#/reports';
  ReactDOM.flushSync(() => { window.dispatchEvent(new HashChangeEvent('hashchange')); });
  assert(txt(v).includes('Loading page…'), 'While Reports loads, the Suspense fallback "Loading page…" should show (showing: ' + txt(v) + ')');
  await waitFor(() => v.querySelector('h1') && txt(v.querySelector('h1')) === 'Reports', 'The Reports page should show');
  assert(loaded().includes('Reports'), 'Reports should be loaded now');
  assert(!loaded().includes('Settings'), 'Settings should still not be loaded');
} finally { location.hash = ''; }`),
      t('Navigates with the links', js`try {
  await setHash('');
  const v = await fresh();
  await waitFor(() => v.querySelector('h1'), 'The Home page should show');
  await clickLink(all(v, 'nav a').find(a => txt(a) === 'Settings'));
  await waitFor(() => v.querySelector('h1') && txt(v.querySelector('h1')) === 'Settings', 'The Settings page should show after clicking Settings');
  await clickLink(all(v, 'nav a').find(a => txt(a) === 'Home'));
  await waitFor(() => v.querySelector('h1') && txt(v.querySelector('h1')) === 'Home', 'Home again');
} finally { location.hash = ''; }`),
    ],
    hints: [
      '`lazy` takes a function that returns `import(...)`; the module must have a default export (these do).',
      'A lazy component suspends the first time it renders, until its code has loaded: `<Suspense>` shows the fallback meanwhile.',
      'In a real build (Vite, webpack) each `import()` becomes its own file that the browser downloads on demand.',
    ],
  }),
  q({
    n: 9, title: 'Image gallery performance', slug: 'image-gallery', topic: 'performance', minutes: 30,
    summary: 'A large gallery with lazy-loaded images, reserved space and an accessible loading state.',
    question: 'Render a large image gallery with lazy-loaded images and an accessible loading state.',
    details: [
      '`Gallery` takes `images` (`{ id, src, alt, width, height }[]`) and renders a `<ul>`; each `<li>` holds a `<figure>` with the `<img>` and a `<figcaption>` with the alt text',
      'Every `<img>` has `loading="lazy"`, `decoding="async"`, its `alt`, and `width`/`height` attributes (so the page doesn\'t jump as images load)',
      'Until an image fires `load`, its `<figure>` has `aria-busy="true"`; afterwards `"false"`. If it fires `error`, show `<p>` **Image unavailable** in that figure',
      'Above the list, `<p role="status">` reads **Loaded 1 of 3 images**',
    ],
    exports: ['Gallery'],
    starter: js`import { useState } from 'react';

type Image = { id: number; src: string; alt: string; width: number; height: number };

export function Gallery({ images }: { images: Image[] }) {
  return (
    <ul>
      {images.map(img => <li key={img.id}><img src={img.src} /></li>)}
    </ul>
  );
}

const IMAGES: Image[] = Array.from({ length: 300 }, (_, i) => ({
  id: i + 1,
  src: 'https://picsum.photos/seed/dgh' + (i + 1) + '/300/200',
  alt: 'Sample photo ' + (i + 1),
  width: 300,
  height: 200,
}));

export default function App() {
  return <Gallery images={IMAGES} />;
}`,
    solution: js`import { useState } from 'react';

type Image = { id: number; src: string; alt: string; width: number; height: number };
type Status = 'loading' | 'loaded' | 'error';

export function Gallery({ images }: { images: Image[] }) {
  const [status, setStatus] = useState<Record<number, Status>>({});
  const loaded = images.filter(img => status[img.id] === 'loaded').length;
  const mark = (id: number, s: Status) => setStatus(current => ({ ...current, [id]: s }));

  return (
    <div>
      <p role="status">Loaded {loaded} of {images.length} images</p>
      <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 8, listStyle: 'none', padding: 0 }}>
        {images.map(img => {
          const s = status[img.id] ?? 'loading';
          return (
            <li key={img.id}>
              <figure aria-busy={s === 'loading'}>
                <img
                  src={img.src}
                  alt={img.alt}
                  width={img.width}
                  height={img.height}
                  loading="lazy"
                  decoding="async"
                  onLoad={() => mark(img.id, 'loaded')}
                  onError={() => mark(img.id, 'error')}
                />
                {s === 'error' && <p>Image unavailable</p>}
                <figcaption>{img.alt}</figcaption>
              </figure>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const IMAGES: Image[] = Array.from({ length: 300 }, (_, i) => ({
  id: i + 1,
  src: 'https://picsum.photos/seed/dgh' + (i + 1) + '/300/200',
  alt: 'Sample photo ' + (i + 1),
  width: 300,
  height: 200,
}));

export default function App() {
  return <Gallery images={IMAGES} />;
}`,
    tests: [
      t('Images are lazy, sized and described', js`const Gallery = component('Gallery');
const images = [1, 2, 3].map(i => ({ id: i, src: 'https://example.com/photo-' + i + '.jpg', alt: 'Photo ' + i, width: 120, height: 80 }));
const v = await render(h(Gallery, { images }));
const imgs = all(v, 'figure img');
assertEqual(imgs.length, 3, 'Images inside figures');
for (const img of imgs) {
  assertEqual([img.getAttribute('loading'), img.getAttribute('decoding')], ['lazy', 'async'], 'loading and decoding of ' + img.alt);
  assertEqual([img.getAttribute('width'), img.getAttribute('height')], ['120', '80'], 'width and height of ' + img.alt);
}
assertEqual(imgs.map(i => i.alt), ['Photo 1', 'Photo 2', 'Photo 3'], 'alt texts');
assertEqual(texts(v, 'figcaption'), ['Photo 1', 'Photo 2', 'Photo 3'], 'Captions');`),
      t('Loading state per image, and a summary', js`const Gallery = component('Gallery');
// The gallery is rendered off screen, so lazy images are not downloaded: the test fires load/error itself.
const images = [1, 2, 3].map(i => ({ id: i, src: 'https://example.com/photo-' + i + '.jpg', alt: 'Photo ' + i, width: 10, height: 10 }));
const v = await render(h(Gallery, { images }));
assertEqual(all(v, 'figure').map(f => f.getAttribute('aria-busy')), ['true', 'true', 'true'], 'aria-busy before loading');
assertEqual(texts(v, '[role="status"]'), ['Loaded 0 of 3 images'], 'Summary at first');
all(v, 'img')[0].dispatchEvent(new Event('load'));
await tick();
assertEqual(all(v, 'figure').map(f => f.getAttribute('aria-busy')), ['false', 'true', 'true'], 'aria-busy after the first image loads');
assertEqual(texts(v, '[role="status"]'), ['Loaded 1 of 3 images'], 'Summary after one load');
all(v, 'img')[1].dispatchEvent(new Event('error'));
await tick();
assert(txt(all(v, 'figure')[1]).includes('Image unavailable'), 'A failed image should say "Image unavailable"');`),
    ],
    hints: [
      '`loading="lazy"` lets the browser skip downloading images far below the visible area until the user scrolls near them.',
      '`width` and `height` let the browser reserve the right space before the image arrives.',
      'Keep a status per image id (`loading`, `loaded`, `error`) and update it from `onLoad` / `onError`.',
    ],
  }),
  q({
    n: 10, title: 'Stable event subscription', slug: 'stable-listener', topic: 'performance', minutes: 30,
    summary: 'Listen to a window event once, but always use the latest state.',
    question: 'Add a window event listener that uses the latest component state without repeatedly registering the listener.',
    details: [
      'A **Step** number field (starts at 1) and a `<p>` **Total: 0**. Pressing the **+** key anywhere adds the current step to the total',
      'Register the `keydown` listener on `window` **once** when the component mounts (not again when the step or total changes), and remove it when the component is removed',
      'The listener must still use the latest step: keep it in a ref that you update after each render',
    ],
    starter: js`import { useEffect, useRef, useState } from 'react';

export default function App() {
  const [step, setStep] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+') setTotal(total + step);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, total]);

  return (
    <div>
      <label>Step <input type="number" value={step} onChange={e => setStep(e.target.valueAsNumber || 0)} /></label>
      <p>Total: {total}</p>
    </div>
  );
}`,
    solution: js`import { useEffect, useRef, useState } from 'react';

export default function App() {
  const [step, setStep] = useState(1);
  const [total, setTotal] = useState(0);
  const stepRef = useRef(step);

  useEffect(() => {
    stepRef.current = step;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+') setTotal(t => t + stepRef.current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div>
      <label>Step <input type="number" value={step} onChange={e => setStep(e.target.valueAsNumber || 0)} /></label>
      <p>Total: {total}</p>
    </div>
  );
}`,
    tests: [
      t('Registers the listener once and uses the latest step', js`const realAdd = window.addEventListener, realRemove = window.removeEventListener;
let adds = 0, removes = 0;
window.addEventListener = function (type, fn, o) { if (type === 'keydown') adds++; return realAdd.call(this, type, fn, o); };
window.removeEventListener = function (type, fn, o) { if (type === 'keydown') removes++; return realRemove.call(this, type, fn, o); };
try {
  const v = await fresh();
  await pressKey(window, '+');
  await typeInto(field(v, 'Step'), '5');
  await pressKey(window, '+');
  await pressKey(window, '+');
  await typeInto(field(v, 'Step'), '2');
  await pressKey(window, '+');
  assert(texts(v, 'p').includes('Total: 13'), 'Total after +, step 5, +, +, step 2, + should be 13, got: ' + texts(v, 'p').join(' | '));
  assertEqual(adds, 1, 'keydown listeners registered on window');
  unmount();
  assertEqual(removes, 1, 'keydown listeners removed after unmount');
} finally { window.addEventListener = realAdd; window.removeEventListener = realRemove; }`),
      t('Other keys do nothing', js`const v = await fresh();
await pressKey(window, '-');
await pressKey(window, 'a');
assert(texts(v, 'p').includes('Total: 0'), 'Total after other keys');`),
    ],
    hints: [
      'An effect with `[]` runs once, but its function only sees the state from that first render. A ref gives it a box whose `.current` you keep up to date.',
      'Update the ref in an effect without a dependency array (runs after every render).',
      'For the total, the functional update `setTotal(t => t + ...)` avoids needing the total at all.',
    ],
  }),
  q({
    n: 11, title: 'Request race handling', slug: 'request-race', topic: 'async-state', minutes: 30,
    summary: 'Older, slower responses must never overwrite newer results, even when requests can\'t be cancelled.',
    question: 'Build a search experience where older, slower requests cannot overwrite newer results.',
    details: [
      '`Search` takes `search(query)`: an async function that returns `string[]` and **can\'t be cancelled** (like many SDKs)',
      'An input with `aria-label="Search"`; every non-empty change calls `search`. Show the results of the **latest** query only, as `<li>` items, with `<p>` **Results for "<query>"**',
      'Show `<p role="status">` **Searching…** while the latest request is running (not while only an older one is). If the latest request fails, show `<p role="alert">` **Search failed**; older failures are ignored',
    ],
    exports: ['Search'],
    starter: js`import { useRef, useState } from 'react';

export function Search({ search }: { search: (query: string) => Promise<string[]> }) {
  const [results, setResults] = useState<string[]>([]);
  async function change(query: string) {
    setResults(await search(query));
  }
  return (
    <div>
      <input aria-label="Search" onChange={e => change(e.target.value)} />
      <ul>{results.map(r => <li key={r}>{r}</li>)}</ul>
    </div>
  );
}

function fakeSearch(query: string) {
  const delay = 600 / query.length;
  return new Promise<string[]>(resolve => setTimeout(() => resolve([query + ' one', query + ' two']), delay));
}

export default function App() {
  return <Search search={fakeSearch} />;
}`,
    solution: js`import { useRef, useState } from 'react';

type State = { query: string; results: string[]; loading: boolean; error: boolean };

export function Search({ search }: { search: (query: string) => Promise<string[]> }) {
  const [state, setState] = useState<State>({ query: '', results: [], loading: false, error: false });
  const latest = useRef(0);

  async function change(value: string) {
    const query = value.trim();
    const id = ++latest.current;
    if (!query) {
      setState({ query: '', results: [], loading: false, error: false });
      return;
    }
    setState(s => ({ ...s, loading: true, error: false }));
    try {
      const results = await search(query);
      if (id === latest.current) setState({ query, results, loading: false, error: false });
    } catch {
      if (id === latest.current) setState(s => ({ ...s, loading: false, error: true }));
    }
  }

  return (
    <div>
      <input aria-label="Search" onChange={e => change(e.target.value)} />
      {state.loading && <p role="status">Searching…</p>}
      {state.error && <p role="alert">Search failed</p>}
      {state.query && <p>Results for "{state.query}"</p>}
      <ul>{state.results.map(r => <li key={r}>{r}</li>)}</ul>
    </div>
  );
}

function fakeSearch(query: string) {
  const delay = 600 / query.length;
  return new Promise<string[]>(resolve => setTimeout(() => resolve([query + ' one', query + ' two']), delay));
}

export default function App() {
  return <Search search={fakeSearch} />;
}`,
    tests: [
      t('A slow older response is ignored', js`const Search = component('Search');
const pending = {};
const v = await render(h(Search, { search: q => { const d = deferred(); pending[q] = d; return d.promise; } }));
await typeInto(field(v, 'Search'), 'c');
await typeInto(field(v, 'Search'), 'ca');
await typeInto(field(v, 'Search'), 'cat');
pending['cat'].resolve(['cat food']);
await tick(10);
assertEqual(texts(v, 'li'), ['cat food'], 'Results for the latest query');
assertEqual(all(v, '[role="status"]').length, 0, 'No "Searching…" once the latest request is done');
pending['c'].resolve(['car']);
pending['ca'].resolve(['cake']);
await tick(10);
assertEqual(texts(v, 'li'), ['cat food'], 'Results after older responses arrive late');
assert(texts(v, 'p').includes('Results for "cat"'), 'Heading for the latest query');`),
      t('Loading and errors follow the latest request only', js`const Search = component('Search');
const pending = {};
const v = await render(h(Search, { search: q => { const d = deferred(); pending[q] = d; return d.promise; } }));
await typeInto(field(v, 'Search'), 'a');
assertEqual(texts(v, '[role="status"]'), ['Searching…'], 'Searching while the latest request runs');
await typeInto(field(v, 'Search'), 'ab');
pending['a'].reject(new Error('old failure'));
await tick(10);
assertEqual(all(v, '[role="alert"]').length, 0, 'An older failure is ignored');
assertEqual(texts(v, '[role="status"]'), ['Searching…'], 'Still searching for "ab"');
pending['ab'].reject(new Error('latest failure'));
await tick(10);
assertEqual(texts(v, '[role="alert"]'), ['Search failed'], 'The latest failure shows');
assertEqual(all(v, '[role="status"]').length, 0, 'Searching… is gone');`),
    ],
    hints: [
      'Give every request a number from a counter kept in a ref. When a response arrives, use it only if its number is still the latest.',
      'Requests you can\'t cancel still finish: you just decide whether to listen to them.',
    ],
  }),
  q({
    n: 12, title: 'Request cancellation', slug: 'request-cancellation', topic: 'async-state', minutes: 30,
    summary: 'Abort an in-flight fetch when the query changes, the user cancels, or the page closes.',
    question: 'Cancel an in-flight fetch when the user changes the query or leaves the page.',
    details: [
      '`ArticleSearch` has an input with `aria-label="Search articles"`. Each non-empty, trimmed query fetches `https://dummyjson.com/posts/search?q=<query>` with an `AbortController` signal and lists the `title`s from `{ "posts": [...] }`',
      'Abort the running request when the query changes and when the component is removed',
      'While a request runs, show a **Cancel** button; clicking it aborts the request and shows `<p>` **Search cancelled**. An aborted request must never show an error',
    ],
    exports: ['ArticleSearch'],
    starter: js`import { useEffect, useRef, useState } from 'react';

type Post = { id: number; title: string };

export function ArticleSearch() {
  const [query, setQuery] = useState('');
  const [posts, setPosts] = useState<Post[]>([]);

  useEffect(() => {
    if (!query.trim()) return;
    fetch('https://dummyjson.com/posts/search?q=' + encodeURIComponent(query.trim()))
      .then(r => r.json())
      .then(data => setPosts(data.posts));
  }, [query]);

  return (
    <div>
      <input aria-label="Search articles" value={query} onChange={e => setQuery(e.target.value)} />
      <ul>{posts.map(p => <li key={p.id}>{p.title}</li>)}</ul>
    </div>
  );
}

export default function App() {
  return <ArticleSearch />;
}`,
    solution: js`import { useEffect, useRef, useState } from 'react';

type Post = { id: number; title: string };
type Status = 'idle' | 'loading' | 'done' | 'cancelled' | 'error';

export function ArticleSearch() {
  const [query, setQuery] = useState('');
  const [posts, setPosts] = useState<Post[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setPosts([]);
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('loading');
    fetch('https://dummyjson.com/posts/search?q=' + encodeURIComponent(term), { signal: controller.signal })
      .then(r => r.json())
      .then((data: { posts: Post[] }) => {
        setPosts(data.posts);
        setStatus('done');
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        setStatus('error');
      });
    return () => controller.abort();
  }, [query]);

  function cancel() {
    controllerRef.current?.abort();
    setStatus('cancelled');
  }

  return (
    <div>
      <input aria-label="Search articles" value={query} onChange={e => setQuery(e.target.value)} />
      {status === 'loading' && <button onClick={cancel}>Cancel</button>}
      {status === 'cancelled' && <p>Search cancelled</p>}
      {status === 'error' && <p role="alert">Search failed</p>}
      <ul>{posts.map(p => <li key={p.id}>{p.title}</li>)}</ul>
    </div>
  );
}

export default function App() {
  return <ArticleSearch />;
}`,
    tests: [
      t('Aborts the old request when the query changes', js`const ArticleSearch = component('ArticleSearch');
const signals = [];
const abortable = (url, init) => new Promise((resolve, reject) => {
  signals.push(init.signal);
  if (init.signal) init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
});
await withFetch(abortable, async calls => {
  const v = await render(h(ArticleSearch));
  await typeInto(field(v, 'Search articles'), 'react');
  await typeInto(field(v, 'Search articles'), 'react hooks');
  assertEqual(calls.map(c => c.url), ['https://dummyjson.com/posts/search?q=react', 'https://dummyjson.com/posts/search?q=react%20hooks'], 'Requests');
  assert(signals[0] instanceof AbortSignal, 'Pass an AbortController signal to fetch');
  assertEqual(signals.map(s => s.aborted), [true, false], 'Aborted requests');
  unmount();
  assertEqual(signals[1].aborted, true, 'The running request should be aborted when the component is removed');
});`),
      t('Cancel aborts without an error', js`const ArticleSearch = component('ArticleSearch');
let signal = null;
await withFetch((url, init) => new Promise((resolve, reject) => { signal = init.signal; signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))); }), async () => {
  const v = await render(h(ArticleSearch));
  await typeInto(field(v, 'Search articles'), 'css');
  await click(button(v, 'Cancel'));
  await tick(10);
  assertEqual(signal.aborted, true, 'Cancel should abort the request');
  assert(texts(v, 'p').includes('Search cancelled'), 'Should say "Search cancelled"');
  assertEqual(all(v, '[role="alert"]').length, 0, 'No error for a cancelled request');
  assert(!hasButton(v, 'Cancel'), 'The Cancel button should disappear');
});`),
      t('Shows the results', js`const ArticleSearch = component('ArticleSearch');
await withFetch(async () => json({ posts: [{ id: 1, title: 'Hooks in depth' }] }), async () => {
  const v = await render(h(ArticleSearch));
  await typeInto(field(v, 'Search articles'), 'hooks');
  await tick(20);
  assertEqual(texts(v, 'li'), ['Hooks in depth'], 'Results');
});`),
    ],
    hints: [
      'Create one `AbortController` per request inside the effect, and abort it in the cleanup: that covers both "query changed" and "component removed".',
      'Keep the current controller in a ref so the Cancel button can reach it.',
      'An aborted fetch rejects with an error whose `name` is `"AbortError"`: treat it as "nothing happened".',
    ],
  }),
  q({
    n: 13, title: 'Stale-while-revalidate', slug: 'stale-while-revalidate', topic: 'async-state', minutes: 35,
    summary: 'Show cached data at once, then refresh it in the background.',
    question: 'Show cached results immediately, then update them after fetching fresh data.',
    details: [
      'Export a hook `useCachedFetch<T>(url)` returning `{ data, error, isValidating }`. Keep a cache **outside** components (a module-level `Map`), shared by every component using the hook, and export `clearCache()`',
      'On mount: if the URL is cached, return the cached data **in the very first render**; either way, fetch fresh data (`isValidating` is true meanwhile), then store and return it',
      'If the refresh fails, keep showing the cached data and set `error`',
      '`UserCard` (exported) uses it for `https://jsonplaceholder.typicode.com/users/1`: `<p>` with the name, `<p>` **Loading…** when there is no data yet, and `<p role="status">` **Refreshing…** while validating. `App` starts with the card **hidden** and has a **Show card** / **Hide card** button: show, hide and show it again to see the cache at work (starting hidden also means no request runs while the tests do)',
    ],
    exportsNote: 'Export `useCachedFetch`, `clearCache` and `UserCard` as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

export function clearCache() {}

export function useCachedFetch<T>(url: string) {
  const [data, setData] = useState<T | undefined>(undefined);
  useEffect(() => {
    fetch(url).then(r => r.json()).then(setData);
  }, [url]);
  return { data, error: null as Error | null, isValidating: false };
}

export function UserCard() {
  const { data } = useCachedFetch<{ name: string }>('https://jsonplaceholder.typicode.com/users/1');
  return <p>{data ? data.name : 'Loading…'}</p>;
}

export default function App() {
  const [show, setShow] = useState(false);
  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide card' : 'Show card'}</button>
      {show && <UserCard />}
    </div>
  );
}`,
    solution: js`import { useEffect, useState } from 'react';

const cache = new Map<string, unknown>();

export function clearCache() {
  cache.clear();
}

export function useCachedFetch<T>(url: string) {
  const [data, setData] = useState<T | undefined>(() => cache.get(url) as T | undefined);
  const [error, setError] = useState<Error | null>(null);
  const [isValidating, setValidating] = useState(true);

  useEffect(() => {
    let active = true;
    setData(cache.get(url) as T | undefined);
    setValidating(true);
    setError(null);
    fetch(url)
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then((fresh: T) => {
        cache.set(url, fresh);
        if (active) setData(fresh);
      })
      .catch((e: Error) => { if (active) setError(e); })
      .finally(() => { if (active) setValidating(false); });
    return () => { active = false; };
  }, [url]);

  return { data, error, isValidating };
}

export function UserCard() {
  const { data, isValidating } = useCachedFetch<{ name: string }>('https://jsonplaceholder.typicode.com/users/1');
  return (
    <div>
      <p>{data ? data.name : 'Loading…'}</p>
      {isValidating && data && <p role="status">Refreshing…</p>}
    </div>
  );
}

export default function App() {
  const [show, setShow] = useState(false);
  return (
    <div>
      <button onClick={() => setShow(!show)}>{show ? 'Hide card' : 'Show card'}</button>
      {show && <UserCard />}
    </div>
  );
}`,
    tests: [
      t('Cached data shows in the first render, then refreshes', js`const UserCard = component('UserCard');
exported('clearCache')();
let n = 0;
const second = deferred();
await withFetch(() => (++n === 1 ? Promise.resolve(json({ name: 'Leanne' })) : second.promise), async () => {
  await render(h(UserCard));
  await tick(20);
  unmount();
  const v = mount(h(UserCard));
  assert(texts(v, 'p').includes('Leanne'), 'The cached name should show in the very first render');
  await tick();
  assertEqual(texts(v, '[role="status"]'), ['Refreshing…'], 'Refreshing while the new request runs');
  second.resolve(json({ name: 'Leanne Graham' }));
  await tick(20);
  assert(texts(v, 'p').includes('Leanne Graham'), 'The fresh name after revalidating');
  assertEqual(all(v, '[role="status"]').length, 0, 'Refreshing… is gone');
});`),
      t('No cache: loading first; failed refresh keeps the data', js`const UserCard = component('UserCard');
const useCachedFetch = exported('useCachedFetch');
exported('clearCache')();
let n = 0;
await withFetch(async () => (++n === 1 ? json({ name: 'Ervin' }) : json({}, 500)), async () => {
  const v = mount(h(UserCard));
  assert(texts(v, 'p').includes('Loading…'), 'Without a cache: "Loading…"');
  await tick(20);
  unmount();
  const { result } = await renderHook(() => useCachedFetch('https://jsonplaceholder.typicode.com/users/1'));
  await tick(20);
  assertEqual(result.current.data, { name: 'Ervin' }, 'The cached data stays after a failed refresh');
  assert(result.current.error instanceof Error, 'error should be set after a failed refresh');
  assertEqual(result.current.isValidating, false, 'isValidating after the refresh finished');
});`),
      t('The cache is shared and can be cleared', js`const useCachedFetch = exported('useCachedFetch');
const clearCache = exported('clearCache');
clearCache();
await withFetch(async url => json({ url }), async () => {
  await renderHook(() => useCachedFetch('/a'));
  await tick(20);
  unmount();
  let firstData = 'not rendered';
  await renderHook(() => { const r = useCachedFetch('/a'); if (firstData === 'not rendered') firstData = r.data; return r; });
  assertEqual(firstData, { url: '/a' }, 'Another component gets the cached data in its first render');
  unmount();
  clearCache();
  firstData = 'not rendered';
  await renderHook(() => { const r = useCachedFetch('/a'); if (firstData === 'not rendered') firstData = r.data; return r; });
  assertEqual(firstData, undefined, 'No data in the first render after clearCache()');
  unmount();
});`),
    ],
    hints: [
      'A `Map` declared outside the component lives as long as the page, so it is shared by every component and every mount.',
      'Read the cache in `useState`\'s initialiser so the first render already has data.',
      'Only overwrite the cache when a fetch succeeds.',
    ],
  }),
  q({
    n: 14, title: 'Optimistic update with rollback', slug: 'optimistic-update', topic: 'async-state', minutes: 30,
    summary: 'Show an edit straight away, and restore the previous value if the server rejects it.',
    question: 'Let users edit an item before the server responds. Restore the previous value if the request fails.',
    details: [
      '`EditableTitle` takes `initialTitle` and `saveTitle(title)`, an async function that returns the saved title or throws',
      'It shows `<h2>` with the title and an **Edit** button. Editing shows a field labelled **Title** and a **Save** button',
      'On **Save**, show the new title in the `<h2>` **at once** with `<p role="status">` **Saving…**. When the request succeeds, use the title the server returned. If it fails, put the previous title back and show `<p role="alert">` **Could not save. Your change was undone.**',
    ],
    exports: ['EditableTitle'],
    starter: js`import { FormEvent, useState } from 'react';

type Props = { initialTitle: string; saveTitle: (title: string) => Promise<string> };

export function EditableTitle({ initialTitle, saveTitle }: Props) {
  return <h2>{initialTitle}</h2>;
}

function fakeSave(title: string) {
  return new Promise<string>((resolve, reject) =>
    setTimeout(() => (title.toLowerCase().includes('fail') ? reject(new Error('Rejected')) : resolve(title.trim())), 800),
  );
}

export default function App() {
  return <EditableTitle initialTitle="Quarterly report" saveTitle={fakeSave} />;
}`,
    solution: js`import { FormEvent, useState } from 'react';

type Props = { initialTitle: string; saveTitle: (title: string) => Promise<string> };

export function EditableTitle({ initialTitle, saveTitle }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft === null) return;
    const previous = title;
    setTitle(draft);
    setDraft(null);
    setSaving(true);
    setError('');
    try {
      setTitle(await saveTitle(draft));
    } catch {
      setTitle(previous);
      setError('Could not save. Your change was undone.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h2>{title}</h2>
      {saving && <p role="status">Saving…</p>}
      {error && <p role="alert">{error}</p>}
      {draft === null ? (
        <button onClick={() => setDraft(title)} disabled={saving}>Edit</button>
      ) : (
        <form onSubmit={handleSubmit}>
          <label>Title <input value={draft} onChange={e => setDraft(e.target.value)} /></label>
          <button>Save</button>
        </form>
      )}
    </div>
  );
}

function fakeSave(title: string) {
  return new Promise<string>((resolve, reject) =>
    setTimeout(() => (title.toLowerCase().includes('fail') ? reject(new Error('Rejected')) : resolve(title.trim())), 800),
  );
}

export default function App() {
  return <EditableTitle initialTitle="Quarterly report" saveTitle={fakeSave} />;
}`,
    tests: [
      t('Shows the new title at once, then the saved one', js`const EditableTitle = component('EditableTitle');
const req = deferred();
let sent = null;
const v = await render(h(EditableTitle, { initialTitle: 'Old', saveTitle: t => { sent = t; return req.promise; } }));
await click(button(v, 'Edit'));
await typeInto(field(v, 'Title'), ' New title ');
await pressSubmit(v, 'Save');
assertEqual(sent, ' New title ', 'saveTitle should get the typed title');
assertEqual(txt(one(v, 'h2')), 'New title', 'The heading should change before the server answers');
assertEqual(texts(v, '[role="status"]'), ['Saving…'], 'Saving message');
req.resolve('New title (saved)');
await tick(10);
assertEqual(txt(one(v, 'h2')), 'New title (saved)', 'The title the server returned');
assertEqual(all(v, '[role="status"]').length, 0, 'Saving… is gone');`),
      t('Rolls back when saving fails', js`const EditableTitle = component('EditableTitle');
const req = deferred();
const v = await render(h(EditableTitle, { initialTitle: 'Old', saveTitle: () => req.promise }));
await click(button(v, 'Edit'));
await typeInto(field(v, 'Title'), 'Broken');
await pressSubmit(v, 'Save');
req.reject(new Error('500'));
await tick(10);
assertEqual(txt(one(v, 'h2')), 'Old', 'The previous title is back');
assertEqual(texts(v, '[role="alert"]'), ['Could not save. Your change was undone.'], 'Error message');`),
    ],
    hints: ['Remember the previous value before you change it, then `try { await save } catch { restore }`.', 'Saving in a `finally` block makes sure the "Saving…" state always ends.'],
  }),
  q({
    n: 15, title: 'Concurrent edits', slug: 'concurrent-edits', topic: 'async-state', minutes: 35,
    summary: 'Two quick edits to the same item: an older response must never overwrite the latest change.',
    question: 'Handle two updates to the same item so an older response cannot overwrite the latest user change.',
    details: [
      '`NoteEditor` takes `initialText` and `saveNote(text)` (async, returns the saved text or throws). It has a field labelled **Note**, a **Save** button and a `<p>` **Saved: <text>** with the last text the server confirmed',
      'Users may press **Save** again before the first save finishes. Number each save: only the response for the **latest** save may change what is shown (both the field and **Saved:**)',
      'If an older save fails, ignore it. If the latest save fails, keep the user\'s text in the field and show `<p role="alert">` **Your latest change was not saved**',
    ],
    exports: ['NoteEditor'],
    starter: js`import { useRef, useState } from 'react';

type Props = { initialText: string; saveNote: (text: string) => Promise<string> };

export function NoteEditor({ initialText, saveNote }: Props) {
  const [text, setText] = useState(initialText);
  const [saved, setSaved] = useState(initialText);

  async function save() {
    const result = await saveNote(text);
    setText(result);
    setSaved(result);
  }

  return (
    <div>
      <label>Note <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button onClick={save}>Save</button>
      <p>Saved: {saved}</p>
    </div>
  );
}

function fakeSave(text: string) {
  return new Promise<string>(resolve => setTimeout(() => resolve(text), 300 + Math.random() * 900));
}

export default function App() {
  return <NoteEditor initialText="Buy milk" saveNote={fakeSave} />;
}`,
    solution: js`import { useRef, useState } from 'react';

type Props = { initialText: string; saveNote: (text: string) => Promise<string> };

export function NoteEditor({ initialText, saveNote }: Props) {
  const [text, setText] = useState(initialText);
  const [saved, setSaved] = useState(initialText);
  const [error, setError] = useState('');
  const latest = useRef(0);

  async function save() {
    const version = ++latest.current;
    setError('');
    try {
      const result = await saveNote(text);
      if (version !== latest.current) return;
      setText(result);
      setSaved(result);
    } catch {
      if (version === latest.current) setError('Your latest change was not saved');
    }
  }

  return (
    <div>
      <label>Note <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button onClick={save}>Save</button>
      <p>Saved: {saved}</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function fakeSave(text: string) {
  return new Promise<string>(resolve => setTimeout(() => resolve(text), 300 + Math.random() * 900));
}

export default function App() {
  return <NoteEditor initialText="Buy milk" saveNote={fakeSave} />;
}`,
    tests: [
      t('An older response arriving late changes nothing', js`const NoteEditor = component('NoteEditor');
const pending = {};
const v = await render(h(NoteEditor, { initialText: 'start', saveNote: t => { const d = deferred(); pending[t] = d; return d.promise; } }));
await typeInto(field(v, 'Note'), 'first');
await click(button(v, 'Save'));
await typeInto(field(v, 'Note'), 'second');
await click(button(v, 'Save'));
pending['second'].resolve('second');
await tick(10);
assertEqual([field(v, 'Note').value, texts(v, 'p')[0]], ['second', 'Saved: second'], 'After the latest save');
pending['first'].resolve('first');
await tick(10);
assertEqual([field(v, 'Note').value, texts(v, 'p')[0]], ['second', 'Saved: second'], 'After the older save finishes late');`),
      t('Only the latest failure is reported', js`const NoteEditor = component('NoteEditor');
const pending = {};
const v = await render(h(NoteEditor, { initialText: 'start', saveNote: t => { const d = deferred(); pending[t] = d; return d.promise; } }));
await typeInto(field(v, 'Note'), 'one');
await click(button(v, 'Save'));
await typeInto(field(v, 'Note'), 'two');
await click(button(v, 'Save'));
pending['one'].reject(new Error('old'));
await tick(10);
assertEqual(all(v, '[role="alert"]').length, 0, 'An older failure is ignored');
pending['two'].reject(new Error('latest'));
await tick(10);
assertEqual(texts(v, '[role="alert"]'), ['Your latest change was not saved'], 'Error for the latest save');
assertEqual(field(v, 'Note').value, 'two', 'The user\'s text stays in the field');
assertEqual(texts(v, 'p')[0], 'Saved: start', 'Saved text is unchanged');`),
    ],
    hints: ['Keep a save counter in a ref. Each save remembers its number; after `await`, compare it with the counter.', 'This is the same idea as ignoring stale search responses, applied to writes.'],
  }),
  q({
    n: 16, title: 'Infinite scrolling', slug: 'infinite-scroll', topic: 'async-state', minutes: 40,
    summary: 'Load more results as the user nears the bottom, without duplicate requests.',
    question: 'Load more results as the user nears the bottom, while preventing duplicate requests.',
    details: [
      '`InfiniteList` takes `loadPage(page)`, async, returning `{ items: string[]; hasMore: boolean }`. Pages start at 1; load page 1 when the component appears',
      'Below the `<ul>`, render a sentinel `<div className="sentinel">`. Watch it with an `IntersectionObserver` (`rootMargin: "200px"`); when it intersects, load the next page and append its items',
      'Never request a page while another request is running, or twice. When `hasMore` is false, stop observing and show `<p>` **No more results**',
      'Show `<p role="status">` **Loading more…** while loading. Disconnect the observer when the component is removed',
    ],
    exports: ['InfiniteList'],
    starter: js`import { useEffect, useRef, useState } from 'react';

type Page = { items: string[]; hasMore: boolean };

export function InfiniteList({ loadPage }: { loadPage: (page: number) => Promise<Page> }) {
  const [items, setItems] = useState<string[]>([]);
  return (
    <div>
      <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
      <div className="sentinel" />
    </div>
  );
}

function fakeLoad(page: number): Promise<Page> {
  const items = Array.from({ length: 20 }, (_, i) => 'Result ' + ((page - 1) * 20 + i + 1));
  return new Promise(resolve => setTimeout(() => resolve({ items, hasMore: page < 5 }), 400));
}

export default function App() {
  return <InfiniteList loadPage={fakeLoad} />;
}`,
    solution: js`import { useCallback, useEffect, useRef, useState } from 'react';

type Page = { items: string[]; hasMore: boolean };

export function InfiniteList({ loadPage }: { loadPage: (page: number) => Promise<Page> }) {
  const [items, setItems] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const nextPage = useRef(1);
  const busy = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadNext = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const page = await loadPage(nextPage.current);
      nextPage.current += 1;
      setItems(current => [...current, ...page.items]);
      setHasMore(page.hasMore);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [loadPage]);

  useEffect(() => {
    loadNext();
  }, [loadNext]);

  useEffect(() => {
    if (!hasMore || !sentinel.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) loadNext();
    }, { rootMargin: '200px' });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, loadNext]);

  return (
    <div>
      <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
      {loading && <p role="status">Loading more…</p>}
      {hasMore ? <div className="sentinel" ref={sentinel} style={{ height: 1 }} /> : <p>No more results</p>}
    </div>
  );
}

function fakeLoad(page: number): Promise<Page> {
  const items = Array.from({ length: 20 }, (_, i) => 'Result ' + ((page - 1) * 20 + i + 1));
  return new Promise(resolve => setTimeout(() => resolve({ items, hasMore: page < 5 }), 400));
}

export default function App() {
  return <InfiniteList loadPage={fakeLoad} />;
}`,
    tests: [
      t('Loads pages as the sentinel appears, without duplicates', js`const InfiniteList = component('InfiniteList');
const RealIO = window.IntersectionObserver;
const observers = [];
window.IntersectionObserver = class {
  constructor(cb, opts) { this.cb = cb; this.opts = opts || {}; this.targets = []; this.disconnected = false; observers.push(this); }
  observe(el) { this.targets.push(el); }
  unobserve(el) { this.targets = this.targets.filter(t => t !== el); }
  disconnect() { this.disconnected = true; this.targets = []; }
  fire() { if (!this.disconnected && this.targets.length) this.cb(this.targets.map(t => ({ isIntersecting: true, target: t })), this); }
};
const fireAll = () => observers.forEach(o => o.fire());
try {
  const requested = [];
  const pending = {};
  const v = await render(h(InfiniteList, { loadPage: p => { requested.push(p); pending[p] = deferred(); return pending[p].promise; } }));
  assertEqual(requested, [1], 'Page 1 loads when the component appears');
  assertEqual(texts(v, '[role="status"]'), ['Loading more…'], 'Loading message');
  fireAll(); fireAll();
  await tick();
  assertEqual(requested, [1], 'No new request while page 1 is still loading');
  pending[1].resolve({ items: ['a', 'b'], hasMore: true });
  await tick(10);
  assert(observers.some(o => !o.disconnected && o.targets.some(t => t.classList.contains('sentinel'))), 'An IntersectionObserver should watch the .sentinel element');
  assert(observers.some(o => o.opts.rootMargin === '200px'), 'Use rootMargin: "200px"');
  fireAll(); fireAll();
  await tick();
  assertEqual(requested, [1, 2], 'One request for page 2, even if the sentinel intersects twice');
  pending[2].resolve({ items: ['c'], hasMore: false });
  await tick(10);
  assertEqual(texts(v, 'li'), ['a', 'b', 'c'], 'Items');
  assert(texts(v, 'p').includes('No more results'), 'End message');
  fireAll();
  await tick();
  assertEqual(requested, [1, 2], 'No requests after the last page');
} finally { window.IntersectionObserver = RealIO; }`),
      t('Disconnects when removed', js`const InfiniteList = component('InfiniteList');
const RealIO = window.IntersectionObserver;
const observers = [];
window.IntersectionObserver = class {
  constructor(cb) { this.disconnected = false; observers.push(this); }
  observe() {} unobserve() {} disconnect() { this.disconnected = true; }
};
try {
  await render(h(InfiniteList, { loadPage: async () => ({ items: ['x'], hasMore: true }) }));
  await tick(10);
  assert(observers.length > 0, 'An IntersectionObserver should be created');
  unmount();
  assert(observers.every(o => o.disconnected), 'Every observer should be disconnected when the component is removed');
} finally { window.IntersectionObserver = RealIO; }`),
    ],
    hints: [
      'Keep "is a request running?" and "next page number" in refs: the observer callback needs their current values immediately, not after a re-render.',
      'Create the observer in an effect, `observe(sentinel)`, and return `() => observer.disconnect()`.',
    ],
  }),
  q({
    n: 17, title: 'Polling that pauses when hidden', slug: 'visibility-polling', topic: 'async-state', minutes: 30,
    summary: 'Refresh data periodically while the page is visible, and pause while it is hidden.',
    question: 'Refresh data periodically while the page is visible, and pause polling when it is hidden.',
    details: [
      '`LiveStatus` takes `fetchStatus()` (async, returns a string) and `interval` in ms (default 5000). Show `<p>` **Status: <value>**',
      'Fetch when the component appears and then every `interval` ms, but only while `document.visibilityState` is `"visible"`',
      'When the page becomes hidden (`visibilitychange` event), stop the timer. When it becomes visible again, fetch at once and restart the timer. Clean everything up when the component is removed',
    ],
    exports: ['LiveStatus'],
    starter: js`import { useEffect, useState } from 'react';

type Props = { fetchStatus: () => Promise<string>; interval?: number };

export function LiveStatus({ fetchStatus, interval = 5000 }: Props) {
  const [status, setStatus] = useState('…');
  useEffect(() => {
    const id = setInterval(() => fetchStatus().then(setStatus), interval);
    return () => clearInterval(id);
  }, [fetchStatus, interval]);
  return <p>Status: {status}</p>;
}

let n = 0;
const fakeStatus = () => Promise.resolve('All systems normal (check ' + ++n + ')');

export default function App() {
  return <LiveStatus fetchStatus={fakeStatus} interval={3000} />;
}`,
    solution: js`import { useEffect, useState } from 'react';

type Props = { fetchStatus: () => Promise<string>; interval?: number };

export function LiveStatus({ fetchStatus, interval = 5000 }: Props) {
  const [status, setStatus] = useState('…');

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = () => fetchStatus().then(s => { if (active) setStatus(s); }).catch(() => {});
    const start = () => {
      if (timer !== undefined) return;
      load();
      timer = setInterval(load, interval);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop());

    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchStatus, interval]);

  return <p>Status: {status}</p>;
}

let n = 0;
const fakeStatus = () => Promise.resolve('All systems normal (check ' + ++n + ')');

export default function App() {
  return <LiveStatus fetchStatus={fakeStatus} interval={3000} />;
}`,
    tests: [
      t('Polls while visible, pauses while hidden', js`const LiveStatus = component('LiveStatus');
let state = 'visible';
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
const setVisibility = s => { state = s; document.dispatchEvent(new Event('visibilitychange')); };
try {
  let calls = 0;
  const v = await render(h(LiveStatus, { fetchStatus: async () => 'ok ' + (++calls), interval: 40 }));
  await tick(10);
  assertEqual(calls, 1, 'One fetch when the component appears');
  await tick(100);
  assert(calls >= 3, 'Expected at least 3 fetches after about 110 ms with a 40 ms interval, got ' + calls);
  setVisibility('hidden');
  const paused = calls;
  await tick(130);
  assertEqual(calls, paused, 'Fetches while the page is hidden');
  setVisibility('visible');
  await tick(10);
  assertEqual(calls, paused + 1, 'One fetch right away when the page becomes visible');
  assert(texts(v, 'p')[0] === 'Status: ok ' + calls, 'The latest status should be shown, got: ' + texts(v, 'p')[0]);
  await tick(60);
  assert(calls >= paused + 2, 'Polling should restart after becoming visible');
} finally { delete document.visibilityState; unmount(); }`),
      t('Does not poll when starting hidden, and cleans up', js`const LiveStatus = component('LiveStatus');
let state = 'hidden';
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
try {
  let calls = 0;
  await render(h(LiveStatus, { fetchStatus: async () => { calls++; return 'x'; }, interval: 30 }));
  await tick(80);
  assertEqual(calls, 0, 'Fetches while hidden from the start');
  state = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  await tick(10);
  unmount();
  const before = calls;
  await tick(80);
  assertEqual(calls, before, 'Fetches after the component was removed');
  document.dispatchEvent(new Event('visibilitychange'));
  await tick(10);
  assertEqual(calls, before, 'The visibilitychange listener should be removed too');
} finally { delete document.visibilityState; }`),
    ],
    hints: [
      'Write `start()` and `stop()` helpers inside the effect, and a `visibilitychange` handler that calls one of them.',
      'Check `document.visibilityState` once at the start too: the page might already be hidden.',
    ],
  }),
  q({
    n: 18, title: 'Offline change queue', slug: 'offline-queue', topic: 'async-state', minutes: 40,
    summary: 'Keep changes made while offline, and send them in order when the connection returns.',
    question: 'Store user changes while offline and submit them when connectivity returns.',
    details: [
      '`OfflineNotes` takes `saveNote(text)` (async). A field labelled **New note** and an **Add** button add a note to the list (`<li>`) at once',
      'If `navigator.onLine` is true, save the note straight away. If it is false, or the save fails, keep it in a queue and mark its `<li>` with **(pending)**',
      'When the `online` event fires, send the queued notes **one at a time, in order**. Stop at the first failure and keep the rest queued. Show `<p role="status">` **Offline: 2 changes waiting** while offline with a non-empty queue',
    ],
    exports: ['OfflineNotes'],
    starter: js`import { FormEvent, useEffect, useRef, useState } from 'react';

export function OfflineNotes({ saveNote }: { saveNote: (text: string) => Promise<void> }) {
  const [notes, setNotes] = useState<string[]>([]);
  const [text, setText] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotes([...notes, text]);
    saveNote(text);
    setText('');
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>New note <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button>Add</button>
      <ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
    </form>
  );
}

const fakeSave = (text: string) => new Promise<void>(resolve => setTimeout(resolve, 300));

export default function App() {
  return <OfflineNotes saveNote={fakeSave} />;
}`,
    solution: js`import { FormEvent, useEffect, useRef, useState } from 'react';

type Note = { id: number; text: string; pending: boolean };

export function OfflineNotes({ saveNote }: { saveNote: (text: string) => Promise<void> }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const queue = useRef<Note[]>([]);
  const flushing = useRef(false);
  const nextId = useRef(1);

  const markSaved = (id: number) => setNotes(ns => ns.map(n => (n.id === id ? { ...n, pending: false } : n)));

  async function flush() {
    if (flushing.current) return;
    flushing.current = true;
    try {
      while (queue.current.length > 0 && navigator.onLine) {
        const note = queue.current[0];
        try {
          await saveNote(note.text);
        } catch {
          break;
        }
        queue.current = queue.current.slice(1);
        markSaved(note.id);
      }
    } finally {
      flushing.current = false;
    }
  }

  useEffect(() => {
    const goOnline = () => { setOnline(true); flush(); };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    const note = { id: nextId.current++, text: value, pending: true };
    setNotes(ns => [...ns, note]);
    setText('');
    queue.current = [...queue.current, note];
    if (navigator.onLine) flush();
  }

  const waiting = notes.filter(n => n.pending).length;

  return (
    <form onSubmit={handleSubmit}>
      <label>New note <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button>Add</button>
      {!online && waiting > 0 && <p role="status">Offline: {waiting} {waiting === 1 ? 'change' : 'changes'} waiting</p>}
      <ul>{notes.map(n => <li key={n.id}>{n.text}{n.pending ? ' (pending)' : ''}</li>)}</ul>
    </form>
  );
}

const fakeSave = (text: string) => new Promise<void>(resolve => setTimeout(resolve, 300));

export default function App() {
  return <OfflineNotes saveNote={fakeSave} />;
}`,
    tests: [
      t('Queues while offline and sends in order when back online', js`const OfflineNotes = component('OfflineNotes');
let onLine = false;
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => onLine });
try {
  const sent = [];
  const v = await render(h(OfflineNotes, { saveNote: async t => { sent.push(t); await tick(5); } }));
  window.dispatchEvent(new Event('offline'));
  await tick();
  for (const note of ['first', 'second']) {
    await typeInto(field(v, 'New note'), note);
    await pressSubmit(v, 'Add');
  }
  assertEqual(texts(v, 'li'), ['first (pending)', 'second (pending)'], 'Notes while offline');
  assertEqual(sent, [], 'Nothing is sent while offline');
  assertEqual(texts(v, '[role="status"]'), ['Offline: 2 changes waiting'], 'Offline message');
  onLine = true;
  window.dispatchEvent(new Event('online'));
  await tick(40);
  assertEqual(sent, ['first', 'second'], 'Notes sent in order when back online');
  assertEqual(texts(v, 'li'), ['first', 'second'], 'Notes after syncing');
} finally { delete navigator.onLine; }`),
      t('Saves at once when online; a failure stays queued', js`const OfflineNotes = component('OfflineNotes');
let onLine = true;
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => onLine });
try {
  const sent = [];
  let failNext = false;
  const v = await render(h(OfflineNotes, { saveNote: async t => { sent.push(t); if (failNext) { failNext = false; throw new Error('500'); } } }));
  await typeInto(field(v, 'New note'), 'saved');
  await pressSubmit(v, 'Add');
  await tick(10);
  assertEqual(texts(v, 'li'), ['saved'], 'A note saved straight away');
  failNext = true;
  await typeInto(field(v, 'New note'), 'flaky');
  await pressSubmit(v, 'Add');
  await tick(10);
  assertEqual(texts(v, 'li'), ['saved', 'flaky (pending)'], 'A failed save stays pending');
  window.dispatchEvent(new Event('online'));
  await tick(20);
  assertEqual(sent, ['saved', 'flaky', 'flaky'], 'The failed note is retried when the online event fires');
  assertEqual(texts(v, 'li'), ['saved', 'flaky'], 'Notes after the retry');
} finally { delete navigator.onLine; }`),
    ],
    hints: [
      'Keep the queue in a ref: the `online` handler and the sending loop need the current queue right away.',
      'Send with a loop: `await saveNote(first)`, then remove it from the queue; `break` on the first error so the order is kept.',
      '`navigator.onLine` can be wrong (connected to Wi-Fi without internet), which is why a failed save also goes to the queue.',
    ],
  }),
  q({
    n: 19, title: 'Checkout with a reducer', slug: 'checkout-reducer', topic: 'async-state', minutes: 40,
    summary: 'Manage a multi-step checkout with validation, back navigation and submission errors in useReducer.',
    question: 'Use useReducer to manage a multi-step checkout with validation, back navigation, and submission errors.',
    details: [
      'Export `checkoutReducer(state, action)` and `initialState`. State: `step` (`"shipping"` | `"payment"` | `"review"` | `"done"`), `values` (`name`, `address`, `card`), `errors` (field → message), `submitting` (boolean) and `submitError` (string or null)',
      'Actions: `{ type: "change", field, value }`, `{ type: "next" }` (validates the current step: shipping needs **Name** and **Address**, payment needs a 16-digit **card**; errors **Required** / **Enter 16 digits**; moves on only if valid), `{ type: "back" }` (values kept), `{ type: "submit" }`, `{ type: "success" }` (→ done) and `{ type: "failure", error }` (stays on review)',
      '`App` takes `submitOrder(values)` (async; default: a fake that fails for the name **Fail**) and shows each step: fields **Name**, **Address**, **Card number**, buttons **Next**, **Back**, **Place order** (disabled while submitting), errors as `<p className="error">`, `<p role="alert">` for the submit error, and `<h2>` **Order placed** when done',
    ],
    exportsNote: 'Export `checkoutReducer` and `initialState` as well as `App`.',
    starter: js`import { useReducer } from 'react';

type Step = 'shipping' | 'payment' | 'review' | 'done';
type Field = 'name' | 'address' | 'card';
export type CheckoutState = {
  step: Step;
  values: Record<Field, string>;
  errors: Partial<Record<Field, string>>;
  submitting: boolean;
  submitError: string | null;
};

export const initialState: CheckoutState = {
  step: 'shipping',
  values: { name: '', address: '', card: '' },
  errors: {},
  submitting: false,
  submitError: null,
};

export function checkoutReducer(state: CheckoutState, action: any): CheckoutState {
  return state;
}

export default function App() {
  return <h2>Shipping</h2>;
}`,
    solution: js`import { FormEvent, useReducer } from 'react';

type Step = 'shipping' | 'payment' | 'review' | 'done';
type Field = 'name' | 'address' | 'card';
type Values = Record<Field, string>;
export type CheckoutState = {
  step: Step;
  values: Values;
  errors: Partial<Record<Field, string>>;
  submitting: boolean;
  submitError: string | null;
};
type Action =
  | { type: 'change'; field: Field; value: string }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'submit' }
  | { type: 'success' }
  | { type: 'failure'; error: string };

export const initialState: CheckoutState = {
  step: 'shipping',
  values: { name: '', address: '', card: '' },
  errors: {},
  submitting: false,
  submitError: null,
};

function validate(step: Step, v: Values): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (step === 'shipping') {
    if (!v.name.trim()) errors.name = 'Required';
    if (!v.address.trim()) errors.address = 'Required';
  }
  if (step === 'payment' && !/^\d{16}$/.test(v.card.replace(/\s/g, ''))) errors.card = 'Enter 16 digits';
  return errors;
}

const NEXT: Partial<Record<Step, Step>> = { shipping: 'payment', payment: 'review' };
const PREVIOUS: Partial<Record<Step, Step>> = { payment: 'shipping', review: 'payment' };

export function checkoutReducer(state: CheckoutState, action: Action): CheckoutState {
  switch (action.type) {
    case 'change': {
      const { [action.field]: _removed, ...errors } = state.errors;
      return { ...state, values: { ...state.values, [action.field]: action.value }, errors };
    }
    case 'next': {
      const errors = validate(state.step, state.values);
      const next = NEXT[state.step];
      if (Object.keys(errors).length > 0 || !next) return { ...state, errors };
      return { ...state, step: next, errors: {} };
    }
    case 'back': {
      const previous = PREVIOUS[state.step];
      return previous && !state.submitting ? { ...state, step: previous, errors: {}, submitError: null } : state;
    }
    case 'submit':
      return state.step === 'review' && !state.submitting ? { ...state, submitting: true, submitError: null } : state;
    case 'success':
      return { ...state, step: 'done', submitting: false };
    case 'failure':
      return { ...state, submitting: false, submitError: action.error };
  }
}

const fakeSubmit = (values: Values) =>
  new Promise<void>((resolve, reject) => setTimeout(() => (values.name === 'Fail' ? reject(new Error('Payment declined')) : resolve()), 600));

export default function App({ submitOrder = fakeSubmit }: { submitOrder?: (values: Values) => Promise<void> }) {
  const [state, dispatch] = useReducer(checkoutReducer, initialState);
  const { step, values, errors } = state;

  const field = (name: Field, label: string) => (
    <div>
      <label>
        {label} <input value={values[name]} onChange={e => dispatch({ type: 'change', field: name, value: e.target.value })} />
      </label>
      {errors[name] && <p className="error">{errors[name]}</p>}
    </div>
  );

  async function placeOrder() {
    dispatch({ type: 'submit' });
    try {
      await submitOrder(values);
      dispatch({ type: 'success' });
    } catch (e) {
      dispatch({ type: 'failure', error: e instanceof Error ? e.message : 'Something went wrong' });
    }
  }

  if (step === 'done') return <h2>Order placed</h2>;

  return (
    <form onSubmit={(e: FormEvent) => e.preventDefault()}>
      <h2>{step === 'shipping' ? 'Shipping' : step === 'payment' ? 'Payment' : 'Review'}</h2>
      {step === 'shipping' && <>{field('name', 'Name')}{field('address', 'Address')}</>}
      {step === 'payment' && field('card', 'Card number')}
      {step === 'review' && (
        <ul>
          <li>{values.name}, {values.address}</li>
          <li>Card ending {values.card.slice(-4)}</li>
        </ul>
      )}
      {state.submitError && <p role="alert">{state.submitError}</p>}
      {step !== 'shipping' && <button type="button" onClick={() => dispatch({ type: 'back' })} disabled={state.submitting}>Back</button>}
      {step === 'review'
        ? <button type="button" onClick={placeOrder} disabled={state.submitting}>Place order</button>
        : <button type="button" onClick={() => dispatch({ type: 'next' })}>Next</button>}
    </form>
  );
}`,
    tests: [
      t('The reducer validates and moves between steps', js`const reduce = exported('checkoutReducer');
let s = exported('initialState');
s = reduce(s, { type: 'next' });
assertEqual([s.step, s.errors], ['shipping', { name: 'Required', address: 'Required' }], 'next with empty fields');
s = reduce(s, { type: 'change', field: 'name', value: 'Ana' });
s = reduce(s, { type: 'change', field: 'address', value: '1 Main St' });
s = reduce(s, { type: 'next' });
assertEqual([s.step, s.errors], ['payment', {}], 'next with valid shipping');
s = reduce(s, { type: 'change', field: 'card', value: '1234' });
s = reduce(s, { type: 'next' });
assertEqual([s.step, s.errors], ['payment', { card: 'Enter 16 digits' }], 'next with a short card');
s = reduce(s, { type: 'back' });
assertEqual([s.step, s.values.name, s.values.card], ['shipping', 'Ana', '1234'], 'back keeps the values');`),
      t('The reducer handles submission', js`const reduce = exported('checkoutReducer');
const start = exported('initialState');
let s = { ...start, step: 'review', values: { name: 'Ana', address: 'x', card: '1111222233334444' } };
const before = JSON.stringify(start);
s = reduce(s, { type: 'submit' });
assertEqual(s.submitting, true, 'submitting after submit');
s = reduce(s, { type: 'failure', error: 'Declined' });
assertEqual([s.step, s.submitting, s.submitError], ['review', false, 'Declined'], 'after failure');
s = reduce(s, { type: 'submit' });
assertEqual(s.submitError, null, 'submit clears the old error');
s = reduce(s, { type: 'success' });
assertEqual(s.step, 'done', 'after success');
assertEqual(JSON.stringify(start), before, 'The reducer must not change the state it receives');`),
      t('The checkout UI', js`const App = appModule().default;
let attempt = 0;
const v = await render(h(App, { submitOrder: async () => { if (++attempt === 1) throw new Error('Card declined'); } }));
await click(button(v, 'Next'));
assertEqual(texts(v, '.error'), ['Required', 'Required'], 'Errors on shipping');
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Address'), '1 Main St');
await click(button(v, 'Next'));
await typeInto(field(v, 'Card number'), '1111 2222 3333 4444');
await click(button(v, 'Next'));
await click(button(v, 'Place order'));
await tick(10);
assertEqual(texts(v, '[role="alert"]'), ['Card declined'], 'Submit error');
await click(button(v, 'Place order'));
await tick(10);
assertEqual(txt(one(v, 'h2')), 'Order placed', 'After a successful retry');`),
    ],
    hints: [
      'Type the actions as a discriminated union so each `case` knows its fields.',
      'Keep the reducer pure: it returns new objects and never calls the network. The component calls `submitOrder` and dispatches `success` or `failure`.',
      'Tables like `NEXT = { shipping: "payment", ... }` keep the step logic short.',
    ],
  }),
  q({
    n: 20, title: 'Typed API layer', slug: 'typed-api', topic: 'async-state', minutes: 35,
    summary: 'API functions that validate responses and always return a typed result instead of throwing.',
    question: 'Create typed API functions that validate successful responses and return consistent error results.',
    details: [
      'Export `type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError }` with `ApiError = { kind: "network" | "http" | "invalid"; message: string; status?: number }`',
      'Export `isUser(value): value is User` (User: `id` number, `name` string, `email` string containing @) and `getUser(id)`, which fetches `https://jsonplaceholder.typicode.com/users/<id>` and **never throws**: network failure → `network`; non-OK status → `http` with `status`; body that isn\'t JSON or doesn\'t pass `isUser` → `invalid`',
      '`App` loads user 1 and shows the name, or `<p role="alert">` with the error message',
    ],
    exportsNote: 'Export `isUser` and `getUser` (and the types) as well as `App`.',
    starter: js`import { useEffect, useState } from 'react';

export type User = { id: number; name: string; email: string };

export function isUser(value: unknown): value is User {
  return true;
}

export async function getUser(id: number) {
  const response = await fetch('https://jsonplaceholder.typicode.com/users/' + id);
  return response.json();
}

export default function App() {
  return <p>Loading…</p>;
}`,
    solution: js`import { useEffect, useState } from 'react';

export type User = { id: number; name: string; email: string };
export type ApiError = { kind: 'network' | 'http' | 'invalid'; message: string; status?: number };
export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === 'number' && typeof v.name === 'string' && typeof v.email === 'string' && v.email.includes('@');
}

async function request<T>(url: string, guard: (value: unknown) => value is T): Promise<Result<T>> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    return { ok: false, error: { kind: 'network', message: 'Could not reach the server' } };
  }
  if (!response.ok) {
    return { ok: false, error: { kind: 'http', status: response.status, message: 'The server answered ' + response.status } };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, error: { kind: 'invalid', message: 'The response was not valid JSON' } };
  }
  if (!guard(body)) return { ok: false, error: { kind: 'invalid', message: 'The response had an unexpected shape' } };
  return { ok: true, data: body };
}

export function getUser(id: number): Promise<Result<User>> {
  return request('https://jsonplaceholder.typicode.com/users/' + id, isUser);
}

export default function App() {
  const [result, setResult] = useState<Result<User> | null>(null);
  useEffect(() => {
    let active = true;
    getUser(1).then(r => { if (active) setResult(r); });
    return () => { active = false; };
  }, []);
  if (!result) return <p>Loading…</p>;
  if (!result.ok) return <p role="alert">{result.error.message}</p>;
  return <p>{result.data.name}</p>;
}`,
    tests: [
      t('isUser checks the shape', js`const isUser = exported('isUser');
assertEqual(isUser({ id: 1, name: 'Ana', email: 'ana@x.com' }), true, 'A valid user');
assertEqual(isUser({ id: '1', name: 'Ana', email: 'ana@x.com' }), false, 'A string id');
assertEqual(isUser({ id: 1, name: 'Ana', email: 'nope' }), false, 'An email without @');
assertEqual(isUser({ id: 1, email: 'a@b.c' }), false, 'A missing name');
assertEqual(isUser(null), false, 'null');
assertEqual(isUser('user'), false, 'A string');`),
      t('getUser returns data or a typed error, never throws', js`const getUser = exported('getUser');
await withFetch(async url => json({ id: 7, name: 'Kurtis', email: 'k@x.com' }), async calls => {
  assertEqual(await getUser(7), { ok: true, data: { id: 7, name: 'Kurtis', email: 'k@x.com' } }, 'A valid response');
  assertEqual(calls[0].url, 'https://jsonplaceholder.typicode.com/users/7', 'URL');
});
await withFetch(async () => json({ message: 'Not found' }, 404), async () => {
  const r = await getUser(99);
  assertEqual([r.ok, r.error && r.error.kind, r.error && r.error.status], [false, 'http', 404], 'A 404 response');
});
await withFetch(() => Promise.reject(new TypeError('Failed to fetch')), async () => {
  const r = await getUser(1);
  assertEqual([r.ok, r.error && r.error.kind], [false, 'network'], 'A network failure');
});
await withFetch(async () => json({ id: 1, name: 'No email' }), async () => {
  const r = await getUser(1);
  assertEqual([r.ok, r.error && r.error.kind], [false, 'invalid'], 'A response with the wrong shape');
});
await withFetch(async () => ({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token <')) }), async () => {
  const r = await getUser(1);
  assertEqual([r.ok, r.error && r.error.kind], [false, 'invalid'], 'A body that is not JSON');
  assert(typeof r.error.message === 'string' && r.error.message.length > 0, 'Errors need a message');
});`),
      t('App shows the user or the error', js`await withFetch(async () => json({}, 500), async () => {
  const v = await fresh();
  await tick(20);
  assertEqual(all(v, '[role="alert"]').length, 1, 'An error message for a 500 response');
});
await withFetch(async () => json({ id: 1, name: 'Leanne Graham', email: 'l@x.com' }), async () => {
  const v = await fresh();
  await tick(20);
  assert(texts(v, 'p').includes('Leanne Graham'), 'The name');
});`),
    ],
    hints: [
      'A type guard (`value is User`) is a function that checks at run time and tells TypeScript the type afterwards.',
      'Wrap each step that can fail (the fetch, the status, the JSON, the shape) and return an error result instead of throwing.',
      'With a `Result` type, callers must check `ok` before they can touch `data`: TypeScript enforces it.',
    ],
  }),
  q({
    n: 21, title: 'External store with useSyncExternalStore', slug: 'external-store', topic: 'hooks', minutes: 35,
    summary: 'Connect components to a small store that lives outside React.',
    question: 'Use useSyncExternalStore to connect a component to a small external store.',
    details: [
      'Export `createStore<T>(initial)` returning `{ getState(), setState(next | updater), subscribe(listener) }`; `subscribe` returns an unsubscribe function. `setState` notifies listeners only when the state object actually changes',
      'Export `useStore(store, selector)` built on `useSyncExternalStore`, returning `selector(state)`',
      'Export `counterStore` (`{ count: 0, step: 1 }`) and `App`: a `<p>` **Count: 0**, buttons **Add step** and **Reset**, and a **Step** number field, all reading and writing the store',
    ],
    exportsNote: 'Export `createStore`, `useStore` and `counterStore` as well as `App`.',
    starter: js`import { useSyncExternalStore } from 'react';

type Listener = () => void;

export function createStore<T>(initial: T) {
  let state = initial;
  return {
    getState: () => state,
    setState: (next: T) => { state = next; },
    subscribe: (listener: Listener) => () => {},
  };
}

export function useStore<T, S>(store: ReturnType<typeof createStore<T>>, selector: (state: T) => S): S {
  return selector(store.getState());
}

export const counterStore = createStore({ count: 0, step: 1 });

export default function App() {
  const count = useStore(counterStore, s => s.count);
  return <p>Count: {count}</p>;
}`,
    solution: js`import { useSyncExternalStore } from 'react';

type Listener = () => void;
export type Store<T> = {
  getState: () => T;
  setState: (next: T | ((current: T) => T)) => void;
  subscribe: (listener: Listener) => () => void;
};

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    getState: () => state,
    setState(next) {
      const value = typeof next === 'function' ? (next as (current: T) => T)(state) : next;
      if (Object.is(value, state)) return;
      state = value;
      listeners.forEach(l => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T, S>(store: Store<T>, selector: (state: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
}

export const counterStore = createStore({ count: 0, step: 1 });

export default function App() {
  const count = useStore(counterStore, s => s.count);
  const step = useStore(counterStore, s => s.step);
  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => counterStore.setState(s => ({ ...s, count: s.count + s.step }))}>Add step</button>
      <button onClick={() => counterStore.setState(s => ({ ...s, count: 0 }))}>Reset</button>
      <label>
        Step <input type="number" value={step} onChange={e => counterStore.setState(s => ({ ...s, step: e.target.valueAsNumber || 0 }))} />
      </label>
    </div>
  );
}`,
    tests: [
      t('The store notifies only on real changes', js`const createStore = exported('createStore');
const store = createStore({ n: 1 });
let calls = 0;
const unsubscribe = store.subscribe(() => calls++);
store.setState({ n: 2 });
store.setState(s => ({ n: s.n + 1 }));
assertEqual([store.getState(), calls], [{ n: 3 }, 2], '(state, notifications)');
const same = store.getState();
store.setState(same);
store.setState(s => s);
assertEqual(calls, 2, 'Setting the same object should not notify');
unsubscribe();
store.setState({ n: 9 });
assertEqual(calls, 2, 'No notifications after unsubscribing');`),
      t('Components update from outside React and unsubscribe', js`const createStore = exported('createStore');
const useStore = exported('useStore');
const store = createStore({ a: 1, b: 'x' });
let active = 0;
const realSubscribe = store.subscribe;
store.subscribe = l => { active++; const off = realSubscribe(l); return () => { active--; off(); }; };
function View() { const a = useStore(store, s => s.a); return h('p', null, 'a=' + a); }
const v = await render(h(View));
assertEqual(txt(one(v, 'p')), 'a=1', 'First render');
store.setState(s => ({ ...s, a: 5 }));
await tick();
assertEqual(txt(one(v, 'p')), 'a=5', 'After setState outside React');
assert(active >= 1, 'The component should subscribe to the store');
unmount();
assertEqual(active, 0, 'The component should unsubscribe when removed');`),
      t('App works with counterStore', js`const counterStore = exported('counterStore');
counterStore.setState({ count: 0, step: 1 });
const v = await fresh();
await typeInto(field(v, 'Step'), '5');
await click(button(v, 'Add step'));
await click(button(v, 'Add step'));
assert(texts(v, 'p').includes('Count: 10'), 'Count after two steps of 5');
assertEqual(counterStore.getState().count, 10, 'The store holds the count');
await click(button(v, 'Reset'));
assert(texts(v, 'p').includes('Count: 0'), 'After Reset');`),
    ],
    hints: [
      '`useSyncExternalStore(subscribe, getSnapshot)`: React calls `subscribe` with a callback, and `getSnapshot` to read the value.',
      'The snapshot must return the same value when nothing changed. Selecting a primitive (`s => s.count`) keeps that easy.',
      'Store listeners in a `Set` so subscribing twice with the same function doesn\'t double-notify.',
    ],
  }),
  q({
    n: 22, title: 'Composable data hook', slug: 'use-request', topic: 'hooks', minutes: 40,
    summary: 'A typed hook for requests with loading, success, error, cancellation and retry.',
    question: 'Build a custom hook that handles loading, success, error, cancellation, and retry for a typed request.',
    details: [
      'Export `useRequest<T>(request, deps)`: `request(signal)` is an async function receiving an `AbortSignal`. It runs on mount and whenever `deps` change',
      'Return `{ status, data, error, retry, cancel }` with `status` one of `"loading"`, `"success"`, `"error"`, `"cancelled"`',
      'Changing `deps`, calling `retry()`, `cancel()` or removing the component aborts the running request. An aborted request never sets `error`; `cancel()` sets `"cancelled"`. `retry` and `cancel` keep the same identity',
      '`App` uses it to load a todo from `https://jsonplaceholder.typicode.com/todos/<id>` with **Previous** / **Next** id buttons, **Retry** and **Cancel**',
    ],
    exportsNote: 'Export `useRequest` as well as `App`.',
    starter: js`import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';

export function useRequest<T>(request: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | undefined>(undefined);
  useEffect(() => {
    request(new AbortController().signal).then(setData);
  }, deps);
  return { status: 'loading', data, error: undefined, retry: () => {}, cancel: () => {} };
}

export default function App() {
  return <p>Loading…</p>;
}`,
    solution: js`import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';

type Status = 'loading' | 'success' | 'error' | 'cancelled';
type RequestState<T> = { status: Status; data: T | undefined; error: unknown };

export function useRequest<T>(request: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<RequestState<T>>({ status: 'loading', data: undefined, error: undefined });
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const requestRef = useRef(request);
  requestRef.current = request;

  useEffect(() => {
    const c = new AbortController();
    controller.current = c;
    setState(s => ({ ...s, status: 'loading', error: undefined }));
    requestRef.current(c.signal).then(
      data => { if (!c.signal.aborted) setState({ status: 'success', data, error: undefined }); },
      error => { if (!c.signal.aborted) setState(s => ({ ...s, status: 'error', error })); },
    );
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const retry = useCallback(() => setAttempt(a => a + 1), []);
  const cancel = useCallback(() => {
    controller.current?.abort();
    setState(s => (s.status === 'loading' ? { ...s, status: 'cancelled' } : s));
  }, []);

  return { ...state, retry, cancel };
}

type Todo = { id: number; title: string };

export default function App() {
  const [id, setId] = useState(1);
  const { status, data, retry, cancel } = useRequest<Todo>(async signal => {
    const response = await fetch('https://jsonplaceholder.typicode.com/todos/' + id, { signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }, [id]);

  return (
    <div>
      <button onClick={() => setId(n => Math.max(1, n - 1))}>Previous</button>
      <button onClick={() => setId(n => n + 1)}>Next</button>
      <p>Todo #{id}</p>
      {status === 'loading' && <p role="status">Loading… <button onClick={cancel}>Cancel</button></p>}
      {status === 'error' && <p role="alert">Could not load it. <button onClick={retry}>Retry</button></p>}
      {status === 'cancelled' && <p>Cancelled. <button onClick={retry}>Retry</button></p>}
      {status === 'success' && data && <p>{data.title}</p>}
    </div>
  );
}`,
    tests: [
      t('Loading, success and error', js`const useRequest = exported('useRequest');
let next = deferred();
const r = await renderHook(() => useRequest(() => next.promise, []));
assertEqual(r.result.current.status, 'loading', 'Status at first');
next.resolve({ id: 1 });
await tick(10);
assertEqual([r.result.current.status, r.result.current.data], ['success', { id: 1 }], 'After success');
next = deferred();
await act(() => r.result.current.retry());
assertEqual(r.result.current.status, 'loading', 'Status after retry');
next.reject(new Error('boom'));
await tick(10);
assertEqual(r.result.current.status, 'error', 'After a failure');
assertEqual(r.result.current.error && r.result.current.error.message, 'boom', 'error');`),
      t('Deps changes and cancel abort the old request', js`const useRequest = exported('useRequest');
const signals = [];
const pending = [];
const r = await renderHook(id => useRequest(signal => { signals.push(signal); const d = deferred(); pending.push(d); return d.promise; }, [id]), 1);
await r.rerender(2);
assertEqual(signals.map(s => s.aborted), [true, false], 'Aborted requests after deps changed');
pending[0].reject(new DOMException('Aborted', 'AbortError'));
await tick(10);
assertEqual(r.result.current.status, 'loading', 'An aborted request must not set an error');
const { retry, cancel } = r.result.current;
await act(() => r.result.current.cancel());
assertEqual([signals[1].aborted, r.result.current.status], [true, 'cancelled'], '(aborted, status) after cancel');
assert(r.result.current.retry === retry && r.result.current.cancel === cancel, 'retry and cancel should keep the same identity');
unmount();`),
      t('Removing the component aborts the request', js`const useRequest = exported('useRequest');
let signal = null;
await renderHook(() => useRequest(s => { signal = s; return new Promise(() => {}); }, []));
unmount();
assertEqual(signal.aborted, true, 'The request should be aborted when the component is removed');`),
    ],
    hints: [
      'Create an `AbortController` inside the effect and abort it in the cleanup: deps changes and unmounting are then handled for you.',
      'Before setting state after `await`, check `signal.aborted`: if it was aborted, the result no longer matters.',
      'A counter in state that the effect depends on implements `retry`. Keep the latest `request` in a ref so it doesn\'t need to be a dependency.',
    ],
  }),
  q({
    n: 23, title: 'usePrevious hook', slug: 'use-previous', topic: 'hooks', minutes: 20,
    summary: 'A typed hook that returns the value from the previous render.',
    question: 'Create a typed hook that returns the previous value of a prop or state.',
    details: [
      'Export `usePrevious<T>(value): T | undefined`. It returns the value from the **previous render** (`undefined` on the first render)',
      '`App` has a counter with **Add one** and **Subtract one** buttons and shows `<p>` **Now: 3, before: 2** (**before: none** at first), and `<p>` **Went up** / **Went down** / **No change yet** by comparing the two',
    ],
    exportsNote: 'Export `usePrevious` as well as `App`.',
    starter: js`import { useEffect, useRef, useState } from 'react';

export function usePrevious<T>(value: T): T | undefined {
  return undefined;
}

export default function App() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Add one</button>;
}`,
    solution: js`import { useEffect, useRef, useState } from 'react';

export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined);
  useEffect(() => {
    ref.current = value;
  });
  return ref.current;
}

export default function App() {
  const [count, setCount] = useState(0);
  const previous = usePrevious(count);
  const trend = previous === undefined ? 'No change yet' : count > previous ? 'Went up' : count < previous ? 'Went down' : 'No change yet';
  return (
    <div>
      <button onClick={() => setCount(c => c + 1)}>Add one</button>
      <button onClick={() => setCount(c => c - 1)}>Subtract one</button>
      <p>Now: {count}, before: {previous ?? 'none'}</p>
      <p>{trend}</p>
    </div>
  );
}`,
    tests: [
      t('Returns the value from the previous render', js`const usePrevious = exported('usePrevious');
const r = await renderHook(v => usePrevious(v), 'a');
assertEqual(r.result.current, undefined, 'First render');
await r.rerender('b');
assertEqual(r.result.current, 'a', 'After rendering "b"');
await r.rerender('c');
assertEqual(r.result.current, 'b', 'After rendering "c"');`),
      t('App compares now and before', js`const v = await fresh();
assert(texts(v, 'p').includes('Now: 0, before: none'), 'At first');
await click(button(v, 'Add one'));
await click(button(v, 'Add one'));
assert(texts(v, 'p').includes('Now: 2, before: 1'), 'After two clicks, got: ' + texts(v, 'p').join(' | '));
assert(texts(v, 'p').includes('Went up'), 'Trend after adding');
await click(button(v, 'Subtract one'));
assert(texts(v, 'p').includes('Went down'), 'Trend after subtracting');`),
    ],
    hints: ['Return `ref.current` during render, then update the ref in an effect (which runs after the render).', 'Refs don\'t cause re-renders, so updating one in an effect is safe.'],
  }),
  q({
    n: 24, title: 'Latest-callback hook', slug: 'use-latest-callback', topic: 'hooks', minutes: 25,
    summary: 'A stable function that always runs the newest version of your callback.',
    question: 'Create a hook that keeps a stable callback reference while calling the latest callback logic.',
    details: [
      'Export `useLatestCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R`',
      'The returned function keeps **the same identity** for the life of the component, and when called it runs the **latest** `fn` (from the most recent render) with the same arguments, returning its result',
      '`App` passes such a callback to a memoised `SaveButton` (which counts its renders: `<p>` **SaveButton renders: 1**). Typing in a **Draft** field must not re-render `SaveButton`, and clicking **Save** shows `<p>` **Saved: <latest draft>**',
    ],
    exportsNote: 'Export `useLatestCallback` as well as `App`.',
    starter: js`import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useLatestCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  return fn;
}

export default function App() {
  return <button>Save</button>;
}`,
    solution: js`import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useLatestCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}

const SaveButton = memo(function SaveButton({ onSave }: { onSave: () => void }) {
  const renders = useRef(0);
  renders.current += 1;
  return (
    <div>
      <button onClick={onSave}>Save</button>
      <p>SaveButton renders: {renders.current}</p>
    </div>
  );
});

export default function App() {
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState('');
  const save = useLatestCallback(() => setSaved(draft));
  return (
    <div>
      <label>Draft <input value={draft} onChange={e => setDraft(e.target.value)} /></label>
      <SaveButton onSave={save} />
      {saved && <p>Saved: {saved}</p>}
    </div>
  );
}`,
    tests: [
      t('Stable identity, latest logic', js`const useLatestCallback = exported('useLatestCallback');
const r = await renderHook(n => useLatestCallback((x) => x * n), 2);
const first = r.result.current;
assertEqual(first(5), 10, 'Result with n = 2');
await r.rerender(3);
assert(r.result.current === first, 'The returned function should keep the same identity');
assertEqual(first(5), 15, 'The old reference should run the latest logic (n = 3)');`),
      t('App: typing does not re-render SaveButton', js`const v = await fresh();
for (const text of ['h', 'hi', 'hi!']) await typeInto(field(v, 'Draft'), text);
const renders = num(texts(v, 'p').find(p => p.startsWith('SaveButton renders')) || 'none');
assertEqual(renders, 1, 'SaveButton renders after typing');
await click(button(v, 'Save'));
assert(texts(v, 'p').includes('Saved: hi!'), 'Save should use the latest draft');`),
    ],
    hints: [
      'Keep the latest `fn` in a ref, updated after every render (`useLayoutEffect` runs before the browser paints and before user events).',
      'Return a `useCallback(..., [])` wrapper that calls `ref.current(...args)`.',
      'Don\'t call the stable function during render: the ref is updated after rendering.',
    ],
  }),
  q({
    n: 25, title: 'Keyboard shortcut hook', slug: 'use-keyboard-shortcut', topic: 'hooks', minutes: 35,
    summary: 'Register shortcuts like ctrl+k with exact modifier matching and proper cleanup.',
    question: 'Build a hook for registering keyboard shortcuts with cleanup and support for modifier keys.',
    details: [
      'Export `useKeyboardShortcut(combo, handler, options?)`. `combo` is like `"ctrl+k"`, `"shift+?"`, `"alt+shift+n"` or `"escape"` (case-insensitive; modifiers `ctrl`, `alt`, `shift`, `meta`)',
      'Listen for `keydown` on `window`. Fire only when the key matches and **exactly** the listed modifiers are held (`ctrl+k` does not fire for ctrl+shift+k). On a match, call `event.preventDefault()` and `handler(event)`',
      '`options.enabled` (default true) turns it off. Use the latest handler without re-registering, and remove the listener when the component is removed',
      '`App` opens a search box with **ctrl+k** (`<p>` **Search is open**) and closes it with **escape**',
    ],
    exportsNote: 'Export `useKeyboardShortcut` as well as `App`.',
    starter: js`import { useEffect, useRef, useState } from 'react';

export function useKeyboardShortcut(combo: string, handler: (event: KeyboardEvent) => void, options: { enabled?: boolean } = {}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === combo) handler(e);
    };
    window.addEventListener('keydown', onKey);
  });
}

export default function App() {
  return <p>Press ctrl+k to search</p>;
}`,
    solution: js`import { useEffect, useRef, useState } from 'react';

type Options = { enabled?: boolean };
const MODIFIERS = ['ctrl', 'alt', 'shift', 'meta'] as const;

function parse(combo: string) {
  const parts = combo.toLowerCase().split('+').map(p => p.trim());
  const key = parts[parts.length - 1];
  const mods = new Set(parts.slice(0, -1));
  return { key, mods };
}

export function useKeyboardShortcut(combo: string, handler: (event: KeyboardEvent) => void, options: Options = {}) {
  const { enabled = true } = options;
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!enabled) return;
    const { key, mods } = parse(combo);
    const onKey = (e: KeyboardEvent) => {
      const held = { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
      if (e.key.toLowerCase() !== key) return;
      if (MODIFIERS.some(m => held[m] !== mods.has(m))) return;
      e.preventDefault();
      handlerRef.current(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [combo, enabled]);
}

export default function App() {
  const [open, setOpen] = useState(false);
  useKeyboardShortcut('ctrl+k', () => setOpen(true));
  useKeyboardShortcut('escape', () => setOpen(false), { enabled: open });
  return (
    <div>
      <p>Press ctrl+k to search</p>
      {open && (
        <div>
          <p>Search is open</p>
          <input aria-label="Search" />
        </div>
      )}
    </div>
  );
}`,
    tests: [
      t('Matches keys and modifiers exactly', js`const useKeyboardShortcut = exported('useKeyboardShortcut');
const fired = [];
await renderHook(() => { useKeyboardShortcut('ctrl+k', e => fired.push('ctrl+k')); useKeyboardShortcut('shift+?', () => fired.push('shift+?')); useKeyboardShortcut('Escape', () => fired.push('esc')); });
const send = (key, mods) => { const e = new KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, mods || {})); window.dispatchEvent(e); return e; };
const e1 = send('k', { ctrlKey: true });
send('K', { ctrlKey: true });
send('k', { ctrlKey: true, shiftKey: true });
send('k');
send('?', { shiftKey: true });
send('Escape');
send('Escape', { altKey: true });
assertEqual(fired, ['ctrl+k', 'ctrl+k', 'shift+?', 'esc'], 'Shortcuts fired');
assertEqual(e1.defaultPrevented, true, 'A matched shortcut should call preventDefault()');
unmount();`),
      t('enabled, latest handler and cleanup', js`const useKeyboardShortcut = exported('useKeyboardShortcut');
const realAdd = window.addEventListener;
let adds = 0;
window.addEventListener = function (type, fn, o) { if (type === 'keydown') adds++; return realAdd.call(this, type, fn, o); };
try {
  const fired = [];
  const r = await renderHook(p => useKeyboardShortcut('alt+n', () => fired.push(p.label), { enabled: p.enabled }), { label: 'one', enabled: true });
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true }));
  await r.rerender({ label: 'two', enabled: true });
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true }));
  assertEqual(fired, ['one', 'two'], 'The latest handler runs');
  assertEqual(adds, 1, 'A new handler should not register a new listener');
  await r.rerender({ label: 'three', enabled: false });
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true }));
  assertEqual(fired, ['one', 'two'], 'Nothing fires when enabled is false');
  await r.rerender({ label: 'four', enabled: true });
  unmount();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', altKey: true }));
  assertEqual(fired, ['one', 'two'], 'Nothing fires after the component is removed');
} finally { window.addEventListener = realAdd; }`),
      t('App opens and closes search', js`const v = await fresh();
await pressKey(window, 'k', { ctrlKey: true });
assert(texts(v, 'p').includes('Search is open'), 'ctrl+k opens search');
await pressKey(window, 'Escape');
assert(!texts(v, 'p').includes('Search is open'), 'escape closes search');`),
    ],
    hints: [
      'Parse the combo once: the last part is the key, the rest are modifiers.',
      'Compare all four modifier flags (`ctrlKey`, `altKey`, `shiftKey`, `metaKey`) with the parsed set, so extra modifiers don\'t match.',
      'Keep the handler in a ref so changing it doesn\'t re-register the listener; `combo` and `enabled` belong in the effect\'s dependencies.',
    ],
  }),
];
