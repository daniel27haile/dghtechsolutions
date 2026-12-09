/** JavaScript Easy level, questions 26–50: arrays, objects, functions, small utilities and the DOM. */
import { domTest, js, page, question, test } from './build';
import type { JsSpec, PageSpec } from './build';

const q = (s: JsSpec) => question('Beginner', s);
const p = (s: PageSpec) => page('Beginner', s);

export const easyPart2 = [
  q({
    n: 26, title: 'Second-largest number', slug: 'second-largest', topic: 'arrays',
    summary: 'Track the two biggest different values in one pass.',
    question: 'Write a function that returns the second-largest number in an array.',
    details: ['Write `secondLargest(numbers)`', 'Use distinct values: in `[5, 5, 3]` the second largest is 3', 'Return `null` if there aren\'t two different values', 'No sorting and no `Math.max()`'],
    example: js`console.log(secondLargest([4, 9, 7]));  // 7`,
    starter: js`function secondLargest(numbers) {
  // Keep the largest and second-largest values while looping
  return null;
}

console.log(secondLargest([4, 9, 7]));`,
    solution: js`function secondLargest(numbers) {
  let first = null;
  let second = null;
  for (const n of numbers) {
    if (first === null || n > first) {
      second = first;
      first = n;
    } else if (n < first && (second === null || n > second)) {
      second = n;
    }
  }
  return second;
}

console.log(secondLargest([4, 9, 7]));`,
    tests: [
      test('Finds the second largest', js`_fn(typeof secondLargest, 'secondLargest');
_forbid(['sort', 'toSorted', 'max'], () => {
  _eq(secondLargest([4, 9, 7]), 7, 'secondLargest([4, 9, 7])');
  _eq(secondLargest([10, 2, 8, 6]), 8, 'secondLargest([10, 2, 8, 6])');
  _eq(secondLargest([-1, -5, -3]), -3, 'secondLargest([-1, -5, -3])');
});`),
      test('Repeated values count once', js`_forbid(['sort', 'toSorted', 'max'], () => {
  _eq(secondLargest([5, 5, 3]), 3, 'secondLargest([5, 5, 3])');
  _eq(secondLargest([3, 9, 9]), 3, 'secondLargest([3, 9, 9])');
});`),
      test('No second value returns null', js`_forbid(['sort', 'toSorted', 'max'], () => {
  _eq(secondLargest([4, 4]), null, 'secondLargest([4, 4])');
  _eq(secondLargest([1]), null, 'secondLargest([1])');
  _eq(secondLargest([]), null, 'secondLargest([])');
});`),
    ],
    hints: ['Keep two variables: `first` (largest so far) and `second`.', 'A new largest pushes the old largest down into `second`; a value equal to `first` changes nothing.'],
  }),
  q({
    n: 27, title: 'Swap first and last', slug: 'swap-first-last', topic: 'arrays', minutes: 5,
    summary: 'Return a copy with two positions exchanged.',
    question: 'Write a function that swaps the first and last elements of an array.',
    details: ['Write `swapFirstLast(items)` that returns a **new** array with the first and last items swapped', 'The original array stays unchanged', 'Arrays with fewer than two items come back as a copy'],
    example: js`console.log(swapFirstLast([1, 2, 3, 4]));  // [4, 2, 3, 1]`,
    starter: js`function swapFirstLast(items) {
  // Copy, then swap the first and last items
  return items;
}

console.log(swapFirstLast([1, 2, 3, 4]));`,
    solution: js`function swapFirstLast(items) {
  const copy = [...items];
  if (copy.length < 2) {
    return copy;
  }
  const last = copy.length - 1;
  [copy[0], copy[last]] = [copy[last], copy[0]];
  return copy;
}

console.log(swapFirstLast([1, 2, 3, 4]));`,
    tests: [
      test('Swaps the ends', js`_fn(typeof swapFirstLast, 'swapFirstLast');
_eq(swapFirstLast([1, 2, 3, 4]), [4, 2, 3, 1], 'swapFirstLast([1, 2, 3, 4])');
_eq(swapFirstLast(['a', 'b']), ['b', 'a'], 'swapFirstLast(["a", "b"])');`),
      test('Short arrays', js`_eq(swapFirstLast([7]), [7], 'swapFirstLast([7])');
_eq(swapFirstLast([]), [], 'swapFirstLast([])');`),
      test('The original is unchanged', js`const input = [1, 2, 3];
const out = swapFirstLast(input);
_eq(input, [1, 2, 3], 'the array you were given');
assert(out !== input, 'Return a new array');`),
    ],
    hints: ['Copy first with `[...items]`, then swap inside the copy.', 'Destructuring swaps without a temporary variable: `[a[0], a[n]] = [a[n], a[0]]`.'],
  }),
  q({
    n: 28, title: 'Numbers from 1 to n', slug: 'numbers-to-n', topic: 'arrays', minutes: 5,
    summary: 'Fill an array with a counting loop.',
    question: 'Write a function that creates an array of numbers from 1 to n.',
    details: ['Write `numbersUpTo(n)`', 'Include both 1 and n', 'Return `[]` when n is less than 1'],
    example: js`console.log(numbersUpTo(5));  // [1, 2, 3, 4, 5]`,
    starter: js`function numbersUpTo(n) {
  // Return [1, 2, …, n]
  return [];
}

console.log(numbersUpTo(5));`,
    solution: js`function numbersUpTo(n) {
  const numbers = [];
  for (let i = 1; i <= n; i++) {
    numbers.push(i);
  }
  return numbers;
}

console.log(numbersUpTo(5));`,
    tests: [
      test('Counts from 1 to n', js`_fn(typeof numbersUpTo, 'numbersUpTo');
_eq(numbersUpTo(5), [1, 2, 3, 4, 5], 'numbersUpTo(5)');
_eq(numbersUpTo(1), [1], 'numbersUpTo(1)');
_eq(numbersUpTo(100).length, 100, 'numbersUpTo(100).length');`),
      test('Zero and negative n give an empty array', js`_eq(numbersUpTo(0), [], 'numbersUpTo(0)');
_eq(numbersUpTo(-3), [], 'numbersUpTo(-3)');`),
    ],
    hints: ['Loop with `i <= n` so that n itself is included.'],
  }),
  q({
    n: 29, title: 'Object keys', slug: 'object-keys', topic: 'objects', minutes: 5,
    summary: 'Loop over an object\'s property names.',
    question: 'Write a function that returns the keys of an object as an array.',
    details: ['Write `getKeys(obj)` that returns an array of the property names, in the object\'s order', 'Practise the loop: use `for…in` (then compare with `Object.keys`)'],
    example: js`console.log(getKeys({ name: 'Ada', age: 36 }));  // ["name", "age"]`,
    starter: js`function getKeys(obj) {
  // Collect the property names
  return [];
}

console.log(getKeys({ name: 'Ada', age: 36 }));`,
    solution: js`function getKeys(obj) {
  const keys = [];
  for (const key in obj) {
    if (Object.hasOwn(obj, key)) {
      keys.push(key);
    }
  }
  return keys;
}

console.log(getKeys({ name: 'Ada', age: 36 }));`,
    tests: [
      test('Returns the keys in order', js`_fn(typeof getKeys, 'getKeys');
_eq(getKeys({ name: 'Ada', age: 36 }), ['name', 'age'], 'getKeys({ name, age })');
_eq(getKeys({ b: 1, a: 2, c: 3 }), ['b', 'a', 'c'], 'getKeys({ b, a, c })');`),
      test('An empty object has no keys', js`_eq(getKeys({}), [], 'getKeys({})');`),
    ],
    hints: ['`for (const key in obj)` visits each property name.', '`Object.keys(obj)` gives the same array in one call.'],
  }),
  q({
    n: 30, title: 'Count the properties', slug: 'count-properties', topic: 'objects', minutes: 5,
    summary: 'Find how many properties an object has.',
    question: 'Write a function that counts how many properties an object has.',
    details: ['Write `countProperties(obj)`', 'Objects have no `.length`: count the keys'],
    example: js`console.log(countProperties({ a: 1, b: 2, c: 3 }));  // 3`,
    starter: js`function countProperties(obj) {
  // Objects have no .length
  return obj.length;
}

console.log(countProperties({ a: 1, b: 2, c: 3 }));`,
    solution: js`function countProperties(obj) {
  return Object.keys(obj).length;
}

console.log(countProperties({ a: 1, b: 2, c: 3 }));`,
    tests: [
      test('Counts properties', js`_fn(typeof countProperties, 'countProperties');
_eq(countProperties({ a: 1, b: 2, c: 3 }), 3, 'countProperties({ a, b, c })');
_eq(countProperties({ only: undefined }), 1, 'a property set to undefined still counts');`),
      test('An empty object has 0', js`_eq(countProperties({}), 0, 'countProperties({})');`),
    ],
    hints: ['`Object.keys(obj)` is an array, and arrays do have a `.length`.'],
  }),
  q({
    n: 31, title: 'Does the property exist?', slug: 'has-property', topic: 'objects', minutes: 5,
    summary: 'Tell "missing" apart from "set to a falsy value".',
    question: 'Write a function that checks whether an object has a given property.',
    details: [
      'Write `hasProperty(obj, key)` that returns `true` or `false`',
      'A property whose value is `undefined`, `null`, `0` or `""` still exists',
      'Only the object\'s **own** properties count: a plain object doesn\'t "have" `toString`, even though it can use it',
    ],
    example: js`console.log(hasProperty({ age: 0 }, 'age'));    // true
console.log(hasProperty({}, 'toString'));       // false`,
    starter: js`function hasProperty(obj, key) {
  // Careful: obj[key] can exist and still be 0 or undefined
  return Boolean(obj[key]);
}

console.log(hasProperty({ age: 0 }, 'age'));`,
    solution: js`function hasProperty(obj, key) {
  return Object.hasOwn(obj, key);
}

console.log(hasProperty({ age: 0 }, 'age'));`,
    tests: [
      test('Finds properties with falsy values', js`_fn(typeof hasProperty, 'hasProperty');
_eq(hasProperty({ age: 0 }, 'age'), true, 'hasProperty({ age: 0 }, "age")');
_eq(hasProperty({ note: '' }, 'note'), true, 'hasProperty({ note: "" }, "note")');
_eq(hasProperty({ x: undefined }, 'x'), true, 'hasProperty({ x: undefined }, "x")');
_eq(hasProperty({ y: null }, 'y'), true, 'hasProperty({ y: null }, "y")');`),
      test('Missing and inherited properties', js`_eq(hasProperty({ a: 1 }, 'b'), false, 'hasProperty({ a: 1 }, "b")');
_eq(hasProperty({}, 'toString'), false, 'hasProperty({}, "toString") (inherited, not its own)');`),
    ],
    hints: ['`obj[key]` is `undefined` for a missing property **and** for one set to `undefined`, so it can\'t tell them apart.', '`Object.hasOwn(obj, key)` checks own properties only; `key in obj` also counts inherited ones.'],
  }),
  q({
    n: 32, title: 'Copy an object', slug: 'copy-object', topic: 'objects', minutes: 5,
    summary: 'Make a new object with the same properties.',
    question: 'Write a function that copies an object without changing the original.',
    details: ['Write `copyObject(obj)` that returns a new object with the same keys and values', 'Changing or adding a property on the copy must not change the original'],
    example: js`const user = { name: 'Ada' };
const copy = copyObject(user);
copy.name = 'Grace';
console.log(user.name);  // "Ada"`,
    starter: js`function copyObject(obj) {
  // Return a new object with the same properties
  return obj;
}

const user = { name: 'Ada' };
const copy = copyObject(user);
copy.name = 'Grace';
console.log(user.name, copy.name);`,
    solution: js`function copyObject(obj) {
  return { ...obj };
}

const user = { name: 'Ada' };
const copy = copyObject(user);
copy.name = 'Grace';
console.log(user.name, copy.name);`,
    tests: [
      test('The copy has the same properties', js`_fn(typeof copyObject, 'copyObject');
_eq(copyObject({ a: 1, b: 'two' }), { a: 1, b: 'two' }, 'copyObject({ a: 1, b: "two" })');
_eq(copyObject({}), {}, 'copyObject({})');`),
      test('Changing the copy leaves the original alone', js`const original = { name: 'Ada', age: 36 };
const copy = copyObject(original);
assert(copy !== original, 'copyObject returned the same object; make a new one');
copy.name = 'Grace';
copy.city = 'London';
_eq(original, { name: 'Ada', age: 36 }, 'the original after changing the copy');`),
    ],
    hints: ['The spread syntax `{ ...obj }` (or `Object.assign({}, obj)`) creates a new object.', 'This is a **shallow** copy: nested objects are still shared. Deep copies come in Medium.'],
  }),
  q({
    n: 33, title: 'Merge two objects', slug: 'merge-objects', topic: 'objects', minutes: 5,
    summary: 'Combine objects; later values win.',
    question: 'Write a function that combines two objects, with values from the second object taking precedence.',
    details: ['Write `mergeObjects(first, second)` that returns a new object', 'When both have a key, use the value from `second`', 'Neither input changes'],
    example: js`console.log(mergeObjects({ a: 1, b: 2 }, { b: 3, c: 4 }));  // { a: 1, b: 3, c: 4 }`,
    starter: js`function mergeObjects(first, second) {
  // Return a new object; second wins
  return first;
}

console.log(mergeObjects({ a: 1, b: 2 }, { b: 3, c: 4 }));`,
    solution: js`function mergeObjects(first, second) {
  return { ...first, ...second };
}

console.log(mergeObjects({ a: 1, b: 2 }, { b: 3, c: 4 }));`,
    tests: [
      test('Second object wins', js`_fn(typeof mergeObjects, 'mergeObjects');
_eq(mergeObjects({ a: 1, b: 2 }, { b: 3, c: 4 }), { a: 1, b: 3, c: 4 }, 'mergeObjects');
_eq(mergeObjects({ theme: 'light' }, {}), { theme: 'light' }, 'merging an empty object');`),
      test('Neither input changes', js`const a = { x: 1 }, b = { x: 2, y: 3 };
const out = mergeObjects(a, b);
_eq(a, { x: 1 }, 'first after merging');
_eq(b, { x: 2, y: 3 }, 'second after merging');
assert(out !== a && out !== b, 'Return a new object');`),
    ],
    hints: ['With spread, properties written later replace earlier ones: `{ ...first, ...second }`.'],
  }),
  q({
    n: 34, title: 'Key-value pairs as text', slug: 'pairs-as-text', topic: 'objects', minutes: 5,
    summary: 'Turn an object into readable lines.',
    question: 'Write a function that converts an object\'s key-value pairs into an array of strings such as "name: Daniel".',
    details: ['Write `describePairs(obj)` that returns an array of strings `"key: value"`', 'Keep the object\'s order'],
    example: js`console.log(describePairs({ name: 'Daniel', city: 'Austin' }));
// ["name: Daniel", "city: Austin"]`,
    starter: js`function describePairs(obj) {
  // One "key: value" string per property
  return [];
}

console.log(describePairs({ name: 'Daniel', city: 'Austin' }));`,
    solution: js`function describePairs(obj) {
  const lines = [];
  for (const [key, value] of Object.entries(obj)) {
    lines.push(\`\${key}: \${value}\`);
  }
  return lines;
}

console.log(describePairs({ name: 'Daniel', city: 'Austin' }));`,
    tests: [
      test('One string per pair', js`_fn(typeof describePairs, 'describePairs');
_eq(describePairs({ name: 'Daniel', city: 'Austin' }), ['name: Daniel', 'city: Austin'], 'describePairs');
_eq(describePairs({ age: 30, admin: false }), ['age: 30', 'admin: false'], 'numbers and booleans');`),
      test('An empty object gives an empty array', js`_eq(describePairs({}), [], 'describePairs({})');`),
    ],
    hints: ['`Object.entries(obj)` gives `[key, value]` pairs.', 'A template literal builds the text: `\\`${key}: ${value}\\``.'],
  }),
  q({
    n: 35, title: 'Pick one property from each', slug: 'pluck', topic: 'objects', minutes: 5,
    summary: 'Turn an array of objects into an array of one field.',
    question: 'Write a function that converts an array of objects into an array containing one selected property from each object.',
    details: ['Write `pluck(records, key)`', 'Objects without that property give `undefined` in its place'],
    example: js`const users = [{ name: 'Ada', age: 36 }, { name: 'Linus', age: 54 }];
console.log(pluck(users, 'name'));  // ["Ada", "Linus"]`,
    starter: js`function pluck(records, key) {
  // One value per record
  return [];
}

console.log(pluck([{ name: 'Ada' }, { name: 'Linus' }], 'name'));`,
    solution: js`function pluck(records, key) {
  return records.map(record => record[key]);
}

console.log(pluck([{ name: 'Ada' }, { name: 'Linus' }], 'name'));`,
    tests: [
      test('Picks the property', js`_fn(typeof pluck, 'pluck');
const users = [{ name: 'Ada', age: 36 }, { name: 'Linus', age: 54 }];
_eq(pluck(users, 'name'), ['Ada', 'Linus'], 'pluck(users, "name")');
_eq(pluck(users, 'age'), [36, 54], 'pluck(users, "age")');`),
      test('Missing properties and empty input', js`_eq(pluck([{ a: 1 }, {}], 'a'), [1, undefined], 'pluck([{ a: 1 }, {}], "a")');
_eq(pluck([], 'a'), [], 'pluck([], "a")');`),
    ],
    hints: ['Use square brackets for a property whose name is in a variable: `record[key]`.', '`records.map(…)` builds the new array.'],
  }),
  q({
    n: 36, title: 'Greeting', slug: 'greeting', topic: 'functions', minutes: 5,
    summary: 'Build a message with a template literal.',
    question: 'Write a function that returns a greeting using a person\'s name.',
    details: ['Write `greet(name)` that returns `"Hello, <name>!"`', 'Remove spaces around the name first: `greet("  Ana ")` → `"Hello, Ana!"`'],
    example: js`console.log(greet('Ada'));  // "Hello, Ada!"`,
    starter: js`function greet(name) {
  // Return "Hello, <name>!"
}

console.log(greet('Ada'));`,
    solution: js`function greet(name) {
  return \`Hello, \${name.trim()}!\`;
}

console.log(greet('Ada'));`,
    tests: [
      test('Greets by name', js`_fn(typeof greet, 'greet');
_eq(greet('Ada'), 'Hello, Ada!', 'greet("Ada")');
_eq(greet('Grace Hopper'), 'Hello, Grace Hopper!', 'greet("Grace Hopper")');`),
      test('Removes surrounding spaces', js`_eq(greet('  Ana '), 'Hello, Ana!', 'greet("  Ana ")');`),
    ],
    hints: ['Template literals use backticks and `${…}`: `\\`Hello, ${name}!\\``.', '`name.trim()` removes spaces at both ends.'],
  }),
  q({
    n: 37, title: 'Default parameter', slug: 'default-parameter', topic: 'functions', minutes: 5,
    summary: 'Give a parameter a value to use when it is left out.',
    question: 'Write a function that uses a default parameter when no argument is provided.',
    details: ['Write `orderCoffee(size = "medium")` that returns `"One <size> coffee, please."`', '`orderCoffee()` uses the default; `orderCoffee("large")` uses the argument', 'Passing `undefined` also uses the default'],
    example: js`console.log(orderCoffee());         // "One medium coffee, please."
console.log(orderCoffee('large'));  // "One large coffee, please."`,
    starter: js`function orderCoffee(size) {
  // Give size a default value of "medium"
  return \`One \${size} coffee, please.\`;
}

console.log(orderCoffee());`,
    solution: js`function orderCoffee(size = 'medium') {
  return \`One \${size} coffee, please.\`;
}

console.log(orderCoffee());`,
    tests: [
      test('Uses the default when no size is given', js`_fn(typeof orderCoffee, 'orderCoffee');
_eq(orderCoffee(), 'One medium coffee, please.', 'orderCoffee()');
_eq(orderCoffee(undefined), 'One medium coffee, please.', 'orderCoffee(undefined)');`),
      test('Uses the argument when given', js`_eq(orderCoffee('large'), 'One large coffee, please.', 'orderCoffee("large")');
_eq(orderCoffee('small'), 'One small coffee, please.', 'orderCoffee("small")');`),
    ],
    hints: ['Write the default right in the parameter list: `function orderCoffee(size = \'medium\')`.'],
  }),
  q({
    n: 38, title: 'Any number of arguments', slug: 'rest-parameters', topic: 'functions', minutes: 5,
    summary: 'Collect all arguments into an array with a rest parameter.',
    question: 'Write a function that accepts any number of numeric arguments and returns their sum.',
    details: ['Write `addAll(...numbers)`', 'With no arguments it returns 0', 'Add them with a loop, without `reduce()`'],
    example: js`console.log(addAll(1, 2, 3));  // 6
console.log(addAll());         // 0`,
    starter: js`function addAll() {
  // Use a rest parameter to collect the numbers
  return 0;
}

console.log(addAll(1, 2, 3));`,
    solution: js`function addAll(...numbers) {
  let sum = 0;
  for (const n of numbers) {
    sum += n;
  }
  return sum;
}

console.log(addAll(1, 2, 3));`,
    tests: [
      test('Adds every argument', js`_fn(typeof addAll, 'addAll');
_forbid(['reduce'], () => {
  _eq(addAll(1, 2, 3), 6, 'addAll(1, 2, 3)');
  _eq(addAll(10), 10, 'addAll(10)');
  _eq(addAll(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), 55, 'ten arguments');
});`),
      test('No arguments gives 0', js`_forbid(['reduce'], () => _eq(addAll(), 0, 'addAll()'));`),
    ],
    hints: ['`...numbers` in the parameter list gathers every argument into an array called `numbers`.'],
  }),
  q({
    n: 39, title: 'A book object', slug: 'book-object', topic: 'objects',
    summary: 'Give an object a method that reads its own properties with `this`.',
    question: 'Create an object representing a book with a method that returns a sentence describing it.',
    details: [
      'Create `const book` with the properties `title`, `author` and `year` (choose any book)',
      'Add a method `describe()` that returns `"<title> by <author>, published in <year>."`',
      'Read the values with `this`, so the sentence stays correct if a property changes',
    ],
    example: js`console.log(book.describe());
// "Things Fall Apart by Chinua Achebe, published in 1958."`,
    starter: js`const book = {
  // title, author, year and a describe() method
};

console.log(book.describe());`,
    solution: js`const book = {
  title: 'Things Fall Apart',
  author: 'Chinua Achebe',
  year: 1958,
  describe() {
    return \`\${this.title} by \${this.author}, published in \${this.year}.\`;
  },
};

console.log(book.describe());`,
    tests: [
      test('The book has a title, author and year', js`assert(typeof book === 'object' && book !== null, 'Create an object called book');
assert(typeof book.title === 'string' && book.title.length > 0, 'book.title should be text');
assert(typeof book.author === 'string' && book.author.length > 0, 'book.author should be text');
assert(typeof book.year === 'number', 'book.year should be a number');`),
      test('describe() returns the sentence', js`_fn(typeof book.describe, 'book.describe');
_eq(book.describe(), book.title + ' by ' + book.author + ', published in ' + book.year + '.', 'book.describe()');`),
      test('describe() uses this', js`const saved = { title: book.title, author: book.author, year: book.year };
try {
  book.title = 'Dune'; book.author = 'Frank Herbert'; book.year = 1965;
  _eq(book.describe(), 'Dune by Frank Herbert, published in 1965.', 'describe() after changing the properties');
} finally { Object.assign(book, saved); }`),
    ],
    hints: ['Inside a method, `this` is the object the method was called on.', 'Use the shorthand `describe() { … }`; an arrow function would not get its own `this`.'],
  }),
  q({
    n: 40, title: 'A counter object', slug: 'counter-object', topic: 'objects',
    summary: 'Make objects with methods that change and read their own state.',
    question: 'Create a Counter object with methods to increment, decrement, and read its value.',
    details: [
      'Write `createCounter(start = 0)` that returns a counter object',
      'It has `increment()` (adds 1), `decrement()` (subtracts 1) and `getValue()` (returns the current value)',
      'Each counter is independent: changing one doesn\'t change another',
    ],
    example: js`const counter = createCounter();
counter.increment();
counter.increment();
counter.decrement();
console.log(counter.getValue());  // 1`,
    starter: js`function createCounter(start = 0) {
  // Return an object with increment, decrement and getValue
  return {};
}

const counter = createCounter();
counter.increment();
console.log(counter.getValue());`,
    solution: js`function createCounter(start = 0) {
  return {
    value: start,
    increment() {
      this.value++;
    },
    decrement() {
      this.value--;
    },
    getValue() {
      return this.value;
    },
  };
}

const counter = createCounter();
counter.increment();
console.log(counter.getValue());`,
    tests: [
      test('Counts up and down', js`_fn(typeof createCounter, 'createCounter');
const c = createCounter();
_fn(typeof c.increment, 'increment'); _fn(typeof c.decrement, 'decrement'); _fn(typeof c.getValue, 'getValue');
_eq(c.getValue(), 0, 'a new counter');
c.increment(); c.increment(); c.decrement();
_eq(c.getValue(), 1, 'after increment, increment, decrement');
c.decrement(); c.decrement();
_eq(c.getValue(), -1, 'it can go below zero');`),
      test('Can start from a given value', js`const c = createCounter(10);
c.increment();
_eq(c.getValue(), 11, 'createCounter(10) after one increment');`),
      test('Counters are independent', js`const a = createCounter(), b = createCounter();
a.increment(); a.increment();
_eq(a.getValue(), 2, 'counter a');
_eq(b.getValue(), 0, 'counter b (it should not change)');`),
    ],
    hints: ['Return a new object literal from the function: each call makes a fresh counter.', 'Inside the methods, `this.value` is the counter\'s own number.'],
  }),
  q({
    n: 41, title: 'Safely read a nested value', slug: 'safe-get', topic: 'objects',
    summary: 'Follow a path through nested objects without crashing.',
    question: 'Write a function that safely reads a nested property and returns a fallback value if it is missing.',
    details: [
      'Write `safeGet(obj, path, fallback)`, where `path` is an array of keys, e.g. `["address", "city"]`',
      'Return `fallback` if any step is missing, `null` or `undefined`',
      'A real value of `0`, `""` or `false` is returned as it is (not replaced by the fallback)',
    ],
    example: js`const user = { address: { city: 'Lagos' } };
console.log(safeGet(user, ['address', 'city'], 'Unknown'));  // "Lagos"
console.log(safeGet(user, ['job', 'title'], 'Unknown'));     // "Unknown"`,
    starter: js`function safeGet(obj, path, fallback) {
  // Follow each key in path; return fallback if something is missing
}

const user = { address: { city: 'Lagos' } };
console.log(safeGet(user, ['address', 'city'], 'Unknown'));`,
    solution: js`function safeGet(obj, path, fallback) {
  let current = obj;
  for (const key of path) {
    if (current === null || current === undefined) {
      return fallback;
    }
    current = current[key];
  }
  return current ?? fallback;
}

const user = { address: { city: 'Lagos' } };
console.log(safeGet(user, ['address', 'city'], 'Unknown'));`,
    tests: [
      test('Reads nested values', js`_fn(typeof safeGet, 'safeGet');
const user = { name: 'Ada', address: { city: 'Lagos', geo: { lat: 6.5 } } };
_eq(safeGet(user, ['address', 'city'], 'Unknown'), 'Lagos', 'address.city');
_eq(safeGet(user, ['address', 'geo', 'lat'], 0), 6.5, 'address.geo.lat');
_eq(safeGet(user, ['name'], '?'), 'Ada', 'name');`),
      test('Missing steps return the fallback', js`const user = { address: null };
_eq(safeGet(user, ['address', 'city'], 'Unknown'), 'Unknown', 'address is null');
_eq(safeGet(user, ['job', 'title'], 'Unknown'), 'Unknown', 'job is missing');
_eq(safeGet(null, ['a'], 'none'), 'none', 'the object itself is null');`),
      test('0, "" and false are real values', js`const data = { count: 0, label: '', on: false };
_eq(safeGet(data, ['count'], 99), 0, 'count is 0');
_eq(safeGet(data, ['label'], 'x'), '', 'label is ""');
_eq(safeGet(data, ['on'], true), false, 'on is false');`),
    ],
    hints: ['Walk the path one key at a time, stopping as soon as the current value is `null` or `undefined`.', '`a ?? b` returns `b` only when `a` is `null` or `undefined`; `a || b` would also replace `0` and `""`.'],
  }),
  q({
    n: 42, title: 'Seconds to minutes', slug: 'seconds-to-minutes', topic: 'numbers', minutes: 5,
    summary: 'Use whole-number division and the remainder.',
    question: 'Write a function that converts a number of seconds into minutes and remaining seconds.',
    details: ['Write `splitSeconds(total)` that returns an object `{ minutes, seconds }`'],
    example: js`console.log(splitSeconds(125));  // { minutes: 2, seconds: 5 }`,
    starter: js`function splitSeconds(total) {
  // Return { minutes, seconds }
}

console.log(splitSeconds(125));`,
    solution: js`function splitSeconds(total) {
  return { minutes: Math.floor(total / 60), seconds: total % 60 };
}

console.log(splitSeconds(125));`,
    tests: [
      test('Splits into minutes and seconds', js`_fn(typeof splitSeconds, 'splitSeconds');
_eq(splitSeconds(125), { minutes: 2, seconds: 5 }, 'splitSeconds(125)');
_eq(splitSeconds(3600), { minutes: 60, seconds: 0 }, 'splitSeconds(3600)');`),
      test('Under a minute', js`_eq(splitSeconds(59), { minutes: 0, seconds: 59 }, 'splitSeconds(59)');
_eq(splitSeconds(0), { minutes: 0, seconds: 0 }, 'splitSeconds(0)');`),
    ],
    hints: ['`Math.floor(total / 60)` gives the whole minutes; `total % 60` gives what is left over.'],
  }),
  q({
    n: 43, title: 'Format minutes as hours', slug: 'format-minutes', topic: 'strings', minutes: 5,
    summary: 'Turn a number of minutes into readable text.',
    question: 'Write a function that formats a number of minutes as hours and remaining minutes.',
    details: ['Write `formatMinutes(total)` that returns text like `"2h 5m"`', 'Under an hour, still show the hours: `"0h 45m"`'],
    example: js`console.log(formatMinutes(125));  // "2h 5m"`,
    starter: js`function formatMinutes(total) {
  // Return text like "2h 5m"
  return '';
}

console.log(formatMinutes(125));`,
    solution: js`function formatMinutes(total) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return \`\${hours}h \${minutes}m\`;
}

console.log(formatMinutes(125));`,
    tests: [
      test('Hours and minutes', js`_fn(typeof formatMinutes, 'formatMinutes');
_eq(formatMinutes(125), '2h 5m', 'formatMinutes(125)');
_eq(formatMinutes(60), '1h 0m', 'formatMinutes(60)');
_eq(formatMinutes(600), '10h 0m', 'formatMinutes(600)');`),
      test('Under an hour', js`_eq(formatMinutes(45), '0h 45m', 'formatMinutes(45)');
_eq(formatMinutes(0), '0h 0m', 'formatMinutes(0)');`),
    ],
    hints: ['Same maths as the last question, then build the text with a template literal.'],
  }),
  q({
    n: 44, title: 'Letter grade', slug: 'letter-grade', topic: 'conditions',
    summary: 'Choose between several outcomes with if / else if.',
    question: 'Write a function that converts a score from 0 to 100 into a letter grade.',
    details: ['Write `letterGrade(score)`: 90 and above is `"A"`, 80–89 `"B"`, 70–79 `"C"`, 60–69 `"D"`, below 60 `"F"`', 'Throw an error for a score below 0 or above 100'],
    example: js`console.log(letterGrade(85));  // "B"`,
    starter: js`function letterGrade(score) {
  // A: 90+, B: 80+, C: 70+, D: 60+, otherwise F
  return '';
}

console.log(letterGrade(85));`,
    solution: js`function letterGrade(score) {
  if (score < 0 || score > 100) {
    throw new RangeError('Score must be between 0 and 100');
  }
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

console.log(letterGrade(85));`,
    tests: [
      test('Each grade', js`_fn(typeof letterGrade, 'letterGrade');
const cases = [[95, 'A'], [85, 'B'], [75, 'C'], [65, 'D'], [30, 'F']];
for (const [s, g] of cases) _eq(letterGrade(s), g, 'letterGrade(' + s + ')');`),
      test('Boundaries', js`const cases = [[100, 'A'], [90, 'A'], [89, 'B'], [80, 'B'], [79.5, 'C'], [60, 'D'], [59, 'F'], [0, 'F']];
for (const [s, g] of cases) _eq(letterGrade(s), g, 'letterGrade(' + s + ')');`),
      test('Scores outside 0–100 throw', js`_throws(() => letterGrade(101), 'letterGrade(101)');
_throws(() => letterGrade(-1), 'letterGrade(-1)');`),
    ],
    hints: ['Check from the highest grade down; the first condition that is true wins.', 'Validate the score before anything else.'],
  }),
  q({
    n: 45, title: 'Leap year', slug: 'leap-year', topic: 'conditions', minutes: 5,
    summary: 'Combine conditions with && and ||.',
    question: 'Write a function that returns true if a year is a leap year.',
    details: ['Write `isLeapYear(year)`', 'A year is a leap year if it divides by 4, except years that divide by 100, which are leap years only if they also divide by 400'],
    example: js`console.log(isLeapYear(2024));  // true
console.log(isLeapYear(1900));  // false`,
    starter: js`function isLeapYear(year) {
  // Divisible by 4, but not by 100 unless also by 400
  return false;
}

console.log(isLeapYear(2024));`,
    solution: js`function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

console.log(isLeapYear(2024));`,
    tests: [
      test('Ordinary years', js`_fn(typeof isLeapYear, 'isLeapYear');
_eq(isLeapYear(2024), true, 'isLeapYear(2024)');
_eq(isLeapYear(2023), false, 'isLeapYear(2023)');`),
      test('Century years', js`_eq(isLeapYear(1900), false, 'isLeapYear(1900)');
_eq(isLeapYear(2000), true, 'isLeapYear(2000)');
_eq(isLeapYear(2100), false, 'isLeapYear(2100)');`),
    ],
    hints: ['Write the rule as one expression: `(divisible by 4 and not by 100) or divisible by 400`.'],
  }),
  q({
    n: 46, title: 'Total cost', slug: 'total-cost', topic: 'numbers', minutes: 5,
    summary: 'Add prices and round money correctly.',
    question: 'Write a function that calculates the total cost of items from an array of prices.',
    details: ['Write `totalCost(prices)`', 'Return a number rounded to 2 decimal places (`0.1 + 0.2` should give `0.3`, not `0.30000000000000004`)', 'An empty array costs 0'],
    example: js`console.log(totalCost([19.99, 5.01, 0.5]));  // 25.5`,
    starter: js`function totalCost(prices) {
  // Add the prices and round to 2 decimal places
  return 0;
}

console.log(totalCost([19.99, 5.01, 0.5]));`,
    solution: js`function totalCost(prices) {
  let total = 0;
  for (const price of prices) {
    total += price;
  }
  return Math.round(total * 100) / 100;
}

console.log(totalCost([19.99, 5.01, 0.5]));`,
    tests: [
      test('Adds the prices', js`_fn(typeof totalCost, 'totalCost');
_eq(totalCost([19.99, 5.01, 0.5]), 25.5, 'totalCost([19.99, 5.01, 0.5])');
_eq(totalCost([3, 4]), 7, 'totalCost([3, 4])');`),
      test('Rounds to cents', js`_eq(totalCost([0.1, 0.2]), 0.3, 'totalCost([0.1, 0.2])');
_eq(totalCost([1.005, 2.001]), 3.01, 'totalCost([1.005, 2.001])');`),
      test('An empty array costs 0', js`_eq(totalCost([]), 0, 'totalCost([])');`),
    ],
    hints: ['Computers store decimals approximately, so `0.1 + 0.2` is slightly off.', '`Math.round(total * 100) / 100` rounds to two decimal places and keeps a number.'],
  }),
  q({
    n: 47, title: 'Double every number', slug: 'double-numbers', topic: 'arrays', minutes: 5,
    summary: 'Transform every item into a new array.',
    question: 'Write a function that returns a new array with every number doubled.',
    details: ['Write `doubled(numbers)`', 'Return a new array; the original stays unchanged'],
    example: js`console.log(doubled([1, 2, 3]));  // [2, 4, 6]`,
    starter: js`function doubled(numbers) {
  // Return a new array with each number × 2
  return numbers;
}

console.log(doubled([1, 2, 3]));`,
    solution: js`function doubled(numbers) {
  return numbers.map(n => n * 2);
}

console.log(doubled([1, 2, 3]));`,
    tests: [
      test('Doubles every number', js`_fn(typeof doubled, 'doubled');
_eq(doubled([1, 2, 3]), [2, 4, 6], 'doubled([1, 2, 3])');
_eq(doubled([-1, 0, 2.5]), [-2, 0, 5], 'doubled([-1, 0, 2.5])');
_eq(doubled([]), [], 'doubled([])');`),
      test('The original is unchanged', js`const input = [1, 2];
const out = doubled(input);
_eq(input, [1, 2], 'the array you were given');
assert(out !== input, 'Return a new array');`),
    ],
    hints: ['`numbers.map(n => n * 2)` calls the arrow function on each item and collects the results.'],
  }),
  p({
    n: 48, title: 'Change a button\'s text', slug: 'button-text', topic: 'events', minutes: 10,
    summary: 'Listen for clicks and update the page.',
    question: 'Write a function that changes a button\'s text when it is clicked.',
    details: [
      'Write `setupFollowButton(button)`: it receives a `<button>` that says `Follow`',
      'Clicking it changes the text to `Following`; clicking again changes it back to `Follow`',
      'Use `addEventListener(\'click\', …)` and `textContent`',
    ],
    body: `<button type="button" class="follow">Follow</button>`,
    starter: js`function setupFollowButton(button) {
  // Toggle the text between "Follow" and "Following" on each click
}

setupFollowButton(document.querySelector('.follow'));`,
    solution: js`function setupFollowButton(button) {
  button.addEventListener('click', () => {
    button.textContent = button.textContent === 'Follow' ? 'Following' : 'Follow';
  });
}

setupFollowButton(document.querySelector('.follow'));`,
    tests: [
      domTest('A click changes the text to Following', js`_fn(typeof setupFollowButton, 'setupFollowButton');
const box = _mount('<button type="button" class="follow">Follow</button>');
try {
  const button = box.querySelector('button');
  setupFollowButton(button);
  _eq(_text(button), 'Follow', 'before clicking');
  _click(button);
  _eq(_text(button), 'Following', 'after one click');
} finally { box.remove(); }`),
      domTest('A second click changes it back', js`const box = _mount('<button type="button" class="follow">Follow</button>');
try {
  const button = box.querySelector('button');
  setupFollowButton(button);
  _click(button); _click(button);
  _eq(_text(button), 'Follow', 'after two clicks');
  _click(button);
  _eq(_text(button), 'Following', 'after three clicks');
} finally { box.remove(); }`),
    ],
    hints: ['`button.addEventListener(\'click\', () => { … })` runs your code on every click.', 'Read the current `button.textContent` to decide what to show next.'],
  }),
  p({
    n: 49, title: 'Show what was typed', slug: 'show-input', topic: 'forms', minutes: 10,
    summary: 'Handle a form submit and show the input safely.',
    question: 'Write a function that displays the value typed into an input field when a form is submitted.',
    details: [
      'Write `setupEchoForm(form)`: the form contains an `<input name="message">` and a `<p class="result">`',
      'On submit, show `You typed: <value>` in the paragraph, and stop the page from reloading (`event.preventDefault()`)',
      'Set `textContent`, not `innerHTML`, so typed HTML shows as plain text',
    ],
    body: `<form class="echo">
  <input name="message" placeholder="Type something">
  <button type="submit">Show</button>
  <p class="result"></p>
</form>`,
    starter: js`function setupEchoForm(form) {
  // On submit: prevent the reload and show the typed value
}

setupEchoForm(document.querySelector('.echo'));`,
    solution: js`function setupEchoForm(form) {
  const input = form.querySelector('input[name="message"]');
  const result = form.querySelector('.result');
  form.addEventListener('submit', event => {
    event.preventDefault();
    result.textContent = \`You typed: \${input.value}\`;
  });
}

setupEchoForm(document.querySelector('.echo'));`,
    tests: [
      domTest('Submitting shows the typed value', js`_fn(typeof setupEchoForm, 'setupEchoForm');
const box = _mount('<form class="echo"><input name="message"><button type="submit">Show</button><p class="result"></p></form>');
try {
  const form = box.querySelector('form');
  setupEchoForm(form);
  _type(form.querySelector('input'), 'Hello there');
  _submit(form);
  _eq(_text(form.querySelector('.result')), 'You typed: Hello there', 'the result paragraph');
  _type(form.querySelector('input'), 'Again');
  _submit(form);
  _eq(_text(form.querySelector('.result')), 'You typed: Again', 'after a second submit');
} finally { box.remove(); }`),
      domTest('Typed HTML is shown as text', js`const box = _mount('<form class="echo"><input name="message"><button type="submit">Show</button><p class="result"></p></form>');
try {
  const form = box.querySelector('form');
  setupEchoForm(form);
  _type(form.querySelector('input'), '<b>bold</b>');
  _submit(form);
  const result = form.querySelector('.result');
  assert(!result.querySelector('b'), 'The typed <b> became a real element: use textContent, not innerHTML');
  _eq(_text(result), 'You typed: <b>bold</b>', 'the result paragraph');
} finally { box.remove(); }`),
    ],
    hints: ['Listen for `submit` on the form (not `click` on the button), so pressing Enter works too.', 'Read the field with `input.value`; write with `result.textContent = …`.'],
  }),
  p({
    n: 50, title: 'Add items to a list', slug: 'add-list-item', topic: 'dom', minutes: 15,
    summary: 'Create elements and add them to the page.',
    question: 'Write a function that adds a new list item to a page when a button is clicked.',
    details: [
      'Write `setupList(root)`: `root` contains an `<input>`, a `<button class="add">` and a `<ul>`',
      'Clicking the button adds an `<li>` with the input\'s text to the end of the list, then clears the input',
      'Ignore empty input (only spaces counts as empty), and trim the text',
    ],
    body: `<div class="list-app">
  <input placeholder="New item">
  <button type="button" class="add">Add</button>
  <ul></ul>
</div>`,
    starter: js`function setupList(root) {
  // On click: create an <li> with the input's text and append it to the <ul>
}

setupList(document.querySelector('.list-app'));`,
    solution: js`function setupList(root) {
  const input = root.querySelector('input');
  const list = root.querySelector('ul');
  root.querySelector('.add').addEventListener('click', () => {
    const text = input.value.trim();
    if (text === '') {
      return;
    }
    const item = document.createElement('li');
    item.textContent = text;
    list.append(item);
    input.value = '';
  });
}

setupList(document.querySelector('.list-app'));`,
    tests: [
      domTest('Adds items in order', js`_fn(typeof setupList, 'setupList');
const box = _mount('<div class="list-app"><input><button type="button" class="add">Add</button><ul></ul></div>');
try {
  setupList(box.querySelector('.list-app'));
  const input = box.querySelector('input');
  _type(input, 'Milk'); _click(box.querySelector('.add'), 'The Add button');
  _type(input, 'Bread'); _click(box.querySelector('.add'));
  _eq([...box.querySelectorAll('li')].map(li => _text(li)), ['Milk', 'Bread'], 'the list items');
} finally { box.remove(); }`),
      domTest('Clears the input and trims the text', js`const box = _mount('<div class="list-app"><input><button type="button" class="add">Add</button><ul></ul></div>');
try {
  setupList(box.querySelector('.list-app'));
  const input = box.querySelector('input');
  _type(input, '  Eggs  '); _click(box.querySelector('.add'));
  _eq(box.querySelector('li') && box.querySelector('li').textContent, 'Eggs', 'the new item text');
  _eq(input.value, '', 'the input after adding');
} finally { box.remove(); }`),
      domTest('Ignores empty input', js`const box = _mount('<div class="list-app"><input><button type="button" class="add">Add</button><ul></ul></div>');
try {
  setupList(box.querySelector('.list-app'));
  _type(box.querySelector('input'), '   '); _click(box.querySelector('.add'));
  _eq(box.querySelectorAll('li').length, 0, 'items after adding only spaces');
} finally { box.remove(); }`),
    ],
    hints: ['`document.createElement(\'li\')` makes a new element; `list.append(item)` puts it on the page.', 'Set `item.textContent` (not `innerHTML`) so typed text can\'t inject HTML.'],
  }),
];
