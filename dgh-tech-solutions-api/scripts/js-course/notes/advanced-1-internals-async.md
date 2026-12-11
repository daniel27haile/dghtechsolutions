## Level overview

The Advanced level is about building the tools other code relies on: your own versions of built-ins and promises, concurrency limits, retries, caches, immutable updates, event systems, state stores, and complete UI components with keyboard and screen reader support.

Many questions involve time. The tests use a **fake clock**: `setTimeout`, `setInterval` and `Date.now()` are replaced so that the tests can jump forward instantly and precisely. Just use the normal timer functions; it works automatically.

## What you will learn

- How `map`, `reduce`, `bind`, `call` and `apply` work inside
- Promises from scratch: states, `then` chaining, microtasks
- `Promise.all`, `race` and `allSettled`; pools and concurrency limits
- Cancellation with `AbortController`, timeouts and retry with backoff
- Production-grade debounce and throttle; memoization; LRU caches
- Data with cycles: deep clone, deep equality, deep freeze
- Immutable updates with structural sharing; flattening objects
- Patterns: event emitter, observable, pub-sub, middleware, router
- Virtual DOM, components and stores
- API clients, deduplication and caching
- Accessible components, web components, workers, uploads and WebSockets

## Built-ins from the inside

`thisArg` and `this`: `fn.call(obj, a, b)` runs `fn` with `this === obj`. Without `call`, you get the same effect by temporarily making `fn` a method of `obj`. Use a `Symbol` key so you can't overwrite a real property, and delete it in `finally`:

```js
function call(fn, thisArg, ...args) {
  const target = thisArg == null ? globalThis : Object(thisArg);
  const key = Symbol('fn');
  target[key] = fn;
  try {
    return target[key](...args);
  } finally {
    delete target[key];
  }
}
```

`reduce` must tell "no initial value" apart from "the initial value is `undefined`". A rest parameter does that: `function reduce(array, fn, ...rest)` and check `rest.length`.

## Promises from scratch

A promise is a small state machine: `pending` → `fulfilled` or `rejected`, once only. `then` returns a **new** promise that settles with whatever its callback returns (or throws). Callbacks always run asynchronously, in a **microtask** (`queueMicrotask`), even when the promise has already settled. If a callback returns another promise (or any object with a `then` method), the new promise follows it.

Combinators are about counting:

```js
function promiseAll(items) {
  return new Promise((resolve, reject) => {
    const results = new Array(items.length);
    let remaining = items.length;
    if (remaining === 0) return resolve(results);
    items.forEach((item, i) => {
      Promise.resolve(item).then(value => {
        results[i] = value;                  // keep input order
        if (--remaining === 0) resolve(results);
      }, reject);                            // the first rejection wins
    });
  });
}
```

`race` passes the same `resolve`/`reject` to every item, and the first to settle wins. `allSettled` records each outcome instead of rejecting.

```figure js-event-loop
```

## Concurrency

A **pool** runs at most `n` tasks at once. Start `n`, and each time one finishes, start the next. A request limiter is the same thing with a queue of waiting callers, where each caller holds its own `resolve`/`reject`.

## Cancellation, timeouts and retries

```js
function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`Timed out after ${ms} ms`), { name: 'TimeoutError' })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
```

Always clear timers you no longer need. Retry with **exponential backoff** waits `base × 2^attempt`, capped at a maximum, so a struggling server isn't hammered. Cancellation: create an `AbortController`, pass `controller.signal` to the work, and listen for the signal's `abort` event.

## Timing utilities

A full debounce has `leading` (run on the first call of a burst), `trailing` (run after the burst, with the latest arguments) and `cancel()`. With both on, a single call must run only once. Throttle's trailing call starts a new window, so constant calls run steadily once per window.

```figure debounce-throttle
```

## Caches

`Map` remembers insertion order, which makes an **LRU cache** easy: on every `get`/`put`, delete the key and set it again to move it to the end. When the cache is over capacity, delete `map.keys().next().value`, the oldest key. Both operations are O(1).

## Data with cycles

An object can contain itself (`a.self = a`). Naive recursion then never ends. Keep a `Map` from each original to its copy (for clone) or to the object it's being compared with (for equality). Register the new copy **before** recursing into its children, so a self-reference finds it.

Immutable updates copy only the objects along the changed path; everything else is shared by reference:

```js
const next = { ...state, user: { ...state.user, name: 'Grace' } };
next.settings === state.settings;   // true: unchanged branches are shared
```
