/**
 * Easy level, questions 26–50: lists and conditional rendering, forms, small UI features,
 * basic hooks.
 */
import { question } from './build';
import { test } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Beginner', s);

/** Test code: the text of the first <p> that starts with `prefix`. */
const pText = (prefix: string) => `(all(v, 'p').map(txt).find(t => t.startsWith('${prefix}')) || '(no paragraph starting with "${prefix}")')`;
const NAMES = "['Alice', 'Bob', 'Charlie', 'Diana', 'Edward']";

export const easyPart2: ReactExercise[] = [
  // ── Lists and conditional rendering ───────────────────────────────────────
  q({
    n: 26, title: 'Shopping list', slug: 'shopping-list', topic: 'lists', minutes: 6,
    summary: 'Display an array of grocery items in a list.',
    question: 'Display an array of grocery items in a list.',
    details: ['The array `groceries` is already in the starter', 'Show it as a `<ul>` with one `<li>` per item, in the same order'],
    starter: `const groceries = ['Eggs', 'Milk', 'Bread', 'Coffee'];

export default function App() {
  return <ul>{/* one <li> per grocery item */}</ul>;
}`,
    solution: `const groceries = ['Eggs', 'Milk', 'Bread', 'Coffee'];

export default function App() {
  return (
    <ul>
      {groceries.map(item => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}`,
    tests: [
      test('Shows a bulleted list', `const v = await fresh();\none(v, 'ul', 'a <ul>');`),
      test('Shows every grocery item in order', `const v = await fresh();\nassertEqual(texts(v, 'ul li'), ['Eggs', 'Milk', 'Bread', 'Coffee'], 'The list items');`),
    ],
    hints: [
      '`map` turns each item of an array into something else, here a `<li>`.',
      'Put the `map` inside curly braces in the JSX.',
      'React asks for a `key` on each item in a list; the item text is fine when items are unique.',
    ],
  }),
  q({
    n: 27, title: 'Numbered list', slug: 'numbered-list', topic: 'lists', minutes: 6,
    summary: 'Display an array of names as an ordered list.',
    question: 'Display an array of names as an ordered list.',
    details: ['Show the array `names` as a numbered list: an `<ol>` with one `<li>` per name, in order'],
    starter: `const names = ['Ada', 'Grace', 'Linus'];

export default function App() {
  return <div>{/* a numbered list of names */}</div>;
}`,
    solution: `const names = ['Ada', 'Grace', 'Linus'];

export default function App() {
  return (
    <ol>
      {names.map(name => (
        <li key={name}>{name}</li>
      ))}
    </ol>
  );
}`,
    tests: [
      test('Uses a numbered list', `const v = await fresh();\none(v, 'ol', 'an <ol> (ordered list)');\nassertEqual(all(v, 'ul').length, 0, 'Bulleted lists');`),
      test('Shows every name in order', `const v = await fresh();\nassertEqual(texts(v, 'ol li'), ['Ada', 'Grace', 'Linus'], 'The list items');`),
    ],
    hints: [
      'The browser numbers the items of an `<ol>` for you.',
      'Build the items with `names.map(...)` as in the shopping list.',
      'Don\'t type the numbers yourself.',
    ],
  }),
  q({
    n: 28, title: 'Empty list message', slug: 'empty-list-message', topic: 'lists', minutes: 8,
    summary: 'Show "No items yet" when an array is empty.',
    question: 'Show "No items yet" when an array is empty.',
    details: [
      'Write an `ItemList` component with an `items` prop (an array of strings)',
      'With items: render a `<ul>` with one `<li>` per item',
      'With an empty array: render only a `<p>` reading **No items yet**',
      'In `App`, show `ItemList` with an empty array',
    ],
    exports: ['ItemList'],
    starter: `export function ItemList({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map(item => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function App() {
  return <ItemList items={[]} />;
}`,
    solution: `export function ItemList({ items }: { items: string[] }) {
  if (items.length === 0) {
    return <p>No items yet</p>;
  }
  return (
    <ul>
      {items.map(item => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function App() {
  return <ItemList items={[]} />;
}`,
    tests: [
      test('Shows "No items yet" for an empty array', `const C = component('ItemList');\nconst v = await render(h(C, { items: [] }));\nassertEqual(texts(v, 'p'), ['No items yet'], 'Paragraphs for an empty list');\nassertEqual(all(v, 'li').length, 0, 'List items for an empty list');`),
      test('Shows the items, without the message, when there are some', `const C = component('ItemList');\nconst v = await render(h(C, { items: ['Pens', 'Paper'] }));\nassertEqual(texts(v, 'ul li'), ['Pens', 'Paper'], 'The list items');\nassert(!txt(v).includes('No items yet'), 'The message should not show when there are items');`),
      test('App shows the empty message', `const v = await fresh();\nassert(texts(v, 'p').includes('No items yet'), 'The page should say "No items yet"');`),
    ],
    hints: [
      'An empty array has a `length` of 0.',
      'A component can return different JSX depending on a condition: use `if` and return early.',
      'An empty `<ul>` still shows on the page as an element, so return the message instead of the list.',
    ],
  }),
  q({
    n: 29, title: 'Filter names', slug: 'filter-names', topic: 'lists',
    summary: 'Add a text input that filters a list of names as the user types.',
    question: 'Add a text input that filters a list of names as the user types.',
    details: [
      'Show a text `<input>` and below it a `<ul>` of the names in `names`',
      'As the user types, show only the names that contain the typed text, ignoring upper and lower case (`li` matches Alice and Charlie)',
      'With an empty input, show every name',
    ],
    starter: `import { useState } from 'react';

const names = ${NAMES};

export default function App() {
  return (
    <div>
      <input placeholder="Search names" />
      <ul>
        {names.map(name => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

const names = ${NAMES};

export default function App() {
  const [query, setQuery] = useState('');
  const visible = names.filter(name => name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <input placeholder="Search names" value={query} onChange={e => setQuery(e.target.value)} />
      <ul>
        {visible.map(name => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </div>
  );
}`,
    tests: [
      test('Shows every name at the start', `const v = await fresh();\nassertEqual(texts(v, 'ul li'), ${NAMES}, 'The names');`),
      test('Shows only the names containing the typed text', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'a');\nassertEqual(texts(v, 'ul li'), ['Alice', 'Charlie', 'Diana', 'Edward'], 'After typing "a"');`),
      test('Ignores upper and lower case', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'LI');\nassertEqual(texts(v, 'ul li'), ['Alice', 'Charlie'], 'After typing "LI"');`),
      test('Shows every name again when the input is cleared', `const v = await fresh();\nconst input = one(v, 'input', 'an <input>');\nawait typeInto(input, 'zz');\nassertEqual(all(v, 'ul li').length, 0, 'Names matching "zz"');\nawait typeInto(input, '');\nassertEqual(texts(v, 'ul li'), ${NAMES}, 'After clearing');`),
    ],
    hints: [
      'Keep only the search text in state; work out the visible names from it on every render.',
      '`array.filter(...)` keeps the items for which your function returns true; `text.includes(part)` checks if a string contains another.',
      'Make both sides lowercase before comparing.',
    ],
  }),
  q({
    n: 30, title: 'Completed tasks', slug: 'completed-tasks', topic: 'lists', minutes: 8,
    summary: 'Display a list of tasks and mark completed tasks with a check mark.',
    question: 'Display a list of tasks and mark completed tasks with a check mark.',
    details: [
      'Show the `tasks` array as a `<ul>`, one `<li>` per task, in order',
      'A completed task (`done: true`) starts with a check mark and a space: **✓ Buy milk**',
      'An open task shows just its title: **Walk the dog**',
    ],
    starter: `type Task = {
  id: number;
  title: string;
  done: boolean;
};

const tasks: Task[] = [
  { id: 1, title: 'Buy milk', done: true },
  { id: 2, title: 'Walk the dog', done: false },
  { id: 3, title: 'Read a book', done: true },
];

export default function App() {
  return <ul>{/* one <li> per task */}</ul>;
}`,
    solution: `type Task = {
  id: number;
  title: string;
  done: boolean;
};

const tasks: Task[] = [
  { id: 1, title: 'Buy milk', done: true },
  { id: 2, title: 'Walk the dog', done: false },
  { id: 3, title: 'Read a book', done: true },
];

export default function App() {
  return (
    <ul>
      {tasks.map(task => (
        <li key={task.id}>
          {task.done ? '✓ ' : ''}
          {task.title}
        </li>
      ))}
    </ul>
  );
}`,
    tests: [
      test('Shows every task in order', `const v = await fresh();\nconst items = texts(v, 'ul li').map(t => t.replace('✓', '').trim());\nassertEqual(items, ['Buy milk', 'Walk the dog', 'Read a book'], 'The task titles');`),
      test('Completed tasks have a check mark; open tasks do not', `const v = await fresh();\nassertEqual(texts(v, 'ul li'), ['✓ Buy milk', 'Walk the dog', '✓ Read a book'], 'The list items');`),
    ],
    hints: [
      'Each task is an object: read its fields with `task.title` and `task.done`.',
      'Use the task\'s `id` as the `key`.',
      'A ternary can choose between the check mark and an empty string.',
    ],
  }),
  q({
    n: 31, title: 'Show first five', slug: 'show-first-five', topic: 'lists', minutes: 6,
    summary: 'Display only the first five items from an array.',
    question: 'Display only the first five items from an array.',
    details: ['The array `letters` has eight items', 'Show only the first five in a `<ul>`, in order'],
    starter: `const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export default function App() {
  return (
    <ul>
      {letters.map(letter => (
        <li key={letter}>{letter}</li>
      ))}
    </ul>
  );
}`,
    solution: `const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export default function App() {
  return (
    <ul>
      {letters.slice(0, 5).map(letter => (
        <li key={letter}>{letter}</li>
      ))}
    </ul>
  );
}`,
    tests: [
      test('Shows five items', `const v = await fresh();\nassertEqual(all(v, 'ul li').length, 5, 'Number of list items');`),
      test('Shows the first five, in order', `const v = await fresh();\nassertEqual(texts(v, 'ul li'), ['A', 'B', 'C', 'D', 'E'], 'The list items');`),
    ],
    hints: [
      'Cut the array down before mapping it.',
      '`slice(start, end)` returns a new array from `start` up to, but not including, `end`.',
      '`slice` does not change the original array.',
    ],
  }),
  q({
    n: 32, title: 'Product availability', slug: 'product-availability', topic: 'lists', minutes: 8,
    summary: 'Show "In stock" or "Out of stock" based on a product\'s stock status.',
    question: 'Show "In stock" or "Out of stock" based on a product\'s stock status.',
    details: [
      'Write a `StockStatus` component with an `inStock` prop (true or false)',
      'It renders a `<span className="stock">` reading **In stock** or **Out of stock**',
      'In `App`, list two products: **Wireless mouse** (in stock) then **USB hub** (out of stock), each followed by its `StockStatus`',
    ],
    exports: ['StockStatus'],
    starter: `export function StockStatus({ inStock }: { inStock: boolean }) {
  return <span className="stock"></span>;
}

export default function App() {
  return (
    <ul>
      <li>Wireless mouse {/* stock status */}</li>
      <li>USB hub {/* stock status */}</li>
    </ul>
  );
}`,
    solution: `export function StockStatus({ inStock }: { inStock: boolean }) {
  return <span className="stock">{inStock ? 'In stock' : 'Out of stock'}</span>;
}

export default function App() {
  return (
    <ul>
      <li>
        Wireless mouse <StockStatus inStock={true} />
      </li>
      <li>
        USB hub <StockStatus inStock={false} />
      </li>
    </ul>
  );
}`,
    tests: [
      test('Shows "In stock" when the product is in stock', `const C = component('StockStatus');\nconst v = await render(h(C, { inStock: true }));\nassertEqual(txt(one(v, '.stock', 'an element with the class "stock"')), 'In stock', 'For inStock true');`),
      test('Shows "Out of stock" when it is not', `const C = component('StockStatus');\nconst v = await render(h(C, { inStock: false }));\nassertEqual(txt(one(v, '.stock', 'an element with the class "stock"')), 'Out of stock', 'For inStock false');`),
      test('App shows both products with their status', `const v = await fresh();\nassertEqual(texts(v, '.stock'), ['In stock', 'Out of stock'], 'The stock labels');\nassert(txt(v).includes('Wireless mouse') && txt(v).includes('USB hub'), 'Both products should be listed');`),
    ],
    hints: [
      'A ternary picks one of two values: `condition ? a : b`.',
      'Pass booleans with braces: `inStock={false}`. In quotes, `"false"` would be text, and text is truthy.',
      'Put the component right after the product name in each `<li>`.',
    ],
  }),

  // ── Forms ─────────────────────────────────────────────────────────────────
  q({
    n: 33, title: 'Name form', slug: 'name-form', topic: 'forms',
    summary: 'Create a form with a name input and display the submitted name.',
    question: 'Create a form with a name input and display the submitted name.',
    details: [
      'Show a `<form>` with a text `<input>` and a **Submit** button',
      'When the form is submitted, show a `<p>` reading **Submitted: Ana** (with the name typed)',
      'Nothing is shown before the first submit, even while typing',
      'Handle the form\'s `onSubmit` and stop the page from reloading',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <form>
      <input placeholder="Your name" />
      <button type="submit">Submit</button>
    </form>
  );
}`,
    solution: `import { useState } from 'react';
import type { FormEvent } from 'react';

export default function App() {
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(name);
  }

  return (
    <form onSubmit={handleSubmit}>
      <input placeholder="Your name" value={name} onChange={e => setName(e.target.value)} />
      <button type="submit">Submit</button>
      {submitted && <p>Submitted: {submitted}</p>}
    </form>
  );
}`,
    tests: [
      test('Shows nothing before the form is submitted', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'Ana');\nassert(!txt(v).includes('Submitted'), 'Nothing should be shown until the form is submitted');`),
      test('Shows the submitted name', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'Ana');\nawait pressSubmit(v, 'Submit');\nassertEqual(${pText('Submitted')}, 'Submitted: Ana', 'After submitting "Ana"');`),
      test('Shows the latest name after a second submit', `const v = await fresh();\nconst input = one(v, 'input', 'an <input>');\nawait typeInto(input, 'Ana');\nawait pressSubmit(v, 'Submit');\nawait typeInto(input, 'Ben');\nassertEqual(${pText('Submitted')}, 'Submitted: Ana', 'While typing a new name');\nawait pressSubmit(v, 'Submit');\nassertEqual(${pText('Submitted')}, 'Submitted: Ben', 'After submitting "Ben"');`),
    ],
    hints: [
      'You need two pieces of state: what is being typed, and what was submitted.',
      'A form\'s default behaviour is to reload the page; `event.preventDefault()` stops it.',
      'Copy the typed name into the "submitted" state inside the submit handler.',
    ],
  }),
  q({
    n: 34, title: 'Email form', slug: 'email-form', topic: 'forms', minutes: 8,
    summary: 'Create an email input and display the submitted email address.',
    question: 'Create an email input and display the submitted email address.',
    details: [
      'Show a `<form>` with an `<input type="email">` and a **Submit** button',
      'When the form is submitted, show a `<p>` reading **Email: ana@example.com** (with the address typed)',
      'Nothing is shown before the first submit',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <form>
      <input type="email" placeholder="you@example.com" />
      <button type="submit">Submit</button>
    </form>
  );
}`,
    solution: `import { useState } from 'react';
import type { FormEvent } from 'react';

export default function App() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(email);
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} />
      <button type="submit">Submit</button>
      {submitted && <p>Email: {submitted}</p>}
    </form>
  );
}`,
    tests: [
      test('Uses an email input', `const v = await fresh();\nassertEqual(one(v, 'input', 'an <input>').getAttribute('type'), 'email', 'The input type');`),
      test('Shows nothing before the form is submitted', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'ana@example.com');\nassert(!txt(v).includes('Email:'), 'Nothing should be shown until the form is submitted');`),
      test('Shows the submitted email address', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'ana@example.com');\nawait pressSubmit(v, 'Submit');\nassertEqual(${pText('Email')}, 'Email: ana@example.com', 'After submitting');`),
    ],
    hints: [
      'This works like the name form; only the input type and the text change.',
      'With `type="email"` the browser checks the address before it lets the form submit.',
      'Remember `event.preventDefault()` in the submit handler.',
    ],
  }),
  q({
    n: 35, title: 'Controlled input', slug: 'controlled-input', topic: 'forms', minutes: 8,
    summary: 'Create a controlled text input whose value is stored in component state.',
    question: 'Create a controlled text input whose value is stored in component state.',
    details: [
      'Show a text `<input>` whose value comes from state, and a `<p>` reading **You typed: ...** with the current value',
      'Add a **Fill example** button that sets the value to **React**. Because the input is controlled, the input box must show **React** too',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <input />
      <p>You typed: </p>
      <button>Fill example</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [value, setValue] = useState('');

  return (
    <div>
      <input value={value} onChange={e => setValue(e.target.value)} />
      <p>You typed: {value}</p>
      <button onClick={() => setValue('React')}>Fill example</button>
    </div>
  );
}`,
    tests: [
      test('The paragraph follows what is typed', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'hooks');\nassertEqual(${pText('You typed')}, 'You typed: hooks', 'After typing "hooks"');`),
      test('Fill example updates the input box itself', `const v = await fresh();\nawait click(button(v, 'Fill example'));\nassertEqual(one(v, 'input', 'an <input>').value, 'React', 'The value in the input box');\nassertEqual(${pText('You typed')}, 'You typed: React', 'The paragraph');`),
    ],
    hints: [
      'A controlled input gets its `value` from state and reports changes with `onChange`.',
      'Without `value={...}`, setting the state would not change what the box shows.',
      'The button only needs to call the setter with `\'React\'`.',
    ],
  }),
  q({
    n: 36, title: 'Clear form', slug: 'clear-form', topic: 'forms', minutes: 8,
    summary: 'Add a button that clears the values in a form.',
    question: 'Add a button that clears the values in a form.',
    details: [
      'Show a form with two text inputs, **Name** then **Email** (as placeholders), both controlled by state',
      'A **Clear** button empties both inputs. It must not submit the form (give it `type="button"`)',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <form>
      <input placeholder="Name" />
      <input placeholder="Email" />
      <button type="button">Clear</button>
    </form>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  function clear() {
    setName('');
    setEmail('');
  }

  return (
    <form>
      <input placeholder="Name" value={name} onChange={e => setName(e.target.value)} />
      <input placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
      <button type="button" onClick={clear}>Clear</button>
    </form>
  );
}`,
    tests: [
      test('Has two inputs and a Clear button', `const v = await fresh();\nassertEqual(all(v, 'input').length, 2, 'Number of inputs');\nbutton(v, 'Clear');`),
      test('Clear empties both inputs', `const v = await fresh();\nconst [name, email] = all(v, 'input');\nawait typeInto(name, 'Ana');\nawait typeInto(email, 'ana@example.com');\nawait click(button(v, 'Clear'));\nconst [n2, e2] = all(v, 'input');\nassertEqual([n2.value, e2.value], ['', ''], 'The inputs after Clear');`),
      test('The inputs still work after clearing', `const v = await fresh();\nawait typeInto(all(v, 'input')[0], 'Ana');\nawait click(button(v, 'Clear'));\nawait typeInto(all(v, 'input')[0], 'Ben');\nassertEqual(all(v, 'input')[0].value, 'Ben', 'The name input after typing again');`),
    ],
    hints: [
      'To clear an input from code, it has to be controlled: its value comes from state.',
      'Clearing means setting each piece of state back to an empty string.',
      'One handler can call several setters.',
    ],
  }),
  q({
    n: 37, title: 'Required name', slug: 'required-name', topic: 'forms',
    summary: 'Prevent form submission when the name field is empty and show an error message.',
    question: 'Prevent form submission when the name field is empty and show an error message.',
    details: [
      'Show a form with a name `<input>` and a **Submit** button',
      'Submitting with an empty name (or only spaces) shows `<p className="error">` reading **Please enter your name.** and nothing else',
      'Submitting with a name shows **Welcome, Ana!** in a `<p>` and no error',
      'Check the value in your code; don\'t use the HTML `required` attribute (it would stop the submit before your code runs)',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <form>
      <input placeholder="Your name" />
      <button type="submit">Submit</button>
    </form>
  );
}`,
    solution: `import { useState } from 'react';
import type { FormEvent } from 'react';

export default function App() {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [welcome, setWelcome] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() === '') {
      setError('Please enter your name.');
      setWelcome('');
      return;
    }
    setError('');
    setWelcome(name.trim());
  }

  return (
    <form onSubmit={handleSubmit}>
      <input placeholder="Your name" value={name} onChange={e => setName(e.target.value)} />
      <button type="submit">Submit</button>
      {error && <p className="error">{error}</p>}
      {welcome && <p>Welcome, {welcome}!</p>}
    </form>
  );
}`,
    tests: [
      test('An empty name shows the error', `const v = await fresh();\nawait pressSubmit(v, 'Submit');\nassertEqual(txt(one(v, '.error', 'an element with the class "error"')), 'Please enter your name.', 'The error');\nassert(!txt(v).includes('Welcome'), 'No welcome message for an empty name');`),
      test('Only spaces count as empty', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), '   ');\nawait pressSubmit(v, 'Submit');\none(v, '.error', 'the error message');`),
      test('A name shows the welcome and no error', `const v = await fresh();\nawait pressSubmit(v, 'Submit');\nawait typeInto(one(v, 'input', 'an <input>'), 'Ana');\nawait pressSubmit(v, 'Submit');\nassertEqual(${pText('Welcome')}, 'Welcome, Ana!', 'After submitting "Ana"');\nassertEqual(all(v, '.error').length, 0, 'Error messages after a valid submit');`),
    ],
    hints: [
      'Check the name inside the submit handler, after `event.preventDefault()`.',
      '`text.trim()` removes spaces from both ends, so "   " becomes "".',
      'Keep the error in state and clear it when the name is valid.',
    ],
  }),
  q({
    n: 38, title: 'Password visibility', slug: 'password-visibility', topic: 'forms', minutes: 8,
    summary: 'Add a button that shows or hides the password input value.',
    question: 'Add a button that shows or hides the password input value.',
    details: [
      'Show an `<input type="password">` and a **Show** button',
      'Clicking **Show** changes the input to `type="text"` and the button to **Hide**; **Hide** switches back',
      'What the user typed stays in the input when switching',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <input type="password" placeholder="Password" />
      <button>Show</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <input type={visible ? 'text' : 'password'} placeholder="Password" />
      <button onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
    </div>
  );
}`,
    tests: [
      test('Starts hidden', `const v = await fresh();\nassertEqual(one(v, 'input', 'an <input>').type, 'password', 'The input type');\nbutton(v, 'Show');`),
      test('Show reveals the password and keeps it', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'secret');\nawait click(button(v, 'Show'));\nconst input = one(v, 'input', 'an <input>');\nassertEqual(input.type, 'text', 'The input type after Show');\nassertEqual(input.value, 'secret', 'The typed password');\nbutton(v, 'Hide');`),
      test('Hide hides it again', `const v = await fresh();\nawait click(button(v, 'Show'));\nawait click(button(v, 'Hide'));\nassertEqual(one(v, 'input', 'an <input>').type, 'password', 'The input type after Hide');`),
    ],
    hints: [
      'The `type` attribute can come from state like any other prop.',
      'One boolean decides both the input type and the button label.',
      'Keep a single `<input>` and change its type, so the text stays.',
    ],
  }),
  q({
    n: 39, title: 'Dropdown selection', slug: 'dropdown-selection', topic: 'forms', minutes: 8,
    summary: 'Create a dropdown of colors and display the selected color.',
    question: 'Create a dropdown of colors and display the selected color.',
    details: [
      'Show a `<select>` with the options **Red**, **Green** and **Blue** (use the same text as each option\'s value)',
      'Show a `<p>` reading **Selected color: Red** at the start, and update it when another colour is chosen',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <select>{/* options */}</select>
      <p>Selected color: Red</p>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

const colors = ['Red', 'Green', 'Blue'];

export default function App() {
  const [color, setColor] = useState('Red');

  return (
    <div>
      <select value={color} onChange={e => setColor(e.target.value)}>
        {colors.map(c => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <p>Selected color: {color}</p>
    </div>
  );
}`,
    tests: [
      test('Offers Red, Green and Blue', `const v = await fresh();\nassertEqual(texts(one(v, 'select', 'a <select>'), 'option'), ['Red', 'Green', 'Blue'], 'The options');`),
      test('Shows Red at the start', `const v = await fresh();\nassertEqual(${pText('Selected color')}, 'Selected color: Red', 'The selected colour');`),
      test('Shows the colour that is chosen', `const v = await fresh();\nawait typeInto(one(v, 'select', 'a <select>'), 'Blue');\nassertEqual(${pText('Selected color')}, 'Selected color: Blue', 'After choosing Blue');`),
    ],
    hints: [
      'A `<select>` works like a text input: `value` from state, `onChange` to update it.',
      'Each choice is an `<option value="...">`.',
      'Start the state at `\'Red\'` so the paragraph matches the first option.',
    ],
  }),
  q({
    n: 40, title: 'Checkbox preference', slug: 'checkbox-preference', topic: 'forms', minutes: 8,
    summary: 'Add a checkbox for a newsletter preference and display whether it is selected.',
    question: 'Add a checkbox for a newsletter preference and display whether it is selected.',
    details: [
      'Show a checkbox labelled **Subscribe to newsletter**, unticked at the start',
      'Below it, a `<p>` reads **Subscribed: No**, or **Subscribed: Yes** while the box is ticked',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <label>
        <input type="checkbox" /> Subscribe to newsletter
      </label>
      <p>Subscribed: No</p>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [subscribed, setSubscribed] = useState(false);

  return (
    <div>
      <label>
        <input type="checkbox" checked={subscribed} onChange={e => setSubscribed(e.target.checked)} /> Subscribe to newsletter
      </label>
      <p>Subscribed: {subscribed ? 'Yes' : 'No'}</p>
    </div>
  );
}`,
    tests: [
      test('Starts unticked with "Subscribed: No"', `const v = await fresh();\nassertEqual(one(v, 'input[type=checkbox]', 'a checkbox').checked, false, 'Ticked at the start');\nassertEqual(${pText('Subscribed')}, 'Subscribed: No', 'The paragraph');`),
      test('Ticking the box shows "Subscribed: Yes"', `const v = await fresh();\nawait click(one(v, 'input[type=checkbox]', 'a checkbox'));\nassertEqual(${pText('Subscribed')}, 'Subscribed: Yes', 'After ticking');`),
      test('Unticking shows "Subscribed: No" again', `const v = await fresh();\nawait click(one(v, 'input[type=checkbox]', 'a checkbox'));\nawait click(one(v, 'input[type=checkbox]'));\nassertEqual(${pText('Subscribed')}, 'Subscribed: No', 'After unticking');`),
    ],
    hints: [
      'For a checkbox, React uses `checked` instead of `value`.',
      'In `onChange`, read `e.target.checked` (true or false).',
      'Turn the boolean into Yes/No with a ternary.',
    ],
  }),

  // ── Small UI features ─────────────────────────────────────────────────────
  q({
    n: 41, title: 'Tab switcher', slug: 'tab-switcher', topic: 'ui-features', minutes: 8,
    summary: 'Create two tabs and display different text depending on which tab is selected.',
    question: 'Create two tabs and display different text depending on which tab is selected.',
    details: [
      'Show two buttons, **Profile** and **Settings**, and one `<div className="tab-panel">`',
      'The Profile tab shows **This is your profile.**; the Settings tab shows **Change your settings here.**',
      'Profile is selected at the start',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <button>Profile</button>
      <button>Settings</button>
      <div className="tab-panel">This is your profile.</div>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [tab, setTab] = useState<'profile' | 'settings'>('profile');

  return (
    <div>
      <button onClick={() => setTab('profile')}>Profile</button>
      <button onClick={() => setTab('settings')}>Settings</button>
      <div className="tab-panel">
        {tab === 'profile' ? 'This is your profile.' : 'Change your settings here.'}
      </div>
    </div>
  );
}`,
    tests: [
      test('Shows the Profile tab at the start', `const v = await fresh();\nassertEqual(texts(v, '.tab-panel'), ['This is your profile.'], 'The tab panel');`),
      test('Settings shows the settings text', `const v = await fresh();\nawait click(button(v, 'Settings'));\nassertEqual(texts(v, '.tab-panel'), ['Change your settings here.'], 'The tab panel');`),
      test('Profile switches back', `const v = await fresh();\nawait click(button(v, 'Settings'));\nawait click(button(v, 'Profile'));\nassertEqual(texts(v, '.tab-panel'), ['This is your profile.'], 'The tab panel');`),
    ],
    hints: [
      'Store which tab is selected in state, for example as `\'profile\'` or `\'settings\'`.',
      'Each button sets that state to its own tab.',
      'Pick the panel text by comparing the state.',
    ],
  }),
  q({
    n: 42, title: 'Accordion', slug: 'accordion', topic: 'ui-features', minutes: 8,
    summary: 'Build a section that expands or collapses when its heading is clicked.',
    question: 'Build a section that expands or collapses when its heading is clicked.',
    details: [
      'Show a heading button reading **What is React?**, collapsed at the start',
      'Clicking it shows `<p className="answer">` reading **React is a JavaScript library for building user interfaces.**; clicking again hides it',
      'Give the button `aria-expanded` set to `true` or `false` so screen readers know its state',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <section>
      <h2>
        <button>What is React?</button>
      </h2>
    </section>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <section>
      <h2>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          What is React?
        </button>
      </h2>
      {open && <p className="answer">React is a JavaScript library for building user interfaces.</p>}
    </section>
  );
}`,
    tests: [
      test('Starts collapsed', `const v = await fresh();\nassertEqual(all(v, '.answer').length, 0, 'Answers shown at the start');\nassertEqual(button(v, 'What is React?').getAttribute('aria-expanded'), 'false', 'aria-expanded at the start');`),
      test('Clicking the heading shows the answer', `const v = await fresh();\nawait click(button(v, 'What is React?'));\nassertEqual(txt(one(v, '.answer', 'the answer')), 'React is a JavaScript library for building user interfaces.', 'The answer');\nassertEqual(button(v, 'What is React?').getAttribute('aria-expanded'), 'true', 'aria-expanded when open');`),
      test('Clicking again hides it', `const v = await fresh();\nawait click(button(v, 'What is React?'));\nawait click(button(v, 'What is React?'));\nassertEqual(all(v, '.answer').length, 0, 'Answers after collapsing');`),
    ],
    hints: [
      'One boolean in state: open or closed.',
      'React turns `aria-expanded={open}` into "true" or "false" on the button.',
      'Show the answer only when open, using `&&`.',
    ],
  }),
  q({
    n: 43, title: 'Simple modal', slug: 'simple-modal', topic: 'ui-features', minutes: 8,
    summary: 'Add a button that opens a modal and a close button that dismisses it.',
    question: 'Add a button that opens a modal and a close button that dismisses it.',
    details: [
      'Show an **Open modal** button',
      'Clicking it shows a `<div role="dialog">` containing a `<p>` **Thanks for visiting!** and a **Close** button',
      'Clicking **Close** removes the dialog',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <button>Open modal</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button onClick={() => setOpen(true)}>Open modal</button>
      {open && (
        <div role="dialog" aria-label="Welcome" style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(15, 23, 42, .5)' }}>
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: 10 }}>
            <p>Thanks for visiting!</p>
            <button onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}`,
    tests: [
      test('No dialog at the start', `const v = await fresh();\nassertEqual(all(v, '[role=dialog]').length, 0, 'Dialogs at the start');\nbutton(v, 'Open modal');`),
      test('Open modal shows the dialog', `const v = await fresh();\nawait click(button(v, 'Open modal'));\nconst d = one(v, '[role=dialog]', 'an element with role="dialog"');\nassert(txt(d).includes('Thanks for visiting!'), 'The dialog should say "Thanks for visiting!"');\nassert(hasButton(d, 'Close'), 'The dialog should have a Close button');`),
      test('Close removes the dialog', `const v = await fresh();\nawait click(button(v, 'Open modal'));\nawait click(button(one(v, '[role=dialog]', 'the dialog'), 'Close'));\nassertEqual(all(v, '[role=dialog]').length, 0, 'Dialogs after Close');`),
    ],
    hints: [
      'A modal is just an element shown when a boolean in state is true.',
      'The Open button sets it to true; the Close button sets it to false.',
      '`role="dialog"` tells assistive technology what the element is; styling makes it look like a modal.',
    ],
  }),
  q({
    n: 44, title: 'Star rating display', slug: 'star-rating', topic: 'ui-features', minutes: 8,
    summary: "Display a product's rating using filled and empty star symbols.",
    question: "Display a product's rating using filled and empty star symbols.",
    details: [
      'Write a `StarRating` component with a `rating` prop, a whole number from 0 to 5',
      'It renders a `<span className="stars">` with that many filled stars (★) followed by empty stars (☆), five in total: a rating of 3 shows **★★★☆☆**',
      'Give the span an `aria-label` such as **3 out of 5 stars**, so screen readers can read it',
      'In `App`, show a rating of 4',
    ],
    exports: ['StarRating'],
    starter: `export function StarRating({ rating }: { rating: number }) {
  return <span className="stars"></span>;
}

export default function App() {
  return <StarRating rating={4} />;
}`,
    solution: `export function StarRating({ rating }: { rating: number }) {
  const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
  return (
    <span className="stars" aria-label={rating + ' out of 5 stars'}>
      {stars}
    </span>
  );
}

export default function App() {
  return <StarRating rating={4} />;
}`,
    tests: [
      test('Shows filled then empty stars, five in total', `const C = component('StarRating');\nconst v = await render(h(C, { rating: 3 }));\nassertEqual(txt(one(v, '.stars', 'an element with the class "stars"')), '★★★☆☆', 'A rating of 3');`),
      test('Works for 0 and 5', `const C = component('StarRating');\nlet v = await render(h(C, { rating: 0 }));\nassertEqual(txt(one(v, '.stars', 'the stars')), '☆☆☆☆☆', 'A rating of 0');\nv = await render(h(C, { rating: 5 }));\nassertEqual(txt(one(v, '.stars')), '★★★★★', 'A rating of 5');`),
      test('Has a label for screen readers', `const C = component('StarRating');\nconst v = await render(h(C, { rating: 2 }));\nassertEqual(one(v, '.stars', 'the stars').getAttribute('aria-label'), '2 out of 5 stars', 'The aria-label');`),
      test('App shows a rating of 4', `const v = await fresh();\nassertEqual(txt(one(v, '.stars', 'the stars')), '★★★★☆', 'The stars');`),
    ],
    hints: [
      'Strings have a `repeat(n)` method: `\'ab\'.repeat(2)` is "abab".',
      'Empty stars: 5 minus the rating.',
      'Build the label from the number: `rating + \' out of 5 stars\'`.',
    ],
  }),
  q({
    n: 45, title: 'Responsive navigation toggle', slug: 'nav-toggle', topic: 'ui-features', minutes: 8,
    summary: 'Add a button that shows or hides a small navigation menu.',
    question: 'Add a button that shows or hides a small navigation menu.',
    details: [
      'Show a **Menu** button with `aria-expanded` (`false` at the start)',
      'Clicking it shows a `<nav>` with a list of three links: **Home**, **About**, **Contact** (use `href="#"`), and sets `aria-expanded` to `true`',
      'Clicking **Menu** again hides the navigation',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <header>
      <button>Menu</button>
    </header>
  );
}`,
    solution: `import { useState } from 'react';

const links = ['Home', 'About', 'Contact'];

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <header>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        Menu
      </button>
      {open && (
        <nav>
          <ul>
            {links.map(link => (
              <li key={link}>
                <a href="#">{link}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}`,
    tests: [
      test('The menu is closed at the start', `const v = await fresh();\nassertEqual(all(v, 'nav').length, 0, 'Navigation shown at the start');\nassertEqual(button(v, 'Menu').getAttribute('aria-expanded'), 'false', 'aria-expanded at the start');`),
      test('Menu opens the navigation with three links', `const v = await fresh();\nawait click(button(v, 'Menu'));\nassertEqual(texts(one(v, 'nav', 'a <nav>'), 'a'), ['Home', 'About', 'Contact'], 'The links');\nassertEqual(button(v, 'Menu').getAttribute('aria-expanded'), 'true', 'aria-expanded when open');`),
      test('Menu closes it again', `const v = await fresh();\nawait click(button(v, 'Menu'));\nawait click(button(v, 'Menu'));\nassertEqual(all(v, 'nav').length, 0, 'Navigation after closing');`),
    ],
    hints: [
      'Same pattern as the accordion: a boolean in state and `&&`.',
      'Build the three links from an array with `map`.',
      'On a real site, CSS would show the full menu on wide screens and this button only on small ones.',
    ],
  }),

  // ── Basic hooks ───────────────────────────────────────────────────────────
  q({
    n: 46, title: 'Update page title', slug: 'update-page-title', topic: 'hooks', minutes: 8,
    summary: 'Use useEffect to update the browser tab title when a counter changes.',
    question: 'Use useEffect to update the browser tab title when a counter changes.',
    details: [
      'Show a `<p>` reading **Count: 0** and an **Increase** button',
      'With `useEffect`, set `document.title` to **Count: 0**, and keep it in step with the count',
    ],
    starter: `import { useEffect, useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  // Update document.title here with useEffect

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increase</button>
    </div>
  );
}`,
    solution: `import { useEffect, useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    document.title = 'Count: ' + count;
  }, [count]);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increase</button>
    </div>
  );
}`,
    tests: [
      test('Sets the title when the page appears', `document.title = 'Test';\nconst v = await fresh();\nassertEqual(document.title, 'Count: 0', 'The page title');`),
      test('Updates the title when the count changes', `document.title = 'Test';\nconst v = await fresh();\nawait click(button(v, 'Increase'));\nawait click(button(v, 'Increase'));\nassertEqual(document.title, 'Count: 2', 'The page title after two clicks');\nassertEqual(${pText('Count')}, 'Count: 2', 'The paragraph');`),
    ],
    hints: [
      'An effect runs after React has updated the page; changing `document.title` is a side effect.',
      '`useEffect(() => { ... }, [count])` runs after the first render and whenever `count` changes.',
      'The preview\'s title isn\'t visible in a tab here, but the tests read it.',
    ],
  }),
  q({
    n: 47, title: 'Focus input on load', slug: 'focus-input-on-load', topic: 'hooks', minutes: 8,
    summary: 'Use useRef to focus a text input when the component first appears.',
    question: 'Use useRef to focus a text input when the component first appears.',
    details: [
      'Show a text `<input>` with the placeholder **Search**',
      'When the component first appears, put the cursor in it: use `useRef` to reach the input and focus it in an effect',
    ],
    starter: `import { useEffect, useRef } from 'react';

export default function App() {
  return <input placeholder="Search" />;
}`,
    solution: `import { useEffect, useRef } from 'react';

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return <input ref={inputRef} placeholder="Search" />;
}`,
    tests: [
      test('Shows the search input', `const v = await fresh();\nassertEqual(one(v, 'input', 'an <input>').getAttribute('placeholder'), 'Search', 'The placeholder');`),
      test('The input has focus when the component appears', `const real = HTMLElement.prototype.focus;\nconst focused = [];\nHTMLElement.prototype.focus = function (opts) { focused.push(this); return real.call(this, opts); };\nlet v;\ntry { v = await fresh(); } finally { HTMLElement.prototype.focus = real; }\nassert(focused.includes(one(v, 'input', 'an <input>')), 'The input should get focus straight after the component appears');`),
    ],
    hints: [
      '`useRef<HTMLInputElement>(null)` creates a box whose `.current` React fills with the element you pass it to via `ref={...}`. It starts as `null`, so call `inputRef.current?.focus()`.',
      'The element exists only after the first render, so focus it inside `useEffect`.',
      'An empty dependency array `[]` runs the effect once, when the component appears.',
    ],
  }),
  q({
    n: 48, title: 'Track window width', slug: 'track-window-width', topic: 'hooks',
    summary: 'Use useEffect to display the current browser window width and update it when resized.',
    question: 'Use useEffect to display the current browser window width and update it when resized.',
    details: [
      'Show a `<p>` reading **Window width: 1024px** with the current `window.innerWidth`',
      'Listen for the window\'s `resize` event in an effect and update the number',
      'Remove the listener when the component goes away (return a cleanup function from the effect)',
    ],
    starter: `import { useEffect, useState } from 'react';

export default function App() {
  return <p>Window width: 0px</p>;
}`,
    solution: `import { useEffect, useState } from 'react';

export default function App() {
  const [width, setWidth] = useState(window.innerWidth);

  useEffect(() => {
    function handleResize() {
      setWidth(window.innerWidth);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return <p>Window width: {width}px</p>;
}`,
    tests: [
      test('Shows the current window width', `const v = await fresh();\nassertEqual(${pText('Window width')}, 'Window width: ' + window.innerWidth + 'px', 'The width');`),
      test('Updates when the window is resized', `const v = await fresh();\nconst saved = Object.getOwnPropertyDescriptor(window, 'innerWidth');\ntry {\n  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => 640 });\n  window.dispatchEvent(new Event('resize'));\n  await tick();\n  assertEqual(${pText('Window width')}, 'Window width: 640px', 'After resizing to 640px');\n} finally {\n  if (saved) Object.defineProperty(window, 'innerWidth', saved); else delete window.innerWidth;\n}`),
      test('Stops listening when the component goes away', `const v = await fresh();\nconst real = window.removeEventListener;\nlet removed = false;\nwindow.removeEventListener = function (type, fn, opts) { if (type === 'resize') removed = true; return real.call(this, type, fn, opts); };\ntry { unmount(); } finally { window.removeEventListener = real; }\nassert(removed, 'The resize listener should be removed when the component is removed from the page');`),
    ],
    hints: [
      'Start the state at `window.innerWidth`.',
      'Inside `useEffect`, add a listener with `window.addEventListener(\'resize\', handler)`; the handler sets the state.',
      'Return a function from the effect that removes the same handler: React calls it when the component goes away.',
    ],
  }),
  q({
    n: 49, title: 'Simple timer', slug: 'simple-timer', topic: 'hooks',
    summary: 'Create a timer that increases once per second and stops when a button is clicked.',
    question: 'Create a timer that increases once per second and stops when a button is clicked.',
    details: [
      'Show a `<p>` reading **Seconds: 0** that goes up by one every second, using `setInterval` in an effect',
      'A **Stop** button stops the timer',
      'Clear the interval when the component goes away, too',
    ],
    starter: `import { useEffect, useState } from 'react';

export default function App() {
  return (
    <div>
      <p>Seconds: 0</p>
      <button>Stop</button>
    </div>
  );
}`,
    solution: `import { useEffect, useState } from 'react';

export default function App() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  return (
    <div>
      <p>Seconds: {seconds}</p>
      <button onClick={() => setRunning(false)}>Stop</button>
    </div>
  );
}`,
    tests: [
      test('Starts at "Seconds: 0"', `const v = await fresh();\nassertEqual(${pText('Seconds')}, 'Seconds: 0', 'The timer');`),
      test('Counts up every second and stops on Stop', `const v = await fresh();\nawait tick(1150);\nassertEqual(${pText('Seconds')}, 'Seconds: 1', 'After about one second');\nawait click(button(v, 'Stop'));\nawait tick(1100);\nassertEqual(${pText('Seconds')}, 'Seconds: 1', 'One second after Stop');`),
      test('Clears the timer when the component goes away', `const v = await fresh();\nconst real = window.clearInterval;\nlet cleared = false;\nwindow.clearInterval = function (id) { cleared = true; return real.call(window, id); };\ntry { unmount(); } finally { window.clearInterval = real; }\nassert(cleared, 'The interval should be cleared when the component is removed from the page');`),
    ],
    hints: [
      'Start the interval inside `useEffect` and return a cleanup that calls `clearInterval`.',
      'Inside the interval use the function form of the setter, `setSeconds(s => s + 1)`, so it always adds to the latest value.',
      'Keep "running" in state; make the effect depend on it and do nothing when it is false.',
    ],
  }),
  q({
    n: 50, title: 'Fetch and display users', slug: 'fetch-users', topic: 'hooks', minutes: 15,
    summary: 'Fetch a small list of users from a public API, show their names, and display a loading message.',
    question: 'Fetch a small list of users from a public API, show their names, and display a loading message while the request is in progress.',
    details: [
      'When the component appears, fetch `https://jsonplaceholder.typicode.com/users` (a free test API that returns a list of users)',
      'While waiting, show a `<p>` reading **Loading users...**',
      'When the data arrives, hide the loading message and show each user\'s `name` in a `<ul>`, in the order received',
    ],
    starter: `import { useEffect, useState } from 'react';

export default function App() {
  return <p>Loading users...</p>;
}`,
    solution: `import { useEffect, useState } from 'react';

type User = {
  id: number;
  name: string;
};

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('https://jsonplaceholder.typicode.com/users')
      .then(response => response.json())
      .then((data: User[]) => {
        setUsers(data);
        setLoading(false);
      });
  }, []);

  if (loading) return <p>Loading users...</p>;

  return (
    <ul>
      {users.map(user => (
        <li key={user.id}>{user.name}</li>
      ))}
    </ul>
  );
}`,
    tests: [
      test('Asks the users API for the data', `const real = window.fetch;\nlet url = '';\nwindow.fetch = u => { url = String(u); return new Promise(() => {}); };\ntry { await fresh(); } finally { window.fetch = real; }\nassert(url.includes('jsonplaceholder.typicode.com/users'), 'The component should fetch the users URL when it appears');`),
      test('Shows a loading message while waiting', `const real = window.fetch;\nwindow.fetch = () => new Promise(() => {});\nlet v;\ntry { v = await fresh(); } finally { window.fetch = real; }\nassert(texts(v, 'p').includes('Loading users...'), 'The page should say "Loading users..." while waiting');`),
      test('Shows the names when they arrive, without the loading message', `const users = [{ id: 1, name: 'Leanne Graham' }, { id: 2, name: 'Ervin Howell' }];\nconst real = window.fetch;\nwindow.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(users) });\nlet v;\ntry { v = await fresh(); await tick(20); } finally { window.fetch = real; }\nassertEqual(texts(v, 'ul li'), ['Leanne Graham', 'Ervin Howell'], 'The names');\nassert(!txt(v).includes('Loading'), 'The loading message should be gone');`),
    ],
    hints: [
      'Fetch inside `useEffect(..., [])` so it runs once, when the component appears.',
      '`fetch(url)` returns a promise; `.then(response => response.json())` turns the response into data.',
      'Keep two pieces of state: the users and whether you are still loading.',
    ],
  }),
];
