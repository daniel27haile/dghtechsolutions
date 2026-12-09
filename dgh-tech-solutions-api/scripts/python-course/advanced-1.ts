/** Python Advanced level, questions 1–25: functional tools, asyncio building blocks, caching, deep data. */
import { py, question, test } from './build';
import type { PySpec } from './build';

const q = (s: PySpec) => question('Advanced', s);

export const advancedPart1 = [
  q({
    n: 1, title: 'Your own map()', slug: 'custom-map', topic: 'functional',
    summary: 'Rebuild map() as a lazy generator that takes one or more iterables.',
    question: 'Implement a custom map function that works like Python\'s built-in map().',
    details: ['Write `my_map(fn, *iterables)` that yields `fn(a, b, …)` with one item from each iterable', 'It stops at the **shortest** iterable, works with any iterable (generators too), and is **lazy**: nothing is computed until you ask for it', 'No built-in `map()`'],
    example: py`print(list(my_map(str.upper, ["a", "b"])))        # ['A', 'B']
print(list(my_map(lambda a, b: a + b, [1, 2, 3], [10, 20])))   # [11, 22]`,
    starter: py`def my_map(fn, *iterables):
    return []


print(list(my_map(str.upper, ["a", "b"])))`,
    solution: py`def my_map(fn, *iterables):
    iterators = [iter(it) for it in iterables]
    while True:
        args = []
        for it in iterators:
            try:
                args.append(next(it))
            except StopIteration:
                return
        yield fn(*args)


print(list(my_map(str.upper, ["a", "b"])))`,
    tests: [
      test('Maps one or more iterables', py`_eq(list(my_map(str.upper, ['a', 'b'])), ['A', 'B'], 'one iterable')
_eq(list(my_map(lambda a, b: a + b, [1, 2, 3], [10, 20])), [11, 22], 'two iterables, shortest wins')
_eq(list(my_map(abs, [])), [], 'empty')`),
      test('Is lazy', py`import itertools
calls = []
def f(x):
    calls.append(x)
    return x * 2
r = my_map(f, itertools.count())
_eq(calls, [], 'nothing should run before you ask for items')
_eq([next(r), next(r)], [0, 2], 'first two items of an endless input')
assert iter(r) is r, 'my_map should return an iterator (a generator), not a list'`),
      test('Doesn\'t use the built-in map()', py`_not_using('map')`),
    ],
    hints: ['A function with `yield` is a generator: it produces values one at a time, only when asked.', 'Turn each iterable into an iterator with `iter()`, and call `next()` on each; when any raises `StopIteration`, stop.'],
  }),
  q({
    n: 2, title: 'Your own filter() and for_each()', slug: 'custom-filter-foreach', topic: 'functional',
    summary: 'A lazy filter and a for_each that runs a function for its side effects.',
    question: 'Implement custom filter and for_each functions.',
    details: ['`my_filter(fn, iterable)` lazily yields the items for which `fn(item)` is truthy; if `fn` is `None`, it keeps truthy items (like `filter`)', '`for_each(fn, iterable)` calls `fn(item, index)` for each item and returns `None`', 'No built-in `filter()`'],
    example: py`print(list(my_filter(lambda n: n % 2, [1, 2, 3])))   # [1, 3]
for_each(lambda item, i: print(i, item), ["a", "b"])   # 0 a / 1 b`,
    starter: py`def my_filter(fn, iterable):
    return []


def for_each(fn, iterable):
    pass


print(list(my_filter(lambda n: n % 2, [1, 2, 3])))`,
    solution: py`def my_filter(fn, iterable):
    for item in iterable:
        if (item if fn is None else fn(item)):
            yield item


def for_each(fn, iterable):
    for index, item in enumerate(iterable):
        fn(item, index)


print(list(my_filter(lambda n: n % 2, [1, 2, 3])))`,
    tests: [
      test('Filters items', py`_eq(list(my_filter(lambda n: n % 2, [1, 2, 3])), [1, 3], 'odd numbers')
_eq(list(my_filter(None, [0, 1, '', 'a', None, []])), [1, 'a'], 'fn is None: truthy items')`),
      test('my_filter is lazy', py`import itertools
r = my_filter(lambda n: n > 2, itertools.count())
_eq(next(r), 3, 'first match from an endless input')`),
      test('for_each calls fn with item and index', py`seen = []
result = for_each(lambda item, i: seen.append((i, item)), 'ab')
_eq(seen, [(0, 'a'), (1, 'b')], 'calls')
_eq(result, None, 'return value')`),
      test('Doesn\'t use the built-in filter()', py`_not_using('filter')`),
    ],
    hints: ['A `for` loop with `yield item` inside an `if` is a lazy filter.', '`enumerate(iterable)` gives (index, item) pairs.'],
  }),
  q({
    n: 3, title: 'Your own reduce()', slug: 'custom-reduce', topic: 'functional',
    summary: 'Fold a sequence into one value, with and without a starting value.',
    question: 'Implement a custom reduce function, including support for an optional initial value.',
    details: ['`my_reduce(fn, iterable[, initial])` combines items left to right: `fn(fn(fn(initial, a), b), c)`', 'Without `initial`, the first item is the starting value', 'An empty iterable without `initial` raises `TypeError`; with `initial` it returns `initial`, **even if `initial` is `None`**', 'No `functools.reduce`'],
    example: py`print(my_reduce(lambda a, b: a + b, [1, 2, 3, 4]))       # 10
print(my_reduce(lambda a, b: a + [b * 2], [1, 2], []))   # [2, 4]`,
    starter: py`def my_reduce(fn, iterable, initial=None):
    return initial


print(my_reduce(lambda a, b: a + b, [1, 2, 3, 4]))`,
    solution: py`_MISSING = object()


def my_reduce(fn, iterable, initial=_MISSING):
    it = iter(iterable)
    if initial is _MISSING:
        try:
            value = next(it)
        except StopIteration:
            raise TypeError("my_reduce() of empty iterable with no initial value") from None
    else:
        value = initial
    for item in it:
        value = fn(value, item)
    return value


print(my_reduce(lambda a, b: a + b, [1, 2, 3, 4]))`,
    tests: [
      test('Reduces without an initial value', py`_eq(my_reduce(lambda a, b: a + b, [1, 2, 3, 4]), 10, 'sum')
_eq(my_reduce(lambda a, b: a * b, [5]), 5, 'one item')
_eq(my_reduce(lambda a, b: a - b, [10, 3, 2]), 5, 'left to right')`),
      test('Uses the initial value', py`_eq(my_reduce(lambda a, b: a + [b * 2], [1, 2], []), [2, 4], 'list builder')
_eq(my_reduce(lambda a, b: a + b, [], 7), 7, 'empty with initial')
_eq(my_reduce(lambda a, b: (a, b), [1], None), (None, 1), 'initial=None is a real starting value')`),
      test('Empty without initial raises TypeError', py`try:
    my_reduce(lambda a, b: a + b, [])
except TypeError:
    pass
else:
    raise AssertionError('my_reduce(fn, []) should raise TypeError')`),
      test('Doesn\'t use functools.reduce', py`assert 'functools' not in _source(), 'Write the loop yourself instead of functools.reduce'`),
    ],
    hints: ['To tell "no initial value" from "initial is None", use a unique marker: `_MISSING = object()` as the default.', 'Use `iter()` and `next()` to take the first item off when there is no initial value.'],
  }),
  q({
    n: 4, title: 'Preset arguments', slug: 'preset-arguments', topic: 'decorators',
    summary: 'A decorator that fixes some leading arguments, like functools.partial.',
    question: 'Write a decorator that binds preset positional arguments to a function while preserving its other arguments.',
    details: ['`@preset(*args, **kwargs)`: the decorated function is called with the preset positional arguments first, then the caller\'s', 'Keyword arguments merge too, and the caller\'s keywords win', 'Keep the function\'s name; no `functools.partial`'],
    example: py`@preset("Hello")
def greet(greeting, name, punctuation="!"):
    return f"{greeting}, {name}{punctuation}"

print(greet("Ana"))                    # Hello, Ana!
print(greet("Ben", punctuation="?"))   # Hello, Ben?`,
    starter: py`def preset(*preset_args, **preset_kwargs):
    def decorator(fn):
        return fn
    return decorator


@preset("Hello")
def greet(greeting, name, punctuation="!"):
    return f"{greeting}, {name}{punctuation}"


print(greet("Ana"))`,
    solution: py`import functools


def preset(*preset_args, **preset_kwargs):
    def decorator(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            return fn(*preset_args, *args, **{**preset_kwargs, **kwargs})
        return wrapper
    return decorator


@preset("Hello")
def greet(greeting, name, punctuation="!"):
    return f"{greeting}, {name}{punctuation}"


print(greet("Ana"))`,
    tests: [
      test('Preset positional arguments come first', py`@preset('Hello')
def greet(greeting, name, punctuation='!'):
    return greeting + ', ' + name + punctuation
_eq(greet('Ana'), 'Hello, Ana!', 'greet("Ana")')
_eq(greet('Ben', punctuation='?'), 'Hello, Ben?', 'with a keyword')`),
      test('Several presets and keywords', py`@preset(1, 2, sep='-')
def join(*parts, sep=','):
    return sep.join(str(p) for p in parts)
_eq(join(3), '1-2-3', 'join(3)')
_eq(join(3, sep='+'), '1+2+3', 'the caller\'s keyword wins')`),
      test('Keeps the name, no functools.partial', py`@preset(1)
def add(a, b):
    return a + b
_eq(add.__name__, 'add', '__name__')
_not_using('partial')`),
    ],
    hints: ['`fn(*preset_args, *args, **{**preset_kwargs, **kwargs})` combines both sets of arguments.'],
  }),
  q({
    n: 5, title: 'Call with an instance', slug: 'call-with-instance', topic: 'functional', minutes: 15,
    summary: 'Use any function as a method of any object, the way methods really work.',
    question: 'Write a utility that calls a function with a supplied instance and arguments, similar to explicitly invoking an instance method.',
    details: ['`call_with(fn, instance, *args, **kwargs)` calls `fn` with `instance` as its first argument (its `self`)', 'If `fn` is a **bound** method (already tied to another object), use its underlying function with the new instance instead'],
    example: py`class Dog:
    def __init__(self, name): self.name = name
    def speak(self, sound="Woof"): return f"{self.name} says {sound}"

class Cat:
    def __init__(self, name): self.name = name

print(call_with(Dog.speak, Cat("Tom"), "Meow"))   # Tom says Meow`,
    starter: py`def call_with(fn, instance, *args, **kwargs):
    return fn(*args, **kwargs)


class Dog:
    def __init__(self, name):
        self.name = name

    def speak(self, sound="Woof"):
        return f"{self.name} says {sound}"


class Cat:
    def __init__(self, name):
        self.name = name


print(call_with(Dog.speak, Cat("Tom"), "Meow"))`,
    solution: py`def call_with(fn, instance, *args, **kwargs):
    func = getattr(fn, "__func__", fn)
    return func(instance, *args, **kwargs)


class Dog:
    def __init__(self, name):
        self.name = name

    def speak(self, sound="Woof"):
        return f"{self.name} says {sound}"


class Cat:
    def __init__(self, name):
        self.name = name


print(call_with(Dog.speak, Cat("Tom"), "Meow"))`,
    tests: [
      test('Passes the instance as self', py`class Dog:
    def __init__(self, name): self.name = name
    def speak(self, sound='Woof'): return self.name + ' says ' + sound
class Cat:
    def __init__(self, name): self.name = name
_eq(call_with(Dog.speak, Cat('Tom'), 'Meow'), 'Tom says Meow', 'positional argument')
_eq(call_with(Dog.speak, Cat('Tom'), sound='Purr'), 'Tom says Purr', 'keyword argument')`),
      test('Works with plain functions', py`def describe(self, suffix):
    return type(self).__name__ + suffix
_eq(call_with(describe, 42, '!'), 'int!', 'plain function')`),
      test('Rebinds a bound method', py`class A:
    def __init__(self, v): self.v = v
    def get(self): return self.v
bound = A(1).get
_eq(call_with(bound, A(2)), 2, 'a method bound to A(1), called with A(2)')`),
    ],
    hints: ['A bound method keeps its plain function in `.__func__`.', '`getattr(fn, "__func__", fn)` gives you the plain function in both cases.'],
  }),
  q({
    n: 6, title: 'Call with a list of arguments', slug: 'apply-arguments', topic: 'functional', minutes: 10,
    summary: 'Unpack any iterable into a function call.',
    question: 'Write a utility that calls a function with an iterable of arguments.',
    details: ['`apply_args(fn, args=None, kwargs=None)` calls `fn(*args, **kwargs)`', '`args` can be any iterable, including a generator; `None` means no arguments'],
    example: py`print(apply_args(max, [3, 9, 4]))                     # 9
print(apply_args(round, (3.14159,), {"ndigits": 2}))     # 3.14`,
    starter: py`def apply_args(fn, args=None, kwargs=None):
    return fn(args)


print(apply_args(max, [3, 9, 4]))`,
    solution: py`def apply_args(fn, args=None, kwargs=None):
    return fn(*(args or ()), **(kwargs or {}))


print(apply_args(max, [3, 9, 4]))`,
    tests: [
      test('Unpacks the arguments', py`_eq(apply_args(max, [3, 9, 4]), 9, 'apply_args(max, [3, 9, 4])')
_eq(apply_args(round, (3.14159,), {'ndigits': 2}), 3.14, 'with kwargs')`),
      test('Generators and no arguments', py`_eq(apply_args(lambda *a: a, (n * n for n in range(3))), (0, 1, 4), 'a generator')
_eq(apply_args(lambda: 'none'), 'none', 'no arguments')`),
    ],
    hints: ['`fn(*args)` unpacks any iterable into separate arguments; `fn(**kwargs)` does the same for a dictionary.'],
  }),
  q({
    n: 7, title: 'Promise-like task', slug: 'promise-task', topic: 'asyncio', minutes: 35,
    summary: 'Chain async steps with then, catch and finally, like a JavaScript promise.',
    question: 'Implement a promise-like task abstraction using asyncio that supports chaining, error handling, and cleanup.',
    details: [
      '`Task(awaitable)` wraps a coroutine (or any awaitable); you can `await` a Task to get its result',
      '`then(fn)` returns a new Task whose result is `fn(result)`; `catch(fn)` returns a new Task that turns an exception into `fn(exc)`; `finally_(fn)` returns a new Task that calls `fn()` either way and keeps the original result or exception',
      'If `fn` returns an awaitable (for example it\'s an `async def`), wait for it; an exception skips `then` steps until a `catch`',
    ],
    example: py`result = await (Task(fetch_user())
    .then(lambda user: user["name"])
    .catch(lambda e: "anonymous")
    .finally_(lambda: print("done")))`,
    starter: py`import asyncio


class Task:
    def __init__(self, awaitable):
        self._awaitable = awaitable

    def __await__(self):
        return self._awaitable.__await__()


async def answer():
    return 41


print(await Task(answer()))`,
    solution: py`import asyncio
import inspect


async def _resolve(value):
    while inspect.isawaitable(value):
        value = await value
    return value


class Task:
    def __init__(self, awaitable):
        self._future = asyncio.ensure_future(_resolve(awaitable))

    def __await__(self):
        return self._future.__await__()

    def then(self, fn):
        async def step():
            return await _resolve(fn(await self))
        return Task(step())

    def catch(self, fn):
        async def step():
            try:
                return await self
            except Exception as e:
                return await _resolve(fn(e))
        return Task(step())

    def finally_(self, fn):
        async def step():
            try:
                return await self
            finally:
                await _resolve(fn())
        return Task(step())


async def answer():
    return 41


print(await Task(answer()).then(lambda n: n + 1))`,
    tests: [
      test('Await and chain with then', py`async def answer():
    return 41
_eq(await Task(answer()), 41, 'await Task(...)')
_eq(await Task(answer()).then(lambda n: n + 1).then(str), '42', 'two then steps')`),
      test('then accepts async functions', py`import asyncio
async def answer():
    return 2
async def double(n):
    await asyncio.sleep(0.01)
    return n * 2
_eq(await Task(answer()).then(double), 4, 'async then')`),
      test('Errors skip then and reach catch', py`async def boom():
    raise ValueError('bad')
skipped = []
r = await Task(boom()).then(lambda v: skipped.append(v)).catch(lambda e: 'caught ' + str(e))
_eq(r, 'caught bad', 'result after catch')
_eq(skipped, [], 'then steps after an error should not run')`),
      test('finally_ runs either way and keeps the outcome', py`log = []
async def ok():
    return 'ok'
async def boom():
    raise KeyError('k')
_eq(await Task(ok()).finally_(lambda: log.append('a')), 'ok', 'result kept')
try:
    await Task(boom()).finally_(lambda: log.append('b'))
except KeyError:
    pass
else:
    raise AssertionError('finally_ should keep the exception')
_eq(log, ['a', 'b'], 'cleanup calls')`),
    ],
    hints: ['Wrap the work in `asyncio.ensure_future(...)` so it starts straight away and can be awaited by several steps.', 'Each method can build its next step as a small `async def` that awaits `self` and returns a new Task.', '`inspect.isawaitable(value)` tells you whether a callback returned something to await.'],
  }),
  q({
    n: 8, title: 'Your own gather()', slug: 'custom-gather', topic: 'asyncio', minutes: 25,
    summary: 'Run awaitables together and collect results in order, stopping at the first failure.',
    question: 'Implement behavior similar to asyncio.gather() for a list of awaitable tasks.',
    details: ['`async def my_gather(*awaitables)` runs them concurrently and returns a list of results in the order given', 'If one raises, cancel the ones still running and raise that exception', 'No `asyncio.gather`, `asyncio.wait` or `TaskGroup`'],
    example: py`print(await my_gather(slow("a"), fast("b")))   # ['a', 'b'] in about the time of the slowest`,
    starter: py`import asyncio


async def my_gather(*awaitables):
    return [await a for a in awaitables]


async def nap(value, seconds):
    await asyncio.sleep(seconds)
    return value


print(await my_gather(nap("a", 0.2), nap("b", 0.1)))`,
    solution: py`import asyncio


async def my_gather(*awaitables):
    tasks = [asyncio.ensure_future(a) for a in awaitables]
    if not tasks:
        return []
    finished = asyncio.get_event_loop().create_future()
    remaining = len(tasks)

    def on_done(task):
        nonlocal remaining
        remaining -= 1
        if finished.done():
            return
        if not task.cancelled() and task.exception() is not None:
            finished.set_exception(task.exception())
        elif remaining == 0:
            finished.set_result(None)

    for task in tasks:
        task.add_done_callback(on_done)
    try:
        await finished
    except BaseException:
        for task in tasks:
            if not task.done():
                task.cancel()
        raise
    return [task.result() for task in tasks]


async def nap(value, seconds):
    await asyncio.sleep(seconds)
    return value


print(await my_gather(nap("a", 0.2), nap("b", 0.1)))`,
    tests: [
      test('Results in order, run concurrently', py`import asyncio
async def nap(value, seconds):
    await asyncio.sleep(seconds)
    return value
loop = asyncio.get_event_loop()
start = loop.time()
_eq(await my_gather(nap('a', 0.15), nap('b', 0.05), nap('c', 0.1)), ['a', 'b', 'c'], 'results')
took = loop.time() - start
assert took < 0.28, 'took ' + str(round(took, 2)) + 's: start every awaitable before waiting for any'
_eq(await my_gather(), [], 'no awaitables')`),
      test('Raises the error and cancels the rest', py`import asyncio
cancelled = []
async def slow():
    try:
        await asyncio.sleep(1)
    except asyncio.CancelledError:
        cancelled.append('slow')
        raise
async def boom():
    await asyncio.sleep(0.02)
    raise ValueError('boom')
try:
    await my_gather(slow(), boom())
except ValueError as e:
    _eq(str(e), 'boom', 'the error')
else:
    raise AssertionError('my_gather should raise the error')
await asyncio.sleep(0.01)
_eq(cancelled, ['slow'], 'cancelled tasks')`),
      test('Doesn\'t use gather, wait or TaskGroup', py`_not_using('gather', 'wait', 'TaskGroup')`),
    ],
    hints: ['`asyncio.ensure_future(a)` starts each awaitable as a task straight away.', 'Awaiting the tasks in order would notice a failure late. Instead, give every task a done-callback that reports the first error (or "all done") through one future you await.', 'When an error arrives, cancel the tasks still running and re-raise.'],
  }),
  q({
    n: 9, title: 'First completed', slug: 'first-completed', topic: 'asyncio', minutes: 25,
    summary: 'Wait until any one of several tasks finishes, like asyncio.wait(FIRST_COMPLETED).',
    question: 'Implement behavior similar to asyncio.wait(..., return_when=FIRST_COMPLETED) for a list of awaitable tasks.',
    details: ['`async def first_completed(awaitables)` starts them all and returns `(done, pending)`: two sets of tasks', 'It returns as soon as at least one task finishes (successfully or with an error); the rest keep running in `pending`', 'No `asyncio.wait`, `as_completed` or `gather`; hint: `task.add_done_callback`'],
    example: py`done, pending = await first_completed([nap("slow", 1), nap("fast", 0.1)])
print([t.result() for t in done])   # ['fast']`,
    starter: py`import asyncio


async def first_completed(awaitables):
    tasks = {asyncio.ensure_future(a) for a in awaitables}
    return set(), tasks


async def nap(value, seconds):
    await asyncio.sleep(seconds)
    return value


done, pending = await first_completed([nap("slow", 1), nap("fast", 0.1)])
print([t.result() for t in done])`,
    solution: py`import asyncio


async def first_completed(awaitables):
    tasks = [asyncio.ensure_future(a) for a in awaitables]
    if not tasks:
        return set(), set()
    signal = asyncio.get_event_loop().create_future()

    def on_done(_task):
        if not signal.done():
            signal.set_result(None)

    for task in tasks:
        task.add_done_callback(on_done)
    await signal
    for task in tasks:
        task.remove_done_callback(on_done)
    done = {t for t in tasks if t.done()}
    return done, set(tasks) - done


async def nap(value, seconds):
    await asyncio.sleep(seconds)
    return value


done, pending = await first_completed([nap("slow", 1), nap("fast", 0.1)])
print([t.result() for t in done])
for t in pending:
    t.cancel()`,
    tests: [
      test('Returns when the first task finishes', py`import asyncio
async def nap(v, s):
    await asyncio.sleep(s)
    return v
loop = asyncio.get_event_loop()
start = loop.time()
done, pending = await first_completed([nap('slow', 0.5), nap('fast', 0.03)])
took = loop.time() - start
_eq([t.result() for t in done], ['fast'], 'done results')
_eq(len(pending), 1, 'number still pending')
assert took < 0.3, 'it waited ' + str(round(took, 2)) + 's: return as soon as one finishes'
for t in pending:
    t.cancel()`),
      test('An error counts as finished', py`import asyncio
async def boom():
    raise RuntimeError('x')
async def slow():
    await asyncio.sleep(0.5)
done, pending = await first_completed([slow(), boom()])
_eq(len(done), 1, 'done count')
assert isinstance(next(iter(done)).exception(), RuntimeError), 'the failed task should be in done'
for t in pending:
    t.cancel()`),
      test('Doesn\'t use asyncio.wait, as_completed or gather', py`_not_using('wait', 'as_completed', 'gather')`),
    ],
    hints: ['Create one future with `loop.create_future()` and await it.', 'Give every task a done-callback that sets that future\'s result (only the first time).'],
  }),
  q({
    n: 10, title: 'Settle all tasks', slug: 'settle-all', topic: 'asyncio', minutes: 20,
    summary: 'Wait for every task and report each success or failure, like Promise.allSettled.',
    question: 'Implement a function that waits for several asynchronous tasks and returns each task\'s success result or exception.',
    details: ['`async def settle_all(awaitables)` runs them concurrently and waits for **all** of them', 'Return a list in the order given: `("ok", value)` for a success, `("error", exception)` for a failure', 'One failure never stops the others'],
    example: py`print(await settle_all([ok(), fails()]))
# [('ok', 1), ('error', ValueError('bad'))]`,
    starter: py`import asyncio


async def settle_all(awaitables):
    return [("ok", await a) for a in awaitables]


async def ok():
    return 1


async def fails():
    raise ValueError("bad")


print(await settle_all([ok(), fails()]))`,
    solution: py`import asyncio


async def _settle(awaitable):
    try:
        return ("ok", await awaitable)
    except Exception as e:
        return ("error", e)


async def settle_all(awaitables):
    tasks = [asyncio.ensure_future(_settle(a)) for a in awaitables]
    return [await task for task in tasks]


async def ok():
    return 1


async def fails():
    raise ValueError("bad")


print(await settle_all([ok(), fails()]))`,
    tests: [
      test('Reports successes and failures in order', py`async def ok():
    return 1
async def fails():
    raise ValueError('bad')
r = await settle_all([ok(), fails(), ok()])
_eq([kind for kind, _ in r], ['ok', 'error', 'ok'], 'kinds')
_eq(r[0][1], 1, 'first value')
assert isinstance(r[1][1], ValueError) and str(r[1][1]) == 'bad', 'the second item should hold the ValueError'`),
      test('Waits for everything, concurrently', py`import asyncio
finished = []
async def nap(v, s):
    await asyncio.sleep(s)
    finished.append(v)
    return v
async def early_fail():
    raise RuntimeError('early')
loop = asyncio.get_event_loop()
start = loop.time()
r = await settle_all([nap('a', 0.1), early_fail(), nap('b', 0.1)])
took = loop.time() - start
_eq(sorted(finished), ['a', 'b'], 'tasks that finished despite the failure')
assert took < 0.18, 'took ' + str(round(took, 2)) + 's: run them concurrently'`),
    ],
    hints: ['Wrap each awaitable in a small coroutine that catches its exception and returns a tuple.', 'Start all the wrappers as tasks first, then await them in order.'],
  }),
  q({
    n: 11, title: 'Task pool', slug: 'task-pool', topic: 'asyncio', minutes: 25,
    summary: 'Run many async jobs with at most n running at the same time.',
    question: 'Implement an asynchronous task pool that runs at most n tasks at the same time.',
    details: ['`TaskPool(limit)` with `async def run_all(self, factories)`: `factories` are async functions with no arguments', 'Never more than `limit` run at once; a new one starts as soon as a slot frees up', 'Return the results in the order of `factories`; `limit` below 1 raises `ValueError`'],
    example: py`pool = TaskPool(2)
print(await pool.run_all([job(1), job(2), job(3)]))   # at most 2 at a time`,
    starter: py`import asyncio


class TaskPool:
    def __init__(self, limit):
        self.limit = limit

    async def run_all(self, factories):
        return list(await asyncio.gather(*(f() for f in factories)))


def job(n):
    async def run():
        await asyncio.sleep(0.1)
        return n * 10
    return run


print(await TaskPool(2).run_all([job(1), job(2), job(3)]))`,
    solution: py`import asyncio


class TaskPool:
    def __init__(self, limit):
        if limit < 1:
            raise ValueError("limit must be at least 1")
        self.limit = limit

    async def run_all(self, factories):
        semaphore = asyncio.Semaphore(self.limit)

        async def run_one(factory):
            async with semaphore:
                return await factory()

        return list(await asyncio.gather(*(run_one(f) for f in factories)))


def job(n):
    async def run():
        await asyncio.sleep(0.1)
        return n * 10
    return run


print(await TaskPool(2).run_all([job(1), job(2), job(3)]))`,
    tests: [
      test('Never runs more than the limit', py`import asyncio
running = [0]
peak = [0]
def job(n):
    async def run():
        running[0] += 1
        peak[0] = max(peak[0], running[0])
        await asyncio.sleep(0.03)
        running[0] -= 1
        return n
    return run
r = await TaskPool(3).run_all([job(i) for i in range(10)])
_eq(r, list(range(10)), 'results in order')
_eq(peak[0], 3, 'most tasks running at once')`),
      test('Starts the next one as soon as a slot frees', py`import asyncio
def job(s):
    async def run():
        await asyncio.sleep(s)
        return s
    return run
loop = asyncio.get_event_loop()
start = loop.time()
await TaskPool(2).run_all([job(0.2), job(0.05), job(0.05), job(0.05)])
took = loop.time() - start
assert took < 0.3, 'took ' + str(round(took, 2)) + 's: while the slow job runs, the other slot should keep working'`),
      test('Rejects a limit below 1', py`try:
    TaskPool(0)
except ValueError:
    pass
else:
    raise AssertionError('TaskPool(0) should raise ValueError')`),
    ],
    hints: ['`asyncio.Semaphore(limit)` lets only `limit` coroutines inside `async with semaphore:` at once.', 'Wrap each factory in a coroutine that acquires the semaphore, then gather them all.'],
  }),
  q({
    n: 12, title: 'Limit concurrent requests', slug: 'limit-requests', topic: 'asyncio', minutes: 20,
    summary: 'Wrap an API function so callers can\'t overload the server.',
    question: 'Implement a function that limits how many API requests can run concurrently.',
    details: ['`limit_concurrency(request, max_concurrent)` returns a new async function with the same arguments as `request`', 'However many callers use it at once, at most `max_concurrent` calls of `request` run at the same time; the rest wait their turn', 'Errors from `request` reach the caller and free the slot'],
    example: py`limited = limit_concurrency(fetch_user, 2)
users = await asyncio.gather(*(limited(i) for i in range(10)))   # 2 requests at a time`,
    starter: py`import asyncio


def limit_concurrency(request, max_concurrent):
    return request


async def fetch_user(user_id):
    await asyncio.sleep(0.1)
    return {"id": user_id}


limited = limit_concurrency(fetch_user, 2)
print(await asyncio.gather(*(limited(i) for i in range(4))))`,
    solution: py`import asyncio
import functools


def limit_concurrency(request, max_concurrent):
    semaphore = asyncio.Semaphore(max_concurrent)

    @functools.wraps(request)
    async def limited(*args, **kwargs):
        async with semaphore:
            return await request(*args, **kwargs)

    return limited


async def fetch_user(user_id):
    await asyncio.sleep(0.1)
    return {"id": user_id}


limited = limit_concurrency(fetch_user, 2)
print(await asyncio.gather(*(limited(i) for i in range(4))))`,
    tests: [
      test('At most max_concurrent at once', py`import asyncio
running, peak = [0], [0]
async def req(i, scale=1):
    running[0] += 1
    peak[0] = max(peak[0], running[0])
    await asyncio.sleep(0.02)
    running[0] -= 1
    return i * scale
limited = limit_concurrency(req, 2)
r = await asyncio.gather(*(limited(i, scale=10) for i in range(8)))
_eq(list(r), [i * 10 for i in range(8)], 'results')
_eq(peak[0], 2, 'most requests at once')`),
      test('Errors reach the caller and free the slot', py`import asyncio
async def req(i):
    await asyncio.sleep(0.01)
    if i == 0:
        raise ConnectionError('down')
    return i
limited = limit_concurrency(req, 1)
try:
    await limited(0)
except ConnectionError:
    pass
else:
    raise AssertionError('the error should reach the caller')
_eq(await limited(5), 5, 'a call after the error (the slot was freed)')`),
    ],
    hints: ['Create one `asyncio.Semaphore(max_concurrent)` shared by every call of the wrapper.', '`async with semaphore:` releases the slot even when the request raises.'],
  }),
  q({
    n: 13, title: 'Cancellable task', slug: 'cancellable-task', topic: 'asyncio', minutes: 20,
    summary: 'Wrap an async job with start, cancel and a status you can inspect.',
    question: 'Implement a cancellable asynchronous task using asyncio task cancellation.',
    details: [
      '`CancellableTask(factory)`: `factory` is an async function with no arguments; `status` starts as `"pending"`',
      '`start()` runs it (status `"running"`); when it ends, status becomes `"done"`, or `"failed"` if it raised',
      '`cancel()` stops a running task, sets status `"cancelled"` and returns `True`; it returns `False` if there\'s nothing to cancel',
      '`async def result()` waits for and returns the result; for a cancelled task it raises `asyncio.CancelledError`',
    ],
    example: py`job = CancellableTask(download)
job.start()
job.cancel()
print(job.status)   # cancelled`,
    starter: py`import asyncio


class CancellableTask:
    def __init__(self, factory):
        self.factory = factory
        self.status = "pending"

    def start(self):
        pass

    def cancel(self):
        return False

    async def result(self):
        return await self.factory()


async def download():
    await asyncio.sleep(1)
    return "file"


job = CancellableTask(download)
job.start()
print(job.cancel(), job.status)`,
    solution: py`import asyncio


class CancellableTask:
    def __init__(self, factory):
        self.factory = factory
        self.status = "pending"
        self._task = None

    def start(self):
        if self._task is None:
            self.status = "running"
            self._task = asyncio.ensure_future(self._run())

    async def _run(self):
        try:
            value = await self.factory()
        except asyncio.CancelledError:
            self.status = "cancelled"
            raise
        except Exception:
            self.status = "failed"
            raise
        self.status = "done"
        return value

    def cancel(self):
        if self._task is None or self._task.done():
            return False
        self._task.cancel()
        self.status = "cancelled"
        return True

    async def result(self):
        self.start()
        return await self._task


async def download():
    await asyncio.sleep(1)
    return "file"


job = CancellableTask(download)
job.start()
print(job.cancel(), job.status)`,
    tests: [
      test('Runs to completion', py`import asyncio
async def work():
    await asyncio.sleep(0.02)
    return 'ok'
t = CancellableTask(work)
_eq(t.status, 'pending', 'before start')
t.start()
_eq(t.status, 'running', 'after start')
_eq(await t.result(), 'ok', 'result')
_eq(t.status, 'done', 'after finishing')
_eq(t.cancel(), False, 'cancel() after it finished')`),
      test('Cancels a running task', py`import asyncio
stopped = []
async def work():
    try:
        await asyncio.sleep(1)
    except asyncio.CancelledError:
        stopped.append(True)
        raise
t = CancellableTask(work)
t.start()
await asyncio.sleep(0.01)
_eq(t.cancel(), True, 'cancel()')
_eq(t.status, 'cancelled', 'status')
try:
    await t.result()
except asyncio.CancelledError:
    pass
else:
    raise AssertionError('result() of a cancelled task should raise CancelledError')
_eq(stopped, [True], 'the work was really stopped')`),
      test('Failures and cancelling before start', py`import asyncio
async def bad():
    raise ValueError('x')
t = CancellableTask(bad)
_eq(t.cancel(), False, 'cancel() before start')
t.start()
try:
    await t.result()
except ValueError:
    pass
_eq(t.status, 'failed', 'status after an error')`),
    ],
    hints: ['Keep the asyncio task from `asyncio.ensure_future(...)`; `task.cancel()` stops it at its next `await`.', 'Run the factory inside your own coroutine so you can update `status` in `try` / `except` / `else`.'],
  }),
  q({
    n: 14, title: 'Timeout wrapper', slug: 'timeout-wrapper', topic: 'asyncio', minutes: 20,
    summary: 'Give up on slow work after a deadline, and stop the work too.',
    question: 'Implement a timeout wrapper that raises an exception if an asynchronous operation takes too long.',
    details: ['`async def with_timeout(awaitable, seconds)` returns the result if it finishes in time', 'Otherwise it cancels the operation and raises the built-in `TimeoutError`', 'Errors from the operation itself pass through unchanged; no `asyncio.wait_for` or `asyncio.timeout`'],
    example: py`print(await with_timeout(nap(0.1), 1))   # finishes in time
await with_timeout(nap(5), 0.5)           # TimeoutError`,
    starter: py`import asyncio


async def with_timeout(awaitable, seconds):
    return await awaitable


async def nap(seconds):
    await asyncio.sleep(seconds)
    return "woke up"


print(await with_timeout(nap(0.1), 1))`,
    solution: py`import asyncio


async def with_timeout(awaitable, seconds):
    task = asyncio.ensure_future(awaitable)
    timed_out = False

    def expire():
        nonlocal timed_out
        if not task.done():
            timed_out = True
            task.cancel()

    handle = asyncio.get_event_loop().call_later(seconds, expire)
    try:
        return await task
    except asyncio.CancelledError:
        if timed_out:
            raise TimeoutError(f"Timed out after {seconds}s") from None
        raise
    finally:
        handle.cancel()


async def nap(seconds):
    await asyncio.sleep(seconds)
    return "woke up"


print(await with_timeout(nap(0.1), 1))`,
    tests: [
      test('Returns results that arrive in time', py`import asyncio
async def nap(s):
    await asyncio.sleep(s)
    return 'woke'
_eq(await with_timeout(nap(0.02), 1), 'woke', 'result')`),
      test('Raises TimeoutError and stops the work', py`import asyncio
stopped = []
async def slow():
    try:
        await asyncio.sleep(1)
    except asyncio.CancelledError:
        stopped.append(True)
        raise
loop = asyncio.get_event_loop()
start = loop.time()
try:
    await with_timeout(slow(), 0.05)
except TimeoutError:
    pass
else:
    raise AssertionError('with_timeout should raise TimeoutError')
assert loop.time() - start < 0.3, 'it should give up after about 0.05s'
_eq(stopped, [True], 'the slow work was cancelled')`),
      test('Passes errors through', py`async def bad():
    raise KeyError('k')
try:
    await with_timeout(bad(), 1)
except KeyError:
    pass
else:
    raise AssertionError('the KeyError should pass through')`),
      test('Doesn\'t use wait_for or asyncio.timeout', py`_not_using('wait_for', 'timeout')`),
    ],
    hints: ['Start the work as a task, and schedule `task.cancel()` with `loop.call_later(seconds, ...)`.', 'Remember whether **your** timer did the cancelling, so you can turn that `CancelledError` into `TimeoutError`.', 'Cancel the timer in `finally` when the work finishes first.'],
  }),
  q({
    n: 15, title: 'Retry with exponential backoff', slug: 'retry-backoff', topic: 'asyncio', minutes: 20,
    summary: 'Wait longer after each failure, up to a maximum delay.',
    question: 'Implement a retry function with exponential backoff and a maximum delay.',
    details: ['`async def retry_with_backoff(operation, attempts, base_delay, max_delay, sleep=asyncio.sleep)`', 'After failure number k (1, 2, …) wait `min(base_delay * 2 ** (k - 1), max_delay)` seconds using `await sleep(delay)`, then try again', 'Return the first success; after the last failure raise its exception (no wait after the last attempt)'],
    example: py`# base 0.1, max 0.5: waits 0.1, 0.2, 0.4, 0.5, 0.5 …
await retry_with_backoff(call_api, attempts=6, base_delay=0.1, max_delay=0.5)`,
    starter: py`import asyncio


async def retry_with_backoff(operation, attempts, base_delay, max_delay, sleep=asyncio.sleep):
    return await operation()


async def call_api():
    return "ok"


print(await retry_with_backoff(call_api, 3, 0.1, 1))`,
    solution: py`import asyncio


async def retry_with_backoff(operation, attempts, base_delay, max_delay, sleep=asyncio.sleep):
    for attempt in range(1, attempts + 1):
        try:
            return await operation()
        except Exception:
            if attempt == attempts:
                raise
            await sleep(min(base_delay * 2 ** (attempt - 1), max_delay))


async def call_api():
    return "ok"


print(await retry_with_backoff(call_api, 3, 0.1, 1))`,
    tests: [
      test('Waits longer each time, up to the maximum', py`delays = []
async def fake_sleep(d):
    delays.append(d)
calls = []
async def op():
    calls.append(1)
    if len(calls) < 6:
        raise ConnectionError('x')
    return 'ok'
_eq(await retry_with_backoff(op, 6, 0.1, 0.5, sleep=fake_sleep), 'ok', 'result')
_eq([round(d, 3) for d in delays], [0.1, 0.2, 0.4, 0.5, 0.5], 'delays')`),
      test('Raises after the last attempt without waiting again', py`delays = []
async def fake_sleep(d):
    delays.append(d)
async def op():
    raise TimeoutError('slow')
try:
    await retry_with_backoff(op, 3, 1, 10, sleep=fake_sleep)
except TimeoutError:
    pass
else:
    raise AssertionError('should raise after 3 failed attempts')
_eq(delays, [1, 2], 'delays (none after the last attempt)')`),
      test('No waiting when it succeeds first time', py`delays = []
async def fake_sleep(d):
    delays.append(d)
async def op():
    return 5
_eq(await retry_with_backoff(op, 3, 1, 10, sleep=fake_sleep), 5, 'result')
_eq(delays, [], 'delays')`),
    ],
    hints: ['Number the attempts from 1; the delay after attempt k is `base_delay * 2 ** (k - 1)`, capped with `min(..., max_delay)`.', 'Use the `sleep` parameter (not `asyncio.sleep` directly) so tests can record the delays.'],
  }),
  q({
    n: 16, title: 'Debounce with options', slug: 'debounce-options', topic: 'asyncio', minutes: 35,
    summary: 'A full debounce: run at the start, at the end, or both, and cancel pending calls.',
    question: 'Implement a debounce decorator with leading, trailing, and cancel options.',
    details: [
      '`debounce(wait, leading=False, trailing=True)`: a burst is a series of calls with less than `wait` seconds between them',
      '`leading=True` runs on the **first** call of a burst; `trailing=True` runs `wait` seconds after the **last** call, with its arguments',
      'With both on, the trailing run happens only if there was more than one call in the burst',
      'The decorated function has a `cancel()` method that drops a pending trailing run and ends the burst',
    ],
    example: py`@debounce(0.2, leading=True, trailing=True)
def save(text):
    print("saving", text)

save("a"); save("ab"); save("abc")   # saving a (now), saving abc (0.2s later)`,
    starter: py`import asyncio


def debounce(wait, leading=False, trailing=True):
    def decorator(fn):
        fn.cancel = lambda: None
        return fn
    return decorator`,
    solution: py`import asyncio
import functools


def debounce(wait, leading=False, trailing=True):
    def decorator(fn):
        timer = None
        pending_args = None

        def end_of_burst():
            nonlocal timer, pending_args
            timer = None
            if trailing and pending_args is not None:
                args, kwargs = pending_args
                pending_args = None
                fn(*args, **kwargs)
            pending_args = None

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            nonlocal timer, pending_args
            first_call = timer is None
            if timer is not None:
                timer.cancel()
            if first_call and leading:
                fn(*args, **kwargs)
            else:
                pending_args = (args, kwargs)
            timer = asyncio.get_event_loop().call_later(wait, end_of_burst)

        def cancel():
            nonlocal timer, pending_args
            if timer is not None:
                timer.cancel()
            timer = None
            pending_args = None

        wrapper.cancel = cancel
        return wrapper
    return decorator`,
    tests: [
      test('Trailing (the default)', py`import asyncio
seen = []
@debounce(0.05)
def f(x):
    seen.append(x)
f(1); f(2); f(3)
_eq(seen, [], 'nothing runs straight away')
await asyncio.sleep(0.12)
_eq(seen, [3], 'after the burst')`),
      test('Leading only', py`import asyncio
seen = []
@debounce(0.05, leading=True, trailing=False)
def f(x):
    seen.append(x)
f(1); f(2); f(3)
_eq(seen, [1], 'runs on the first call')
await asyncio.sleep(0.12)
_eq(seen, [1], 'no trailing run')
f(4)
_eq(seen, [1, 4], 'a new burst runs again')`),
      test('Leading and trailing', py`import asyncio
seen = []
@debounce(0.05, leading=True, trailing=True)
def f(x):
    seen.append(x)
f('a'); f('b'); f('c')
await asyncio.sleep(0.12)
_eq(seen, ['a', 'c'], 'first and last of a burst')
f('solo')
await asyncio.sleep(0.12)
_eq(seen, ['a', 'c', 'solo'], 'a single call runs once, not twice')`),
      test('cancel() drops the pending call', py`import asyncio
seen = []
@debounce(0.05)
def f(x):
    seen.append(x)
f(1)
f.cancel()
await asyncio.sleep(0.12)
_eq(seen, [], 'after cancel()')`),
    ],
    hints: ['A burst is "a timer is pending". The first call of a burst is when no timer is pending.', 'Store the latest arguments for the trailing run; clear them after a leading run so a single call doesn\'t run twice.', 'Functions are objects: `wrapper.cancel = cancel` attaches a method.'],
  }),
  q({
    n: 17, title: 'Throttle with options', slug: 'throttle-options', topic: 'asyncio', minutes: 35,
    summary: 'Run at most once per window, at its start, its end, or both.',
    question: 'Implement a throttle decorator with leading, trailing, and cancel options.',
    details: [
      '`throttle(interval, leading=True, trailing=True)`: the function runs at most once per `interval` seconds',
      '`leading=True` runs the first call immediately and opens a window; calls inside the window are remembered',
      '`trailing=True` runs once at the end of the window with the **latest** remembered arguments (if there were calls), which opens a new window',
      'With `leading=False`, the first call opens a window and runs at its end; `cancel()` drops anything pending and closes the window',
    ],
    example: py`@throttle(0.1)
def on_scroll(y):
    print("scroll", y)

for y in range(10):
    on_scroll(y)   # scroll 0 now, scroll 9 at the end of the window`,
    starter: py`import asyncio


def throttle(interval, leading=True, trailing=True):
    def decorator(fn):
        fn.cancel = lambda: None
        return fn
    return decorator`,
    solution: py`import asyncio
import functools


def throttle(interval, leading=True, trailing=True):
    def decorator(fn):
        timer = None
        pending = None

        def window_end():
            nonlocal timer, pending
            timer = None
            if trailing and pending is not None:
                args, kwargs = pending
                pending = None
                fn(*args, **kwargs)
                timer = asyncio.get_event_loop().call_later(interval, window_end)
            pending = None

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            nonlocal timer, pending
            if timer is None:
                timer = asyncio.get_event_loop().call_later(interval, window_end)
                if leading:
                    fn(*args, **kwargs)
                    return
            pending = (args, kwargs)

        def cancel():
            nonlocal timer, pending
            if timer is not None:
                timer.cancel()
            timer = None
            pending = None

        wrapper.cancel = cancel
        return wrapper
    return decorator`,
    tests: [
      test('Leading and trailing (the default)', py`import asyncio
seen = []
@throttle(0.06)
def f(x):
    seen.append(x)
for i in range(5):
    f(i)
_eq(seen, [0], 'runs immediately')
await asyncio.sleep(0.09)
_eq(seen, [0, 4], 'latest call at the end of the window')
await asyncio.sleep(0.1)
_eq(seen, [0, 4], 'nothing more without new calls')`),
      test('Leading only', py`import asyncio
seen = []
@throttle(0.05, trailing=False)
def f(x):
    seen.append(x)
f(1); f(2)
await asyncio.sleep(0.08)
f(3)
_eq(seen, [1, 3], 'calls inside the window are dropped')`),
      test('Trailing only', py`import asyncio
seen = []
@throttle(0.05, leading=False)
def f(x):
    seen.append(x)
f(1); f(2)
_eq(seen, [], 'nothing straight away')
await asyncio.sleep(0.08)
_eq(seen, [2], 'runs at the end of the window')`),
      test('cancel() drops the pending call', py`import asyncio
seen = []
@throttle(0.05)
def f(x):
    seen.append(x)
f(1); f(2)
f.cancel()
await asyncio.sleep(0.08)
_eq(seen, [1], 'after cancel()')
f(3)
_eq(seen, [1, 3], 'a call after cancel() runs straight away')`),
    ],
    hints: ['"A window is open" means a timer is pending.', 'At the end of the window, if trailing and there\'s a pending call, run it and open a new window.'],
  }),
  q({
    n: 18, title: 'Memoize with any arguments', slug: 'memoize-args', topic: 'decorators', minutes: 25,
    summary: 'A cache that handles several arguments and keywords, with a custom key option.',
    question: 'Implement memoization that supports multiple arguments and a configurable cache key.',
    details: [
      '`memoize(key=None)` is a decorator factory: use it as `@memoize()` or `@memoize(key=...)`',
      'By default the cache key is built from all positional and keyword arguments, and keyword order doesn\'t matter',
      'A custom `key(*args, **kwargs)` returns the cache key instead (useful for unhashable arguments)',
      'The decorated function has `.cache` (the dictionary) and `.clear()`',
    ],
    example: py`@memoize()
def area(w, h, unit="m"):
    return f"{w * h}{unit}"

@memoize(key=lambda user: user["id"])
def load(user):
    ...`,
    starter: py`def memoize(key=None):
    def decorator(fn):
        return fn
    return decorator`,
    solution: py`import functools


def memoize(key=None):
    def decorator(fn):
        cache = {}

        def make_key(args, kwargs):
            if key is not None:
                return key(*args, **kwargs)
            return (args, frozenset(kwargs.items()))

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            k = make_key(args, kwargs)
            if k not in cache:
                cache[k] = fn(*args, **kwargs)
            return cache[k]

        wrapper.cache = cache
        wrapper.clear = cache.clear
        return wrapper
    return decorator`,
    tests: [
      test('Caches by all arguments', py`calls = []
@memoize()
def area(w, h, unit='m'):
    calls.append((w, h, unit))
    return str(w * h) + unit
_eq([area(2, 3), area(2, 3), area(3, 2), area(2, 3, unit='cm'), area(2, 3, unit='cm')], ['6m', '6m', '6m', '6cm', '6cm'], 'results')
_eq(len(calls), 3, 'computations')`),
      test('Keyword order doesn\'t matter', py`calls = []
@memoize()
def f(a=1, b=2):
    calls.append(1)
    return a + b
f(a=5, b=6); f(b=6, a=5)
_eq(len(calls), 1, 'computations')`),
      test('A custom key', py`calls = []
@memoize(key=lambda user: user['id'])
def load(user):
    calls.append(user['id'])
    return user['name'].upper()
_eq(load({'id': 1, 'name': 'ana'}), 'ANA', 'first call')
_eq(load({'id': 1, 'name': 'changed'}), 'ANA', 'same id: cached')
_eq(calls, [1], 'computations')`),
      test('cache and clear()', py`@memoize()
def sq(n):
    return n * n
sq(3)
_eq(len(sq.cache), 1, 'cache size')
sq.clear()
_eq(len(sq.cache), 0, 'after clear()')`),
    ],
    hints: ['`(args, frozenset(kwargs.items()))` is hashable and ignores keyword order.', 'Attach attributes to the wrapper: `wrapper.cache = cache`.'],
  }),
  q({
    n: 19, title: 'LRU cache', slug: 'lru-cache', topic: 'data-structures', minutes: 25,
    summary: 'A fixed-size cache that throws out the least recently used entry.',
    question: 'Implement an LRU cache with get and put methods.',
    details: ['`LRUCache(capacity)`; `get(key, default=None)` returns the value or `default`; `put(key, value)` stores it', 'Reading or writing a key makes it the **most recently used**', 'When a new key would go over capacity, remove the least recently used one; both operations should be fast (no scanning the whole cache)'],
    example: py`cache = LRUCache(2)
cache.put("a", 1)
cache.put("b", 2)
cache.get("a")        # a is now the most recent
cache.put("c", 3)     # removes b
print(cache.get("b")) # None`,
    starter: py`class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.data = {}

    def get(self, key, default=None):
        return self.data.get(key, default)

    def put(self, key, value):
        self.data[key] = value`,
    solution: py`from collections import OrderedDict


class LRUCache:
    def __init__(self, capacity):
        if capacity < 1:
            raise ValueError("capacity must be at least 1")
        self.capacity = capacity
        self._data = OrderedDict()

    def get(self, key, default=None):
        if key not in self._data:
            return default
        self._data.move_to_end(key)
        return self._data[key]

    def put(self, key, value):
        if key in self._data:
            self._data.move_to_end(key)
        self._data[key] = value
        if len(self._data) > self.capacity:
            self._data.popitem(last=False)

    def __len__(self):
        return len(self._data)`,
    tests: [
      test('Removes the least recently used', py`c = LRUCache(2)
c.put('a', 1); c.put('b', 2)
_eq(c.get('a'), 1, 'get a')
c.put('c', 3)
_eq(c.get('b'), None, 'b was removed')
_eq((c.get('a'), c.get('c')), (1, 3), 'a and c remain')`),
      test('put on an existing key updates and refreshes it', py`c = LRUCache(2)
c.put('a', 1); c.put('b', 2)
c.put('a', 10)
c.put('c', 3)
_eq(c.get('a'), 10, 'updated a')
_eq(c.get('b', 'gone'), 'gone', 'b was the least recent')`),
      test('Stays fast with many operations', py`import time as _t
c = LRUCache(1000)
_s = _t.perf_counter()
for i in range(50000):
    c.put(i, i)
    c.get(i - 500)
assert _t.perf_counter() - _s < 2, 'too slow: avoid scanning every entry on each get or put'
_eq(c.get(49999), 49999, 'latest value')
_eq(c.get(0), None, 'oldest value was removed')`),
      test('Doesn\'t use functools.lru_cache', py`_not_using('lru_cache', 'cache')`),
    ],
    hints: ['`collections.OrderedDict` remembers order; `move_to_end(key)` marks a key as most recent and `popitem(last=False)` removes the oldest.'],
  }),
  q({
    n: 20, title: 'Deep clone everything', slug: 'deep-clone-advanced', topic: 'recursion', minutes: 35,
    summary: 'A deep copy that survives cycles and copies sets, dates and your own objects.',
    question: 'Implement a deep-clone function that supports circular references, datetime values, dictionaries, sets, lists, and custom objects.',
    details: [
      '`deep_clone(value)` copies dictionaries, lists, tuples, sets and objects of your own classes (copy their `__dict__` into a new instance made with `cls.__new__(cls)`)',
      '`datetime`/`date` values and numbers, strings, `None` can be reused (they are immutable)',
      'Circular references are kept circular: if a list contains itself, its clone contains **the clone**; an object appearing twice is cloned once',
      'No `copy` module',
    ],
    example: py`a = {"name": "loop"}
a["self"] = a
b = deep_clone(a)
print(b["self"] is b)   # True`,
    starter: py`def deep_clone(value):
    if isinstance(value, dict):
        return {k: deep_clone(v) for k, v in value.items()}
    if isinstance(value, list):
        return [deep_clone(v) for v in value]
    return value`,
    solution: py`import datetime

IMMUTABLE = (int, float, complex, str, bytes, bool, type(None), datetime.date, datetime.time, datetime.timedelta)


def deep_clone(value, memo=None):
    if memo is None:
        memo = {}
    if isinstance(value, IMMUTABLE):
        return value
    if id(value) in memo:
        return memo[id(value)]
    if isinstance(value, dict):
        result = {}
        memo[id(value)] = result
        for k, v in value.items():
            result[deep_clone(k, memo)] = deep_clone(v, memo)
        return result
    if isinstance(value, list):
        result = []
        memo[id(value)] = result
        result.extend(deep_clone(v, memo) for v in value)
        return result
    if isinstance(value, set):
        result = set()
        memo[id(value)] = result
        result.update(deep_clone(v, memo) for v in value)
        return result
    if isinstance(value, tuple):
        result = tuple(deep_clone(v, memo) for v in value)
        memo[id(value)] = result
        return result
    if hasattr(value, "__dict__"):
        cls = type(value)
        result = cls.__new__(cls)
        memo[id(value)] = result
        for k, v in vars(value).items():
            setattr(result, k, deep_clone(v, memo))
        return result
    return value`,
    tests: [
      test('Copies nested containers and dates', py`import datetime
v = {'when': datetime.date(2024, 1, 2), 'tags': {'a', 'b'}, 'rows': [[1, 2], (3, [4])]}
c = deep_clone(v)
_eq(c, v, 'equal copy')
assert c['tags'] is not v['tags'] and c['rows'][0] is not v['rows'][0] and c['rows'][1][1] is not v['rows'][1][1], 'every mutable container must be new'`),
      test('Keeps circular references circular', py`a = {'name': 'loop'}
a['self'] = a
b = deep_clone(a)
assert b is not a, 'the clone must be a new dictionary'
assert b['self'] is b, 'the clone should point to itself, not to the original'
l = [1]
l.append(l)
m = deep_clone(l)
assert m[1] is m, 'a list containing itself'`),
      test('Clones custom objects', py`class Point:
    def __init__(self, x, tags):
        self.x = x
        self.tags = tags
p = Point(1, ['a'])
c = deep_clone(p)
assert type(c) is Point and c is not p, 'clone a new Point'
_eq((c.x, c.tags), (1, ['a']), 'attributes')
c.tags.append('b')
_eq(p.tags, ['a'], 'the original\'s list')`),
      test('Shared objects are cloned once', py`shared = [1]
v = [shared, shared]
c = deep_clone(v)
assert c[0] is c[1], 'an object that appears twice should be cloned once and shared in the copy'
assert c[0] is not shared, 'but it must still be a copy'`),
      test('Doesn\'t use the copy module', py`assert 'import copy' not in _source() and 'from copy' not in _source(), 'Write it yourself instead of using the copy module'`),
    ],
    hints: ['Keep a "memo" dictionary from `id(original)` to its clone, and pass it down through every recursive call.', 'Put the new, empty container in the memo **before** filling it; that is what makes cycles work.'],
  }),
  q({
    n: 21, title: 'Deep equality with cycles', slug: 'deep-equal-cycles', topic: 'recursion', minutes: 25,
    summary: 'Compare nested structures that may refer to themselves without looping forever.',
    question: 'Implement a deep-equality function that supports circular references, lists, and nested dictionaries.',
    details: ['`deep_equal(a, b)` compares lists item by item and dictionaries key by key, at any depth; types must match exactly (`1` is not `1.0`)', 'Structures that refer to themselves must not loop forever: two lists that each contain themselves (and are otherwise equal) are equal'],
    example: py`a = [1]; a.append(a)
b = [1]; b.append(b)
print(deep_equal(a, b))   # True`,
    starter: py`def deep_equal(a, b):
    # Compare types, then lists item by item and dictionaries key by key.
    # Careful: a == b on two lists that contain themselves never finishes.
    return False`,
    solution: py`def deep_equal(a, b, seen=None):
    if seen is None:
        seen = set()
    if type(a) is not type(b):
        return False
    if isinstance(a, (list, dict)):
        pair = (id(a), id(b))
        if pair in seen:
            return True
        seen.add(pair)
        if isinstance(a, list):
            return len(a) == len(b) and all(deep_equal(x, y, seen) for x, y in zip(a, b))
        return a.keys() == b.keys() and all(deep_equal(a[k], b[k], seen) for k in a)
    return a == b`,
    tests: [
      test('Nested values', py`_eq(deep_equal({'a': [1, {'b': 2}]}, {'a': [1, {'b': 2}]}), True, 'equal')
_eq(deep_equal({'a': [1, {'b': 2}]}, {'a': [1, {'b': 3}]}), False, 'different')
_eq(deep_equal([1], [1.0]), False, '1 vs 1.0')`),
      test('Circular lists and dictionaries', py`a = [1]; a.append(a)
b = [1]; b.append(b)
_eq(deep_equal(a, b), True, 'two self-containing lists')
c = [2]; c.append(c)
_eq(deep_equal(a, c), False, 'different first item')
x = {'v': 1}; x['me'] = x
y = {'v': 1}; y['me'] = y
_eq(deep_equal(x, y), True, 'two self-containing dictionaries')`),
    ],
    hints: ['Remember which pairs `(id(a), id(b))` you are already comparing; meeting one again means "assume equal" for that branch.'],
  }),
  q({
    n: 22, title: 'Deep freeze', slug: 'deep-freeze', topic: 'recursion', minutes: 20,
    summary: 'Turn nested data into read-only data all the way down.',
    question: 'Implement a function that recursively makes a structure immutable, including its nested values.',
    details: ['`deep_freeze(value)`: dictionaries become read-only mappings (`types.MappingProxyType`), lists and tuples become tuples, sets become `frozenset`s, with every nested value frozen too', 'Reading still works (`frozen["user"]["tags"][0]`), but any attempt to change it raises `TypeError` or `AttributeError`', 'The original stays unchanged'],
    example: py`config = deep_freeze({"db": {"hosts": ["a", "b"]}})
print(config["db"]["hosts"])   # ('a', 'b')
config["db"]["port"] = 5432    # TypeError`,
    starter: py`def deep_freeze(value):
    return value`,
    solution: py`from types import MappingProxyType


def deep_freeze(value):
    if isinstance(value, (dict, MappingProxyType)):
        return MappingProxyType({k: deep_freeze(v) for k, v in value.items()})
    if isinstance(value, (list, tuple)):
        return tuple(deep_freeze(v) for v in value)
    if isinstance(value, (set, frozenset)):
        return frozenset(deep_freeze(v) for v in value)
    return value`,
    tests: [
      test('Reading works the same', py`f = deep_freeze({'db': {'hosts': ['a', 'b'], 'opts': {'x'}}, 'n': 1})
_eq(f['db']['hosts'], ('a', 'b'), 'hosts')
_eq(f['n'], 1, 'n')
_eq(f['db']['opts'], frozenset({'x'}), 'opts')`),
      test('Nothing can be changed, at any depth', py`f = deep_freeze({'db': {'hosts': ['a']}})
def attempt(action, what):
    try:
        action()
    except (TypeError, AttributeError):
        return
    raise AssertionError(what + ' should be impossible')
attempt(lambda: f.__setitem__('new', 1), 'adding a top-level key')
attempt(lambda: f['db'].__setitem__('port', 1), 'adding a nested key')
attempt(lambda: f['db']['hosts'].append('b'), 'appending to a nested list')`),
      test('The original is unchanged', py`orig = {'a': [1]}
deep_freeze(orig)
orig['a'].append(2)
_eq(orig, {'a': [1, 2]}, 'the original is still a normal dictionary')`),
    ],
    hints: ['`types.MappingProxyType(d)` is a read-only view of a dictionary; build it on a **new** dictionary nobody else holds.', 'Freeze the children first, then build the frozen container from them.'],
  }),
  q({
    n: 23, title: 'Immutable update by path', slug: 'set-in-path', topic: 'recursion', minutes: 20,
    summary: 'Return a changed copy of nested data, copying only the branch that changes.',
    question: 'Implement a function that updates a nested dictionary immutably using a path such as "user.profile.name".',
    details: ['`set_in(data, path, value)` returns a **new** dictionary with the value at the dot-separated `path` replaced (or added)', 'Missing dictionaries along the path are created', 'The original is unchanged, and branches that didn\'t change are shared with the original (not copied)'],
    example: py`state = {"user": {"profile": {"name": "Ana"}}, "theme": {"dark": True}}
new = set_in(state, "user.profile.name", "Ben")
print(new["user"]["profile"]["name"])   # Ben
print(state["user"]["profile"]["name"]) # Ana
print(new["theme"] is state["theme"])   # True`,
    starter: py`def set_in(data, path, value):
    data[path] = value
    return data`,
    solution: py`def set_in(data, path, value):
    key, _, rest = path.partition(".")
    result = dict(data)
    if rest:
        child = data.get(key)
        result[key] = set_in(child if isinstance(child, dict) else {}, rest, value)
    else:
        result[key] = value
    return result`,
    tests: [
      test('Sets a nested value without changing the original', py`state = {'user': {'profile': {'name': 'Ana', 'age': 30}}}
new = set_in(state, 'user.profile.name', 'Ben')
_eq(new, {'user': {'profile': {'name': 'Ben', 'age': 30}}}, 'new state')
_eq(state['user']['profile']['name'], 'Ana', 'original name')`),
      test('Creates missing levels', py`_eq(set_in({}, 'a.b.c', 1), {'a': {'b': {'c': 1}}}, 'set_in({}, "a.b.c", 1)')
_eq(set_in({'a': 5}, 'a.b', 1), {'a': {'b': 1}}, 'replaces a non-dictionary on the way')
_eq(set_in({'x': 1}, 'y', 2), {'x': 1, 'y': 2}, 'top-level key')`),
      test('Shares unchanged branches', py`state = {'user': {'profile': {'name': 'Ana'}, 'prefs': {'lang': 'en'}}, 'theme': {'dark': True}}
new = set_in(state, 'user.profile.name', 'Ben')
assert new is not state and new['user'] is not state['user'] and new['user']['profile'] is not state['user']['profile'], 'the changed branch must be copied'
assert new['theme'] is state['theme'] and new['user']['prefs'] is state['user']['prefs'], 'unchanged branches should be shared, not copied'`),
    ],
    hints: ['Split off the first key with `path.partition(".")`.', 'Copy only the current level (`dict(data)`), and recurse into the child for the rest of the path.'],
  }),
  q({
    n: 24, title: 'Flatten a nested dictionary', slug: 'flatten-dict', topic: 'recursion', minutes: 15,
    summary: 'Turn nested keys into dotted paths.',
    question: 'Implement a function that converts a nested dictionary into a flat dictionary with dot-separated keys.',
    details: ['`flatten_dict(data, sep=".")`: nested keys are joined with `sep`', 'Values that aren\'t dictionaries (lists too) are kept as they are; an empty nested dictionary is kept as `{}`'],
    example: py`print(flatten_dict({"user": {"name": "Ana", "address": {"city": "Denver"}}, "active": True}))
# {'user.name': 'Ana', 'user.address.city': 'Denver', 'active': True}`,
    starter: py`def flatten_dict(data, sep="."):
    return data`,
    solution: py`def flatten_dict(data, sep=".", prefix=""):
    flat = {}
    for key, value in data.items():
        path = f"{prefix}{sep}{key}" if prefix else str(key)
        if isinstance(value, dict) and value:
            flat.update(flatten_dict(value, sep, path))
        else:
            flat[path] = value
    return flat`,
    tests: [
      test('Flattens nested keys', py`_eq(flatten_dict({'user': {'name': 'Ana', 'address': {'city': 'Denver'}}, 'active': True}), {'user.name': 'Ana', 'user.address.city': 'Denver', 'active': True}, 'flatten_dict(...)')`),
      test('Lists, empty dictionaries and another separator', py`_eq(flatten_dict({'a': {'tags': [1, 2], 'empty': {}}}), {'a.tags': [1, 2], 'a.empty': {}}, 'lists and empty dictionaries')
_eq(flatten_dict({'a': {'b': 1}}, sep='/'), {'a/b': 1}, 'sep="/"')
_eq(flatten_dict({}), {}, 'empty')`),
    ],
    hints: ['Recurse into dictionary values, passing the path so far as a prefix.'],
  }),
  q({
    n: 25, title: 'Unflatten dotted keys', slug: 'unflatten-dict', topic: 'dictionaries', minutes: 15,
    summary: 'Rebuild nested dictionaries from dotted paths, and spot conflicts.',
    question: 'Implement a function that reconstructs a nested dictionary from dot-separated keys.',
    details: ['`unflatten_dict(flat, sep=".")` turns `{"user.name": "Ana"}` back into `{"user": {"name": "Ana"}}`', 'If two keys conflict (one path needs a value where another needs a dictionary, like `"a": 1` and `"a.b": 2`), raise `ValueError`'],
    example: py`print(unflatten_dict({"user.name": "Ana", "user.address.city": "Denver", "active": True}))
# {'user': {'name': 'Ana', 'address': {'city': 'Denver'}}, 'active': True}`,
    starter: py`def unflatten_dict(flat, sep="."):
    return flat`,
    solution: py`def unflatten_dict(flat, sep="."):
    result = {}
    for path, value in flat.items():
        keys = path.split(sep)
        node = result
        for key in keys[:-1]:
            child = node.setdefault(key, {})
            if not isinstance(child, dict):
                raise ValueError(f"Conflict at '{key}' in '{path}'")
            node = child
        last = keys[-1]
        if last in node and isinstance(node[last], dict) and not isinstance(value, dict):
            raise ValueError(f"Conflict at '{path}'")
        node[last] = value
    return result`,
    tests: [
      test('Rebuilds nested dictionaries', py`_eq(unflatten_dict({'user.name': 'Ana', 'user.address.city': 'Denver', 'active': True}), {'user': {'name': 'Ana', 'address': {'city': 'Denver'}}, 'active': True}, 'unflatten_dict(...)')
_eq(unflatten_dict({'a/b': 1}, sep='/'), {'a': {'b': 1}}, 'sep="/"')
_eq(unflatten_dict({}), {}, 'empty')`),
      test('Undoes flatten', py`d = {'x': {'y': {'z': 1}, 'w': [1, 2]}, 'k': None}
flat = {'x.y.z': 1, 'x.w': [1, 2], 'k': None}
_eq(unflatten_dict(flat), d, 'round trip')`),
      test('Raises on conflicts', py`for flat in ({'a': 1, 'a.b': 2}, {'a.b': 2, 'a': 1}):
    try:
        unflatten_dict(flat)
    except ValueError:
        continue
    raise AssertionError(repr(flat) + ' should raise ValueError')`),
    ],
    hints: ['Split each key, then walk down creating dictionaries with `setdefault(key, {})`.', 'If something already there isn\'t a dictionary when you need one, that\'s a conflict.'],
  }),
];
