/** TypeScript Advanced level, questions 1–13: Result types, recursive, conditional, mapped and template literal types, typed emitters, compose and pipe. */
import { js, question, test } from './build';
import type { TsSpec } from './build';

const q = (s: TsSpec) => question('Advanced', s);

export const advancedPart1 = [
  q({
    n: 1, title: 'A Result type', slug: 'result-type', topic: 'generics', minutes: 15,
    summary: 'Model success or failure as a value instead of an exception.',
    question: 'Create a generic Result<T, E> type that represents either a successful value or an error.',
    details: [
      'Define `type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }`',
      'Write `ok<T>(value: T): Result<T, never>` and `err<E>(error: E): Result<never, E>` to build each case',
      'Write `unwrapOr<T, E>(result: Result<T, E>, fallback: T): T` that returns the value, or the fallback for an error',
    ],
    example: js`const good: Result<number, string> = ok(42);
const bad: Result<number, string> = err('not a number');
unwrapOr(bad, 0);  // 0`,
    starter: js`type Result<T, E> = any;

function ok(value: any): any {
  return undefined;
}

function err(error: any): any {
  return undefined;
}

function unwrapOr(result: any, fallback: any): any {
  return fallback;
}

console.log(ok(42), err('oops'));`,
    solution: js`type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.ok ? result.value : fallback;
}

console.log(ok(42), err('oops'));`,
    checks: js`type _checks = [
  Expect<Equal<Result<number, string>, { ok: true; value: number } | { ok: false; error: string }>>,
  Expect<Equal<ReturnType<typeof ok<number>>, Result<number, never>>>,
  Expect<Equal<ReturnType<typeof err<Error>>, Result<never, Error>>>,
];

(() => {
  const r: Result<number, string> = ok(1);
  const n: number = unwrapOr(r, 0);
  // @ts-expect-error: the fallback must have the value's type
  unwrapOr(r, 'zero');
});`,
    tests: [
      test('ok and err build each case', js`_fn(typeof ok, 'ok');
_fn(typeof err, 'err');
_eq(ok(42), { ok: true, value: 42 }, 'ok(42)');
_eq(err('oops'), { ok: false, error: 'oops' }, "err('oops')");`),
      test('unwrapOr', js`_fn(typeof unwrapOr, 'unwrapOr');
_eq(unwrapOr(ok(5), 0), 5, 'unwrapOr(ok(5), 0)');
_eq(unwrapOr(err('x'), 0), 0, "unwrapOr(err('x'), 0)");
_eq(unwrapOr(ok(0), 9), 0, 'unwrapOr(ok(0), 9) (0 is a real value)');`),
    ],
    hints: ['`never` is the empty type: `Result<number, never>` can be used wherever a `Result<number, string>` is expected.', 'Check `result.ok`, not the value: `0` and `\'\'` are real values.'],
  }),
  q({
    n: 2, title: 'Validate an email', slug: 'validate-email', topic: 'generics', minutes: 15,
    summary: 'Return a Result instead of throwing, so callers must handle the error case.',
    question: 'Write a function that returns a Result when validating an email address.',
    details: [
      'Write `validateEmail(input: string): Result<string, string>` (the `Result` type is in the starter)',
      'Trim the input and make it lower case; a valid email is returned as `{ ok: true, value }`',
      'Return `{ ok: false, error }` with these messages: `"Email is required"` (empty), `"Email must contain exactly one @"`, `"Email must not contain spaces"`, `"Email needs a name before the @"`, `"Email domain must contain a dot"` (after the @, with text on both sides of a dot)',
    ],
    example: js`validateEmail('  Ada@Example.COM ');  // { ok: true, value: 'ada@example.com' }
validateEmail('ada.example.com');     // { ok: false, error: 'Email must contain exactly one @' }`,
    starter: js`type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function validateEmail(input: string): Result<string, string> {
  return { ok: true, value: input };
}

console.log(validateEmail('  Ada@Example.COM '));`,
    solution: js`type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function validateEmail(input: string): Result<string, string> {
  const email = input.trim().toLowerCase();
  if (email === '') {
    return { ok: false, error: 'Email is required' };
  }
  const parts = email.split('@');
  if (parts.length !== 2) {
    return { ok: false, error: 'Email must contain exactly one @' };
  }
  if (/\s/.test(email)) {
    return { ok: false, error: 'Email must not contain spaces' };
  }
  const [name, domain] = parts;
  if (name === '') {
    return { ok: false, error: 'Email needs a name before the @' };
  }
  const dot = domain.indexOf('.');
  if (dot <= 0 || dot === domain.length - 1) {
    return { ok: false, error: 'Email domain must contain a dot' };
  }
  return { ok: true, value: email };
}

const result = validateEmail('  Ada@Example.COM ');
console.log(result.ok ? result.value : result.error);`,
    tests: [
      test('Valid emails are trimmed and lower-cased', js`_fn(typeof validateEmail, 'validateEmail');
_eq(validateEmail('  Ada@Example.COM '), { ok: true, value: 'ada@example.com' }, "validateEmail('  Ada@Example.COM ')");
_eq(validateEmail('a.b@mail.co.uk'), { ok: true, value: 'a.b@mail.co.uk' }, "validateEmail('a.b@mail.co.uk')");`),
      test('Missing or extra @, spaces, empty input', js`_eq(validateEmail('   '), { ok: false, error: 'Email is required' }, 'blank input');
_eq(validateEmail('ada.example.com'), { ok: false, error: 'Email must contain exactly one @' }, 'no @');
_eq(validateEmail('a@b@c.com'), { ok: false, error: 'Email must contain exactly one @' }, 'two @');
_eq(validateEmail('ada lovelace@example.com'), { ok: false, error: 'Email must not contain spaces' }, 'a space');`),
      test('Name and domain', js`_eq(validateEmail('@example.com'), { ok: false, error: 'Email needs a name before the @' }, 'no name');
_eq(validateEmail('ada@localhost'), { ok: false, error: 'Email domain must contain a dot' }, 'no dot');
_eq(validateEmail('ada@.com'), { ok: false, error: 'Email domain must contain a dot' }, 'dot at the start');
_eq(validateEmail('ada@example.'), { ok: false, error: 'Email domain must contain a dot' }, 'dot at the end');`),
    ],
    hints: ['Normalise first (`trim().toLowerCase()`), then check the rules in the order they are listed.', '`email.split(\'@\')` gives exactly 2 parts when there is exactly one @.'],
  }),
  q({
    n: 3, title: 'DeepReadonly', slug: 'deep-readonly', topic: 'recursive types', minutes: 20,
    summary: 'A recursive mapped type, matched by a recursive Object.freeze at runtime.',
    question: 'Create a recursive type that makes every nested property of an object read-only.',
    details: [
      'Define `type DeepReadonly<T>`: every property at every depth is `readonly`, and arrays become `readonly` arrays',
      'Functions stay as they are; strings, numbers and other primitives too',
      'Write `deepFreeze<T>(value: T): DeepReadonly<T>` that freezes the object and every object or array inside it',
    ],
    example: js`const config = deepFreeze({ server: { ports: [80, 443] } });
config.server.ports.push(8080);  // red underline, and a TypeError at runtime`,
    starter: js`type DeepReadonly<T> = T;

function deepFreeze<T>(value: T): DeepReadonly<T> {
  return value;
}

console.log(deepFreeze({ server: { ports: [80, 443] } }));`,
    solution: js`type DeepReadonly<T> = T extends (...args: any[]) => any
  ? T
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (typeof value === 'object' && value !== null) {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}

console.log(deepFreeze({ server: { ports: [80, 443] } }));`,
    checks: js`type Config = { name: string; server: { host: string; ports: number[] }; onStart: () => void };
type _checks = [
  Expect<Equal<DeepReadonly<Config>, {
    readonly name: string;
    readonly server: { readonly host: string; readonly ports: readonly number[] };
    readonly onStart: () => void;
  }>>,
  Expect<Equal<DeepReadonly<string>, string>>,
];`,
    tests: [
      test('Freezes every level', js`_fn(typeof deepFreeze, 'deepFreeze');
const c = deepFreeze({ name: 'app', server: { host: 'x', ports: [80, 443] } });
assert(Object.isFrozen(c), 'the object itself should be frozen');
assert(Object.isFrozen(c.server), 'nested objects should be frozen');
assert(Object.isFrozen(c.server.ports), 'nested arrays should be frozen');`),
      test('Returns the same value and leaves primitives alone', js`const o = { a: 1 };
assert(deepFreeze(o) === o, 'return the object you were given');
_eq(deepFreeze(5), 5, 'deepFreeze(5)');
_eq(deepFreeze(null), null, 'deepFreeze(null)');`),
    ],
    hints: [
      'Start with the mapped type `{ readonly [K in keyof T]: DeepReadonly<T[K]> }` and call it for each property.',
      'Check for functions **before** objects: functions are objects too, and mapping over one loses its call signature.',
      'A mapped type over an array type gives an array type back, so `readonly` arrays come for free.',
    ],
  }),
  q({
    n: 4, title: 'DeepPartial', slug: 'deep-partial', topic: 'recursive types', minutes: 20,
    summary: 'Make nested properties optional, then apply a nested patch.',
    question: 'Create a recursive type that makes every nested property of an object optional.',
    details: [
      'Define `type DeepPartial<T>`: every property at every depth is optional',
      'Arrays and functions are replaced as a whole, not made partial inside',
      'Write `applyPatch(settings: Settings, patch: DeepPartial<Settings>): Settings` that returns a **new** settings object with the patch merged in at every level',
    ],
    example: js`applyPatch(defaults, { editor: { fontSize: 16 } });
// everything from defaults, with editor.fontSize changed`,
    starter: js`interface Settings {
  theme: { mode: 'light' | 'dark'; accent: string };
  editor: { fontSize: number; tabSize: number; plugins: string[] };
}

type DeepPartial<T> = T;

function applyPatch(settings: Settings, patch: DeepPartial<Settings>): Settings {
  return settings;
}

const defaults: Settings = {
  theme: { mode: 'light', accent: 'blue' },
  editor: { fontSize: 14, tabSize: 2, plugins: ['git'] },
};
console.log(applyPatch(defaults, { editor: { fontSize: 16 } }));`,
    solution: js`interface Settings {
  theme: { mode: 'light' | 'dark'; accent: string };
  editor: { fontSize: number; tabSize: number; plugins: string[] };
}

type DeepPartial<T> = T extends (...args: any[]) => any
  ? T
  : T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

function applyPatch(settings: Settings, patch: DeepPartial<Settings>): Settings {
  return {
    theme: { ...settings.theme, ...patch.theme },
    editor: { ...settings.editor, ...patch.editor },
  } as Settings;
}

const defaults: Settings = {
  theme: { mode: 'light', accent: 'blue' },
  editor: { fontSize: 14, tabSize: 2, plugins: ['git'] },
};
console.log(applyPatch(defaults, { editor: { fontSize: 16 } }));`,
    checks: js`type _checks = [
  Expect<Equal<DeepPartial<{ a: { b: number; c: string[] } }>, { a?: { b?: number; c?: string[] } }>>,
  Expect<Equal<DeepPartial<number>, number>>,
];

(() => {
  const patch: DeepPartial<Settings> = { theme: { mode: 'dark' } };
  // @ts-expect-error: the mode must still be light or dark
  const bad: DeepPartial<Settings> = { theme: { mode: 'blue' } };
});`,
    tests: [
      test('Merges nested changes', js`_fn(typeof applyPatch, 'applyPatch');
const d = { theme: { mode: 'light', accent: 'blue' }, editor: { fontSize: 14, tabSize: 2, plugins: ['git'] } };
_eq(applyPatch(d, { editor: { fontSize: 16 } }), { theme: { mode: 'light', accent: 'blue' }, editor: { fontSize: 16, tabSize: 2, plugins: ['git'] } }, 'fontSize 16');
_eq(applyPatch(d, { theme: { mode: 'dark' }, editor: { plugins: [] } }), { theme: { mode: 'dark', accent: 'blue' }, editor: { fontSize: 14, tabSize: 2, plugins: [] } }, 'dark mode, no plugins');
_eq(applyPatch(d, {}), d, 'an empty patch');`),
      test('Returns a new object and leaves the settings alone', js`const d = { theme: { mode: 'light', accent: 'blue' }, editor: { fontSize: 14, tabSize: 2, plugins: ['git'] } };
const out = applyPatch(d, { theme: { accent: 'red' } });
assert(out !== d && out.theme !== d.theme, 'Return new objects');
_eq(d.theme.accent, 'blue', 'the original accent');`),
    ],
    hints: ['Same shape as DeepReadonly, with `?` instead of `readonly`.', 'Handle arrays before objects so `string[]` stays `string[]` instead of becoming an object of optional indexes.'],
  }),
  q({
    n: 5, title: 'Array item type', slug: 'element-type', topic: 'conditional types', minutes: 12,
    summary: 'A conditional type that looks inside an array type.',
    question: 'Write a conditional type that extracts the item type from an array.',
    details: [
      'Define `type ElementType<T>`: for an array (or readonly array) it is the item type, otherwise `never`',
      'Write `firstOr<T extends readonly unknown[]>(items: T, fallback: ElementType<T>): ElementType<T>`',
    ],
    example: js`type A = ElementType<string[]>;           // string
type B = ElementType<readonly (1 | 2)[]>;  // 1 | 2
type C = ElementType<number>;              // never`,
    starter: js`type ElementType<T> = T;

function firstOr<T extends readonly unknown[]>(items: T, fallback: ElementType<T>): ElementType<T> {
  return fallback;
}

console.log(firstOr([3, 4], 0));`,
    solution: js`type ElementType<T> = T extends readonly unknown[] ? T[number] : never;

function firstOr<T extends readonly unknown[]>(items: T, fallback: ElementType<T>): ElementType<T> {
  return items.length > 0 ? items[0] as ElementType<T> : fallback;
}

console.log(firstOr([3, 4], 0));`,
    checks: js`type _checks = [
  Expect<Equal<ElementType<string[]>, string>>,
  Expect<Equal<ElementType<readonly (1 | 2)[]>, 1 | 2>>,
  Expect<Equal<ElementType<(string | boolean)[]>, string | boolean>>,
  Expect<Equal<ElementType<number>, never>>,
];`,
    tests: [
      test('firstOr', js`_fn(typeof firstOr, 'firstOr');
_eq(firstOr([3, 4], 0), 3, 'firstOr([3, 4], 0)');
_eq(firstOr([], 'none'), 'none', "firstOr([], 'none')");`),
    ],
    hints: ['`T extends readonly unknown[] ? … : never` checks "is T an array?". `readonly unknown[]` matches mutable arrays too.', '`T[number]` is the type you get by indexing an array with a number: its item type.'],
  }),
  q({
    n: 6, title: 'Resolved Promise type', slug: 'unwrap-promise', topic: 'conditional types', minutes: 15,
    summary: 'Use infer to pull the value type out of a Promise, even nested ones.',
    question: 'Write a conditional type that extracts the resolved value type from a Promise.',
    details: [
      'Define `type Unwrap<T>` **without** the built-in `Awaited`',
      '`Unwrap<Promise<string>>` is `string`; nested promises unwrap fully; a non-promise type stays as it is',
      'Write `async function settle<T>(value: T | Promise<T>): Promise<Unwrap<T>>` that awaits the value and returns it',
    ],
    example: js`type A = Unwrap<Promise<string>>;           // string
type B = Unwrap<Promise<Promise<number[]>>>;  // number[]
type C = Unwrap<boolean>;                     // boolean`,
    starter: js`type Unwrap<T> = T;

async function settle<T>(value: T | Promise<T>): Promise<Unwrap<T>> {
  return undefined as Unwrap<T>;
}

settle(Promise.resolve(42)).then(v => console.log(v));`,
    solution: js`type Unwrap<T> = T extends Promise<infer U> ? Unwrap<U> : T;

async function settle<T>(value: T | Promise<T>): Promise<Unwrap<T>> {
  return (await value) as Unwrap<T>;
}

settle(Promise.resolve(42)).then(v => console.log(v));`,
    checks: js`type _checks = [
  Expect<Equal<Unwrap<Promise<string>>, string>>,
  Expect<Equal<Unwrap<Promise<Promise<number[]>>>, number[]>>,
  Expect<Equal<Unwrap<boolean>, boolean>>,
  Expect<Equal<Unwrap<Promise<{ id: number }>>, { id: number }>>,
];`,
    tests: [
      test('settle awaits the value', js`_fn(typeof settle, 'settle');
_eq(await settle(Promise.resolve(42)), 42, 'settle(Promise.resolve(42))');
_eq(await settle('plain'), 'plain', "settle('plain')");`),
    ],
    hints: ['`T extends Promise<infer U> ? … : T` names the type inside the promise `U`.', 'Call `Unwrap<U>` again in the true branch to unwrap promises inside promises.'],
  }),
  q({
    n: 7, title: 'Return type with infer', slug: 'my-return-type', topic: 'conditional types', minutes: 12,
    summary: 'Rebuild ReturnType yourself.',
    question: 'Use infer to create a type that extracts the return type of a function.',
    details: [
      'Define `type MyReturnType<T>` **without** the built-in `ReturnType`: the return type for a function type, otherwise `never`',
      'Write `callAll<F extends () => unknown>(fns: F[]): MyReturnType<F>[]` that calls each function and collects the results',
    ],
    example: js`type A = MyReturnType<() => string>;             // string
type B = MyReturnType<(a: number) => boolean>;   // boolean
callAll([() => 1, () => 2]);                     // [1, 2], number[]`,
    starter: js`type MyReturnType<T> = T;

function callAll<F extends () => unknown>(fns: F[]): MyReturnType<F>[] {
  return [];
}

console.log(callAll([() => 1, () => 2]));`,
    solution: js`type MyReturnType<T> = T extends (...args: any[]) => infer R ? R : never;

function callAll<F extends () => unknown>(fns: F[]): MyReturnType<F>[] {
  return fns.map(fn => fn() as MyReturnType<F>);
}

console.log(callAll([() => 1, () => 2]));`,
    checks: js`type _checks = [
  Expect<Equal<MyReturnType<() => string>, string>>,
  Expect<Equal<MyReturnType<(a: number, b: string) => boolean>, boolean>>,
  Expect<Equal<MyReturnType<() => Promise<void>>, Promise<void>>>,
  Expect<Equal<MyReturnType<string>, never>>,
];`,
    tests: [
      test('callAll calls every function in order', js`_fn(typeof callAll, 'callAll');
_eq(callAll([() => 1, () => 2, () => 3]), [1, 2, 3], 'callAll([() => 1, () => 2, () => 3])');
_eq(callAll([]), [], 'callAll([])');`),
    ],
    hints: ['Match any function with `(...args: any[]) => infer R` and return `R`.'],
  }),
  q({
    n: 8, title: 'Nullable fields', slug: 'nullable', topic: 'mapped types', minutes: 12,
    summary: 'A mapped type that changes every property\'s type.',
    question: 'Create a mapped type that converts every property in an object to a nullable version.',
    details: [
      'Define `type Nullable<T>`: every property of `T` can also be `null`',
      'Write `blankForm<T extends object>(form: T): Nullable<T>` that returns a new object with the same keys, all set to `null`',
    ],
    example: js`type Form = { name: string; age: number };
type Blank = Nullable<Form>;  // { name: string | null; age: number | null }`,
    starter: js`type Nullable<T> = T;

function blankForm<T extends object>(form: T): Nullable<T> {
  return form;
}

console.log(blankForm({ name: 'Ada', age: 36 }));`,
    solution: js`type Nullable<T> = { [K in keyof T]: T[K] | null };

function blankForm<T extends object>(form: T): Nullable<T> {
  const blank = {} as Nullable<T>;
  for (const key of Object.keys(form) as (keyof T)[]) {
    blank[key] = null;
  }
  return blank;
}

console.log(blankForm({ name: 'Ada', age: 36 }));`,
    checks: js`type _checks = [
  Expect<Equal<Nullable<{ name: string; age: number }>, { name: string | null; age: number | null }>>,
  Expect<Equal<Nullable<{ tags?: string[] }>, { tags?: string[] | null }>>,
];`,
    tests: [
      test('Every field becomes null', js`_fn(typeof blankForm, 'blankForm');
_eq(blankForm({ name: 'Ada', age: 36 }), { name: null, age: null }, 'blankForm({ name, age })');
_eq(blankForm({}), {}, 'blankForm({})');`),
      test('Returns a new object', js`const f = { a: 1 };
const out = blankForm(f);
assert(out !== f, 'Return a new object');
_eq(f, { a: 1 }, 'the original form');`),
    ],
    hints: ['`{ [K in keyof T]: … }` makes one property for each key of `T`.', 'A homomorphic mapped type keeps `?` and `readonly` from the original.'],
  }),
  q({
    n: 9, title: 'Optional by key', slug: 'partial-by', topic: 'mapped types', minutes: 15,
    summary: 'Combine Omit, Pick and Partial to make only some properties optional.',
    question: 'Create a mapped type that makes selected properties of a type optional while leaving the rest required.',
    details: [
      'Define `type PartialBy<T, K extends keyof T>`: the keys in `K` become optional, all others stay required',
      'Write `createUser(input: PartialBy<User, \'role\' | \'active\'>): User` that fills in `role: \'member\'` and `active: true` when they are missing',
    ],
    example: js`createUser({ id: 1, name: 'Ada' });
// { id: 1, name: 'Ada', role: 'member', active: true }`,
    starter: js`interface User {
  id: number;
  name: string;
  role: 'admin' | 'member';
  active: boolean;
}

type PartialBy<T, K extends keyof T> = T;

function createUser(input: PartialBy<User, 'role' | 'active'>): User {
  return input as User;
}

console.log(createUser({ id: 1, name: 'Ada', role: 'member', active: true }));`,
    solution: js`interface User {
  id: number;
  name: string;
  role: 'admin' | 'member';
  active: boolean;
}

type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

function createUser(input: PartialBy<User, 'role' | 'active'>): User {
  return { role: 'member', active: true, ...input };
}

console.log(createUser({ id: 1, name: 'Ada' }));`,
    checks: js`type _checks = [
  Expect<Equal<Flat<PartialBy<User, 'role' | 'active'>>, { id: number; name: string; role?: 'admin' | 'member'; active?: boolean }>>,
  Expect<Equal<Flat<PartialBy<User, 'id'>>, { id?: number; name: string; role: 'admin' | 'member'; active: boolean }>>,
];

(() => {
  // @ts-expect-error: the name is still required
  createUser({ id: 1 });
});`,
    tests: [
      test('Fills in the defaults', js`_fn(typeof createUser, 'createUser');
_eq(createUser({ id: 1, name: 'Ada' }), { id: 1, name: 'Ada', role: 'member', active: true }, 'no role or active');`),
      test('Keeps values that are given', js`_eq(createUser({ id: 2, name: 'Alan', role: 'admin', active: false }), { id: 2, name: 'Alan', role: 'admin', active: false }, 'role and active given');`),
    ],
    hints: ['Split the type in two: `Omit<T, K>` (still required) and `Partial<Pick<T, K>>` (now optional), then join them with `&`.', 'Spread the input **after** the defaults so given values win.'],
  }),
  q({
    n: 10, title: 'Event name types', slug: 'template-literal-events', topic: 'template literal types', minutes: 12,
    summary: 'Build string types from other string types.',
    question: 'Create a template literal type for event names such as "user:created" and "user:deleted".',
    details: [
      'Define `type Entity = \'user\' | \'order\'`, `type Action = \'created\' | \'deleted\'` and `type EventName` built from them with a template literal type',
      'Write `isEventName(value: string): value is EventName`, a type guard that checks a string at runtime',
    ],
    example: js`type EventName = \`\${Entity}:\${Action}\`;  // 'user:created' | 'user:deleted' | 'order:created' | 'order:deleted'`,
    starter: js`type Entity = 'user' | 'order';
type Action = 'created' | 'deleted';
type EventName = string;

function isEventName(value: string): boolean {
  return false;
}

console.log(isEventName('user:created'));`,
    solution: js`type Entity = 'user' | 'order';
type Action = 'created' | 'deleted';
type EventName = \`\${Entity}:\${Action}\`;

const ENTITIES: Entity[] = ['user', 'order'];
const ACTIONS: Action[] = ['created', 'deleted'];

function isEventName(value: string): value is EventName {
  const [entity, action, ...rest] = value.split(':');
  return rest.length === 0
    && ENTITIES.includes(entity as Entity)
    && ACTIONS.includes(action as Action);
}

console.log(isEventName('user:created'));`,
    checks: js`type _checks = [
  Expect<Equal<EventName, 'user:created' | 'user:deleted' | 'order:created' | 'order:deleted'>>,
];

(() => {
  const input: string = 'order:deleted';
  if (isEventName(input)) {
    const name: EventName = input;  // the type guard narrows input
  }
  // @ts-expect-error: "user:updated" is not an event
  const updated: EventName = 'user:updated';
});`,
    tests: [
      test('Accepts the four event names', js`_fn(typeof isEventName, 'isEventName');
for (const v of ['user:created', 'user:deleted', 'order:created', 'order:deleted']) _eq(isEventName(v), true, "isEventName('" + v + "')");`),
      test('Rejects other strings', js`for (const v of ['user:updated', 'cart:created', 'user', 'user:created:extra', '', 'USER:CREATED']) _eq(isEventName(v), false, "isEventName('" + v + "')");`),
    ],
    hints: ['A template literal **type** combines every member of each union: `` `${Entity}:${Action}` `` gives four names.', 'A return type of `value is EventName` makes the function a type guard: inside `if (isEventName(x))`, `x` is an `EventName`.'],
  }),
  q({
    n: 11, title: 'Typed event emitter', slug: 'typed-emitter', topic: 'generics', minutes: 25,
    summary: 'An event map ties each event name to the payload its listeners receive.',
    question: 'Build a type-safe event emitter that restricts event names and payloads based on an event map.',
    details: [
      'Write `class TypedEmitter<Events extends object>` where `Events` maps event names to payload types',
      '`on(event, listener)` registers a listener and returns a function that removes it; `emit(event, payload)` calls every listener for that event, in the order they were added',
      'Unknown event names and payloads of the wrong type must be type errors',
    ],
    example: js`type AppEvents = { login: { userId: number }; logout: undefined };
const emitter = new TypedEmitter<AppEvents>();
const off = emitter.on('login', e => console.log(e.userId));
emitter.emit('login', { userId: 1 });
emitter.emit('login', { userId: 'x' });  // red underline
off();`,
    starter: js`class TypedEmitter<Events extends object> {
  on(event: string, listener: (payload: any) => void): () => void {
    return () => {};
  }

  emit(event: string, payload: any): void {}
}

type AppEvents = { login: { userId: number }; logout: undefined };
const emitter = new TypedEmitter<AppEvents>();
emitter.on('login', e => console.log('logged in', e.userId));
emitter.emit('login', { userId: 1 });`,
    solution: js`class TypedEmitter<Events extends object> {
  private listeners: { [K in keyof Events]?: Array<(payload: Events[K]) => void> } = {};

  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void {
    const list = this.listeners[event] ?? [];
    list.push(listener);
    this.listeners[event] = list;
    return () => {
      this.listeners[event] = (this.listeners[event] ?? []).filter(l => l !== listener);
    };
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    for (const listener of [...(this.listeners[event] ?? [])]) {
      listener(payload);
    }
  }
}

type AppEvents = { login: { userId: number }; logout: undefined };
const emitter = new TypedEmitter<AppEvents>();
emitter.on('login', e => console.log('logged in', e.userId));
emitter.emit('login', { userId: 1 });`,
    checks: js`(() => {
  type Events = { login: { userId: number }; message: string };
  const e = new TypedEmitter<Events>();
  e.on('login', payload => { const id: number = payload.userId; });
  e.emit('message', 'hi');
  // @ts-expect-error: userId is a number
  e.emit('login', { userId: 'x' });
  // @ts-expect-error: there is no "signup" event
  e.on('signup', () => {});
  // @ts-expect-error: message payloads are strings
  e.on('message', (payload: number) => {});
});`,
    tests: [
      test('emit calls the listeners with the payload, in order', js`_fn(typeof TypedEmitter, 'TypedEmitter');
const e = new TypedEmitter();
const got = [];
e.on('login', p => got.push('a' + p.userId));
e.on('login', p => got.push('b' + p.userId));
e.on('logout', () => got.push('out'));
e.emit('login', { userId: 1 });
_eq(got, ['a1', 'b1'], 'after emit login');
e.emit('logout', undefined);
_eq(got, ['a1', 'b1', 'out'], 'after emit logout');`),
      test('The function returned by on removes the listener', js`const e = new TypedEmitter();
const got = [];
const off = e.on('ping', v => got.push(v));
e.on('ping', v => got.push('other ' + v));
e.emit('ping', 1);
off();
e.emit('ping', 2);
_eq(got, [1, 'other 1', 'other 2'], 'listeners called');`),
      test('Emitting an event with no listeners is fine', js`const e = new TypedEmitter();
e.emit('nobody', 1);`),
    ],
    hints: [
      'Make the methods generic over the key: `on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void)`.',
      'Store listeners per event in a mapped type: `{ [K in keyof Events]?: Array<(payload: Events[K]) => void> }`.',
      'Loop over a copy of the list in `emit`, so a listener that removes itself doesn\'t skip the next one.',
    ],
  }),
  q({
    n: 12, title: 'Typed compose', slug: 'compose', topic: 'generics', minutes: 15,
    summary: 'Generic types flow from one function into the next.',
    question: 'Create a function composition utility that preserves the input and output types of composed functions.',
    details: [
      'Write `compose(f, g)` that returns a new function: `compose(f, g)(x)` is `f(g(x))` (right to left, like maths)',
      'Its type: `compose<A, B, C>(f: (b: B) => C, g: (a: A) => B): (a: A) => C`',
      'Composing functions whose types don\'t line up must be a type error',
    ],
    example: js`const length = (s: string) => s.length;
const isLong = (n: number) => n > 5;
const isLongText = compose(isLong, length);  // (a: string) => boolean
isLongText('TypeScript');                    // true`,
    starter: js`function compose(f: any, g: any): any {
  return (x: any) => x;
}

const length = (s: string) => s.length;
const isLong = (n: number) => n > 5;
const isLongText = compose(isLong, length);
console.log(isLongText('TypeScript'));`,
    solution: js`function compose<A, B, C>(f: (b: B) => C, g: (a: A) => B): (a: A) => C {
  return (a: A) => f(g(a));
}

const length = (s: string) => s.length;
const isLong = (n: number) => n > 5;
const isLongText = compose(isLong, length);
console.log(isLongText('TypeScript'));`,
    checks: js`type _checks = [Expect<Equal<ReturnType<typeof compose<string, number, boolean>>, (a: string) => boolean>>];

(() => {
  const length = (s: string) => s.length;
  const shout = (s: string) => s.toUpperCase();
  const fn: (a: string) => number = compose(length, shout);
  // @ts-expect-error: length returns a number, but shout needs a string
  compose(shout, length);
});`,
    tests: [
      test('Applies g, then f', js`_fn(typeof compose, 'compose');
const inc = n => n + 1, dbl = n => n * 2;
_eq(compose(inc, dbl)(5), 11, 'compose(inc, dbl)(5) = inc(dbl(5))');
_eq(compose(dbl, inc)(5), 12, 'compose(dbl, inc)(5) = dbl(inc(5))');`),
      test('Works across types', js`const isLongText = compose(n => n > 5, s => s.length);
_eq(isLongText('TypeScript'), true, "isLongText('TypeScript')");
_eq(isLongText('TS'), false, "isLongText('TS')");`),
    ],
    hints: ['Three type parameters: the input `A`, the value in the middle `B`, and the output `C`.'],
  }),
  q({
    n: 13, title: 'Typed pipe', slug: 'pipe', topic: 'generics', minutes: 20,
    summary: 'Overloads give each step of a pipeline its own type.',
    question: 'Create a typed pipe function that passes the result of each function into the next one.',
    details: [
      'Write `pipe(value, ...fns)` for 1 to 4 functions: `pipe(x, f, g)` is `g(f(x))` (left to right)',
      'Use overloads so each function\'s parameter type must match the previous result, and the result type is the last function\'s',
      'With no functions, `pipe(x)` returns `x`',
    ],
    example: js`const label = pipe(
  4,
  n => n * 3,            // 12
  n => n.toFixed(1),     // "12.0"
  s => \`$\${s}\`,          // "$12.0"
);                       // string`,
    starter: js`function pipe(value: any, ...fns: Array<(x: any) => any>): any {
  return value;
}

console.log(pipe(4, (n: number) => n * 3, (n: number) => n.toFixed(1)));`,
    solution: js`function pipe<A>(value: A): A;
function pipe<A, B>(value: A, f1: (a: A) => B): B;
function pipe<A, B, C>(value: A, f1: (a: A) => B, f2: (b: B) => C): C;
function pipe<A, B, C, D>(value: A, f1: (a: A) => B, f2: (b: B) => C, f3: (c: C) => D): D;
function pipe<A, B, C, D, E>(value: A, f1: (a: A) => B, f2: (b: B) => C, f3: (c: C) => D, f4: (d: D) => E): E;
function pipe(value: unknown, ...fns: Array<(x: unknown) => unknown>): unknown {
  let result = value;
  for (const fn of fns) {
    result = fn(result);
  }
  return result;
}

console.log(pipe(4, n => n * 3, n => n.toFixed(1)));`,
    checks: js`(() => {
  const label: string = pipe(4, n => n * 3, n => n.toFixed(1), s => \`$\${s}\`);
  const same: number = pipe(7);
  // @ts-expect-error: the first step receives a number, not a string
  pipe(4, (s: string) => s.length);
  // @ts-expect-error: the result is a string
  const wrong: number = pipe(4, n => String(n));
});`,
    tests: [
      test('Runs the functions left to right', js`_fn(typeof pipe, 'pipe');
_eq(pipe(4, n => n * 3, n => n.toFixed(1), s => '$' + s), '$12.0', 'pipe(4, ×3, toFixed, $)');
_eq(pipe(2, n => n + 1, n => n * 10), 30, 'pipe(2, +1, ×10) = (2 + 1) × 10');`),
      test('No functions returns the value', js`_eq(pipe(7), 7, 'pipe(7)');`),
    ],
    hints: [
      'Write one overload per length, each adding a type parameter: `pipe<A, B, C>(value: A, f1: (a: A) => B, f2: (b: B) => C): C`.',
      'The implementation underneath can use `unknown` and a loop: callers only ever see the overloads.',
    ],
  }),
];
