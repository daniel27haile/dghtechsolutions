/**
 * Medium level, questions 1–25: state and component design, forms and validation,
 * and the first lists/tables questions.
 */
import { js, question } from './build';
import { testPlus as t } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Intermediate', s);

export const mediumPart1: ReactExercise[] = [
  q({
    n: 1, title: 'Shopping cart', slug: 'shopping-cart', topic: 'state-design',
    summary: 'Add products to a cart, change quantities and remove items.',
    question: 'Build a product list where users can add items to a cart, change quantities, and remove items.',
    details: [
      'Show the products in a `<ul aria-label="Products">`: Keyboard ($49.99), Mouse ($19.50) and Monitor ($189.00). Each `<li>` shows the name, the price and an **Add to cart** button',
      'Show the cart in a `<ul aria-label="Cart">`. Each line shows the name, a number input with `aria-label="Quantity for <name>"` and a **Remove** button',
      'Adding a product that is already in the cart adds 1 to its quantity instead of adding a second line',
      'Typing a quantity below 1 removes the line; when the cart is empty, show a `<p>` reading **Your cart is empty**',
    ],
    starter: js`import { useState } from 'react';

type Product = { id: number; name: string; price: number };

const PRODUCTS: Product[] = [
  { id: 1, name: 'Keyboard', price: 49.99 },
  { id: 2, name: 'Mouse', price: 19.5 },
  { id: 3, name: 'Monitor', price: 189 },
];

export default function App() {
  return (
    <ul aria-label="Products">
      {PRODUCTS.map(p => (
        <li key={p.id}>{p.name}</li>
      ))}
    </ul>
  );
}`,
    solution: js`import { useState } from 'react';

type Product = { id: number; name: string; price: number };
type CartLine = { product: Product; quantity: number };

const PRODUCTS: Product[] = [
  { id: 1, name: 'Keyboard', price: 49.99 },
  { id: 2, name: 'Mouse', price: 19.5 },
  { id: 3, name: 'Monitor', price: 189 },
];

export default function App() {
  const [cart, setCart] = useState<CartLine[]>([]);

  function add(product: Product) {
    setCart(lines =>
      lines.some(l => l.product.id === product.id)
        ? lines.map(l => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...lines, { product, quantity: 1 }],
    );
  }

  function setQuantity(id: number, quantity: number) {
    setCart(lines =>
      quantity < 1 || Number.isNaN(quantity)
        ? lines.filter(l => l.product.id !== id)
        : lines.map(l => (l.product.id === id ? { ...l, quantity } : l)),
    );
  }

  return (
    <div>
      <h2>Products</h2>
      <ul aria-label="Products">
        {PRODUCTS.map(p => (
          <li key={p.id}>
            {p.name} (\${p.price.toFixed(2)}) <button onClick={() => add(p)}>Add to cart</button>
          </li>
        ))}
      </ul>
      <h2>Cart</h2>
      {cart.length === 0 ? (
        <p>Your cart is empty</p>
      ) : (
        <ul aria-label="Cart">
          {cart.map(l => (
            <li key={l.product.id}>
              {l.product.name}{' '}
              <input
                type="number"
                min={0}
                aria-label={'Quantity for ' + l.product.name}
                value={l.quantity}
                onChange={e => setQuantity(l.product.id, e.target.valueAsNumber)}
              />{' '}
              <button onClick={() => setQuantity(l.product.id, 0)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}`,
    tests: [
      t('Shows the products and an empty cart', js`const v = await fresh();
const items = texts(v, '[aria-label="Products"] li');
assertEqual(items.length, 3, 'Number of products');
assert(items[0].includes('Keyboard') && items[0].includes('49.99'), 'The first product should show Keyboard and $49.99');
assert(texts(v, 'p').includes('Your cart is empty'), 'An empty cart should say "Your cart is empty"');`),
      t('Adding the same product twice adds to its quantity', js`const v = await fresh();
const addBtn = name => all(v, '[aria-label="Products"] li').find(li => txt(li).includes(name)).querySelector('button');
await click(addBtn('Keyboard'));
await click(addBtn('Keyboard'));
await click(addBtn('Mouse'));
assertEqual(all(v, '[aria-label="Cart"] li').length, 2, 'Cart lines');
assertEqual(field(v, 'Quantity for Keyboard').value, '2', 'Keyboard quantity');
assertEqual(field(v, 'Quantity for Mouse').value, '1', 'Mouse quantity');`),
      t('Quantities can be changed, and below 1 removes the line', js`const v = await fresh();
const addBtn = name => all(v, '[aria-label="Products"] li').find(li => txt(li).includes(name)).querySelector('button');
await click(addBtn('Monitor'));
await click(addBtn('Mouse'));
await typeInto(field(v, 'Quantity for Monitor'), '5');
assertEqual(field(v, 'Quantity for Monitor').value, '5', 'Monitor quantity after typing 5');
await typeInto(field(v, 'Quantity for Monitor'), '0');
assert(!hasField(v, 'Quantity for Monitor'), 'A quantity of 0 should remove Monitor from the cart');
await click(button(all(v, '[aria-label="Cart"] li')[0], 'Remove'));
assert(texts(v, 'p').includes('Your cart is empty'), 'After removing everything the cart should say "Your cart is empty"');`),
    ],
    hints: [
      'Keep one array of cart lines in state: `{ product, quantity }`.',
      'Adding: if a line for the product exists, `map` to a copy with `quantity + 1`; otherwise append a new line.',
      'Removing is `filter`. Never change the state array in place.',
    ],
  }),
  q({
    n: 2, title: 'Task manager', slug: 'task-manager', topic: 'state-design',
    summary: 'Create tasks with a title and due date, complete them and delete them.',
    question: 'Create tasks with a title and due date. Let users mark each task complete or delete it.',
    details: [
      'A form with a **Title** text field, a **Due date** field (`type="date"`) and an **Add task** button',
      'Both fields are required (a title of only spaces doesn\'t count): otherwise show `<p className="error">` **Enter a title and a due date** and add nothing. After adding, clear both fields',
      'Each task is an `<li>` with a checkbox (inside a `<label>` with the title), the text **due <date>** and a **Delete** button. A completed task\'s `<li>` has the class `done`',
    ],
    starter: js`import { useState } from 'react';

export default function App() {
  return (
    <form>
      <label>Title <input /></label>
      <label>Due date <input type="date" /></label>
      <button>Add task</button>
    </form>
  );
}`,
    solution: js`import { FormEvent, useState } from 'react';

type Task = { id: number; title: string; due: string; done: boolean };

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim() === '' || due === '') {
      setError('Enter a title and a due date');
      return;
    }
    setTasks([...tasks, { id: Date.now() + Math.random(), title: title.trim(), due, done: false }]);
    setTitle('');
    setDue('');
    setError('');
  }

  function toggle(id: number) {
    setTasks(tasks.map(t => (t.id === id ? { ...t, done: !t.done } : t)));
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <label>Title <input value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label>Due date <input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
        <button>Add task</button>
        {error && <p className="error">{error}</p>}
      </form>
      <ul>
        {tasks.map(t => (
          <li key={t.id} className={t.done ? 'done' : ''}>
            <label>
              <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} /> {t.title}
            </label>{' '}
            due {t.due} <button onClick={() => setTasks(tasks.filter(x => x.id !== t.id))}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}`,
    tests: [
      t('Adds a task and clears the form', js`const v = await fresh();
await typeInto(field(v, 'Title'), 'Write report');
await typeInto(field(v, 'Due date'), '2026-12-24');
await pressSubmit(v, 'Add task');
const li = all(v, 'li');
assertEqual(li.length, 1, 'Tasks');
assert(txt(li[0]).includes('Write report') && txt(li[0]).includes('due 2026-12-24'), 'The task should show its title and "due 2026-12-24", got: ' + txt(li[0]));
assertEqual([field(v, 'Title').value, field(v, 'Due date').value], ['', ''], 'Fields after adding');`),
      t('Requires both fields', js`const v = await fresh();
await typeInto(field(v, 'Title'), '   ');
await typeInto(field(v, 'Due date'), '2026-12-24');
await pressSubmit(v, 'Add task');
assertEqual(all(v, 'li').length, 0, 'Tasks after submitting a blank title');
assertEqual(texts(v, '.error'), ['Enter a title and a due date'], 'Error message');
await typeInto(field(v, 'Title'), 'Call Sam');
await typeInto(field(v, 'Due date'), '');
await pressSubmit(v, 'Add task');
assertEqual(all(v, 'li').length, 0, 'Tasks after submitting without a date');`),
      t('Completes and deletes tasks', js`const v = await fresh();
for (const [title, due] of [['One', '2026-01-01'], ['Two', '2026-01-02']]) {
  await typeInto(field(v, 'Title'), title);
  await typeInto(field(v, 'Due date'), due);
  await pressSubmit(v, 'Add task');
}
await click(all(v, 'li')[1].querySelector('input[type="checkbox"]'));
assertEqual(all(v, 'li').map(li => li.classList.contains('done')), [false, true], 'Which tasks have the "done" class');
await click(button(all(v, 'li')[0], 'Delete'));
assertEqual(all(v, 'li').map(li => txt(li).split(' due')[0]), ['Two'], 'Tasks left after deleting "One"');
assert(all(v, 'li')[0].classList.contains('done'), '"Two" should still be completed');`),
    ],
    hints: [
      'Give each task an id when you create it, and use it as the `key` and to find the task to change.',
      'Toggling is `map` with a copy of the matching task: `{ ...task, done: !task.done }`.',
    ],
  }),
  q({
    n: 3, title: 'Lift state up', slug: 'lift-state-up', topic: 'state-design',
    summary: 'Selecting a product in one component updates the details shown by another.',
    question: 'Build two components where selecting a product in one updates the product details shown in the other.',
    details: [
      '`ProductList` takes `products`, `selectedId` (a number or `null`) and `onSelect(id)`. It shows one `<button>` per product name; the selected one has `aria-pressed="true"`, the others `"false"`',
      '`ProductDetails` takes `product` (a product or `null`). It shows an `<h2>` with the name, a `<p>` with the price as **$12.50**, and a `<p>` with the description; with no product it shows a `<p>` reading **Select a product**',
      '`App` keeps the selected id and passes it down; neither child keeps its own copy',
    ],
    exports: ['ProductList', 'ProductDetails'],
    starter: js`import { useState } from 'react';

type Product = { id: number; name: string; price: number; description: string };

const PRODUCTS: Product[] = [
  { id: 1, name: 'Desk lamp', price: 24, description: 'A warm LED lamp with three brightness levels.' },
  { id: 2, name: 'Notebook', price: 12.5, description: 'Dotted pages, lies flat when open.' },
  { id: 3, name: 'Headphones', price: 89.99, description: 'Closed-back, with a long cable.' },
];

export function ProductList() {
  return <div />;
}

export function ProductDetails() {
  return <p>Select a product</p>;
}

export default function App() {
  return (
    <div>
      <ProductList />
      <ProductDetails />
    </div>
  );
}`,
    solution: js`import { useState } from 'react';

type Product = { id: number; name: string; price: number; description: string };

const PRODUCTS: Product[] = [
  { id: 1, name: 'Desk lamp', price: 24, description: 'A warm LED lamp with three brightness levels.' },
  { id: 2, name: 'Notebook', price: 12.5, description: 'Dotted pages, lies flat when open.' },
  { id: 3, name: 'Headphones', price: 89.99, description: 'Closed-back, with a long cable.' },
];

type ProductListProps = {
  products: Product[];
  selectedId: number | null;
  onSelect: (id: number) => void;
};

export function ProductList({ products, selectedId, onSelect }: ProductListProps) {
  return (
    <div>
      {products.map(p => (
        <button key={p.id} aria-pressed={p.id === selectedId} onClick={() => onSelect(p.id)}>
          {p.name}
        </button>
      ))}
    </div>
  );
}

export function ProductDetails({ product }: { product: Product | null }) {
  if (!product) return <p>Select a product</p>;
  return (
    <div>
      <h2>{product.name}</h2>
      <p>\${product.price.toFixed(2)}</p>
      <p>{product.description}</p>
    </div>
  );
}

export default function App() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = PRODUCTS.find(p => p.id === selectedId) ?? null;
  return (
    <div>
      <ProductList products={PRODUCTS} selectedId={selectedId} onSelect={setSelectedId} />
      <ProductDetails product={selected} />
    </div>
  );
}`,
    tests: [
      t('Selecting a product shows its details', js`const v = await fresh();
assert(texts(v, 'p').includes('Select a product'), 'Before choosing, the details should say "Select a product"');
await click(button(v, 'Notebook'));
assertEqual(txt(one(v, 'h2')), 'Notebook', 'Details heading');
assert(texts(v, 'p').includes('$12.50'), 'The details should show the price as $12.50');
assertEqual(button(v, 'Notebook').getAttribute('aria-pressed'), 'true', 'aria-pressed on the selected button');
assertEqual(button(v, 'Desk lamp').getAttribute('aria-pressed'), 'false', 'aria-pressed on another button');`),
      t('ProductList reports the chosen id', js`const ProductList = component('ProductList');
let picked = null;
const v = await render(h(ProductList, { products: [{ id: 7, name: 'Pen', price: 2, description: '' }, { id: 9, name: 'Ink', price: 5, description: '' }], selectedId: 9, onSelect: id => { picked = id; } }));
assertEqual(button(v, 'Ink').getAttribute('aria-pressed'), 'true', 'aria-pressed for the selectedId prop');
await click(button(v, 'Pen'));
assertEqual(picked, 7, 'onSelect should receive the product id');`),
      t('ProductDetails shows whatever product it is given', js`const ProductDetails = component('ProductDetails');
let v = await render(h(ProductDetails, { product: { id: 1, name: 'Mug', price: 8, description: 'Holds tea.' } }));
assertEqual(txt(one(v, 'h2')), 'Mug', 'Heading');
assertEqual(texts(v, 'p'), ['$8.00', 'Holds tea.'], 'Paragraphs');
v = await render(h(ProductDetails, { product: null }));
assertEqual(texts(v, 'p'), ['Select a product'], 'With no product');`),
    ],
    hints: [
      'The closest common parent of both components (`App`) owns the selected id.',
      'Pass the id and a setter down as props; derive the selected product with `find` during render.',
    ],
  }),
  q({
    n: 4, title: 'Reusable accordion', slug: 'accordion', topic: 'state-design',
    summary: 'An accordion built from an array of sections, with one section open at a time.',
    question: 'Create an accordion that accepts an array of sections and allows only one section to be open at a time.',
    details: [
      '`Accordion` takes `sections`: an array of `{ title, content }`',
      'Each section has a heading `<button>` with its title and `aria-expanded` (`"true"` when open). All sections start closed',
      'Only the open section\'s content is rendered, in a `<div role="region">`. Opening a section closes the others; clicking the open section\'s button closes it',
    ],
    exports: ['Accordion'],
    starter: js`import { useState } from 'react';

type Section = { title: string; content: string };

export function Accordion({ sections }: { sections: Section[] }) {
  return (
    <div>
      {sections.map(s => (
        <div key={s.title}>
          <button>{s.title}</button>
          <div role="region">{s.content}</div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  return (
    <Accordion
      sections={[
        { title: 'Shipping', content: 'Orders ship within two working days.' },
        { title: 'Returns', content: 'Return anything within 30 days.' },
        { title: 'Warranty', content: 'Every product has a two-year warranty.' },
      ]}
    />
  );
}`,
    solution: js`import { useState } from 'react';

type Section = { title: string; content: string };

export function Accordion({ sections }: { sections: Section[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <div>
      {sections.map((s, i) => {
        const open = i === openIndex;
        return (
          <div key={s.title}>
            <h3>
              <button aria-expanded={open} onClick={() => setOpenIndex(open ? null : i)}>
                {s.title}
              </button>
            </h3>
            {open && <div role="region">{s.content}</div>}
          </div>
        );
      })}
    </div>
  );
}

export default function App() {
  return (
    <Accordion
      sections={[
        { title: 'Shipping', content: 'Orders ship within two working days.' },
        { title: 'Returns', content: 'Return anything within 30 days.' },
        { title: 'Warranty', content: 'Every product has a two-year warranty.' },
      ]}
    />
  );
}`,
    tests: [
      t('Starts closed and opens one section', js`const Accordion = component('Accordion');
const v = await render(h(Accordion, { sections: [{ title: 'A', content: 'Alpha' }, { title: 'B', content: 'Beta' }] }));
assertEqual(all(v, '[role="region"]').length, 0, 'Open sections at first');
assertEqual(button(v, 'A').getAttribute('aria-expanded'), 'false', 'aria-expanded before opening');
await click(button(v, 'B'));
assertEqual(texts(v, '[role="region"]'), ['Beta'], 'Content shown');
assertEqual(button(v, 'B').getAttribute('aria-expanded'), 'true', 'aria-expanded when open');`),
      t('Only one section is open at a time', js`const Accordion = component('Accordion');
const v = await render(h(Accordion, { sections: [{ title: 'A', content: 'Alpha' }, { title: 'B', content: 'Beta' }, { title: 'C', content: 'Gamma' }] }));
await click(button(v, 'A'));
await click(button(v, 'C'));
assertEqual(texts(v, '[role="region"]'), ['Gamma'], 'Content after opening A then C');
assertEqual(button(v, 'A').getAttribute('aria-expanded'), 'false', 'A should have closed');`),
      t('Clicking the open section closes it', js`const Accordion = component('Accordion');
const v = await render(h(Accordion, { sections: [{ title: 'A', content: 'Alpha' }] }));
await click(button(v, 'A'));
await click(button(v, 'A'));
assertEqual(all(v, '[role="region"]').length, 0, 'Open sections after clicking twice');`),
    ],
    hints: [
      'One piece of state is enough: the index of the open section, or `null`.',
      'Opening another section just replaces the index, which closes the old one automatically.',
    ],
  }),
  q({
    n: 5, title: 'Multi-step form', slug: 'multi-step-form', topic: 'state-design',
    summary: 'A three-step form that keeps what you typed when you move back and forth.',
    question: 'Build a three-step form that preserves entered values when users move between steps.',
    details: [
      'Show a `<p>` reading **Step 1 of 3** (2, 3) above each step',
      'Step 1: **Name** and **Email** fields. Step 2: **City** and **Country** fields. Step 3: a review list (`<li>` items **Name: …**, **Email: …**, **City: …**, **Country: …**) and a **Submit** button',
      '**Next** goes forward (not on step 3) and **Back** goes back (not on step 1). Values must still be there after going back and forward',
      'After submitting, show only a `<p>` reading **Thanks, <name>!**',
    ],
    starter: js`import { useState } from 'react';

export default function App() {
  const [step, setStep] = useState(1);
  return (
    <div>
      <p>Step {step} of 3</p>
      {step === 1 && (
        <div>
          <label>Name <input /></label>
          <label>Email <input /></label>
        </div>
      )}
      {step === 2 && (
        <div>
          <label>City <input /></label>
          <label>Country <input /></label>
        </div>
      )}
      {step < 3 && <button onClick={() => setStep(step + 1)}>Next</button>}
    </div>
  );
}`,
    solution: js`import { ChangeEvent, useState } from 'react';

type Values = { name: string; email: string; city: string; country: string };

export default function App() {
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<Values>({ name: '', email: '', city: '', country: '' });
  const [submitted, setSubmitted] = useState(false);

  const update = (key: keyof Values) => (e: ChangeEvent<HTMLInputElement>) =>
    setValues({ ...values, [key]: e.target.value });

  if (submitted) return <p>Thanks, {values.name}!</p>;

  return (
    <div>
      <p>Step {step} of 3</p>
      {step === 1 && (
        <div>
          <label>Name <input value={values.name} onChange={update('name')} /></label>
          <label>Email <input value={values.email} onChange={update('email')} /></label>
        </div>
      )}
      {step === 2 && (
        <div>
          <label>City <input value={values.city} onChange={update('city')} /></label>
          <label>Country <input value={values.country} onChange={update('country')} /></label>
        </div>
      )}
      {step === 3 && (
        <div>
          <ul>
            <li>Name: {values.name}</li>
            <li>Email: {values.email}</li>
            <li>City: {values.city}</li>
            <li>Country: {values.country}</li>
          </ul>
          <button onClick={() => setSubmitted(true)}>Submit</button>
        </div>
      )}
      {step > 1 && <button onClick={() => setStep(step - 1)}>Back</button>}
      {step < 3 && <button onClick={() => setStep(step + 1)}>Next</button>}
    </div>
  );
}`,
    tests: [
      t('Moves between the steps', js`const v = await fresh();
assert(texts(v, 'p').includes('Step 1 of 3'), 'Should start on "Step 1 of 3"');
assert(!hasButton(v, 'Back'), 'Step 1 should not have a Back button');
await click(button(v, 'Next'));
assert(texts(v, 'p').includes('Step 2 of 3'), 'Next should go to step 2');
await click(button(v, 'Next'));
assert(texts(v, 'p').includes('Step 3 of 3'), 'Next again should go to step 3');
assert(!hasButton(v, 'Next'), 'Step 3 should not have a Next button');`),
      t('Keeps values when going back and forward', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Email'), 'ana@example.com');
await click(button(v, 'Next'));
await typeInto(field(v, 'City'), 'Lisbon');
await click(button(v, 'Back'));
assertEqual([field(v, 'Name').value, field(v, 'Email').value], ['Ana', 'ana@example.com'], 'Step 1 values after going back');
await click(button(v, 'Next'));
assertEqual(field(v, 'City').value, 'Lisbon', 'City after going back and forward');`),
      t('Reviews and submits', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Email'), 'ana@example.com');
await click(button(v, 'Next'));
await typeInto(field(v, 'City'), 'Lisbon');
await typeInto(field(v, 'Country'), 'Portugal');
await click(button(v, 'Next'));
assertEqual(texts(v, 'li'), ['Name: Ana', 'Email: ana@example.com', 'City: Lisbon', 'Country: Portugal'], 'Review list');
await click(button(v, 'Submit'));
assertEqual(txt(v), 'Thanks, Ana!', 'After submitting');`),
    ],
    hints: [
      'Keep all values in one state object in `App`, not inside each step: a step\'s own state disappears when it stops rendering.',
      'A helper like `update(\'city\')` that returns a change handler keeps the inputs short.',
    ],
  }),
  q({
    n: 6, title: 'Undo last action', slug: 'undo-text', topic: 'state-design',
    summary: 'An Undo button that restores the text field\'s previous values, one step at a time.',
    question: 'Add a button that restores the previous value of a text field.',
    details: [
      'A text field labelled **Text** and an **Undo** button',
      'Every change to the field is remembered; **Undo** restores the value before the latest change. Pressing it again keeps going back',
      'Disable **Undo** when there is nothing to undo',
    ],
    starter: js`import { useState } from 'react';

export default function App() {
  const [text, setText] = useState('');
  return (
    <div>
      <label>Text <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button>Undo</button>
    </div>
  );
}`,
    solution: js`import { useState } from 'react';

export default function App() {
  const [text, setText] = useState('');
  const [history, setHistory] = useState<string[]>([]);

  function change(next: string) {
    setHistory([...history, text]);
    setText(next);
  }

  function undo() {
    setText(history[history.length - 1]);
    setHistory(history.slice(0, -1));
  }

  return (
    <div>
      <label>Text <input value={text} onChange={e => change(e.target.value)} /></label>
      <button onClick={undo} disabled={history.length === 0}>Undo</button>
    </div>
  );
}`,
    tests: [
      t('Undo is disabled at first', js`const v = await fresh();
assertEqual(button(v, 'Undo').disabled, true, 'Undo disabled with no changes');`),
      t('Undo steps back through the changes', js`const v = await fresh();
const input = field(v, 'Text');
await typeInto(input, 'c');
await typeInto(input, 'ca');
await typeInto(input, 'cat');
await click(button(v, 'Undo'));
assertEqual(field(v, 'Text').value, 'ca', 'After one undo');
await click(button(v, 'Undo'));
assertEqual(field(v, 'Text').value, 'c', 'After two undos');
await click(button(v, 'Undo'));
assertEqual(field(v, 'Text').value, '', 'After three undos');
assertEqual(button(v, 'Undo').disabled, true, 'Undo disabled when nothing is left');`),
      t('New typing after an undo is remembered too', js`const v = await fresh();
await typeInto(field(v, 'Text'), 'a');
await typeInto(field(v, 'Text'), 'ab');
await click(button(v, 'Undo'));
await typeInto(field(v, 'Text'), 'ax');
await click(button(v, 'Undo'));
assertEqual(field(v, 'Text').value, 'a', 'Undo after typing again');`),
    ],
    hints: [
      'Keep a history array of earlier values next to the current value.',
      'On change, push the current value onto the history; on undo, pop the last value back.',
    ],
  }),
  q({
    n: 7, title: 'Select all checkboxes', slug: 'select-all', topic: 'state-design',
    summary: 'A "Select all" checkbox that stays in sync with the list, including the in-between state.',
    question: 'Display a list of checkboxes with a "Select all" option. Keep the master checkbox in sync with the list.',
    details: [
      'Three checkboxes labelled **Apples**, **Bananas** and **Cherries**, plus a **Select all** checkbox (each inside its `<label>`)',
      '**Select all** is checked when every item is checked. When only some are checked it is unchecked and *indeterminate* (set the checkbox\'s `indeterminate` property)',
      'Clicking **Select all** checks every item, or unchecks every item if they were all checked',
      'Show a `<p>` reading **2 of 3 selected** (with the right numbers)',
    ],
    starter: js`import { useState } from 'react';

const ITEMS = ['Apples', 'Bananas', 'Cherries'];

export default function App() {
  return (
    <div>
      <label><input type="checkbox" /> Select all</label>
      {ITEMS.map(item => (
        <label key={item}><input type="checkbox" /> {item}</label>
      ))}
    </div>
  );
}`,
    solution: js`import { useEffect, useRef, useState } from 'react';

const ITEMS = ['Apples', 'Bananas', 'Cherries'];

export default function App() {
  const [selected, setSelected] = useState<string[]>([]);
  const allRef = useRef<HTMLInputElement>(null);
  const allChecked = selected.length === ITEMS.length;
  const some = selected.length > 0 && !allChecked;

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = some;
  }, [some]);

  function toggle(item: string) {
    setSelected(selected.includes(item) ? selected.filter(x => x !== item) : [...selected, item]);
  }

  return (
    <div>
      <label>
        <input ref={allRef} type="checkbox" checked={allChecked} onChange={() => setSelected(allChecked ? [] : ITEMS)} /> Select all
      </label>
      {ITEMS.map(item => (
        <label key={item}>
          <input type="checkbox" checked={selected.includes(item)} onChange={() => toggle(item)} /> {item}
        </label>
      ))}
      <p>{selected.length} of {ITEMS.length} selected</p>
    </div>
  );
}`,
    tests: [
      t('Select all checks and unchecks every item', js`const v = await fresh();
await click(field(v, 'Select all'));
assertEqual(['Apples', 'Bananas', 'Cherries'].map(n => field(v, n).checked), [true, true, true], 'Items after Select all');
assert(texts(v, 'p').includes('3 of 3 selected'), 'Should say "3 of 3 selected"');
await click(field(v, 'Select all'));
assertEqual(['Apples', 'Bananas', 'Cherries'].map(n => field(v, n).checked), [false, false, false], 'Items after clicking Select all again');`),
      t('The master checkbox follows the items', js`const v = await fresh();
await click(field(v, 'Apples'));
assertEqual([field(v, 'Select all').checked, field(v, 'Select all').indeterminate], [false, true], 'Select all (checked, indeterminate) with one item');
assert(texts(v, 'p').includes('1 of 3 selected'), 'Should say "1 of 3 selected"');
await click(field(v, 'Bananas'));
await click(field(v, 'Cherries'));
assertEqual([field(v, 'Select all').checked, field(v, 'Select all').indeterminate], [true, false], 'Select all with every item');
await click(field(v, 'Bananas'));
assertEqual(field(v, 'Select all').indeterminate, true, 'Indeterminate again after unchecking one');`),
      t('Select all from the in-between state checks everything', js`const v = await fresh();
await click(field(v, 'Cherries'));
await click(field(v, 'Select all'));
assertEqual(['Apples', 'Bananas', 'Cherries'].map(n => field(v, n).checked), [true, true, true], 'Items');`),
    ],
    hints: [
      'Derive the master checkbox from the list (`selected.length === ITEMS.length`) instead of storing it.',
      '`indeterminate` has no HTML attribute: set it on the element through a ref in an effect.',
    ],
  }),
  q({
    n: 8, title: 'Editable profile', slug: 'editable-profile', topic: 'state-design',
    summary: 'View a profile, switch to edit mode, and save or cancel changes.',
    question: 'Display a profile with an edit mode. Let users update and save its name and email.',
    details: [
      'View mode shows `<p>` **Name: Ana Silva** and `<p>` **Email: ana@example.com**, and an **Edit** button',
      'Edit mode shows **Name** and **Email** fields filled with the current values, and **Save** and **Cancel** buttons',
      '**Save** keeps the changes and returns to view mode, unless the email has no `@`: then show `<p className="error">` **Enter a valid email** and stay in edit mode',
      '**Cancel** throws the changes away; editing again starts from the saved values',
    ],
    starter: js`import { useState } from 'react';

export default function App() {
  return (
    <div>
      <p>Name: Ana Silva</p>
      <p>Email: ana@example.com</p>
      <button>Edit</button>
    </div>
  );
}`,
    solution: js`import { useState } from 'react';

type Profile = { name: string; email: string };

export default function App() {
  const [profile, setProfile] = useState<Profile>({ name: 'Ana Silva', email: 'ana@example.com' });
  const [draft, setDraft] = useState<Profile | null>(null);
  const [error, setError] = useState('');

  if (!draft) {
    return (
      <div>
        <p>Name: {profile.name}</p>
        <p>Email: {profile.email}</p>
        <button onClick={() => setDraft(profile)}>Edit</button>
      </div>
    );
  }

  function save() {
    if (!draft!.email.includes('@')) {
      setError('Enter a valid email');
      return;
    }
    setProfile(draft!);
    setDraft(null);
    setError('');
  }

  return (
    <div>
      <label>Name <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
      <label>Email <input value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} /></label>
      {error && <p className="error">{error}</p>}
      <button onClick={save}>Save</button>
      <button onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
    </div>
  );
}`,
    tests: [
      t('Edits and saves the profile', js`const v = await fresh();
await click(button(v, 'Edit'));
assertEqual([field(v, 'Name').value, field(v, 'Email').value], ['Ana Silva', 'ana@example.com'], 'Fields in edit mode');
await typeInto(field(v, 'Name'), 'Ana Costa');
await click(button(v, 'Save'));
assertEqual(texts(v, 'p'), ['Name: Ana Costa', 'Email: ana@example.com'], 'Profile after saving');
assert(hasButton(v, 'Edit'), 'Should be back in view mode');`),
      t('Cancel discards the changes', js`const v = await fresh();
await click(button(v, 'Edit'));
await typeInto(field(v, 'Name'), 'Someone else');
await click(button(v, 'Cancel'));
assertEqual(texts(v, 'p'), ['Name: Ana Silva', 'Email: ana@example.com'], 'Profile after cancelling');
await click(button(v, 'Edit'));
assertEqual(field(v, 'Name').value, 'Ana Silva', 'Editing again starts from the saved name');`),
      t('Rejects an email without @', js`const v = await fresh();
await click(button(v, 'Edit'));
await typeInto(field(v, 'Email'), 'ana.example.com');
await click(button(v, 'Save'));
assertEqual(texts(v, '.error'), ['Enter a valid email'], 'Error');
assert(hasButton(v, 'Save'), 'Should stay in edit mode');`),
    ],
    hints: [
      'Keep the saved profile and a separate draft. The draft is `null` in view mode.',
      'Edit copies the profile into the draft; Save copies the draft back; Cancel just drops the draft.',
    ],
  }),
  q({
    n: 9, title: 'Reusable modal', slug: 'reusable-modal', topic: 'state-design',
    summary: 'A modal that shows any content and tells its parent when it is dismissed.',
    question: 'Build a modal that accepts custom content, closes with a button, and calls a callback when dismissed.',
    details: [
      '`Modal` takes `open`, `title`, `onClose` and `children`. When `open` is false it renders nothing',
      'When open, render a backdrop `<div className="backdrop">` containing `<div role="dialog" aria-modal="true">` with an `<h2>` title, the children and a **Close** button. Connect the title with `aria-labelledby`',
      '**Close** and a click on the backdrop itself (not inside the dialog) both call `onClose`',
      '`App` has an **Open modal** button and, after the modal is dismissed, a `<p>` reading **Modal dismissed**',
    ],
    exports: ['Modal'],
    starter: js`import { ReactNode, useState } from 'react';

type ModalProps = { open: boolean; title: string; onClose: () => void; children: ReactNode };

export function Modal({ open, title, onClose, children }: ModalProps) {
  return (
    <div role="dialog">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export default function App() {
  return <button>Open modal</button>;
}`,
    solution: js`import { ReactNode, useId, useState } from 'react';

type ModalProps = { open: boolean; title: string; onClose: () => void; children: ReactNode };

export function Modal({ open, title, onClose, children }: ModalProps) {
  const titleId = useId();
  if (!open) return null;
  return (
    <div className="backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {children}
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

export default function App() {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  return (
    <div>
      <button onClick={() => { setOpen(true); setDismissed(false); }}>Open modal</button>
      {dismissed && <p>Modal dismissed</p>}
      <Modal open={open} title="Newsletter" onClose={() => { setOpen(false); setDismissed(true); }}>
        <p>Get one email a month with our best articles.</p>
      </Modal>
    </div>
  );
}`,
    tests: [
      t('Renders nothing when closed, content when open', js`const Modal = component('Modal');
let v = await render(h(Modal, { open: false, title: 'Hi', onClose: () => {} }, h('p', null, 'Body')));
assertEqual(v.innerHTML, '', 'A closed modal should render nothing');
v = await render(h(Modal, { open: true, title: 'Hi', onClose: () => {} }, h('p', null, 'Body text')));
const dialog = one(v, '[role="dialog"]', 'the dialog');
assertEqual(dialog.getAttribute('aria-modal'), 'true', 'aria-modal');
assert(txt(dialog).includes('Body text'), 'The dialog should show its children');
const label = document.getElementById(dialog.getAttribute('aria-labelledby') || '-');
assert(label && txt(label) === 'Hi', 'aria-labelledby should point to the title');`),
      t('Close and the backdrop call onClose, clicks inside do not', js`const Modal = component('Modal');
let closes = 0;
const v = await render(h(Modal, { open: true, title: 'Hi', onClose: () => { closes++; } }, h('p', null, 'Body')));
await click(one(v, '[role="dialog"] p'));
assertEqual(closes, 0, 'onClose calls after clicking inside the dialog');
await click(button(v, 'Close'));
assertEqual(closes, 1, 'onClose calls after Close');
await click(one(v, '.backdrop', 'the backdrop'));
assertEqual(closes, 2, 'onClose calls after clicking the backdrop');`),
      t('App opens the modal and notices when it is dismissed', js`const v = await fresh();
await click(button(v, 'Open modal'));
assert(v.querySelector('[role="dialog"]'), 'Open modal should show the dialog');
await click(button(v, 'Close'));
assert(!v.querySelector('[role="dialog"]'), 'Close should hide the dialog');
assert(texts(v, 'p').includes('Modal dismissed'), 'App should say "Modal dismissed"');`),
    ],
    hints: [
      'Return `null` when `open` is false.',
      'For the backdrop, compare `event.target` with `event.currentTarget`: they are equal only when the backdrop itself was clicked.',
      '`useId()` gives a unique id for `aria-labelledby`.',
    ],
  }),
  q({
    n: 10, title: 'Star rating input', slug: 'star-rating', topic: 'state-design',
    summary: 'Pick a rating from one to five stars and show the chosen value.',
    question: 'Let a user select a rating from one to five stars and display the selected value.',
    details: [
      '`StarRating` takes `value` (0 to 5, 0 meaning none) and `onChange(rating)`',
      'It shows five `<button>`s labelled with `aria-label` **1 star**, **2 stars** … **5 stars**. Buttons up to the value show **★**, the rest **☆**; the chosen one has `aria-pressed="true"`',
      '`App` keeps the rating and shows a `<p>` reading **Rating: 3 of 5**, or **No rating yet**',
    ],
    exports: ['StarRating'],
    starter: js`import { useState } from 'react';

type StarRatingProps = { value: number; onChange: (rating: number) => void };

export function StarRating({ value, onChange }: StarRatingProps) {
  return <div>☆☆☆☆☆</div>;
}

export default function App() {
  return <StarRating value={0} onChange={() => {}} />;
}`,
    solution: js`import { useState } from 'react';

type StarRatingProps = { value: number; onChange: (rating: number) => void };

export function StarRating({ value, onChange }: StarRatingProps) {
  return (
    <div>
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          aria-label={star === 1 ? '1 star' : star + ' stars'}
          aria-pressed={star === value}
          onClick={() => onChange(star)}
        >
          {star <= value ? '★' : '☆'}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [rating, setRating] = useState(0);
  return (
    <div>
      <StarRating value={rating} onChange={setRating} />
      <p>{rating ? 'Rating: ' + rating + ' of 5' : 'No rating yet'}</p>
    </div>
  );
}`,
    tests: [
      t('Shows the value with filled stars', js`const StarRating = component('StarRating');
const v = await render(h(StarRating, { value: 2, onChange: () => {} }));
const stars = all(v, 'button');
assertEqual(stars.map(b => b.getAttribute('aria-label')), ['1 star', '2 stars', '3 stars', '4 stars', '5 stars'], 'aria-labels');
assertEqual(stars.map(txt).join(''), '★★☆☆☆', 'Stars for a value of 2');
assertEqual(stars.map(b => b.getAttribute('aria-pressed')), ['false', 'true', 'false', 'false', 'false'], 'aria-pressed');`),
      t('Reports the clicked rating', js`const StarRating = component('StarRating');
let picked = null;
const v = await render(h(StarRating, { value: 0, onChange: r => { picked = r; } }));
await click(one(v, '[aria-label="4 stars"]'));
assertEqual(picked, 4, 'onChange value');`),
      t('App shows the selected rating', js`const v = await fresh();
assert(texts(v, 'p').includes('No rating yet'), 'Before choosing: "No rating yet"');
await click(one(v, '[aria-label="3 stars"]'));
assert(texts(v, 'p').includes('Rating: 3 of 5'), 'After choosing: "Rating: 3 of 5"');
assertEqual(all(v, 'button').map(txt).join(''), '★★★☆☆', 'Stars');`),
    ],
    hints: ['Map over `[1, 2, 3, 4, 5]`; each star compares itself with `value`.', 'The component is controlled: it never stores the rating itself.'],
  }),
  q({
    n: 11, title: 'Registration form', slug: 'registration-form', topic: 'forms',
    summary: 'Collect a name, email and password, with an error next to each wrong field.',
    question: 'Collect a name, email, and password. Show field-specific validation errors.',
    details: [
      'Fields **Name**, **Email** and **Password** (`type="password"`), and a **Register** button. Wrap each label, field and its error in its own `<div>`',
      'On submit, check every field and show each error as `<p className="error">` inside that field\'s `<div>`: **Enter your name** (blank name), **Enter a valid email** (not like `name@site.com`), **Password must be at least 8 characters**',
      'Mark wrong fields with `aria-invalid="true"`. When everything is valid, show only a `<p>` reading **Welcome, <name>!**',
    ],
    starter: js`import { FormEvent, useState } from 'react';

export default function App() {
  return (
    <form>
      <div><label>Name <input /></label></div>
      <div><label>Email <input /></label></div>
      <div><label>Password <input type="password" /></label></div>
      <button>Register</button>
    </form>
  );
}`,
    solution: js`import { FormEvent, useState } from 'react';

type Values = { name: string; email: string; password: string };
type Errors = Partial<Record<keyof Values, string>>;

function validate(v: Values): Errors {
  const errors: Errors = {};
  if (v.name.trim() === '') errors.name = 'Enter your name';
  if (!/^\S+@\S+\.\S+$/.test(v.email)) errors.email = 'Enter a valid email';
  if (v.password.length < 8) errors.password = 'Password must be at least 8 characters';
  return errors;
}

export default function App() {
  const [values, setValues] = useState<Values>({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length === 0) setDone(true);
  }

  if (done) return <p>Welcome, {values.name.trim()}!</p>;

  const input = (key: keyof Values, label: string, type = 'text') => (
    <div>
      <label>
        {label}{' '}
        <input type={type} value={values[key]} aria-invalid={errors[key] ? true : undefined}
          onChange={e => setValues({ ...values, [key]: e.target.value })} />
      </label>
      {errors[key] && <p className="error">{errors[key]}</p>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} noValidate>
      {input('name', 'Name')}
      {input('email', 'Email', 'email')}
      {input('password', 'Password', 'password')}
      <button>Register</button>
    </form>
  );
}`,
    tests: [
      t('Shows each error next to its field', js`const v = await fresh();
await typeInto(field(v, 'Email'), 'ana@example');
await typeInto(field(v, 'Password'), 'short');
await pressSubmit(v, 'Register');
const errorIn = label => { const d = field(v, label).closest('div'); const e = d && d.querySelector('.error'); return e ? txt(e) : '(no error)'; };
assertEqual(errorIn('Name'), 'Enter your name', 'Name error');
assertEqual(errorIn('Email'), 'Enter a valid email', 'Email error');
assertEqual(errorIn('Password'), 'Password must be at least 8 characters', 'Password error');
assertEqual(field(v, 'Email').getAttribute('aria-invalid'), 'true', 'aria-invalid on Email');`),
      t('Only wrong fields get errors', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Email'), 'ana@example.com');
await typeInto(field(v, 'Password'), 'abc');
await pressSubmit(v, 'Register');
assertEqual(texts(v, '.error'), ['Password must be at least 8 characters'], 'Errors');
assert(field(v, 'Name').getAttribute('aria-invalid') !== 'true', 'Name should not be marked invalid');`),
      t('Welcomes a valid registration', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Email'), 'ana@example.com');
await typeInto(field(v, 'Password'), 'correct horse');
await pressSubmit(v, 'Register');
assertEqual(txt(v), 'Welcome, Ana!', 'After a valid submit');`),
    ],
    hints: [
      'Write a `validate(values)` function that returns an object of error messages; an empty object means valid.',
      'A regular expression like `/^\\S+@\\S+\\.\\S+$/` is a reasonable email check.',
      'Add `noValidate` to the form so the browser\'s own checks don\'t hide yours.',
    ],
  }),
  q({
    n: 12, title: 'Password confirmation', slug: 'password-confirmation', topic: 'forms',
    summary: 'Show a live error when the two passwords differ, and only allow matching ones.',
    question: 'Add a confirm-password field and show an error when the values do not match.',
    details: [
      'Fields **Password** and **Confirm password** (both `type="password"`) and a **Create account** button',
      'While **Confirm password** has text and differs from **Password**, show `<p className="error">` **Passwords do not match** (as the user types, without submitting)',
      'Disable **Create account** while either field is empty or they differ. Submitting shows a `<p>` reading **Account created**',
    ],
    starter: js`import { FormEvent, useState } from 'react';

export default function App() {
  return (
    <form>
      <label>Password <input type="password" /></label>
      <label>Confirm password <input type="password" /></label>
      <button>Create account</button>
    </form>
  );
}`,
    solution: js`import { FormEvent, useState } from 'react';

export default function App() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [created, setCreated] = useState(false);
  const mismatch = confirm !== '' && confirm !== password;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreated(true);
  }

  if (created) return <p>Account created</p>;

  return (
    <form onSubmit={handleSubmit}>
      <label>Password <input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label>
        Confirm password{' '}
        <input type="password" value={confirm} aria-invalid={mismatch || undefined} onChange={e => setConfirm(e.target.value)} />
      </label>
      {mismatch && <p className="error">Passwords do not match</p>}
      <button disabled={password === '' || confirm === '' || mismatch}>Create account</button>
    </form>
  );
}`,
    tests: [
      t('Shows the error while the values differ', js`const v = await fresh();
await typeInto(field(v, 'Password'), 'secret123');
assertEqual(texts(v, '.error'), [], 'No error before typing the confirmation');
await typeInto(field(v, 'Confirm password'), 'secret');
assertEqual(texts(v, '.error'), ['Passwords do not match'], 'Error while they differ');
await typeInto(field(v, 'Confirm password'), 'secret123');
assertEqual(texts(v, '.error'), [], 'No error once they match');`),
      t('The button is enabled only for matching passwords', js`const v = await fresh();
assertEqual(button(v, 'Create account').disabled, true, 'Disabled when empty');
await typeInto(field(v, 'Password'), 'abc12345');
await typeInto(field(v, 'Confirm password'), 'abc1234');
assertEqual(button(v, 'Create account').disabled, true, 'Disabled when different');
await typeInto(field(v, 'Confirm password'), 'abc12345');
assertEqual(button(v, 'Create account').disabled, false, 'Enabled when they match');
await typeInto(field(v, 'Password'), 'changed!');
assertEqual(button(v, 'Create account').disabled, true, 'Disabled again when the first password changes');`),
      t('Creates the account', js`const v = await fresh();
await typeInto(field(v, 'Password'), 'abc12345');
await typeInto(field(v, 'Confirm password'), 'abc12345');
await pressSubmit(v, 'Create account');
assertEqual(txt(v), 'Account created', 'After submitting');`),
    ],
    hints: ['Derive `mismatch` from the two values during render; don\'t store it.', 'Both the error and `disabled` use that same derived value.'],
  }),
  q({
    n: 13, title: 'Dynamic phone fields', slug: 'dynamic-fields', topic: 'forms',
    summary: 'Add and remove phone-number fields in a form.',
    question: 'Let users add and remove phone-number fields in a form.',
    details: [
      'Start with one field with `aria-label="Phone 1"`. **Add phone** adds another (Phone 2, Phone 3…; the numbers follow the current order)',
      'Each field has a **Remove** button with `aria-label="Remove phone N"`; hide the remove buttons when only one field is left',
      '**Save** shows a `<p>` reading **Saved: 555-0101, 555-0102**: the non-empty numbers, trimmed, in order (or **Saved: none**)',
    ],
    starter: js`import { FormEvent, useState } from 'react';

export default function App() {
  return (
    <form>
      <input aria-label="Phone 1" />
      <button type="button">Add phone</button>
      <button>Save</button>
    </form>
  );
}`,
    solution: js`import { FormEvent, useState } from 'react';

type Phone = { id: number; value: string };
let nextId = 1;

export default function App() {
  const [phones, setPhones] = useState<Phone[]>(() => [{ id: nextId++, value: '' }]);
  const [saved, setSaved] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numbers = phones.map(p => p.value.trim()).filter(Boolean);
    setSaved(numbers.length ? numbers.join(', ') : 'none');
  }

  return (
    <form onSubmit={handleSubmit}>
      {phones.map((phone, i) => (
        <div key={phone.id}>
          <input
            aria-label={'Phone ' + (i + 1)}
            value={phone.value}
            onChange={e => setPhones(phones.map(p => (p.id === phone.id ? { ...p, value: e.target.value } : p)))}
          />
          {phones.length > 1 && (
            <button type="button" aria-label={'Remove phone ' + (i + 1)} onClick={() => setPhones(phones.filter(p => p.id !== phone.id))}>
              Remove
            </button>
          )}
        </div>
      ))}
      <button type="button" onClick={() => setPhones([...phones, { id: nextId++, value: '' }])}>Add phone</button>
      <button>Save</button>
      {saved && <p>Saved: {saved}</p>}
    </form>
  );
}`,
    tests: [
      t('Adds fields and saves the numbers', js`const v = await fresh();
assertEqual(all(v, 'input').length, 1, 'Fields at first');
assert(!v.querySelector('[aria-label^="Remove phone"]'), 'With one field there should be no Remove button');
await click(button(v, 'Add phone'));
await click(button(v, 'Add phone'));
await typeInto(field(v, 'Phone 1'), ' 555-0101 ');
await typeInto(field(v, 'Phone 3'), '555-0103');
await pressSubmit(v, 'Save');
assert(texts(v, 'p').includes('Saved: 555-0101, 555-0103'), 'Saved text, got: ' + texts(v, 'p').join(' | '));`),
      t('Removes the right field and renumbers', js`const v = await fresh();
await click(button(v, 'Add phone'));
await click(button(v, 'Add phone'));
await typeInto(field(v, 'Phone 1'), 'A');
await typeInto(field(v, 'Phone 2'), 'B');
await typeInto(field(v, 'Phone 3'), 'C');
await click(one(v, '[aria-label="Remove phone 2"]'));
assertEqual([field(v, 'Phone 1').value, field(v, 'Phone 2').value], ['A', 'C'], 'Fields after removing phone 2');
assert(!hasField(v, 'Phone 3'), 'There should be no Phone 3 any more');`),
      t('Saving with no numbers', js`const v = await fresh();
await pressSubmit(v, 'Save');
assert(texts(v, 'p').includes('Saved: none'), 'Should say "Saved: none"');`),
    ],
    hints: [
      'Store an array of `{ id, value }`. A stable id is the right `key`: the index would shift when a field is removed.',
      'Use `type="button"` on Add and Remove so they don\'t submit the form.',
    ],
  }),
  q({
    n: 14, title: 'Form reset and submit', slug: 'form-reset', topic: 'forms',
    summary: 'Validate required fields, show the submitted data, and reset everything.',
    question: 'Build a form that validates required fields, displays submitted data, and can be reset.',
    details: [
      'Fields **Name** (required), **Email** (required) and **Message** (optional `<textarea>`), a **Submit** button and a **Reset** button',
      'Submitting with missing required fields shows `<p className="error">` **Please fill in: Name, Email** (only the missing ones, in that order)',
      'A valid submit shows `<ul aria-label="Submitted">` with **Name: …**, **Email: …**, **Message: …** (**Message: (none)** when empty)',
      '**Reset** clears the fields, the error and the submitted data',
    ],
    starter: js`import { FormEvent, useState } from 'react';

export default function App() {
  return (
    <form>
      <label>Name <input /></label>
      <label>Email <input /></label>
      <label>Message <textarea /></label>
      <button>Submit</button>
      <button type="button">Reset</button>
    </form>
  );
}`,
    solution: js`import { FormEvent, useState } from 'react';

type Values = { name: string; email: string; message: string };
const EMPTY: Values = { name: '', email: '', message: '' };

export default function App() {
  const [values, setValues] = useState<Values>(EMPTY);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<Values | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = [values.name.trim() ? '' : 'Name', values.email.trim() ? '' : 'Email'].filter(Boolean);
    if (missing.length) {
      setError('Please fill in: ' + missing.join(', '));
      setSubmitted(null);
      return;
    }
    setError('');
    setSubmitted(values);
  }

  function reset() {
    setValues(EMPTY);
    setError('');
    setSubmitted(null);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>Name <input value={values.name} onChange={e => setValues({ ...values, name: e.target.value })} /></label>
      <label>Email <input value={values.email} onChange={e => setValues({ ...values, email: e.target.value })} /></label>
      <label>Message <textarea value={values.message} onChange={e => setValues({ ...values, message: e.target.value })} /></label>
      <button>Submit</button>
      <button type="button" onClick={reset}>Reset</button>
      {error && <p className="error">{error}</p>}
      {submitted && (
        <ul aria-label="Submitted">
          <li>Name: {submitted.name}</li>
          <li>Email: {submitted.email}</li>
          <li>Message: {submitted.message || '(none)'}</li>
        </ul>
      )}
    </form>
  );
}`,
    tests: [
      t('Lists the missing required fields', js`const v = await fresh();
await pressSubmit(v, 'Submit');
assertEqual(texts(v, '.error'), ['Please fill in: Name, Email'], 'Error with both missing');
await typeInto(field(v, 'Name'), 'Ana');
await pressSubmit(v, 'Submit');
assertEqual(texts(v, '.error'), ['Please fill in: Email'], 'Error with only Email missing');`),
      t('Shows the submitted data', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Email'), 'ana@example.com');
await pressSubmit(v, 'Submit');
assertEqual(texts(v, '[aria-label="Submitted"] li'), ['Name: Ana', 'Email: ana@example.com', 'Message: (none)'], 'Submitted data');
assertEqual(texts(v, '.error'), [], 'No error after a valid submit');`),
      t('Reset clears everything', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Ana');
await typeInto(field(v, 'Email'), 'ana@example.com');
await typeInto(field(v, 'Message'), 'Hello');
await pressSubmit(v, 'Submit');
await click(button(v, 'Reset'));
assertEqual([field(v, 'Name').value, field(v, 'Email').value, field(v, 'Message').value], ['', '', ''], 'Fields after Reset');
assert(!v.querySelector('[aria-label="Submitted"]'), 'Submitted data should be gone after Reset');`),
    ],
    hints: ['Keep the submitted copy separate from the live values, so typing afterwards doesn\'t change what was submitted.', 'Reset puts every piece of state back to its starting value.'],
  }),
  q({
    n: 15, title: 'Character limits', slug: 'character-limit', topic: 'forms',
    summary: 'A text area with a maximum length, a remaining count and an error at the limit.',
    question: 'Create a text area with a maximum length, remaining-character count, and visible error at the limit.',
    details: [
      '`LimitedTextArea` takes `max` (default 100). It shows a `<textarea>` labelled **Bio** with the `maxLength` attribute set',
      'Below it, a `<p>` reading **12 characters left** (**1 character left** for one)',
      'At the limit, also show `<p className="error">` **You\'ve reached the 100-character limit** (with the real max). Text longer than `max` is cut to `max`',
    ],
    exports: ['LimitedTextArea'],
    starter: js`import { useState } from 'react';

export function LimitedTextArea({ max = 100 }: { max?: number }) {
  return <label>Bio <textarea /></label>;
}

export default function App() {
  return <LimitedTextArea max={100} />;
}`,
    solution: js`import { useState } from 'react';

export function LimitedTextArea({ max = 100 }: { max?: number }) {
  const [text, setText] = useState('');
  const left = max - text.length;
  return (
    <div>
      <label>
        Bio <textarea maxLength={max} value={text} onChange={e => setText(e.target.value.slice(0, max))} />
      </label>
      <p>{left} {left === 1 ? 'character' : 'characters'} left</p>
      {left === 0 && <p className="error">You've reached the {max}-character limit</p>}
    </div>
  );
}

export default function App() {
  return <LimitedTextArea max={100} />;
}`,
    tests: [
      t('Counts the characters left', js`const LimitedTextArea = component('LimitedTextArea');
const v = await render(h(LimitedTextArea, { max: 10 }));
assertEqual(field(v, 'Bio').maxLength, 10, 'maxLength attribute');
assert(texts(v, 'p').includes('10 characters left'), 'Empty: "10 characters left", got: ' + texts(v, 'p').join(' | '));
await typeInto(field(v, 'Bio'), 'Hello wor');
assert(texts(v, 'p').includes('1 character left'), 'Nine characters: "1 character left"');
assertEqual(texts(v, '.error'), [], 'No error before the limit');`),
      t('Shows an error at the limit and cuts longer text', js`const LimitedTextArea = component('LimitedTextArea');
const v = await render(h(LimitedTextArea, { max: 5 }));
await typeInto(field(v, 'Bio'), 'abcdefgh');
assertEqual(field(v, 'Bio').value, 'abcde', 'Text longer than max');
assertEqual(texts(v, '.error'), ["You've reached the 5-character limit"], 'Error');
assert(texts(v, 'p').includes('0 characters left'), 'Should say "0 characters left"');`),
      t('Defaults to 100 characters', js`const LimitedTextArea = component('LimitedTextArea');
const v = await render(h(LimitedTextArea, {}));
assert(texts(v, 'p').includes('100 characters left'), 'Default max');`),
    ],
    hints: ['`maxLength` stops typing in the browser, but slice in `onChange` too: pasted or programmatic values can be longer.', 'Remaining = `max - text.length`, computed during render.'],
  }),
  q({
    n: 16, title: 'Searchable dropdown', slug: 'searchable-dropdown', topic: 'forms',
    summary: 'Type to filter a list of options, then pick one.',
    question: 'Build a dropdown that filters options as the user types and lets them select one.',
    details: [
      '`SearchableSelect` takes `options` (strings) and `onSelect(option)`. It has an input with `aria-label="Search"`',
      'While the input has text, show `<ul role="listbox">` with the matching options as `<li role="option">` (case-insensitive "contains"), or a single `<li>` reading **No matches**',
      'Clicking an option calls `onSelect`, puts the option in the input and closes the list',
      '`App` uses it with a list of fruits and shows a `<p>` reading **Selected: Mango**',
    ],
    exports: ['SearchableSelect'],
    starter: js`import { useState } from 'react';

type Props = { options: string[]; onSelect: (option: string) => void };

export function SearchableSelect({ options, onSelect }: Props) {
  return <input aria-label="Search" />;
}

const FRUITS = ['Apple', 'Banana', 'Mango', 'Orange', 'Pineapple', 'Grape'];

export default function App() {
  return <SearchableSelect options={FRUITS} onSelect={() => {}} />;
}`,
    solution: js`import { useState } from 'react';

type Props = { options: string[]; onSelect: (option: string) => void };

export function SearchableSelect({ options, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const matches = options.filter(o => o.toLowerCase().includes(query.trim().toLowerCase()));

  function choose(option: string) {
    setQuery(option);
    setOpen(false);
    onSelect(option);
  }

  return (
    <div>
      <input aria-label="Search" value={query} onChange={e => { setQuery(e.target.value); setOpen(true); }} />
      {open && query !== '' && (
        <ul role="listbox">
          {matches.length === 0 ? (
            <li>No matches</li>
          ) : (
            matches.map(o => (
              <li key={o} role="option" aria-selected={false} onClick={() => choose(o)}>{o}</li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

const FRUITS = ['Apple', 'Banana', 'Mango', 'Orange', 'Pineapple', 'Grape'];

export default function App() {
  const [selected, setSelected] = useState('');
  return (
    <div>
      <SearchableSelect options={FRUITS} onSelect={setSelected} />
      {selected && <p>Selected: {selected}</p>}
    </div>
  );
}`,
    tests: [
      t('Filters as you type', js`const SearchableSelect = component('SearchableSelect');
const v = await render(h(SearchableSelect, { options: ['Apple', 'Pineapple', 'Banana'], onSelect: () => {} }));
assert(!v.querySelector('[role="listbox"]'), 'The list should be hidden before typing');
await typeInto(field(v, 'Search'), 'APP');
assertEqual(texts(v, '[role="option"]'), ['Apple', 'Pineapple'], 'Options for "APP"');
await typeInto(field(v, 'Search'), 'kiwi');
assertEqual(texts(v, '[role="listbox"] li'), ['No matches'], 'Nothing matches "kiwi"');`),
      t('Selecting an option fills the input and closes the list', js`const SearchableSelect = component('SearchableSelect');
let picked = null;
const v = await render(h(SearchableSelect, { options: ['Apple', 'Banana'], onSelect: o => { picked = o; } }));
await typeInto(field(v, 'Search'), 'an');
await click(all(v, '[role="option"]').find(li => txt(li) === 'Banana'));
assertEqual(picked, 'Banana', 'onSelect value');
assertEqual(field(v, 'Search').value, 'Banana', 'Input after selecting');
assert(!v.querySelector('[role="listbox"]'), 'The list should close after selecting');`),
      t('App shows the selection', js`const v = await fresh();
await typeInto(field(v, 'Search'), 'man');
await click(all(v, '[role="option"]').find(li => txt(li) === 'Mango'));
assert(texts(v, 'p').includes('Selected: Mango'), 'Should say "Selected: Mango"');`),
    ],
    hints: ['Filter during render from the query; don\'t store the filtered list.', 'Keep a separate `open` flag so the list can close after a choice even though the input has text.'],
  }),
  q({
    n: 17, title: 'Dependent selects', slug: 'dependent-selects', topic: 'forms',
    summary: 'Country and city dropdowns where the cities follow the chosen country.',
    question: 'Create country and city dropdowns. Update the available cities when the country changes.',
    details: [
      'A **Country** `<select>` with a first option **Choose a country** (value `""`), then Kenya, Ethiopia and Ghana',
      'A **City** `<select>` with a first option **Choose a city** (value `""`) followed by the chosen country\'s cities: Kenya → Nairobi, Mombasa; Ethiopia → Addis Ababa, Bahir Dar; Ghana → Accra, Kumasi. Disable it until a country is chosen',
      'Changing the country resets the city. When both are chosen, show a `<p>` reading **You chose Mombasa, Kenya**',
    ],
    starter: js`import { useState } from 'react';

const CITIES: Record<string, string[]> = {
  Kenya: ['Nairobi', 'Mombasa'],
  Ethiopia: ['Addis Ababa', 'Bahir Dar'],
  Ghana: ['Accra', 'Kumasi'],
};

export default function App() {
  return (
    <div>
      <label>Country <select><option value="">Choose a country</option></select></label>
      <label>City <select><option value="">Choose a city</option></select></label>
    </div>
  );
}`,
    solution: js`import { useState } from 'react';

const CITIES: Record<string, string[]> = {
  Kenya: ['Nairobi', 'Mombasa'],
  Ethiopia: ['Addis Ababa', 'Bahir Dar'],
  Ghana: ['Accra', 'Kumasi'],
};

export default function App() {
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');

  return (
    <div>
      <label>
        Country{' '}
        <select value={country} onChange={e => { setCountry(e.target.value); setCity(''); }}>
          <option value="">Choose a country</option>
          {Object.keys(CITIES).map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label>
        City{' '}
        <select value={city} disabled={!country} onChange={e => setCity(e.target.value)}>
          <option value="">Choose a city</option>
          {(CITIES[country] ?? []).map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      {country && city && <p>You chose {city}, {country}</p>}
    </div>
  );
}`,
    tests: [
      t('City is disabled until a country is chosen', js`const v = await fresh();
assertEqual(Array.from(field(v, 'Country').options).map(o => o.text), ['Choose a country', 'Kenya', 'Ethiopia', 'Ghana'], 'Country options');
assertEqual(field(v, 'City').disabled, true, 'City disabled at first');`),
      t('Cities follow the country', js`const v = await fresh();
await typeInto(field(v, 'Country'), 'Ethiopia');
assertEqual(field(v, 'City').disabled, false, 'City enabled');
assertEqual(Array.from(field(v, 'City').options).map(o => o.text), ['Choose a city', 'Addis Ababa', 'Bahir Dar'], 'Cities for Ethiopia');
await typeInto(field(v, 'City'), 'Bahir Dar');
assert(texts(v, 'p').includes('You chose Bahir Dar, Ethiopia'), 'Should say "You chose Bahir Dar, Ethiopia"');`),
      t('Changing the country resets the city', js`const v = await fresh();
await typeInto(field(v, 'Country'), 'Kenya');
await typeInto(field(v, 'City'), 'Mombasa');
await typeInto(field(v, 'Country'), 'Ghana');
assertEqual(field(v, 'City').value, '', 'City after changing the country');
assertEqual(Array.from(field(v, 'City').options).map(o => o.text), ['Choose a city', 'Accra', 'Kumasi'], 'Cities for Ghana');
assertEqual(texts(v, 'p'), [], 'No "You chose" text without a city');`),
    ],
    hints: ['The city list is derived from the country: `CITIES[country] ?? []`.', 'Reset the city in the same handler that changes the country.'],
  }),
  q({
    n: 18, title: 'Image preview', slug: 'file-preview', topic: 'forms',
    summary: 'Pick an image file and preview it before uploading.',
    question: 'Let users select an image file and show a preview before submitting.',
    details: [
      'A file input labelled **Photo** with `accept="image/*"`, and an **Upload** button that stays disabled until a valid image is chosen',
      'For an image, show `<img alt="Preview of cat.png">` using `URL.createObjectURL(file)` and a `<p>` with the name and size: **cat.png (12 KB)** (size in KB, rounded up)',
      'For any other file type show `<p className="error">` **Please choose an image file** and no preview',
      'Release old preview URLs with `URL.revokeObjectURL` when the file changes and when the component is removed. **Upload** shows a `<p>` reading **Uploaded cat.png**',
    ],
    starter: js`import { useEffect, useState } from 'react';

export default function App() {
  return (
    <div>
      <label>Photo <input type="file" accept="image/*" /></label>
      <button disabled>Upload</button>
    </div>
  );
}`,
    solution: js`import { ChangeEvent, useEffect, useState } from 'react';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState('');

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null;
    setUploaded('');
    if (chosen && !chosen.type.startsWith('image/')) {
      setError('Please choose an image file');
      setFile(null);
      setPreview(null);
      return;
    }
    setError('');
    setFile(chosen);
    if (!chosen) setPreview(null);
  }

  return (
    <div>
      <label>Photo <input type="file" accept="image/*" onChange={handleChange} /></label>
      {error && <p className="error">{error}</p>}
      {file && preview && (
        <div>
          <img src={preview} alt={'Preview of ' + file.name} width={160} />
          <p>{file.name} ({Math.ceil(file.size / 1024)} KB)</p>
        </div>
      )}
      <button disabled={!file} onClick={() => setUploaded(file!.name)}>Upload</button>
      {uploaded && <p>Uploaded {uploaded}</p>}
    </div>
  );
}`,
    tests: [
      t('Previews an image', js`const made = []; const revoked = [];
const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL;
URL.createObjectURL = f => { const u = 'blob:test-' + made.length; made.push(u); return u; };
URL.revokeObjectURL = u => { revoked.push(u); };
try {
  const v = await fresh();
  assertEqual(button(v, 'Upload').disabled, true, 'Upload disabled at first');
  const input = field(v, 'Photo');
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array(12 * 1024 - 5)], 'cat.png', { type: 'image/png' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await tick(10);
  const img = one(v, 'img', 'the preview image');
  assertEqual(img.getAttribute('alt'), 'Preview of cat.png', 'alt text');
  assert(made.includes(img.getAttribute('src')), 'The preview should use URL.createObjectURL(file)');
  assert(texts(v, 'p').includes('cat.png (12 KB)'), 'Name and size, got: ' + texts(v, 'p').join(' | '));
  await click(button(v, 'Upload'));
  assert(texts(v, 'p').includes('Uploaded cat.png'), 'Should say "Uploaded cat.png"');
} finally { URL.createObjectURL = realCreate; URL.revokeObjectURL = realRevoke; }`),
      t('Rejects files that are not images', js`const realCreate = URL.createObjectURL;
URL.createObjectURL = () => 'blob:x';
try {
  const v = await fresh();
  const input = field(v, 'Photo');
  const dt = new DataTransfer();
  dt.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await tick(10);
  assertEqual(texts(v, '.error'), ['Please choose an image file'], 'Error');
  assert(!v.querySelector('img'), 'No preview for a text file');
  assertEqual(button(v, 'Upload').disabled, true, 'Upload stays disabled');
} finally { URL.createObjectURL = realCreate; }`),
      t('Releases old preview URLs', js`const made = []; const revoked = [];
const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL;
URL.createObjectURL = f => { const u = 'blob:t' + made.length; made.push(u); return u; };
URL.revokeObjectURL = u => { revoked.push(u); };
try {
  const v = await fresh();
  const input = field(v, 'Photo');
  for (const name of ['a.png', 'b.png']) {
    const dt = new DataTransfer();
    dt.items.add(new File(['x'], name, { type: 'image/png' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await tick(10);
  }
  assert(revoked.includes(made[0]), 'Choosing a new file should revoke the old preview URL');
  unmount();
  await tick(10);
  assert(revoked.includes(made[made.length - 1]), 'Removing the component should revoke the last preview URL');
} finally { URL.createObjectURL = realCreate; URL.revokeObjectURL = realRevoke; }`),
    ],
    hints: [
      'Read the file from `event.target.files?.[0]` and check `file.type.startsWith(\'image/\')`.',
      'Create the object URL in an effect that depends on the file, and revoke it in the effect\'s cleanup: that covers both "file changed" and "component removed".',
    ],
  }),
  q({
    n: 19, title: 'Unsaved changes', slug: 'dirty-state', topic: 'forms',
    summary: 'Track whether the form differs from what was saved, and only allow saving real changes.',
    question: 'Track whether any form field has changed and disable the Save button when there are no unsaved changes.',
    details: [
      'Fields **Name** (starts as **Ana**) and **Email** (starts as **ana@example.com**), a **Save** button and a **Discard changes** button',
      'The form is "dirty" when any field differs from the last saved values. Typing a value back to the saved one makes it clean again',
      'When dirty, show `<p>` **You have unsaved changes** and enable both buttons; when clean, show `<p>` **All changes saved** and disable them',
      '**Save** makes the current values the saved ones; **Discard changes** puts the saved values back',
    ],
    starter: js`import { useState } from 'react';

export default function App() {
  const [name, setName] = useState('Ana');
  const [email, setEmail] = useState('ana@example.com');
  return (
    <div>
      <label>Name <input value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Email <input value={email} onChange={e => setEmail(e.target.value)} /></label>
      <button>Save</button>
      <button>Discard changes</button>
    </div>
  );
}`,
    solution: js`import { useState } from 'react';

type Values = { name: string; email: string };

export default function App() {
  const [saved, setSaved] = useState<Values>({ name: 'Ana', email: 'ana@example.com' });
  const [values, setValues] = useState<Values>(saved);
  const dirty = values.name !== saved.name || values.email !== saved.email;

  return (
    <div>
      <label>Name <input value={values.name} onChange={e => setValues({ ...values, name: e.target.value })} /></label>
      <label>Email <input value={values.email} onChange={e => setValues({ ...values, email: e.target.value })} /></label>
      <p>{dirty ? 'You have unsaved changes' : 'All changes saved'}</p>
      <button disabled={!dirty} onClick={() => setSaved(values)}>Save</button>
      <button disabled={!dirty} onClick={() => setValues(saved)}>Discard changes</button>
    </div>
  );
}`,
    tests: [
      t('Clean at first, dirty after a change', js`const v = await fresh();
assert(texts(v, 'p').includes('All changes saved'), 'Should start with "All changes saved"');
assertEqual([button(v, 'Save').disabled, button(v, 'Discard changes').disabled], [true, true], 'Buttons disabled at first');
await typeInto(field(v, 'Name'), 'Ana Silva');
assert(texts(v, 'p').includes('You have unsaved changes'), 'After a change: "You have unsaved changes"');
assertEqual(button(v, 'Save').disabled, false, 'Save enabled');`),
      t('Typing the old value back makes it clean', js`const v = await fresh();
await typeInto(field(v, 'Email'), 'x@example.com');
await typeInto(field(v, 'Email'), 'ana@example.com');
assertEqual(button(v, 'Save').disabled, true, 'Save disabled when the value is back to the saved one');`),
      t('Save and discard', js`const v = await fresh();
await typeInto(field(v, 'Name'), 'Bea');
await click(button(v, 'Save'));
assert(texts(v, 'p').includes('All changes saved'), 'Clean after saving');
await typeInto(field(v, 'Name'), 'Cy');
await click(button(v, 'Discard changes'));
assertEqual(field(v, 'Name').value, 'Bea', 'Discard goes back to the last saved value');
assertEqual(button(v, 'Save').disabled, true, 'Clean after discarding');`),
    ],
    hints: ['Store the saved values and the current values; "dirty" is a comparison computed during render.', 'Don\'t track "touched": a field changed and changed back is not dirty.'],
  }),
  q({
    n: 20, title: 'Typed form component', slug: 'typed-text-field', topic: 'forms',
    summary: 'A reusable input with typed props for its label, value, change handler, error and type.',
    question: 'Create a reusable input component with typed props for label, value, change handler, error, and input type.',
    details: [
      '`TextField` takes `label`, `value`, `onChange(value: string)` (the new text, not the event), optional `error` and optional `type` (`"text"` | `"email"` | `"password"`, default `"text"`)',
      'The label is connected to the input (use `useId` for the id). With an error, render `<p className="error">` with its own id, set `aria-invalid="true"` and point `aria-describedby` at the error',
      '`App` uses two `TextField`s, **Email** and **Password**, and shows **Password must be at least 8 characters** under Password while it is shorter than 8 (but not empty)',
    ],
    exports: ['TextField'],
    starter: js`import { useId, useState } from 'react';

export function TextField() {
  return <input />;
}

export default function App() {
  return <TextField />;
}`,
    solution: js`import { useId, useState } from 'react';

type TextFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: 'text' | 'email' | 'password';
};

export function TextField({ label, value, onChange, error, type = 'text' }: TextFieldProps) {
  const id = useId();
  const errorId = id + '-error';
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <p className="error" id={errorId}>{error}</p>}
    </div>
  );
}

export default function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordError = password !== '' && password.length < 8 ? 'Password must be at least 8 characters' : undefined;
  return (
    <div>
      <TextField label="Email" type="email" value={email} onChange={setEmail} />
      <TextField label="Password" type="password" value={password} onChange={setPassword} error={passwordError} />
    </div>
  );
}`,
    tests: [
      t('Connects the label and passes the new text', js`const TextField = component('TextField');
const got = [];
const v = await render(h(TextField, { label: 'City', value: 'Rome', onChange: x => got.push(x) }));
const input = field(v, 'City');
assertEqual(input.value, 'Rome', 'value');
assertEqual(input.type, 'text', 'Default type');
await typeInto(input, 'Roma');
assertEqual(got, ['Roma'], 'onChange should receive the new text');`),
      t('Shows an accessible error', js`const TextField = component('TextField');
const v = await render(h(TextField, { label: 'Email', value: 'x', type: 'email', error: 'Enter a valid email', onChange: () => {} }));
const input = field(v, 'Email');
assertEqual(input.type, 'email', 'type');
assertEqual(input.getAttribute('aria-invalid'), 'true', 'aria-invalid');
const described = document.getElementById(input.getAttribute('aria-describedby') || '-');
assert(described && txt(described) === 'Enter a valid email', 'aria-describedby should point to the error text');
const ok = await render(h(TextField, { label: 'Email', value: 'x', onChange: () => {} }));
assert(field(ok, 'Email').getAttribute('aria-invalid') !== 'true', 'No aria-invalid without an error');
assertEqual(texts(ok, '.error'), [], 'No error element without an error');`),
      t('App validates the password', js`const v = await fresh();
assertEqual(field(v, 'Password').type, 'password', 'Password type');
await typeInto(field(v, 'Password'), 'abc');
assertEqual(texts(v, '.error'), ['Password must be at least 8 characters'], 'Error for a short password');
await typeInto(field(v, 'Password'), 'abcdefgh');
assertEqual(texts(v, '.error'), [], 'No error for 8 characters');`),
    ],
    hints: ['Type `type` as a union of allowed strings so a typo like `"pasword"` is a TypeScript error.', 'Two ids from one `useId()`: the input\'s, and `id + \'-error\'` for the message.'],
  }),
  q({
    n: 21, title: 'Search and filter products', slug: 'search-and-filter', topic: 'lists',
    summary: 'Filter products by text and category at the same time.',
    question: 'Filter products by text and category at the same time.',
    details: [
      'A **Search** text field and a **Category** `<select>` with **All**, **Electronics**, **Books** and **Kitchen**',
      'Show the matching products as `<li>` items with the product name: the name contains the search text (ignoring case and spaces around it) **and** the category matches (All matches every category)',
      'Show a `<p>` reading **Showing 2 of 6**, and `<p>` **No products match** when nothing matches',
    ],
    starter: js`import { useState } from 'react';

type Product = { name: string; category: 'Electronics' | 'Books' | 'Kitchen' };

const PRODUCTS: Product[] = [
  { name: 'USB cable', category: 'Electronics' },
  { name: 'Wireless mouse', category: 'Electronics' },
  { name: 'Cookbook', category: 'Books' },
  { name: 'Mystery novel', category: 'Books' },
  { name: 'Chef knife', category: 'Kitchen' },
  { name: 'Cutting board', category: 'Kitchen' },
];

export default function App() {
  return (
    <ul>
      {PRODUCTS.map(p => <li key={p.name}>{p.name}</li>)}
    </ul>
  );
}`,
    solution: js`import { useState } from 'react';

type Category = 'Electronics' | 'Books' | 'Kitchen';
type Product = { name: string; category: Category };

const PRODUCTS: Product[] = [
  { name: 'USB cable', category: 'Electronics' },
  { name: 'Wireless mouse', category: 'Electronics' },
  { name: 'Cookbook', category: 'Books' },
  { name: 'Mystery novel', category: 'Books' },
  { name: 'Chef knife', category: 'Kitchen' },
  { name: 'Cutting board', category: 'Kitchen' },
];

export default function App() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | Category>('All');
  const term = search.trim().toLowerCase();
  const shown = PRODUCTS.filter(
    p => p.name.toLowerCase().includes(term) && (category === 'All' || p.category === category),
  );

  return (
    <div>
      <label>Search <input value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label>
        Category{' '}
        <select value={category} onChange={e => setCategory(e.target.value as 'All' | Category)}>
          <option>All</option>
          <option>Electronics</option>
          <option>Books</option>
          <option>Kitchen</option>
        </select>
      </label>
      <p>Showing {shown.length} of {PRODUCTS.length}</p>
      {shown.length === 0 ? <p>No products match</p> : <ul>{shown.map(p => <li key={p.name}>{p.name}</li>)}</ul>}
    </div>
  );
}`,
    tests: [
      t('Filters by text', js`const v = await fresh();
assert(texts(v, 'p').includes('Showing 6 of 6'), 'Everything at first');
await typeInto(field(v, 'Search'), '  LE ');
assertEqual(texts(v, 'li'), ['USB cable', 'Wireless mouse'], 'Products containing "le"');
assert(texts(v, 'p').includes('Showing 2 of 6'), 'Should say "Showing 2 of 6"');`),
      t('Filters by category and text together', js`const v = await fresh();
await typeInto(field(v, 'Category'), 'Kitchen');
assertEqual(texts(v, 'li'), ['Chef knife', 'Cutting board'], 'Kitchen products');
await typeInto(field(v, 'Search'), 'cu');
assertEqual(texts(v, 'li'), ['Cutting board'], 'Kitchen products containing "cu"');`),
      t('Says when nothing matches', js`const v = await fresh();
await typeInto(field(v, 'Category'), 'Books');
await typeInto(field(v, 'Search'), 'knife');
assertEqual(texts(v, 'li'), [], 'No products');
assert(texts(v, 'p').includes('No products match'), 'Should say "No products match"');`),
    ],
    hints: ['Both filters go in one `filter` callback joined with `&&`.', 'Store only the search text and the category; the list is derived.'],
  }),
  q({
    n: 22, title: 'Sortable table', slug: 'sortable-table', topic: 'lists',
    summary: 'Sort a table of users by name, email or age, in either direction.',
    question: 'Display users in a table and let users sort by name, email, or age.',
    details: [
      'A `<table>` with a header row of `<th>` cells, each containing a `<button>`: **Name**, **Email**, **Age**. Rows start in the original order',
      'Clicking a column sorts ascending; clicking the same column again reverses it. Age sorts as a number',
      'The sorted column\'s `<th>` has `aria-sort="ascending"` or `"descending"`; the other headers have no `aria-sort`',
    ],
    starter: js`import { useState } from 'react';

type User = { name: string; email: string; age: number };

const USERS: User[] = [
  { name: 'Carla', email: 'carla@example.com', age: 34 },
  { name: 'Abebe', email: 'abebe@example.com', age: 9 },
  { name: 'Ben', email: 'zed.ben@example.com', age: 101 },
  { name: 'Dina', email: 'dina@example.com', age: 27 },
];

export default function App() {
  return (
    <table>
      <thead>
        <tr><th>Name</th><th>Email</th><th>Age</th></tr>
      </thead>
      <tbody>
        {USERS.map(u => (
          <tr key={u.email}><td>{u.name}</td><td>{u.email}</td><td>{u.age}</td></tr>
        ))}
      </tbody>
    </table>
  );
}`,
    solution: js`import { useState } from 'react';

type User = { name: string; email: string; age: number };
type Key = keyof User;

const USERS: User[] = [
  { name: 'Carla', email: 'carla@example.com', age: 34 },
  { name: 'Abebe', email: 'abebe@example.com', age: 9 },
  { name: 'Ben', email: 'zed.ben@example.com', age: 101 },
  { name: 'Dina', email: 'dina@example.com', age: 27 },
];

const COLUMNS: { key: Key; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'age', label: 'Age' },
];

export default function App() {
  const [sort, setSort] = useState<{ key: Key; dir: 'ascending' | 'descending' } | null>(null);

  const rows = sort
    ? [...USERS].sort((a, b) => {
        const x = a[sort.key], y = b[sort.key];
        const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return sort.dir === 'ascending' ? order : -order;
      })
    : USERS;

  function sortBy(key: Key) {
    setSort(sort && sort.key === key
      ? { key, dir: sort.dir === 'ascending' ? 'descending' : 'ascending' }
      : { key, dir: 'ascending' });
  }

  return (
    <table>
      <thead>
        <tr>
          {COLUMNS.map(c => (
            <th key={c.key} aria-sort={sort?.key === c.key ? sort.dir : undefined}>
              <button onClick={() => sortBy(c.key)}>{c.label}</button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(u => (
          <tr key={u.email}><td>{u.name}</td><td>{u.email}</td><td>{u.age}</td></tr>
        ))}
      </tbody>
    </table>
  );
}`,
    tests: [
      t('Sorts by name, then reverses', js`const v = await fresh();
const names = () => all(v, 'tbody tr').map(tr => txt(tr.cells[0]));
assertEqual(names(), ['Carla', 'Abebe', 'Ben', 'Dina'], 'Original order');
await click(button(v, 'Name'));
assertEqual(names(), ['Abebe', 'Ben', 'Carla', 'Dina'], 'Name ascending');
await click(button(v, 'Name'));
assertEqual(names(), ['Dina', 'Carla', 'Ben', 'Abebe'], 'Name descending');`),
      t('Sorts age as a number and email as text', js`const v = await fresh();
const col = i => all(v, 'tbody tr').map(tr => txt(tr.cells[i]));
await click(button(v, 'Age'));
assertEqual(col(2), ['9', '27', '34', '101'], 'Age ascending');
await click(button(v, 'Email'));
assertEqual(col(0), ['Abebe', 'Carla', 'Dina', 'Ben'], 'Names when sorted by email ascending');`),
      t('Marks the sorted column with aria-sort', js`const v = await fresh();
const sorts = () => all(v, 'th').map(th => th.getAttribute('aria-sort'));
assertEqual(sorts(), [null, null, null], 'aria-sort before sorting');
await click(button(v, 'Email'));
assertEqual(sorts(), [null, 'ascending', null], 'aria-sort after sorting by email');
await click(button(v, 'Email'));
assertEqual(sorts(), [null, 'descending', null], 'aria-sort after clicking email again');`),
    ],
    hints: ['Store `{ key, direction }` (or `null`), and sort a **copy** during render: `[...USERS].sort(...)`.', 'Compare numbers with `a - b` and strings with `localeCompare`.'],
  }),
  q({
    n: 23, title: 'Paginated list', slug: 'paginated-list', topic: 'lists',
    summary: 'Show a long list one page at a time with Previous, Next and page numbers.',
    question: 'Show a list of results with next, previous, and numbered page controls.',
    details: [
      'Show 23 items, **Item 1** to **Item 23**, five per page, as `<li>` items',
      'Controls: **Previous**, one button per page number (**1** to **5**) and **Next**. The current page\'s number button has `aria-current="page"`',
      'Disable **Previous** on the first page and **Next** on the last. Show a `<p>` reading **Page 2 of 5**',
    ],
    starter: js`import { useState } from 'react';

const ITEMS = Array.from({ length: 23 }, (_, i) => 'Item ' + (i + 1));
const PAGE_SIZE = 5;

export default function App() {
  return (
    <ul>
      {ITEMS.map(item => <li key={item}>{item}</li>)}
    </ul>
  );
}`,
    solution: js`import { useState } from 'react';

const ITEMS = Array.from({ length: 23 }, (_, i) => 'Item ' + (i + 1));
const PAGE_SIZE = 5;

export default function App() {
  const [page, setPage] = useState(1);
  const pageCount = Math.ceil(ITEMS.length / PAGE_SIZE);
  const shown = ITEMS.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <ul>{shown.map(item => <li key={item}>{item}</li>)}</ul>
      <p>Page {page} of {pageCount}</p>
      <nav aria-label="Pagination">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        {Array.from({ length: pageCount }, (_, i) => i + 1).map(n => (
          <button key={n} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>
        ))}
        <button disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
      </nav>
    </div>
  );
}`,
    tests: [
      t('Shows the first page', js`const v = await fresh();
assertEqual(texts(v, 'li'), ['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5'], 'Items on page 1');
assert(texts(v, 'p').includes('Page 1 of 5'), 'Should say "Page 1 of 5"');
assertEqual(button(v, 'Previous').disabled, true, 'Previous disabled on page 1');
assertEqual(button(v, '1').getAttribute('aria-current'), 'page', 'aria-current on page 1');`),
      t('Next, Previous and page numbers move between pages', js`const v = await fresh();
await click(button(v, 'Next'));
assertEqual(texts(v, 'li')[0], 'Item 6', 'First item on page 2');
await click(button(v, '5'));
assertEqual(texts(v, 'li'), ['Item 21', 'Item 22', 'Item 23'], 'Items on the last page');
assertEqual(button(v, 'Next').disabled, true, 'Next disabled on the last page');
assertEqual(button(v, '2').getAttribute('aria-current'), null, 'Other pages have no aria-current');
await click(button(v, 'Previous'));
assert(texts(v, 'p').includes('Page 4 of 5'), 'Previous from page 5 should give "Page 4 of 5"');`),
    ],
    hints: ['Store only the page number. The visible items are `ITEMS.slice((page - 1) * size, page * size)`.', 'The page count is `Math.ceil(total / size)`.'],
  }),
  q({
    n: 24, title: 'Page size selector', slug: 'page-size', topic: 'lists',
    summary: 'Let users choose how many rows appear per page, without losing their place.',
    question: 'Let users choose how many rows appear per page.',
    details: [
      'Show 42 rows, **Row 1** to **Row 42**, as `<li>` items, with **Previous** and **Next** buttons (disabled at the ends)',
      'A **Rows per page** `<select>` with 5, 10 and 20 (default 10)',
      'Show a `<p>` reading **Showing 11–20 of 42** (with an en dash –)',
      'When the page size changes, show the page that contains the first row you were looking at (for example rows 11–20 at 10 per page becomes rows 11–15 at 5 per page)',
    ],
    starter: js`import { useState } from 'react';

const ROWS = Array.from({ length: 42 }, (_, i) => 'Row ' + (i + 1));

export default function App() {
  return (
    <div>
      <label>
        Rows per page{' '}
        <select defaultValue="10">
          <option>5</option>
          <option>10</option>
          <option>20</option>
        </select>
      </label>
      <ul>{ROWS.slice(0, 10).map(r => <li key={r}>{r}</li>)}</ul>
    </div>
  );
}`,
    solution: js`import { useState } from 'react';

const ROWS = Array.from({ length: 42 }, (_, i) => 'Row ' + (i + 1));

export default function App() {
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const pageCount = Math.ceil(ROWS.length / pageSize);
  const start = (page - 1) * pageSize;
  const shown = ROWS.slice(start, start + pageSize);

  function changeSize(size: number) {
    setPage(Math.floor(start / size) + 1);
    setPageSize(size);
  }

  return (
    <div>
      <label>
        Rows per page{' '}
        <select value={pageSize} onChange={e => changeSize(Number(e.target.value))}>
          <option value={5}>5</option>
          <option value={10}>10</option>
          <option value={20}>20</option>
        </select>
      </label>
      <ul>{shown.map(r => <li key={r}>{r}</li>)}</ul>
      <p>Showing {start + 1}–{start + shown.length} of {ROWS.length}</p>
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <button disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}`,
    tests: [
      t('Shows 10 rows per page by default', js`const v = await fresh();
assertEqual(field(v, 'Rows per page').value, '10', 'Default page size');
assertEqual(all(v, 'li').length, 10, 'Rows shown');
assert(texts(v, 'p').includes('Showing 1–10 of 42'), 'Should say "Showing 1–10 of 42", got: ' + texts(v, 'p').join(' | '));
await click(button(v, 'Next'));
assert(texts(v, 'p').includes('Showing 11–20 of 42'), 'Page 2 at 10 per page');`),
      t('Changing the size keeps your place', js`const v = await fresh();
await click(button(v, 'Next'));
await typeInto(field(v, 'Rows per page'), '5');
assertEqual(texts(v, 'li'), ['Row 11', 'Row 12', 'Row 13', 'Row 14', 'Row 15'], 'Rows after switching to 5 per page');
await click(button(v, 'Next'));
await click(button(v, 'Next'));
await typeInto(field(v, 'Rows per page'), '20');
assert(texts(v, 'p').includes('Showing 21–40 of 42'), 'Row 21 at 20 per page is on rows 21–40');`),
      t('The last page and the ends', js`const v = await fresh();
await typeInto(field(v, 'Rows per page'), '20');
await click(button(v, 'Next'));
await click(button(v, 'Next'));
assertEqual(texts(v, 'li'), ['Row 41', 'Row 42'], 'Rows on the last page');
assertEqual(button(v, 'Next').disabled, true, 'Next disabled on the last page');
assert(texts(v, 'p').includes('Showing 41–42 of 42'), 'Range on the last page');`),
    ],
    hints: ['Keep the page and the page size. The first visible row\'s index is `(page - 1) * size`.', 'For a new size, the page holding that row is `Math.floor(firstIndex / newSize) + 1`.'],
  }),
  q({
    n: 25, title: 'Expandable table rows', slug: 'expandable-rows', topic: 'lists',
    summary: 'Show or hide extra details under each table row.',
    question: 'Add a control to show or hide extra details for each row.',
    details: [
      'A table of orders with columns Order, Customer, Total and a last cell holding a button: **Show details**, or **Hide details** when open, with `aria-expanded`',
      'An open order gets an extra `<tr className="details">` right after its row, with one `<td colSpan={4}>` listing its items, for example **2 × Coffee beans, 1 × Grinder**',
      'Any number of rows can be open at once',
    ],
    starter: js`import { useState } from 'react';

type Order = { id: string; customer: string; total: number; items: { name: string; qty: number }[] };

const ORDERS: Order[] = [
  { id: 'A-100', customer: 'Lena', total: 64, items: [{ name: 'Coffee beans', qty: 2 }, { name: 'Grinder', qty: 1 }] },
  { id: 'A-101', customer: 'Omar', total: 18, items: [{ name: 'Tea', qty: 3 }] },
  { id: 'A-102', customer: 'Sara', total: 120, items: [{ name: 'Kettle', qty: 1 }, { name: 'Mug', qty: 4 }] },
];

export default function App() {
  return (
    <table>
      <tbody>
        {ORDERS.map(o => (
          <tr key={o.id}><td>{o.id}</td><td>{o.customer}</td><td>\${o.total}</td><td /></tr>
        ))}
      </tbody>
    </table>
  );
}`,
    solution: js`import { Fragment, useState } from 'react';

type Order = { id: string; customer: string; total: number; items: { name: string; qty: number }[] };

const ORDERS: Order[] = [
  { id: 'A-100', customer: 'Lena', total: 64, items: [{ name: 'Coffee beans', qty: 2 }, { name: 'Grinder', qty: 1 }] },
  { id: 'A-101', customer: 'Omar', total: 18, items: [{ name: 'Tea', qty: 3 }] },
  { id: 'A-102', customer: 'Sara', total: 120, items: [{ name: 'Kettle', qty: 1 }, { name: 'Mug', qty: 4 }] },
];

export default function App() {
  const [open, setOpen] = useState<string[]>([]);

  function toggle(id: string) {
    setOpen(open.includes(id) ? open.filter(x => x !== id) : [...open, id]);
  }

  return (
    <table>
      <thead>
        <tr><th>Order</th><th>Customer</th><th>Total</th><th /></tr>
      </thead>
      <tbody>
        {ORDERS.map(o => {
          const isOpen = open.includes(o.id);
          return (
            <Fragment key={o.id}>
              <tr>
                <td>{o.id}</td>
                <td>{o.customer}</td>
                <td>\${o.total}</td>
                <td>
                  <button aria-expanded={isOpen} onClick={() => toggle(o.id)}>
                    {isOpen ? 'Hide details' : 'Show details'}
                  </button>
                </td>
              </tr>
              {isOpen && (
                <tr className="details">
                  <td colSpan={4}>{o.items.map(i => i.qty + ' × ' + i.name).join(', ')}</td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}`,
    tests: [
      t('Shows details under the right row', js`const v = await fresh();
assertEqual(all(v, 'tr.details').length, 0, 'Open rows at first');
const row = id => all(v, 'tbody tr').find(tr => tr.cells[0] && txt(tr.cells[0]) === id);
await click(button(row('A-100'), 'Show details'));
const next = row('A-100').nextElementSibling;
assert(next && next.classList.contains('details'), 'The details row should come right after its order row');
assertEqual(txt(next), '2 × Coffee beans, 1 × Grinder', 'Details text');
assertEqual(next.cells[0].colSpan, 4, 'colSpan of the details cell');
assertEqual(row('A-100').querySelector('button').getAttribute('aria-expanded'), 'true', 'aria-expanded when open');`),
      t('Several rows can be open, and each closes on its own', js`const v = await fresh();
const row = id => all(v, 'tbody tr').find(tr => tr.cells[0] && txt(tr.cells[0]) === id);
await click(button(row('A-100'), 'Show details'));
await click(button(row('A-102'), 'Show details'));
assertEqual(all(v, 'tr.details').length, 2, 'Two open rows');
await click(button(row('A-100'), 'Hide details'));
assertEqual(texts(v, 'tr.details'), ['1 × Kettle, 4 × Mug'], 'Only A-102 stays open');
assertEqual(row('A-100').querySelector('button').getAttribute('aria-expanded'), 'false', 'aria-expanded after closing');`),
    ],
    hints: ['Keep a list (or `Set`) of open order ids, since several can be open.', 'Wrap the two rows in a keyed `<Fragment key={id}>`: a table body can\'t contain a `<div>`.'],
  }),
];
