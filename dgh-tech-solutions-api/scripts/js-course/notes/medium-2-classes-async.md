## Classes

```js
class BankAccount {
  #balance = 0;                 // private: only code inside the class can see it

  deposit(amount) {
    if (amount <= 0) throw new Error('Amount must be positive');
    this.#balance += amount;
  }

  get balance() {               // read as account.balance
    return this.#balance;
  }
}
```

Inheritance with `extends`. A subclass's constructor must call `super(...)` before it uses `this`, and `super.method()` runs the parent's version:

```js
class Car extends Vehicle {
  constructor(make, doors) {
    super(make);
    this.doors = doors;
  }
  describe() {
    return `${super.describe()} with ${this.doors} doors`;
  }
}
```

```figure inheritance
```

## Closures

A function remembers the variables around it, even after the outer function returned. This is how you keep private state without a class:

```js
function once(fn) {
  let called = false, result;
  return function (...args) {
    if (!called) {
      called = true;
      result = fn.apply(this, args);
    }
    return result;
  };
}
```

**Memoize** stores results in a `Map` keyed by the argument. **Debounce** waits until calls *stop*: each call clears the previous timer and starts a new one, so only the last call in a burst runs. It's for search boxes and resize handlers. **Throttle** runs at most once per time window. It's for scroll handlers.

```js
function debounce(fn, wait) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}
```

```figure closure
```

## Promises and async/await

A promise is a value that arrives later. `await` pauses an `async` function until it settles; `try`/`catch` handles rejections.

```js
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runInSequence(tasks) {
  const results = [];
  for (const task of tasks) {
    results.push(await task());     // one after another
  }
  return results;
}

const runConcurrently = tasks => Promise.all(tasks.map(task => task()));  // all at once
```

Don't use `forEach` with an `async` callback: `forEach` doesn't wait for it.

```figure js-promise-states
```

```figure async-timeline
```

## Fetching data

```js
async function loadUsers() {
  status.textContent = 'Loading…';
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);  // fetch doesn't reject on 404/500
    const users = await response.json();
    // render users…
    status.textContent = '';
  } catch {
    status.textContent = 'Could not load users.';
  }
}
```

To cancel an old request when a new one starts, pass `{ signal }` from an `AbortController` and call `controller.abort()`. The aborted fetch rejects with an error named `AbortError`; ignore that one.

## Page components

- **Event delegation**: one listener on a parent, using `event.target.closest('li')` to find the item. It also works for items added later.
- **Validation**: check each field, show a message next to it, and set `aria-invalid="true"` so screen readers announce the problem.
- **Keep state in variables, then draw**: for a to-do list, store an array of `{ id, text, done }` and write one `render()` that rebuilds the list from it. Each event changes the data and calls `render()`.
- **Tabs and pagination**: write one `select(name)` or `showPage(n)` function that updates everything, including `aria-selected`, `hidden` and disabled buttons, and call it on every change and once at the start.
