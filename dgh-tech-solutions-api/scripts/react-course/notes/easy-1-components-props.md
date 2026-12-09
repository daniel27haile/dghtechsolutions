## Level overview

Welcome to the Easy level. By the end of it you will build small, working interfaces with React: components that show data, buttons that respond to clicks, lists, forms, and a few effects that talk to the browser.

React is a JavaScript library for building user interfaces. Instead of changing the page by hand ("find this element, change its text"), you describe what the page should look like for the current data, and React updates the page for you whenever that data changes.

You should already know basic JavaScript: variables, functions, arrays, objects and `if`. Every question is written in **TypeScript**: JavaScript plus types that say what each value is (a `string`, a `number`, a list of tasks…). Everything about React and the types it needs is explained here before the questions use it.

The questions run in your browser. Each one has an editor with **App.tsx**, a **styles.css** file and a live preview. **Run** shows your component; **Run tests** checks it.

## What you will learn

- What a component is, and how JSX describes what it shows
- How to pass data into a component with props, and how to make props optional or give them defaults
- How to describe props with TypeScript types
- How to make a component reusable, and how `children` lets it wrap other content
- How state (`useState`) makes a component remember values and react to clicks and typing
- How to show lists with `map`, and how to show or hide things with conditions
- How controlled form inputs work, and how to handle a form submit
- How `useEffect` and `useRef` let a component work with the browser: the page title, focus, window size, timers and fetching data

## Detailed lesson notes: components, JSX and props

### Components

A React component is a JavaScript function whose name starts with a capital letter and which returns what should appear on the page:

```tsx
export default function App() {
  return <h1>Hello!</h1>;
}
```

In these questions, `App` is the component the preview shows. Keep `export default function App()` in every question.

### JSX

The HTML-like code inside `return` is **JSX**. It looks like HTML, with a few differences:

- `class` is written `className`: `<div className="card">`.
- Every tag must be closed: `<img />`, `<input />`, `<br />`.
- A component returns **one** outer element. Wrap several elements in a `<div>`, or in an empty fragment `<>...</>`.
- Curly braces put JavaScript inside JSX: `<p>{2 + 2}</p>` shows 4, and `<h2>{user.name}</h2>` shows the name.

Wrap a multi-line return in parentheses so JavaScript reads it as one value:

```tsx
export default function App() {
  const name = 'Maya';
  return (
    <div className="card">
      <h2>{name}</h2>
      <p>Frontend Developer</p>
    </div>
  );
}
```

### Props: passing data into a component

A component becomes reusable when the data it shows comes from outside. You pass that data as **props**, written like HTML attributes:

```tsx
function Greeting({ name }: { name: string }) {
  return <p>Hello, {name}!</p>;
}

export default function App() {
  return (
    <div>
      <Greeting name="Ana" />
      <Greeting name="Ben" />
    </div>
  );
}
```

React collects the attributes into one object and passes it as the function's first argument. `function Greeting({ name }: { name: string })` unpacks the `name` field from that object straight away; the part after the colon is its type, which says `name` is text.

- Text props use quotes: `name="Ana"`.
- Any other value uses braces: `price={24.5}`, `inStock={false}`, `items={['a', 'b']}`, `user={user}`.
- Props are read-only. A component shows its props; it never changes them.

When a question asks you to export a component, write `export function Button(...)` (as well as the default `App`): the tests then load that component and try it with their own props.

### Inline styles

The `style` prop takes an object, with CSS property names in camelCase:

```tsx
<span style={{ backgroundColor: 'green', fontWeight: 600 }}>New</span>
```

The outer braces mean "JavaScript here"; the inner braces are the object.

### Showing something only sometimes

Three common patterns:

```tsx
// 1. && : show it or nothing
{subtitle && <p className="subtitle">{subtitle}</p>}

// 2. ternary: one thing or another
<span>{inStock ? 'In stock' : 'Out of stock'}</span>

// 3. early return: a different result for the whole component
if (items.length === 0) {
  return <p>No items yet</p>;
}
```

Careful with `&&` and numbers: `{count && <p>...</p>}` shows a `0` on the page when `count` is 0. Compare explicitly instead: `{count > 0 && ...}`.

### Default values and optional props

Give a prop a default value where you unpack it:

```tsx
function Button({ label = 'Click me' }: { label?: string }) {
  return <button>{label}</button>;
}

<Button />                {/* Click me */}
<Button label="Save" />   {/* Save */}
```

The default applies only when the prop is missing. The `?` in the type says the prop may be left out.

### children

Whatever you put between a component's opening and closing tags arrives as a special prop called `children`:

```tsx
import type { ReactNode } from 'react';

function Card({ children }: { children: ReactNode }) {
  return <div className="card">{children}</div>;
}

<Card>
  <h2>Welcome</h2>
  <p>Glad to have you here.</p>
</Card>
```

This is how layout components such as cards, panels and modals wrap any content. `ReactNode` is the type for "anything React can show".

## Props with TypeScript

Every question uses **App.tsx**. Types describe what each prop must be, so whoever uses a component knows what to pass it. Questions 9 to 14 practise this in particular.

```tsx
type User = {
  name: string;
  email: string;
  age: number;
};

function UserCard({ user }: { user: User }) {
  return <h2>{user.name}</h2>;
}
```

- `string`, `number` and `boolean` are the basic types; `string[]` is an array of strings.
- A `?` makes a property optional: `subtitle?: string`. Inside the component it may be `undefined`.
- Name the props type when it has several fields: `type TitleProps = { title: string; subtitle?: string };` then `function Title({ title, subtitle }: TitleProps)`.
- For `children`, import the type from React: `import type { ReactNode } from 'react';` and write `{ children }: { children: ReactNode }`.

Types disappear when the code runs, and this editor does not check them for you: the tests check what the component shows. Write them anyway; they are how real React projects are written.

## Common mistakes

- Writing `class` instead of `className`.
- Returning two elements side by side without a wrapper.
- Passing a number or boolean in quotes: `price="24.5"` is text, and `inStock="false"` is a non-empty string, which counts as true.
- Starting a component name with a lowercase letter: React treats `<button>` as HTML and `<Button>` as your component.
- Changing a prop inside a component. Props flow down from the parent and are read-only.
- Leaving props without a type. Give every component's props a type, even a short inline one: `{ label }: { label: string }`.
