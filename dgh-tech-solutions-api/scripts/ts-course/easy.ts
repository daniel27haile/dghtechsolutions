/** TypeScript Easy level, questions 1–25: type annotations, functions, arrays, strings, object types, tuples and unions. */
import { js, question, test } from './build';
import type { TsSpec } from './build';

const q = (s: TsSpec) => question('Beginner', s);

export const easyQuestions = [
  q({
    n: 1, title: 'Typed variables', slug: 'typed-variables', topic: 'types', minutes: 5,
    summary: 'Describe a student with a string, a number and a boolean.',
    question: 'Declare variables for a student\'s name, age, and enrollment status using appropriate TypeScript types.',
    details: [
      'Declare `studentName` (text), `studentAge` (a whole number) and `isEnrolled` (yes or no)',
      'Give each one a **type annotation**: `const studentName: string = …`',
      'Use any student you like: the name must not be empty and the age must be a whole number above 0',
    ],
    example: js`const city: string = 'Addis Ababa';
let population: number = 5_000_000;
let isCapital: boolean = true;`,
    starter: js`// Give each variable a type annotation and a value for one student
const studentName = '';
const studentAge = 0;
const isEnrolled = false;

console.log(studentName, studentAge, isEnrolled);`,
    solution: js`const studentName: string = 'Ada Lovelace';
let studentAge: number = 20;
let isEnrolled: boolean = true;

console.log(studentName, studentAge, isEnrolled);`,
    checks: js`type _checks = [
  Expect<Equal<typeof studentName, string>>,  // studentName: string
  Expect<Equal<typeof studentAge, number>>,   // studentAge: number
];`,
    tests: [
      test('studentName is a non-empty string', js`assert(typeof studentName === 'string', 'studentName should be a string');
assert(studentName.trim() !== '', 'studentName should not be empty');`),
      test('studentAge is a whole number above 0', js`assert(typeof studentAge === 'number', 'studentAge should be a number');
assert(Number.isInteger(studentAge) && studentAge > 0, 'studentAge should be a whole number above 0, got ' + studentAge);`),
      test('isEnrolled is a boolean', js`assert(typeof isEnrolled === 'boolean', 'isEnrolled should be true or false');`),
    ],
    hints: [
      'The annotation goes between the name and the `=`: `let studentAge: number = 20;`.',
      'Without an annotation, `const studentAge = 0` gets the type `0` (that exact number), which is why the checks ask for one.',
    ],
  }),
  q({
    n: 2, title: 'Add two numbers', slug: 'add-two-numbers', topic: 'functions', minutes: 5,
    summary: 'Your first typed function: two number parameters and a number result.',
    question: 'Write a function that adds two numbers and returns the result.',
    details: ['Write `add(a, b)` that returns `a + b`', 'Type both parameters as `number` and the return type as `number`'],
    example: js`console.log(add(2, 3));    // 5
add('2', 3);               // red underline: '2' is not a number`,
    starter: js`// Add types to the parameters and the return value
function add(a, b) {
  return 0;
}

console.log(add(2, 3));`,
    solution: js`function add(a: number, b: number): number {
  return a + b;
}

console.log(add(2, 3));`,
    checks: js`type _checks = [Expect<Equal<typeof add, (a: number, b: number) => number>>];

(() => {
  // @ts-expect-error: add only accepts numbers
  add('2', 3);
});`,
    tests: [
      test('add(2, 3) returns 5', js`_fn(typeof add, 'add');
_eq(add(2, 3), 5, 'add(2, 3)');`),
      test('Negative numbers and decimals', js`_eq(add(-4, 10), 6, 'add(-4, 10)');
assert(Math.abs(add(1.5, 2.25) - 3.75) < 1e-9, 'add(1.5, 2.25) should be 3.75');`),
    ],
    hints: ['Parameter types go after each name: `(a: number, b: number)`.', 'The return type goes after the brackets: `function add(…): number { … }`.'],
  }),
  q({
    n: 3, title: 'Even or odd', slug: 'even-or-odd', topic: 'functions', minutes: 5,
    summary: 'Return one of two exact strings, and say so in the return type.',
    question: 'Write a function that checks whether a number is even or odd.',
    details: [
      'Write `evenOrOdd(n: number)` that returns `"even"` or `"odd"`',
      'Give it the return type `\'even\' | \'odd\'`: only those two strings are allowed',
      'Zero is even, and negative numbers work too (`-3` is odd)',
    ],
    example: js`console.log(evenOrOdd(4));   // "even"
console.log(evenOrOdd(-3));  // "odd"`,
    starter: js`function evenOrOdd(n) {
  // Return 'even' or 'odd'
  return '';
}

console.log(evenOrOdd(4));`,
    solution: js`function evenOrOdd(n: number): 'even' | 'odd' {
  return n % 2 === 0 ? 'even' : 'odd';
}

console.log(evenOrOdd(4));`,
    checks: js`type _checks = [Expect<Equal<typeof evenOrOdd, (n: number) => 'even' | 'odd'>>];`,
    tests: [
      test('Even numbers', js`_fn(typeof evenOrOdd, 'evenOrOdd');
for (const n of [4, 0, 100, -8]) _eq(evenOrOdd(n), 'even', 'evenOrOdd(' + n + ')');`),
      test('Odd numbers', js`for (const n of [7, 1, -3]) _eq(evenOrOdd(n), 'odd', 'evenOrOdd(' + n + ')');`),
    ],
    hints: ['`n % 2` is the remainder after dividing by 2. Compare it with `0`: `-3 % 2` is `-1`, not `1`.', 'A type like `\'even\' | \'odd\'` is a **union of literal types**: the function may only return one of those exact strings.'],
  }),
  q({
    n: 4, title: 'Largest of three', slug: 'largest-of-three', topic: 'functions',
    summary: 'Compare three typed numbers and return the biggest.',
    question: 'Write a function that returns the largest of three numbers.',
    details: ['Write `largestOfThree(a, b, c)` with `number` parameters and a `number` return type', 'Use comparisons, not `Math.max()`'],
    example: js`console.log(largestOfThree(3, 9, 4));  // 9`,
    starter: js`function largestOfThree(a, b, c) {
  // Compare the numbers without Math.max()
  return a;
}

console.log(largestOfThree(3, 9, 4));`,
    solution: js`function largestOfThree(a: number, b: number, c: number): number {
  if (a >= b && a >= c) {
    return a;
  }
  return b >= c ? b : c;
}

console.log(largestOfThree(3, 9, 4));`,
    checks: js`type _checks = [Expect<Equal<typeof largestOfThree, (a: number, b: number, c: number) => number>>];`,
    tests: [
      test('Finds the largest wherever it is', js`_fn(typeof largestOfThree, 'largestOfThree');
_forbid(['max', 'sort'], () => {
  _eq(largestOfThree(9, 3, 4), 9, 'largestOfThree(9, 3, 4)');
  _eq(largestOfThree(3, 9, 4), 9, 'largestOfThree(3, 9, 4)');
  _eq(largestOfThree(3, 4, 9), 9, 'largestOfThree(3, 4, 9)');
});`),
      test('Ties and negative numbers', js`_forbid(['max', 'sort'], () => {
  _eq(largestOfThree(5, 5, 2), 5, 'largestOfThree(5, 5, 2)');
  _eq(largestOfThree(-7, -2, -9), -2, 'largestOfThree(-7, -2, -9)');
});`),
    ],
    hints: ['`a` is the largest when `a >= b && a >= c`.', 'Otherwise the answer is the bigger of `b` and `c`.'],
  }),
  q({
    n: 5, title: 'Celsius to Fahrenheit', slug: 'celsius-to-fahrenheit', topic: 'functions', minutes: 5,
    summary: 'Turn a formula into a typed function.',
    question: 'Write a function that converts a temperature from Celsius to Fahrenheit.',
    details: ['Write `celsiusToFahrenheit(celsius: number): number`', 'The formula is **F = C × 9 / 5 + 32**'],
    example: js`console.log(celsiusToFahrenheit(100));  // 212`,
    starter: js`function celsiusToFahrenheit(celsius) {
  // Use F = C × 9 / 5 + 32
  return 0;
}

console.log(celsiusToFahrenheit(100));`,
    solution: js`function celsiusToFahrenheit(celsius: number): number {
  return celsius * 9 / 5 + 32;
}

console.log(celsiusToFahrenheit(100));`,
    checks: js`type _checks = [Expect<Equal<typeof celsiusToFahrenheit, (celsius: number) => number>>];`,
    tests: [
      test('Freezing and boiling points', js`_fn(typeof celsiusToFahrenheit, 'celsiusToFahrenheit');
_eq(celsiusToFahrenheit(0), 32, 'celsiusToFahrenheit(0)');
_eq(celsiusToFahrenheit(100), 212, 'celsiusToFahrenheit(100)');`),
      test('Negative and decimal temperatures', js`_eq(celsiusToFahrenheit(-40), -40, 'celsiusToFahrenheit(-40)');
assert(Math.abs(celsiusToFahrenheit(36.6) - 97.88) < 1e-9, 'celsiusToFahrenheit(36.6) should be about 97.88');`),
    ],
    hints: ['Multiplication and division happen before addition, so `celsius * 9 / 5 + 32` needs no brackets.'],
  }),
  q({
    n: 6, title: 'Area of a rectangle', slug: 'rectangle-area', topic: 'functions', minutes: 5,
    summary: 'Multiply two sides, and reject impossible input with an error.',
    question: 'Write a function that calculates the area of a rectangle.',
    details: ['Write `rectangleArea(width: number, height: number): number`', 'If either side is negative, `throw` an `Error`'],
    example: js`console.log(rectangleArea(3, 4));  // 12
rectangleArea(-1, 4);               // throws an Error`,
    starter: js`function rectangleArea(width, height) {
  // Return width × height; throw an Error for a negative side
  return 0;
}

console.log(rectangleArea(3, 4));`,
    solution: js`function rectangleArea(width: number, height: number): number {
  if (width < 0 || height < 0) {
    throw new Error('Sides cannot be negative');
  }
  return width * height;
}

console.log(rectangleArea(3, 4));`,
    checks: js`type _checks = [Expect<Equal<typeof rectangleArea, (width: number, height: number) => number>>];`,
    tests: [
      test('Calculates the area', js`_fn(typeof rectangleArea, 'rectangleArea');
_eq(rectangleArea(3, 4), 12, 'rectangleArea(3, 4)');
_eq(rectangleArea(2.5, 2), 5, 'rectangleArea(2.5, 2)');
_eq(rectangleArea(0, 7), 0, 'rectangleArea(0, 7)');`),
      test('Negative sides throw', js`_throws(() => rectangleArea(-1, 4), 'rectangleArea(-1, 4)');
_throws(() => rectangleArea(3, -2), 'rectangleArea(3, -2)');`),
    ],
    hints: ['`throw new Error(\'…\')` stops the function and reports the problem to the caller.', 'Check the sides **before** you calculate.'],
  }),
  q({
    n: 7, title: 'Greeting', slug: 'greeting', topic: 'strings', minutes: 5,
    summary: 'Take a string, return a string, with a template literal.',
    question: 'Write a function that takes a name and returns a greeting.',
    details: ['Write `greet(name: string): string` that returns `"Hello, <name>!"`', 'Use a template literal: `` `Hello, ${name}!` ``'],
    example: js`console.log(greet('Ada'));  // "Hello, Ada!"`,
    starter: js`function greet(name) {
  // Return "Hello, <name>!"
  return '';
}

console.log(greet('Ada'));`,
    solution: js`function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

console.log(greet('Ada'));`,
    checks: js`type _checks = [Expect<Equal<typeof greet, (name: string) => string>>];`,
    tests: [
      test('Greets by name', js`_fn(typeof greet, 'greet');
_eq(greet('Ada'), 'Hello, Ada!', "greet('Ada')");
_eq(greet('Grace Hopper'), 'Hello, Grace Hopper!', "greet('Grace Hopper')");`),
    ],
    hints: ['Template literals use backticks, and `${…}` puts a value inside the text.'],
  }),
  q({
    n: 8, title: 'Optional middle name', slug: 'optional-middle-name', topic: 'functions', minutes: 8,
    summary: 'Mark a parameter as optional with ?, and handle the case where it is missing.',
    question: 'Write a function that accepts an optional middle name and returns a full name.',
    details: [
      'Write `fullName(first: string, last: string, middle?: string): string`',
      'With a middle name: `"Ada Byron Lovelace"`; without one: `"Ada Lovelace"` (one space, never two)',
      'An optional parameter must come after the required ones',
    ],
    example: js`console.log(fullName('Ada', 'Lovelace'));           // "Ada Lovelace"
console.log(fullName('Ada', 'Lovelace', 'Byron'));  // "Ada Byron Lovelace"`,
    starter: js`function fullName(first, last, middle) {
  // middle is optional: leave it out of the result when it's missing
  return '';
}

console.log(fullName('Ada', 'Lovelace', 'Byron'));`,
    solution: js`function fullName(first: string, last: string, middle?: string): string {
  if (middle) {
    return \`\${first} \${middle} \${last}\`;
  }
  return \`\${first} \${last}\`;
}

console.log(fullName('Ada', 'Lovelace', 'Byron'));`,
    checks: js`type _checks = [Expect<Equal<typeof fullName, (first: string, last: string, middle?: string) => string>>];

(() => {
  fullName('Ada', 'Lovelace');  // the middle name can be left out
  // @ts-expect-error: first and last names are required
  fullName('Ada');
});`,
    tests: [
      test('With a middle name', js`_fn(typeof fullName, 'fullName');
_eq(fullName('Ada', 'Lovelace', 'Byron'), 'Ada Byron Lovelace', "fullName('Ada', 'Lovelace', 'Byron')");`),
      test('Without a middle name', js`_eq(fullName('Ada', 'Lovelace'), 'Ada Lovelace', "fullName('Ada', 'Lovelace')");
_eq(fullName('Alan', 'Turing', ''), 'Alan Turing', "fullName('Alan', 'Turing', '')");`),
    ],
    hints: ['`middle?: string` means the caller may leave it out; inside the function its type is `string | undefined`.', '`if (middle)` is false for both `undefined` and an empty string.'],
  }),
  q({
    n: 9, title: 'Square a number', slug: 'square', topic: 'functions', minutes: 5,
    summary: 'A one-line arrow function with types.',
    question: 'Write a function that accepts a number and returns its square.',
    details: ['Write `square` as an arrow function: `const square = (n: number): number => …`'],
    example: js`console.log(square(5));   // 25
console.log(square(-3));  // 9`,
    starter: js`// Write square as an arrow function with types
const square = (n) => 0;

console.log(square(5));`,
    solution: js`const square = (n: number): number => n * n;

console.log(square(5));`,
    checks: js`type _checks = [Expect<Equal<typeof square, (n: number) => number>>];`,
    tests: [
      test('Squares numbers', js`_fn(typeof square, 'square');
_eq(square(5), 25, 'square(5)');
_eq(square(-3), 9, 'square(-3)');
_eq(square(0), 0, 'square(0)');
_eq(square(1.5), 2.25, 'square(1.5)');`),
    ],
    hints: ['An arrow function with a single expression returns it without `return`: `(n: number): number => n * n`.'],
  }),
  q({
    n: 10, title: 'Price after discount', slug: 'price-after-discount', topic: 'functions', minutes: 8,
    summary: 'Apply a percentage discount and round to cents.',
    question: 'Write a function that calculates the total price after applying a percentage discount.',
    details: [
      'Write `priceAfterDiscount(price: number, discountPercent: number): number`',
      'A 20% discount on 50 gives 40. Round the result to 2 decimal places',
      'Throw an `Error` if the discount is below 0 or above 100',
    ],
    example: js`console.log(priceAfterDiscount(50, 20));     // 40
console.log(priceAfterDiscount(19.99, 15));  // 16.99`,
    starter: js`function priceAfterDiscount(price, discountPercent) {
  // Take discountPercent % off the price, rounded to 2 decimal places
  return price;
}

console.log(priceAfterDiscount(50, 20));`,
    solution: js`function priceAfterDiscount(price: number, discountPercent: number): number {
  if (discountPercent < 0 || discountPercent > 100) {
    throw new Error('The discount must be between 0 and 100');
  }
  const total = price * (1 - discountPercent / 100);
  return Math.round(total * 100) / 100;
}

console.log(priceAfterDiscount(50, 20));`,
    checks: js`type _checks = [Expect<Equal<typeof priceAfterDiscount, (price: number, discountPercent: number) => number>>];`,
    tests: [
      test('Applies the discount', js`_fn(typeof priceAfterDiscount, 'priceAfterDiscount');
_eq(priceAfterDiscount(50, 20), 40, 'priceAfterDiscount(50, 20)');
_eq(priceAfterDiscount(80, 0), 80, 'priceAfterDiscount(80, 0)');
_eq(priceAfterDiscount(80, 100), 0, 'priceAfterDiscount(80, 100)');`),
      test('Rounds to 2 decimal places', js`_eq(priceAfterDiscount(19.99, 15), 16.99, 'priceAfterDiscount(19.99, 15)');
_eq(priceAfterDiscount(10, 33), 6.7, 'priceAfterDiscount(10, 33)');`),
      test('Rejects impossible discounts', js`_throws(() => priceAfterDiscount(50, -5), 'priceAfterDiscount(50, -5)');
_throws(() => priceAfterDiscount(50, 120), 'priceAfterDiscount(50, 120)');`),
    ],
    hints: ['20% off means you pay 80%: `price * (1 - 20 / 100)`.', '`Math.round(x * 100) / 100` rounds to 2 decimal places.'],
  }),
  q({
    n: 11, title: 'Sum an array', slug: 'sum-array', topic: 'arrays', minutes: 8,
    summary: 'Type an array of numbers and add it up.',
    question: 'Create an array of numbers and write a function that returns their sum.',
    details: [
      'Create `const numbers: number[]` with at least three numbers',
      'Write `sum(values: number[]): number`; an empty array sums to 0',
    ],
    example: js`console.log(sum([1, 2, 3]));  // 6
console.log(sum(numbers));`,
    starter: js`// Type the array and the function
const numbers = [];

function sum(values) {
  return 0;
}

console.log(sum(numbers));`,
    solution: js`const numbers: number[] = [4, 8, 15, 16, 23, 42];

function sum(values: number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}

console.log(sum(numbers));`,
    checks: js`type _checks = [
  Expect<Equal<typeof numbers, number[]>>,
  Expect<Equal<typeof sum, (values: number[]) => number>>,
];`,
    tests: [
      test('numbers has at least three numbers', js`assert(Array.isArray(numbers) && numbers.length >= 3, 'numbers should hold at least three numbers');
assert(numbers.every(n => typeof n === 'number'), 'every item in numbers should be a number');`),
      test('sum adds the values', js`_fn(typeof sum, 'sum');
_eq(sum([1, 2, 3]), 6, 'sum([1, 2, 3])');
_eq(sum([-5, 5, 10]), 10, 'sum([-5, 5, 10])');
_eq(sum([]), 0, 'sum([])');`),
    ],
    hints: ['`number[]` is "an array of numbers". An empty `[]` with no annotation has a type TypeScript can\'t use.', 'Start with `let total = 0` and add each value in a `for…of` loop.'],
  }),
  q({
    n: 12, title: 'Largest in an array', slug: 'largest-in-array', topic: 'arrays', minutes: 8,
    summary: 'Find the biggest number, and use undefined when there is none.',
    question: 'Write a function that finds the largest number in an array.',
    details: [
      'Write `largest(values: number[]): number | undefined`',
      'Return `undefined` for an empty array: there is no largest number, and the return type says so',
    ],
    example: js`console.log(largest([3, 17, 8]));  // 17
console.log(largest([]));          // undefined`,
    starter: js`function largest(values) {
  // Return the largest number, or undefined for an empty array
  return 0;
}

console.log(largest([3, 17, 8]));`,
    solution: js`function largest(values: number[]): number | undefined {
  if (values.length === 0) {
    return undefined;
  }
  let max = values[0];
  for (const value of values) {
    if (value > max) {
      max = value;
    }
  }
  return max;
}

console.log(largest([3, 17, 8]));`,
    checks: js`type _checks = [Expect<Equal<typeof largest, (values: number[]) => number | undefined>>];`,
    tests: [
      test('Finds the largest number', js`_fn(typeof largest, 'largest');
_eq(largest([3, 17, 8]), 17, 'largest([3, 17, 8])');
_eq(largest([-4, -9, -1]), -1, 'largest([-4, -9, -1])');
_eq(largest([5]), 5, 'largest([5])');`),
      test('An empty array gives undefined', js`_eq(largest([]), undefined, 'largest([])');`),
    ],
    hints: ['Start with the first item as the largest so far, then compare every other item with it.', 'Don\'t start with `0`: for `[-4, -9, -1]` the answer is `-1`.'],
  }),
  q({
    n: 13, title: 'Count positive numbers', slug: 'count-positive', topic: 'arrays', minutes: 5,
    summary: 'Loop through a typed array and count matches.',
    question: 'Write a function that counts how many numbers in an array are positive.',
    details: ['Write `countPositive(values: number[]): number`', 'Zero is not positive'],
    example: js`console.log(countPositive([3, -1, 0, 8]));  // 2`,
    starter: js`function countPositive(values) {
  // Count the numbers greater than 0
  return 0;
}

console.log(countPositive([3, -1, 0, 8]));`,
    solution: js`function countPositive(values: number[]): number {
  let count = 0;
  for (const value of values) {
    if (value > 0) {
      count++;
    }
  }
  return count;
}

console.log(countPositive([3, -1, 0, 8]));`,
    checks: js`type _checks = [Expect<Equal<typeof countPositive, (values: number[]) => number>>];`,
    tests: [
      test('Counts positive numbers', js`_fn(typeof countPositive, 'countPositive');
_eq(countPositive([3, -1, 0, 8]), 2, 'countPositive([3, -1, 0, 8])');
_eq(countPositive([1, 2, 3]), 3, 'countPositive([1, 2, 3])');`),
      test('Zero, negatives and an empty array', js`_eq(countPositive([0, -2, -7]), 0, 'countPositive([0, -2, -7])');
_eq(countPositive([]), 0, 'countPositive([])');`),
    ],
    hints: ['Keep a `count` and add 1 each time `value > 0`.'],
  }),
  q({
    n: 14, title: 'Only the even numbers', slug: 'even-numbers', topic: 'arrays', minutes: 8,
    summary: 'Build a new array and leave the original alone.',
    question: 'Write a function that returns a new array containing only the even numbers.',
    details: ['Write `evens(values: number[]): number[]`', 'Keep the original order, and don\'t change the array you were given'],
    example: js`console.log(evens([1, 2, 3, 4, 6]));  // [2, 4, 6]`,
    starter: js`function evens(values) {
  // Return a new array with only the even numbers
  return [];
}

console.log(evens([1, 2, 3, 4, 6]));`,
    solution: js`function evens(values: number[]): number[] {
  const result: number[] = [];
  for (const value of values) {
    if (value % 2 === 0) {
      result.push(value);
    }
  }
  return result;
}

console.log(evens([1, 2, 3, 4, 6]));`,
    checks: js`type _checks = [Expect<Equal<typeof evens, (values: number[]) => number[]>>];`,
    tests: [
      test('Keeps only even numbers, in order', js`_fn(typeof evens, 'evens');
_eq(evens([1, 2, 3, 4, 6]), [2, 4, 6], 'evens([1, 2, 3, 4, 6])');
_eq(evens([0, -2, -3]), [0, -2], 'evens([0, -2, -3])');
_eq(evens([1, 3]), [], 'evens([1, 3])');`),
      test('Returns a new array and leaves the input alone', js`const input = [1, 2, 3, 4];
const out = evens(input);
assert(out !== input, 'Return a new array, not the one you were given');
_eq(input, [1, 2, 3, 4], 'the input array');`),
    ],
    hints: ['Start with `const result: number[] = []` and `push` each even number into it.', 'You can also use `values.filter(v => v % 2 === 0)`, which already returns a new array.'],
  }),
  q({
    n: 15, title: 'Count characters without length', slug: 'count-characters', topic: 'strings', minutes: 8,
    summary: 'Walk through a string character by character.',
    question: 'Write a function that counts the characters in a string without using the string\'s length property.',
    details: [
      'Write `countCharacters(text: string): number`; spaces and punctuation count too',
      'Don\'t use `.length` anywhere in the function: count with a `for…of` loop',
      'A `for…of` loop treats an emoji such as 👋 as **one** character',
    ],
    example: js`console.log(countCharacters('hi there'));  // 8
console.log(countCharacters('hi 👋'));      // 4`,
    starter: js`function countCharacters(text) {
  // Count with a for…of loop, without .length
  return 0;
}

console.log(countCharacters('hi there'));`,
    solution: js`function countCharacters(text: string): number {
  let count = 0;
  for (const _char of text) {
    count++;
  }
  return count;
}

console.log(countCharacters('hi there'));`,
    checks: js`type _checks = [Expect<Equal<typeof countCharacters, (text: string) => number>>];`,
    tests: [
      test('Counts every character', js`_fn(typeof countCharacters, 'countCharacters');
_eq(countCharacters('hi there'), 8, "countCharacters('hi there')");
_eq(countCharacters(''), 0, "countCharacters('')");
_eq(countCharacters('a, b!'), 5, "countCharacters('a, b!')");`),
      test('An emoji counts as one character', js`_eq(countCharacters('hi 👋'), 4, "countCharacters('hi 👋')");`),
      test("Doesn't use .length", js`assert(!/\.length\b/.test(String(countCharacters)), 'Count the characters with a loop instead of using .length');`),
    ],
    hints: ['`for (const char of text) { … }` runs once per character.', 'Start a counter at 0 and add 1 each time round the loop.'],
  }),
  q({
    n: 16, title: 'Reverse a string', slug: 'reverse-string', topic: 'strings', minutes: 8,
    summary: 'Build the reversed string yourself, one character at a time.',
    question: 'Write a function that reverses a string without using reverse().',
    details: ['Write `reverseString(text: string): string`', 'Don\'t use `reverse()` (the tests switch it off)'],
    example: js`console.log(reverseString('hello'));  // "olleh"`,
    starter: js`function reverseString(text) {
  // Build the reversed string without reverse()
  return text;
}

console.log(reverseString('hello'));`,
    solution: js`function reverseString(text: string): string {
  let result = '';
  for (const char of text) {
    result = char + result;
  }
  return result;
}

console.log(reverseString('hello'));`,
    checks: js`type _checks = [Expect<Equal<typeof reverseString, (text: string) => string>>];`,
    tests: [
      test('Reverses text', js`_fn(typeof reverseString, 'reverseString');
_forbid(['reverse', 'toReversed'], () => {
  _eq(reverseString('hello'), 'olleh', "reverseString('hello')");
  _eq(reverseString('TypeScript'), 'tpircSepyT', "reverseString('TypeScript')");
});`),
      test('Empty and one-character strings', js`_forbid(['reverse', 'toReversed'], () => {
  _eq(reverseString(''), '', "reverseString('')");
  _eq(reverseString('a'), 'a', "reverseString('a')");
});`),
    ],
    hints: ['Put each character **in front of** what you have so far: `result = char + result`.'],
  }),
  q({
    n: 17, title: 'Palindrome check', slug: 'palindrome', topic: 'strings', minutes: 8,
    summary: 'Compare a word with itself backwards, ignoring upper and lower case.',
    question: 'Write a function that checks whether a word is a palindrome.',
    details: ['Write `isPalindrome(word: string): boolean`', 'Ignore case: `"Level"` is a palindrome'],
    example: js`console.log(isPalindrome('Level'));  // true
console.log(isPalindrome('hello'));  // false`,
    starter: js`function isPalindrome(word) {
  // Does the word read the same backwards? Ignore upper and lower case
  return false;
}

console.log(isPalindrome('Level'));`,
    solution: js`function isPalindrome(word: string): boolean {
  const lower = word.toLowerCase();
  let left = 0;
  let right = lower.length - 1;
  while (left < right) {
    if (lower[left] !== lower[right]) {
      return false;
    }
    left++;
    right--;
  }
  return true;
}

console.log(isPalindrome('Level'));`,
    checks: js`type _checks = [Expect<Equal<typeof isPalindrome, (word: string) => boolean>>];`,
    tests: [
      test('Palindromes', js`_fn(typeof isPalindrome, 'isPalindrome');
for (const w of ['level', 'Level', 'racecar', 'a', 'noon']) _eq(isPalindrome(w), true, "isPalindrome('" + w + "')");`),
      test('Not palindromes', js`for (const w of ['hello', 'ab', 'Levels']) _eq(isPalindrome(w), false, "isPalindrome('" + w + "')");`),
    ],
    hints: ['Lower-case the word first with `toLowerCase()`.', 'Compare the first and last characters, then move both ends towards the middle.'],
  }),
  q({
    n: 18, title: 'A Book type', slug: 'book-type', topic: 'object types', minutes: 8,
    summary: 'Describe the shape of an object with a type alias.',
    question: 'Define a Book type and create an object that represents a book.',
    details: [
      'Define `type Book` with `title` (string), `author` (string) and `year` (number)',
      'Create `const book: Book` for any book you like',
    ],
    example: js`type City = { name: string; population: number };
const city: City = { name: 'Lisbon', population: 545_000 };`,
    starter: js`type Book = {
  // title, author and year
};

const book: Book = {};

console.log(book);`,
    solution: js`type Book = {
  title: string;
  author: string;
  year: number;
};

const book: Book = {
  title: 'Things Fall Apart',
  author: 'Chinua Achebe',
  year: 1958,
};

console.log(book);`,
    checks: js`type _checks = [Expect<Equal<Book, { title: string; author: string; year: number }>>];

(() => {
  // @ts-expect-error: every book needs an author
  const noAuthor: Book = { title: 'Dune', year: 1965 };
  // @ts-expect-error: year is a number, not a string
  const textYear: Book = { title: 'Dune', author: 'Frank Herbert', year: '1965' };
});`,
    tests: [
      test('book has a title, author and year', js`assert(book && typeof book === 'object', 'Create a book object');
assert(typeof book.title === 'string' && book.title !== '', 'book.title should be a non-empty string');
assert(typeof book.author === 'string' && book.author !== '', 'book.author should be a non-empty string');
assert(typeof book.year === 'number', 'book.year should be a number');`),
    ],
    hints: ['A type alias describes an object\'s properties: `type Book = { title: string; … }`.', 'The annotation `const book: Book` makes TypeScript check the object against the type.'],
  }),
  q({
    n: 19, title: 'A Product interface', slug: 'product-interface', topic: 'object types', minutes: 8,
    summary: 'An interface with a required and an optional property.',
    question: 'Define a Product interface with a name, price, and optional description.',
    details: [
      'Define `interface Product` with `name` (string), `price` (number) and an **optional** `description` (string)',
      'Create two products: `pen` without a description and `lamp` with one',
    ],
    example: js`interface Song {
  title: string;
  album?: string;  // optional
}`,
    starter: js`interface Product {
  // name, price and an optional description
}

const pen: Product = {};
const lamp: Product = {};

console.log(pen, lamp);`,
    solution: js`interface Product {
  name: string;
  price: number;
  description?: string;
}

const pen: Product = { name: 'Pen', price: 1.5 };
const lamp: Product = { name: 'Desk lamp', price: 24.99, description: 'A warm LED desk lamp' };

console.log(pen, lamp);`,
    checks: js`type _checks = [Expect<Equal<Product, { name: string; price: number; description?: string }>>];

(() => {
  // @ts-expect-error: a product needs a price
  const noPrice: Product = { name: 'Mug' };
});`,
    tests: [
      test('pen has a name and price, and no description', js`assert(pen && typeof pen.name === 'string' && typeof pen.price === 'number', 'pen needs a name (string) and a price (number)');
assert(pen.description === undefined, 'pen should not have a description');`),
      test('lamp has a description', js`assert(lamp && typeof lamp.name === 'string' && typeof lamp.price === 'number', 'lamp needs a name and a price');
assert(typeof lamp.description === 'string' && lamp.description !== '', 'lamp should have a description');`),
    ],
    hints: ['A `?` after the property name makes it optional: `description?: string;`.'],
  }),
  q({
    n: 20, title: 'Describe a product', slug: 'describe-product', topic: 'object types', minutes: 8,
    summary: 'Write a function that takes an interface and formats it.',
    question: 'Write a function that accepts a Product and returns a formatted description.',
    details: [
      'Write `describeProduct(product: Product): string`',
      'Show the price with 2 decimals: `"Pen: $1.50"`',
      'When there is a description, add it after a dash: `"Desk lamp: $24.99 - A warm LED desk lamp"`',
    ],
    example: js`console.log(describeProduct({ name: 'Pen', price: 1.5 }));  // "Pen: $1.50"`,
    starter: js`interface Product {
  name: string;
  price: number;
  description?: string;
}

function describeProduct(product) {
  // "Name: $0.00", plus " - description" when there is one
  return '';
}

console.log(describeProduct({ name: 'Pen', price: 1.5 }));`,
    solution: js`interface Product {
  name: string;
  price: number;
  description?: string;
}

function describeProduct(product: Product): string {
  const text = \`\${product.name}: $\${product.price.toFixed(2)}\`;
  return product.description ? \`\${text} - \${product.description}\` : text;
}

console.log(describeProduct({ name: 'Pen', price: 1.5 }));`,
    checks: js`type _checks = [Expect<Equal<typeof describeProduct, (product: Product) => string>>];`,
    tests: [
      test('Name and price', js`_fn(typeof describeProduct, 'describeProduct');
_eq(describeProduct({ name: 'Pen', price: 1.5 }), 'Pen: $1.50', 'Pen at 1.5');
_eq(describeProduct({ name: 'Book', price: 12 }), 'Book: $12.00', 'Book at 12');`),
      test('With a description', js`_eq(describeProduct({ name: 'Desk lamp', price: 24.99, description: 'A warm LED desk lamp' }), 'Desk lamp: $24.99 - A warm LED desk lamp', 'Desk lamp');`),
    ],
    hints: ['`price.toFixed(2)` gives text with exactly 2 decimals.', 'A `$` right before `${…}` in a template literal is just a dollar sign: `` `$${price}` ``.'],
  }),
  q({
    n: 21, title: 'A user tuple', slug: 'user-tuple', topic: 'tuples', minutes: 8,
    summary: 'A fixed-length array where each position has its own type.',
    question: 'Create a tuple for a user\'s ID, name, and active status.',
    details: [
      'Define `type UserRow = [number, string, boolean]` (ID, name, active)',
      'Create `const user: UserRow` for any user',
      'Write `describeUser(row: UserRow): string` that returns `"#1 Ada (active)"` or `"#2 Alan (inactive)"`',
    ],
    example: js`type Point = [number, number];
const origin: Point = [0, 0];
const [x, y] = origin;`,
    starter: js`// A tuple type: ID, name, active status
type UserRow = unknown[];

const user: UserRow = [];

function describeUser(row) {
  return '';
}

console.log(describeUser(user));`,
    solution: js`type UserRow = [number, string, boolean];

const user: UserRow = [1, 'Ada', true];

function describeUser(row: UserRow): string {
  const [id, name, active] = row;
  return \`#\${id} \${name} (\${active ? 'active' : 'inactive'})\`;
}

console.log(describeUser(user));`,
    checks: js`type _checks = [
  Expect<Equal<UserRow, [number, string, boolean]>>,
  Expect<Equal<typeof describeUser, (row: UserRow) => string>>,
];

(() => {
  // @ts-expect-error: the ID comes first and is a number
  const swapped: UserRow = ['Ada', 1, true];
});`,
    tests: [
      test('user is an [id, name, active] tuple', js`assert(Array.isArray(user) && user.length === 3, 'user should hold exactly three values');
assert(typeof user[0] === 'number' && typeof user[1] === 'string' && typeof user[2] === 'boolean', 'user should be [number, string, boolean]');`),
      test('describeUser formats a row', js`_fn(typeof describeUser, 'describeUser');
_eq(describeUser([1, 'Ada', true]), '#1 Ada (active)', "describeUser([1, 'Ada', true])");
_eq(describeUser([2, 'Alan', false]), '#2 Alan (inactive)', "describeUser([2, 'Alan', false])");`),
    ],
    hints: ['A tuple type lists the type of each position: `[number, string, boolean]`.', 'Destructure the row to name its parts: `const [id, name, active] = row;`.'],
  }),
  q({
    n: 22, title: 'String or number', slug: 'string-or-number', topic: 'unions', minutes: 5,
    summary: 'Accept two types with a union and narrow with typeof.',
    question: 'Write a function that accepts a string | number and returns its value as a string.',
    details: ['Write `toText(value: string | number): string`', 'Use `typeof` to handle numbers and strings separately'],
    example: js`console.log(toText(42));    // "42"
console.log(toText('hi'));  // "hi"`,
    starter: js`function toText(value) {
  // Numbers become text; strings stay as they are
  return '';
}

console.log(toText(42));`,
    solution: js`function toText(value: string | number): string {
  if (typeof value === 'number') {
    return value.toString();
  }
  return value;
}

console.log(toText(42));`,
    checks: js`type _checks = [Expect<Equal<typeof toText, (value: string | number) => string>>];

(() => {
  // @ts-expect-error: only strings and numbers are allowed
  toText(true);
});`,
    tests: [
      test('Numbers become strings', js`_fn(typeof toText, 'toText');
_eq(toText(42), '42', 'toText(42)');
_eq(toText(3.5), '3.5', 'toText(3.5)');
_eq(toText(0), '0', 'toText(0)');`),
      test('Strings stay the same', js`_eq(toText('hi'), 'hi', "toText('hi')");
_eq(toText(''), '', "toText('')");`),
    ],
    hints: ['Inside `if (typeof value === \'number\') { … }` TypeScript knows `value` is a number; after it, a string.'],
  }),
  q({
    n: 23, title: 'Order status union', slug: 'order-status', topic: 'unions', minutes: 5,
    summary: 'A union of literal types lists every allowed value.',
    question: 'Define a union type for "pending", "approved", and "rejected" order statuses.',
    details: [
      'Define `type OrderStatus` that allows exactly `"pending"`, `"approved"` and `"rejected"`',
      'Create `const allStatuses: OrderStatus[]` with the three statuses',
    ],
    example: js`type Size = 'small' | 'medium' | 'large';
const size: Size = 'medium';`,
    starter: js`// Allow exactly "pending", "approved" and "rejected"
type OrderStatus = string;

const allStatuses: OrderStatus[] = [];

console.log(allStatuses);`,
    solution: js`type OrderStatus = 'pending' | 'approved' | 'rejected';

const allStatuses: OrderStatus[] = ['pending', 'approved', 'rejected'];

console.log(allStatuses);`,
    checks: js`type _checks = [Expect<Equal<OrderStatus, 'pending' | 'approved' | 'rejected'>>];

(() => {
  // @ts-expect-error: "shipped" is not an order status
  const shipped: OrderStatus = 'shipped';
});`,
    tests: [
      test('allStatuses lists the three statuses', js`assert(Array.isArray(allStatuses), 'allStatuses should be an array');
_eq([...allStatuses].sort(), ['approved', 'pending', 'rejected'], 'allStatuses (in any order)');`),
    ],
    hints: ['Join literal types with `|`: `\'pending\' | \'approved\' | …`.'],
  }),
  q({
    n: 24, title: 'Status messages', slug: 'status-message', topic: 'unions', minutes: 8,
    summary: 'A switch over a union, with one case per status.',
    question: 'Write a function that accepts a status and returns a suitable message for it.',
    details: [
      'Write `statusMessage(status: OrderStatus): string` with these messages:',
      '`pending` → `"Your order is waiting for review."`',
      '`approved` → `"Your order has been approved."`',
      '`rejected` → `"Sorry, your order was rejected."`',
    ],
    example: js`console.log(statusMessage('approved'));  // "Your order has been approved."`,
    starter: js`type OrderStatus = 'pending' | 'approved' | 'rejected';

function statusMessage(status) {
  // One message per status
  return '';
}

console.log(statusMessage('approved'));`,
    solution: js`type OrderStatus = 'pending' | 'approved' | 'rejected';

function statusMessage(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'Your order is waiting for review.';
    case 'approved':
      return 'Your order has been approved.';
    case 'rejected':
      return 'Sorry, your order was rejected.';
  }
}

console.log(statusMessage('approved'));`,
    checks: js`type _checks = [Expect<Equal<typeof statusMessage, (status: OrderStatus) => string>>];

(() => {
  // @ts-expect-error: "shipped" is not an order status
  statusMessage('shipped');
});`,
    tests: [
      test('A message for every status', js`_fn(typeof statusMessage, 'statusMessage');
_eq(statusMessage('pending'), 'Your order is waiting for review.', "statusMessage('pending')");
_eq(statusMessage('approved'), 'Your order has been approved.', "statusMessage('approved')");
_eq(statusMessage('rejected'), 'Sorry, your order was rejected.', "statusMessage('rejected')");`),
    ],
    hints: ['A `switch` with a `case` for each status covers them all, so TypeScript knows the function always returns.'],
  }),
  q({
    n: 25, title: 'Student average', slug: 'student-average', topic: 'object types', minutes: 10,
    summary: 'An interface with an array property, and a function that uses it.',
    question: 'Create a Student interface and write a function that calculates the student\'s average score.',
    details: [
      'Define `interface Student` with `name` (string) and `scores` (an array of numbers)',
      'Write `averageScore(student: Student): number`; a student with no scores has an average of 0',
    ],
    example: js`console.log(averageScore({ name: 'Ada', scores: [90, 80, 70] }));  // 80`,
    starter: js`interface Student {
  // name and scores
}

function averageScore(student) {
  return 0;
}

console.log(averageScore({ name: 'Ada', scores: [90, 80, 70] }));`,
    solution: js`interface Student {
  name: string;
  scores: number[];
}

function averageScore(student: Student): number {
  if (student.scores.length === 0) {
    return 0;
  }
  let total = 0;
  for (const score of student.scores) {
    total += score;
  }
  return total / student.scores.length;
}

console.log(averageScore({ name: 'Ada', scores: [90, 80, 70] }));`,
    checks: js`type _checks = [
  Expect<Equal<Student, { name: string; scores: number[] }>>,
  Expect<Equal<typeof averageScore, (student: Student) => number>>,
];`,
    tests: [
      test('Calculates the average', js`_fn(typeof averageScore, 'averageScore');
_eq(averageScore({ name: 'Ada', scores: [90, 80, 70] }), 80, 'scores [90, 80, 70]');
_eq(averageScore({ name: 'Alan', scores: [100] }), 100, 'scores [100]');
assert(Math.abs(averageScore({ name: 'Grace', scores: [1, 2] }) - 1.5) < 1e-9, 'scores [1, 2] should average 1.5');`),
      test('No scores gives 0', js`_eq(averageScore({ name: 'New', scores: [] }), 0, 'scores []');`),
    ],
    hints: ['`scores: number[]` in the interface means every student has an array of numbers.', 'Average = total ÷ how many. Check for an empty array first so you never divide by 0.'],
  }),
];
