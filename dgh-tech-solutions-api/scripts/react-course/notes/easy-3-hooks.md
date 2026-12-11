## Detailed lesson notes: effects and refs

The last questions of the Easy level reach outside React: the page title, the keyboard focus, the window size, timers and the network. React calls these **side effects**, and they go in `useEffect`.

### useEffect

```tsx
import { useEffect, useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    document.title = 'Count: ' + count;
  }, [count]);

  return <button onClick={() => setCount(count + 1)}>Increase</button>;
}
```

- The function runs **after** React has updated the page.
- The array at the end lists the values the effect uses. React runs the effect after the first render, then again only when one of those values changes.
- `[]` (an empty array) means "run once, when the component appears".
- With no array at all, the effect runs after every render. That is rarely what you want.

### Cleaning up

Some effects start something that keeps going: an event listener, a timer, a subscription. Return a function from the effect to stop it. React calls that function before the effect runs again, and when the component is removed from the page:

```tsx
useEffect(() => {
  function handleResize() {
    setWidth(window.innerWidth);
  }
  window.addEventListener('resize', handleResize);
  return () => window.removeEventListener('resize', handleResize);
}, []);
```

```figure react-effect-lifecycle
```

Without the cleanup, the listener would keep running after the component is gone and try to update state that no longer exists.

The same applies to timers:

```tsx
useEffect(() => {
  const id = setInterval(() => setSeconds(s => s + 1), 1000);
  return () => clearInterval(id);
}, []);
```

Inside a timer, use the function form `setSeconds(s => s + 1)`. The effect ran only once, so a plain `seconds` inside it would always be the value from that first render.

To stop a timer from a button, keep "running" in state and make the effect depend on it. When `running` becomes false, React runs the cleanup (clearing the interval) and the effect returns early without starting a new one.

### useRef

`useRef` gives you a box that keeps a value between renders without causing a re-render. Its most common use is reaching a DOM element:

```tsx
import { useEffect, useRef } from 'react';

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return <input ref={inputRef} placeholder="Search" />;
}
```

React puts the element in `inputRef.current` after the first render. The effect then runs and focuses it.

- `useRef<HTMLInputElement>(null)` says the box will hold an `<input>` element. Other elements have their own types: `HTMLButtonElement`, `HTMLDivElement`…
- The box starts as `null`, so TypeScript asks you to allow for that: `inputRef.current?.focus()` calls `focus` only when the element is there.

### Fetching data

Fetching is an effect too: start the request when the component appears, and store the result in state.

```tsx
type User = {
  id: number;
  name: string;
};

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
```

- `fetch` returns a promise. `.then` runs when it settles; `response.json()` reads the body as data and also returns a promise.
- `response.json()` can't know the shape of the data, so describe it with a type (`User`) and say what you expect: `(data: User[])`. Describe only the fields you use.
- Keep a loading flag so the page can show a message while it waits.
- In real apps, also handle errors: check `response.ok` and add a `.catch(...)` that stores an error message in state.
- You can write the same code with `async`/`await` inside a function that the effect calls. The effect function itself must not be `async`.

## Rules of hooks

- Call hooks (`useState`, `useEffect`, `useRef`) only at the top level of a component, never inside conditions, loops or handlers.
- Call them only from React components (or your own hooks).
- Their names start with `use`.

## Common mistakes

- Missing values in the dependency array, so the effect keeps using old values.
- Updating state inside an effect that depends on that same state, causing an endless loop.
- Forgetting the cleanup for listeners and timers.
- Making the effect function itself `async`.
- Reading `ref.current` during render: it is set only after the element exists, so use it in effects and handlers.
