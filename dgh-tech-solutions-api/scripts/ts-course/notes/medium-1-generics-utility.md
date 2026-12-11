## Level overview

The Medium level is about writing code that is reusable *and* precise. Generics let one function or class work with many types without losing track of which one it has. Utility types derive new types from existing ones, so a change in one place flows everywhere. Then come narrowing, classes, async code and modules.

The questions work the same way as in Easy: write **main.ts**, use **Run** and **Run tests**, and finish with no type errors. Leave the type checks at the bottom of the file as they are.

## What you will learn

- Generic functions, interfaces and classes, and generic constraints
- `keyof`, indexed access types (`T[K]`) and `typeof` on values
- The utility types `Pick`, `Partial`, `Readonly`, `Record` and `Omit`
- Narrowing, discriminated unions and exhaustive checks with `never`
- Classes with `private`, `implements` and parameter properties
- Async functions, callbacks, overloads and modules (in the next note)

## Generics

A generic function has a **type parameter**: a placeholder TypeScript fills in each time you call it.

```ts
function first<T>(items: T[]): T | undefined {
  return items.length > 0 ? items[0] : undefined;
}

const n = first([10, 20]);     // number | undefined
const s = first(['a', 'b']);   // string | undefined
```

Compare that with `function first(items: any[]): any`: it runs the same, but `n` would be `any` and every mistake after it would go unnoticed.

Generic interfaces work the same way:

```ts
interface Box<T> {
  value: T;
}

const nameBox: Box<string> = { value: 'Ada' };
```

Using one type parameter for several arguments links them: `combine<T>(a: T[], b: T[])` won't accept a number array and a string array together.

```figure ts-generics
```

### Constraints

Sometimes a generic must have something in particular. `extends` sets the minimum:

```ts
function indexById<T extends { id: number }>(items: T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) map.set(item.id, item);   // item.id is allowed
  return map;
}
```

Every `T` is guaranteed an `id`, and `T` still remembers everything else about the items.

## keyof and indexed access

`keyof T` is the union of a type's property names; `T[K]` is the type of one property:

```ts
type User = { name: string; age: number };
type Keys = keyof User;        // 'name' | 'age'
type Age = User['age'];        // number

function getValue<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}

getValue({ name: 'Ada', age: 36 }, 'age');     // number
getValue({ name: 'Ada', age: 36 }, 'email');   // error: not a key
```

`typeof` turns a value into a type, so you can use the keys of a real object:

```ts
const settings = { theme: 'dark', fontSize: 14 };
type Settings = typeof settings;          // { theme: string; fontSize: number }
type SettingKey = keyof typeof settings;  // 'theme' | 'fontSize'
```

## Utility types

TypeScript ships with types that transform other types:

```ts
interface User { id: number; name: string; email: string; isAdmin: boolean }

type UserPreview = Pick<User, 'id' | 'name'>;    // only those properties
type UserWithoutEmail = Omit<User, 'email'>;     // everything except email
type UserUpdate = Partial<User>;                 // every property optional
type FrozenUser = Readonly<User>;                // every property readonly
type Scores = Record<string, number>;            // string keys, number values
```

Two things to remember:

- These types only exist while TypeScript checks your code. `Pick` doesn't remove the email from an object at runtime; build a new object with just the fields you want. `Readonly` doesn't stop changes at runtime; `Object.freeze` does.
- `Record<Environment, Config>` with a union of keys requires an entry for **every** key, which is a cheap way to make sure nothing is forgotten.

Spread is the usual way to apply a `Partial` update without changing the original:

```ts
function updateUser(user: User, changes: Partial<User>): User {
  return { ...user, ...changes };
}
```

```figure ts-mapped
```

## Sorting by a key

Generics and `keyof` combine nicely. This sort only accepts keys whose values can be compared:

```ts
function sortBy<K extends PropertyKey, T extends Record<K, string | number>>(items: T[], key: K): T[] {
  return [...items].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0));
}
```

`[...items]` copies first, because `sort` changes the array it's called on.
