/** JavaScript Medium level, questions 26–50: data structures, classes, closures, timing, async code and DOM components. */
import { domTest, js, page, question, test } from './build';
import type { JsSpec, PageSpec } from './build';

const q = (s: JsSpec) => question('Intermediate', s);
const p = (s: PageSpec) => page('Intermediate', s);

export const mediumPart2 = [
  q({
    n: 26, title: 'Stack', slug: 'stack', topic: 'data-structures',
    summary: 'Build a last-in, first-out structure as a class.',
    question: 'Write a function that implements a stack with push, pop, and peek operations.',
    details: [
      'Write a class `Stack`: `push(item)` adds to the top; `pop()` removes and returns the top item; `peek()` returns it without removing it',
      '`pop()` and `peek()` on an empty stack throw an error',
      '`isEmpty()` returns `true`/`false` and `size()` returns how many items it holds',
    ],
    example: js`const stack = new Stack();
stack.push(1);
stack.push(2);
console.log(stack.pop());   // 2
console.log(stack.peek());  // 1`,
    starter: js`class Stack {
  // push, pop, peek, isEmpty, size
}

const stack = new Stack();
stack.push(1);
stack.push(2);
console.log(stack.pop());`,
    solution: js`class Stack {
  #items = [];

  push(item) {
    this.#items.push(item);
  }

  pop() {
    if (this.isEmpty()) {
      throw new Error('The stack is empty');
    }
    return this.#items.pop();
  }

  peek() {
    if (this.isEmpty()) {
      throw new Error('The stack is empty');
    }
    return this.#items[this.#items.length - 1];
  }

  isEmpty() {
    return this.#items.length === 0;
  }

  size() {
    return this.#items.length;
  }
}

const stack = new Stack();
stack.push(1);
stack.push(2);
console.log(stack.pop());`,
    tests: [
      test('Last in, first out', js`_fn(typeof Stack, 'Stack');
const s = new Stack();
s.push('a'); s.push('b'); s.push('c');
_eq(s.pop(), 'c', 'first pop');
_eq(s.pop(), 'b', 'second pop');
s.push('d');
_eq(s.pop(), 'd', 'pop after pushing d');
_eq(s.pop(), 'a', 'last pop');`),
      test('peek, isEmpty and size', js`const s = new Stack();
_eq(s.isEmpty(), true, 'a new stack isEmpty()');
_eq(s.size(), 0, 'a new stack size()');
s.push(1); s.push(2);
_eq(s.peek(), 2, 'peek()');
_eq(s.size(), 2, 'peek() should not remove the item: size()');
_eq(s.isEmpty(), false, 'isEmpty() with items');`),
      test('Empty stack errors', js`const s = new Stack();
_throws(() => s.pop(), 'pop() on an empty stack');
_throws(() => s.peek(), 'peek() on an empty stack');`),
      test('Each stack has its own items', js`const a = new Stack(), b = new Stack();
a.push(1);
_eq(b.size(), 0, 'a second stack');`),
    ],
    hints: ['Keep the items in an array field; the end of the array is the top of the stack.', 'A private field (`#items`) stops other code from changing the items directly.'],
  }),
  q({
    n: 27, title: 'Queue', slug: 'queue', topic: 'data-structures',
    summary: 'Build a first-in, first-out structure without slow array shifting.',
    question: 'Write a function that implements a queue with enqueue, dequeue, and front operations.',
    details: [
      'Write a class `Queue`: `enqueue(item)` adds at the back; `dequeue()` removes and returns the front item; `front()` returns it without removing it',
      '`dequeue()` and `front()` on an empty queue throw an error',
      '`isEmpty()` and `size()` as for the stack',
      'Try to avoid `shift()`, which moves every remaining item: keep an index of the front instead',
    ],
    example: js`const queue = new Queue();
queue.enqueue('a');
queue.enqueue('b');
console.log(queue.dequeue());  // "a"`,
    starter: js`class Queue {
  // enqueue, dequeue, front, isEmpty, size
}

const queue = new Queue();
queue.enqueue('a');
queue.enqueue('b');
console.log(queue.dequeue());`,
    solution: js`class Queue {
  #items = {};
  #head = 0;
  #tail = 0;

  enqueue(item) {
    this.#items[this.#tail] = item;
    this.#tail++;
  }

  dequeue() {
    const item = this.front();
    delete this.#items[this.#head];
    this.#head++;
    return item;
  }

  front() {
    if (this.isEmpty()) {
      throw new Error('The queue is empty');
    }
    return this.#items[this.#head];
  }

  isEmpty() {
    return this.size() === 0;
  }

  size() {
    return this.#tail - this.#head;
  }
}

const queue = new Queue();
queue.enqueue('a');
queue.enqueue('b');
console.log(queue.dequeue());`,
    tests: [
      test('First in, first out', js`_fn(typeof Queue, 'Queue');
const q = new Queue();
q.enqueue(1); q.enqueue(2); q.enqueue(3);
_eq(q.dequeue(), 1, 'first dequeue');
q.enqueue(4);
_eq(q.dequeue(), 2, 'second dequeue');
_eq(q.dequeue(), 3, 'third dequeue');
_eq(q.dequeue(), 4, 'fourth dequeue');`),
      test('front, isEmpty and size', js`const q = new Queue();
_eq(q.isEmpty(), true, 'a new queue isEmpty()');
q.enqueue('x'); q.enqueue('y');
_eq(q.front(), 'x', 'front()');
_eq(q.size(), 2, 'front() should not remove the item: size()');
q.dequeue(); q.dequeue();
_eq(q.isEmpty(), true, 'isEmpty() after removing everything');
_eq(q.size(), 0, 'size() after removing everything');`),
      test('Empty queue errors', js`const q = new Queue();
_throws(() => q.dequeue(), 'dequeue() on an empty queue');
_throws(() => q.front(), 'front() on an empty queue');
q.enqueue(1); q.dequeue();
_throws(() => q.dequeue(), 'dequeue() after the queue became empty again');`),
    ],
    hints: ['Store items in an object keyed by position, with a `head` index (front) and a `tail` index (next free slot).', '`size()` is `tail - head`.'],
  }),
  q({
    n: 28, title: 'Balanced brackets', slug: 'balanced-brackets', topic: 'data-structures',
    summary: 'Use a stack to match opening and closing brackets.',
    question: 'Write a function that validates whether brackets in a string are balanced.',
    details: ['Write `isBalanced(text)` for `()`, `[]` and `{}`', 'Every opening bracket must be closed by the same kind, in the right order: `"([])"` is balanced, `"([)]"` is not', 'Other characters are ignored'],
    example: js`console.log(isBalanced('{ a: [1, (2)] }'));  // true
console.log(isBalanced('([)]'));             // false`,
    starter: js`function isBalanced(text) {
  // Push opening brackets; each closing bracket must match the top
  return false;
}

console.log(isBalanced('([])'));`,
    solution: js`function isBalanced(text) {
  const pairs = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const char of text) {
    if (char === '(' || char === '[' || char === '{') {
      stack.push(char);
    } else if (char in pairs) {
      if (stack.pop() !== pairs[char]) {
        return false;
      }
    }
  }
  return stack.length === 0;
}

console.log(isBalanced('([])'));`,
    tests: [
      test('Balanced strings', js`_fn(typeof isBalanced, 'isBalanced');
for (const s of ['([])', '{ a: [1, (2)] }', '', 'no brackets', '()[]{}']) _eq(isBalanced(s), true, 'isBalanced(' + JSON.stringify(s) + ')');`),
      test('Unbalanced strings', js`for (const s of ['([)]', '(', ')(', '{[}', '(()', '())']) _eq(isBalanced(s), false, 'isBalanced(' + JSON.stringify(s) + ')');`),
    ],
    hints: ['Push every opening bracket onto a stack.', 'A closing bracket must match the bracket on top of the stack; at the end the stack must be empty.'],
  }),
  q({
    n: 29, title: 'Binary search', slug: 'binary-search', topic: 'algorithms',
    summary: 'Halve the search space each step.',
    question: 'Write a function that implements binary search on a sorted array.',
    details: ['Write `binarySearch(items, target)` that returns the index of `target` in the sorted array, or `-1`', 'Look at the middle item and keep only the half that can contain the target', 'It must look at only about 20 items in an array of a million'],
    example: js`console.log(binarySearch([1, 3, 5, 7, 9], 7));  // 3`,
    starter: js`function binarySearch(items, target) {
  // Keep low and high bounds; check the middle
  return -1;
}

console.log(binarySearch([1, 3, 5, 7, 9], 7));`,
    solution: js`function binarySearch(items, target) {
  let low = 0;
  let high = items.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (items[mid] === target) {
      return mid;
    }
    if (items[mid] < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return -1;
}

console.log(binarySearch([1, 3, 5, 7, 9], 7));`,
    tests: [
      test('Finds items', js`_fn(typeof binarySearch, 'binarySearch');
const a = [1, 3, 5, 7, 9, 11];
a.forEach((v, i) => _eq(binarySearch(a, v), i, 'binarySearch(a, ' + v + ')'));`),
      test('Missing items return -1', js`_eq(binarySearch([1, 3, 5], 4), -1, 'binarySearch([1, 3, 5], 4)');
_eq(binarySearch([1, 3, 5], 0), -1, 'below the first item');
_eq(binarySearch([1, 3, 5], 9), -1, 'above the last item');
_eq(binarySearch([], 1), -1, 'binarySearch([], 1)');`),
      test('Looks at about 20 items in a million', js`const data = Array.from({ length: 1000000 }, (_, i) => i * 2);
let reads = 0;
const watched = new Proxy(data, { get(t, k, r) { if (typeof k === 'string' && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
_eq(binarySearch(watched, 1234566), 617283, 'binarySearch(a million items, 1234566)');
assert(reads <= 45, 'Your search read ' + reads + ' items; binary search needs only about 20. Check the middle and discard half each time.');`),
    ],
    hints: ['Keep `low` and `high` indexes; the middle is `Math.floor((low + high) / 2)`.', 'If the middle item is too small, the target can only be to the right: `low = mid + 1`.'],
  }),
  q({
    n: 30, title: 'Selection sort', slug: 'selection-sort', topic: 'algorithms',
    summary: 'Sort by repeatedly selecting the smallest remaining item.',
    question: 'Write a function that implements selection sort.',
    details: ['Write `selectionSort(items)` that returns a new sorted array (smallest first)', 'Each pass finds the smallest remaining item and swaps it to the front of the unsorted part', 'No `sort()` and no `Math.min()`'],
    example: js`console.log(selectionSort([29, 10, 14, 37, 13]));  // [10, 13, 14, 29, 37]`,
    starter: js`function selectionSort(items) {
  // For each position, find the smallest remaining item and swap it in
  return items;
}

console.log(selectionSort([29, 10, 14, 37, 13]));`,
    solution: js`function selectionSort(items) {
  const result = [...items];
  for (let i = 0; i < result.length - 1; i++) {
    let smallest = i;
    for (let j = i + 1; j < result.length; j++) {
      if (result[j] < result[smallest]) {
        smallest = j;
      }
    }
    [result[i], result[smallest]] = [result[smallest], result[i]];
  }
  return result;
}

console.log(selectionSort([29, 10, 14, 37, 13]));`,
    tests: [
      test('Sorts numbers', js`_fn(typeof selectionSort, 'selectionSort');
_forbid(['sort', 'toSorted', 'min'], () => {
  _eq(selectionSort([29, 10, 14, 37, 13]), [10, 13, 14, 29, 37], 'selectionSort([29, 10, 14, 37, 13])');
  _eq(selectionSort([3, -1, 3, 0]), [-1, 0, 3, 3], 'duplicates and negatives');
  _eq(selectionSort([]), [], 'selectionSort([])');
});`),
      test('Returns a new array', js`const input = [2, 1];
const out = _forbid(['sort', 'toSorted', 'min'], () => selectionSort(input));
_eq(input, [2, 1], 'the array you were given');
assert(out !== input, 'Return a new array');`),
    ],
    hints: ['Copy the array first, then sort the copy.', 'Inner loop: find the index of the smallest item from `i` onwards; then swap it with position `i`.'],
  }),
  q({
    n: 31, title: 'Merge sort', slug: 'merge-sort', topic: 'algorithms',
    summary: 'Divide, sort each half recursively, then merge.',
    question: 'Write a function that implements merge sort.',
    details: ['Write `mergeSort(items)` that returns a new sorted array', 'Split the array in half, sort each half with `mergeSort`, then merge the two sorted halves', 'No `sort()`; it must sort 100,000 numbers in well under a second'],
    example: js`console.log(mergeSort([5, 2, 9, 1, 5, 6]));  // [1, 2, 5, 5, 6, 9]`,
    starter: js`function mergeSort(items) {
  // Split, sort each half, merge
  return items;
}

console.log(mergeSort([5, 2, 9, 1, 5, 6]));`,
    solution: js`function merge(left, right) {
  const result = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    result.push(left[i] <= right[j] ? left[i++] : right[j++]);
  }
  while (i < left.length) result.push(left[i++]);
  while (j < right.length) result.push(right[j++]);
  return result;
}

function mergeSort(items) {
  if (items.length <= 1) {
    return [...items];
  }
  const mid = Math.floor(items.length / 2);
  return merge(mergeSort(items.slice(0, mid)), mergeSort(items.slice(mid)));
}

console.log(mergeSort([5, 2, 9, 1, 5, 6]));`,
    tests: [
      test('Sorts numbers', js`_fn(typeof mergeSort, 'mergeSort');
_forbid(['sort', 'toSorted'], () => {
  _eq(mergeSort([5, 2, 9, 1, 5, 6]), [1, 2, 5, 5, 6, 9], 'mergeSort([5, 2, 9, 1, 5, 6])');
  _eq(mergeSort([1]), [1], 'mergeSort([1])');
  _eq(mergeSort([]), [], 'mergeSort([])');
});`),
      test('Returns a new array', js`const input = [3, 1, 2];
const out = _forbid(['sort', 'toSorted'], () => mergeSort(input));
_eq(input, [3, 1, 2], 'the array you were given');
assert(out !== input, 'Return a new array');`),
      test('Fast on 100,000 numbers', js`let seed = 12345;
const big = Array.from({ length: 100000 }, () => (seed = (seed * 1103515245 + 12345) % 2147483648));
const t = performance.now();
const out = _forbid(['sort', 'toSorted'], () => mergeSort(big));
assert(performance.now() - t < 1000, 'Too slow for merge sort: split in half, sort each half recursively, then merge');
_eq(out.length, big.length, 'the length of the sorted array');
for (let i = 1; i < out.length; i++) if (out[i - 1] > out[i]) throw new Error('mergeSort(big) is not sorted at position ' + i);`),
    ],
    hints: ['Base case: an array of 0 or 1 items is already sorted.', 'Write a `merge(left, right)` helper (like question 13) and use it on the two sorted halves.'],
  }),
  q({
    n: 32, title: 'Bank account', slug: 'bank-account', topic: 'classes',
    summary: 'A class with private state and validated methods.',
    question: 'Write a function that creates a BankAccount class with deposit, withdrawal, and balance methods.',
    details: [
      'Write a class `BankAccount` with `constructor(owner, balance = 0)`',
      '`deposit(amount)` and `withdraw(amount)` change the balance; both throw an error for an amount of 0 or less',
      '`withdraw` throws an error containing `"Insufficient funds"` if the amount is more than the balance',
      '`getBalance()` returns the balance. Keep the balance in a **private** field (`#balance`) so nothing outside can change it',
    ],
    example: js`const account = new BankAccount('Ada', 100);
account.deposit(50);
account.withdraw(30);
console.log(account.getBalance());  // 120`,
    starter: js`class BankAccount {
  // constructor(owner, balance = 0), deposit, withdraw, getBalance
}

const account = new BankAccount('Ada', 100);
account.deposit(50);
console.log(account.getBalance());`,
    solution: js`class BankAccount {
  #balance;

  constructor(owner, balance = 0) {
    this.owner = owner;
    this.#balance = balance;
  }

  deposit(amount) {
    if (amount <= 0) {
      throw new Error('Deposit must be more than 0');
    }
    this.#balance += amount;
  }

  withdraw(amount) {
    if (amount <= 0) {
      throw new Error('Withdrawal must be more than 0');
    }
    if (amount > this.#balance) {
      throw new Error('Insufficient funds');
    }
    this.#balance -= amount;
  }

  getBalance() {
    return this.#balance;
  }
}

const account = new BankAccount('Ada', 100);
account.deposit(50);
console.log(account.getBalance());`,
    tests: [
      test('Deposits and withdrawals', js`_fn(typeof BankAccount, 'BankAccount');
const a = new BankAccount('Ada', 100);
_eq(a.owner, 'Ada', 'owner');
a.deposit(50); a.withdraw(30);
_eq(a.getBalance(), 120, 'balance after +50 and -30');
_eq(new BankAccount('Bo').getBalance(), 0, 'default balance');`),
      test('Invalid amounts throw', js`const a = new BankAccount('Ada', 10);
_throws(() => a.deposit(0), 'deposit(0)');
_throws(() => a.deposit(-5), 'deposit(-5)');
_throws(() => a.withdraw(0), 'withdraw(0)');
_eq(a.getBalance(), 10, 'the balance after rejected amounts');`),
      test('Cannot withdraw more than the balance', js`const a = new BankAccount('Ada', 10);
_throws(() => a.withdraw(11), 'withdraw(11) from 10', /insufficient funds/i);
_eq(a.getBalance(), 10, 'the balance after the rejected withdrawal');
a.withdraw(10);
_eq(a.getBalance(), 0, 'withdrawing everything');`),
      test('The balance is private', js`const a = new BankAccount('Ada', 10);
a.balance = 1000000;
a._balance = 1000000;
_eq(a.getBalance(), 10, 'getBalance() after setting a.balance from outside');`),
    ],
    hints: ['Declare `#balance;` at the top of the class; only the class\'s own methods can read or write it.', 'Validate the amount before changing anything.'],
  }),
  q({
    n: 33, title: 'Vehicle and Car', slug: 'vehicle-car', topic: 'classes',
    summary: 'Extend a base class and reuse its behaviour with super.',
    question: 'Write a class that inherits from a base Vehicle class and adds properties and methods for a Car.',
    details: [
      '`Vehicle` has `constructor(make, model, year)` and `describe()` returning `"2020 Toyota Corolla"`',
      '`Car extends Vehicle`, adds a `doors` property (`constructor(make, model, year, doors)`) and a `honk()` method returning `"Beep!"`',
      '`Car`\'s `describe()` extends the parent\'s text: `"2020 Toyota Corolla, 4 doors"`. Call `super.describe()` instead of repeating the code',
    ],
    example: js`const car = new Car('Toyota', 'Corolla', 2020, 4);
console.log(car.describe());  // "2020 Toyota Corolla, 4 doors"
console.log(car.honk());      // "Beep!"`,
    starter: js`class Vehicle {
  // constructor(make, model, year), describe()
}

class Car {
  // extends Vehicle; adds doors and honk()
}

const car = new Car('Toyota', 'Corolla', 2020, 4);
console.log(car.describe());`,
    solution: js`class Vehicle {
  constructor(make, model, year) {
    this.make = make;
    this.model = model;
    this.year = year;
  }

  describe() {
    return \`\${this.year} \${this.make} \${this.model}\`;
  }
}

class Car extends Vehicle {
  constructor(make, model, year, doors) {
    super(make, model, year);
    this.doors = doors;
  }

  describe() {
    return \`\${super.describe()}, \${this.doors} doors\`;
  }

  honk() {
    return 'Beep!';
  }
}

const car = new Car('Toyota', 'Corolla', 2020, 4);
console.log(car.describe());`,
    tests: [
      test('Vehicle describes itself', js`_fn(typeof Vehicle, 'Vehicle');
const v = new Vehicle('Ford', 'Transit', 2018);
_eq([v.make, v.model, v.year], ['Ford', 'Transit', 2018], 'make, model, year');
_eq(v.describe(), '2018 Ford Transit', 'vehicle.describe()');`),
      test('Car is a Vehicle with doors and honk()', js`_fn(typeof Car, 'Car');
const c = new Car('Toyota', 'Corolla', 2020, 4);
assert(c instanceof Vehicle, 'Car should extend Vehicle');
_eq(c.doors, 4, 'car.doors');
_eq(c.make, 'Toyota', 'car.make (set by the Vehicle constructor)');
_eq(c.honk(), 'Beep!', 'car.honk()');
_eq(c.describe(), '2020 Toyota Corolla, 4 doors', 'car.describe()');`),
      test('Car.describe() calls super.describe()', js`const original = Vehicle.prototype.describe;
try {
  Vehicle.prototype.describe = function () { return 'BASE'; };
  _eq(new Car('A', 'B', 2000, 2).describe(), 'BASE, 2 doors', 'car.describe() when Vehicle.describe() returns "BASE"');
} finally { Vehicle.prototype.describe = original; }`),
    ],
    hints: ['`class Car extends Vehicle` and call `super(make, model, year)` first in its constructor.', 'Inside `Car.describe()`, `super.describe()` runs the parent\'s version.'],
  }),
  q({
    n: 34, title: 'Private counter with a closure', slug: 'closure-counter', topic: 'closures',
    summary: 'Keep state in a function\'s scope instead of a global.',
    question: 'Write a function that creates a private counter using a closure.',
    details: ['Write `makeCounter(start = 0)` that returns a function', 'Each call of the returned function adds 1 and returns the new count', 'Each counter is independent, and the count isn\'t a global variable or a property anyone can change'],
    example: js`const next = makeCounter();
console.log(next());  // 1
console.log(next());  // 2`,
    starter: js`function makeCounter(start = 0) {
  // Return a function that remembers its own count
}

const next = makeCounter();
console.log(next());
console.log(next());`,
    solution: js`function makeCounter(start = 0) {
  let count = start;
  return function () {
    count++;
    return count;
  };
}

const next = makeCounter();
console.log(next());
console.log(next());`,
    tests: [
      test('Counts up from the start', js`_fn(typeof makeCounter, 'makeCounter');
const next = makeCounter();
_fn(typeof next, 'the function makeCounter() returns');
_eq([next(), next(), next()], [1, 2, 3], 'three calls');
const fromTen = makeCounter(10);
_eq(fromTen(), 11, 'makeCounter(10) first call');`),
      test('Counters are independent and private', js`const a = makeCounter(), b = makeCounter();
a(); a();
_eq(b(), 1, 'the second counter\'s first call');
_eq(a(), 3, 'the first counter carries on');
a.count = 100;
_eq(a(), 4, 'setting a property from outside should not change the count');`),
    ],
    hints: ['Declare `let count` inside `makeCounter`; the returned function can still use it after `makeCounter` has finished. That is a closure.'],
  }),
  q({
    n: 35, title: 'Run only once', slug: 'once', topic: 'closures',
    summary: 'Wrap a function so it runs a single time.',
    question: 'Write a function that implements once, so a given function can run only once.',
    details: ['Write `once(fn)` that returns a new function', 'The first call runs `fn` with the same arguments (and `this`) and returns its result', 'Later calls don\'t run `fn` again: they return the first result'],
    example: js`const init = once(() => { console.log('setting up'); return 42; });
init();  // logs "setting up", returns 42
init();  // returns 42 without logging`,
    starter: js`function once(fn) {
  // Remember whether fn has run, and its result
  return fn;
}

const init = once(() => { console.log('setting up'); return 42; });
console.log(init(), init());`,
    solution: js`function once(fn) {
  let called = false;
  let result;
  return function (...args) {
    if (!called) {
      called = true;
      result = fn.apply(this, args);
    }
    return result;
  };
}

const init = once(() => { console.log('setting up'); return 42; });
console.log(init(), init());`,
    tests: [
      test('Runs the function only the first time', js`_fn(typeof once, 'once');
let runs = 0;
const f = once((a, b) => { runs++; return a + b; });
_eq(f(2, 3), 5, 'first call f(2, 3)');
_eq(f(10, 10), 5, 'second call returns the first result');
_eq(runs, 1, 'times the function ran');`),
      test('Keeps this and works when the result is undefined', js`let runs = 0;
const g = once(() => { runs++; });
g(); g(); g();
_eq(runs, 1, 'a function returning undefined still runs once');
const obj = { name: 'box', hello: once(function () { return this.name; }) };
_eq(obj.hello(), 'box', 'this inside the wrapped function');`),
    ],
    hints: ['Use a separate `called` flag; checking `result === undefined` breaks for functions that return nothing.', '`fn.apply(this, args)` passes on both `this` and the arguments.'],
  }),
  q({
    n: 36, title: 'Memoize', slug: 'memoize', topic: 'closures',
    summary: 'Cache results so repeated calls are instant.',
    question: 'Write a function that implements memoize for a function with one primitive argument.',
    details: ['Write `memoize(fn)` that returns a new function taking one argument', 'Store each result in a `Map` keyed by the argument', 'A repeated argument returns the stored result without calling `fn` again (even when the result is `undefined` or `0`)'],
    example: js`const slowSquare = n => { console.log('computing'); return n * n; };
const fastSquare = memoize(slowSquare);
fastSquare(4);  // logs "computing", returns 16
fastSquare(4);  // returns 16 straight away`,
    starter: js`function memoize(fn) {
  // Cache results in a Map
  return fn;
}

const square = memoize(n => { console.log('computing'); return n * n; });
console.log(square(4), square(4));`,
    solution: js`function memoize(fn) {
  const cache = new Map();
  return function (arg) {
    if (!cache.has(arg)) {
      cache.set(arg, fn(arg));
    }
    return cache.get(arg);
  };
}

const square = memoize(n => { console.log('computing'); return n * n; });
console.log(square(4), square(4));`,
    tests: [
      test('Caches results per argument', js`_fn(typeof memoize, 'memoize');
let calls = 0;
const sq = memoize(n => { calls++; return n * n; });
_eq([sq(4), sq(4), sq(5), sq(4)], [16, 16, 25, 16], 'results');
_eq(calls, 2, 'times the original function ran');`),
      test('Caches falsy results too, and keeps types apart', js`let calls = 0;
const f = memoize(x => { calls++; return x === 'none' ? undefined : 0; });
f('none'); f('none'); f(1); f(1);
_eq(calls, 2, 'calls when the results are undefined and 0');
let c2 = 0;
const g = memoize(x => { c2++; return typeof x; });
_eq([g(1), g('1')], ['number', 'string'], '1 and "1" are different arguments');`),
    ],
    hints: ['Check `cache.has(arg)`, not `cache.get(arg)`: a stored `undefined` or `0` is still a cached result.'],
  }),
  q({
    n: 37, title: 'Debounce', slug: 'debounce', topic: 'timing', minutes: 20,
    summary: 'Wait until calls stop before running a function.',
    question: 'Write a function that implements debounce and explain how it behaves while calls keep arriving.',
    details: [
      'Write `debounce(fn, wait)` that returns a new function',
      'Each call restarts a timer; `fn` runs only after `wait` ms pass with no new calls, with the arguments of the **last** call',
      'While calls keep arriving faster than `wait`, `fn` never runs. That is what you want for a search box: search once the user stops typing',
      'Add a short comment in your code explaining this behaviour',
    ],
    example: js`const save = debounce(text => console.log('saved', text), 300);
save('h'); save('he'); save('hello');
// 300 ms after the last call: logs "saved hello" once`,
    starter: js`function debounce(fn, wait) {
  // Restart a timer on every call; run fn when it finishes
  return fn;
}

const save = debounce(text => console.log('saved', text), 300);
save('h');
save('he');
save('hello');`,
    solution: js`// While calls keep arriving less than \`wait\` ms apart, each one cancels the pending timer,
// so fn never runs. Once calls stop for \`wait\` ms, fn runs once with the last arguments.
function debounce(fn, wait) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, wait);
  };
}

const save = debounce(text => console.log('saved', text), 300);
save('h');
save('he');
save('hello');`,
    tests: [
      test('Runs once, after the calls stop, with the last arguments', js`_fn(typeof debounce, 'debounce');
const c = _clock();
try {
  const calls = [];
  const d = debounce(x => calls.push(x), 100);
  d('a'); await c.tick(50); d('b'); await c.tick(50); d('c');
  _eq(calls, [], 'calls while still typing');
  await c.tick(99);
  _eq(calls, [], 'calls 99 ms after the last call');
  await c.tick(1);
  _eq(calls, ['c'], 'calls 100 ms after the last call');
} finally { c.restore(); }`),
      test('Never runs while calls keep arriving', js`const c = _clock();
try {
  let runs = 0;
  const d = debounce(() => runs++, 100);
  for (let i = 0; i < 20; i++) { d(); await c.tick(90); }
  _eq(runs, 0, 'runs while calls arrive every 90 ms');
  await c.tick(100);
  _eq(runs, 1, 'runs after the calls stop');
} finally { c.restore(); }`),
      test('Separate bursts run separately', js`const c = _clock();
try {
  const calls = [];
  const d = debounce(x => calls.push(x), 50);
  d(1); await c.tick(60); d(2); await c.tick(60);
  _eq(calls, [1, 2], 'two bursts');
} finally { c.restore(); }`),
    ],
    hints: ['Keep the timer id in a variable outside the returned function.', 'On each call: `clearTimeout(timer)`, then start a new `setTimeout`.'],
  }),
  q({
    n: 38, title: 'Throttle', slug: 'throttle', topic: 'timing', minutes: 20,
    summary: 'Let a function run at most once per time window.',
    question: 'Write a function that implements throttle and limits how often a callback runs.',
    details: [
      'Write `throttle(fn, wait)` that returns a new function',
      'The first call runs `fn` immediately; calls during the next `wait` ms are ignored; the first call after that runs again',
      'Use it for events that fire very often, like scrolling or resizing',
    ],
    example: js`const log = throttle(() => console.log('scroll'), 200);
log(); log(); log();  // logs once now; the other two are ignored`,
    starter: js`function throttle(fn, wait) {
  // Run now, then ignore calls until wait ms have passed
  return fn;
}

const log = throttle(() => console.log('scroll'), 200);
log();
log();
log();`,
    solution: js`function throttle(fn, wait) {
  let last = -Infinity;
  return function (...args) {
    const now = Date.now();
    if (now - last >= wait) {
      last = now;
      return fn.apply(this, args);
    }
  };
}

const log = throttle(() => console.log('scroll'), 200);
log();
log();
log();`,
    tests: [
      test('The first call runs immediately', js`_fn(typeof throttle, 'throttle');
const c = _clock();
try {
  const calls = [];
  const t = throttle(x => calls.push(x), 100);
  t('a');
  _eq(calls, ['a'], 'calls right after the first call');
} finally { c.restore(); }`),
      test('Calls inside the window are ignored', js`const c = _clock();
try {
  const calls = [];
  const t = throttle(x => calls.push(x), 100);
  t(1); await c.tick(30); t(2); await c.tick(30); t(3);
  _eq(calls, [1], 'calls within 100 ms');
  await c.tick(50); t(4);
  _eq(calls, [1, 4], 'a call 110 ms after the first');
  await c.tick(10); t(5);
  _eq(calls, [1, 4], 'a call 10 ms after that');
} finally { c.restore(); }`),
      test('At most once per window under constant calls', js`const c = _clock();
try {
  let runs = 0;
  const t = throttle(() => runs++, 100);
  for (let i = 0; i < 50; i++) { t(); await c.tick(10); }
  assert(runs >= 4 && runs <= 6, 'Calling every 10 ms for 500 ms should run about 5 times, ran ' + runs);
} finally { c.restore(); }`),
    ],
    hints: ['Remember when `fn` last ran (`Date.now()`).', 'Run only if at least `wait` ms have passed since then.'],
  }),
  q({
    n: 39, title: 'Sleep with a Promise', slug: 'sleep', topic: 'async', minutes: 10,
    summary: 'Wrap setTimeout in a Promise so you can await it.',
    question: 'Write a function that uses a Promise to wait for a specified number of milliseconds.',
    details: ['Write `sleep(ms)` that returns a Promise which resolves after `ms` milliseconds', 'Use it with `await sleep(500)` inside an async function'],
    example: js`async function demo() {
  console.log('start');
  await sleep(500);
  console.log('half a second later');
}
demo();`,
    starter: js`function sleep(ms) {
  // Return a Promise that resolves after ms milliseconds
}

async function demo() {
  console.log('start');
  await sleep(300);
  console.log('300 ms later');
}
demo();`,
    solution: js`function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function demo() {
  console.log('start');
  await sleep(300);
  console.log('300 ms later');
}
demo();`,
    tests: [
      test('Returns a Promise', js`_fn(typeof sleep, 'sleep');
const c = _clock();
try {
  const p = sleep(10);
  assert(p && typeof p.then === 'function', 'sleep() should return a Promise');
  await c.tick(10);
} finally { c.restore(); }`),
      test('Resolves after the given time, not before', js`const c = _clock();
try {
  let done = false;
  sleep(500).then(() => { done = true; });
  await c.tick(499);
  _eq(done, false, 'resolved after 499 ms');
  await c.tick(1);
  _eq(done, true, 'resolved after 500 ms');
} finally { c.restore(); }`),
    ],
    hints: ['`new Promise(resolve => …)` gives you a `resolve` function; call it from a `setTimeout`.'],
  }),
  q({
    n: 40, title: 'Tasks in sequence', slug: 'async-sequence', topic: 'async',
    summary: 'Await async tasks one after another.',
    question: 'Write a function that runs several asynchronous tasks in sequence and returns their results.',
    details: ['Write `async function runInSequence(tasks)`: `tasks` is an array of functions that return Promises', 'Start each task only after the previous one has finished, and return the results in order'],
    example: js`const results = await runInSequence([
  () => sleep(100).then(() => 'first'),
  () => sleep(50).then(() => 'second'),
]);
console.log(results);  // ["first", "second"], after about 150 ms`,
    starter: js`async function runInSequence(tasks) {
  // Await each task in turn
  return [];
}

const wait = (ms, value) => new Promise(r => setTimeout(() => r(value), ms));
runInSequence([() => wait(100, 'first'), () => wait(50, 'second')]).then(console.log);`,
    solution: js`async function runInSequence(tasks) {
  const results = [];
  for (const task of tasks) {
    results.push(await task());
  }
  return results;
}

const wait = (ms, value) => new Promise(r => setTimeout(() => r(value), ms));
runInSequence([() => wait(100, 'first'), () => wait(50, 'second')]).then(console.log);`,
    tests: [
      test('Returns results in order', js`_fn(typeof runInSequence, 'runInSequence');
const c = _clock();
try {
  const wait = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
  let out;
  runInSequence([() => wait(100, 'a'), () => wait(10, 'b'), () => wait(50, 'c')]).then(r => { out = r; });
  await c.tick(160);
  _eq(out, ['a', 'b', 'c'], 'results after 160 ms');
} finally { c.restore(); }`),
      test('Each task starts after the previous one finished', js`const c = _clock();
try {
  const log = [];
  const task = (name, ms) => () => { log.push('start ' + name); return new Promise(r => setTimeout(() => { log.push('end ' + name); r(name); }, ms)); };
  runInSequence([task('a', 100), task('b', 100)]);
  await c.tick(50);
  _eq(log, ['start a'], 'after 50 ms only the first task should have started');
  await c.tick(200);
  _eq(log, ['start a', 'end a', 'start b', 'end b'], 'the order of events');
} finally { c.restore(); }`),
      test('An empty list gives an empty array', js`_eq(await runInSequence([]), [], 'runInSequence([])');`),
    ],
    hints: ['A `for…of` loop with `await task()` inside waits for each task before starting the next.', '`tasks.map(t => t())` would start them all at once: that is the next question.'],
  }),
  q({
    n: 41, title: 'Tasks at the same time', slug: 'async-concurrent', topic: 'async',
    summary: 'Start async tasks together and collect their results in order.',
    question: 'Write a function that runs several asynchronous tasks concurrently and returns their results.',
    details: ['Write `async function runConcurrently(tasks)`: `tasks` is an array of functions that return Promises', 'Start them all together and return the results in the **same order as the tasks** (not the order they finish)', 'Three tasks of 100 ms should take about 100 ms in total, not 300'],
    example: js`const results = await runConcurrently([
  () => sleep(100).then(() => 'slow'),
  () => sleep(10).then(() => 'fast'),
]);
console.log(results);  // ["slow", "fast"], after about 100 ms`,
    starter: js`async function runConcurrently(tasks) {
  // Start every task, then wait for all of them
  return [];
}

const wait = (ms, value) => new Promise(r => setTimeout(() => r(value), ms));
runConcurrently([() => wait(100, 'slow'), () => wait(10, 'fast')]).then(console.log);`,
    solution: js`async function runConcurrently(tasks) {
  return Promise.all(tasks.map(task => task()));
}

const wait = (ms, value) => new Promise(r => setTimeout(() => r(value), ms));
runConcurrently([() => wait(100, 'slow'), () => wait(10, 'fast')]).then(console.log);`,
    tests: [
      test('All tasks run at the same time', js`_fn(typeof runConcurrently, 'runConcurrently');
const c = _clock();
try {
  const wait = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
  let out;
  runConcurrently([() => wait(100, 'a'), () => wait(100, 'b'), () => wait(100, 'c')]).then(r => { out = r; });
  await c.tick(100);
  _eq(out, ['a', 'b', 'c'], 'results after 100 ms (three 100 ms tasks)');
} finally { c.restore(); }`),
      test('Results keep the order of the tasks', js`const c = _clock();
try {
  const wait = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
  let out;
  runConcurrently([() => wait(100, 'slow'), () => wait(10, 'fast')]).then(r => { out = r; });
  await c.tick(100);
  _eq(out, ['slow', 'fast'], 'results');
} finally { c.restore(); }`),
      test('A failing task rejects', js`await _rejects(() => runConcurrently([() => Promise.resolve(1), () => Promise.reject(new Error('boom'))]), 'runConcurrently with a failing task');`),
    ],
    hints: ['`tasks.map(task => task())` starts every task and gives you an array of Promises.', '`Promise.all(promises)` waits for all of them and keeps their order.'],
  }),
  p({
    n: 42, title: 'Fetch JSON with loading and errors', slug: 'fetch-json', topic: 'async', minutes: 20,
    summary: 'Load data from an API, show a loading state, and handle failures.',
    question: 'Write a function that fetches JSON from an API, handles errors, and displays a loading state.',
    details: [
      'Write `setupUserLoader(root)`: `root` has a `<button class="load">`, a `<p class="status">` and a `<ul class="users">`',
      'Clicking the button fetches `https://jsonplaceholder.typicode.com/users`. While waiting: the status says `Loading…` and the button is disabled',
      'On success: one `<li>` per user with their `name`, the status becomes empty, and the button is enabled again',
      'On failure (a network error **or** a response that isn\'t OK, such as 404): the status says `Could not load users.` and the button is enabled again',
    ],
    body: `<div class="users-app">
  <button type="button" class="load">Load users</button>
  <p class="status"></p>
  <ul class="users"></ul>
</div>`,
    starter: js`function setupUserLoader(root) {
  // On click: show "Loading…", fetch, then show the users or an error
}

setupUserLoader(document.querySelector('.users-app'));`,
    solution: js`const USERS_URL = 'https://jsonplaceholder.typicode.com/users';

function setupUserLoader(root) {
  const button = root.querySelector('.load');
  const status = root.querySelector('.status');
  const list = root.querySelector('.users');

  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Loading…';
    try {
      const response = await fetch(USERS_URL);
      if (!response.ok) {
        throw new Error(\`HTTP \${response.status}\`);
      }
      const users = await response.json();
      list.replaceChildren(...users.map(user => {
        const item = document.createElement('li');
        item.textContent = user.name;
        return item;
      }));
      status.textContent = '';
    } catch (error) {
      status.textContent = 'Could not load users.';
    } finally {
      button.disabled = false;
    }
  });
}

setupUserLoader(document.querySelector('.users-app'));`,
    tests: [
      domTest('Shows a loading state, then the users', js`_fn(typeof setupUserLoader, 'setupUserLoader');
const realFetch = window.fetch;
let finish, asked = null;
window.fetch = url => { asked = String(url); return new Promise(r => { finish = r; }); };
const box = _mount('<div><button type="button" class="load">Load users</button><p class="status"></p><ul class="users"></ul></div>');
try {
  setupUserLoader(box.firstElementChild);
  _click(box.querySelector('.load'), 'The Load users button');
  await tick();
  _eq(asked, 'https://jsonplaceholder.typicode.com/users', 'the URL fetched');
  _eq(_text(box.querySelector('.status')), 'Loading…', 'the status while loading');
  _eq(box.querySelector('.load').disabled, true, 'button.disabled while loading');
  finish({ ok: true, status: 200, json: async () => [{ name: 'Leanne Graham' }, { name: 'Ervin Howell' }] });
  await tick(); await tick();
  _eq([...box.querySelectorAll('.users li')].map(li => _text(li)), ['Leanne Graham', 'Ervin Howell'], 'the user list');
  _eq(_text(box.querySelector('.status')), '', 'the status after loading');
  _eq(box.querySelector('.load').disabled, false, 'button.disabled after loading');
} finally { window.fetch = realFetch; box.remove(); }`),
      domTest('A failed response shows an error', js`const realFetch = window.fetch;
window.fetch = async () => ({ ok: false, status: 404, json: async () => [{ name: 'Not found' }] });
const box = _mount('<div><button type="button" class="load">Load users</button><p class="status"></p><ul class="users"></ul></div>');
try {
  setupUserLoader(box.firstElementChild);
  _click(box.querySelector('.load'));
  await tick(); await tick();
  _eq(_text(box.querySelector('.status')), 'Could not load users.', 'the status after a 404 (fetch does not reject on 404: check response.ok)');
  _eq(box.querySelector('.load').disabled, false, 'button.disabled after the error');
} finally { window.fetch = realFetch; box.remove(); }`),
      domTest('A network error shows an error', js`const realFetch = window.fetch;
window.fetch = async () => { throw new TypeError('Failed to fetch'); };
const box = _mount('<div><button type="button" class="load">Load users</button><p class="status"></p><ul class="users"></ul></div>');
try {
  setupUserLoader(box.firstElementChild);
  _click(box.querySelector('.load'));
  await tick(); await tick();
  _eq(_text(box.querySelector('.status')), 'Could not load users.', 'the status after a network error');
  _eq(box.querySelector('.load').disabled, false, 'button.disabled after the error');
} finally { window.fetch = realFetch; box.remove(); }`),
    ],
    hints: ['`fetch` only rejects for network errors; a 404 still resolves, so check `response.ok` and throw yourself.', 'Put the clean-up (`button.disabled = false`) in a `finally` block so it runs in every case.'],
  }),
  q({
    n: 43, title: 'Cancel stale searches', slug: 'cancel-search', topic: 'async', minutes: 20,
    summary: 'Abort an in-progress request when a newer one starts.',
    question: 'Write a function that cancels an in-progress fetch request when the user starts a new search.',
    details: [
      'Write `createSearcher()` that returns an async function `search(term)`',
      '`search(term)` fetches `https://api.example.com/search?q=<term>` (encode the term with `encodeURIComponent`) and returns the parsed JSON',
      'Starting a new search aborts the previous request with an `AbortController` (pass its `signal` to `fetch`)',
      'A search that was aborted resolves to `null` instead of throwing; other errors are thrown as usual',
    ],
    example: js`const search = createSearcher();
search('ja');            // aborted by the next call → resolves to null
search('java').then(r => console.log(r));  // the results for "java"`,
    starter: js`function createSearcher() {
  // Keep the current AbortController; abort it when a new search starts
  return async function search(term) {
    const response = await fetch('https://api.example.com/search?q=' + term);
    return response.json();
  };
}`,
    solution: js`function createSearcher() {
  let controller = null;

  return async function search(term) {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    try {
      const response = await fetch(\`https://api.example.com/search?q=\${encodeURIComponent(term)}\`, { signal });
      return await response.json();
    } catch (error) {
      if (error.name === 'AbortError') {
        return null;
      }
      throw error;
    }
  };
}`,
    tests: [
      test('Fetches the encoded URL with a signal', js`_fn(typeof createSearcher, 'createSearcher');
const realFetch = globalThis.fetch;
const seen = [];
globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), signal: opts && opts.signal }); return { ok: true, json: async () => ['result'] }; };
try {
  const search = createSearcher();
  _eq(await search('c++ & js'), ['result'], 'search("c++ & js")');
  _eq(seen[0].url, 'https://api.example.com/search?q=c%2B%2B%20%26%20js', 'the URL (use encodeURIComponent)');
  assert(seen[0].signal && typeof seen[0].signal.aborted === 'boolean', 'Pass { signal } from an AbortController to fetch');
} finally { globalThis.fetch = realFetch; }`),
      test('A new search aborts the previous one', js`const realFetch = globalThis.fetch;
const pending = [];
globalThis.fetch = (url, opts) => new Promise((resolve, reject) => {
  const signal = opts && opts.signal;
  const entry = { url: String(url), signal, resolve: v => resolve({ ok: true, json: async () => v }) };
  pending.push(entry);
  if (signal) signal.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
});
try {
  const search = createSearcher();
  const first = search('ja');
  const second = search('java');
  await tick();
  _eq(pending.length, 2, 'requests started');
  _eq(pending[0].signal && pending[0].signal.aborted, true, 'the first request\'s signal is aborted');
  _eq(await first, null, 'the aborted search resolves to');
  pending[1].resolve(['JavaScript']);
  _eq(await second, ['JavaScript'], 'the latest search');
} finally { globalThis.fetch = realFetch; }`),
      test('Other errors are still thrown', js`const realFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
try {
  const search = createSearcher();
  const err = await _rejects(() => search('x'), 'a search that fails with a network error');
  _eq(err && err.name, 'TypeError', 'the error type');
} finally { globalThis.fetch = realFetch; }`),
    ],
    hints: ['Keep the current `AbortController` in a variable outside `search`, and call `.abort()` on it at the start of each search.', 'An aborted fetch rejects with an error whose `name` is `"AbortError"`: catch that one and return `null`.'],
  }),
  q({
    n: 44, title: 'Retry a failing operation', slug: 'async-retry', topic: 'async',
    summary: 'Try again a limited number of times, waiting between attempts.',
    question: 'Write a function that retries a failed asynchronous operation up to a specified number of times.',
    details: [
      'Write `async function retry(operation, attempts, delay = 0)`: `operation` is a function that returns a Promise',
      'Return the first successful result; wait `delay` ms between attempts',
      'If every attempt fails, throw the **last** error; `operation` runs at most `attempts` times',
    ],
    example: js`const data = await retry(() => fetch(url).then(r => r.json()), 3, 500);`,
    starter: js`async function retry(operation, attempts, delay = 0) {
  // Try up to attempts times; wait delay ms between tries
  return operation();
}`,
    solution: js`const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function retry(operation, attempts, delay = 0) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await wait(delay);
      }
    }
  }
  throw lastError;
}`,
    tests: [
      test('Succeeds after some failures', js`_fn(typeof retry, 'retry');
let calls = 0;
const flaky = async () => { calls++; if (calls < 3) throw new Error('fail ' + calls); return 'ok'; };
_eq(await retry(flaky, 5), 'ok', 'retry(flaky, 5)');
_eq(calls, 3, 'attempts used');`),
      test('Throws the last error after the final attempt', js`let calls = 0;
const broken = async () => { calls++; throw new Error('fail ' + calls); };
const err = await _rejects(() => retry(broken, 3), 'retry(broken, 3)');
_eq(calls, 3, 'attempts made');
_eq(err && err.message, 'fail 3', 'the error thrown');`),
      test('Waits between attempts', js`const c = _clock();
try {
  const times = [];
  let out;
  retry(async () => { times.push(c.now); if (times.length < 3) throw new Error('x'); return 'done'; }, 3, 200).then(v => { out = v; });
  await c.tick(450);
  _eq(times.map(t => t - times[0]), [0, 200, 400], 'when each attempt started (ms after the first)');
  _eq(out, 'done', 'the result');
} finally { c.restore(); }`),
    ],
    hints: ['Loop `attempts` times with `try { return await operation(); } catch (e) { … }`.', 'Remember the error, wait, and only throw after the loop ends.'],
  }),
  p({
    n: 45, title: 'Event delegation', slug: 'event-delegation', topic: 'events', minutes: 15,
    summary: 'Handle clicks on many items with one listener on their parent.',
    question: 'Write a function that adds event delegation to a list so clicks on its items are handled by the parent.',
    details: [
      'Write `setupSelectableList(list)`: `list` is a `<ul>` of `<li>` items (items can contain other elements, such as a `<strong>`)',
      'Add **one** click listener to the `<ul>`, not one per item',
      'Clicking an item (or anything inside it) toggles the class `selected` on that `<li>`',
      'Items added to the list later work without extra code',
    ],
    body: `<ul class="choices">
  <li><strong>Apples</strong> (red)</li>
  <li><strong>Bananas</strong> (yellow)</li>
  <li><strong>Grapes</strong> (green)</li>
</ul>`,
    css: `.choices li { cursor: pointer; padding: 0.25rem 0; }
.choices li.selected { background: #e0e7ff; }`,
    starter: js`function setupSelectableList(list) {
  // One listener on the list; find which <li> was clicked
}

setupSelectableList(document.querySelector('.choices'));`,
    solution: js`function setupSelectableList(list) {
  list.addEventListener('click', event => {
    const item = event.target.closest('li');
    if (item && list.contains(item)) {
      item.classList.toggle('selected');
    }
  });
}

setupSelectableList(document.querySelector('.choices'));`,
    tests: [
      domTest('Clicking an item toggles selected', js`_fn(typeof setupSelectableList, 'setupSelectableList');
const box = _mount('<ul><li><strong>A</strong> one</li><li><strong>B</strong> two</li></ul>');
try {
  const [a, b] = box.querySelectorAll('li');
  setupSelectableList(box.querySelector('ul'));
  _click(a);
  _eq(a.classList.contains('selected'), true, 'first item after a click');
  _eq(b.classList.contains('selected'), false, 'second item');
  _click(a);
  _eq(a.classList.contains('selected'), false, 'first item after a second click');
} finally { box.remove(); }`),
      domTest('Clicks on elements inside an item count', js`const box = _mount('<ul><li><strong>A</strong> one</li></ul>');
try {
  setupSelectableList(box.querySelector('ul'));
  _click(box.querySelector('strong'));
  _eq(box.querySelector('li').classList.contains('selected'), true, 'the item after clicking its <strong>');
  assert(!box.querySelector('strong').classList.contains('selected'), 'Toggle the class on the <li>, not on the clicked child (use event.target.closest("li"))');
} finally { box.remove(); }`),
      domTest('One listener on the list handles new items', js`const added = [];
const original = Element.prototype.addEventListener;
Element.prototype.addEventListener = function (...args) { added.push(this.tagName); return original.apply(this, args); };
const box = _mount('<ul><li>A</li><li>B</li></ul>');
try {
  setupSelectableList(box.querySelector('ul'));
  Element.prototype.addEventListener = original;
  assert(!added.includes('LI'), 'Listeners were added to the <li> items: add one listener to the <ul> instead');
  const late = document.createElement('li');
  late.textContent = 'C';
  box.querySelector('ul').append(late);
  _click(late);
  _eq(late.classList.contains('selected'), true, 'an item added later');
} finally { Element.prototype.addEventListener = original; box.remove(); }`),
    ],
    hints: ['Clicks bubble up from the clicked element to its parents, so the `<ul>` hears them all.', '`event.target.closest(\'li\')` finds the item that contains the clicked element.'],
  }),
  p({
    n: 46, title: 'Validated form', slug: 'validated-form', topic: 'forms', minutes: 20,
    summary: 'Check required fields and show an error beside each invalid one.',
    question: 'Build a form that validates required fields and displays an error beside each invalid field.',
    details: [
      'Write `setupSignupForm(form)`. The form has the fields `name`, `email` and `password`, each followed by a `<span class="error">`',
      'On submit (prevent the reload), check: name is not empty; email is not empty and looks like `x@y.z`; password has at least 8 characters. Ignore spaces at both ends',
      'For each invalid field: put a message in its error span and set `aria-invalid="true"` on the input. For each valid field: empty its span and remove `aria-invalid`',
      'When everything is valid, show `Thanks for signing up!` in `<p class="success">`; otherwise keep it empty',
    ],
    body: `<form class="signup" novalidate>
  <label>Name <input name="name"></label> <span class="error"></span><br>
  <label>Email <input name="email"></label> <span class="error"></span><br>
  <label>Password <input name="password" type="password"></label> <span class="error"></span><br>
  <button type="submit">Sign up</button>
  <p class="success"></p>
</form>`,
    css: `.signup .error { color: #b91c1c; font-size: 0.9rem; }
.signup [aria-invalid="true"] { border-color: #b91c1c; }
.signup .success { color: #15803d; }`,
    starter: js`function setupSignupForm(form) {
  // On submit: validate each field and show its error beside it
}

setupSignupForm(document.querySelector('.signup'));`,
    solution: js`const RULES = {
  name: value => (value === '' ? 'Please enter your name.' : ''),
  email: value => {
    if (value === '') return 'Please enter your email.';
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? '' : 'Please enter a valid email address.';
  },
  password: value => (value.length < 8 ? 'Use at least 8 characters.' : ''),
};

function errorFor(input) {
  let el = input.closest('label') || input;
  do { el = el.nextElementSibling; } while (el && !el.classList.contains('error'));
  return el;
}

function setupSignupForm(form) {
  const success = form.querySelector('.success');
  form.addEventListener('submit', event => {
    event.preventDefault();
    let valid = true;
    for (const [name, rule] of Object.entries(RULES)) {
      const input = form.elements[name];
      const message = rule(input.value.trim());
      errorFor(input).textContent = message;
      if (message) {
        valid = false;
        input.setAttribute('aria-invalid', 'true');
      } else {
        input.removeAttribute('aria-invalid');
      }
    }
    success.textContent = valid ? 'Thanks for signing up!' : '';
  });
}

setupSignupForm(document.querySelector('.signup'));`,
    tests: [
      domTest('Empty fields show an error beside each one', js`_fn(typeof setupSignupForm, 'setupSignupForm');
const html = '<form novalidate><label>Name <input name="name"></label> <span class="error"></span><label>Email <input name="email"></label> <span class="error"></span><label>Password <input name="password" type="password"></label> <span class="error"></span><button type="submit">Sign up</button><p class="success"></p></form>';
const box = _mount(html);
try {
  const form = box.querySelector('form');
  setupSignupForm(form);
  _submit(form);
  const errors = [...form.querySelectorAll('.error')];
  errors.forEach((e, i) => assert(_text(e).length > 0, 'Error ' + (i + 1) + ' (' + ['name', 'email', 'password'][i] + ') should have a message'));
  for (const n of ['name', 'email', 'password']) _eq(form.elements[n].getAttribute('aria-invalid'), 'true', n + ' aria-invalid');
  _eq(_text(form.querySelector('.success')), '', 'the success message');
} finally { box.remove(); }`),
      domTest('Checks the email format and password length', js`const html = '<form novalidate><label>Name <input name="name"></label> <span class="error"></span><label>Email <input name="email"></label> <span class="error"></span><label>Password <input name="password" type="password"></label> <span class="error"></span><button type="submit">Sign up</button><p class="success"></p></form>';
const box = _mount(html);
try {
  const form = box.querySelector('form');
  setupSignupForm(form);
  _type(form.elements.name, 'Ada');
  _type(form.elements.email, 'ada-at-example');
  _type(form.elements.password, 'short');
  _submit(form);
  const errors = [...form.querySelectorAll('.error')].map(e => _text(e));
  _eq(errors[0], '', 'the name error (name is filled in)');
  assert(errors[1].length > 0, '"ada-at-example" is not a valid email: show an error');
  assert(errors[2].length > 0, '"short" has fewer than 8 characters: show an error');
  _eq(form.elements.name.hasAttribute('aria-invalid'), false, 'name should not be aria-invalid');
} finally { box.remove(); }`),
      domTest('A valid form clears errors and shows the success message', js`const html = '<form novalidate><label>Name <input name="name"></label> <span class="error"></span><label>Email <input name="email"></label> <span class="error"></span><label>Password <input name="password" type="password"></label> <span class="error"></span><button type="submit">Sign up</button><p class="success"></p></form>';
const box = _mount(html);
try {
  const form = box.querySelector('form');
  setupSignupForm(form);
  _submit(form);
  _type(form.elements.name, '  Ada  ');
  _type(form.elements.email, 'ada@example.com');
  _type(form.elements.password, 'correct horse');
  _submit(form);
  _eq([...form.querySelectorAll('.error')].map(e => _text(e)), ['', '', ''], 'the error messages');
  for (const n of ['name', 'email', 'password']) _eq(form.elements[n].hasAttribute('aria-invalid'), false, n + ' aria-invalid removed');
  _eq(_text(form.querySelector('.success')), 'Thanks for signing up!', 'the success message');
  _type(form.elements.name, '   ');
  _submit(form);
  assert(_text(form.querySelectorAll('.error')[0]).length > 0, 'A name of only spaces is empty');
  _eq(_text(form.querySelector('.success')), '', 'the success message after the form became invalid again');
} finally { box.remove(); }`),
    ],
    hints: ['Keep one small validation function per field that returns an error message or `""`.', 'Find each field\'s error span next to its label with `nextElementSibling`.'],
  }),
  p({
    n: 47, title: 'Searchable list', slug: 'searchable-list', topic: 'dom', minutes: 15,
    summary: 'Filter a list as the user types.',
    question: 'Build a searchable list that filters items as the user types.',
    details: [
      'Write `setupSearchList(root)`: `root` has an `<input type="search">`, a `<ul>` of items and a `<p class="empty">`',
      'On every `input` event, hide the items whose text doesn\'t contain the search text (ignore upper/lower case and spaces around the search). Hide with `item.hidden = true`',
      'When nothing matches, the empty paragraph says `No matches`; otherwise it is empty',
    ],
    body: `<div class="search-list">
  <input type="search" placeholder="Search fruit">
  <ul>
    <li>Apple</li>
    <li>Banana</li>
    <li>Blueberry</li>
    <li>Cherry</li>
    <li>Pineapple</li>
  </ul>
  <p class="empty"></p>
</div>`,
    starter: js`function setupSearchList(root) {
  // On input: show only the items that contain the search text
}

setupSearchList(document.querySelector('.search-list'));`,
    solution: js`function setupSearchList(root) {
  const input = root.querySelector('input');
  const items = [...root.querySelectorAll('li')];
  const empty = root.querySelector('.empty');

  input.addEventListener('input', () => {
    const term = input.value.trim().toLowerCase();
    let shown = 0;
    for (const item of items) {
      const match = item.textContent.toLowerCase().includes(term);
      item.hidden = !match;
      if (match) shown++;
    }
    empty.textContent = shown === 0 ? 'No matches' : '';
  });
}

setupSearchList(document.querySelector('.search-list'));`,
    tests: [
      domTest('Filters as you type, ignoring case', js`_fn(typeof setupSearchList, 'setupSearchList');
const box = _mount('<div><input type="search"><ul><li>Apple</li><li>Banana</li><li>Blueberry</li><li>Pineapple</li></ul><p class="empty"></p></div>');
try {
  setupSearchList(box.firstElementChild);
  const visible = () => [...box.querySelectorAll('li')].filter(li => !li.hidden).map(li => _text(li));
  _type(box.querySelector('input'), 'APPLE');
  _eq(visible(), ['Apple', 'Pineapple'], 'items shown for "APPLE"');
  _type(box.querySelector('input'), ' b ');
  _eq(visible(), ['Banana', 'Blueberry'], 'items shown for " b "');
  _type(box.querySelector('input'), '');
  _eq(visible().length, 4, 'items shown when the search is cleared');
} finally { box.remove(); }`),
      domTest('Shows "No matches" when nothing matches', js`const box = _mount('<div><input type="search"><ul><li>Apple</li><li>Banana</li></ul><p class="empty"></p></div>');
try {
  setupSearchList(box.firstElementChild);
  _type(box.querySelector('input'), 'kiwi');
  _eq(_text(box.querySelector('.empty')), 'No matches', 'the empty message');
  _type(box.querySelector('input'), 'an');
  _eq(_text(box.querySelector('.empty')), '', 'the empty message when something matches');
} finally { box.remove(); }`),
    ],
    hints: ['The `input` event fires on every keystroke (and when the search is cleared).', 'Set `item.hidden = !matches` for each item, and count how many are shown.'],
  }),
  p({
    n: 48, title: 'To-do list', slug: 'todo-list', topic: 'dom', minutes: 25,
    summary: 'Add, complete, delete and filter tasks, with state kept in an array.',
    question: 'Build a to-do list that supports adding, completing, deleting, and filtering tasks.',
    details: [
      'Write `setupTodos(root)`. `root` has a `<form class="add">` with an `<input>`, a `<ul class="todos">`, and filter buttons with `data-filter="all"`, `"active"` and `"completed"`',
      'Submitting the form adds a task (trimmed; ignore empty input) and clears the input',
      'Each task is an `<li>` with a checkbox (`<input type="checkbox">`), a `<span>` with the text, and a `<button class="delete">`. Ticking the checkbox marks it done: the `<li>` gets the class `done`',
      'The filter buttons show all, only active (not done) or only completed tasks; the current filter stays applied after adding or changing tasks',
      'Keep the tasks in an array and redraw the list from it, rather than reading state back from the page',
    ],
    body: `<div class="todo-app">
  <form class="add">
    <input placeholder="What needs doing?">
    <button type="submit">Add</button>
  </form>
  <div class="filters">
    <button type="button" data-filter="all">All</button>
    <button type="button" data-filter="active">Active</button>
    <button type="button" data-filter="completed">Completed</button>
  </div>
  <ul class="todos"></ul>
</div>`,
    css: `.todos li.done span { text-decoration: line-through; color: #6b7280; }
.filters { margin: 0.5rem 0; }`,
    starter: js`function setupTodos(root) {
  // Keep tasks in an array: [{ id, text, done }]
  // Redraw the list whenever something changes
}

setupTodos(document.querySelector('.todo-app'));`,
    solution: js`function setupTodos(root) {
  const form = root.querySelector('.add');
  const input = form.querySelector('input');
  const list = root.querySelector('.todos');
  let todos = [];
  let filter = 'all';
  let nextId = 1;

  function render() {
    const shown = todos.filter(t => filter === 'all' || (filter === 'active' ? !t.done : t.done));
    list.replaceChildren(...shown.map(todo => {
      const item = document.createElement('li');
      item.dataset.id = todo.id;
      item.classList.toggle('done', todo.done);
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = todo.done;
      const text = document.createElement('span');
      text.textContent = todo.text;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete';
      remove.textContent = 'Delete';
      item.append(box, text, remove);
      return item;
    }));
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (text === '') return;
    todos.push({ id: nextId++, text, done: false });
    input.value = '';
    render();
  });

  list.addEventListener('change', event => {
    if (event.target.type !== 'checkbox') return;
    const id = Number(event.target.closest('li').dataset.id);
    todos = todos.map(t => (t.id === id ? { ...t, done: event.target.checked } : t));
    render();
  });

  list.addEventListener('click', event => {
    if (!event.target.matches('.delete')) return;
    const id = Number(event.target.closest('li').dataset.id);
    todos = todos.filter(t => t.id !== id);
    render();
  });

  root.querySelector('.filters').addEventListener('click', event => {
    const value = event.target.dataset.filter;
    if (!value) return;
    filter = value;
    render();
  });

  render();
}

setupTodos(document.querySelector('.todo-app'));`,
    tests: [
      domTest('Adds tasks', js`_fn(typeof setupTodos, 'setupTodos');
const html = '<div><form class="add"><input><button type="submit">Add</button></form><div class="filters"><button type="button" data-filter="all">All</button><button type="button" data-filter="active">Active</button><button type="button" data-filter="completed">Completed</button></div><ul class="todos"></ul></div>';
const box = _mount(html);
try {
  setupTodos(box.firstElementChild);
  const form = box.querySelector('form.add'), input = form.querySelector('input');
  _type(input, ' Buy milk '); _submit(form);
  _eq(input.value, '', 'the input after adding');
  _type(input, 'Walk the dog'); _submit(form);
  _type(input, '   '); _submit(form);
  _eq([...box.querySelectorAll('.todos li span')].map(s => _text(s)), ['Buy milk', 'Walk the dog'], 'the task texts');
} finally { box.remove(); }`),
      domTest('Completes and deletes tasks', js`const html = '<div><form class="add"><input><button type="submit">Add</button></form><div class="filters"><button type="button" data-filter="all">All</button><button type="button" data-filter="active">Active</button><button type="button" data-filter="completed">Completed</button></div><ul class="todos"></ul></div>';
const box = _mount(html);
try {
  setupTodos(box.firstElementChild);
  const form = box.querySelector('form.add'), input = form.querySelector('input');
  for (const t of ['A', 'B', 'C']) { _type(input, t); _submit(form); }
  const check = box.querySelectorAll('.todos li input[type="checkbox"]')[1];
  assert(check, 'Each task needs a checkbox');
  check.click();
  const items = () => [...box.querySelectorAll('.todos li')];
  _eq(items().map(li => li.classList.contains('done')), [false, true, false], 'done classes after ticking B');
  _click(items()[2].querySelector('.delete'), 'The delete button');
  _eq(items().map(li => _text(li.querySelector('span'))), ['A', 'B'], 'tasks after deleting C');
  _eq(items()[1].classList.contains('done'), true, 'B is still done');
} finally { box.remove(); }`),
      domTest('Filters stay applied', js`const html = '<div><form class="add"><input><button type="submit">Add</button></form><div class="filters"><button type="button" data-filter="all">All</button><button type="button" data-filter="active">Active</button><button type="button" data-filter="completed">Completed</button></div><ul class="todos"></ul></div>';
const box = _mount(html);
try {
  setupTodos(box.firstElementChild);
  const form = box.querySelector('form.add'), input = form.querySelector('input');
  for (const t of ['A', 'B', 'C']) { _type(input, t); _submit(form); }
  const tickBox = i => box.querySelectorAll('.todos li input[type="checkbox"]')[i].click();
  tickBox(0);
  const shown = () => [...box.querySelectorAll('.todos li')].filter(li => !li.hidden && li.style.display !== 'none').map(li => _text(li.querySelector('span')));
  _click(box.querySelector('[data-filter="active"]'));
  _eq(shown(), ['B', 'C'], 'Active filter');
  _type(input, 'D'); _submit(form);
  _eq(shown(), ['B', 'C', 'D'], 'Active filter after adding D');
  _click(box.querySelector('[data-filter="completed"]'));
  _eq(shown(), ['A'], 'Completed filter');
  _click(box.querySelector('[data-filter="all"]'));
  _eq(shown(), ['A', 'B', 'C', 'D'], 'All filter');
} finally { box.remove(); }`),
    ],
    hints: ['One `render()` function draws the list from the `todos` array and the current filter; every action changes the array, then calls `render()`.', 'Use event delegation on the `<ul>` for the checkboxes and delete buttons, since the items are redrawn.'],
  }),
  p({
    n: 49, title: 'Tabs', slug: 'tabs', topic: 'dom', minutes: 15,
    summary: 'Show one panel at a time and keep the tab states accessible.',
    question: 'Build a tab component that switches the visible panel when a tab is selected.',
    details: [
      'Write `setupTabs(root)`: tabs are `<button role="tab" data-tab="…">` and panels are `<div role="tabpanel" data-panel="…">` with matching values',
      'Clicking a tab shows its panel and hides the others (`hidden`), sets `aria-selected="true"` on it and `"false"` on the others, and gives it the class `active`',
      'Show the first tab when the page starts',
    ],
    body: `<div class="tabs">
  <div role="tablist">
    <button type="button" role="tab" data-tab="html">HTML</button>
    <button type="button" role="tab" data-tab="css">CSS</button>
    <button type="button" role="tab" data-tab="js">JavaScript</button>
  </div>
  <div role="tabpanel" data-panel="html">HTML gives a page its structure.</div>
  <div role="tabpanel" data-panel="css">CSS controls how it looks.</div>
  <div role="tabpanel" data-panel="js">JavaScript makes it interactive.</div>
</div>`,
    css: `[role="tab"].active { background: #4f46e5; color: white; }
[role="tabpanel"] { padding: 1rem 0; }`,
    starter: js`function setupTabs(root) {
  // Show the clicked tab's panel; update aria-selected and the active class
}

setupTabs(document.querySelector('.tabs'));`,
    solution: js`function setupTabs(root) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = [...root.querySelectorAll('[role="tabpanel"]')];

  function select(name) {
    for (const tab of tabs) {
      const on = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(on));
      tab.classList.toggle('active', on);
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.panel !== name;
    }
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab.dataset.tab));
  }
  select(tabs[0].dataset.tab);
}

setupTabs(document.querySelector('.tabs'));`,
    tests: [
      domTest('The first tab is shown at the start', js`_fn(typeof setupTabs, 'setupTabs');
const box = _mount('<div><div role="tablist"><button role="tab" data-tab="a">A</button><button role="tab" data-tab="b">B</button><button role="tab" data-tab="c">C</button></div><div role="tabpanel" data-panel="a">pa</div><div role="tabpanel" data-panel="b">pb</div><div role="tabpanel" data-panel="c">pc</div></div>');
try {
  setupTabs(box.firstElementChild);
  _eq([...box.querySelectorAll('[role="tabpanel"]')].map(p => p.hidden), [false, true, true], 'panels hidden at the start');
  _eq(box.querySelector('[data-tab="a"]').getAttribute('aria-selected'), 'true', 'first tab aria-selected');
} finally { box.remove(); }`),
      domTest('Clicking a tab switches the panel and states', js`const box = _mount('<div><div role="tablist"><button role="tab" data-tab="a">A</button><button role="tab" data-tab="b">B</button><button role="tab" data-tab="c">C</button></div><div role="tabpanel" data-panel="a">pa</div><div role="tabpanel" data-panel="b">pb</div><div role="tabpanel" data-panel="c">pc</div></div>');
try {
  setupTabs(box.firstElementChild);
  _click(box.querySelector('[data-tab="c"]'));
  _eq([...box.querySelectorAll('[role="tabpanel"]')].map(p => p.hidden), [true, true, false], 'panels hidden after clicking C');
  _eq([...box.querySelectorAll('[role="tab"]')].map(t => t.getAttribute('aria-selected')), ['false', 'false', 'true'], 'aria-selected');
  _eq([...box.querySelectorAll('[role="tab"]')].map(t => t.classList.contains('active')), [false, false, true], 'active class');
  _click(box.querySelector('[data-tab="b"]'));
  _eq([...box.querySelectorAll('[role="tabpanel"]')].map(p => p.hidden), [true, false, true], 'panels hidden after clicking B');
} finally { box.remove(); }`),
    ],
    hints: ['Write one `select(name)` function that updates every tab and panel, and call it on click and once at the start.', '`panel.hidden = panel.dataset.panel !== name` hides all but the matching panel.'],
  }),
  p({
    n: 50, title: 'Pagination', slug: 'pagination', topic: 'dom', minutes: 20,
    summary: 'Show one page of data at a time with Previous and Next buttons.',
    question: 'Build a pagination component that displays a selected page of data and supports next and previous buttons.',
    details: [
      'Write `setupPagination(root, items, pageSize = 5)`: `root` has a `<ul class="page">`, `<button class="prev">`, `<span class="info">` and `<button class="next">`',
      'Show the current page\'s items as `<li>` elements, and `Page 1 of 3` in the info span',
      'Previous and Next move one page; Previous is disabled on the first page and Next on the last',
      'With no items, show `Page 1 of 1` and disable both buttons',
    ],
    body: `<div class="pager">
  <ul class="page"></ul>
  <button type="button" class="prev">Previous</button>
  <span class="info"></span>
  <button type="button" class="next">Next</button>
</div>`,
    starter: js`function setupPagination(root, items, pageSize = 5) {
  // Track the current page; render its items, the info text and the button states
}

const fruits = ['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry', 'Fig', 'Grape', 'Honeydew', 'Kiwi', 'Lemon', 'Mango', 'Nectarine'];
setupPagination(document.querySelector('.pager'), fruits, 5);`,
    solution: js`function setupPagination(root, items, pageSize = 5) {
  const list = root.querySelector('.page');
  const prev = root.querySelector('.prev');
  const next = root.querySelector('.next');
  const info = root.querySelector('.info');
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  let page = 1;

  function render() {
    const start = (page - 1) * pageSize;
    list.replaceChildren(...items.slice(start, start + pageSize).map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    info.textContent = \`Page \${page} of \${pageCount}\`;
    prev.disabled = page === 1;
    next.disabled = page === pageCount;
  }

  prev.addEventListener('click', () => {
    if (page > 1) { page--; render(); }
  });
  next.addEventListener('click', () => {
    if (page < pageCount) { page++; render(); }
  });
  render();
}

const fruits = ['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry', 'Fig', 'Grape', 'Honeydew', 'Kiwi', 'Lemon', 'Mango', 'Nectarine'];
setupPagination(document.querySelector('.pager'), fruits, 5);`,
    tests: [
      domTest('Shows the first page', js`_fn(typeof setupPagination, 'setupPagination');
const box = _mount('<div><ul class="page"></ul><button class="prev">Previous</button><span class="info"></span><button class="next">Next</button></div>');
try {
  const items = Array.from({ length: 12 }, (_, i) => 'Item ' + (i + 1));
  setupPagination(box.firstElementChild, items, 5);
  _eq([...box.querySelectorAll('.page li')].map(li => _text(li)), ['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5'], 'first page');
  _eq(_text(box.querySelector('.info')), 'Page 1 of 3', 'info');
  _eq(box.querySelector('.prev').disabled, true, 'Previous disabled on page 1');
  _eq(box.querySelector('.next').disabled, false, 'Next enabled on page 1');
} finally { box.remove(); }`),
      domTest('Next and Previous move between pages', js`const box = _mount('<div><ul class="page"></ul><button class="prev">Previous</button><span class="info"></span><button class="next">Next</button></div>');
try {
  const items = Array.from({ length: 12 }, (_, i) => 'Item ' + (i + 1));
  setupPagination(box.firstElementChild, items, 5);
  _click(box.querySelector('.next')); _click(box.querySelector('.next'));
  _eq([...box.querySelectorAll('.page li')].map(li => _text(li)), ['Item 11', 'Item 12'], 'last page');
  _eq(_text(box.querySelector('.info')), 'Page 3 of 3', 'info on the last page');
  _eq(box.querySelector('.next').disabled, true, 'Next disabled on the last page');
  _click(box.querySelector('.prev'));
  _eq(_text(box.querySelector('.info')), 'Page 2 of 3', 'info after Previous');
  _eq(_text(box.querySelector('.page li')), 'Item 6', 'first item of page 2');
} finally { box.remove(); }`),
      domTest('Default page size and no items', js`const box = _mount('<div><ul class="page"></ul><button class="prev">Previous</button><span class="info"></span><button class="next">Next</button></div>');
const empty = _mount('<div><ul class="page"></ul><button class="prev">Previous</button><span class="info"></span><button class="next">Next</button></div>');
try {
  setupPagination(box.firstElementChild, Array.from({ length: 7 }, (_, i) => i));
  _eq(box.querySelectorAll('.page li').length, 5, 'items on page 1 with the default page size');
  _eq(_text(box.querySelector('.info')), 'Page 1 of 2', 'info with 7 items');
  setupPagination(empty.firstElementChild, [], 5);
  _eq(_text(empty.querySelector('.info')), 'Page 1 of 1', 'info with no items');
  _eq([empty.querySelector('.prev').disabled, empty.querySelector('.next').disabled], [true, true], 'both buttons disabled with no items');
} finally { box.remove(); empty.remove(); }`),
    ],
    hints: ['The number of pages is `Math.ceil(items.length / pageSize)`, but at least 1.', 'Page `p` starts at index `(p - 1) * pageSize`: use `slice`.'],
  }),
];
