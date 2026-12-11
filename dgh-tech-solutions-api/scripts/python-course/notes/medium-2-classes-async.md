## Classes that protect their data

A class can check every change, so its data is never invalid:

```python
class BankAccount:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self._balance = balance      # a leading _ means "internal: use the methods"

    @property
    def balance(self):               # read it like an attribute: account.balance
        return self._balance

    def withdraw(self, amount):
        if amount <= 0:
            raise ValueError("Amount must be positive")
        if amount > self._balance:
            raise ValueError("Insufficient funds")
        self._balance -= amount
```

## Inheritance

A class can build on another. `super()` calls the parent's version of a method:

```python
class Vehicle:
    def __init__(self, make, wheels):
        self.make = make
        self.wheels = wheels

    def describe(self):
        return f"{self.make} with {self.wheels} wheels"

class Car(Vehicle):
    def __init__(self, make):
        super().__init__(make, 4)

    def describe(self):
        return super().describe() + " (car)"
```

```figure py-inheritance
```

## Closures

A function defined inside another function remembers the outer function's variables, even after the outer one has returned. That's a **closure**. Use `nonlocal` to change such a variable:

```python
def make_counter():
    count = 0
    def increment():
        nonlocal count
        count += 1
        return count
    return increment

counter = make_counter()
counter()   # 1
counter()   # 2
```

```figure py-closure
```

## Decorators

A decorator takes a function and returns a new function that adds behaviour around it. `@name` above a `def` applies it:

```python
import functools

def log_calls(fn):
    @functools.wraps(fn)                 # keeps the original name and docstring
    def wrapper(*args, **kwargs):
        print("calling", fn.__name__)
        return fn(*args, **kwargs)
    return wrapper

@log_calls
def greet(name):
    return "Hi " + name
```

`once` (run only the first time) and `memoize` (remember answers by their arguments) are both decorators built from a closure.

```figure py-decorator
```

## Asynchronous code

Some work is slow because it **waits**: for a server, a file, or a timer. `async` / `await` lets the program do other things while it waits.

```python
import asyncio

async def wait(seconds, value):
    await asyncio.sleep(seconds)     # pause this task without blocking the others
    return value

result = await wait(0.5, "done")     # this editor lets you use await at the top level
```

- `async def` makes a **coroutine function**; calling it gives a coroutine, and `await` runs it and gives its result.
- `await asyncio.gather(a(), b(), c())` runs several at once and returns all results in order.
- `asyncio.ensure_future(coro)` (or `asyncio.create_task`) starts a task in the background; `task.cancel()` stops it.
- `loop.call_later(seconds, fn)` schedules a plain function to run later; it returns a handle with `.cancel()`. This is how debounce works: each call cancels the previous timer and starts a new one.

**In this editor:** write `await main()` at the top level of `main.py`. `asyncio.run(main())` is what you'd write in a script on your computer, but it can't run inside a browser page, so here it shows an error explaining that.

Questions about fetching data pass in a `fetch` function instead of using the network, so the tests can control exactly what "the server" answers.

```figure async-timeline
```

## Programs made of parts

The last questions of this level are small applications: a menu, a form with validation, a filter, a to-do list, views and pages. Keep the **logic** in functions or classes that return values (easy to test), and keep `input()` and `print()` in `main()`. The tests check both parts.
