/**
 * Easy level, questions 1–25: components and JSX, props and TypeScript, state and events.
 */
import { question } from './build';
import { test } from './tests';
import type { ReactExercise } from './types';

const q = (s: Parameters<typeof question>[1]) => question('Beginner', s);

/** Test code: the text of the first <p> that starts with `prefix`. */
const pText = (prefix: string) => `(all(v, 'p').map(txt).find(t => t.startsWith('${prefix}')) || '(no paragraph starting with "${prefix}")')`;

export const easyPart1: ReactExercise[] = [
  // ── Components and JSX ────────────────────────────────────────────────────
  q({
    n: 1, title: 'Hello message', slug: 'hello-message', topic: 'components', minutes: 5,
    summary: 'Create a component that displays "Hello, React!".',
    question: 'Create a component that displays "Hello, React!".',
    details: ['Show the text in an `<h1>` heading: **Hello, React!**'],
    starter: `export default function App() {
  // Return an <h1> heading that says: Hello, React!
  return <div></div>;
}`,
    solution: `export default function App() {
  return <h1>Hello, React!</h1>;
}`,
    tests: [
      test('Shows an <h1> heading', `const v = await fresh();\none(v, 'h1', 'an <h1> heading');`),
      test('The heading reads "Hello, React!"', `const v = await fresh();\nassertEqual(txt(one(v, 'h1', 'an <h1> heading')), 'Hello, React!', 'The heading text');`),
    ],
    hints: [
      'A component is a function that returns JSX, which looks like HTML.',
      'Replace the empty `<div></div>` with the heading element.',
      'Check the spelling, the comma and the exclamation mark.',
    ],
  }),
  q({
    n: 2, title: 'Profile card', slug: 'profile-card', topic: 'components',
    summary: "Show a person's name, job title, and location in a simple card.",
    question: "Show a person's name, job title, and location in a simple card.",
    details: [
      'Wrap the card in a `<div>` with the class `card` (in JSX: `className="card"`)',
      'Inside it, an `<h2>` with the name **Maya Chen**',
      'Then a `<p>` with the job title **Frontend Developer**',
      'And a `<p>` with the location **Toronto, Canada**',
    ],
    starter: `export default function App() {
  // Build the profile card here
  return <div></div>;
}`,
    solution: `export default function App() {
  return (
    <div className="card">
      <h2>Maya Chen</h2>
      <p>Frontend Developer</p>
      <p>Toronto, Canada</p>
    </div>
  );
}`,
    tests: [
      test('Shows a card', `const v = await fresh();\none(v, '.card', 'an element with the class "card"');`),
      test('The card shows the name in a heading', `const v = await fresh();\nassertEqual(txt(one(v, '.card h2', 'an <h2> inside the card')), 'Maya Chen', 'The card heading');`),
      test('The card shows the job title and location', `const v = await fresh();\nconst ps = texts(v, '.card p');\nassert(ps.includes('Frontend Developer'), 'The card should have a paragraph with the job title');\nassert(ps.includes('Toronto, Canada'), 'The card should have a paragraph with the location');`),
    ],
    hints: [
      'In JSX the HTML `class` attribute is written `className`.',
      'A component must return one outer element; put the heading and paragraphs inside the card `<div>`.',
      'Each piece of information goes in its own element: one `<h2>` and two `<p>`.',
    ],
  }),
  q({
    n: 3, title: 'Reusable button', slug: 'reusable-button', topic: 'components',
    summary: 'Create a button component that accepts its label as a prop.',
    question: 'Create a button component that accepts its label as a prop.',
    details: [
      'Write a `Button` component with a `label` prop. It renders a `<button>` showing the label',
      'In `App`, use it twice: one button labelled **Save** and one labelled **Cancel**, in that order',
    ],
    exports: ['Button'],
    starter: `type ButtonProps = {
  // label: the text on the button
};

// A Button component that shows the label it is given
export function Button(props: ButtonProps) {
  return <button>Button</button>;
}

export default function App() {
  return (
    <div>
      {/* Show a Save button and a Cancel button, using Button */}
    </div>
  );
}`,
    solution: `type ButtonProps = {
  label: string;
};

export function Button({ label }: ButtonProps) {
  return <button>{label}</button>;
}

export default function App() {
  return (
    <div>
      <Button label="Save" />
      <Button label="Cancel" />
    </div>
  );
}`,
    tests: [
      test('Button shows the label it is given', `const Button = component('Button');\nconst v = await render(h(Button, { label: 'Delete' }));\nassertEqual(texts(v, 'button'), ['Delete'], 'Button with label "Delete" should show');`),
      test('Button works with any label', `const Button = component('Button');\nconst v = await render(h(Button, { label: 'Send message' }));\nassertEqual(texts(v, 'button'), ['Send message'], 'Button with label "Send message" should show');`),
      test('App shows a Save button and a Cancel button', `const v = await fresh();\nassertEqual(texts(v, 'button'), ['Save', 'Cancel'], 'The buttons on the page');`),
    ],
    hints: [
      'Describe the prop in the type: `label: string;`.',
      'Props arrive as the first argument; unpack the prop straight away: `function Button({ label }: ButtonProps)`.',
      'Put a JavaScript value inside JSX with curly braces, and pass a prop like an HTML attribute: `<Button label="Save" />`.',
    ],
  }),
  q({
    n: 4, title: 'Page header', slug: 'page-header', topic: 'components',
    summary: 'Build a header component with a title and a short description.',
    question: 'Build a header component with a title and a short description.',
    details: [
      'Write a `PageHeader` component with two props: `title` and `description`',
      'It renders a `<header>` containing an `<h1>` with the title and a `<p>` with the description',
      'In `App`, show `PageHeader` with the title **Hands-on React** and the description **Small exercises to practise the basics.**',
    ],
    exports: ['PageHeader'],
    starter: `type PageHeaderProps = {
  // title and description: both text
};

export function PageHeader(props: PageHeaderProps) {
  // Return a <header> with the title in an <h1> and the description in a <p>
  return <header></header>;
}

export default function App() {
  return <div>{/* Use PageHeader here */}</div>;
}`,
    solution: `type PageHeaderProps = {
  title: string;
  description: string;
};

export function PageHeader({ title, description }: PageHeaderProps) {
  return (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

export default function App() {
  return (
    <div>
      <PageHeader title="Hands-on React" description="Small exercises to practise the basics." />
    </div>
  );
}`,
    tests: [
      test('PageHeader shows its title in an <h1>', `const C = component('PageHeader');\nconst v = await render(h(C, { title: 'Pricing', description: 'Simple plans for every team.' }));\nassertEqual(txt(one(v, 'header h1', 'an <h1> inside a <header>')), 'Pricing', 'The heading');`),
      test('PageHeader shows its description in a paragraph', `const C = component('PageHeader');\nconst v = await render(h(C, { title: 'Pricing', description: 'Simple plans for every team.' }));\nassertEqual(txt(one(v, 'header p', 'a <p> inside the <header>')), 'Simple plans for every team.', 'The description');`),
      test('App shows the Hands-on React header', `const v = await fresh();\nassertEqual(txt(one(v, 'header h1', 'a header heading')), 'Hands-on React', 'The heading');\nassertEqual(txt(one(v, 'header p', 'a header paragraph')), 'Small exercises to practise the basics.', 'The description');`),
    ],
    hints: [
      'Give both props the type `string`, then unpack them: `function PageHeader({ title, description }: PageHeaderProps)`.',
      '`<header>` is an ordinary HTML element; you can use it in JSX like `<div>`.',
      'Pass two props at once: `<PageHeader title="..." description="..." />`.',
    ],
  }),
  q({
    n: 5, title: 'Product card', slug: 'product-card', topic: 'components',
    summary: 'Display a product name, price, and description.',
    question: 'Display a product name, price, and description.',
    details: [
      'Write a `ProductCard` component with the props `name`, `price` (a number) and `description`',
      'It renders a `<div className="card">` with an `<h2>` for the name, a `<p className="price">` for the price and a `<p>` for the description',
      'Show the price with a dollar sign and two decimals: a price of `24.5` shows as **$24.50**',
      'In `App`, show a **Desk lamp** costing `24.5` described as **A warm LED lamp for late-night coding.**',
    ],
    exports: ['ProductCard'],
    starter: `type ProductCardProps = {
  // name and description are text; price is a number
};

export function ProductCard(props: ProductCardProps) {
  return <div className="card"></div>;
}

export default function App() {
  return <div>{/* Use ProductCard here */}</div>;
}`,
    solution: `type ProductCardProps = {
  name: string;
  price: number;
  description: string;
};

export function ProductCard({ name, price, description }: ProductCardProps) {
  return (
    <div className="card">
      <h2>{name}</h2>
      <p className="price">\${price.toFixed(2)}</p>
      <p>{description}</p>
    </div>
  );
}

export default function App() {
  return (
    <div>
      <ProductCard name="Desk lamp" price={24.5} description="A warm LED lamp for late-night coding." />
    </div>
  );
}`,
    tests: [
      test('ProductCard shows the name and description', `const C = component('ProductCard');\nconst v = await render(h(C, { name: 'Notebook', price: 4, description: 'A5, dotted pages.' }));\nassertEqual(txt(one(v, '.card h2', 'an <h2> inside the card')), 'Notebook', 'The product name');\nassert(texts(v, '.card p').includes('A5, dotted pages.'), 'The card should have a paragraph with the description');`),
      test('ProductCard shows the price with a dollar sign and two decimals', `const C = component('ProductCard');\nlet v = await render(h(C, { name: 'Notebook', price: 4, description: 'A5, dotted pages.' }));\nassertEqual(txt(one(v, '.price', 'an element with the class "price"')), '$4.00', 'A price of 4');\nv = await render(h(C, { name: 'Lamp', price: 24.5, description: 'Bright.' }));\nassertEqual(txt(one(v, '.price')), '$24.50', 'A price of 24.5');`),
      test('App shows the desk lamp', `const v = await fresh();\nassertEqual(txt(one(v, '.card h2', 'a product card')), 'Desk lamp', 'The product name');\nassertEqual(txt(one(v, '.price', 'the price')), '$24.50', 'The price');`),
    ],
    hints: [
      'Pass a number prop with curly braces: `price={24.5}`. With quotes it would be text.',
      'Numbers have a method that formats them with a fixed number of decimals.',
      'Text and a JavaScript value can sit side by side in JSX: `<p>$' + '{...}</p>` shows a dollar sign followed by the value.',
    ],
  }),
  q({
    n: 6, title: 'Greeting by time', slug: 'greeting-by-time', topic: 'components',
    summary: 'Display "Good morning", "Good afternoon" or "Good evening" based on a variable.',
    question: 'Display "Good morning," "Good afternoon," or "Good evening" based on a variable.',
    details: [
      'Write a function `getGreeting(hour: number): string` that takes an hour from 0 to 23 and returns the greeting text',
      'Hours 0–11 → **Good morning**; 12–17 → **Good afternoon**; 18–23 → **Good evening**',
      'In `App`, store the current hour in a variable (`new Date().getHours()`) and show `getGreeting(hour)` in an `<h1>`',
    ],
    exportsNote: 'Export `getGreeting` as well (`export function getGreeting(hour: number): string`): the tests call it with different hours.',
    starter: `export function getGreeting(hour: number): string {
  // Return "Good morning", "Good afternoon" or "Good evening"
  return '';
}

export default function App() {
  const hour = new Date().getHours();
  return <h1>{/* show the greeting */}</h1>;
}`,
    solution: `export function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function App() {
  const hour = new Date().getHours();
  return <h1>{getGreeting(hour)}</h1>;
}`,
    tests: [
      test('Morning hours (0 to 11) say "Good morning"', `const g = appModule().getGreeting;\nassert(typeof g === 'function', 'Export a function named getGreeting');\nfor (const hr of [0, 9, 11]) assertEqual(g(hr), 'Good morning', 'getGreeting(' + hr + ')');`),
      test('Afternoon hours (12 to 17) say "Good afternoon"', `const g = appModule().getGreeting;\nassert(typeof g === 'function', 'Export a function named getGreeting');\nfor (const hr of [12, 15, 17]) assertEqual(g(hr), 'Good afternoon', 'getGreeting(' + hr + ')');`),
      test('Evening hours (18 to 23) say "Good evening"', `const g = appModule().getGreeting;\nassert(typeof g === 'function', 'Export a function named getGreeting');\nfor (const hr of [18, 21, 23]) assertEqual(g(hr), 'Good evening', 'getGreeting(' + hr + ')');`),
      test("App shows the greeting for the current hour", `const v = await fresh();\nconst expected = appModule().getGreeting(new Date().getHours());\nassertEqual(txt(one(v, 'h1', 'an <h1> heading')), expected, 'The heading');`),
    ],
    hints: [
      'Use `if` statements and return early: the first condition that matches wins.',
      'Check the boundaries: 12 is afternoon and 18 is evening.',
      'In JSX, call the function inside curly braces: `<h1>{getGreeting(hour)}</h1>`.',
    ],
  }),
  q({
    n: 7, title: 'User initials', slug: 'user-initials', topic: 'components',
    summary: "Show a user's initials based on their first and last name.",
    question: "Show a user's initials based on their first and last name.",
    details: [
      'Write a `UserInitials` component with the props `firstName` and `lastName`',
      'It renders a `<span className="initials">` with the first letter of each name, in capitals: `ada` and `lovelace` → **AL**',
      'In `App`, show the initials of **Ada Lovelace**',
    ],
    exports: ['UserInitials'],
    starter: `type UserInitialsProps = {
  firstName: string;
  lastName: string;
};

export function UserInitials(props: UserInitialsProps) {
  return <span className="initials"></span>;
}

export default function App() {
  return <div>{/* Show Ada Lovelace's initials */}</div>;
}`,
    solution: `type UserInitialsProps = {
  firstName: string;
  lastName: string;
};

export function UserInitials({ firstName, lastName }: UserInitialsProps) {
  const initials = (firstName[0] + lastName[0]).toUpperCase();
  return <span className="initials">{initials}</span>;
}

export default function App() {
  return (
    <div>
      <UserInitials firstName="Ada" lastName="Lovelace" />
    </div>
  );
}`,
    tests: [
      test('Shows the first letter of each name', `const C = component('UserInitials');\nconst v = await render(h(C, { firstName: 'Grace', lastName: 'Hopper' }));\nassertEqual(txt(one(v, '.initials', 'an element with the class "initials"')), 'GH', 'Initials for Grace Hopper');`),
      test('Initials are always capital letters', `const C = component('UserInitials');\nconst v = await render(h(C, { firstName: 'linus', lastName: 'torvalds' }));\nassertEqual(txt(one(v, '.initials')), 'LT', 'Initials for linus torvalds');`),
      test("App shows Ada Lovelace's initials", `const v = await fresh();\nassertEqual(txt(one(v, '.initials', 'the initials')), 'AL', 'The initials');`),
    ],
    hints: [
      'A string is like a list of characters: `name[0]` is its first character.',
      'Join the two letters with `+`, then make them capitals with a string method.',
      'Work the value out in a variable above the `return`, then show it with curly braces.',
    ],
  }),
  q({
    n: 8, title: 'Reusable badge', slug: 'reusable-badge', topic: 'components',
    summary: 'Create a badge component that accepts text and a color.',
    question: 'Create a badge component that accepts text and a color.',
    details: [
      'Write a `Badge` component with the props `text` and `color`',
      'It renders a `<span className="badge">` showing the text, with its background colour set to `color` using the `style` prop',
      'In `App`, show two badges: **New** in `green` and **Sale** in `crimson`',
    ],
    exports: ['Badge'],
    starter: `type BadgeProps = {
  // text and color: both text
};

export function Badge(props: BadgeProps) {
  return <span className="badge"></span>;
}

export default function App() {
  return <div>{/* Show a green "New" badge and a crimson "Sale" badge */}</div>;
}`,
    solution: `type BadgeProps = {
  text: string;
  color: string;
};

export function Badge({ text, color }: BadgeProps) {
  return (
    <span className="badge" style={{ backgroundColor: color }}>
      {text}
    </span>
  );
}

export default function App() {
  return (
    <div>
      <Badge text="New" color="green" />
      <Badge text="Sale" color="crimson" />
    </div>
  );
}`,
    tests: [
      test('Badge shows its text', `const C = component('Badge');\nconst v = await render(h(C, { text: 'Beta', color: 'purple' }));\nassertEqual(txt(one(v, '.badge', 'an element with the class "badge"')), 'Beta', 'The badge text');`),
      test('Badge uses its color as the background', `const C = component('Badge');\nconst v = await render(h(C, { text: 'Beta', color: 'purple' }));\nassertEqual(one(v, '.badge').style.backgroundColor, 'purple', 'The badge background colour');`),
      test('App shows a green New badge and a crimson Sale badge', `const v = await fresh();\nconst badges = all(v, '.badge');\nassertEqual(badges.map(txt), ['New', 'Sale'], 'The badges');\nassertEqual(badges.map(b => b.style.backgroundColor), ['green', 'crimson'], 'The badge colours');`),
    ],
    hints: [
      'In JSX, `style` takes an object, not a string.',
      'CSS property names become camelCase in that object: `background-color` is `backgroundColor`.',
      'That gives two pairs of braces: the outer pair for "JavaScript here", the inner pair for the object.',
    ],
  }),

  // ── Props and TypeScript ──────────────────────────────────────────────────
  q({
    n: 9, title: 'Typed user card', slug: 'typed-user-card', topic: 'props-typescript',
    summary: 'Define a TypeScript type for a user and pass user data to a card component.',
    question: 'Define a TypeScript type for a user and pass user data to a card component.',
    details: [
      'Define a `User` type with `name` (string), `email` (string) and `age` (number)',
      'Write a `UserCard` component that takes one prop, `user`, of type `User`',
      'It renders a `<div className="card">` with an `<h2>` for the name, a `<p>` for the email and a `<p>` reading **Age: 34** (with the user\'s age)',
      'In `App`, create a user **Sam Rivera**, **sam@example.com**, aged **34**, and pass it to `UserCard`',
    ],
    exports: ['UserCard'],
    starter: `// Define the User type here

export function UserCard({ user }: { user: any }) {
  return <div className="card"></div>;
}

export default function App() {
  // Create a user and pass it to UserCard
  return <div></div>;
}`,
    solution: `type User = {
  name: string;
  email: string;
  age: number;
};

export function UserCard({ user }: { user: User }) {
  return (
    <div className="card">
      <h2>{user.name}</h2>
      <p>{user.email}</p>
      <p>Age: {user.age}</p>
    </div>
  );
}

export default function App() {
  const user: User = { name: 'Sam Rivera', email: 'sam@example.com', age: 34 };
  return <UserCard user={user} />;
}`,
    tests: [
      test("UserCard shows the user's name in a heading", `const C = component('UserCard');\nconst v = await render(h(C, { user: { name: 'Lee Park', email: 'lee@example.com', age: 27 } }));\nassertEqual(txt(one(v, '.card h2', 'an <h2> inside the card')), 'Lee Park', 'The heading');`),
      test("UserCard shows the user's email and age", `const C = component('UserCard');\nconst v = await render(h(C, { user: { name: 'Lee Park', email: 'lee@example.com', age: 27 } }));\nconst ps = texts(v, '.card p');\nassert(ps.includes('lee@example.com'), 'The card should have a paragraph with the email');\nassert(ps.includes('Age: 27'), 'The card should have a paragraph reading "Age: 27"');`),
      test('App shows Sam Rivera', `const v = await fresh();\nassertEqual(txt(one(v, '.card h2', 'a user card')), 'Sam Rivera', 'The name');\nassert(texts(v, '.card p').includes('Age: 34'), 'The card should show "Age: 34"');`),
    ],
    hints: [
      'A type alias looks like `type User = { name: string; ... };`',
      'Replace `any` in the props with your `User` type.',
      'Read the fields with dots: `user.name`, `user.email`, `user.age`.',
    ],
  }),
  q({
    n: 10, title: 'Optional subtitle', slug: 'optional-subtitle', topic: 'props-typescript',
    summary: 'Create a component with a required title and an optional subtitle.',
    question: 'Create a component with a required title and an optional subtitle.',
    details: [
      'Write a `Title` component with a required `title` (string) and an optional `subtitle` (string)',
      'It renders a `<header>` with an `<h1>` for the title',
      'Only when a subtitle is given, add a `<p className="subtitle">` with it. With no subtitle, there is no subtitle element at all',
      'In `App`, show the title **Settings** with the subtitle **Manage your account**',
    ],
    exports: ['Title'],
    starter: `type TitleProps = {
  // title is required, subtitle is optional
};

export function Title(props: TitleProps) {
  return <header></header>;
}

export default function App() {
  return <div>{/* Use Title here */}</div>;
}`,
    solution: `type TitleProps = {
  title: string;
  subtitle?: string;
};

export function Title({ title, subtitle }: TitleProps) {
  return (
    <header>
      <h1>{title}</h1>
      {subtitle && <p className="subtitle">{subtitle}</p>}
    </header>
  );
}

export default function App() {
  return <Title title="Settings" subtitle="Manage your account" />;
}`,
    tests: [
      test('Shows the title and the subtitle when both are given', `const C = component('Title');\nconst v = await render(h(C, { title: 'Billing', subtitle: 'Plans and invoices' }));\nassertEqual(txt(one(v, 'h1', 'an <h1>')), 'Billing', 'The title');\nassertEqual(txt(one(v, '.subtitle', 'an element with the class "subtitle"')), 'Plans and invoices', 'The subtitle');`),
      test('Shows no subtitle element when there is no subtitle', `const C = component('Title');\nconst v = await render(h(C, { title: 'Billing' }));\nassertEqual(txt(one(v, 'h1', 'an <h1>')), 'Billing', 'The title');\nassertEqual(all(v, '.subtitle').length, 0, 'Subtitle elements without a subtitle');`),
      test('App shows Settings with its subtitle', `const v = await fresh();\nassertEqual(txt(one(v, 'h1', 'an <h1>')), 'Settings', 'The title');\nassertEqual(txt(one(v, '.subtitle', 'the subtitle')), 'Manage your account', 'The subtitle');`),
    ],
    hints: [
      'A `?` after a property name makes it optional: `subtitle?: string`.',
      'Render something only when a value exists with `&&`: `{value && <p>...</p>}`.',
      'An empty `<p>` still counts as an element: leave it out completely when there is no subtitle.',
    ],
  }),
  q({
    n: 11, title: 'Default button label', slug: 'default-button-label', topic: 'props-typescript',
    summary: 'Make a button display "Click me" when no label is provided.',
    question: 'Make a button display "Click me" when no label is provided.',
    details: [
      'Write a `Button` component with an optional `label` prop (string)',
      'It renders a `<button>` with the label, or **Click me** when no label is given',
      'In `App`, show two buttons: one with no label, then one labelled **Save**',
    ],
    exports: ['Button'],
    starter: `type ButtonProps = {
  label?: string;
};

export function Button({ label }: ButtonProps) {
  return <button>{label}</button>;
}

export default function App() {
  return <div>{/* A button with no label, then a Save button */}</div>;
}`,
    solution: `type ButtonProps = {
  label?: string;
};

export function Button({ label = 'Click me' }: ButtonProps) {
  return <button>{label}</button>;
}

export default function App() {
  return (
    <div>
      <Button />
      <Button label="Save" />
    </div>
  );
}`,
    tests: [
      test('Shows "Click me" when no label is given', `const C = component('Button');\nconst v = await render(h(C, {}));\nassertEqual(texts(v, 'button'), ['Click me'], 'A Button with no label');`),
      test('Shows the label when one is given', `const C = component('Button');\nconst v = await render(h(C, { label: 'Send' }));\nassertEqual(texts(v, 'button'), ['Send'], 'A Button with label "Send"');`),
      test('App shows a default button and a Save button', `const v = await fresh();\nassertEqual(texts(v, 'button'), ['Click me', 'Save'], 'The buttons');`),
    ],
    hints: [
      'When you unpack props you can give a default value with `=`.',
      'The default is used only when the prop is missing (undefined).',
      'Use the component without the prop: `<Button />`.',
    ],
  }),
  q({
    n: 12, title: 'Typed list items', slug: 'typed-list-items', topic: 'props-typescript',
    summary: 'Create a component that accepts an array of strings and displays them as a list.',
    question: 'Create a component that accepts an array of strings and displays them as a list.',
    details: [
      'Write an `ItemList` component with one prop, `items`, typed as an array of strings',
      'It renders a `<ul>` with one `<li>` per item, in order',
      'In `App`, show the items **TypeScript**, **React** and **Vite**',
    ],
    exports: ['ItemList'],
    starter: `type ItemListProps = {
  // items: an array of strings
};

export function ItemList(props: ItemListProps) {
  return <ul></ul>;
}

export default function App() {
  return <div>{/* Use ItemList here */}</div>;
}`,
    solution: `type ItemListProps = {
  items: string[];
};

export function ItemList({ items }: ItemListProps) {
  return (
    <ul>
      {items.map(item => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function App() {
  return <ItemList items={['TypeScript', 'React', 'Vite']} />;
}`,
    tests: [
      test('Shows one list item per string, in order', `const C = component('ItemList');\nconst v = await render(h(C, { items: ['Read', 'Write', 'Test'] }));\nassertEqual(texts(v, 'ul li'), ['Read', 'Write', 'Test'], 'The list items');`),
      test('Shows no items for an empty array', `const C = component('ItemList');\nconst v = await render(h(C, { items: [] }));\nassertEqual(all(v, 'li').length, 0, 'List items for an empty array');`),
      test('App shows TypeScript, React and Vite', `const v = await fresh();\nassertEqual(texts(v, 'ul li'), ['TypeScript', 'React', 'Vite'], 'The list items');`),
    ],
    hints: [
      'An array of strings is written `string[]` in TypeScript.',
      'Turn each string into an element with `items.map(item => <li>...</li>)`.',
      'Give each `<li>` a `key` prop; the item text works here because the items are unique.',
    ],
  }),
  q({
    n: 13, title: 'User avatar fallback', slug: 'avatar-fallback', topic: 'props-typescript',
    summary: "Display a user's photo when available, or their initials when it is missing.",
    question: "Display a user's photo when available, or their initials when it is missing.",
    details: [
      'Write an `Avatar` component with a required `name` (string) and an optional `photoUrl` (string)',
      'With a photo: render an `<img>` with `src` set to the URL and `alt` set to the name',
      'Without a photo: render a `<span className="initials">` with the first letter of each word of the name, in capitals (**Grace Hopper** → **GH**), and no image',
      'In `App`, show **Grace Hopper** without a photo',
    ],
    exports: ['Avatar'],
    starter: `type AvatarProps = {
  name: string;
  photoUrl?: string;
};

export function Avatar({ name, photoUrl }: AvatarProps) {
  // Show the photo if there is one, otherwise the initials
  return <span className="initials"></span>;
}

export default function App() {
  return <Avatar name="Grace Hopper" />;
}`,
    solution: `type AvatarProps = {
  name: string;
  photoUrl?: string;
};

export function Avatar({ name, photoUrl }: AvatarProps) {
  if (photoUrl) {
    return <img src={photoUrl} alt={name} width={48} height={48} />;
  }
  const initials = name
    .split(' ')
    .map(word => word[0])
    .join('')
    .toUpperCase();
  return <span className="initials">{initials}</span>;
}

export default function App() {
  return <Avatar name="Grace Hopper" />;
}`,
    tests: [
      test('Shows the photo when there is one', `const C = component('Avatar');\nconst v = await render(h(C, { name: 'Ada Lovelace', photoUrl: 'https://example.com/ada.png' }));\nconst img = one(v, 'img', 'an <img>');\nassertEqual(img.getAttribute('src'), 'https://example.com/ada.png', 'The image src');\nassertEqual(img.getAttribute('alt'), 'Ada Lovelace', 'The image alt text');\nassertEqual(all(v, '.initials').length, 0, 'Initials shown next to a photo');`),
      test('Shows the initials when there is no photo', `const C = component('Avatar');\nconst v = await render(h(C, { name: 'alan turing' }));\nassertEqual(all(v, 'img').length, 0, 'Images without a photo URL');\nassertEqual(txt(one(v, '.initials', 'an element with the class "initials"')), 'AT', 'Initials for alan turing');`),
      test('App shows Grace Hopper as initials', `const v = await fresh();\nassertEqual(txt(one(v, '.initials', 'the initials')), 'GH', 'The initials');`),
    ],
    hints: [
      'Use an `if` with an early `return` for the photo case.',
      'To get initials: split the name into words, take the first letter of each, join them, then make them capitals.',
      'In JSX, attributes take JavaScript values with braces: `src={photoUrl}`.',
    ],
  }),
  q({
    n: 14, title: 'Children component', slug: 'children-component', topic: 'props-typescript',
    summary: 'Create a Card component that displays content passed between its opening and closing tags.',
    question: 'Create a Card component that displays content passed between its opening and closing tags.',
    details: [
      'Write a `Card` component that renders a `<div className="card">` containing whatever is placed between `<Card>` and `</Card>`',
      'Type its `children` prop with `ReactNode` (`import type { ReactNode } from \'react\'`)',
      'In `App`, use `Card` with an `<h2>` **Welcome** and a `<p>` **Glad to have you here.** inside it',
    ],
    exports: ['Card'],
    starter: `import type { ReactNode } from 'react';

export function Card() {
  return <div className="card"></div>;
}

export default function App() {
  return (
    <div>
      {/* <Card> ... </Card> */}
    </div>
  );
}`,
    solution: `import type { ReactNode } from 'react';

export function Card({ children }: { children: ReactNode }) {
  return <div className="card">{children}</div>;
}

export default function App() {
  return (
    <Card>
      <h2>Welcome</h2>
      <p>Glad to have you here.</p>
    </Card>
  );
}`,
    tests: [
      test('Card shows the content placed inside it', `const C = component('Card');\nconst v = await render(h(C, null, h('p', null, 'Inside the card')));\nassertEqual(txt(one(v, '.card p', 'a <p> inside the card')), 'Inside the card', 'The content');`),
      test('Card can hold several elements', `const C = component('Card');\nconst v = await render(h(C, null, h('h3', null, 'Title'), h('p', null, 'Body')));\nassertEqual(txt(one(v, '.card h3', 'an <h3> inside the card')), 'Title', 'The heading');\nassertEqual(txt(one(v, '.card p', 'a <p> inside the card')), 'Body', 'The paragraph');`),
      test('App shows the welcome card', `const v = await fresh();\nassertEqual(txt(one(v, '.card h2', 'a heading inside the card')), 'Welcome', 'The heading');\nassertEqual(txt(one(v, '.card p', 'a paragraph inside the card')), 'Glad to have you here.', 'The paragraph');`),
    ],
    hints: [
      'Whatever sits between the tags arrives as a special prop called `children`.',
      'Unpack it like any other prop and put it inside the `<div>` with curly braces.',
      'Type it: `{ children }: { children: ReactNode }`.',
    ],
  }),

  // ── State and events ──────────────────────────────────────────────────────
  q({
    n: 15, title: 'Counter', slug: 'counter', topic: 'state-events',
    summary: 'Create a counter with buttons to increase and decrease the number.',
    question: 'Create a counter with buttons to increase and decrease the number.',
    details: [
      'Show the count in a `<p>` reading **Count: 0** at the start',
      'An **Increase** button adds one; a **Decrease** button takes one away',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  // Keep the count in state

  return (
    <div>
      <p>Count: 0</p>
      <button>Increase</button>
      <button>Decrease</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increase</button>
      <button onClick={() => setCount(count - 1)}>Decrease</button>
    </div>
  );
}`,
    tests: [
      test('Starts at "Count: 0"', `const v = await fresh();\nassertEqual(${pText('Count')}, 'Count: 0', 'The count');`),
      test('Increase adds one each click', `const v = await fresh();\nawait click(button(v, 'Increase'));\nawait click(button(v, 'Increase'));\nassertEqual(${pText('Count')}, 'Count: 2', 'After two clicks on Increase');`),
      test('Decrease takes one away', `const v = await fresh();\nawait click(button(v, 'Increase'));\nawait click(button(v, 'Increase'));\nawait click(button(v, 'Decrease'));\nassertEqual(${pText('Count')}, 'Count: 1', 'After Increase, Increase, Decrease');`),
    ],
    hints: [
      'A normal variable resets on every render. `useState` keeps a value between renders.',
      '`const [count, setCount] = useState(0);` gives you the value and a function to change it.',
      'Attach a click handler: `onClick={() => setCount(count + 1)}`.',
    ],
  }),
  q({
    n: 16, title: 'Counter reset', slug: 'counter-reset', topic: 'state-events',
    summary: 'Add a button that resets the counter to zero.',
    question: 'Add a button that resets the counter to zero.',
    details: [
      'The counter shows **Count: 0** in a `<p>` and has **Increase** and **Decrease** buttons',
      'Add a **Reset** button that sets the count back to 0',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increase</button>
      <button onClick={() => setCount(count - 1)}>Decrease</button>
      {/* Add a Reset button */}
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increase</button>
      <button onClick={() => setCount(count - 1)}>Decrease</button>
      <button onClick={() => setCount(0)}>Reset</button>
    </div>
  );
}`,
    tests: [
      test('Has a Reset button', `const v = await fresh();\nbutton(v, 'Reset');`),
      test('Reset sets the count back to 0', `const v = await fresh();\nfor (let i = 0; i < 3; i++) await click(button(v, 'Increase'));\nassertEqual(${pText('Count')}, 'Count: 3', 'After three clicks on Increase');\nawait click(button(v, 'Reset'));\nassertEqual(${pText('Count')}, 'Count: 0', 'After Reset');`),
      test('Reset also works from a negative count', `const v = await fresh();\nawait click(button(v, 'Decrease'));\nawait click(button(v, 'Reset'));\nawait click(button(v, 'Increase'));\nassertEqual(${pText('Count')}, 'Count: 1', 'After Decrease, Reset, Increase');`),
    ],
    hints: [
      'The setter can take any value, not only `count + 1`.',
      'Reset means "set the count to its starting value".',
      'Copy one of the existing buttons and change its label and handler.',
    ],
  }),
  q({
    n: 17, title: 'Like button', slug: 'like-button', topic: 'state-events', minutes: 8,
    summary: 'Create a button that switches between "Like" and "Liked".',
    question: 'Create a button that switches between "Like" and "Liked."',
    details: ['A single button reads **Like** at the start', 'Clicking it changes it to **Liked**; clicking again changes it back to **Like**'],
    starter: `import { useState } from 'react';

export default function App() {
  return <button>Like</button>;
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [liked, setLiked] = useState(false);

  return <button onClick={() => setLiked(!liked)}>{liked ? 'Liked' : 'Like'}</button>;
}`,
    tests: [
      test('Starts as "Like"', `const v = await fresh();\nassertEqual(texts(v, 'button'), ['Like'], 'The button');`),
      test('One click shows "Liked"', `const v = await fresh();\nawait click(one(v, 'button', 'the button'));\nassertEqual(texts(v, 'button'), ['Liked'], 'After one click');`),
      test('A second click shows "Like" again', `const v = await fresh();\nawait click(one(v, 'button', 'the button'));\nawait click(one(v, 'button'));\nassertEqual(texts(v, 'button'), ['Like'], 'After two clicks');`),
    ],
    hints: [
      'Keep a true/false value in state, starting at `false`.',
      'Flip a boolean with `!`: `setLiked(!liked)`.',
      'Choose the text with a ternary: `{liked ? \'Liked\' : \'Like\'}`.',
    ],
  }),
  q({
    n: 18, title: 'Show or hide text', slug: 'show-hide-text', topic: 'state-events', minutes: 8,
    summary: 'Add a button that reveals or hides a paragraph.',
    question: 'Add a button that reveals or hides a paragraph.',
    details: [
      'At the start, show only a button reading **Show details**',
      'Clicking it shows a `<p className="details">` reading **React updates the page when your data changes.** and the button changes to **Hide details**',
      'Clicking **Hide details** removes the paragraph again',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <button>Show details</button>
      <p className="details">React updates the page when your data changes.</p>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button onClick={() => setOpen(!open)}>{open ? 'Hide details' : 'Show details'}</button>
      {open && <p className="details">React updates the page when your data changes.</p>}
    </div>
  );
}`,
    tests: [
      test('The paragraph is hidden at the start', `const v = await fresh();\nassertEqual(all(v, '.details').length, 0, 'Details paragraphs at the start');\nbutton(v, 'Show details');`),
      test('Show details reveals the paragraph', `const v = await fresh();\nawait click(button(v, 'Show details'));\nassertEqual(txt(one(v, '.details', 'the details paragraph')), 'React updates the page when your data changes.', 'The paragraph');\nbutton(v, 'Hide details');`),
      test('Hide details removes it again', `const v = await fresh();\nawait click(button(v, 'Show details'));\nawait click(button(v, 'Hide details'));\nassertEqual(all(v, '.details').length, 0, 'Details paragraphs after hiding');\nbutton(v, 'Show details');`),
    ],
    hints: [
      'Store whether the paragraph is open in state.',
      'Show an element only when a condition is true: `{open && <p>...</p>}`.',
      'The button label depends on the same state.',
    ],
  }),
  q({
    n: 19, title: 'Dark mode toggle', slug: 'dark-mode-toggle', topic: 'state-events',
    summary: 'Add a button that switches a page between light and dark backgrounds.',
    question: 'Add a button that switches a page between light and dark backgrounds.',
    details: [
      'Wrap the page in a `<main>` with the class **light** at the start; it contains an `<h1>` **Theme demo** and a button **Switch to dark mode**',
      'Clicking the button changes the class to **dark** and the button text to **Switch to light mode**',
      'Clicking again goes back to light. (The colours for `.light` and `.dark` are already in styles.css.)',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <main className="light">
      <h1>Theme demo</h1>
      <button>Switch to dark mode</button>
    </main>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [dark, setDark] = useState(false);

  return (
    <main className={dark ? 'dark' : 'light'}>
      <h1>Theme demo</h1>
      <button onClick={() => setDark(!dark)}>{dark ? 'Switch to light mode' : 'Switch to dark mode'}</button>
    </main>
  );
}`,
    tests: [
      test('Starts in light mode', `const v = await fresh();\nconst main = one(v, 'main', 'a <main> element');\nassert(main.classList.contains('light') && !main.classList.contains('dark'), 'The <main> should have the class "light" at the start');\nbutton(v, 'Switch to dark mode');`),
      test('The button switches to dark mode', `const v = await fresh();\nawait click(button(v, 'Switch to dark mode'));\nconst main = one(v, 'main', 'a <main> element');\nassert(main.classList.contains('dark') && !main.classList.contains('light'), 'After one click the <main> should have the class "dark"');\nbutton(v, 'Switch to light mode');`),
      test('A second click goes back to light mode', `const v = await fresh();\nawait click(button(v, 'Switch to dark mode'));\nawait click(button(v, 'Switch to light mode'));\nassert(one(v, 'main').classList.contains('light'), 'After two clicks the <main> should have the class "light"');`),
    ],
    hints: [
      'Keep one boolean in state, for example `dark`.',
      '`className` accepts any expression: `className={dark ? \'dark\' : \'light\'}`.',
      'Use the same boolean to pick the button text.',
    ],
  }),
  q({
    n: 20, title: 'Character counter', slug: 'character-counter', topic: 'state-events',
    summary: 'Create a text box that displays how many characters have been typed.',
    question: 'Create a text box that displays how many characters have been typed.',
    details: [
      'Show a `<textarea>` and, below it, a `<p>` reading **Characters: 0**',
      'As the user types, the number updates. Spaces count as characters',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <textarea rows={4} cols={40} />
      <p>Characters: 0</p>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [text, setText] = useState('');

  return (
    <div>
      <textarea rows={4} cols={40} value={text} onChange={e => setText(e.target.value)} />
      <p>Characters: {text.length}</p>
    </div>
  );
}`,
    tests: [
      test('Starts at "Characters: 0"', `const v = await fresh();\none(v, 'textarea', 'a <textarea>');\nassertEqual(${pText('Characters')}, 'Characters: 0', 'The counter');`),
      test('Counts the characters typed', `const v = await fresh();\nawait typeInto(one(v, 'textarea', 'a <textarea>'), 'hello');\nassertEqual(${pText('Characters')}, 'Characters: 5', 'After typing "hello"');`),
      test('Counts spaces too, and goes back to 0 when cleared', `const v = await fresh();\nconst box = one(v, 'textarea', 'a <textarea>');\nawait typeInto(box, 'hi there');\nassertEqual(${pText('Characters')}, 'Characters: 8', 'After typing "hi there"');\nawait typeInto(box, '');\nassertEqual(${pText('Characters')}, 'Characters: 0', 'After clearing the text');`),
    ],
    hints: [
      'Keep the text in state, starting as an empty string.',
      'React calls `onChange` on every keystroke; the new text is `e.target.value`.',
      'Every string has a `.length`.',
    ],
  }),
  q({
    n: 21, title: 'Name greeting', slug: 'name-greeting', topic: 'state-events', minutes: 8,
    summary: 'Add an input that updates a greeting as the user types their name.',
    question: 'Add an input that updates a greeting as the user types their name.',
    details: [
      'Show a text `<input>` and an `<h2>` greeting',
      'While the input is empty, the greeting reads **Hello, stranger!**',
      'As the user types, it reads **Hello, Sam!** (with whatever they typed)',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <input placeholder="Your name" />
      <h2>Hello, stranger!</h2>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [name, setName] = useState('');

  return (
    <div>
      <input placeholder="Your name" value={name} onChange={e => setName(e.target.value)} />
      <h2>Hello, {name || 'stranger'}!</h2>
    </div>
  );
}`,
    tests: [
      test('Greets a stranger at the start', `const v = await fresh();\nassertEqual(txt(one(v, 'h2', 'an <h2>')), 'Hello, stranger!', 'The greeting');`),
      test('Greets the name as it is typed', `const v = await fresh();\nawait typeInto(one(v, 'input', 'an <input>'), 'Sam');\nassertEqual(txt(one(v, 'h2')), 'Hello, Sam!', 'After typing "Sam"');`),
      test('Goes back to "stranger" when the input is cleared', `const v = await fresh();\nconst input = one(v, 'input', 'an <input>');\nawait typeInto(input, 'Ana');\nawait typeInto(input, '');\nassertEqual(txt(one(v, 'h2')), 'Hello, stranger!', 'After clearing the name');`),
    ],
    hints: [
      'Keep the name in state and update it in `onChange`.',
      'An empty string counts as false, so `name || \'stranger\'` picks the fallback when nothing is typed.',
      'Pass `value={name}` to the input so React controls it.',
    ],
  }),
  q({
    n: 22, title: 'Two-step counter', slug: 'two-step-counter', topic: 'state-events', minutes: 6,
    summary: 'Create a counter that increases or decreases by two.',
    question: 'Create a counter that increases or decreases by two.',
    details: ['Show **Count: 0** in a `<p>`', 'A **+2** button adds two; a **-2** button takes two away'],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <p>Count: 0</p>
      <button>+2</button>
      <button>-2</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 2)}>+2</button>
      <button onClick={() => setCount(count - 2)}>-2</button>
    </div>
  );
}`,
    tests: [
      test('Starts at "Count: 0"', `const v = await fresh();\nassertEqual(${pText('Count')}, 'Count: 0', 'The count');`),
      test('+2 adds two each click', `const v = await fresh();\nawait click(button(v, '+2'));\nawait click(button(v, '+2'));\nassertEqual(${pText('Count')}, 'Count: 4', 'After two clicks on +2');`),
      test('-2 takes two away, below zero too', `const v = await fresh();\nawait click(button(v, '+2'));\nawait click(button(v, '-2'));\nawait click(button(v, '-2'));\nassertEqual(${pText('Count')}, 'Count: -2', 'After +2, -2, -2');`),
    ],
    hints: [
      'This is the counter from earlier with a different step.',
      'The setter receives the new value: the old count plus or minus two.',
      'Label the buttons exactly **+2** and **-2**.',
    ],
  }),
  q({
    n: 23, title: 'Toggle availability', slug: 'toggle-availability', topic: 'state-events', minutes: 6,
    summary: 'Build a button that switches a user\'s status between "Available" and "Away".',
    question: 'Build a button that switches a user\'s status between "Available" and "Away."',
    details: ['Show a `<p>` reading **Status: Available**', 'A **Toggle status** button switches it to **Status: Away**, and back again'],
    starter: `import { useState } from 'react';

export default function App() {
  return (
    <div>
      <p>Status: Available</p>
      <button>Toggle status</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [status, setStatus] = useState<'Available' | 'Away'>('Available');

  function toggle() {
    setStatus(status === 'Available' ? 'Away' : 'Available');
  }

  return (
    <div>
      <p>Status: {status}</p>
      <button onClick={toggle}>Toggle status</button>
    </div>
  );
}`,
    tests: [
      test('Starts as Available', `const v = await fresh();\nassertEqual(${pText('Status')}, 'Status: Available', 'The status');`),
      test('One click shows Away', `const v = await fresh();\nawait click(button(v, 'Toggle status'));\nassertEqual(${pText('Status')}, 'Status: Away', 'After one click');`),
      test('A second click shows Available again', `const v = await fresh();\nawait click(button(v, 'Toggle status'));\nawait click(button(v, 'Toggle status'));\nassertEqual(${pText('Status')}, 'Status: Available', 'After two clicks');`),
    ],
    hints: [
      'State can hold text as well as numbers and booleans. A union type such as `\'Available\' | \'Away\'` limits it to those two values.',
      'Compare the current status to decide the next one.',
      'You can write the handler as a named function inside the component and pass it: `onClick={toggle}`.',
    ],
  }),
  q({
    n: 24, title: 'Add one item', slug: 'add-one-item', topic: 'state-events',
    summary: 'Add a button that adds a predefined item to a displayed list.',
    question: 'Add a button that adds a predefined item to a displayed list.',
    details: [
      'Show a `<ul>` with the items **Apples** and **Bread**',
      'An **Add milk** button adds **Milk** to the end of the list',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  const items = ['Apples', 'Bread'];

  return (
    <div>
      <ul>
        {items.map(item => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <button>Add milk</button>
    </div>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [items, setItems] = useState<string[]>(['Apples', 'Bread']);

  return (
    <div>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
      <button onClick={() => setItems([...items, 'Milk'])}>Add milk</button>
    </div>
  );
}`,
    tests: [
      test('Shows Apples and Bread at the start', `const v = await fresh();\nassertEqual(texts(v, 'ul li'), ['Apples', 'Bread'], 'The list');`),
      test('Add milk adds Milk to the end', `const v = await fresh();\nawait click(button(v, 'Add milk'));\nassertEqual(texts(v, 'ul li'), ['Apples', 'Bread', 'Milk'], 'The list after one click');`),
    ],
    hints: [
      'The list has to live in state so React re-renders when it changes.',
      'Never change a state array in place (no `push`); make a new array instead.',
      'The spread syntax copies an array into a new one: `[...items, \'Milk\']`.',
    ],
  }),
  q({
    n: 25, title: 'Remove an item', slug: 'remove-an-item', topic: 'state-events',
    summary: 'Add a remove button beside each item in a list.',
    question: 'Add a remove button beside each item in a list.',
    details: [
      'Show a `<ul>` with **Apples**, **Bread** and **Cheese**',
      'Each `<li>` holds the item name in a `<span>` and a **Remove** button',
      'Clicking an item\'s **Remove** button removes only that item',
    ],
    starter: `import { useState } from 'react';

export default function App() {
  const items = ['Apples', 'Bread', 'Cheese'];

  return (
    <ul>
      {items.map(item => (
        <li key={item}>
          <span>{item}</span> <button>Remove</button>
        </li>
      ))}
    </ul>
  );
}`,
    solution: `import { useState } from 'react';

export default function App() {
  const [items, setItems] = useState<string[]>(['Apples', 'Bread', 'Cheese']);

  function remove(name: string) {
    setItems(items.filter(item => item !== name));
  }

  return (
    <ul>
      {items.map(item => (
        <li key={item}>
          <span>{item}</span> <button onClick={() => remove(item)}>Remove</button>
        </li>
      ))}
    </ul>
  );
}`,
    tests: [
      test('Shows the three items, each with a Remove button', `const v = await fresh();\nassertEqual(texts(v, 'li span'), ['Apples', 'Bread', 'Cheese'], 'The items');\nassertEqual(all(v, 'li button').length, 3, 'Remove buttons');`),
      test('Remove takes away only that item', `const v = await fresh();\nawait click(all(v, 'li')[1].querySelector('button'));\nassertEqual(texts(v, 'li span'), ['Apples', 'Cheese'], 'After removing Bread');`),
      test('Every item can be removed', `const v = await fresh();\nfor (let i = 0; i < 3; i++) await click(one(v, 'li button', 'a Remove button'));\nassertEqual(all(v, 'li').length, 0, 'Items left after removing all three');`),
    ],
    hints: [
      'Each button needs to know which item it belongs to: create the handler inside the `map`.',
      '`filter` returns a new array with only the items that pass a test.',
      'Keep every item except the one clicked: `items.filter(item => item !== name)`.',
    ],
  }),
];
