## Level overview

The Advanced level is about building the tools other code relies on. You'll write your own versions of `map`, `filter` and `reduce`, coordinate many asynchronous tasks (all at once, the first to finish, a limited number at a time, with timeouts and retries), build caches, and handle tricky data such as structures that contain themselves.

The second half turns to architecture: event systems, middleware, routers, state stores, undo/redo and larger features like a data table, an uploader and a chat client.

Questions take longer now (25–45 minutes is normal). Read the whole question first, start with the simplest test, and use **Run** with small `print` experiments.

## What you will learn

- Higher-order functions: functions that take or return functions
- Coordinating async tasks: gather, first-completed, settle-all, concurrency limits, cancellation and timeouts
- Retry with backoff, debounce and throttle with all their options, memoization and an LRU cache
- Deep clone, deep equality and deep freeze for data with cycles
- Event emitters, observables, publish-subscribe, middleware and routing
- A virtual tree with render and diff, components, stores, undo/redo and form state
- Async services: API caches, token refresh, request deduplication, search, pagination and uploads
- Designing code so slow or outside parts (time, network, sleep, processes) are passed in, which makes it testable

## Higher-order functions

Functions are values: you can store them, pass them and return them. A sentinel object tells "no value given" apart from `None`:

```python
_MISSING = object()

def my_reduce(fn, items, initial=_MISSING):
    it = iter(items)
    if initial is _MISSING:
        try:
            acc = next(it)
        except StopIteration:
            raise TypeError("reduce of empty sequence with no initial value")
    else:
        acc = initial
    for item in it:
        acc = fn(acc, item)
    return acc
```

`functools.partial(fn, a)` makes a version of `fn` with the first argument filled in. Writing `preset` yourself is a closure over the saved arguments.

## Coordinating async tasks

A **task** is a coroutine running in the background. You can start many and decide how to wait for them:

```python
import asyncio

tasks = [asyncio.ensure_future(fetch(url)) for url in urls]
results = await asyncio.gather(*tasks)          # all of them, in order; the first error is raised
```

To build these tools yourself you'll use:

- `task.add_done_callback(fn)`: call `fn(task)` when the task finishes; `task.result()`, `task.exception()` and `task.cancelled()` tell you how it ended.
- A **future** (`loop.create_future()`) is a box you can await, which someone else fills with `future.set_result(...)` or `future.set_exception(...)`. It's how you wait for "whichever happens first".
- `asyncio.Semaphore(n)` lets at most `n` tasks into a block at once: `async with semaphore:`.
- `asyncio.CancelledError` is raised inside a task when it's cancelled. Catch it only to clean up, then re-raise it.

**Timeouts:** schedule a cancel with `loop.call_later(seconds, task.cancel)`, and turn the resulting `CancelledError` into a `TimeoutError`. Always cancel the timer when the task finishes first.

**Retry with backoff:** wait longer after each failure (0.1, 0.2, 0.4 seconds…). Questions pass the `sleep` function in, so tests don't really wait.

## Debounce, throttle and caches

- **Debounce:** run only after calls stop for `wait` seconds (search as you type). *Leading* also runs on the first call; *trailing* runs at the end.
- **Throttle:** run at most once every `interval` seconds (scroll handlers).
- **Memoize:** remember results by their arguments. A `key` function decides what counts as "the same call".
- **LRU cache:** keep only the `n` most recently used entries. `collections.OrderedDict` with `move_to_end` and `popitem(last=False)` makes every operation fast.

```figure debounce-throttle
```

## Data that contains itself

A list can contain itself: `a = []; a.append(a)`. Naive recursion on such data never ends. Keep a **memo** dictionary keyed by `id(obj)`:

```python
def deep_clone(obj, memo=None):
    memo = {} if memo is None else memo
    if id(obj) in memo:
        return memo[id(obj)]          # already copied: reuse the copy (keeps cycles)
    if isinstance(obj, list):
        copy = []
        memo[id(obj)] = copy          # register BEFORE recursing
        copy.extend(deep_clone(x, memo) for x in obj)
        return copy
    ...
```

For deep equality, remember which *pairs* you're already comparing; if you meet the same pair again, treat it as equal. Don't use `==` on lists that might contain themselves: Python's own comparison would recurse forever. In this editor that can crash Python; it restarts on your next run.

`types.MappingProxyType(d)` gives a read-only view of a dictionary, and tuples are read-only lists, which is how a deep freeze works.
