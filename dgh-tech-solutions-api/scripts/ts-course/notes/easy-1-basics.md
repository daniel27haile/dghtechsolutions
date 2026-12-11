## Level overview

Welcome to the Easy level. TypeScript is JavaScript with types: you describe what kind of value each variable, parameter and result holds, and the editor checks your code before it runs. By the end of this level you will write typed functions, arrays, objects, tuples and unions with confidence.

You need a little JavaScript first: variables, functions, `if`, loops and arrays. If those are new, start with the JavaScript path.

### How the questions work

Every question has one file, **main.ts**. **Run** compiles it and shows what `console.log` prints. **Run tests** calls your functions with different values and checks the answers.

TypeScript runs in **strict mode** here, and **type errors count**. Every question ends with a test called "No type errors" that passes only when the editor shows no red underlines. Your code still runs when it has type errors, so you can experiment, but the question isn't finished until the types are right.

Many questions also have **type checks** at the bottom of main.ts, under "Type checks: leave these lines as they are". They describe the types the question asks for. Don't edit them: when your types are right, their red underlines go away. Two tools appear there:

- `Expect<Equal<A, B>>` is an error until type `A` is exactly type `B`.
- `// @ts-expect-error` above a line says "this line *should* be an error". If it isn't (for example because a parameter is `any`), you get an error instead.

## What you will learn

- Type annotations for variables, parameters and return values
- Type inference: when TypeScript works the type out for you
- The basic types: `string`, `number`, `boolean`, `undefined`, `null`
- Optional and default parameters, arrow functions
- Literal types such as `'even' | 'odd'`
- Arrays, object types, interfaces, tuples and unions (in the next note)

## Annotations and inference

```ts
const city: string = 'Lisbon';
let population: number = 545_000;
let isCapital: boolean = true;
```

The annotation goes after the name. Often you don't need it, because TypeScript **infers** the type from the value:

```ts
let count = 0;        // number
const name = 'Ada';   // 'Ada': a const can never change, so its type is that exact string
```

Annotate when you want to be explicit, when there is no value yet, and always on function parameters.

## Typed functions

```ts
function add(a: number, b: number): number {
  return a + b;
}

const square = (n: number): number => n * n;
```

Every parameter needs a type in strict mode. Without one it would be `any`, and TypeScript reports "Parameter 'a' implicitly has an 'any' type". The return type after the brackets is optional, because it can be inferred, but writing it makes TypeScript check every `return` against it.

Calling a function with the wrong type is now an error before the code runs:

```ts
add('2', 3);   // Argument of type 'string' is not assignable to parameter of type 'number'
```

### Optional and default parameters

```ts
function fullName(first: string, last: string, middle?: string): string {
  return middle ? `${first} ${middle} ${last}` : `${first} ${last}`;
}

function greet(name: string, greeting = 'Hello'): string {
  return `${greeting}, ${name}!`;
}
```

`middle?: string` may be left out; inside the function its type is `string | undefined`, so check it before you use it. Optional parameters go after the required ones. A default value makes a parameter optional and gives it a type at the same time.

### Errors

```ts
function rectangleArea(width: number, height: number): number {
  if (width < 0 || height < 0) {
    throw new Error('Sides cannot be negative');
  }
  return width * height;
}
```

Types catch the wrong *kind* of value; checks like this catch wrong values of the right kind.

## Literal types

A type can be one exact value. Join several with `|` and you get a precise list of allowed values:

```ts
function evenOrOdd(n: number): 'even' | 'odd' {
  return n % 2 === 0 ? 'even' : 'odd';
}
```

Returning `'Even'` or `'neither'` from this function is now a type error. You'll use this idea everywhere: statuses, modes, event names.

## any and unknown

`any` switches type checking off for a value: anything goes, and mistakes slip through. Avoid it. The type checks in these questions catch `any` where a real type was asked for. When you truly don't know a type yet, use `unknown`: TypeScript then makes you check the value before you use it.

```figure ts-type-sets
```
