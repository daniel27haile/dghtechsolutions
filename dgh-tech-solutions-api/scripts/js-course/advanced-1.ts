/** JavaScript Advanced level, questions 1–25: re-implementing built-ins, promises, concurrency, timing, caches and immutable data. */
import { js, question, test } from './build';
import type { JsSpec } from './build';

const q = (s: JsSpec) => question('Advanced', s);

export const advancedPart1 = [
  q({
    n: 1, title: 'Your own map', slug: 'custom-map', topic: 'built-ins', minutes: 15,
    summary: 'Re-create Array.prototype.map, including its index, array and thisArg arguments.',
    question: 'Implement a custom map function that works like Array.prototype.map().',
    details: [
      'Write `map(array, callback, thisArg)` that returns a new array of `callback(item, index, array)` results',
      'The callback runs with `this` set to `thisArg`',
      'Skip holes in sparse arrays like the built-in does (`[1, , 3]` keeps its hole), and don\'t change the original',
      'Don\'t call `Array.prototype.map`',
    ],
    example: js`console.log(map([1, 2, 3], (n, i) => n * 10 + i));  // [10, 21, 32]`,
    starter: js`function map(array, callback, thisArg) {
  // Build a new array of callback results
  return array;
}

console.log(map([1, 2, 3], (n, i) => n * 10 + i));`,
    solution: js`function map(array, callback, thisArg) {
  if (typeof callback !== 'function') {
    throw new TypeError(callback + ' is not a function');
  }
  const result = new Array(array.length);
  for (let i = 0; i < array.length; i++) {
    if (i in array) {
      result[i] = callback.call(thisArg, array[i], i, array);
    }
  }
  return result;
}

console.log(map([1, 2, 3], (n, i) => n * 10 + i));`,
    tests: [
      test('Maps with item, index and array', js`_fn(typeof map, 'map');
const input = [1, 2, 3];
const seen = [];
const out = _forbid(['map'], () => map(input, (n, i, arr) => { seen.push(arr === input); return n * 10 + i; }));
_eq(out, [10, 21, 32], 'map([1, 2, 3], (n, i) => n * 10 + i)');
_eq(seen, [true, true, true], 'the third argument is the original array');
_eq(input, [1, 2, 3], 'the original array');
assert(out !== input, 'Return a new array');`),
      test('Uses thisArg', js`const ctx = { factor: 3 };
_eq(_forbid(['map'], () => map([1, 2], function (n) { return n * this.factor; }, ctx)), [3, 6], 'map with thisArg');`),
      test('Keeps holes and length', js`let calls = 0;
const out = _forbid(['map'], () => map([1, , 3], n => { calls++; return n * 2; }));
_eq(out.length, 3, 'length');
_eq(1 in out, false, 'the hole at index 1 is kept');
_eq([out[0], out[2]], [2, 6], 'mapped values');
_eq(calls, 2, 'the callback is not called for holes');`),
      test('Throws for a missing callback', js`_throws(() => map([1], undefined), 'map([1], undefined)');`),
    ],
    hints: ['`callback.call(thisArg, item, i, array)` passes `this` and the three arguments.', '`i in array` is false for a hole.'],
  }),
  q({
    n: 2, title: 'Your own filter and forEach', slug: 'custom-filter-foreach', topic: 'built-ins', minutes: 15,
    summary: 'Re-create two more array methods.',
    question: 'Implement custom filter and forEach functions.',
    details: [
      'Write `filter(array, predicate, thisArg)`: a new array of the items for which `predicate(item, index, array)` is truthy',
      'Write `forEach(array, callback, thisArg)`: calls `callback(item, index, array)` for each item and returns `undefined`',
      'Both skip holes and set `this` to `thisArg`. Don\'t use the built-in versions',
    ],
    example: js`console.log(filter([1, 2, 3, 4], n => n % 2 === 0));  // [2, 4]
forEach(['a', 'b'], (x, i) => console.log(i, x));`,
    starter: js`function filter(array, predicate, thisArg) {
  return array;
}

function forEach(array, callback, thisArg) {
}

console.log(filter([1, 2, 3, 4], n => n % 2 === 0));`,
    solution: js`function filter(array, predicate, thisArg) {
  const result = [];
  for (let i = 0; i < array.length; i++) {
    if (i in array && predicate.call(thisArg, array[i], i, array)) {
      result.push(array[i]);
    }
  }
  return result;
}

function forEach(array, callback, thisArg) {
  for (let i = 0; i < array.length; i++) {
    if (i in array) {
      callback.call(thisArg, array[i], i, array);
    }
  }
}

console.log(filter([1, 2, 3, 4], n => n % 2 === 0));`,
    tests: [
      test('filter keeps matching items', js`_fn(typeof filter, 'filter');
const out = _forbid(['filter'], () => filter([1, 2, 3, 4, 5], (n, i) => n % 2 === 1 && i > 0));
_eq(out, [3, 5], 'odd numbers after index 0');
_eq(_forbid(['filter'], () => filter([0, 'a', '', null, 1], Boolean)), ['a', 1], 'filter(…, Boolean)');
const ctx = { min: 2 };
_eq(_forbid(['filter'], () => filter([1, 2, 3], function (n) { return n >= this.min; }, ctx)), [2, 3], 'filter with thisArg');`),
      test('forEach visits each item in order', js`_fn(typeof forEach, 'forEach');
const seen = [];
const ret = _forbid(['forEach'], () => forEach(['a', , 'c'], function (x, i, arr) { seen.push([x, i, arr.length, this.tag]); }, { tag: 't' }));
_eq(seen, [['a', 0, 3, 't'], ['c', 2, 3, 't']], 'calls (the hole is skipped)');
_eq(ret, undefined, 'forEach returns');`),
    ],
    hints: ['Both are a `for` loop plus `callback.call(thisArg, item, i, array)`.', 'For filter, push the **original item** when the predicate returns something truthy.'],
  }),
  q({
    n: 3, title: 'Your own reduce', slug: 'custom-reduce', topic: 'built-ins', minutes: 15,
    summary: 'Re-create reduce, including its tricky optional initial value.',
    question: 'Implement a custom reduce function, including support for an optional initial value.',
    details: [
      'Write `reduce(array, reducer, initialValue)`. `reducer(accumulator, item, index, array)` returns the next accumulator',
      'With an initial value, start from it at index 0. **Without** one, start from the first item at index 1',
      'Passing `undefined` explicitly counts as an initial value. An empty array with no initial value throws a `TypeError`',
      'Don\'t use the built-in `reduce`',
    ],
    example: js`console.log(reduce([1, 2, 3], (sum, n) => sum + n, 10));  // 16
console.log(reduce([1, 2, 3], (sum, n) => sum + n));      // 6`,
    starter: js`function reduce(array, reducer, initialValue) {
  // How can you tell "no initial value" from "initialValue is undefined"?
}

console.log(reduce([1, 2, 3], (sum, n) => sum + n));`,
    solution: js`function reduce(array, reducer, ...rest) {
  let i = 0;
  let accumulator;
  if (rest.length > 0) {
    accumulator = rest[0];
  } else {
    while (i < array.length && !(i in array)) i++;
    if (i >= array.length) {
      throw new TypeError('Reduce of empty array with no initial value');
    }
    accumulator = array[i++];
  }
  for (; i < array.length; i++) {
    if (i in array) {
      accumulator = reducer(accumulator, array[i], i, array);
    }
  }
  return accumulator;
}

console.log(reduce([1, 2, 3], (sum, n) => sum + n));`,
    tests: [
      test('With an initial value', js`_fn(typeof reduce, 'reduce');
_forbid(['reduce', 'reduceRight'], () => {
  _eq(reduce([1, 2, 3], (s, n) => s + n, 10), 16, 'sum starting at 10');
  const idx = [];
  reduce(['a', 'b'], (acc, x, i) => { idx.push(i); return acc; }, '');
  _eq(idx, [0, 1], 'indexes seen with an initial value');
  _eq(reduce([], (s, n) => s + n, 0), 0, 'empty array with an initial value');
});`),
      test('Without an initial value', js`_forbid(['reduce', 'reduceRight'], () => {
  _eq(reduce([1, 2, 3], (s, n) => s + n), 6, 'sum without an initial value');
  const idx = [];
  reduce(['a', 'b', 'c'], (acc, x, i) => { idx.push(i); return acc + x; });
  _eq(idx, [1, 2], 'indexes seen without an initial value');
  _eq(reduce([42], (s, n) => s + n), 42, 'a single item');
});`),
      test('undefined is a real initial value; empty arrays throw', js`_forbid(['reduce', 'reduceRight'], () => {
  const first = [];
  reduce([5, 6], (acc, x) => { first.push(acc); return x; }, undefined);
  _eq(first[0], undefined, 'first accumulator when undefined is passed');
  _eq(first.length, 2, 'calls when undefined is passed (starts at index 0)');
  const err = _throws(() => reduce([], (a, b) => a + b), 'reduce([], fn) with no initial value');
  assert(err instanceof TypeError, 'It should be a TypeError');
});`),
    ],
    hints: ['A rest parameter (`...rest`) or `arguments.length` tells you whether an initial value was passed, even `undefined`.', 'Without one, the first item is the starting accumulator and the loop begins at index 1.'],
  }),
  q({
    n: 4, title: 'Your own bind', slug: 'custom-bind', topic: 'functions', minutes: 15,
    summary: 'Fix `this` and pre-fill arguments for later calls.',
    question: 'Implement a custom bind function and preserve the original function\'s arguments.',
    details: [
      'Write `bind(fn, thisArg, ...presetArgs)` that returns a new function',
      'Calling it runs `fn` with `this` = `thisArg` and the preset arguments followed by the new ones; it returns `fn`\'s result',
      'Don\'t use `Function.prototype.bind`',
    ],
    example: js`function greet(greeting, punctuation) { return greeting + ', ' + this.name + punctuation; }
const hi = bind(greet, { name: 'Ada' }, 'Hi');
console.log(hi('!'));  // "Hi, Ada!"`,
    starter: js`function bind(fn, thisArg, ...presetArgs) {
  // Return a function that calls fn with thisArg and all the arguments
  return fn;
}`,
    solution: js`function bind(fn, thisArg, ...presetArgs) {
  return function (...laterArgs) {
    return fn.apply(thisArg, [...presetArgs, ...laterArgs]);
  };
}`,
    tests: [
      test('Fixes this and combines arguments', js`_fn(typeof bind, 'bind');
function greet(greeting, punctuation) { return greeting + ', ' + this.name + punctuation; }
const hi = _forbid(['bind'], () => bind(greet, { name: 'Ada' }, 'Hi'));
_eq(_forbid(['bind'], () => hi('!')), 'Hi, Ada!', "bind(greet, { name: 'Ada' }, 'Hi')('!')");
const plain = _forbid(['bind'], () => bind(greet, { name: 'Bo' }));
_eq(_forbid(['bind'], () => plain('Hello', '.')), 'Hello, Bo.', 'no preset arguments');`),
      test('this stays fixed even when called as a method', js`function who() { return this.id; }
const bound = _forbid(['bind'], () => bind(who, { id: 1 }));
const other = { id: 2, bound };
_eq(_forbid(['bind'], () => other.bound()), 1, 'other.bound()');`),
      test('Returns the result and passes every argument', js`const sum = (...n) => n.reduce((a, b) => a + b, 0);
const add10 = _forbid(['bind'], () => bind(sum, null, 10));
_eq(add10(1, 2, 3), 16, 'add10(1, 2, 3)');`),
    ],
    hints: ['Return a new function that collects the later arguments with `...laterArgs`.', 'Inside it, call `fn.apply(thisArg, [...presetArgs, ...laterArgs])`.'],
  }),
  q({
    n: 5, title: 'Your own call', slug: 'custom-call', topic: 'functions', minutes: 15,
    summary: 'Call a function with a chosen `this`, without call or apply.',
    question: 'Implement a custom call function.',
    details: [
      'Write `call(fn, thisArg, ...args)` that runs `fn` with `this` set to `thisArg` and returns its result',
      'Don\'t use `call`, `apply` or `bind`: attach the function to the object temporarily under a unique `Symbol` key, call it as a method, then remove it',
      'If `thisArg` is `null` or `undefined`, use `globalThis`; wrap other primitives with `Object(thisArg)`',
    ],
    example: js`function intro(age) { return this.name + ' is ' + age; }
console.log(call(intro, { name: 'Ada' }, 36));  // "Ada is 36"`,
    starter: js`function call(fn, thisArg, ...args) {
  // Attach fn to thisArg under a Symbol, call it, then remove it
  return fn(...args);
}`,
    solution: js`function call(fn, thisArg, ...args) {
  const target = thisArg === null || thisArg === undefined ? globalThis : Object(thisArg);
  const key = Symbol('fn');
  target[key] = fn;
  try {
    return target[key](...args);
  } finally {
    delete target[key];
  }
}`,
    tests: [
      test('Calls with the given this and arguments', js`_fn(typeof call, 'call');
function intro(age, city) { return this.name + ' is ' + age + ' from ' + city; }
_eq(_forbid(['call', 'apply', 'bind'], () => call(intro, { name: 'Ada' }, 36, 'London')), 'Ada is 36 from London', 'call(intro, { name: "Ada" }, 36, "London")');`),
      test('Leaves the object unchanged', js`const obj = { name: 'Bo' };
_forbid(['call', 'apply', 'bind'], () => call(function () { return this.name; }, obj));
_eq(Object.keys(obj), ['name'], 'keys of the object after the call');
_eq(Object.getOwnPropertySymbols(obj).length, 0, 'symbol keys left on the object');`),
      test('Primitives and null', js`function kind() { return typeof this; }
_eq(_forbid(['call', 'apply', 'bind'], () => call(kind, 'text')), 'object', 'this for a string is a wrapped object');
function isGlobal() { return this === globalThis; }
_eq(_forbid(['call', 'apply', 'bind'], () => call(isGlobal, null)), true, 'this for null is globalThis');`),
      test('Works even if the object already has a property named fn', js`const obj = { fn: 'keep me', v: 7 };
_eq(_forbid(['call', 'apply', 'bind'], () => call(function () { return this.v; }, obj)), 7, 'the result');
_eq(obj.fn, 'keep me', 'the existing fn property');`),
    ],
    hints: ['Calling `obj.method()` sets `this` to `obj`: that\'s the trick.', 'A `Symbol()` key can\'t clash with existing properties; delete it in a `finally` block.'],
  }),
  q({
    n: 6, title: 'Your own apply', slug: 'custom-apply', topic: 'functions', minutes: 10,
    summary: 'Like call, but the arguments come as an array.',
    question: 'Implement a custom apply function.',
    details: [
      'Write `apply(fn, thisArg, argsArray)`: like `call`, but the arguments come as an array (or nothing)',
      'Don\'t use `call`, `apply` or `bind`',
    ],
    example: js`function max3(a, b, c) { return Math.max(a, b, c) + this.bonus; }
console.log(apply(max3, { bonus: 1 }, [3, 9, 4]));  // 10`,
    starter: js`function apply(fn, thisArg, argsArray) {
  return fn();
}`,
    solution: js`function apply(fn, thisArg, argsArray = []) {
  const target = thisArg === null || thisArg === undefined ? globalThis : Object(thisArg);
  const key = Symbol('fn');
  target[key] = fn;
  try {
    return target[key](...(argsArray ?? []));
  } finally {
    delete target[key];
  }
}`,
    tests: [
      test('Spreads the array as arguments', js`_fn(typeof apply, 'apply');
function total(a, b, c) { return (a + b + c) * this.mult; }
_eq(_forbid(['call', 'apply', 'bind'], () => apply(total, { mult: 2 }, [1, 2, 3])), 12, 'apply(total, { mult: 2 }, [1, 2, 3])');`),
      test('Missing or null argument list', js`function count(...a) { return a.length + this.base; }
_eq(_forbid(['call', 'apply', 'bind'], () => apply(count, { base: 10 })), 10, 'no array');
_eq(_forbid(['call', 'apply', 'bind'], () => apply(count, { base: 10 }, null)), 10, 'null array');`),
      test('Leaves the object unchanged', js`const obj = { a: 1 };
_forbid(['call', 'apply', 'bind'], () => apply(function () { return this.a; }, obj, []));
_eq(Reflect.ownKeys(obj), ['a'], 'own keys after apply');`),
    ],
    hints: ['Reuse the Symbol technique from `call`, spreading `argsArray` (default to `[]`).'],
  }),
  q({
    n: 7, title: 'A Promise-like class', slug: 'my-promise', topic: 'promises', minutes: 40,
    summary: 'Build then, catch and finally, with chaining, async callbacks and error propagation.',
    question: 'Implement a Promise-like class that supports then, catch, and finally.',
    details: [
      'Write `class MyPromise` with `constructor(executor)`, where `executor(resolve, reject)` runs immediately; an error thrown in it rejects',
      'A promise settles once: later `resolve`/`reject` calls are ignored. Callbacks always run **asynchronously** (use `queueMicrotask`)',
      '`then(onFulfilled, onRejected)` returns a new `MyPromise` that settles with the callback\'s result; if a callback is missing, the value or error passes through; if it throws, the new promise rejects',
      'If a callback returns a promise or any "thenable" (an object with a `then` method), the new promise follows it. Resolving with a thenable also follows it',
      '`catch(onRejected)` is `then(undefined, onRejected)`. `finally(fn)` runs `fn()` either way and passes the original value or error through (unless `fn` throws)',
    ],
    example: js`new MyPromise(resolve => setTimeout(() => resolve(2), 100))
  .then(n => n * 10)
  .then(n => { throw new Error('too big: ' + n); })
  .catch(err => err.message)
  .finally(() => console.log('done'))
  .then(console.log);  // "done", then "too big: 20"`,
    starter: js`class MyPromise {
  constructor(executor) {
    // state: 'pending' | 'fulfilled' | 'rejected'
  }

  then(onFulfilled, onRejected) {
  }

  catch(onRejected) {
  }

  finally(onFinally) {
  }
}`,
    solution: js`class MyPromise {
  #state = 'pending';
  #value = undefined;
  #handlers = [];

  constructor(executor) {
    let called = false;
    const resolve = value => { if (!called) { called = true; this.#resolveWith(value); } };
    const reject = reason => { if (!called) { called = true; this.#settle('rejected', reason); } };
    try {
      executor(resolve, reject);
    } catch (error) {
      reject(error);
    }
  }

  #resolveWith(value) {
    if (value === this) {
      this.#settle('rejected', new TypeError('A promise cannot resolve to itself'));
      return;
    }
    if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
      let then;
      try {
        then = value.then;
      } catch (error) {
        this.#settle('rejected', error);
        return;
      }
      if (typeof then === 'function') {
        let called = false;
        try {
          then.call(value,
            v => { if (!called) { called = true; this.#resolveWith(v); } },
            r => { if (!called) { called = true; this.#settle('rejected', r); } });
        } catch (error) {
          if (!called) { called = true; this.#settle('rejected', error); }
        }
        return;
      }
    }
    this.#settle('fulfilled', value);
  }

  #settle(state, value) {
    if (this.#state !== 'pending') return;
    this.#state = state;
    this.#value = value;
    const handlers = this.#handlers;
    this.#handlers = [];
    handlers.forEach(h => this.#run(h));
  }

  #run({ onFulfilled, onRejected, resolve, reject }) {
    queueMicrotask(() => {
      const callback = this.#state === 'fulfilled' ? onFulfilled : onRejected;
      if (typeof callback !== 'function') {
        (this.#state === 'fulfilled' ? resolve : reject)(this.#value);
        return;
      }
      try {
        resolve(callback(this.#value));
      } catch (error) {
        reject(error);
      }
    });
  }

  then(onFulfilled, onRejected) {
    return new MyPromise((resolve, reject) => {
      const handler = { onFulfilled, onRejected, resolve, reject };
      if (this.#state === 'pending') {
        this.#handlers.push(handler);
      } else {
        this.#run(handler);
      }
    });
  }

  catch(onRejected) {
    return this.then(undefined, onRejected);
  }

  finally(onFinally) {
    return this.then(
      value => MyPromise.#after(onFinally).then(() => value),
      reason => MyPromise.#after(onFinally).then(() => { throw reason; }),
    );
  }

  static #after(fn) {
    return new MyPromise(resolve => resolve(typeof fn === 'function' ? fn() : undefined));
  }
}`,
    tests: [
      test('Resolves, chains and runs callbacks asynchronously', js`_fn(typeof MyPromise, 'MyPromise');
const order = [];
const p = new MyPromise(resolve => { order.push('executor'); resolve(1); });
const p2 = p.then(v => { order.push('then ' + v); return v + 1; });
order.push('after then()');
assert(p2 instanceof MyPromise, 'then() should return a new MyPromise');
await tick(10);
_eq(order, ['executor', 'after then()', 'then 1'], 'order of events (then callbacks must run asynchronously)');
let got;
new MyPromise(r => setTimeout(() => r(2), 5)).then(n => n * 10).then(n => { got = n; });
await tick(30);
_eq(got, 20, 'value after two thens');`),
      test('Errors propagate to catch', js`let msg, skipped = true;
new MyPromise((_, reject) => reject(new Error('nope')))
  .then(() => { skipped = false; })
  .catch(e => { msg = e.message; });
await tick(10);
_eq(skipped, true, 'then(onFulfilled) is skipped for a rejection');
_eq(msg, 'nope', 'catch receives the error');
let thrown;
new MyPromise(() => { throw new Error('in executor'); }).catch(e => { thrown = e.message; });
let fromThen;
MyPromise.prototype.then.call(new MyPromise(r => r(1)), () => { throw new Error('in then'); }).catch(e => { fromThen = e.message; });
await tick(10);
_eq(thrown, 'in executor', 'an error thrown in the executor');
_eq(fromThen, 'in then', 'an error thrown in a then callback');
let recovered;
new MyPromise((_, j) => j('x')).catch(() => 'fixed').then(v => { recovered = v; });
await tick(10);
_eq(recovered, 'fixed', 'catch can recover with a value');`),
      test('Settles only once', js`const seen = [];
new MyPromise((resolve, reject) => { resolve('first'); resolve('second'); reject('third'); })
  .then(v => seen.push(v), e => seen.push('rejected ' + e));
await tick(10);
_eq(seen, ['first'], 'callbacks after resolving three times');
let followed;
new MyPromise(resolve => { resolve(new Promise(r => setTimeout(() => r('slow'), 5))); resolve('fast'); }).then(v => { followed = v; });
await tick(30);
_eq(followed, 'slow', 'resolving with a promise, then resolving again (the first resolve wins)');`),
      test('Follows promises and thenables', js`let a, b, c;
new MyPromise(r => r(1)).then(() => new MyPromise(r => setTimeout(() => r('inner'), 5))).then(v => { a = v; });
new MyPromise(r => r(Promise.resolve('native'))).then(v => { b = v; });
new MyPromise(r => r(1)).then(() => ({ then(res) { res('thenable'); } })).then(v => { c = v; });
await tick(40);
_eq([a, b, c], ['inner', 'native', 'thenable'], 'values from a MyPromise, a native promise and a thenable');
_eq(await new MyPromise(r => setTimeout(() => r('awaited'), 5)), 'awaited', 'await works on a MyPromise');`),
      test('finally passes values and errors through', js`let v1, e1, ran = 0;
new MyPromise(r => r('value')).finally(() => { ran++; return 'ignored'; }).then(v => { v1 = v; });
new MyPromise((_, j) => j(new Error('err'))).finally(() => { ran++; }).catch(e => { e1 = e.message; });
let e2;
new MyPromise(r => r(1)).finally(() => { throw new Error('from finally'); }).catch(e => { e2 = e.message; });
await tick(20);
_eq(ran, 2, 'times finally ran');
_eq(v1, 'value', 'value after finally');
_eq(e1, 'err', 'error after finally');
_eq(e2, 'from finally', 'an error thrown in finally wins');`),
    ],
    hints: [
      'Store the state, the value, and a list of handlers waiting for the promise to settle.',
      '`then` returns a new MyPromise whose `resolve`/`reject` you keep in the handler; when the original settles, run the right callback in `queueMicrotask` and resolve the new promise with its result.',
      'To follow a thenable, call its `then` with your own resolve and reject functions.',
    ],
  }),
  q({
    n: 8, title: 'Promise.all', slug: 'promise-all', topic: 'promises', minutes: 20,
    summary: 'Wait for every promise, keep the order, fail fast.',
    question: 'Implement Promise.all behavior for an array of promises.',
    details: [
      'Write `promiseAll(items)` that returns a Promise',
      'It resolves with an array of results **in the order of the input**, once all have fulfilled. Plain values count as already fulfilled',
      'It rejects as soon as any one rejects, with that reason. An empty array resolves to `[]`',
      'Don\'t use `Promise.all`, `Promise.allSettled`, `Promise.race` or `Promise.any`',
    ],
    example: js`promiseAll([fetchUser(), 42, fetchPosts()]).then(([user, n, posts]) => …);`,
    starter: js`function promiseAll(items) {
  return new Promise((resolve, reject) => {
    // Track how many have finished; store each result at its index
  });
}`,
    solution: js`function promiseAll(items) {
  return new Promise((resolve, reject) => {
    const list = [...items];
    const results = new Array(list.length);
    let remaining = list.length;
    if (remaining === 0) {
      resolve(results);
      return;
    }
    list.forEach((item, index) => {
      Promise.resolve(item).then(value => {
        results[index] = value;
        remaining--;
        if (remaining === 0) {
          resolve(results);
        }
      }, reject);
    });
  });
}`,
    tests: [
      test('Resolves with results in input order', js`_fn(typeof promiseAll, 'promiseAll');
const c = _clock();
try {
  const later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
  let out;
  _forbid(['all', 'allSettled', 'race', 'any'], () => promiseAll([later(30, 'slow'), 7, later(10, 'fast')])).then(v => { out = v; });
  await c.tick(29);
  _eq(out, undefined, 'result before the slowest finishes');
  await c.tick(1);
  _eq(out, ['slow', 7, 'fast'], 'results');
} finally { c.restore(); }`),
      test('Rejects as soon as one rejects', js`const c = _clock();
try {
  let err;
  const never = new Promise(() => {});
  _forbid(['all', 'allSettled', 'race', 'any'], () => promiseAll([never, new Promise((_, j) => setTimeout(() => j(new Error('fail')), 10))])).catch(e => { err = e.message; });
  await c.tick(10);
  _eq(err, 'fail', 'rejection reason (without waiting for the pending promise)');
} finally { c.restore(); }`),
      test('Empty input and plain values', js`_eq(await _forbid(['all', 'allSettled', 'race', 'any'], () => promiseAll([])), [], 'promiseAll([])');
_eq(await _forbid(['all', 'allSettled', 'race', 'any'], () => promiseAll([1, 'two'])), [1, 'two'], 'plain values');`),
    ],
    hints: ['Store each result at its own index, and count how many are still pending.', '`Promise.resolve(item)` turns plain values into promises so you can treat everything the same.'],
  }),
  q({
    n: 9, title: 'Promise.race', slug: 'promise-race', topic: 'promises', minutes: 10,
    summary: 'Settle with whichever promise settles first.',
    question: 'Implement Promise.race behavior for an array of promises.',
    details: [
      'Write `promiseRace(items)`: a Promise that settles (fulfils or rejects) the same way as the **first** item to settle',
      'Plain values settle immediately. An empty array gives a promise that never settles',
      'Don\'t use `Promise.race`, `Promise.any` or `Promise.all`',
    ],
    example: js`promiseRace([fetchData(), timeout(5000)]);  // whichever finishes first`,
    starter: js`function promiseRace(items) {
  return new Promise((resolve, reject) => {
  });
}`,
    solution: js`function promiseRace(items) {
  return new Promise((resolve, reject) => {
    for (const item of items) {
      Promise.resolve(item).then(resolve, reject);
    }
  });
}`,
    tests: [
      test('The first to fulfill wins', js`_fn(typeof promiseRace, 'promiseRace');
const c = _clock();
try {
  const later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
  let out;
  _forbid(['race', 'any', 'all'], () => promiseRace([later(30, 'slow'), later(10, 'fast')])).then(v => { out = v; });
  await c.tick(10);
  _eq(out, 'fast', 'winner');
} finally { c.restore(); }`),
      test('The first to reject wins', js`const c = _clock();
try {
  let err;
  _forbid(['race', 'any', 'all'], () => promiseRace([new Promise(r => setTimeout(() => r('late'), 30)), new Promise((_, j) => setTimeout(() => j(new Error('early')), 5))])).catch(e => { err = e.message; });
  await c.tick(5);
  _eq(err, 'early', 'rejection reason');
} finally { c.restore(); }`),
      test('Plain values win immediately; empty never settles', js`_eq(await _forbid(['race', 'any', 'all'], () => promiseRace([new Promise(() => {}), 'now'])), 'now', 'a plain value');
let settled = false;
_forbid(['race', 'any', 'all'], () => promiseRace([])).then(() => { settled = true; }, () => { settled = true; });
await tick(20);
_eq(settled, false, 'promiseRace([]) settled');`),
    ],
    hints: ['A promise can only settle once, so hand the same `resolve` and `reject` to every item: the first call wins.'],
  }),
  q({
    n: 10, title: 'Promise.allSettled', slug: 'promise-all-settled', topic: 'promises', minutes: 15,
    summary: 'Wait for every promise and report how each one ended.',
    question: 'Implement Promise.allSettled behavior.',
    details: [
      'Write `promiseAllSettled(items)` that resolves (never rejects) once every item has settled',
      'Each result is `{ status: "fulfilled", value }` or `{ status: "rejected", reason }`, in input order',
      'Don\'t use `Promise.allSettled` or `Promise.all`',
    ],
    example: js`const results = await promiseAllSettled([Promise.resolve(1), Promise.reject('no')]);
// [{ status: 'fulfilled', value: 1 }, { status: 'rejected', reason: 'no' }]`,
    starter: js`function promiseAllSettled(items) {
  return new Promise(resolve => {
  });
}`,
    solution: js`function promiseAllSettled(items) {
  return new Promise(resolve => {
    const list = [...items];
    const results = new Array(list.length);
    let remaining = list.length;
    if (remaining === 0) {
      resolve(results);
      return;
    }
    const done = (index, result) => {
      results[index] = result;
      if (--remaining === 0) {
        resolve(results);
      }
    };
    list.forEach((item, index) => {
      Promise.resolve(item).then(
        value => done(index, { status: 'fulfilled', value }),
        reason => done(index, { status: 'rejected', reason }),
      );
    });
  });
}`,
    tests: [
      test('Reports each outcome in order', js`_fn(typeof promiseAllSettled, 'promiseAllSettled');
const c = _clock();
try {
  let out;
  _forbid(['allSettled', 'all'], () => promiseAllSettled([
    new Promise(r => setTimeout(() => r('a'), 20)),
    Promise.reject('bad'),
    3,
  ])).then(v => { out = v; });
  await c.tick(20);
  _eq(out, [{ status: 'fulfilled', value: 'a' }, { status: 'rejected', reason: 'bad' }, { status: 'fulfilled', value: 3 }], 'results');
} finally { c.restore(); }`),
      test('Waits for everything, and handles empty input', js`const c = _clock();
try {
  let out;
  _forbid(['allSettled', 'all'], () => promiseAllSettled([Promise.reject(new Error('x')), new Promise(r => setTimeout(() => r(1), 50))])).then(v => { out = v; });
  await c.tick(49);
  _eq(out, undefined, 'result before the slow promise finished');
  await c.tick(1);
  _eq(out && out.length, 2, 'results after everything finished');
} finally { c.restore(); }
_eq(await _forbid(['allSettled', 'all'], () => promiseAllSettled([])), [], 'promiseAllSettled([])');`),
    ],
    hints: ['Same counting idea as `promiseAll`, but a rejection is recorded instead of rejecting the whole thing.'],
  }),
  q({
    n: 11, title: 'Promise pool', slug: 'promise-pool', topic: 'concurrency', minutes: 25,
    summary: 'Run many async tasks with at most n in flight.',
    question: 'Implement a promise pool that runs at most n asynchronous tasks at the same time.',
    details: [
      'Write `promisePool(tasks, limit)`: `tasks` is an array of functions that return promises',
      'Start up to `limit` tasks; each time one finishes, start the next, so no more than `limit` run at once',
      'Resolve with all results **in task order**. If a task rejects, reject with that error (tasks already running may finish)',
    ],
    example: js`const results = await promisePool(urls.map(url => () => fetch(url)), 3);`,
    starter: js`async function promisePool(tasks, limit) {
  // Start limit "workers" that each take the next task until none are left
}`,
    solution: js`function promisePool(tasks, limit) {
  return new Promise((resolve, reject) => {
    const results = new Array(tasks.length);
    let next = 0;
    let finished = 0;
    let failed = false;
    if (tasks.length === 0) {
      resolve(results);
      return;
    }
    const startNext = () => {
      if (failed || next >= tasks.length) return;
      const index = next++;
      Promise.resolve()
        .then(() => tasks[index]())
        .then(value => {
          results[index] = value;
          finished++;
          if (finished === tasks.length) resolve(results);
          else startNext();
        }, error => {
          failed = true;
          reject(error);
        });
    };
    for (let i = 0; i < Math.min(limit, tasks.length); i++) {
      startNext();
    }
  });
}`,
    tests: [
      test('Never runs more than the limit at once', js`_fn(typeof promisePool, 'promisePool');
const c = _clock();
try {
  let active = 0, peak = 0;
  const task = (ms, v) => () => { active++; peak = Math.max(peak, active); return new Promise(r => setTimeout(() => { active--; r(v); }, ms)); };
  let out;
  promisePool([task(30, 'a'), task(10, 'b'), task(20, 'c'), task(10, 'd'), task(5, 'e')], 2).then(v => { out = v; });
  await c.tick(0);
  _eq(active, 2, 'tasks running right after the start');
  await c.tick(100);
  _eq(peak, 2, 'most tasks running at once');
  _eq(out, ['a', 'b', 'c', 'd', 'e'], 'results in task order');
} finally { c.restore(); }`),
      test('Starts the next task as soon as one finishes', js`const c = _clock();
try {
  const starts = {};
  const task = (name, ms) => () => { starts[name] = c.now; return new Promise(r => setTimeout(() => r(name), ms)); };
  promisePool([task('a', 50), task('b', 10), task('c', 10)], 2);
  await c.tick(60);
  const t0 = starts.a;
  _eq([starts.b - t0, starts.c - t0], [0, 10], 'when b and c started (ms after a)');
} finally { c.restore(); }`),
      test('Rejects on failure; empty list resolves', js`const err = await _rejects(() => promisePool([() => Promise.resolve(1), () => Promise.reject(new Error('boom'))], 2), 'a pool with a failing task');
_eq(err && err.message, 'boom', 'the error');
_eq(await promisePool([], 3), [], 'promisePool([], 3)');`),
    ],
    hints: ['Keep an index of the next task to start.', 'Start `limit` tasks; in each task\'s completion handler, store the result and start the next one.'],
  }),
  q({
    n: 12, title: 'Limit concurrent API requests', slug: 'request-limiter', topic: 'concurrency', minutes: 25,
    summary: 'Wrap fetch so extra requests wait in a queue.',
    question: 'Implement a function that limits how many API requests can run concurrently.',
    details: [
      'Write `createLimitedFetch(limit, fetchFn = fetch)` that returns `limitedFetch(url, options)`, with the same result as `fetchFn(url, options)`',
      'At most `limit` requests run at once; extra calls wait in a queue and start in the order they were made',
      'A failed request rejects its own call and frees its slot for the next one',
    ],
    example: js`const limitedFetch = createLimitedFetch(2);
// Ten calls, but only two requests on the network at any moment:
await Promise.all(ids.map(id => limitedFetch('/api/items/' + id)));`,
    starter: js`function createLimitedFetch(limit, fetchFn = fetch) {
  return function limitedFetch(url, options) {
    return fetchFn(url, options);
  };
}`,
    solution: js`function createLimitedFetch(limit, fetchFn = (...args) => fetch(...args)) {
  let active = 0;
  const queue = [];

  const pump = () => {
    while (active < limit && queue.length > 0) {
      const { url, options, resolve, reject } = queue.shift();
      active++;
      Promise.resolve()
        .then(() => fetchFn(url, options))
        .then(resolve, reject)
        .finally(() => {
          active--;
          pump();
        });
    }
  };

  return function limitedFetch(url, options) {
    return new Promise((resolve, reject) => {
      queue.push({ url, options, resolve, reject });
      pump();
    });
  };
}`,
    tests: [
      test('Never more than the limit in flight', js`_fn(typeof createLimitedFetch, 'createLimitedFetch');
const c = _clock();
try {
  let active = 0, peak = 0;
  const started = [];
  const fakeFetch = url => { active++; peak = Math.max(peak, active); started.push(url); return new Promise(r => setTimeout(() => { active--; r('res ' + url); }, url === '/a' ? 40 : 10)); };
  const limited = createLimitedFetch(2, fakeFetch);
  const results = [];
  ['/a', '/b', '/c', '/d'].forEach(u => limited(u).then(v => results.push(v)));
  await c.tick(0);
  _eq(started, ['/a', '/b'], 'requests started at first');
  await c.tick(100);
  _eq(peak, 2, 'most requests at once');
  _eq(started, ['/a', '/b', '/c', '/d'], 'start order');
  _eq(results.slice().sort(), ['res /a', 'res /b', 'res /c', 'res /d'], 'every call got its own response');
} finally { c.restore(); }`),
      test('Passes options and frees the slot after a failure', js`const c = _clock();
try {
  const calls = [];
  const fakeFetch = (url, opts) => { calls.push([url, opts && opts.method]); return url === '/bad' ? Promise.reject(new Error('down')) : Promise.resolve('ok'); };
  const limited = createLimitedFetch(1, fakeFetch);
  let err, ok;
  limited('/bad', { method: 'POST' }).catch(e => { err = e.message; });
  limited('/good').then(v => { ok = v; });
  await c.tick(10);
  _eq(err, 'down', 'the failed call rejects');
  _eq(ok, 'ok', 'the next call still runs');
  _eq(calls, [['/bad', 'POST'], ['/good', undefined]], 'calls made with their options');
} finally { c.restore(); }`),
    ],
    hints: ['Keep a count of active requests and a queue of waiting calls (each with its own resolve/reject).', 'A `pump()` function starts queued calls while there is room; call it when a call is added and when one finishes.'],
  }),
  q({
    n: 13, title: 'Cancellable task', slug: 'cancellable-task', topic: 'async', minutes: 20,
    summary: 'Give async work a cancel button with AbortController.',
    question: 'Implement a cancellable asynchronous task using AbortController.',
    details: [
      'Write `startTask(work)`: `work(signal)` is an async function that receives an `AbortSignal`',
      'Return `{ promise, cancel }`. `promise` settles with the work\'s result or error',
      'Calling `cancel()` aborts the signal and makes `promise` reject with a `DOMException` named `"AbortError"`, straight away, **even if the work ignores the signal**',
      'Cancelling after the task finished changes nothing',
    ],
    example: js`const task = startTask(signal => fetch('/api/report', { signal }).then(r => r.json()));
cancelButton.onclick = () => task.cancel();
try { console.log(await task.promise); } catch (e) { if (e.name === 'AbortError') console.log('cancelled'); }`,
    starter: js`function startTask(work) {
  // Create an AbortController; race the work against the abort
  return { promise: work(), cancel() {} };
}`,
    solution: js`function startTask(work) {
  const controller = new AbortController();
  const { signal } = controller;

  const promise = new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('The task was cancelled', 'AbortError')), { once: true });
    Promise.resolve()
      .then(() => work(signal))
      .then(resolve, reject);
  });

  return { promise, cancel: () => controller.abort() };
}`,
    tests: [
      test('Resolves with the work\'s result and passes a signal', js`_fn(typeof startTask, 'startTask');
let gotSignal;
const t = startTask(async signal => { gotSignal = signal; return 'report'; });
_eq(await t.promise, 'report', 'the result');
assert(gotSignal && typeof gotSignal.aborted === 'boolean', 'work should receive an AbortSignal');
_eq(gotSignal.aborted, false, 'signal.aborted when not cancelled');
const failing = startTask(async () => { throw new Error('broken'); });
_eq((await _rejects(() => failing.promise, 'a task whose work fails')).message, 'broken', 'the error');`),
      test('cancel() aborts the signal and rejects with AbortError', js`const c = _clock();
try {
  let gotSignal;
  const t = startTask(signal => { gotSignal = signal; return new Promise(r => setTimeout(() => r('late'), 1000)); });
  let err;
  t.promise.catch(e => { err = e; });
  await c.tick(10);
  t.cancel();
  await c.tick(0);
  _eq(gotSignal.aborted, true, 'signal.aborted after cancel()');
  _eq(err && err.name, 'AbortError', 'the rejection name (even though the work ignored the signal)');
} finally { c.restore(); }`),
      test('Cancelling a finished task changes nothing', js`const t = startTask(async () => 'done');
_eq(await t.promise, 'done', 'result');
t.cancel();
_eq(await t.promise, 'done', 'result after a late cancel()');`),
    ],
    hints: ['Create an `AbortController` and pass `controller.signal` to `work`.', 'Wrap everything in a new Promise that also rejects when the signal fires `abort`; the first to settle wins.'],
  }),
  q({
    n: 14, title: 'Timeout wrapper', slug: 'with-timeout', topic: 'async', minutes: 15,
    summary: 'Reject if an async operation takes too long, and clean up the timer.',
    question: 'Implement a timeout wrapper that rejects if an asynchronous operation takes too long.',
    details: [
      'Write `withTimeout(promise, ms)` that settles like `promise`, unless `ms` milliseconds pass first',
      'In that case reject with an error whose `name` is `"TimeoutError"` and whose message is `"Timed out after <ms> ms"`',
      'Clear the timer once the promise settles, so no timer is left running',
    ],
    example: js`try {
  const data = await withTimeout(fetch('/slow'), 2000);
} catch (e) {
  if (e.name === 'TimeoutError') console.log(e.message);  // "Timed out after 2000 ms"
}`,
    starter: js`function withTimeout(promise, ms) {
  return promise;
}`,
    solution: js`function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(\`Timed out after \${ms} ms\`);
      error.name = 'TimeoutError';
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}`,
    tests: [
      test('Settles with the promise when it is fast enough', js`_fn(typeof withTimeout, 'withTimeout');
const c = _clock();
try {
  let out;
  withTimeout(new Promise(r => setTimeout(() => r('fast'), 50)), 100).then(v => { out = v; });
  await c.tick(50);
  _eq(out, 'fast', 'result');
  _eq(c.pending(), 0, 'timers still pending after it settled (clear the timeout)');
  let err;
  withTimeout(Promise.reject(new Error('own error')), 100).catch(e => { err = e.message; });
  await c.tick(0);
  _eq(err, 'own error', 'the promise\'s own rejection');
} finally { c.restore(); }`),
      test('Rejects with a TimeoutError when too slow', js`const c = _clock();
try {
  let err;
  withTimeout(new Promise(r => setTimeout(() => r('slow'), 500)), 200).catch(e => { err = e; });
  await c.tick(199);
  _eq(err, undefined, 'error before 200 ms');
  await c.tick(1);
  _eq(err && err.name, 'TimeoutError', 'error name');
  _eq(err && err.message, 'Timed out after 200 ms', 'error message');
} finally { c.restore(); }`),
    ],
    hints: ['Race the promise against a second promise that rejects after `ms`.', 'Clear the timer in `finally`, whichever side won.'],
  }),
  q({
    n: 15, title: 'Retry with exponential backoff', slug: 'retry-backoff', topic: 'async', minutes: 20,
    summary: 'Wait longer after each failure, up to a maximum delay.',
    question: 'Implement a retry function with exponential backoff and a maximum delay.',
    details: [
      'Write `retryWithBackoff(operation, { retries = 3, baseDelay = 100, maxDelay = 2000 } = {})`',
      'Run `operation()`; on failure wait and try again, up to `retries` **extra** attempts (so at most `retries + 1` calls)',
      'The wait before retry number `n` (counting from 0) is `baseDelay × 2ⁿ`, but never more than `maxDelay`: 100, 200, 400, 800…',
      'Return the first success; after the last failure, throw that last error',
    ],
    example: js`const data = await retryWithBackoff(() => fetchJson('/api'), { retries: 5, baseDelay: 200, maxDelay: 3000 });
// waits 200, 400, 800, 1600, 3000 ms between attempts`,
    starter: js`async function retryWithBackoff(operation, { retries = 3, baseDelay = 100, maxDelay = 2000 } = {}) {
  return operation();
}`,
    solution: js`const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function retryWithBackoff(operation, { retries = 3, baseDelay = 100, maxDelay = 2000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= retries) {
        throw error;
      }
      await sleep(Math.min(baseDelay * 2 ** attempt, maxDelay));
    }
  }
}`,
    tests: [
      test('Delays double up to the maximum', js`_fn(typeof retryWithBackoff, 'retryWithBackoff');
const c = _clock();
try {
  const times = [];
  let err;
  retryWithBackoff(async () => { times.push(c.now); throw new Error('fail ' + times.length); }, { retries: 5, baseDelay: 100, maxDelay: 500 }).catch(e => { err = e; });
  await c.tick(5000);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  _eq(gaps, [100, 200, 400, 500, 500], 'waits between attempts');
  _eq(err && err.message, 'fail 6', 'the last error');
} finally { c.restore(); }`),
      test('Stops at the first success', js`const c = _clock();
try {
  let calls = 0, out;
  retryWithBackoff(async () => { calls++; if (calls < 3) throw new Error('x'); return 'ok'; }).then(v => { out = v; });
  await c.tick(1000);
  _eq(out, 'ok', 'result');
  _eq(calls, 3, 'calls');
} finally { c.restore(); }`),
      test('Default options: 3 retries starting at 100 ms', js`const c = _clock();
try {
  const times = [];
  retryWithBackoff(async () => { times.push(c.now); throw new Error('no'); }).catch(() => {});
  await c.tick(5000);
  _eq(times.slice(1).map((t, i) => t - times[i]), [100, 200, 400], 'default waits');
} finally { c.restore(); }`),
    ],
    hints: ['`2 ** attempt` doubles each time; `Math.min(…, maxDelay)` caps it.', 'Count attempts from 0, and stop retrying when `attempt === retries`.'],
  }),
  q({
    n: 16, title: 'Debounce with options', slug: 'debounce-options', topic: 'timing', minutes: 25,
    summary: 'A production-style debounce with leading, trailing and cancel.',
    question: 'Implement a debounce function with leading, trailing, and cancel options.',
    details: [
      'Write `debounce(fn, wait, { leading = false, trailing = true } = {})` that returns a debounced function with a `cancel()` method',
      'A burst is a series of calls with less than `wait` ms between them. With `leading`, `fn` runs on the **first** call of a burst. With `trailing`, it runs `wait` ms after the **last** call, with the latest arguments',
      'If both are on and the burst was a single call, `fn` runs only once (leading). `cancel()` drops a pending trailing call and starts fresh',
      'Calls keep `this` and arguments',
    ],
    example: js`const save = debounce(doSave, 300, { leading: true, trailing: true });
save(1); save(2); save(3);  // runs with 1 immediately, then with 3 after 300 ms
save.cancel();              // a pending trailing call would be dropped`,
    starter: js`function debounce(fn, wait, { leading = false, trailing = true } = {}) {
  const debounced = function (...args) {
    fn.apply(this, args);
  };
  debounced.cancel = () => {};
  return debounced;
}`,
    solution: js`function debounce(fn, wait, { leading = false, trailing = true } = {}) {
  let timer = null;
  let lastArgs = null;
  let lastThis = null;

  const debounced = function (...args) {
    const startOfBurst = timer === null;
    clearTimeout(timer);
    if (startOfBurst && leading) {
      fn.apply(this, args);
      lastArgs = null;
    } else {
      lastArgs = args;
      lastThis = this;
    }
    timer = setTimeout(() => {
      timer = null;
      if (trailing && lastArgs) {
        fn.apply(lastThis, lastArgs);
      }
      lastArgs = lastThis = null;
    }, wait);
  };

  debounced.cancel = () => {
    clearTimeout(timer);
    timer = null;
    lastArgs = lastThis = null;
  };

  return debounced;
}`,
    tests: [
      test('Trailing only (the default)', js`_fn(typeof debounce, 'debounce');
const c = _clock();
try {
  const calls = [];
  const d = debounce(x => calls.push(x), 100);
  _fn(typeof d.cancel, 'cancel');
  d(1); await c.tick(50); d(2); await c.tick(50); d(3);
  _eq(calls, [], 'during the burst');
  await c.tick(100);
  _eq(calls, [3], 'after the burst');
} finally { c.restore(); }`),
      test('Leading, and leading + trailing', js`const c = _clock();
try {
  const lead = [];
  const d1 = debounce(x => lead.push(x), 100, { leading: true, trailing: false });
  d1(1); d1(2); await c.tick(50); d1(3);
  _eq(lead, [1], 'leading only: during the burst');
  await c.tick(200);
  _eq(lead, [1], 'leading only: after the burst');
  d1(4);
  _eq(lead, [1, 4], 'leading only: a new burst');
  const both = [];
  const d2 = debounce(x => both.push(x), 100, { leading: true, trailing: true });
  d2('a'); d2('b'); d2('c');
  await c.tick(100);
  _eq(both, ['a', 'c'], 'leading + trailing for a burst of three');
  await c.tick(200);
  d2('solo');
  await c.tick(150);
  _eq(both, ['a', 'c', 'solo'], 'leading + trailing for a single call runs once');
} finally { c.restore(); }`),
      test('cancel() drops the pending call; this and arguments are kept', js`const c = _clock();
try {
  const calls = [];
  const d = debounce(function (x, y) { calls.push([this && this.id, x, y]); }, 100);
  const obj = { id: 'obj', d };
  obj.d(1, 2);
  await c.tick(50);
  d.cancel();
  await c.tick(200);
  _eq(calls, [], 'calls after cancel()');
  obj.d(3, 4);
  await c.tick(100);
  _eq(calls, [['obj', 3, 4]], 'this and arguments of the trailing call');
  obj.d(5, 6);
  await c.tick(50);
  d.cancel();
  obj.d(7, 8);
  await c.tick(60);
  _eq(calls.length, 1, 'calls 60 ms after cancel() and a new call (the cancelled timer must not fire)');
  await c.tick(40);
  _eq(calls, [['obj', 3, 4], ['obj', 7, 8]], 'the new call runs 100 ms after it was made');
} finally { c.restore(); }`),
    ],
    hints: ['A burst starts when there is no pending timer.', 'Remember the latest `this`/arguments for the trailing call, and clear them after a leading call so a single call doesn\'t run twice.'],
  }),
  q({
    n: 17, title: 'Throttle with options', slug: 'throttle-options', topic: 'timing', minutes: 25,
    summary: 'Run at most once per window, with leading, trailing and cancel.',
    question: 'Implement a throttle function with leading, trailing, and cancel options.',
    details: [
      'Write `throttle(fn, wait, { leading = true, trailing = true } = {})` that returns a throttled function with `cancel()`',
      '`fn` runs at most once every `wait` ms. With `leading`, the first call of a quiet period runs immediately',
      'With `trailing`, if calls were made during the window, `fn` runs once more at the end of the window with the **latest** arguments (and that starts a new window)',
      'With `leading: false`, the first call is delayed until the end of its window. `cancel()` drops anything pending and resets',
    ],
    example: js`const onScroll = throttle(update, 100);
// scrolling for 1 s calls update about 10 times, including once at the very end`,
    starter: js`function throttle(fn, wait, { leading = true, trailing = true } = {}) {
  const throttled = function (...args) {
    fn.apply(this, args);
  };
  throttled.cancel = () => {};
  return throttled;
}`,
    solution: js`function throttle(fn, wait, { leading = true, trailing = true } = {}) {
  let timer = null;
  let pendingArgs = null;
  let pendingThis = null;

  const endWindow = () => {
    if (trailing && pendingArgs) {
      fn.apply(pendingThis, pendingArgs);
      pendingArgs = pendingThis = null;
      timer = setTimeout(endWindow, wait);
    } else {
      timer = null;
    }
  };

  const throttled = function (...args) {
    if (timer === null) {
      if (leading) {
        fn.apply(this, args);
      } else {
        pendingArgs = args;
        pendingThis = this;
      }
      timer = setTimeout(endWindow, wait);
    } else {
      pendingArgs = args;
      pendingThis = this;
    }
  };

  throttled.cancel = () => {
    clearTimeout(timer);
    timer = null;
    pendingArgs = pendingThis = null;
  };

  return throttled;
}`,
    tests: [
      test('Leading + trailing (the default)', js`_fn(typeof throttle, 'throttle');
const c = _clock();
try {
  const calls = [];
  const t = throttle(x => calls.push([x, c.now]), 100);
  _fn(typeof t.cancel, 'cancel');
  const t0 = c.now;
  t(1); await c.tick(30); t(2); await c.tick(30); t(3);
  _eq(calls.map(x => x[0]), [1], 'during the first window');
  await c.tick(40);
  _eq(calls.map(x => [x[0], x[1] - t0]), [[1, 0], [3, 100]], 'trailing call with the latest arguments at the end of the window');
  await c.tick(200);
  _eq(calls.length, 2, 'nothing more without new calls');
} finally { c.restore(); }`),
      test('Constant calls run about once per window', js`const c = _clock();
try {
  let runs = 0;
  const t = throttle(() => runs++, 100);
  for (let i = 0; i < 100; i++) { t(); await c.tick(10); }
  await c.tick(200);
  assert(runs >= 10 && runs <= 12, 'Calling every 10 ms for 1 s should run about 11 times, ran ' + runs);
} finally { c.restore(); }`),
      test('Options and cancel', js`const c = _clock();
try {
  const noTrail = [];
  const a = throttle(x => noTrail.push(x), 100, { trailing: false });
  a(1); a(2); await c.tick(150); a(3);
  _eq(noTrail, [1, 3], 'trailing: false');
  const noLead = [];
  const b = throttle(x => noLead.push(x), 100, { leading: false });
  b(1); b(2);
  _eq(noLead, [], 'leading: false, right after the calls');
  await c.tick(100);
  _eq(noLead, [2], 'leading: false, at the end of the window');
  const cancelled = [];
  const d = throttle(x => cancelled.push(x), 100);
  d(1); d(2); d.cancel();
  await c.tick(300);
  _eq(cancelled, [1], 'after cancel() the trailing call is dropped');
  d(3);
  _eq(cancelled, [1, 3], 'after cancel() the next call runs immediately');
} finally { c.restore(); }`),
    ],
    hints: ['A timer marks an open window. When it ends, run the pending trailing call if there is one, and open a new window.', 'With `leading: false`, the first call only records its arguments for the end of the window.'],
  }),
  q({
    n: 18, title: 'Memoize with a cache key', slug: 'memoize-key', topic: 'functions', minutes: 20,
    summary: 'Cache by all arguments, with a key function you can replace.',
    question: 'Implement memoization that supports multiple arguments and a configurable cache key.',
    details: [
      'Write `memoize(fn, { key } = {})` returning a memoized function',
      'By default the cache key is built from **all** arguments with `JSON.stringify(args)`; pass `key: (...args) => …` to choose your own',
      'Calls keep `this`. The memoized function has a `cache` property: the `Map` it uses, so callers can inspect or clear it',
      'Errors are not cached: if `fn` throws, the next call tries again',
    ],
    example: js`const area = memoize((w, h) => w * h);
area(2, 3); area(2, 3);  // computed once
const byId = memoize(user => loadProfile(user.id), { key: user => user.id });`,
    starter: js`function memoize(fn, { key } = {}) {
  return fn;
}`,
    solution: js`function memoize(fn, { key = (...args) => JSON.stringify(args) } = {}) {
  const cache = new Map();
  function memoized(...args) {
    const k = key(...args);
    if (cache.has(k)) {
      return cache.get(k);
    }
    const value = fn.apply(this, args);
    cache.set(k, value);
    return value;
  }
  memoized.cache = cache;
  return memoized;
}`,
    tests: [
      test('Caches by all arguments', js`_fn(typeof memoize, 'memoize');
let calls = 0;
const area = memoize((w, h) => { calls++; return w * h; });
_eq([area(2, 3), area(2, 3), area(3, 2), area(2, 5), area(2, 3)], [6, 6, 6, 10, 6], 'results');
_eq(calls, 3, 'calls ((2, 3), (3, 2) and (2, 5) are all different)');
assert(area.cache instanceof Map, 'The memoized function should have a cache property that is a Map');
_eq(area.cache.size, 3, 'cache.size');`),
      test('A custom key function', js`let calls = 0;
const load = memoize(user => { calls++; return 'profile ' + user.id; }, { key: user => user.id });
load({ id: 1, name: 'a' }); load({ id: 1, name: 'b' }); load({ id: 2 });
_eq(calls, 2, 'calls (keyed by id)');
_eq([...load.cache.keys()], [1, 2], 'the keys in the cache');`),
      test('Keeps this; does not cache errors; cache can be cleared', js`const obj = { base: 10, add: memoize(function (n) { return this.base + n; }) };
_eq(obj.add(5), 15, 'this inside the memoized function');
let attempts = 0;
const flaky = memoize(() => { attempts++; if (attempts === 1) throw new Error('first'); return 'ok'; });
_throws(() => flaky(), 'the first call');
_eq(flaky(), 'ok', 'the second call tries again');
let n = 0;
const f = memoize(() => ++n);
f(); f.cache.clear(); f();
_eq(n, 2, 'calls after clearing the cache');`),
    ],
    hints: ['Default the `key` option to `(...args) => JSON.stringify(args)`.', 'Only store a value after `fn` returned normally; an exception skips the `set`.'],
  }),
  q({
    n: 19, title: 'LRU cache', slug: 'lru-cache', topic: 'data-structures', minutes: 20,
    summary: 'A fixed-size cache that evicts the least recently used entry.',
    question: 'Implement an LRU cache with get and put operations.',
    details: [
      'Write `class LRUCache` with `constructor(capacity)`, `get(key)` and `put(key, value)`',
      '`get` returns the value or `undefined`, and marks the key as **most recently used**',
      '`put` adds or updates the key (also marking it most recently used). When the cache is over capacity, remove the **least** recently used entry',
      'Both operations should be O(1). Hint: a `Map` remembers insertion order. Add a `size` getter too',
    ],
    example: js`const cache = new LRUCache(2);
cache.put('a', 1); cache.put('b', 2);
cache.get('a');      // 1: now "b" is the least recently used
cache.put('c', 3);   // evicts "b"
cache.get('b');      // undefined`,
    starter: js`class LRUCache {
  constructor(capacity) {
  }

  get(key) {
  }

  put(key, value) {
  }
}`,
    solution: js`class LRUCache {
  #capacity;
  #map = new Map();

  constructor(capacity) {
    this.#capacity = capacity;
  }

  get size() {
    return this.#map.size;
  }

  get(key) {
    if (!this.#map.has(key)) {
      return undefined;
    }
    const value = this.#map.get(key);
    this.#map.delete(key);
    this.#map.set(key, value);
    return value;
  }

  put(key, value) {
    this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.#capacity) {
      const oldest = this.#map.keys().next().value;
      this.#map.delete(oldest);
    }
  }
}`,
    tests: [
      test('Evicts the least recently used entry', js`_fn(typeof LRUCache, 'LRUCache');
const c = new LRUCache(2);
c.put('a', 1); c.put('b', 2);
_eq(c.get('a'), 1, 'get("a")');
c.put('c', 3);
_eq(c.get('b'), undefined, 'get("b") after it was evicted');
_eq([c.get('a'), c.get('c')], [1, 3], 'the remaining entries');
_eq(c.size, 2, 'size');`),
      test('put updates and refreshes a key', js`const c = new LRUCache(2);
c.put('a', 1); c.put('b', 2);
c.put('a', 10);
c.put('c', 3);
_eq(c.get('a'), 10, 'the updated value');
_eq(c.get('b'), undefined, '"b" was the least recently used');
_eq(c.size, 2, 'size after updating');`),
      test('Stores falsy values and handles capacity 1', js`const c = new LRUCache(1);
c.put('zero', 0);
_eq(c.get('zero'), 0, 'a stored 0');
c.put('x', null);
_eq(c.get('zero'), undefined, 'evicted with capacity 1');
_eq(c.get('x'), null, 'a stored null');`),
      test('Fast with many operations', js`const c = new LRUCache(1000);
const t = performance.now();
for (let i = 0; i < 200000; i++) { c.put(i % 5000, i); c.get((i * 7) % 5000); }
assert(performance.now() - t < 1000, 'Too slow: each operation should be O(1) (a Map keeps insertion order)');`),
    ],
    hints: ['A `Map` iterates keys in insertion order, so the first key is the least recently used.', 'To mark a key as used, delete it and set it again: it moves to the end.'],
  }),
  q({
    n: 20, title: 'Deep clone with cycles', slug: 'deep-clone', topic: 'recursion', minutes: 30,
    summary: 'Clone Dates, Maps, Sets, arrays and objects, even when they reference themselves.',
    question: 'Implement a deep clone function that supports circular references, Date, Map, Set, arrays, and plain objects.',
    details: [
      'Write `deepClone(value)`. Primitives and functions are returned as they are',
      '`Date`, `Map` (keys and values cloned), `Set`, arrays and plain objects are copied deeply',
      'Circular and shared references keep their shape: if an object appears twice, the clone has one copy appearing twice; an object that contains itself gives a clone that contains **itself** (the clone)',
      'Don\'t use `structuredClone` or JSON',
    ],
    example: js`const team = { name: 'core', members: new Set(['ada']) };
team.self = team;
const copy = deepClone(team);
console.log(copy.self === copy, copy.members !== team.members);  // true true`,
    starter: js`function deepClone(value) {
  // A Map from originals to clones handles cycles
  return value;
}`,
    solution: js`function deepClone(value, seen = new Map()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value)) {
    return seen.get(value);
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (value instanceof Map) {
    const copy = new Map();
    seen.set(value, copy);
    for (const [k, v] of value) copy.set(deepClone(k, seen), deepClone(v, seen));
    return copy;
  }
  if (value instanceof Set) {
    const copy = new Set();
    seen.set(value, copy);
    for (const v of value) copy.add(deepClone(v, seen));
    return copy;
  }
  const copy = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  seen.set(value, copy);
  for (const key of Object.keys(value)) {
    copy[key] = deepClone(value[key], seen);
  }
  return copy;
}`,
    tests: [
      test('Copies nested structures deeply', js`_fn(typeof deepClone, 'deepClone');
const original = { n: 1, list: [1, { a: 2 }], when: new Date(5000), tags: new Set(['x', { y: 1 }]), map: new Map([['k', { v: 1 }]]) };
const copy = _forbid(['structuredClone', 'stringify', 'parse'], () => deepClone(original));
_eq(copy, original, 'the clone has the same contents');
assert(copy.list !== original.list && copy.list[1] !== original.list[1], 'arrays and nested objects must be new');
assert(copy.when instanceof Date && copy.when !== original.when, 'Date must be a new Date');
assert(copy.tags instanceof Set && copy.tags !== original.tags, 'Set must be a new Set');
assert([...copy.tags][1] !== [...original.tags][1], 'objects inside a Set are cloned');
assert(copy.map instanceof Map && copy.map.get('k') !== original.map.get('k'), 'Map values are cloned');`),
      test('Handles circular references', js`const a = { name: 'a' };
a.self = a;
a.list = [a];
const m = new Map(); m.set('me', m);
const copy = _forbid(['structuredClone', 'stringify', 'parse'], () => deepClone(a));
assert(copy !== a, 'a new object');
assert(copy.self === copy, 'copy.self should be the copy itself');
assert(copy.list[0] === copy, 'copy.list[0] should be the copy itself');
const mc = deepClone(m);
assert(mc.get('me') === mc && mc !== m, 'a Map that contains itself');`),
      test('Keeps shared references shared, and primitives as they are', js`const shared = { s: 1 };
const copy = _forbid(['structuredClone', 'stringify', 'parse'], () => deepClone({ x: shared, y: shared }));
assert(copy.x === copy.y, 'one shared object should stay one shared object in the clone');
assert(copy.x !== shared, 'but it should be a copy');
const fn = () => 1;
_eq(deepClone(fn), fn, 'functions are returned as they are');
_eq([deepClone(5), deepClone('t'), deepClone(null), deepClone(undefined)], [5, 't', null, undefined], 'primitives');`),
    ],
    hints: ['Keep a `Map` from each original object to its clone, and check it before cloning anything.', 'Register the new (empty) clone in the map **before** filling it, so self-references find it.'],
  }),
  q({
    n: 21, title: 'Deep equality with cycles', slug: 'deep-equal-cycles', topic: 'recursion', minutes: 25,
    summary: 'Compare nested structures that may contain cycles without looping forever.',
    question: 'Implement a deep equality function that supports circular references, arrays, and nested objects.',
    details: [
      'Write `deepEqual(a, b)` for primitives (`NaN` equals `NaN`), arrays and plain objects nested in any way',
      'Arrays never equal plain objects; objects need the same keys with deeply equal values',
      'It must not loop forever on circular structures: two structures with the same shape of cycle are equal',
    ],
    example: js`const a = { name: 'x' }; a.self = a;
const b = { name: 'x' }; b.self = b;
console.log(deepEqual(a, b));  // true`,
    starter: js`function deepEqual(a, b) {
  return a === b;
}`,
    solution: js`function deepEqual(a, b, seen = new Map()) {
  if (Object.is(a, b)) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  if (seen.get(a) === b) {
    return true;
  }
  seen.set(a, b);
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every(key => Object.hasOwn(b, key) && deepEqual(a[key], b[key], seen));
}`,
    tests: [
      test('Nested values', js`_fn(typeof deepEqual, 'deepEqual');
_eq(deepEqual({ a: [1, { b: [2, 3] }] }, { a: [1, { b: [2, 3] }] }), true, 'equal nested values');
_eq(deepEqual({ a: [1, 2] }, { a: [1, 2, 3] }), false, 'different array lengths');
_eq(deepEqual([], {}), false, 'an array and an object');
_eq(deepEqual(NaN, NaN), true, 'NaN');
_eq(deepEqual({ a: undefined }, { b: undefined }), false, 'different keys');`),
      test('Circular structures with the same shape are equal', js`const a = { name: 'x', list: [] }; a.self = a; a.list.push(a);
const b = { name: 'x', list: [] }; b.self = b; b.list.push(b);
_eq(deepEqual(a, b), true, 'two self-referencing objects');
const c = { name: 'y', list: [] }; c.self = c; c.list.push(c);
_eq(deepEqual(a, c), false, 'cycles with different names');`),
      test('Mutual cycles', js`const a1 = {}, a2 = { back: a1 }; a1.next = a2;
const b1 = {}, b2 = { back: b1 }; b1.next = b2;
_eq(deepEqual(a1, b1), true, 'two objects pointing at each other');
b2.extra = 1;
_eq(deepEqual(a1, b1), false, 'after adding a key on one side');`),
    ],
    hints: ['Remember which pairs `(a, b)` you are already comparing, in a `Map` from a → b.', 'If you meet the same pair again, assume it is equal: any difference will show up elsewhere.'],
  }),
  q({
    n: 22, title: 'Deep freeze', slug: 'deep-freeze', topic: 'objects', minutes: 15,
    summary: 'Make an object and everything inside it read-only.',
    question: 'Implement a function that deeply freezes an object and all nested objects.',
    details: [
      'Write `deepFreeze(obj)` that freezes `obj` and every object or array reachable from it, then returns `obj`',
      'It must cope with circular references and already-frozen objects',
      'Remember: `Object.freeze` alone is shallow',
    ],
    example: js`const config = deepFreeze({ api: { retries: 3 }, hosts: ['a'] });
config.api.retries = 10;  // ignored (throws in strict mode)
console.log(Object.isFrozen(config.hosts));  // true`,
    starter: js`function deepFreeze(obj) {
  return Object.freeze(obj);
}`,
    solution: js`function deepFreeze(obj, seen = new WeakSet()) {
  if (obj === null || (typeof obj !== 'object' && typeof obj !== 'function') || seen.has(obj)) {
    return obj;
  }
  seen.add(obj);
  for (const key of Reflect.ownKeys(obj)) {
    deepFreeze(obj[key], seen);
  }
  return Object.freeze(obj);
}`,
    tests: [
      test('Freezes every level', js`_fn(typeof deepFreeze, 'deepFreeze');
const obj = { a: { b: { c: 1 } }, list: [{ x: 1 }, [2]] };
const out = deepFreeze(obj);
assert(out === obj, 'deepFreeze should return the same object');
for (const [name, v] of [['obj', obj], ['obj.a', obj.a], ['obj.a.b', obj.a.b], ['obj.list', obj.list], ['obj.list[0]', obj.list[0]], ['obj.list[1]', obj.list[1]]]) {
  assert(Object.isFrozen(v), name + ' should be frozen');
}
try { obj.a.b.c = 99; } catch {}
_eq(obj.a.b.c, 1, 'a nested value after trying to change it');`),
      test('Copes with cycles and frozen parts', js`const a = { name: 'a' };
a.self = a;
const inner = Object.freeze({ deep: { v: 1 } });
a.inner = inner;
deepFreeze(a);
assert(Object.isFrozen(a), 'the circular object should be frozen');
assert(Object.isFrozen(inner.deep), 'objects inside an already-frozen object should still be frozen');`),
    ],
    hints: ['Freeze each child first (recursively), then the object itself.', 'A `WeakSet` of visited objects stops cycles; don\'t skip already-frozen objects, their children may not be frozen.'],
  }),
  q({
    n: 23, title: 'Immutable nested update', slug: 'set-in', topic: 'objects', minutes: 20,
    summary: 'Change one deep value without mutating anything, sharing the rest.',
    question: 'Implement a function that updates a nested object immutably using a path such as "user.profile.name".',
    details: [
      'Write `setIn(obj, path, value)` where `path` is a dot-separated string',
      'Return a **new** object with the value set; the original is not changed',
      'Only the objects along the path are copied: every other branch is shared with the original (the same references)',
      'Missing objects along the path are created as `{}`. If the value is already the same (`Object.is`), return the original object',
    ],
    example: js`const state = { user: { profile: { name: 'Ada' } }, settings: { theme: 'dark' } };
const next = setIn(state, 'user.profile.name', 'Grace');
console.log(next.user.profile.name, state.user.profile.name);  // "Grace" "Ada"
console.log(next.settings === state.settings);                 // true (shared)`,
    starter: js`function setIn(obj, path, value) {
  return obj;
}`,
    solution: js`function setIn(obj, path, value) {
  const keys = path.split('.');
  const update = (current, index) => {
    const key = keys[index];
    const base = current !== null && typeof current === 'object' ? current : {};
    const next = index === keys.length - 1 ? value : update(base[key], index + 1);
    if (Object.hasOwn(base, key) && Object.is(base[key], next)) {
      return current;
    }
    return Array.isArray(base) ? Object.assign([...base], { [key]: next }) : { ...base, [key]: next };
  };
  return update(obj, 0);
}`,
    tests: [
      test('Sets a deep value without changing the original', js`_fn(typeof setIn, 'setIn');
const state = { user: { profile: { name: 'Ada', age: 36 } }, settings: { theme: 'dark' } };
const next = setIn(state, 'user.profile.name', 'Grace');
_eq(next.user.profile, { name: 'Grace', age: 36 }, 'next.user.profile');
_eq(state.user.profile.name, 'Ada', 'the original name');
assert(next !== state && next.user !== state.user && next.user.profile !== state.user.profile, 'objects along the path must be new');`),
      test('Shares everything not on the path', js`const state = { user: { profile: { name: 'Ada' }, posts: [1] }, settings: { theme: 'dark' } };
const next = setIn(state, 'user.profile.name', 'Grace');
assert(next.settings === state.settings, 'settings should be shared (the same object)');
assert(next.user.posts === state.user.posts, 'user.posts should be shared');`),
      test('Creates missing objects; unchanged values return the original', js`const next = setIn({ a: 1 }, 'b.c.d', 'x');
_eq(next, { a: 1, b: { c: { d: 'x' } } }, 'setIn({ a: 1 }, "b.c.d", "x")');
const same = { user: { name: 'Ada' } };
assert(setIn(same, 'user.name', 'Ada') === same, 'Setting the same value should return the original object');
_eq(setIn({}, 'top', 0), { top: 0 }, 'a single key');`),
    ],
    hints: ['Recursion: copy the current level with spread and replace one key with the updated child.', 'Compare the new child with the old one; if nothing changed, return the current object as is.'],
  }),
  q({
    n: 24, title: 'Flatten an object', slug: 'flatten-object', topic: 'objects', minutes: 15,
    summary: 'Turn nested objects into one level of dotted keys.',
    question: 'Implement a function that converts a nested object into a flat object with dot-separated keys.',
    details: [
      'Write `flattenObject(obj)`: nested plain objects become dotted keys, e.g. `{ a: { b: 1 } }` → `{ "a.b": 1 }`',
      'Arrays, dates, `null` and other values are kept as values (not flattened)',
      'An empty nested object is kept as `{}` under its key',
    ],
    example: js`console.log(flattenObject({ user: { name: 'Ada', tags: ['x'] }, active: true }));
// { "user.name": "Ada", "user.tags": ["x"], active: true }`,
    starter: js`function flattenObject(obj) {
  return obj;
}`,
    solution: js`function isPlainObject(value) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

function flattenObject(obj, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? \`\${prefix}.\${key}\` : key;
    if (isPlainObject(value) && Object.keys(value).length > 0) {
      flattenObject(value, path, out);
    } else {
      out[path] = value;
    }
  }
  return out;
}`,
    tests: [
      test('Flattens nested objects', js`_fn(typeof flattenObject, 'flattenObject');
_eq(flattenObject({ a: { b: 1, c: { d: 2 } }, e: 3 }), { 'a.b': 1, 'a.c.d': 2, e: 3 }, 'flattenObject');
_eq(flattenObject({}), {}, 'flattenObject({})');`),
      test('Keeps arrays, dates, null and empty objects as values', js`const when = new Date(0);
const out = flattenObject({ user: { tags: ['x', 'y'], born: when, nick: null, prefs: {} } });
_eq(Object.keys(out), ['user.tags', 'user.born', 'user.nick', 'user.prefs'], 'keys');
_eq(out['user.tags'], ['x', 'y'], 'the array');
assert(out['user.born'] === when, 'the Date should be kept as it is');
_eq(out['user.nick'], null, 'null');
_eq(out['user.prefs'], {}, 'an empty object');`),
    ],
    hints: ['Recursion with a `prefix` argument: the key path so far.', 'Only recurse into non-empty plain objects; everything else becomes `out[path] = value`.'],
  }),
  q({
    n: 25, title: 'Unflatten an object', slug: 'unflatten-object', topic: 'objects', minutes: 15,
    summary: 'Rebuild nested objects from dotted keys.',
    question: 'Implement a function that reconstructs a nested object from dot-separated keys.',
    details: [
      'Write `unflattenObject(flat)`: `{ "a.b": 1, "a.c": 2 }` → `{ a: { b: 1, c: 2 } }`',
      'Values are copied as they are (arrays stay arrays)',
      'If a key would need to go inside something that isn\'t an object (e.g. both `"a": 1` and `"a.b": 2`), throw an error',
    ],
    example: js`console.log(unflattenObject({ 'user.name': 'Ada', 'user.tags': ['x'], active: true }));
// { user: { name: "Ada", tags: ["x"] }, active: true }`,
    starter: js`function unflattenObject(flat) {
  return flat;
}`,
    solution: js`function unflattenObject(flat) {
  const result = {};
  for (const [path, value] of Object.entries(flat)) {
    const keys = path.split('.');
    let node = result;
    keys.slice(0, -1).forEach(key => {
      if (!Object.hasOwn(node, key)) {
        node[key] = {};
      } else if (node[key] === null || typeof node[key] !== 'object' || Array.isArray(node[key])) {
        throw new Error(\`Conflict at "\${path}": "\${key}" is not an object\`);
      }
      node = node[key];
    });
    const last = keys[keys.length - 1];
    if (Object.hasOwn(node, last) && typeof node[last] === 'object' && node[last] !== null && !Array.isArray(node[last])) {
      throw new Error(\`Conflict at "\${path}"\`);
    }
    node[last] = value;
  }
  return result;
}`,
    tests: [
      test('Rebuilds nested objects', js`_fn(typeof unflattenObject, 'unflattenObject');
_eq(unflattenObject({ 'a.b': 1, 'a.c.d': 2, e: 3 }), { a: { b: 1, c: { d: 2 } }, e: 3 }, 'unflattenObject');
_eq(unflattenObject({ 'user.tags': ['x'] }), { user: { tags: ['x'] } }, 'arrays stay arrays');
_eq(unflattenObject({}), {}, 'unflattenObject({})');`),
      test('Round trip with dotted keys', js`const nested = { app: { name: 'demo', db: { host: 'localhost', port: 5432 } }, debug: false };
const flat = { 'app.name': 'demo', 'app.db.host': 'localhost', 'app.db.port': 5432, debug: false };
_eq(unflattenObject(flat), nested, 'unflattenObject(flat)');`),
      test('Conflicting keys throw', js`_throws(() => unflattenObject({ a: 1, 'a.b': 2 }), 'unflattenObject({ a: 1, "a.b": 2 })');
_throws(() => unflattenObject({ 'a.b': 2, a: 1 }), 'unflattenObject({ "a.b": 2, a: 1 })');`),
    ],
    hints: ['Split each key on `.` and walk down, creating `{}` for missing levels.', 'Before walking into a level, check that it really is an object.'],
  }),
];
