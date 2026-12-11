## Level overview

The Advanced level is about programming with types themselves. You'll write types that take other types apart and build new ones, then use them to build tools whose types follow your data exactly: an event emitter, a typed pipeline, a cache, an API client, a state machine and a plugin registry.

Many questions here have two halves: a **type** (checked by the type checks at the bottom of main.ts) and a **function** that uses it (checked by the tests). Both count.

## What you will learn

- Result types: errors as values
- Conditional types and `infer`
- Mapped types and their modifiers (`readonly`, `?`, `-readonly`)
- Recursive types
- Template literal types and type guards
- Generic classes driven by a type map, variadic tuples, overload pipelines (in the next note)

## How the type checks work

```ts
type Expect<T extends true> = T;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
```

`Equal<A, B>` is `true` only when the two types are identical: `string` is not `string | undefined`, and `{ readonly a: number }` is not `{ a: number }`. `Expect` only accepts `true`, so `Expect<Equal<Yours, Expected>>` is an error until your type matches exactly. Some checks use `Flat<T>` to turn an intersection like `A & B` into one object type before comparing.

## Result types

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function validateEmail(input: string): Result<string, string> { /* ... */ }

const result = validateEmail(text);
if (result.ok) {
  send(result.value);
} else {
  show(result.error);
}
```

A function that returns a `Result` can't be used as if it always succeeded: the caller has to check `ok` before touching the value.

## Conditional types

A conditional type picks one of two types, like a ternary for types:

```ts
type IsArray<T> = T extends readonly unknown[] ? true : false;
type ElementType<T> = T extends readonly unknown[] ? T[number] : never;
```

`T[number]` indexes an array type with a number, giving its item type. `readonly unknown[]` matches both mutable and readonly arrays.

When `T` is a union, a conditional type is applied to each member separately (it **distributes**): `ElementType<string[] | number[]>` is `string | number`.

```figure ts-conditional
```

## infer

`infer` names a part of a type so you can use it in the result:

```ts
type MyReturnType<T> = T extends (...args: any[]) => infer R ? R : never;
type Unwrap<T> = T extends Promise<infer U> ? Unwrap<U> : T;
```

`Unwrap` calls itself, so `Unwrap<Promise<Promise<number>>>` is `number`. The built-ins `ReturnType`, `Parameters` and `Awaited` are written exactly like this.

## Mapped types

A mapped type builds an object type key by key:

```ts
type Nullable<T> = { [K in keyof T]: T[K] | null };
type Mutable<T> = { -readonly [K in keyof T]: T[K] };   // removes readonly
type Optional<T> = { [K in keyof T]?: T[K] };           // same as Partial
```

Mapping over `keyof T` keeps each property's `?` and `readonly`. Combine utility types to change only some properties:

```ts
type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
```

## Recursive types

A type can refer to itself, which handles data of any depth:

```ts
type DeepReadonly<T> = T extends (...args: any[]) => any
  ? T
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;
```

Order matters. Functions are objects too, so check them first, or they'd be mapped into plain objects and lose their call signature. A mapped type over an array type gives an array type back, so arrays become `readonly` arrays automatically. To leave arrays untouched instead (as in `DeepPartial`), check `T extends readonly unknown[]` before `object`.

At runtime the matching function walks the data the same way: `deepFreeze` freezes each nested object, then the object itself.

## Template literal types

Template literals work on types too, combining every member of each union:

```ts
type Entity = 'user' | 'order';
type Action = 'created' | 'deleted';
type EventName = `${Entity}:${Action}`;
// 'user:created' | 'user:deleted' | 'order:created' | 'order:deleted'
```

## Type guards

A function returning `value is T` tells TypeScript what a `true` result means:

```ts
function isEventName(value: string): value is EventName {
  // check at runtime ...
}

if (isEventName(input)) {
  emit(input);   // input is an EventName here
}
```

TypeScript trusts the guard, so make sure the runtime check really matches the type.
