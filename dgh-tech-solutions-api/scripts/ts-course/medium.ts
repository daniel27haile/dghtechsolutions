/** TypeScript Medium level, questions 1–25: generics, utility types, narrowing, classes, async code, overloads, keyof and modules. */
import { js, question, test } from './build';
import type { TsSpec } from './build';

const q = (s: TsSpec) => question('Intermediate', s);

export const mediumQuestions = [
  q({
    n: 1, title: 'First item (generic)', slug: 'generic-first', topic: 'generics', minutes: 10,
    summary: 'One function that works for an array of anything and keeps the item type.',
    question: 'Write a generic function that returns the first item in an array.',
    details: [
      'Write `first<T>(items: T[]): T | undefined`',
      'Return `undefined` for an empty array',
      '`first([1, 2])` must have the type `number | undefined`, and `first([\'a\'])` the type `string | undefined`: no `any`',
    ],
    example: js`const n = first([10, 20]);     // number | undefined
const s = first(['a', 'b']);   // string | undefined`,
    starter: js`// Make this generic: the result should have the array's item type
function first(items: any[]): any {
  return undefined;
}

console.log(first([10, 20, 30]));`,
    solution: js`function first<T>(items: T[]): T | undefined {
  return items.length > 0 ? items[0] : undefined;
}

console.log(first([10, 20, 30]));`,
    checks: js`type _checks = [
  Expect<Equal<ReturnType<typeof first<number>>, number | undefined>>,
  Expect<Equal<ReturnType<typeof first<string>>, string | undefined>>,
];`,
    tests: [
      test('Returns the first item', js`_fn(typeof first, 'first');
_eq(first([10, 20, 30]), 10, 'first([10, 20, 30])');
_eq(first(['a', 'b']), 'a', "first(['a', 'b'])");`),
      test('An empty array gives undefined', js`_eq(first([]), undefined, 'first([])');`),
    ],
    hints: ['`<T>` after the function name declares a type parameter; TypeScript fills it in from the argument.', 'With `any`, TypeScript forgets the type: `first([1])` would be `any`, not `number`.'],
  }),
  q({
    n: 2, title: 'Last item (generic)', slug: 'generic-last', topic: 'generics', minutes: 10,
    summary: 'The same idea at the other end of the array.',
    question: 'Write a generic function that returns the last item in an array.',
    details: ['Write `last<T>(items: T[]): T | undefined`', 'Return `undefined` for an empty array'],
    example: js`console.log(last([1, 2, 3]));  // 3`,
    starter: js`function last(items: any[]): any {
  return undefined;
}

console.log(last([1, 2, 3]));`,
    solution: js`function last<T>(items: T[]): T | undefined {
  return items.length > 0 ? items[items.length - 1] : undefined;
}

console.log(last([1, 2, 3]));`,
    checks: js`type _checks = [
  Expect<Equal<ReturnType<typeof last<number>>, number | undefined>>,
  Expect<Equal<ReturnType<typeof last<boolean>>, boolean | undefined>>,
];`,
    tests: [
      test('Returns the last item', js`_fn(typeof last, 'last');
_eq(last([1, 2, 3]), 3, 'last([1, 2, 3])');
_eq(last(['only']), 'only', "last(['only'])");`),
      test('An empty array gives undefined', js`_eq(last([]), undefined, 'last([])');`),
    ],
    hints: ['The last index is `items.length - 1`.'],
  }),
  q({
    n: 3, title: 'A generic Box', slug: 'generic-box', topic: 'generics', minutes: 10,
    summary: 'A generic interface: one shape, any content type.',
    question: 'Create a generic Box<T> interface and use it to represent a box containing a string or a number.',
    details: [
      'Define `interface Box<T>` with one property, `value: T`',
      'Create `const nameBox: Box<string>` and `const ageBox: Box<number>`',
      'Write `openBox<T>(box: Box<T>): T` that returns the value inside',
    ],
    example: js`const flagBox: Box<boolean> = { value: true };
const flag = openBox(flagBox);  // boolean`,
    starter: js`interface Box {
  value: any;
}

const nameBox = { value: 'Ada' };
const ageBox = { value: 36 };

function openBox(box: Box): any {
  return undefined;
}

console.log(openBox(nameBox), openBox(ageBox));`,
    solution: js`interface Box<T> {
  value: T;
}

const nameBox: Box<string> = { value: 'Ada' };
const ageBox: Box<number> = { value: 36 };

function openBox<T>(box: Box<T>): T {
  return box.value;
}

console.log(openBox(nameBox), openBox(ageBox));`,
    checks: js`type _checks = [
  Expect<Equal<Box<boolean>, { value: boolean }>>,
  Expect<Equal<typeof nameBox, Box<string>>>,
  Expect<Equal<typeof ageBox, Box<number>>>,
  Expect<Equal<ReturnType<typeof openBox<Date>>, Date>>,
];`,
    tests: [
      test('The boxes hold a string and a number', js`assert(nameBox && typeof nameBox.value === 'string', 'nameBox.value should be a string');
assert(ageBox && typeof ageBox.value === 'number', 'ageBox.value should be a number');`),
      test('openBox returns the value', js`_fn(typeof openBox, 'openBox');
_eq(openBox({ value: 'x' }), 'x', "openBox({ value: 'x' })");
_eq(openBox({ value: 7 }), 7, 'openBox({ value: 7 })');`),
    ],
    hints: ['A generic interface takes its type parameter after the name: `interface Box<T> { value: T }`.', 'Use it with a type argument: `Box<string>`.'],
  }),
  q({
    n: 4, title: 'Combine two arrays', slug: 'combine-arrays', topic: 'generics', minutes: 10,
    summary: 'A generic function where both arguments must share one item type.',
    question: 'Write a generic function that combines two arrays of the same item type.',
    details: [
      'Write `combine<T>(a: T[], b: T[]): T[]` that returns a **new** array: the items of `a`, then the items of `b`',
      'Don\'t change either input array',
      'Combining numbers with strings must be a type error',
    ],
    example: js`console.log(combine([1, 2], [3]));  // [1, 2, 3]
combine([1], ['a']);                 // red underline`,
    starter: js`function combine(a: any[], b: any[]): any[] {
  return [];
}

console.log(combine([1, 2], [3]));`,
    solution: js`function combine<T>(a: T[], b: T[]): T[] {
  return [...a, ...b];
}

console.log(combine([1, 2], [3]));`,
    checks: js`type _checks = [Expect<Equal<ReturnType<typeof combine<string>>, string[]>>];

(() => {
  // @ts-expect-error: both arrays must have the same item type
  combine([1, 2], ['a']);
});`,
    tests: [
      test('Combines in order', js`_fn(typeof combine, 'combine');
_eq(combine([1, 2], [3]), [1, 2, 3], 'combine([1, 2], [3])');
_eq(combine([], ['a']), ['a'], "combine([], ['a'])");`),
      test('Returns a new array and leaves the inputs alone', js`const a = [1], b = [2];
const out = combine(a, b);
assert(out !== a && out !== b, 'Return a new array');
_eq(a, [1], 'the first array');
_eq(b, [2], 'the second array');`),
    ],
    hints: ['Spread both arrays into a new one: `[...a, ...b]`.', 'Because both parameters use the same `T`, TypeScript reports an error when their item types differ.'],
  }),
  q({
    n: 5, title: 'Value at a key', slug: 'value-at-key', topic: 'keyof', minutes: 12,
    summary: 'Use keyof and indexed access so the return type follows the key.',
    question: 'Write a generic function that accepts an object and a key, then returns the value at that key.',
    details: [
      'Write `getValue<T, K extends keyof T>(obj: T, key: K): T[K]`',
      'A key the object doesn\'t have must be a type error',
      'The return type follows the key: for `{ name: \'Ada\', age: 36 }`, the key `\'age\'` gives a `number`',
    ],
    example: js`const user = { name: 'Ada', age: 36 };
const age = getValue(user, 'age');  // number
getValue(user, 'email');            // red underline`,
    starter: js`function getValue(obj: any, key: string): any {
  return undefined;
}

const user = { name: 'Ada', age: 36 };
console.log(getValue(user, 'age'));`,
    solution: js`function getValue<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}

const user = { name: 'Ada', age: 36 };
console.log(getValue(user, 'age'));`,
    checks: js`type _checks = [
  Expect<Equal<ReturnType<typeof getValue<{ name: string; age: number }, 'age'>>, number>>,
  Expect<Equal<ReturnType<typeof getValue<{ name: string; age: number }, 'name'>>, string>>,
];

(() => {
  // @ts-expect-error: user has no email
  getValue({ name: 'Ada', age: 36 }, 'email');
});`,
    tests: [
      test('Returns the value at the key', js`_fn(typeof getValue, 'getValue');
const u = { name: 'Ada', age: 36 };
_eq(getValue(u, 'name'), 'Ada', "getValue(user, 'name')");
_eq(getValue(u, 'age'), 36, "getValue(user, 'age')");`),
    ],
    hints: ['`keyof T` is the union of `T`\'s property names; `K extends keyof T` means "one of them".', '`T[K]` is the type of the property named `K`.'],
  }),
  q({
    n: 6, title: 'User preview with Pick', slug: 'user-preview-pick', topic: 'utility types', minutes: 10,
    summary: 'Derive a smaller type from an existing one.',
    question: 'Create a User interface and derive a UserPreview type that includes only the user\'s ID and name.',
    details: [
      'Define `interface User` with `id` (number), `name` (string), `email` (string) and `isAdmin` (boolean)',
      'Define `type UserPreview` with `Pick` so it has only `id` and `name`',
      'Write `toPreview(user: User): UserPreview` that returns a new object with **only** those two properties',
    ],
    example: js`toPreview({ id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: true });
// { id: 1, name: 'Ada' }`,
    starter: js`interface User {
  // id, name, email, isAdmin
}

// Only id and name
type UserPreview = User;

function toPreview(user: User): UserPreview {
  return user;
}

console.log(toPreview({ id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: true }));`,
    solution: js`interface User {
  id: number;
  name: string;
  email: string;
  isAdmin: boolean;
}

type UserPreview = Pick<User, 'id' | 'name'>;

function toPreview(user: User): UserPreview {
  return { id: user.id, name: user.name };
}

console.log(toPreview({ id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: true }));`,
    checks: js`type _checks = [
  Expect<Equal<User, { id: number; name: string; email: string; isAdmin: boolean }>>,
  Expect<Equal<UserPreview, { id: number; name: string }>>,
];`,
    tests: [
      test('Returns only id and name', js`_fn(typeof toPreview, 'toPreview');
const user = { id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: true };
_eq(toPreview(user), { id: 1, name: 'Ada' }, 'toPreview(user)');
_eq(user.email, 'ada@example.com', 'the original user (unchanged)');`),
    ],
    hints: ['`Pick<User, \'id\' | \'name\'>` keeps only the listed properties.', 'Pick only changes the **type**. To leave the email out at runtime, build a new object with just `id` and `name`.'],
  }),
  q({
    n: 7, title: 'Partial updates', slug: 'partial-update', topic: 'utility types', minutes: 10,
    summary: 'Make every property optional to describe a set of changes.',
    question: 'Create an update type for a User that makes every property optional.',
    details: [
      'Define `type UserUpdate` with `Partial` so every property of `User` is optional',
      'Write `updateUser(user: User, changes: UserUpdate): User` that returns a **new** user with the changes applied',
    ],
    example: js`updateUser(ada, { email: 'ada@new.example' });  // same user, new email`,
    starter: js`interface User {
  id: number;
  name: string;
  email: string;
  isAdmin: boolean;
}

// Every property optional
type UserUpdate = User;

function updateUser(user: User, changes: UserUpdate): User {
  return user;
}

const ada: User = { id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: false };
console.log(updateUser(ada, { email: 'ada@new.example' }));`,
    solution: js`interface User {
  id: number;
  name: string;
  email: string;
  isAdmin: boolean;
}

type UserUpdate = Partial<User>;

function updateUser(user: User, changes: UserUpdate): User {
  return { ...user, ...changes };
}

const ada: User = { id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: false };
console.log(updateUser(ada, { email: 'ada@new.example' }));`,
    checks: js`type _checks = [Expect<Equal<UserUpdate, { id?: number; name?: string; email?: string; isAdmin?: boolean }>>];

(() => {
  // @ts-expect-error: isAdmin is a boolean
  const bad: UserUpdate = { isAdmin: 'yes' };
});`,
    tests: [
      test('Applies the changes', js`_fn(typeof updateUser, 'updateUser');
const u = { id: 1, name: 'Ada', email: 'ada@example.com', isAdmin: false };
_eq(updateUser(u, { email: 'ada@new.example' }), { id: 1, name: 'Ada', email: 'ada@new.example', isAdmin: false }, 'one change');
_eq(updateUser(u, { name: 'Ada L.', isAdmin: true }), { id: 1, name: 'Ada L.', email: 'ada@example.com', isAdmin: true }, 'two changes');
_eq(updateUser(u, {}), u, 'no changes');`),
      test('Returns a new user and leaves the original alone', js`const u = { id: 1, name: 'Ada', email: 'a@x.com', isAdmin: false };
const out = updateUser(u, { name: 'B' });
assert(out !== u, 'Return a new object');
_eq(u.name, 'Ada', 'the original user');`),
    ],
    hints: ['`Partial<User>` is `User` with a `?` on every property.', 'Spread the user, then the changes: later properties win: `{ ...user, ...changes }`.'],
  }),
  q({
    n: 8, title: 'Read-only product', slug: 'readonly-product', topic: 'utility types', minutes: 10,
    summary: 'Stop accidental changes at compile time, and at runtime with Object.freeze.',
    question: 'Create a type that makes every property of a Product read-only.',
    details: [
      'Define `type ReadonlyProduct` with `Readonly` so no property of `Product` can be assigned',
      'Write `lockProduct(product: Product): ReadonlyProduct` that returns a frozen **copy** (`Object.freeze`)',
    ],
    example: js`const locked = lockProduct({ name: 'Pen', price: 1.5 });
locked.price = 0;  // red underline: price is read-only`,
    starter: js`interface Product {
  name: string;
  price: number;
}

// No property can be assigned
type ReadonlyProduct = Product;

function lockProduct(product: Product): ReadonlyProduct {
  return product;
}

console.log(lockProduct({ name: 'Pen', price: 1.5 }));`,
    solution: js`interface Product {
  name: string;
  price: number;
}

type ReadonlyProduct = Readonly<Product>;

function lockProduct(product: Product): ReadonlyProduct {
  return Object.freeze({ ...product });
}

console.log(lockProduct({ name: 'Pen', price: 1.5 }));`,
    checks: js`type _checks = [Expect<Equal<ReadonlyProduct, { readonly name: string; readonly price: number }>>];

(() => {
  const locked = lockProduct({ name: 'Pen', price: 1.5 });
  // @ts-expect-error: the price is read-only
  locked.price = 0;
});`,
    tests: [
      test('Returns a frozen copy', js`_fn(typeof lockProduct, 'lockProduct');
const p = { name: 'Pen', price: 1.5 };
const locked = lockProduct(p);
_eq(locked, { name: 'Pen', price: 1.5 }, 'lockProduct(pen)');
assert(Object.isFrozen(locked), 'The result should be frozen with Object.freeze');
assert(locked !== p, 'Freeze a copy, not the product you were given');
assert(!Object.isFrozen(p), 'The original product should stay changeable');`),
    ],
    hints: ['`Readonly<Product>` puts `readonly` in front of every property.', '`readonly` is checked only by TypeScript. `Object.freeze` stops changes while the code runs, too.'],
  }),
  q({
    n: 9, title: 'Scores with Record', slug: 'scores-record', topic: 'utility types', minutes: 10,
    summary: 'Describe an object used as a dictionary.',
    question: 'Use Record to define a type for scores associated with student names.',
    details: [
      'Define `type Scores = Record<string, number>` (student name → score)',
      'Write `topStudent(scores: Scores): string | undefined` that returns the name with the highest score, or `undefined` when there are no scores',
      'If two students tie, return the one that comes first',
    ],
    example: js`topStudent({ Ada: 91, Alan: 88, Grace: 95 });  // "Grace"`,
    starter: js`// Student name → score
type Scores = any;

function topStudent(scores: Scores): string | undefined {
  return undefined;
}

console.log(topStudent({ Ada: 91, Alan: 88, Grace: 95 }));`,
    solution: js`type Scores = Record<string, number>;

function topStudent(scores: Scores): string | undefined {
  let best: string | undefined;
  for (const [name, score] of Object.entries(scores)) {
    if (best === undefined || score > scores[best]) {
      best = name;
    }
  }
  return best;
}

console.log(topStudent({ Ada: 91, Alan: 88, Grace: 95 }));`,
    checks: js`type _checks = [Expect<Equal<Scores, Record<string, number>>>];

(() => {
  // @ts-expect-error: scores are numbers
  const bad: Scores = { Ada: 'A+' };
});`,
    tests: [
      test('Finds the top student', js`_fn(typeof topStudent, 'topStudent');
_eq(topStudent({ Ada: 91, Alan: 88, Grace: 95 }), 'Grace', 'Grace has 95');
_eq(topStudent({ Solo: 10 }), 'Solo', 'one student');`),
      test('Ties and no scores', js`_eq(topStudent({ Ada: 90, Alan: 90 }), 'Ada', 'a tie goes to the first student');
_eq(topStudent({}), undefined, 'no scores');`),
    ],
    hints: ['`Record<string, number>` is an object whose keys are strings and whose values are numbers.', '`Object.entries(scores)` gives `[name, score]` pairs to loop over.'],
  }),
  q({
    n: 10, title: 'Narrowing a union', slug: 'narrowing', topic: 'narrowing', minutes: 8,
    summary: 'Do something different for each member of a union.',
    question: 'Write a function that narrows a string | number value and handles each type differently.',
    details: [
      'Write `formatValue(value: string | number): string`',
      'Strings are returned in upper case; numbers are returned with exactly 2 decimals',
    ],
    example: js`formatValue('hello');  // "HELLO"
formatValue(3.14159);  // "3.14"`,
    starter: js`function formatValue(value: string | number): string {
  // Strings: upper case. Numbers: 2 decimals
  return '';
}

console.log(formatValue('hello'), formatValue(3.14159));`,
    solution: js`function formatValue(value: string | number): string {
  if (typeof value === 'string') {
    return value.toUpperCase();
  }
  return value.toFixed(2);
}

console.log(formatValue('hello'), formatValue(3.14159));`,
    tests: [
      test('Strings in upper case', js`_fn(typeof formatValue, 'formatValue');
_eq(formatValue('hello'), 'HELLO', "formatValue('hello')");
_eq(formatValue('TypeScript 5'), 'TYPESCRIPT 5', "formatValue('TypeScript 5')");`),
      test('Numbers with 2 decimals', js`_eq(formatValue(3.14159), '3.14', 'formatValue(3.14159)');
_eq(formatValue(7), '7.00', 'formatValue(7)');`),
    ],
    hints: ['After `if (typeof value === \'string\') { … return … }`, TypeScript knows the rest of the function only sees numbers.'],
  }),
  q({
    n: 11, title: 'Loading, success, error', slug: 'request-state', topic: 'discriminated unions', minutes: 12,
    summary: 'A discriminated union models states that carry different data.',
    question: 'Define a discriminated union for a loading, success, and error state, then write a function that handles each state.',
    details: [
      'Define `type RequestState` with three variants, told apart by `status`:',
      '`{ status: \'loading\' }`, `{ status: \'success\'; data: string[] }` and `{ status: \'error\'; message: string }`',
      'Write `renderState(state: RequestState): string` that returns `"Loading…"`, `"Loaded 3 item(s)"` or `"Error: <message>"`',
    ],
    example: js`renderState({ status: 'success', data: ['a', 'b'] });  // "Loaded 2 item(s)"`,
    starter: js`// Three variants, told apart by status
type RequestState = { status: string; data?: string[]; message?: string };

function renderState(state: RequestState): string {
  return '';
}

console.log(renderState({ status: 'loading' }));`,
    solution: js`type RequestState =
  | { status: 'loading' }
  | { status: 'success'; data: string[] }
  | { status: 'error'; message: string };

function renderState(state: RequestState): string {
  switch (state.status) {
    case 'loading':
      return 'Loading…';
    case 'success':
      return \`Loaded \${state.data.length} item(s)\`;
    case 'error':
      return \`Error: \${state.message}\`;
  }
}

console.log(renderState({ status: 'loading' }));`,
    checks: js`type _checks = [
  Expect<Equal<RequestState, { status: 'loading' } | { status: 'success'; data: string[] } | { status: 'error'; message: string }>>,
];

(() => {
  // @ts-expect-error: a success state needs its data
  const noData: RequestState = { status: 'success' };
});`,
    tests: [
      test('Handles each state', js`_fn(typeof renderState, 'renderState');
_eq(renderState({ status: 'loading' }), 'Loading…', 'loading');
_eq(renderState({ status: 'success', data: ['a', 'b', 'c'] }), 'Loaded 3 item(s)', 'success with 3 items');
_eq(renderState({ status: 'error', message: 'Network down' }), 'Error: Network down', 'error');`),
    ],
    hints: ['Each variant has the same property (`status`) with a different literal value: that\'s the **discriminant**.', 'Inside `case \'success\':` TypeScript knows `state.data` exists.'],
  }),
  q({
    n: 12, title: 'Bank account class', slug: 'bank-account', topic: 'classes', minutes: 15,
    summary: 'A class with private state and public methods that guard it.',
    question: 'Create a class named BankAccount with a private balance and public deposit and withdrawal methods.',
    details: [
      'Write `class BankAccount` with a `private balance` that starts at the optional constructor argument (default 0)',
      'Methods: `deposit(amount: number): void`, `withdraw(amount: number): void` and `getBalance(): number`',
      'Throw an `Error` for an amount that is 0 or less, and for a withdrawal larger than the balance',
    ],
    example: js`const account = new BankAccount(100);
account.deposit(50);
account.withdraw(30);
account.getBalance();  // 120
account.balance;       // red underline: balance is private`,
    starter: js`class BankAccount {
  balance: number = 0;

  // constructor, deposit, withdraw, getBalance
}

const account = new BankAccount();
console.log(account);`,
    solution: js`class BankAccount {
  private balance: number;

  constructor(initialBalance: number = 0) {
    this.balance = initialBalance;
  }

  deposit(amount: number): void {
    if (amount <= 0) {
      throw new Error('Deposit must be more than 0');
    }
    this.balance += amount;
  }

  withdraw(amount: number): void {
    if (amount <= 0) {
      throw new Error('Withdrawal must be more than 0');
    }
    if (amount > this.balance) {
      throw new Error('Insufficient funds');
    }
    this.balance -= amount;
  }

  getBalance(): number {
    return this.balance;
  }
}

const account = new BankAccount(100);
account.deposit(50);
account.withdraw(30);
console.log(account.getBalance());`,
    checks: js`(() => {
  const account = new BankAccount(10);
  const balance: number = account.getBalance();
  // @ts-expect-error: balance is private
  account.balance;
});`,
    tests: [
      test('Deposits and withdrawals change the balance', js`_fn(typeof BankAccount, 'BankAccount');
const a = new BankAccount(100);
a.deposit(50);
a.withdraw(30);
_eq(a.getBalance(), 120, 'after +50 and -30 from 100');
_eq(new BankAccount().getBalance(), 0, 'a new account without a starting balance');`),
      test('Rejects bad amounts', js`const a = new BankAccount(20);
_throws(() => a.deposit(0), 'deposit(0)');
_throws(() => a.deposit(-5), 'deposit(-5)');
_throws(() => a.withdraw(-1), 'withdraw(-1)');
_throws(() => a.withdraw(50), 'withdraw(50) with a balance of 20');
_eq(a.getBalance(), 20, 'the balance after rejected operations');`),
    ],
    hints: ['`private balance: number;` can only be read inside the class.', 'A default parameter value makes the argument optional: `constructor(initialBalance: number = 0)`.'],
  }),
  q({
    n: 13, title: 'Generic repository', slug: 'generic-repository', topic: 'generics', minutes: 15,
    summary: 'A generic class that stores any kind of item with an id.',
    question: 'Create a generic Repository<T> class with methods to add an item and find an item by ID.',
    details: [
      'Write `class Repository<T extends { id: number }>`; items must have a numeric `id`',
      '`add(item: T): void` stores an item; adding a second item with the same id throws an `Error`',
      '`findById(id: number): T | undefined` returns the item, or `undefined`',
    ],
    example: js`const books = new Repository<{ id: number; title: string }>();
books.add({ id: 1, title: 'Dune' });
books.findById(1)?.title;  // "Dune"`,
    starter: js`class Repository {
  private items: any[] = [];

  add(item: any): void {}

  findById(id: number): any {
    return undefined;
  }
}

const books = new Repository();
books.add({ id: 1, title: 'Dune' });
console.log(books.findById(1));`,
    solution: js`class Repository<T extends { id: number }> {
  private items: T[] = [];

  add(item: T): void {
    if (this.findById(item.id)) {
      throw new Error(\`An item with id \${item.id} already exists\`);
    }
    this.items.push(item);
  }

  findById(id: number): T | undefined {
    return this.items.find(item => item.id === id);
  }
}

const books = new Repository<{ id: number; title: string }>();
books.add({ id: 1, title: 'Dune' });
console.log(books.findById(1));`,
    checks: js`type Book = { id: number; title: string };
type _checks = [Expect<Equal<ReturnType<Repository<Book>['findById']>, Book | undefined>>];

(() => {
  // @ts-expect-error: items need a numeric id
  new Repository<{ title: string }>();
});`,
    tests: [
      test('Adds and finds items', js`_fn(typeof Repository, 'Repository');
const r = new Repository();
r.add({ id: 1, title: 'Dune' });
r.add({ id: 2, title: 'Emma' });
_eq(r.findById(2), { id: 2, title: 'Emma' }, 'findById(2)');
_eq(r.findById(9), undefined, 'findById(9)');`),
      test('Rejects a duplicate id', js`const r = new Repository();
r.add({ id: 1, title: 'Dune' });
_throws(() => r.add({ id: 1, title: 'Other' }), 'adding id 1 twice');
_eq(r.findById(1), { id: 1, title: 'Dune' }, 'the first item is kept');`),
    ],
    hints: ['`T extends { id: number }` is a **constraint**: TypeScript lets you read `item.id` because every `T` has one.', '`find` returns `T | undefined`, exactly the return type you need.'],
  }),
  q({
    n: 14, title: 'Shapes and interfaces', slug: 'shape-classes', topic: 'classes', minutes: 15,
    summary: 'Two classes promise the same shape with implements.',
    question: 'Define an interface for a shape and implement it with Circle and Rectangle classes.',
    details: [
      'Define `interface Shape` with `name: string`, `area(): number` and `perimeter(): number`',
      'Write `class Circle implements Shape` (constructor takes `radius`, name `"circle"`)',
      'Write `class Rectangle implements Shape` (constructor takes `width` and `height`, name `"rectangle"`)',
    ],
    example: js`const shapes: Shape[] = [new Circle(1), new Rectangle(2, 3)];
shapes.map(s => s.area());  // [3.14159…, 6]`,
    starter: js`interface Shape {
  // name, area(), perimeter()
}

class Circle {}

class Rectangle {}

const shapes: Shape[] = [new Circle(), new Rectangle()];
console.log(shapes);`,
    solution: js`interface Shape {
  name: string;
  area(): number;
  perimeter(): number;
}

class Circle implements Shape {
  name = 'circle';

  constructor(private radius: number) {}

  area(): number {
    return Math.PI * this.radius ** 2;
  }

  perimeter(): number {
    return 2 * Math.PI * this.radius;
  }
}

class Rectangle implements Shape {
  name = 'rectangle';

  constructor(private width: number, private height: number) {}

  area(): number {
    return this.width * this.height;
  }

  perimeter(): number {
    return 2 * (this.width + this.height);
  }
}

const shapes: Shape[] = [new Circle(1), new Rectangle(2, 3)];
console.log(shapes.map(s => \`\${s.name}: \${s.area().toFixed(2)}\`));`,
    checks: js`type _checks = [Expect<Equal<Shape, { name: string; area(): number; perimeter(): number }>>];

(() => {
  const shapes: Shape[] = [new Circle(1), new Rectangle(2, 3)];
});`,
    tests: [
      test('Circle', js`_fn(typeof Circle, 'Circle');
const c = new Circle(2);
_eq(c.name, 'circle', 'name');
assert(Math.abs(c.area() - Math.PI * 4) < 1e-9, 'Circle(2).area() should be π × 2²');
assert(Math.abs(c.perimeter() - Math.PI * 4) < 1e-9, 'Circle(2).perimeter() should be 2 × π × 2');`),
      test('Rectangle', js`_fn(typeof Rectangle, 'Rectangle');
const r = new Rectangle(2, 3);
_eq(r.name, 'rectangle', 'name');
_eq(r.area(), 6, 'Rectangle(2, 3).area()');
_eq(r.perimeter(), 10, 'Rectangle(2, 3).perimeter()');`),
    ],
    hints: ['`class Circle implements Shape` makes TypeScript check that the class has everything `Shape` promises.', '`constructor(private radius: number) {}` declares and sets the property in one go.'],
  }),
  q({
    n: 15, title: 'Typed async user lookup', slug: 'async-user', topic: 'async', minutes: 12,
    summary: 'An async function returns a Promise of a typed value.',
    question: 'Write an async function that returns a typed user object using Promise<User>.',
    details: [
      'Use the `User` interface and the `users` array in the starter',
      'Write `async function fetchUser(id: number): Promise<User>` that resolves with the matching user',
      'If no user has that id, reject with an `Error` whose message is `"User <id> not found"`',
    ],
    example: js`const ada = await fetchUser(1);  // User
await fetchUser(99);             // rejects: "User 99 not found"`,
    starter: js`interface User {
  id: number;
  name: string;
}

const users: User[] = [
  { id: 1, name: 'Ada' },
  { id: 2, name: 'Alan' },
];

// async, returns Promise<User>
function fetchUser(id: number) {
  return null;
}

fetchUser(1);`,
    solution: js`interface User {
  id: number;
  name: string;
}

const users: User[] = [
  { id: 1, name: 'Ada' },
  { id: 2, name: 'Alan' },
];

async function fetchUser(id: number): Promise<User> {
  const user = users.find(u => u.id === id);
  if (!user) {
    throw new Error(\`User \${id} not found\`);
  }
  return user;
}

fetchUser(1).then(user => console.log(user.name));`,
    checks: js`type _checks = [Expect<Equal<typeof fetchUser, (id: number) => Promise<User>>>];`,
    tests: [
      test('Resolves with the user', js`_fn(typeof fetchUser, 'fetchUser');
const p = fetchUser(2);
assert(p && typeof p.then === 'function', 'fetchUser should return a promise (make it async)');
_eq(await p, { id: 2, name: 'Alan' }, 'await fetchUser(2)');`),
      test('Rejects for an unknown id', js`const err = await _rejects(() => fetchUser(99), 'fetchUser(99)');
_eq(err && err.message, 'User 99 not found', 'the error message');`),
    ],
    hints: ['An `async` function always returns a promise; `return user` resolves it and `throw` rejects it.', 'The return type of an async function is written as `Promise<User>`.'],
  }),
  q({
    n: 16, title: 'Callbacks', slug: 'callbacks', topic: 'functions', minutes: 8,
    summary: 'Type a parameter that is itself a function.',
    question: 'Write a function that accepts a callback and invokes it with a string message.',
    details: [
      'Write `greetLater(name: string, callback: (message: string) => void): void`',
      'It calls `callback` once with `"Hello, <name>!"`',
    ],
    example: js`greetLater('Ada', message => console.log(message));  // Hello, Ada!`,
    starter: js`function greetLater(name: string, callback: any): void {
  // Call callback with "Hello, <name>!"
}

greetLater('Ada', message => console.log(message));`,
    solution: js`function greetLater(name: string, callback: (message: string) => void): void {
  callback(\`Hello, \${name}!\`);
}

greetLater('Ada', message => console.log(message));`,
    checks: js`type _checks = [Expect<Equal<typeof greetLater, (name: string, callback: (message: string) => void) => void>>];

(() => {
  // @ts-expect-error: the callback receives a string, not a number
  greetLater('Ada', (count: number) => {});
});`,
    tests: [
      test('Calls the callback once with the message', js`_fn(typeof greetLater, 'greetLater');
const got = [];
greetLater('Ada', m => got.push(m));
_eq(got, ['Hello, Ada!'], 'messages received');`),
    ],
    hints: ['A function type looks like an arrow function without a body: `(message: string) => void`.', '`void` means the caller ignores whatever the callback returns.'],
  }),
  q({
    n: 17, title: 'Function overloads', slug: 'overloads', topic: 'functions', minutes: 12,
    summary: 'Several signatures for one function, so each input gets the right output type.',
    question: 'Create a function overload for a function that accepts either a string or a number and returns a result appropriate to its input.',
    details: [
      'Write `double` with two overload signatures: `double(value: number): number` and `double(value: string): string`',
      'Numbers are multiplied by 2; strings are repeated twice (`"ab"` → `"abab"`)',
      '`double(4)` must have the type `number` and `double(\'ab\')` the type `string`',
    ],
    example: js`const n = double(4);     // number: 8
const s = double('ab');  // string: "abab"`,
    starter: js`// Add two overload signatures above the implementation
function double(value: string | number): string | number {
  return value;
}

console.log(double(4), double('ab'));`,
    solution: js`function double(value: number): number;
function double(value: string): string;
function double(value: string | number): string | number {
  return typeof value === 'number' ? value * 2 : value.repeat(2);
}

console.log(double(4), double('ab'));`,
    checks: js`(() => {
  const n: number = double(4);
  const s: string = double('ab');
  // @ts-expect-error: double(4) is a number, not a string
  const wrong: string = double(4);
});`,
    tests: [
      test('Doubles numbers', js`_fn(typeof double, 'double');
_eq(double(4), 8, 'double(4)');
_eq(double(-1.5), -3, 'double(-1.5)');`),
      test('Repeats strings', js`_eq(double('ab'), 'abab', "double('ab')");
_eq(double(''), '', "double('')");`),
    ],
    hints: ['Write the overload signatures (no body) first, then one implementation that handles both.', 'Callers only see the overloads; the implementation signature is hidden.'],
  }),
  q({
    n: 18, title: 'Settings by key', slug: 'settings-keyof', topic: 'keyof', minutes: 10,
    summary: 'Combine keyof and typeof to accept only the keys a real object has.',
    question: 'Use keyof to create a function that accepts a property name from a given object and returns its value.',
    details: [
      'Use the `settings` object in the starter',
      'Write `getSetting(key)` that only accepts keys of `settings` (`keyof typeof settings`)',
      'The return type follows the key: `getSetting(\'fontSize\')` is a `number`',
    ],
    example: js`getSetting('theme');     // "dark" (string)
getSetting('fontSize');  // 14 (number)
getSetting('colour');    // red underline`,
    starter: js`const settings = {
  theme: 'dark',
  fontSize: 14,
  autosave: true,
};

function getSetting(key: string): any {
  return undefined;
}

console.log(getSetting('fontSize'));`,
    solution: js`const settings = {
  theme: 'dark',
  fontSize: 14,
  autosave: true,
};

type Settings = typeof settings;

function getSetting<K extends keyof Settings>(key: K): Settings[K] {
  return settings[key];
}

console.log(getSetting('fontSize'));`,
    checks: js`(() => {
  const size: number = getSetting('fontSize');
  const theme: string = getSetting('theme');
  const autosave: boolean = getSetting('autosave');
  // @ts-expect-error: settings has no colour
  getSetting('colour');
  // @ts-expect-error: fontSize is a number
  const wrong: string = getSetting('fontSize');
});`,
    tests: [
      test('Returns each setting', js`_fn(typeof getSetting, 'getSetting');
_eq(getSetting('theme'), 'dark', "getSetting('theme')");
_eq(getSetting('fontSize'), 14, "getSetting('fontSize')");
_eq(getSetting('autosave'), true, "getSetting('autosave')");`),
    ],
    hints: ['`typeof settings` turns the object into a type; `keyof typeof settings` is `\'theme\' | \'fontSize\' | \'autosave\'`.', 'Make the key a type parameter `K` so the return type can be `Settings[K]`.'],
  }),
  q({
    n: 19, title: 'Sort by a property', slug: 'sort-by', topic: 'generics', minutes: 15,
    summary: 'A generic sort that only accepts keys whose values can be compared.',
    question: 'Write a function that accepts an array of objects and sorts them by a selected string or numeric property.',
    details: [
      'Write `sortBy(items, key)` that returns a **new** array sorted from smallest to largest by `item[key]`',
      'Strings sort alphabetically, numbers by value; don\'t change the input array',
      'Only keys whose values are strings or numbers are allowed: sorting by a boolean or a missing key is a type error',
    ],
    example: js`const people = [{ name: 'Cy', age: 30, active: true }, { name: 'Al', age: 25, active: false }];
sortBy(people, 'name');    // Al, Cy
sortBy(people, 'age');     // Al (25), Cy (30)
sortBy(people, 'active');  // red underline`,
    starter: js`function sortBy(items: any[], key: string): any[] {
  return items;
}

const people = [
  { name: 'Cy', age: 30, active: true },
  { name: 'Al', age: 25, active: false },
];
console.log(sortBy(people, 'name'));`,
    solution: js`function sortBy<K extends PropertyKey, T extends Record<K, string | number>>(items: T[], key: K): T[] {
  return [...items].sort((a, b) => {
    if (a[key] < b[key]) return -1;
    if (a[key] > b[key]) return 1;
    return 0;
  });
}

const people = [
  { name: 'Cy', age: 30, active: true },
  { name: 'Al', age: 25, active: false },
];
console.log(sortBy(people, 'name'));`,
    checks: js`(() => {
  const people = [{ name: 'Cy', age: 30, active: true }];
  const byName: { name: string; age: number; active: boolean }[] = sortBy(people, 'name');
  sortBy(people, 'age');
  // @ts-expect-error: booleans can't be sorted by this function
  sortBy(people, 'active');
  // @ts-expect-error: people have no email
  sortBy(people, 'email');
});`,
    tests: [
      test('Sorts by a string property', js`_fn(typeof sortBy, 'sortBy');
const people = [{ name: 'Cy', age: 30 }, { name: 'Al', age: 25 }, { name: 'Bo', age: 41 }];
_eq(sortBy(people, 'name').map(p => p.name), ['Al', 'Bo', 'Cy'], "sortBy(people, 'name')");`),
      test('Sorts by a number property', js`const people = [{ name: 'Cy', age: 30 }, { name: 'Al', age: 25 }, { name: 'Bo', age: 4 }];
_eq(sortBy(people, 'age').map(p => p.age), [4, 25, 30], "sortBy(people, 'age') (4 comes before 25)");`),
      test('Returns a new array and leaves the input alone', js`const people = [{ name: 'B', age: 2 }, { name: 'A', age: 1 }];
const out = sortBy(people, 'name');
assert(out !== people, 'Return a new array');
_eq(people.map(p => p.name), ['B', 'A'], 'the input order');`),
    ],
    hints: [
      'Copy before sorting: `[...items].sort(…)`, because `sort` changes the array it is called on.',
      'Compare with `<` and `>`, not subtraction, so the same code works for strings and numbers.',
      'One way to type it: `<K extends PropertyKey, T extends Record<K, string | number>>(items: T[], key: K)`.',
    ],
  }),
  q({
    n: 20, title: 'Exhaustive payments', slug: 'exhaustive-payments', topic: 'discriminated unions', minutes: 15,
    summary: 'Use never so TypeScript tells you when a new payment method isn\'t handled.',
    question: 'Define a PaymentMethod union and write a function that processes each method using exhaustive type checking.',
    details: [
      'Define `type PaymentMethod`: `{ kind: \'card\'; last4: string }`, `{ kind: \'paypal\'; email: string }` or `{ kind: \'bank\'; iban: string }`',
      'Write `processPayment(method: PaymentMethod, amount: number): string` that returns `"Charged $10.00 to card ending 4242"`, `"Charged $10.00 to PayPal account ada@example.com"` or `"Charged $10.00 by bank transfer from DE89…"` (the first 4 characters of the IBAN, then …)',
      'In the `default` branch, assign the method to a `never` variable and throw an `Error`: adding a fourth kind then becomes a type error until you handle it',
    ],
    example: js`default: {
  const unhandled: never = method;
  throw new Error('Unknown payment method');
}`,
    starter: js`type PaymentMethod = { kind: string };

function processPayment(method: PaymentMethod, amount: number): string {
  return '';
}

console.log(processPayment({ kind: 'card' }, 10));`,
    solution: js`type PaymentMethod =
  | { kind: 'card'; last4: string }
  | { kind: 'paypal'; email: string }
  | { kind: 'bank'; iban: string };

function processPayment(method: PaymentMethod, amount: number): string {
  const total = \`$\${amount.toFixed(2)}\`;
  switch (method.kind) {
    case 'card':
      return \`Charged \${total} to card ending \${method.last4}\`;
    case 'paypal':
      return \`Charged \${total} to PayPal account \${method.email}\`;
    case 'bank':
      return \`Charged \${total} by bank transfer from \${method.iban.slice(0, 4)}…\`;
    default: {
      const unhandled: never = method;
      throw new Error(\`Unknown payment method: \${JSON.stringify(unhandled)}\`);
    }
  }
}

console.log(processPayment({ kind: 'card', last4: '4242' }, 10));`,
    checks: js`type _checks = [
  Expect<Equal<PaymentMethod, { kind: 'card'; last4: string } | { kind: 'paypal'; email: string } | { kind: 'bank'; iban: string }>>,
];`,
    tests: [
      test('Each payment method', js`_fn(typeof processPayment, 'processPayment');
_eq(processPayment({ kind: 'card', last4: '4242' }, 10), 'Charged $10.00 to card ending 4242', 'card');
_eq(processPayment({ kind: 'paypal', email: 'ada@example.com' }, 5.5), 'Charged $5.50 to PayPal account ada@example.com', 'paypal');
_eq(processPayment({ kind: 'bank', iban: 'DE89370400440532013000' }, 99), 'Charged $99.00 by bank transfer from DE89…', 'bank');`),
      test('An unknown kind throws (the never branch)', js`_throws(() => processPayment({ kind: 'crypto', wallet: 'x' }, 1), 'processPayment with kind "crypto"');`),
    ],
    hints: ['After every `case` has returned, the only type left for `method` is `never`.', 'If someone adds `{ kind: \'cash\' }` to the union, `const unhandled: never = method` stops compiling until there is a `case \'cash\'`.'],
  }),
  q({
    n: 21, title: 'Typed configuration', slug: 'typed-config', topic: 'utility types', minutes: 10,
    summary: 'Record over a union of keys guarantees an entry for every environment.',
    question: 'Create a type-safe configuration object where each environment has a URL and a debug flag.',
    details: [
      'Define `type Environment = \'development\' | \'staging\' | \'production\'` and `interface EnvConfig { url: string; debug: boolean }`',
      'Create `const config: Record<Environment, EnvConfig>`: debug is on for development and staging, off for production; production uses `https://`',
      'Write `getConfig(env: Environment): EnvConfig`',
    ],
    example: js`getConfig('production');  // { url: 'https://…', debug: false }
getConfig('test');        // red underline`,
    starter: js`type Environment = string;

interface EnvConfig {
  // url and debug
}

const config = {};

function getConfig(env: Environment): any {
  return undefined;
}

console.log(getConfig('production'));`,
    solution: js`type Environment = 'development' | 'staging' | 'production';

interface EnvConfig {
  url: string;
  debug: boolean;
}

const config: Record<Environment, EnvConfig> = {
  development: { url: 'http://localhost:3000', debug: true },
  staging: { url: 'https://staging.example.com', debug: true },
  production: { url: 'https://example.com', debug: false },
};

function getConfig(env: Environment): EnvConfig {
  return config[env];
}

console.log(getConfig('production'));`,
    checks: js`type _checks = [
  Expect<Equal<Environment, 'development' | 'staging' | 'production'>>,
  Expect<Equal<typeof config, Record<Environment, EnvConfig>>>,
  Expect<Equal<typeof getConfig, (env: Environment) => EnvConfig>>,
];

(() => {
  // @ts-expect-error: there is no "test" environment
  getConfig('test');
});`,
    tests: [
      test('Every environment has a URL and a debug flag', js`for (const env of ['development', 'staging', 'production']) {
  const c = getConfig(env);
  assert(c && typeof c.url === 'string' && c.url !== '', env + ' needs a url');
  assert(typeof c.debug === 'boolean', env + ' needs a debug flag');
}`),
      test('Debug only outside production, which uses https', js`_eq(getConfig('development').debug, true, 'development debug');
_eq(getConfig('staging').debug, true, 'staging debug');
_eq(getConfig('production').debug, false, 'production debug');
assert(getConfig('production').url.indexOf('https://') === 0, 'production should use https://');`),
    ],
    hints: ['`Record<Environment, EnvConfig>` needs an entry for **every** environment: leave one out and TypeScript complains.'],
  }),
  q({
    n: 22, title: 'Only objects with an id', slug: 'constraint-id', topic: 'generics', minutes: 12,
    summary: 'A generic constraint lets you use a property every item is guaranteed to have.',
    question: 'Write a generic function with a constraint that only accepts objects containing an id property.',
    details: [
      'Write `indexById<T extends { id: number }>(items: T[]): Map<number, T>` that maps each id to its item',
      'If two items share an id, the later one wins',
      'Objects without an `id` must be a type error',
    ],
    example: js`const byId = indexById([{ id: 1, name: 'Ada' }, { id: 2, name: 'Alan' }]);
byId.get(2)?.name;               // "Alan"
indexById([{ name: 'no id' }]);  // red underline`,
    starter: js`function indexById(items: any[]): Map<number, any> {
  return new Map();
}

console.log(indexById([{ id: 1, name: 'Ada' }]));`,
    solution: js`function indexById<T extends { id: number }>(items: T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return map;
}

console.log(indexById([{ id: 1, name: 'Ada' }]));`,
    checks: js`type _checks = [Expect<Equal<ReturnType<typeof indexById<{ id: number; name: string }>>, Map<number, { id: number; name: string }>>>];

(() => {
  // @ts-expect-error: every item needs an id
  indexById([{ name: 'no id' }]);
});`,
    tests: [
      test('Maps ids to items', js`_fn(typeof indexById, 'indexById');
const m = indexById([{ id: 1, name: 'Ada' }, { id: 2, name: 'Alan' }]);
assert(m instanceof Map, 'Return a Map');
_eq(m.size, 2, 'size');
_eq(m.get(2), { id: 2, name: 'Alan' }, 'get(2)');`),
      test('A later item with the same id wins', js`const m = indexById([{ id: 1, v: 'a' }, { id: 1, v: 'b' }]);
_eq(m.size, 1, 'size');
_eq(m.get(1).v, 'b', 'get(1).v');`),
    ],
    hints: ['Without the constraint, `item.id` is an error: TypeScript can\'t know that every `T` has an id.'],
  }),
  q({
    n: 23, title: 'Extending interfaces', slug: 'extend-interfaces', topic: 'object types', minutes: 12,
    summary: 'Build specific interfaces on top of a general one, then tell them apart with in.',
    question: 'Define a Vehicle interface and extend it to create Car and Truck interfaces.',
    details: [
      'Define `interface Vehicle` with `make` (string), `model` (string) and `year` (number)',
      '`interface Car extends Vehicle` adds `doors: number`; `interface Truck extends Vehicle` adds `payloadKg: number`',
      'Write `describeVehicle(vehicle: Car | Truck): string`: `"2020 Toyota Corolla, 4 doors"` or `"2018 Volvo FH, carries 18000 kg"`',
    ],
    example: js`if ('doors' in vehicle) {
  // vehicle is a Car here
}`,
    starter: js`interface Vehicle {
  // make, model, year
}

interface Car {}

interface Truck {}

function describeVehicle(vehicle: Car | Truck): string {
  return '';
}

console.log(describeVehicle({ make: 'Toyota', model: 'Corolla', year: 2020, doors: 4 }));`,
    solution: js`interface Vehicle {
  make: string;
  model: string;
  year: number;
}

interface Car extends Vehicle {
  doors: number;
}

interface Truck extends Vehicle {
  payloadKg: number;
}

function describeVehicle(vehicle: Car | Truck): string {
  const base = \`\${vehicle.year} \${vehicle.make} \${vehicle.model}\`;
  if ('doors' in vehicle) {
    return \`\${base}, \${vehicle.doors} doors\`;
  }
  return \`\${base}, carries \${vehicle.payloadKg} kg\`;
}

console.log(describeVehicle({ make: 'Toyota', model: 'Corolla', year: 2020, doors: 4 }));`,
    checks: js`type _checks = [
  Expect<Equal<Vehicle, { make: string; model: string; year: number }>>,
  Expect<Equal<Car extends Vehicle ? true : false, true>>,
  Expect<Equal<Truck extends Vehicle ? true : false, true>>,
  Expect<Equal<keyof Car, 'make' | 'model' | 'year' | 'doors'>>,
  Expect<Equal<keyof Truck, 'make' | 'model' | 'year' | 'payloadKg'>>,
];`,
    tests: [
      test('Describes a car', js`_fn(typeof describeVehicle, 'describeVehicle');
_eq(describeVehicle({ make: 'Toyota', model: 'Corolla', year: 2020, doors: 4 }), '2020 Toyota Corolla, 4 doors', 'a car');`),
      test('Describes a truck', js`_eq(describeVehicle({ make: 'Volvo', model: 'FH', year: 2018, payloadKg: 18000 }), '2018 Volvo FH, carries 18000 kg', 'a truck');`),
    ],
    hints: ['`interface Car extends Vehicle { doors: number }` has everything a Vehicle has, plus `doors`.', 'The `in` operator narrows the union: `\'doors\' in vehicle` is only true for cars.'],
  }),
  q({
    n: 24, title: 'Safe JSON parsing', slug: 'safe-json', topic: 'error handling', minutes: 12,
    summary: 'Return a result object instead of letting an exception escape.',
    question: 'Write a function that safely parses JSON and returns either the parsed value or an error result.',
    details: [
      'Define `type ParseResult = { ok: true; value: unknown } | { ok: false; error: string }`',
      'Write `safeParseJson(text: string): ParseResult` that never throws',
      'On success return `{ ok: true, value }`; on failure `{ ok: false, error }` with the error message',
    ],
    example: js`safeParseJson('{"a": 1}');  // { ok: true, value: { a: 1 } }
safeParseJson('{oops');     // { ok: false, error: "Unexpected token …" }`,
    starter: js`type ParseResult = any;

function safeParseJson(text: string): ParseResult {
  return JSON.parse(text);
}

console.log(safeParseJson('{"a": 1}'));`,
    solution: js`type ParseResult = { ok: true; value: unknown } | { ok: false; error: string };

function safeParseJson(text: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

const result = safeParseJson('{"a": 1}');
if (result.ok) {
  console.log('parsed', result.value);
} else {
  console.log('failed', result.error);
}`,
    checks: js`type _checks = [
  Expect<Equal<ParseResult, { ok: true; value: unknown } | { ok: false; error: string }>>,
  Expect<Equal<typeof safeParseJson, (text: string) => ParseResult>>,
];`,
    tests: [
      test('Parses valid JSON', js`_fn(typeof safeParseJson, 'safeParseJson');
_eq(safeParseJson('{"a": 1}'), { ok: true, value: { a: 1 } }, 'an object');
_eq(safeParseJson('[1, 2]'), { ok: true, value: [1, 2] }, 'an array');
_eq(safeParseJson('null'), { ok: true, value: null }, 'null');`),
      test('Invalid JSON gives an error result instead of throwing', js`let r;
try { r = safeParseJson('{oops'); } catch (e) { throw new Error('safeParseJson threw: catch the error and return { ok: false, error }'); }
_eq(r && r.ok, false, 'ok');
assert(typeof r.error === 'string' && r.error !== '', 'error should be the error message');
assert(!('value' in r), 'a failed result has no value');`),
    ],
    hints: ['Wrap `JSON.parse` in `try { … } catch (error) { … }`.', 'In strict mode the caught `error` is `unknown`: check `error instanceof Error` before reading `.message`.'],
  }),
  q({
    n: 25, title: 'Split into modules', slug: 'modules', topic: 'modules', minutes: 12,
    summary: 'Export a typed function from one file and import it in another.',
    question: 'Split a small TypeScript program into modules and import a typed function from one module into another.',
    details: [
      'In **prices.ts**, `export` the `CartItem` interface and a function `cartTotal(items: CartItem[]): number` (price × quantity, added up)',
      'In **main.ts**, `import` both from `"./prices"`, create a cart with at least two items, and `export const total = cartTotal(cart);`',
    ],
    example: js`// prices.ts
export function cartTotal(items: CartItem[]): number { … }

// main.ts
import { cartTotal, CartItem } from './prices';`,
    starter: js`// Import CartItem and cartTotal from "./prices", build a cart,
// then export the total: export const total = cartTotal(cart);
`,
    solution: js`import { CartItem, cartTotal } from './prices';

const cart: CartItem[] = [
  { name: 'Notebook', price: 4.5, quantity: 2 },
  { name: 'Pen', price: 1.25, quantity: 4 },
];

export const total = cartTotal(cart);
console.log(\`Total: $\${total.toFixed(2)}\`);`,
    files: [{
      name: 'prices.ts',
      starter: js`interface CartItem {
  name: string;
  price: number;
  quantity: number;
}

// Export CartItem and this function
function cartTotal(items: CartItem[]): number {
  return 0;
}`,
      solution: js`export interface CartItem {
  name: string;
  price: number;
  quantity: number;
}

export function cartTotal(items: CartItem[]): number {
  let total = 0;
  for (const item of items) {
    total += item.price * item.quantity;
  }
  return total;
}`,
    }],
    tests: [
      test('prices.ts exports cartTotal', js`assert(typeof __load === 'function', 'main.ts should import from "./prices": import { cartTotal, CartItem } from "./prices";');
const prices = __load('./prices');
assert(typeof prices.cartTotal === 'function', 'Export cartTotal from prices.ts');
_eq(prices.cartTotal([{ name: 'A', price: 2, quantity: 3 }, { name: 'B', price: 0.5, quantity: 2 }]), 7, 'cartTotal of 2×3 + 0.5×2');
_eq(prices.cartTotal([]), 0, 'cartTotal([])');`),
      test('main.ts exports the total of its cart', js`assert(typeof __load === 'function', 'main.ts should import from "./prices"');
const main = __load('./main');
assert(typeof main.total === 'number', 'Export the total from main.ts: export const total = cartTotal(cart);');
assert(main.total > 0, 'The cart should have at least two items with a price');`),
    ],
    hints: ['Put `export` in front of a declaration to share it: `export function cartTotal(…)`.', 'Import with the file name, without `.ts`: `import { cartTotal } from \'./prices\';`.'],
  }),
];
