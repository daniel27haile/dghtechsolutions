## Narrowing

TypeScript follows your checks and narrows a union inside each branch:

```ts
function formatValue(value: string | number): string {
  if (typeof value === 'string') {
    return value.toUpperCase();
  }
  return value.toFixed(2);   // only numbers get here
}
```

The common narrowing checks are `typeof x === 'string'`, `x instanceof Date`, `'doors' in vehicle`, `x === undefined`, and comparing a discriminant (below).

## Discriminated unions

Give each member of a union a property with a different literal value, and TypeScript can tell them apart:

```ts
type RequestState =
  | { status: 'loading' }
  | { status: 'success'; data: string[] }
  | { status: 'error'; message: string };

function renderState(state: RequestState): string {
  switch (state.status) {
    case 'loading': return 'Loading…';
    case 'success': return `Loaded ${state.data.length} item(s)`;   // data exists here
    case 'error':   return `Error: ${state.message}`;
  }
}
```

This models states far better than one object with lots of optional properties: a success *always* has data, and an error *never* does.

```figure state-machine
```

### Exhaustive checks with never

`never` is the type with no values. After every case is handled, the only type left is `never`, and you can use that to make TypeScript remind you of new cases:

```ts
default: {
  const unhandled: never = method;
  throw new Error('Unknown payment method');
}
```

Add a new member to the union and this line stops compiling until you add its `case`.

## Classes

```ts
class BankAccount {
  private balance: number;

  constructor(initialBalance: number = 0) {
    this.balance = initialBalance;
  }

  deposit(amount: number): void {
    if (amount <= 0) throw new Error('Deposit must be more than 0');
    this.balance += amount;
  }

  getBalance(): number {
    return this.balance;
  }
}
```

`private` members can only be used inside the class (TypeScript checks this; JavaScript's `#balance` also hides it at runtime). A **parameter property** declares and sets a property in one go: `constructor(private radius: number) {}`.

`implements` makes a class promise a shape:

```ts
interface Shape { name: string; area(): number }

class Circle implements Shape {
  name = 'circle';
  constructor(private radius: number) {}
  area(): number { return Math.PI * this.radius ** 2; }
}
```

Classes can be generic too: `class Repository<T extends { id: number }>`.

## Async code

An `async` function returns a promise; write its return type as `Promise<T>`:

```ts
async function fetchUser(id: number): Promise<User> {
  const user = users.find(u => u.id === id);
  if (!user) throw new Error(`User ${id} not found`);   // rejects the promise
  return user;                                          // resolves it
}

const user = await fetchUser(1);   // User
```

## Function types and callbacks

A function type looks like an arrow function without a body:

```ts
function greetLater(name: string, callback: (message: string) => void): void {
  callback(`Hello, ${name}!`);
}
```

`void` as a return type means "the caller ignores the result".

## Overloads

Overloads give one function several signatures, so different inputs get different output types:

```ts
function double(value: number): number;
function double(value: string): string;
function double(value: string | number): string | number {
  return typeof value === 'number' ? value * 2 : value.repeat(2);
}

const n = double(4);   // number, not string | number
```

Callers see only the overloads; the last signature (with the body) is the implementation.

## Errors are unknown

In strict mode a caught error is `unknown`, because anything can be thrown. Check it before reading properties:

```ts
try {
  return { ok: true, value: JSON.parse(text) };
} catch (error) {
  return { ok: false, error: error instanceof Error ? error.message : String(error) };
}
```

Returning a result object like this, instead of letting the error escape, makes the failure case part of the type.

## Modules

Each file is a module. `export` shares something, `import` uses it:

```ts
// prices.ts
export interface CartItem { name: string; price: number; quantity: number }
export function cartTotal(items: CartItem[]): number { /* ... */ }

// main.ts
import { CartItem, cartTotal } from './prices';
```

Import your own files with `./name`, without `.ts`. Types and interfaces can be exported and imported like any value.
