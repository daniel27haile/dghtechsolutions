## Detailed lesson notes: state, events, lists and forms

This note continues from the previous one.

### State: values a component remembers

A normal variable inside a component starts again from scratch on every render, so it can't remember a click. **State** can:

```tsx
import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increase</button>
    </div>
  );
}
```

- `useState(0)` creates a piece of state starting at 0. It returns two things: the current value and a function that changes it.
- Calling the setter tells React "the data changed". React runs the component again with the new value and updates the page.
- Never change state by assigning to it (`count = 5`) or by changing arrays and objects in place. Always call the setter with a new value.
- Call hooks such as `useState` at the top of the component, not inside `if`, loops or handlers.

State can hold any value: a number, text (`useState('Available')`), a boolean (`useState(false)`), an array or an object.

TypeScript works out the type from the starting value: `useState(0)` holds a number. When the starting value doesn't say enough, give the type in angle brackets:

```tsx
const [items, setItems] = useState<string[]>([]);                // an empty array: of what?
const [status, setStatus] = useState<'Available' | 'Away'>('Available'); // only these two values
```

```figure react-render-cycle
```

### Events

Pass a function to an event prop. React calls it when the event happens:

```tsx
<button onClick={() => setLiked(!liked)}>{liked ? 'Liked' : 'Like'}</button>
```

Pass the function itself; don't call it. `onClick={handleClick}` is right. `onClick={handleClick()}` runs immediately on every render.

For longer handlers, write a named function inside the component:

```tsx
function toggle() {
  setStatus(status === 'Available' ? 'Away' : 'Available');
}

<button onClick={toggle}>Toggle status</button>
```

When the next value depends on the previous one, you can also pass a function to the setter: `setSeconds(s => s + 1)`. React gives it the latest value. This matters inside timers and other callbacks that run later.

### Booleans for show / hide, tabs, modals and menus

Many small UI features are one boolean in state:

```tsx
const [open, setOpen] = useState(false);

<button aria-expanded={open} onClick={() => setOpen(!open)}>What is React?</button>
{open && <p>React is a JavaScript library for building user interfaces.</p>}
```

An accordion, a modal, a password "Show" button and a mobile menu all follow this pattern. A tab switcher stores which tab is selected instead (`useState<'profile' | 'settings'>('profile')`). `aria-expanded` and `role="dialog"` tell screen readers what is going on.

### Lists

Turn an array into elements with `map`:

```tsx
const groceries: string[] = ['Eggs', 'Milk', 'Bread'];

<ul>
  {groceries.map(item => (
    <li key={item}>{item}</li>
  ))}
</ul>
```

- Each item needs a `key` that is unique among its siblings. React uses it to track items between renders. Use an `id` when the data has one (`key={task.id}`), or the text when it is unique.
- `<ul>` is a bulleted list, `<ol>` a numbered list. The browser adds the numbers.
- For a list of objects, describe one item with a type: `type Task = { id: number; title: string; done: boolean };` then `const tasks: Task[] = [...]`.
- Prepare the array before `map`: `items.slice(0, 5)` keeps the first five, and `items.filter(...)` keeps the ones that pass a test.

### Changing lists in state

Make a **new** array; never `push` or `splice` the one in state:

```tsx
const [items, setItems] = useState<string[]>(['Apples', 'Bread']);

// add
setItems([...items, 'Milk']);

// remove one
setItems(items.filter(item => item !== 'Bread'));
```

`[...items, 'Milk']` copies every item into a new array and adds one at the end.

```figure react-immutable
```

### Derived values: compute, don't store

If a value can be worked out from state, work it out during render instead of keeping a second copy in state:

```tsx
const [query, setQuery] = useState('');
const visible = names.filter(name => name.toLowerCase().includes(query.toLowerCase()));
```

The character counter is the same idea: keep the text in state and show `text.length`.

### Controlled inputs

A **controlled** input gets its value from state and reports every change:

```tsx
const [name, setName] = useState('');

<input value={name} onChange={e => setName(e.target.value)} />
```

- `e.target` is the input; `e.target.value` is its new text. Written inline like this, TypeScript knows `e`'s type without you writing it. React's `onChange` fires on every keystroke.
- Because the box always shows the state, setting the state from code (for example `setName('')` in a Clear button) changes what the box shows.
- A `<textarea>` and a `<select>` work the same way, with `value` and `onChange`.
- A checkbox uses `checked={...}` and `e.target.checked` (true or false).

### Forms and submit

Handle the form's `onSubmit`, not the button's `onClick`, so pressing Enter works too:

```tsx
import type { FormEvent } from 'react';

function handleSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if (name.trim() === '') {
    setError('Please enter your name.');
    return;
  }
  setError('');
  setSubmitted(name);
}

<form onSubmit={handleSubmit}>
  <input value={name} onChange={e => setName(e.target.value)} />
  <button type="submit">Submit</button>
  {error && <p className="error">{error}</p>}
</form>
```

- `FormEvent<HTMLFormElement>` is the type of a form's submit event. A handler written as a separate function needs its parameter typed; an inline arrow such as `e => setName(e.target.value)` doesn't.
- By default a browser submits a form by reloading the page. `event.preventDefault()` stops that so React stays in charge.
- A button inside a form submits it unless you give it `type="button"`. Use that for buttons such as **Clear**.
- `trim()` removes spaces from both ends, so "   " counts as empty.
- Show "what was submitted" from its own state, separate from what is being typed.

## Common mistakes

- Using a normal variable instead of state, then wondering why the page doesn't update.
- Writing `onClick={setCount(count + 1)}` (this calls the setter during render) instead of `onClick={() => setCount(count + 1)}`.
- Pushing into a state array instead of creating a new one.
- An input with `value` but no `onChange`: it becomes read-only.
- Forgetting `event.preventDefault()`, so the page reloads on submit.
