## Arrays

```ts
const scores: number[] = [90, 85, 77];
const names: Array<string> = ['Ada', 'Alan'];   // the same thing, another spelling

function sum(values: number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}
```

An empty array needs an annotation (`const result: number[] = []`); otherwise TypeScript doesn't know what goes in it.

When a function might have no answer, say so in the return type:

```ts
function largest(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  // ...
}
```

Callers then have to handle `undefined` before using the result as a number. That's the point: the type reminds them.

## Strings, character by character

```ts
for (const char of 'hi 👋') {
  console.log(char);   // "h", "i", " ", "👋"
}
```

`for…of` gives real characters: an emoji counts as one, even though `.length` counts it as two. Strings can't be changed in place; build a new one instead (`result = char + result` reverses).

## Object types

Describe the shape of an object with a **type alias** or an **interface**:

```ts
type Book = {
  title: string;
  author: string;
  year: number;
};

interface Product {
  name: string;
  price: number;
  description?: string;   // optional
}

const pen: Product = { name: 'Pen', price: 1.5 };
```

Both work for objects; interfaces can be extended (`interface Car extends Vehicle`), and type aliases can name any type, including unions. Pick one style and be consistent; these questions say which one to use.

TypeScript checks object literals strictly: a missing required property, a property of the wrong type, or a property the type doesn't have are all errors.

```ts
function describeProduct(product: Product): string {
  const text = `${product.name}: $${product.price.toFixed(2)}`;
  return product.description ? `${text} - ${product.description}` : text;
}
```

## Tuples

A tuple is an array with a fixed length and a type for each position:

```ts
type UserRow = [number, string, boolean];   // id, name, active
const user: UserRow = [1, 'Ada', true];
const [id, name, active] = user;            // destructuring names each part
```

`['Ada', 1, true]` is an error: the order matters.

## Unions and narrowing

A **union** says "one of these types":

```ts
function toText(value: string | number): string {
  if (typeof value === 'number') {
    return value.toString();   // here value is a number
  }
  return value;                // here it can only be a string
}
```

Inside the union you can only use what every member has. A check like `typeof value === 'number'` **narrows** the type: TypeScript knows which member you have in each branch. You'll meet more ways to narrow in the Medium level.

```figure ts-narrowing
```

## Unions of literals and switch

```ts
type OrderStatus = 'pending' | 'approved' | 'rejected';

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
```

Because the `switch` covers every member of the union, TypeScript knows the function always returns a string. Add `'shipped'` to the union and it reports that the function might not return: the compiler points you to every place that needs updating.

## Putting it together

```ts
interface Student {
  name: string;
  scores: number[];
}

function averageScore(student: Student): number {
  if (student.scores.length === 0) return 0;
  return sum(student.scores) / student.scores.length;
}
```

That's the Easy level in one example: an interface with an array property, a typed function, and a check for the empty case.
