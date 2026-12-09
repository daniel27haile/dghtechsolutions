/** Python Medium level, questions 26–50: data structures, sorting, classes, decorators, asyncio and programs. */
import { py, question, test } from './build';
import type { PySpec } from './build';

const q = (s: PySpec) => question('Intermediate', s);

export const mediumPart2 = [
  q({
    n: 26, title: 'Stack class', slug: 'stack-class', topic: 'data-structures',
    summary: 'Last in, first out: build a stack on top of a list.',
    question: 'Implement a stack class with push, pop, and peek methods.',
    details: ['`Stack()` starts empty', '`push(item)` adds to the top; `pop()` removes and returns the top item; `peek()` returns it without removing it', '`pop()` and `peek()` on an empty stack raise `IndexError`', '`is_empty()` returns `True`/`False` and `size()` returns how many items it holds'],
    example: py`s = Stack()
s.push(1)
s.push(2)
print(s.pop())    # 2
print(s.peek())   # 1`,
    starter: py`class Stack:
    def __init__(self):
        pass

    def push(self, item):
        pass

    def pop(self):
        pass

    def peek(self):
        pass

    def is_empty(self):
        return True

    def size(self):
        return 0


s = Stack()
s.push(1)
s.push(2)
print(s.pop())`,
    solution: py`class Stack:
    def __init__(self):
        self._items = []

    def push(self, item):
        self._items.append(item)

    def pop(self):
        if not self._items:
            raise IndexError("pop from an empty stack")
        return self._items.pop()

    def peek(self):
        if not self._items:
            raise IndexError("peek at an empty stack")
        return self._items[-1]

    def is_empty(self):
        return not self._items

    def size(self):
        return len(self._items)


s = Stack()
s.push(1)
s.push(2)
print(s.pop())`,
    tests: [
      test('Last in, first out', py`s = Stack()
for x in (1, 2, 3):
    s.push(x)
_eq(s.pop(), 3, 'first pop')
_eq(s.pop(), 2, 'second pop')
_eq(s.peek(), 1, 'peek')
_eq(s.size(), 1, 'size after peek')`),
      test('is_empty and size', py`s = Stack()
_eq(s.is_empty(), True, 'new stack is_empty()')
s.push('a')
_eq((s.is_empty(), s.size()), (False, 1), '(is_empty(), size()) after one push')`),
      test('Empty stack raises IndexError', py`for method in ('pop', 'peek'):
    try:
        getattr(Stack(), method)()
    except IndexError:
        continue
    raise AssertionError(method + '() on an empty stack should raise IndexError')`),
    ],
    hints: ['A Python list already has `append()` and `pop()` at the end: that end is the top of the stack.', 'Check for an empty list before popping and raise `IndexError("...")`.'],
  }),
  q({
    n: 27, title: 'Queue class', slug: 'queue-class', topic: 'data-structures',
    summary: 'First in, first out, with fast removal from the front.',
    question: 'Implement a queue class with enqueue, dequeue, and front methods.',
    details: ['`Queue()` starts empty', '`enqueue(item)` adds at the back; `dequeue()` removes and returns the front item; `front()` returns it without removing it', '`dequeue()` and `front()` on an empty queue raise `IndexError`', '`is_empty()` and `size()` as for the stack', '`dequeue()` must stay fast for big queues (`list.pop(0)` gets slow; try `collections.deque`)'],
    example: py`q = Queue()
q.enqueue("a")
q.enqueue("b")
print(q.dequeue())   # a`,
    starter: py`class Queue:
    def __init__(self):
        pass

    def enqueue(self, item):
        pass

    def dequeue(self):
        pass

    def front(self):
        pass

    def is_empty(self):
        return True

    def size(self):
        return 0


q = Queue()
q.enqueue("a")
q.enqueue("b")
print(q.dequeue())`,
    solution: py`from collections import deque


class Queue:
    def __init__(self):
        self._items = deque()

    def enqueue(self, item):
        self._items.append(item)

    def dequeue(self):
        if not self._items:
            raise IndexError("dequeue from an empty queue")
        return self._items.popleft()

    def front(self):
        if not self._items:
            raise IndexError("front of an empty queue")
        return self._items[0]

    def is_empty(self):
        return not self._items

    def size(self):
        return len(self._items)


q = Queue()
q.enqueue("a")
q.enqueue("b")
print(q.dequeue())`,
    tests: [
      test('First in, first out', py`q = Queue()
for x in 'abc':
    q.enqueue(x)
_eq(q.dequeue(), 'a', 'first dequeue')
_eq(q.front(), 'b', 'front')
_eq(q.size(), 2, 'size')`),
      test('Empty queue raises IndexError', py`q = Queue()
_eq(q.is_empty(), True, 'is_empty()')
for method in ('dequeue', 'front'):
    try:
        getattr(Queue(), method)()
    except IndexError:
        continue
    raise AssertionError(method + '() on an empty queue should raise IndexError')`),
      test('Stays fast with many items', py`import time as _t
q = Queue()
for i in range(100000):
    q.enqueue(i)
_s = _t.perf_counter()
for i in range(100000):
    q.dequeue()
assert _t.perf_counter() - _s < 1.5, 'dequeue is too slow: removing from the front of a list moves every item. Use collections.deque'
_eq(q.is_empty(), True, 'empty after dequeuing everything')`),
    ],
    hints: ['`from collections import deque` gives you `append()` and a fast `popleft()`.'],
  }),
  q({
    n: 28, title: 'Balanced brackets', slug: 'balanced-brackets', topic: 'data-structures',
    summary: 'Use a stack to match opening and closing brackets.',
    question: 'Write a function that checks whether brackets in a string are balanced.',
    details: ['Write `is_balanced(text)` for `()`, `[]` and `{}`', 'Every opening bracket must be closed by the same kind, in the right order: `"([])"` is balanced, `"([)]"` is not', 'Other characters are ignored'],
    example: py`print(is_balanced("f(a[0]) { return }"))   # True
print(is_balanced("(]"))                   # False`,
    starter: py`def is_balanced(text):
    return True


print(is_balanced("f(a[0]) { return }"))`,
    solution: py`def is_balanced(text):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack


print(is_balanced("f(a[0]) { return }"))`,
    tests: [
      test('Balanced', py`for t in ('f(a[0]) { return }', '([]{})', '', 'no brackets'):
    _eq(is_balanced(t), True, 'is_balanced(' + repr(t) + ')')`),
      test('Wrong kind or order', py`for t in ('(]', '([)]', '{(})'):
    _eq(is_balanced(t), False, 'is_balanced(' + repr(t) + ')')`),
      test('Unclosed or extra closing brackets', py`for t in ('((', '())', ')('):
    _eq(is_balanced(t), False, 'is_balanced(' + repr(t) + ')')`),
    ],
    hints: ['Push each opening bracket onto a stack.', 'For a closing bracket, the top of the stack must be its matching opener.', 'At the end, the stack must be empty.'],
  }),
  q({
    n: 29, title: 'Binary search', slug: 'binary-search', topic: 'algorithms',
    summary: 'Halve the search range each step to find a value in a sorted list.',
    question: 'Implement binary search on a sorted list.',
    details: ['Write `binary_search(items, target)` that returns the index of `target` in the sorted list, or `-1`', 'Look at the middle item and keep only the half that can contain the target', 'It must look at only about 20 items in a list of a million'],
    example: py`print(binary_search([1, 3, 5, 7, 9, 11], 7))   # 3`,
    starter: py`def binary_search(items, target):
    return -1


print(binary_search([1, 3, 5, 7, 9, 11], 7))`,
    solution: py`def binary_search(items, target):
    low, high = 0, len(items) - 1
    while low <= high:
        mid = (low + high) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1


print(binary_search([1, 3, 5, 7, 9, 11], 7))`,
    tests: [
      test('Finds values', py`items = [1, 3, 5, 7, 9, 11]
for i, v in enumerate(items):
    _eq(binary_search(items, v), i, 'binary_search(items, ' + str(v) + ')')`),
      test('Missing values', py`_eq(binary_search([1, 3, 5], 4), -1, 'between values')
_eq(binary_search([1, 3, 5], 0), -1, 'below all')
_eq(binary_search([1, 3, 5], 9), -1, 'above all')
_eq(binary_search([], 1), -1, 'empty list')`),
      test('Looks at only a few items', py`class _Counted(list):
    reads = 0
    def __getitem__(self, i):
        _Counted.reads += 1
        return list.__getitem__(self, i)
data = _Counted(range(0, 2000000, 2))
_eq(binary_search(data, 1234566), 617283, 'binary_search(big, 1234566)')
assert _Counted.reads <= 60, 'it read ' + str(_Counted.reads) + ' items: binary search should need about 20'`),
    ],
    hints: ['Keep `low` and `high` indexes; the middle is `(low + high) // 2`.', 'If the middle item is too small, search to its right (`low = mid + 1`); if too big, to its left.'],
  }),
  q({
    n: 30, title: 'Selection sort', slug: 'selection-sort', topic: 'algorithms',
    summary: 'Repeatedly find the smallest remaining item and move it into place.',
    question: 'Implement selection sort.',
    details: ['Write `selection_sort(items)` that returns a new sorted list (smallest first)', 'Each pass finds the smallest remaining item and swaps it to the front of the unsorted part', 'No `sort()`, `sorted()` or `min()`'],
    example: py`print(selection_sort([5, 2, 9, 1]))   # [1, 2, 5, 9]`,
    starter: py`def selection_sort(items):
    result = items[:]
    return result


print(selection_sort([5, 2, 9, 1]))`,
    solution: py`def selection_sort(items):
    result = items[:]
    for i in range(len(result)):
        smallest = i
        for j in range(i + 1, len(result)):
            if result[j] < result[smallest]:
                smallest = j
        result[i], result[smallest] = result[smallest], result[i]
    return result


print(selection_sort([5, 2, 9, 1]))`,
    tests: [
      test('Sorts numbers', py`_eq(selection_sort([5, 2, 9, 1]), [1, 2, 5, 9], 'selection_sort([5, 2, 9, 1])')
_eq(selection_sort([3, -1, 3, 0]), [-1, 0, 3, 3], 'with repeats and negatives')`),
      test('Short lists, strings and the original', py`_eq(selection_sort([]), [], 'empty')
_eq(selection_sort(['pear', 'apple']), ['apple', 'pear'], 'strings')
orig = [2, 1]
selection_sort(orig)
_eq(orig, [2, 1], 'the original list')`),
      test('Doesn\'t use sort(), sorted() or min()', py`_not_using('sort', 'sorted', 'min')`),
    ],
    hints: ['Work on a copy: `result = items[:]`.', 'For each position i, find the index of the smallest item from i onwards, then swap it into position i.'],
  }),
  q({
    n: 31, title: 'Merge sort', slug: 'merge-sort', topic: 'algorithms',
    summary: 'Split, sort each half recursively, and merge.',
    question: 'Implement merge sort.',
    details: ['Write `merge_sort(items)` that returns a new sorted list', 'Split the list in half, sort each half with `merge_sort`, then merge the two sorted halves', 'No `sort()` or `sorted()`; it must sort 20,000 numbers in well under a second'],
    example: py`print(merge_sort([38, 27, 43, 3, 9, 82, 10]))   # [3, 9, 10, 27, 38, 43, 82]`,
    starter: py`def merge_sort(items):
    return items


print(merge_sort([38, 27, 43, 3, 9, 82, 10]))`,
    solution: py`def merge(a, b):
    result = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            result.append(a[i])
            i += 1
        else:
            result.append(b[j])
            j += 1
    return result + a[i:] + b[j:]


def merge_sort(items):
    if len(items) <= 1:
        return items[:]
    mid = len(items) // 2
    return merge(merge_sort(items[:mid]), merge_sort(items[mid:]))


print(merge_sort([38, 27, 43, 3, 9, 82, 10]))`,
    tests: [
      test('Sorts', py`_eq(merge_sort([38, 27, 43, 3, 9, 82, 10]), [3, 9, 10, 27, 38, 43, 82], 'merge_sort([...])')
_eq(merge_sort([2, 2, 1]), [1, 2, 2], 'with repeats')
_eq(merge_sort([]), [], 'empty')`),
      test('Returns a new list', py`orig = [3, 1, 2]
r = merge_sort(orig)
_eq(orig, [3, 1, 2], 'the original list')
assert r is not orig, 'return a new list'`),
      test('Fast for 20,000 numbers', py`import random as _r, time as _t
data = [_r.randint(0, 10**6) for _ in range(20000)]
_s = _t.perf_counter()
r = merge_sort(data)
_d = _t.perf_counter() - _s
assert all(r[i] <= r[i + 1] for i in range(len(r) - 1)), 'the result is not sorted'
assert _d < 2.5, 'too slow (' + str(round(_d, 2)) + 's): split in half and merge, rather than comparing every pair'`),
      test('Doesn\'t use sort() or sorted()', py`_not_using('sort', 'sorted')`),
    ],
    hints: ['A list of 0 or 1 items is already sorted: return a copy.', 'Merging two sorted lists is question 13 of this level.'],
  }),
  q({
    n: 32, title: 'Bank account', slug: 'bank-account', topic: 'classes',
    summary: 'A class that protects its own rules: no overdrafts, no negative deposits.',
    question: 'Create a BankAccount class with deposit, withdrawal, and balance methods.',
    details: ['`BankAccount(owner, balance=0)`', '`deposit(amount)` and `withdraw(amount)` change the balance; both raise `ValueError` for an amount of 0 or less', '`withdraw` raises `ValueError("Insufficient funds")` if the amount is more than the balance', '`get_balance()` returns the balance'],
    example: py`acct = BankAccount("Ana", 100)
acct.deposit(50)
acct.withdraw(30)
print(acct.get_balance())   # 120`,
    starter: py`class BankAccount:
    def __init__(self, owner, balance=0):
        pass

    def deposit(self, amount):
        pass

    def withdraw(self, amount):
        pass

    def get_balance(self):
        return 0


acct = BankAccount("Ana", 100)
acct.deposit(50)
print(acct.get_balance())`,
    solution: py`class BankAccount:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self._balance = balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("Deposit must be positive")
        self._balance += amount

    def withdraw(self, amount):
        if amount <= 0:
            raise ValueError("Withdrawal must be positive")
        if amount > self._balance:
            raise ValueError("Insufficient funds")
        self._balance -= amount

    def get_balance(self):
        return self._balance


acct = BankAccount("Ana", 100)
acct.deposit(50)
print(acct.get_balance())`,
    tests: [
      test('Deposits and withdrawals', py`a = BankAccount('Ana', 100)
a.deposit(50)
a.withdraw(30)
_eq(a.get_balance(), 120, 'balance')
_eq(BankAccount('Ben').get_balance(), 0, 'default balance')`),
      test('Rejects amounts of 0 or less', py`a = BankAccount('Ana', 10)
for action in (a.deposit, a.withdraw):
    for amount in (0, -5):
        try:
            action(amount)
        except ValueError:
            continue
        raise AssertionError(action.__name__ + '(' + str(amount) + ') should raise ValueError')
_eq(a.get_balance(), 10, 'balance after rejected amounts')`),
      test('No overdrafts', py`a = BankAccount('Ana', 20)
try:
    a.withdraw(25)
except ValueError as e:
    assert 'insufficient' in str(e).lower(), 'the message should say "Insufficient funds"'
else:
    raise AssertionError('withdrawing more than the balance should raise ValueError')
_eq(a.get_balance(), 20, 'balance after a refused withdrawal')`),
    ],
    hints: ['Check the rules **before** changing the balance, so a refused withdrawal leaves it untouched.'],
  }),
  q({
    n: 33, title: 'Vehicle and Car', slug: 'vehicle-car', topic: 'classes',
    summary: 'Inheritance: a subclass reuses its parent and adds its own parts.',
    question: 'Create a Vehicle base class and a Car subclass with additional properties and methods.',
    details: ['`Vehicle(make, model, year)` stores the three values; `describe()` returns `"2020 Toyota Corolla"`', '`Car(make, model, year, doors)` is a subclass of `Vehicle` that also stores `doors`', '`Car.describe()` extends the parent\'s text: `"2020 Toyota Corolla, 4 doors"` (call the parent with `super()`)', '`Car.honk()` returns `"Beep!"`'],
    example: py`car = Car("Toyota", "Corolla", 2020, 4)
print(car.describe())   # 2020 Toyota Corolla, 4 doors`,
    starter: py`class Vehicle:
    def __init__(self, make, model, year):
        pass

    def describe(self):
        return ""


class Car:
    pass


car = Car("Toyota", "Corolla", 2020, 4)
print(car.describe())`,
    solution: py`class Vehicle:
    def __init__(self, make, model, year):
        self.make = make
        self.model = model
        self.year = year

    def describe(self):
        return f"{self.year} {self.make} {self.model}"


class Car(Vehicle):
    def __init__(self, make, model, year, doors):
        super().__init__(make, model, year)
        self.doors = doors

    def describe(self):
        return f"{super().describe()}, {self.doors} doors"

    def honk(self):
        return "Beep!"


car = Car("Toyota", "Corolla", 2020, 4)
print(car.describe())`,
    tests: [
      test('Vehicle describes itself', py`_eq(Vehicle('Toyota', 'Corolla', 2020).describe(), '2020 Toyota Corolla', 'Vehicle.describe()')`),
      test('Car is a Vehicle with doors', py`c = Car('Toyota', 'Corolla', 2020, 4)
assert isinstance(c, Vehicle), 'Car should be a subclass of Vehicle'
_eq((c.make, c.model, c.year, c.doors), ('Toyota', 'Corolla', 2020, 4), 'attributes')
_eq(c.describe(), '2020 Toyota Corolla, 4 doors', 'Car.describe()')
_eq(c.honk(), 'Beep!', 'honk()')`),
      test('Car reuses Vehicle.describe()', py`_old = Vehicle.describe
Vehicle.describe = lambda self: 'PARENT'
try:
    _eq(Car('A', 'B', 1, 2).describe(), 'PARENT, 2 doors', 'Car.describe() with a changed parent')
finally:
    Vehicle.describe = _old`),
    ],
    hints: ['`class Car(Vehicle):` makes Car a subclass.', '`super().__init__(make, model, year)` runs the parent\'s setup; `super().describe()` gets the parent\'s text.'],
  }),
  q({
    n: 34, title: 'Private counter with a closure', slug: 'closure-counter', topic: 'functions',
    summary: 'An inner function that remembers a variable nobody else can reach.',
    question: 'Write a function that creates a private counter using a closure.',
    details: ['Write `make_counter(start=0)` that returns a function', 'Each call of the returned function adds 1 and returns the new count', 'Each counter is independent, and the count isn\'t a global variable'],
    example: py`counter = make_counter()
print(counter())   # 1
print(counter())   # 2`,
    starter: py`def make_counter(start=0):
    def counter():
        return start
    return counter


counter = make_counter()
print(counter())`,
    solution: py`def make_counter(start=0):
    count = start

    def counter():
        nonlocal count
        count += 1
        return count

    return counter


counter = make_counter()
print(counter())`,
    tests: [
      test('Counts up', py`c = make_counter()
_eq([c(), c(), c()], [1, 2, 3], 'three calls')`),
      test('Starts from start', py`c = make_counter(10)
_eq(c(), 11, 'first call of make_counter(10)')`),
      test('Counters are independent', py`a, b = make_counter(), make_counter()
a(); a()
_eq(b(), 1, 'a second counter')
_eq(a(), 3, 'the first counter')`),
    ],
    hints: ['Store the count in a variable of `make_counter`; the inner function can see it.', 'To change it from the inner function, declare `nonlocal count` first.'],
  }),
  q({
    n: 35, title: 'Run only once', slug: 'once-decorator', topic: 'decorators',
    summary: 'Your first decorator: wrap a function to change how it behaves.',
    question: 'Write a decorator named once that allows a function to run only once.',
    details: ['`@once` makes a function run the first time it\'s called', 'Later calls don\'t run it again: they return the result of the first call', 'Keep the function\'s name (`functools.wraps`)'],
    example: py`@once
def setup():
    print("Setting up...")
    return "ready"

print(setup())   # Setting up...  then  ready
print(setup())   # ready (no second "Setting up...")`,
    starter: py`def once(fn):
    return fn


@once
def setup():
    print("Setting up...")
    return "ready"


print(setup())
print(setup())`,
    solution: py`import functools


def once(fn):
    called = False
    result = None

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        nonlocal called, result
        if not called:
            result = fn(*args, **kwargs)
            called = True
        return result

    return wrapper


@once
def setup():
    print("Setting up...")
    return "ready"


print(setup())
print(setup())`,
    tests: [
      test('Runs only the first time', py`calls = []
@once
def f(x):
    calls.append(x)
    return x * 10
_eq(f(1), 10, 'first call')
_eq(f(2), 10, 'second call returns the first result')
_eq(calls, [1], 'times the function actually ran')`),
      test('Each decorated function has its own state', py`@once
def a():
    return 'a'
@once
def b():
    return 'b'
_eq((a(), b()), ('a', 'b'), '(a(), b())')`),
      test('Keeps the function name', py`@once
def greet():
    return 'hi'
_eq(greet.__name__, 'greet', '__name__')`),
    ],
    hints: ['A decorator takes a function and returns a new function (the wrapper) that calls it.', 'Remember `called` and `result` in the decorator, and use `nonlocal` to update them from the wrapper.'],
  }),
  q({
    n: 36, title: 'Memoize', slug: 'memoize-decorator', topic: 'decorators',
    summary: 'Cache results so a slow function never computes the same answer twice.',
    question: 'Write a memoize decorator for a function with one argument.',
    details: ['`@memoize` stores each result in a dictionary keyed by the argument', 'A repeated argument returns the stored result without calling the function', 'Write it yourself (no `functools.lru_cache` or `cache`)'],
    example: py`@memoize
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(80))   # 23416728348467685, instantly`,
    starter: py`def memoize(fn):
    return fn


@memoize
def square(n):
    print("computing", n)
    return n * n


print(square(4))
print(square(4))`,
    solution: py`import functools


def memoize(fn):
    cache = {}

    @functools.wraps(fn)
    def wrapper(arg):
        if arg not in cache:
            cache[arg] = fn(arg)
        return cache[arg]

    return wrapper


@memoize
def square(n):
    print("computing", n)
    return n * n


print(square(4))
print(square(4))`,
    tests: [
      test('Computes each argument once', py`calls = []
@memoize
def sq(n):
    calls.append(n)
    return n * n
_eq([sq(3), sq(3), sq(4), sq(3)], [9, 9, 16, 9], 'results')
_eq(calls, [3, 4], 'arguments actually computed')`),
      test('Makes recursion fast', py`calls = [0]
@memoize
def fib(n):
    calls[0] += 1
    return n if n < 2 else fib(n - 1) + fib(n - 2)
_eq(fib(20), 6765, 'fib(20)')
assert calls[0] == 21, 'fib ran ' + str(calls[0]) + ' times for fib(20); with a cache each n from 0 to 20 runs once (21 times)'`),
      test('Caches None results too', py`calls = []
@memoize
def nothing(x):
    calls.append(x)
    return None
nothing(1); nothing(1)
_eq(calls, [1], 'a function returning None should still be cached')`),
      test('Doesn\'t use functools caching', py`_not_using('lru_cache', 'cache')`),
    ],
    hints: ['Keep a dictionary inside the decorator.', 'Check `arg in cache` (not `cache.get(arg)`), so a stored `None` still counts.'],
  }),
  q({
    n: 37, title: 'Debounce', slug: 'debounce', topic: 'asyncio', minutes: 20,
    summary: 'Wait until calls stop arriving, then run once with the latest arguments.',
    question: 'Write a debounce utility and explain how it behaves while calls keep arriving.',
    details: [
      'Write `debounce(wait)`, a decorator: calling the decorated function doesn\'t run it straight away; it schedules it to run `wait` seconds later',
      'Each new call **cancels** the pending one and starts the wait again, so a burst of calls runs the function once, with the arguments of the last call',
      'Use the asyncio event loop: `asyncio.get_event_loop().call_later(wait, ...)` schedules, and the handle\'s `.cancel()` cancels',
      'In a comment above `debounce`, explain in a sentence or two what happens while calls keep arriving',
    ],
    example: py`@debounce(0.3)
def search(term):
    print("Searching for", term)

search("p"); search("py"); search("pyt")
await asyncio.sleep(0.5)   # prints once: Searching for pyt`,
    starter: py`import asyncio


def debounce(wait):
    def decorator(fn):
        return fn
    return decorator


@debounce(0.3)
def search(term):
    print("Searching for", term)


search("p")
search("py")
search("pyt")
await asyncio.sleep(0.5)`,
    solution: py`import asyncio
import functools


# While calls keep arriving, each one cancels the call waiting before it and restarts the timer,
# so the function only runs once the calls stop for 'wait' seconds, with the latest arguments.
def debounce(wait):
    def decorator(fn):
        pending = None

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            nonlocal pending
            if pending is not None:
                pending.cancel()
            loop = asyncio.get_event_loop()
            pending = loop.call_later(wait, lambda: fn(*args, **kwargs))

        return wrapper
    return decorator


@debounce(0.3)
def search(term):
    print("Searching for", term)


search("p")
search("py")
search("pyt")
await asyncio.sleep(0.5)`,
    tests: [
      test('A burst of calls runs once, with the last arguments', py`import asyncio
seen = []
@debounce(0.05)
def f(x):
    seen.append(x)
f(1); f(2); f(3)
_eq(seen, [], 'nothing should run straight away')
await asyncio.sleep(0.15)
_eq(seen, [3], 'after the wait')`),
      test('Calls far apart each run', py`import asyncio
seen = []
@debounce(0.03)
def f(x):
    seen.append(x)
f('a')
await asyncio.sleep(0.1)
f('b')
await asyncio.sleep(0.1)
_eq(seen, ['a', 'b'], 'two separate calls')`),
      test('Each call restarts the wait', py`import asyncio
seen = []
@debounce(0.08)
def f(x):
    seen.append(x)
for i in range(4):
    f(i)
    await asyncio.sleep(0.04)
_eq(seen, [], 'calls kept arriving faster than the wait, so nothing ran yet')
await asyncio.sleep(0.15)
_eq(seen, [3], 'after the calls stopped')`),
      test('Explains the behaviour in a comment', py`assert '#' in _source().split('def debounce')[0], 'add a comment above debounce explaining what happens while calls keep arriving'`),
    ],
    hints: ['Remember the pending timer handle in the decorator; cancel it before scheduling a new one.', '`loop.call_later(wait, lambda: fn(*args, **kwargs))` runs the function later with these arguments.', 'Tests wait with `await asyncio.sleep(...)`, which lets the scheduled call run.'],
  }),
  q({
    n: 38, title: 'Throttle', slug: 'throttle', topic: 'decorators',
    summary: 'Let a function run at most once per time window and drop the calls in between.',
    question: 'Write a throttle utility that limits how often a callback runs.',
    details: [
      'Write `throttle(interval, clock=time.monotonic)`, a decorator',
      'The first call runs immediately; calls within `interval` seconds of the last run are ignored and return `None`',
      'Read the time with `clock()`, so tests can pass a fake clock',
    ],
    example: py`@throttle(1.0)
def save():
    print("Saved")

save()   # Saved
save()   # ignored: less than a second later`,
    starter: py`import time


def throttle(interval, clock=time.monotonic):
    def decorator(fn):
        return fn
    return decorator


@throttle(1.0)
def save():
    print("Saved")


save()
save()`,
    solution: py`import functools
import time


def throttle(interval, clock=time.monotonic):
    def decorator(fn):
        last_run = None

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            nonlocal last_run
            now = clock()
            if last_run is None or now - last_run >= interval:
                last_run = now
                return fn(*args, **kwargs)
            return None

        return wrapper
    return decorator


@throttle(1.0)
def save():
    print("Saved")


save()
save()`,
    tests: [
      test('Runs at most once per interval', py`now = [0.0]
seen = []
@throttle(1.0, clock=lambda: now[0])
def f(x):
    seen.append(x)
    return x
_eq(f('a'), 'a', 'first call runs and returns its result')
now[0] = 0.5
_eq(f('b'), None, 'a call 0.5s later is ignored')
now[0] = 1.0
f('c')
now[0] = 1.2
f('d')
now[0] = 2.3
f('e')
_eq(seen, ['a', 'c', 'e'], 'calls that ran')`),
      test('Each throttled function has its own timer', py`now = [0.0]
@throttle(5, clock=lambda: now[0])
def a():
    return 'a'
@throttle(5, clock=lambda: now[0])
def b():
    return 'b'
_eq((a(), b()), ('a', 'b'), 'both run once')`),
    ],
    hints: ['Remember when the function last ran; run it again only when `clock() - last_run >= interval`.'],
  }),
  q({
    n: 39, title: 'Wait with asyncio', slug: 'async-wait', topic: 'asyncio', minutes: 10,
    summary: 'Write your first async function and await it.',
    question: 'Write an asynchronous function that waits for a specified number of seconds using asyncio.',
    details: [
      'Write `async def wait(seconds)` that waits with `asyncio.sleep` and then returns `"Waited <seconds>s"`',
      'In the browser, call it with `await wait(0.5)` at the top of your file (`asyncio.run()` needs a terminal; here top-level `await` does the same job)',
    ],
    example: py`print(await wait(0.5))   # Waited 0.5s`,
    starter: py`import asyncio


def wait(seconds):
    return f"Waited {seconds}s"


print(wait(0.5))`,
    solution: py`import asyncio


async def wait(seconds):
    await asyncio.sleep(seconds)
    return f"Waited {seconds}s"


print(await wait(0.5))`,
    tests: [
      test('Is an async function', py`import inspect
assert inspect.iscoroutinefunction(wait), 'define it with "async def"'`),
      test('Waits, then returns the message', py`import asyncio
loop = asyncio.get_event_loop()
start = loop.time()
r = await wait(0.1)
took = loop.time() - start
_eq(r, 'Waited 0.1s', 'await wait(0.1)')
assert took >= 0.09, 'it returned after ' + str(round(took, 3)) + 's: await asyncio.sleep(seconds) first'`),
    ],
    hints: ['`async def` makes a coroutine function; inside it, `await asyncio.sleep(seconds)` pauses without blocking.'],
  }),
  q({
    n: 40, title: 'Tasks in sequence', slug: 'async-sequence', topic: 'asyncio',
    summary: 'Await async tasks one after another and collect their results.',
    question: 'Write an asynchronous function that runs several tasks in sequence and returns their results.',
    details: ['Write `async def run_in_sequence(tasks)`: `tasks` is a list of **async functions with no arguments**', 'Start each task only after the previous one finished, and return the results in order'],
    example: py`async def a():
    await asyncio.sleep(0.1)
    return "a"

async def b():
    return "b"

print(await run_in_sequence([a, b]))   # ['a', 'b']`,
    starter: py`import asyncio


async def run_in_sequence(tasks):
    return []


async def a():
    await asyncio.sleep(0.1)
    return "a"


async def b():
    return "b"


print(await run_in_sequence([a, b]))`,
    solution: py`import asyncio


async def run_in_sequence(tasks):
    results = []
    for task in tasks:
        results.append(await task())
    return results


async def a():
    await asyncio.sleep(0.1)
    return "a"


async def b():
    return "b"


print(await run_in_sequence([a, b]))`,
    tests: [
      test('Returns results in order', py`import asyncio
async def slow():
    await asyncio.sleep(0.05)
    return 'slow'
async def fast():
    return 'fast'
_eq(await run_in_sequence([slow, fast]), ['slow', 'fast'], 'results')
_eq(await run_in_sequence([]), [], 'no tasks')`),
      test('Runs one at a time', py`import asyncio
events = []
def make(name):
    async def task():
        events.append(name + ' start')
        await asyncio.sleep(0.02)
        events.append(name + ' end')
        return name
    return task
await run_in_sequence([make('a'), make('b')])
_eq(events, ['a start', 'a end', 'b start', 'b end'], 'order of events')`),
    ],
    hints: ['Loop over the tasks: `results.append(await task())`.'],
  }),
  q({
    n: 41, title: 'Tasks at the same time', slug: 'async-concurrent', topic: 'asyncio',
    summary: 'Start async tasks together with asyncio.gather.',
    question: 'Write an asynchronous function that runs several tasks concurrently and returns their results.',
    details: ['Write `async def run_concurrently(tasks)`: `tasks` is a list of async functions with no arguments', 'Start them all together and return the results in the **same order as the tasks** (not the order they finish)', 'Three tasks of 0.2 seconds should take about 0.2 seconds in total, not 0.6'],
    example: py`print(await run_concurrently([a, b]))   # ['a', 'b']`,
    starter: py`import asyncio


async def run_concurrently(tasks):
    results = []
    for task in tasks:
        results.append(await task())
    return results


async def a():
    await asyncio.sleep(0.2)
    return "a"


async def b():
    await asyncio.sleep(0.1)
    return "b"


print(await run_concurrently([a, b]))`,
    solution: py`import asyncio


async def run_concurrently(tasks):
    return list(await asyncio.gather(*(task() for task in tasks)))


async def a():
    await asyncio.sleep(0.2)
    return "a"


async def b():
    await asyncio.sleep(0.1)
    return "b"


print(await run_concurrently([a, b]))`,
    tests: [
      test('Keeps the tasks\' order', py`import asyncio
async def slow():
    await asyncio.sleep(0.06)
    return 'slow'
async def fast():
    await asyncio.sleep(0.01)
    return 'fast'
_eq(await run_concurrently([slow, fast]), ['slow', 'fast'], 'results')`),
      test('Runs them at the same time', py`import asyncio
async def nap():
    await asyncio.sleep(0.15)
    return 1
loop = asyncio.get_event_loop()
start = loop.time()
_eq(await run_concurrently([nap, nap, nap]), [1, 1, 1], 'results')
took = loop.time() - start
assert took < 0.35, 'three 0.15s tasks took ' + str(round(took, 2)) + 's: start them together with asyncio.gather'`),
    ],
    hints: ['`asyncio.gather(*coroutines)` runs them together and returns the results in the order given.', 'Call each task to get its coroutine: `task()`.'],
  }),
  q({
    n: 42, title: 'Fetch JSON with loading and errors', slug: 'fetch-json', topic: 'asyncio', minutes: 20,
    summary: 'The fetch pattern every app needs: a loading flag, the data, or an error message.',
    question: 'Write a function that fetches JSON from an API, handles errors, and reports a loading state.',
    details: [
      'Write `async def load_json(url, fetch, on_loading)`',
      '`fetch(url)` is an async function returning a response with `.status` and an async `.json()` (like `pyodide.http.pyfetch` in the browser; the tests pass a fake one)',
      'Call `on_loading(True)` before fetching and `on_loading(False)` when done, **even if it fails**',
      'Return `{"data": <json>, "error": None}` for a status from 200 to 299; `{"data": None, "error": "HTTP <status>"}` for other statuses; `{"data": None, "error": <message>}` if `fetch` raises',
    ],
    example: py`result = await load_json("https://api.example.com/user", fetch, print)
# True ... False
print(result)   # {'data': {...}, 'error': None}`,
    starter: py`import asyncio


async def load_json(url, fetch, on_loading):
    response = await fetch(url)
    return {"data": await response.json(), "error": None}


# A fake fetch to try it with
class FakeResponse:
    def __init__(self, status, body):
        self.status = status
        self.body = body

    async def json(self):
        return self.body


async def fake_fetch(url):
    await asyncio.sleep(0.1)
    return FakeResponse(200, {"name": "Ana"})


print(await load_json("/user", fake_fetch, lambda loading: print("loading:", loading)))`,
    solution: py`import asyncio


async def load_json(url, fetch, on_loading):
    on_loading(True)
    try:
        response = await fetch(url)
        if not 200 <= response.status <= 299:
            return {"data": None, "error": f"HTTP {response.status}"}
        return {"data": await response.json(), "error": None}
    except Exception as e:
        return {"data": None, "error": str(e)}
    finally:
        on_loading(False)


# A fake fetch to try it with
class FakeResponse:
    def __init__(self, status, body):
        self.status = status
        self.body = body

    async def json(self):
        return self.body


async def fake_fetch(url):
    await asyncio.sleep(0.1)
    return FakeResponse(200, {"name": "Ana"})


print(await load_json("/user", fake_fetch, lambda loading: print("loading:", loading)))`,
    tests: [
      test('Returns the data and reports loading', py`class R:
    def __init__(self, status, body=None):
        self.status, self.body = status, body
    async def json(self):
        return self.body
states, urls = [], []
async def ok(url):
    urls.append(url)
    return R(200, {'id': 1})
_eq(await load_json('/u/1', ok, states.append), {'data': {'id': 1}, 'error': None}, 'result')
_eq(urls, ['/u/1'], 'fetched URL')
_eq(states, [True, False], 'loading states')`),
      test('Reports HTTP errors', py`class R:
    status = 404
    async def json(self):
        raise AssertionError('don\'t read the body of a failed response')
states = []
async def missing(url):
    return R()
_eq(await load_json('/x', missing, states.append), {'data': None, 'error': 'HTTP 404'}, 'result for status 404')
_eq(states, [True, False], 'loading states')`),
      test('Reports network errors and still stops loading', py`states = []
async def broken(url):
    raise ConnectionError('Network is down')
_eq(await load_json('/x', broken, states.append), {'data': None, 'error': 'Network is down'}, 'result when fetch raises')
_eq(states, [True, False], 'loading states')`),
    ],
    hints: ['`try` / `except Exception as e` / `finally`: the `finally` block runs whether or not something failed, which is the right place for `on_loading(False)`.', 'Check the status before reading the body.'],
  }),
  q({
    n: 43, title: 'Cancel stale searches', slug: 'cancel-search', topic: 'asyncio', minutes: 20,
    summary: 'When a new search starts, cancel the one still running so old results never show.',
    question: 'Write an asynchronous search function that cancels an in-progress request when the user starts a new search.',
    details: [
      '`Searcher(request)` takes an async function `request(term)` that returns results',
      '`async def search(self, term)` starts `request(term)` as a task; if an earlier search is still running, it **cancels** that task first',
      'A completed search stores its results in `self.results` and returns them; a cancelled search returns `None` and never touches `self.results`',
    ],
    example: py`s = Searcher(request)
first = asyncio.ensure_future(s.search("py"))
await asyncio.sleep(0.01)
print(await s.search("python"))   # results for "python"
print(await first)                # None: it was cancelled`,
    starter: py`import asyncio


class Searcher:
    def __init__(self, request):
        self.request = request
        self.results = None

    async def search(self, term):
        self.results = await self.request(term)
        return self.results


async def request(term):
    await asyncio.sleep(0.2 if term == "py" else 0.05)
    return [term + " result"]


s = Searcher(request)
first = asyncio.ensure_future(s.search("py"))
await asyncio.sleep(0.01)
print(await s.search("python"))
print(await first)`,
    solution: py`import asyncio


class Searcher:
    def __init__(self, request):
        self.request = request
        self.results = None
        self._task = None

    async def search(self, term):
        if self._task is not None and not self._task.done():
            self._task.cancel()
        task = asyncio.ensure_future(self.request(term))
        self._task = task
        try:
            results = await task
        except asyncio.CancelledError:
            if task.cancelled():
                return None
            raise
        self.results = results
        return results


async def request(term):
    await asyncio.sleep(0.2 if term == "py" else 0.05)
    return [term + " result"]


s = Searcher(request)
first = asyncio.ensure_future(s.search("py"))
await asyncio.sleep(0.01)
print(await s.search("python"))
print(await first)`,
    tests: [
      test('Returns and stores results', py`async def req(term):
    return [term.upper()]
s = Searcher(req)
_eq(await s.search('a'), ['A'], 'search("a")')
_eq(s.results, ['A'], 'results')`),
      test('A new search cancels the running one', py`import asyncio
cancelled = []
async def req(term):
    try:
        await asyncio.sleep(0.3 if term == 'slow' else 0.02)
    except asyncio.CancelledError:
        cancelled.append(term)
        raise
    return [term]
s = Searcher(req)
first = asyncio.ensure_future(s.search('slow'))
await asyncio.sleep(0.01)
_eq(await s.search('fast'), ['fast'], 'the new search')
_eq(await first, None, 'the cancelled search')
_eq(cancelled, ['slow'], 'requests cancelled')
await asyncio.sleep(0.35)
_eq(s.results, ['fast'], 'results: the old search must never overwrite them')`),
    ],
    hints: ['Keep the running task in `self._task`; `task.done()` tells you whether it finished.', '`task.cancel()` stops it; awaiting a cancelled task raises `asyncio.CancelledError`, which you can catch to return `None`.'],
  }),
  q({
    n: 44, title: 'Retry a failing operation', slug: 'async-retry', topic: 'asyncio',
    summary: 'Try again when an async call fails, up to a limit.',
    question: 'Write a function that retries a failed asynchronous operation up to a specified number of times.',
    details: ['Write `async def retry(operation, attempts, delay=0)`: `operation` is an async function with no arguments', 'Return the first successful result; wait `delay` seconds between attempts', 'If every attempt fails, raise the **last** exception; `operation` runs at most `attempts` times'],
    example: py`print(await retry(flaky, attempts=3))   # succeeds on a later try`,
    starter: py`import asyncio


async def retry(operation, attempts, delay=0):
    return await operation()


tries = 0


async def flaky():
    global tries
    tries += 1
    if tries < 3:
        raise ConnectionError("try again")
    return "ok"


print(await retry(flaky, attempts=3))`,
    solution: py`import asyncio


async def retry(operation, attempts, delay=0):
    last_error = None
    for attempt in range(attempts):
        try:
            return await operation()
        except Exception as e:
            last_error = e
            if attempt < attempts - 1 and delay:
                await asyncio.sleep(delay)
    raise last_error


tries = 0


async def flaky():
    global tries
    tries += 1
    if tries < 3:
        raise ConnectionError("try again")
    return "ok"


print(await retry(flaky, attempts=3))`,
    tests: [
      test('Succeeds after failures', py`calls = []
async def op():
    calls.append(1)
    if len(calls) < 3:
        raise ConnectionError('fail ' + str(len(calls)))
    return 'done'
_eq(await retry(op, 5), 'done', 'result')
_eq(len(calls), 3, 'attempts used')`),
      test('Gives up and raises the last error', py`calls = []
async def op():
    calls.append(1)
    raise ValueError('fail ' + str(len(calls)))
try:
    await retry(op, 3)
except ValueError as e:
    _eq(str(e), 'fail 3', 'the error raised')
else:
    raise AssertionError('retry should raise after the last attempt fails')
_eq(len(calls), 3, 'attempts made')`),
      test('Waits between attempts', py`import asyncio
calls = []
async def op():
    calls.append(asyncio.get_event_loop().time())
    if len(calls) < 2:
        raise RuntimeError('x')
    return 1
await retry(op, 2, delay=0.05)
assert calls[1] - calls[0] >= 0.04, 'wait "delay" seconds between attempts'`),
    ],
    hints: ['Loop `attempts` times; `return` inside the `try` on success.', 'Remember the exception in a variable and `raise` it after the loop.'],
  }),
  q({
    n: 45, title: 'One central menu', slug: 'central-menu', topic: 'programs', minutes: 15,
    summary: 'Route every choice through one input loop and a dictionary of handlers.',
    question: 'Write a command-line program that handles item selections through one central menu or input loop.',
    details: [
      '`MENU = {"1": "Coffee", "2": "Tea", "3": "Cake"}`; write `main()` with **one** loop asking `input("Choose 1-3, or q to finish: ")`',
      'A menu number prints `Added <item>`; anything else prints `Not on the menu`',
      '`q` prints `Your order: Coffee, Tea` (in the order chosen) or `You didn\'t order anything.`, then ends',
    ],
    input: `1
2
9
q`,
    starter: py`MENU = {"1": "Coffee", "2": "Tea", "3": "Cake"}


def main():
    order = []


main()`,
    solution: py`MENU = {"1": "Coffee", "2": "Tea", "3": "Cake"}


def main():
    order = []
    while True:
        choice = input("Choose 1-3, or q to finish: ").strip()
        if choice == "q":
            break
        if choice in MENU:
            order.append(MENU[choice])
            print("Added " + MENU[choice])
        else:
            print("Not on the menu")
    if order:
        print("Your order: " + ", ".join(order))
    else:
        print("You didn't order anything.")


main()`,
    tests: [
      test('Adds items and prints the order', py`out = _run_main('1', '3', '1', 'q')
assert 'Added Coffee' in out and 'Added Cake' in out, 'print "Added <item>" for each choice. The program printed:\n' + out
assert 'Your order: Coffee, Cake, Coffee' in out, 'finish with "Your order: Coffee, Cake, Coffee"'`),
      test('Rejects other choices', py`out = _run_main('7', 'tea', 'q')
_eq(out.count('Not on the menu'), 2, 'times "Not on the menu" was printed')`),
      test('Empty order', py`out = _run_main('q')
assert "You didn't order anything." in out, 'print "You didn\'t order anything." when nothing was chosen'`),
    ],
    hints: ['Check `choice in MENU` to look up the item, instead of one `if` per item.', '`", ".join(order)` makes the summary line.'],
  }),
  q({
    n: 46, title: 'Validated form', slug: 'validated-form', topic: 'programs', minutes: 20,
    summary: 'Ask for several fields, report every problem at once, and ask again.',
    question: 'Build a command-line form that validates required fields and displays an error for each invalid field.',
    details: [
      'Write `validate(form)`: `form` is a dictionary with `"name"`, `"email"` and `"age"` (all strings); return a dictionary of field → error message, empty when everything is valid',
      'Rules: name is required (`"Name is required"`); email needs text, an `@`, and a dot after the `@` (`"Enter a valid email"`); age must be a whole number from 13 to 120 (`"Age must be a whole number from 13 to 120"`)',
      'Write `main()`: ask `Name: `, `Email: `, `Age: ` (spaces at the ends removed); print every error as `<field>: <message>`, then ask the whole form again; when valid, print `Thanks, <name>!`',
    ],
    input: `
ana@example
12
Ana
ana@example.com
34`,
    starter: py`def validate(form):
    errors = {}
    return errors


def main():
    pass


main()`,
    solution: py`def validate(form):
    errors = {}
    if not form["name"]:
        errors["name"] = "Name is required"
    email = form["email"]
    at = email.find("@")
    if at < 1 or "." not in email[at + 1:-1]:
        errors["email"] = "Enter a valid email"
    age = form["age"]
    if not age.isdigit() or not 13 <= int(age) <= 120:
        errors["age"] = "Age must be a whole number from 13 to 120"
    return errors


def main():
    while True:
        form = {
            "name": input("Name: ").strip(),
            "email": input("Email: ").strip(),
            "age": input("Age: ").strip(),
        }
        errors = validate(form)
        if not errors:
            print(f"Thanks, {form['name']}!")
            return
        for field, message in errors.items():
            print(f"{field}: {message}")


main()`,
    tests: [
      test('A valid form has no errors', py`_eq(validate({'name': 'Ana', 'email': 'ana@example.com', 'age': '34'}), {}, 'valid form')`),
      test('Reports each invalid field', py`r = validate({'name': '', 'email': 'nope', 'age': 'abc'})
_eq(sorted(r), ['age', 'email', 'name'], 'fields with errors')
_eq(r['name'], 'Name is required', 'name error')`),
      test('Email and age rules', py`for email in ('a@b', '@b.com', 'ab.com', 'a@b.'):
    assert 'email' in validate({'name': 'x', 'email': email, 'age': '20'}), repr(email) + ' should be an invalid email'
for age in ('12', '121', '3.5', '-20', ''):
    assert 'age' in validate({'name': 'x', 'email': 'a@b.co', 'age': age}), repr(age) + ' should be an invalid age'
_eq(validate({'name': 'x', 'email': 'a@b.co', 'age': '13'}), {}, 'age 13 and a short valid email')`),
      test('The program asks again until the form is valid', py`out = _run_main('', 'bad', '50', 'Ana', 'ana@example.com', '34')
assert 'name: Name is required' in out and 'email: Enter a valid email' in out, 'print each error as "<field>: <message>". The program printed:\n' + out
assert 'Thanks, Ana!' in out, 'print "Thanks, Ana!" once the form is valid'`),
    ],
    hints: ['Write `validate` first and test it on its own; `main` just asks, calls it, and prints.', '`text.isdigit()` is True only for whole numbers without signs or dots.'],
  }),
  q({
    n: 47, title: 'Searchable list', slug: 'searchable-list', topic: 'programs', minutes: 15,
    summary: 'Filter a list by what the user types.',
    question: 'Build a searchable command-line list that filters items as the user types a search term.',
    details: [
      'Write `filter_items(items, term)`: the items containing `term`, ignoring case, in their original order (an empty term matches everything)',
      'Write `main()` with `ITEMS = ["Apple", "Banana", "Blueberry", "Cherry", "Grape"]`: it keeps asking `input("Search (blank to quit): ")`, printing each match as `- <item>` or `No matches`; a blank answer ends it',
    ],
    input: `an
berry
kiwi
`,
    starter: py`ITEMS = ["Apple", "Banana", "Blueberry", "Cherry", "Grape"]


def filter_items(items, term):
    return items


def main():
    pass


main()`,
    solution: py`ITEMS = ["Apple", "Banana", "Blueberry", "Cherry", "Grape"]


def filter_items(items, term):
    term = term.lower()
    return [item for item in items if term in item.lower()]


def main():
    while True:
        term = input("Search (blank to quit): ").strip()
        if not term:
            break
        matches = filter_items(ITEMS, term)
        if not matches:
            print("No matches")
        for item in matches:
            print("- " + item)


main()`,
    tests: [
      test('Filters ignoring case', py`items = ['Apple', 'Banana', 'Blueberry', 'Cherry', 'Grape']
_eq(filter_items(items, 'an'), ['Banana'], 'filter_items(items, "an")')
_eq(filter_items(items, 'BERRY'), ['Blueberry'], 'filter_items(items, "BERRY")')
_eq(filter_items(items, 'e'), ['Apple', 'Blueberry', 'Cherry', 'Grape'], 'filter_items(items, "e")')`),
      test('Empty term matches all, unknown matches none', py`_eq(filter_items(['A', 'B'], ''), ['A', 'B'], 'empty term')
_eq(filter_items(['A', 'B'], 'z'), [], 'no match')`),
      test('The program shows matches until a blank search', py`out = _run_main('rr', 'kiwi', '')
assert '- Cherry' in out and '- Blueberry' in out, 'print each match as "- <item>". The program printed:\n' + out
assert 'No matches' in out, 'print "No matches" when nothing matches'`),
    ],
    hints: ['Lower-case both the term and each item before checking `term in item`.'],
  }),
  q({
    n: 48, title: 'To-do manager', slug: 'todo-manager', topic: 'classes', minutes: 25,
    summary: 'A class that adds, completes, deletes and filters tasks, with a small command loop.',
    question: 'Build a to-do program that supports adding, completing, deleting, and filtering tasks.',
    details: [
      '`TodoList()` with `add(title)` → new task id (1, 2, 3, …); `complete(task_id)`; `delete(task_id)`; both raise `KeyError` for an unknown id',
      '`tasks(show="all")` returns a list of `{"id", "title", "done"}` dictionaries in the order added; `show` can be `"all"`, `"active"` or `"done"`',
      '`main()` reads commands until `quit`: `add <title>`, `done <id>`, `delete <id>`, `list [all|active|done]`; `list` prints `[x] 1. Title` for done tasks and `[ ] 2. Title` for active ones',
    ],
    input: `add Buy milk
add Walk the dog
add Read
done 1
delete 3
list
list active
quit`,
    starter: py`class TodoList:
    def __init__(self):
        pass

    def add(self, title):
        pass

    def complete(self, task_id):
        pass

    def delete(self, task_id):
        pass

    def tasks(self, show="all"):
        return []


def main():
    todos = TodoList()


main()`,
    solution: py`class TodoList:
    def __init__(self):
        self._tasks = {}
        self._next_id = 1

    def add(self, title):
        task_id = self._next_id
        self._next_id += 1
        self._tasks[task_id] = {"id": task_id, "title": title, "done": False}
        return task_id

    def complete(self, task_id):
        if task_id not in self._tasks:
            raise KeyError(task_id)
        self._tasks[task_id]["done"] = True

    def delete(self, task_id):
        if task_id not in self._tasks:
            raise KeyError(task_id)
        del self._tasks[task_id]

    def tasks(self, show="all"):
        result = []
        for task in self._tasks.values():
            if show == "all" or (show == "done") == task["done"]:
                result.append(dict(task))
        return result


def main():
    todos = TodoList()
    while True:
        command, _, rest = input("> ").strip().partition(" ")
        try:
            if command == "add":
                print(f"Added task {todos.add(rest)}")
            elif command == "done":
                todos.complete(int(rest))
            elif command == "delete":
                todos.delete(int(rest))
            elif command == "list":
                for task in todos.tasks(rest or "all"):
                    mark = "x" if task["done"] else " "
                    print(f"[{mark}] {task['id']}. {task['title']}")
            elif command == "quit":
                break
            else:
                print("Unknown command")
        except (KeyError, ValueError):
            print("No task with that id")


main()`,
    tests: [
      test('Adds tasks with increasing ids', py`t = TodoList()
_eq([t.add('a'), t.add('b')], [1, 2], 'ids')
_eq(t.tasks(), [{'id': 1, 'title': 'a', 'done': False}, {'id': 2, 'title': 'b', 'done': False}], 'tasks()')`),
      test('Completes, deletes and filters', py`t = TodoList()
for title in ('a', 'b', 'c'):
    t.add(title)
t.complete(1)
t.delete(3)
_eq([x['title'] for x in t.tasks('done')], ['a'], 'done')
_eq([x['title'] for x in t.tasks('active')], ['b'], 'active')
_eq([x['id'] for x in t.tasks()], [1, 2], 'all ids')
_eq(t.add('d'), 4, 'ids are never reused')`),
      test('Unknown ids raise KeyError', py`t = TodoList()
for action in (t.complete, t.delete):
    try:
        action(99)
    except KeyError:
        continue
    raise AssertionError(action.__name__ + '(99) should raise KeyError')`),
      test('The program lists tasks with marks', py`out = _run_main('add Buy milk', 'add Read', 'done 1', 'list', 'list active', 'quit')
assert '[x] 1. Buy milk' in out and '[ ] 2. Read' in out, 'list should print "[x] 1. Buy milk" and "[ ] 2. Read". The program printed:\n' + out
assert out.count('Buy milk') == 2, '"list active" should not show the done task'`),
    ],
    hints: ['Store tasks in a dictionary keyed by id, and keep a separate counter for the next id.', '`"add Buy milk".partition(" ")` splits into the command and the rest.'],
  }),
  q({
    n: 49, title: 'Switch between views', slug: 'switch-views', topic: 'programs', minutes: 15,
    summary: 'A menu that swaps what the screen shows, with a function per view.',
    question: 'Build a command-line menu that switches between different displayed views.',
    details: [
      'Write one function per view: `home` prints `== Home ==` and `Welcome!`; `profile` prints `== Profile ==` and `Name: Ana`; `settings` prints `== Settings ==` and `Theme: dark`',
      '`main()` shows the home view first, then keeps asking `input("View (home, profile, settings, q): ")` and shows the chosen view; unknown names print `No such view`; `q` ends',
      'Keep the views in a dictionary of name → function',
    ],
    input: `profile
settings
help
q`,
    starter: py`def show_home():
    print("== Home ==")
    print("Welcome!")


def main():
    show_home()


main()`,
    solution: py`def show_home():
    print("== Home ==")
    print("Welcome!")


def show_profile():
    print("== Profile ==")
    print("Name: Ana")


def show_settings():
    print("== Settings ==")
    print("Theme: dark")


VIEWS = {"home": show_home, "profile": show_profile, "settings": show_settings}


def main():
    show_home()
    while True:
        choice = input("View (home, profile, settings, q): ").strip().lower()
        if choice == "q":
            break
        view = VIEWS.get(choice)
        if view:
            view()
        else:
            print("No such view")


main()`,
    tests: [
      test('Starts on the home view', py`out = _run_main('q')
assert '== Home ==' in out and 'Welcome!' in out, 'show the home view first. The program printed:\n' + out`),
      test('Switches views in order', py`out = _run_main('settings', 'profile', 'home', 'q')
for text in ('== Settings ==', 'Theme: dark', '== Profile ==', 'Name: Ana'):
    assert text in out, 'missing "' + text + '". The program printed:\n' + out
assert out.index('== Settings ==') < out.index('== Profile ==') < out.rindex('== Home =='), 'views should appear in the order chosen'`),
      test('Unknown views', py`out = _run_main('help', 'q')
assert 'No such view' in out, 'print "No such view" for an unknown name'`),
    ],
    hints: ['Functions are values: `VIEWS = {"home": show_home, ...}`, then `VIEWS[choice]()` calls one.'],
  }),
  q({
    n: 50, title: 'Pagination utility', slug: 'paginator', topic: 'classes', minutes: 20,
    summary: 'Split data into pages and move between them safely.',
    question: 'Build a pagination utility that returns a selected page of data and supports next and previous pages.',
    details: [
      '`Paginator(items, per_page)` starts on page 1; `total_pages` is at least 1 (also for no items); `per_page` below 1 raises `ValueError`',
      '`current()` returns the items on the current page; `page` is the current page number',
      '`next()` and `previous()` move one page and stop at the ends; `go_to(n)` jumps, clamped into 1…total_pages; `has_next()` and `has_previous()` return `True`/`False`',
    ],
    example: py`p = Paginator(list(range(1, 24)), per_page=10)
print(p.current())   # [1, ..., 10]
p.next()
p.next()
print(p.current())   # [21, 22, 23]
print(p.has_next())  # False`,
    starter: py`class Paginator:
    def __init__(self, items, per_page):
        self.items = items
        self.per_page = per_page
        self.page = 1

    def current(self):
        return self.items


p = Paginator(list(range(1, 24)), per_page=10)
print(p.current())`,
    solution: py`class Paginator:
    def __init__(self, items, per_page):
        if per_page < 1:
            raise ValueError("per_page must be at least 1")
        self.items = list(items)
        self.per_page = per_page
        self.page = 1

    @property
    def total_pages(self):
        return max(1, -(-len(self.items) // self.per_page))

    def current(self):
        start = (self.page - 1) * self.per_page
        return self.items[start:start + self.per_page]

    def go_to(self, n):
        self.page = min(max(1, n), self.total_pages)

    def next(self):
        self.go_to(self.page + 1)

    def previous(self):
        self.go_to(self.page - 1)

    def has_next(self):
        return self.page < self.total_pages

    def has_previous(self):
        return self.page > 1


p = Paginator(list(range(1, 24)), per_page=10)
print(p.current())`,
    tests: [
      test('Pages through the items', py`p = Paginator(list(range(1, 24)), 10)
_eq(p.total_pages, 3, 'total_pages')
_eq(p.current(), list(range(1, 11)), 'page 1')
p.next(); p.next()
_eq((p.page, p.current()), (3, [21, 22, 23]), 'page 3')
_eq((p.has_next(), p.has_previous()), (False, True), '(has_next, has_previous) on the last page')`),
      test('Stops at the ends', py`p = Paginator([1, 2, 3], 2)
p.previous()
_eq(p.page, 1, 'previous() on page 1')
p.next(); p.next(); p.next()
_eq(p.page, 2, 'next() past the end')
p.go_to(99)
_eq(p.page, 2, 'go_to(99)')
p.go_to(-5)
_eq(p.page, 1, 'go_to(-5)')`),
      test('No items and bad page sizes', py`p = Paginator([], 5)
_eq((p.total_pages, p.current(), p.has_next()), (1, [], False), 'empty paginator')
try:
    Paginator([1], 0)
except ValueError:
    pass
else:
    raise AssertionError('per_page of 0 should raise ValueError')`),
    ],
    hints: ['Page n starts at index `(n - 1) * per_page`.', 'Total pages is the item count divided by the page size, rounded **up**; `-(-a // b)` rounds up without importing math.', 'Write `go_to` with clamping first; `next` and `previous` can then just call it.'],
  }),
];
