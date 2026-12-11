## Types driven by a map

Many advanced tools start from one **type map** that pairs names with types, and derive everything else from it:

```ts
type AppEvents = { login: { userId: number }; logout: undefined };

class TypedEmitter<Events extends object> {
  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void { /* ... */ }
  emit<K extends keyof Events>(event: K, payload: Events[K]): void { /* ... */ }
}
```

The key is a type parameter, so the payload type follows the event name. The same pattern types an API client (`Endpoints[K]['params']` → `Endpoints[K]['response']`), command handlers and plugin configs.

Turn a map into a discriminated union by mapping it and indexing with every key:

```ts
type CommandMap = { addItem: { name: string }; clear: undefined };
type Command = { [K in keyof CommandMap]: { type: K; payload: CommandMap[K] } }[keyof CommandMap];
// { type: 'addItem'; payload: { name: string } } | { type: 'clear'; payload: undefined }

type Handlers = { [K in keyof CommandMap]: (payload: CommandMap[K]) => string };
```

`Handlers` requires a handler for every command: add a command to the map and TypeScript lists every place that needs one.

## Functions whose types flow through

```ts
function compose<A, B, C>(f: (b: B) => C, g: (a: A) => B): (a: A) => C {
  return a => f(g(a));
}
```

For a pipeline of any length up to a limit, write one overload per length; each step's input is the previous step's output:

```ts
function pipe<A, B, C>(value: A, f1: (a: A) => B, f2: (b: B) => C): C;
```

## Tuples

`[...T]` as a parameter type makes TypeScript infer a tuple instead of an array, keeping each element's own type:

```ts
async function runWithLimit<T extends readonly (() => Promise<unknown>)[]>(
  tasks: [...T],
  limit: number,
): Promise<{ -readonly [K in keyof T]: T[K] extends () => Promise<infer R> ? R : never }> { /* ... */ }
```

Mapping over a tuple type gives a tuple back, so `[() => Promise<number>, () => Promise<string>]` becomes `[number, string]`.

A recursive type can walk a tuple one element at a time:

```ts
type Chain<In, Ms extends readonly Middleware[]> =
  Ms extends readonly [infer First, ...infer Rest extends readonly Middleware[]]
    ? First extends (ctx: any) => infer Out ? Chain<Out, Rest> : never
    : In;
```

## Types that grow with each call

A method can return the same class with a bigger type parameter:

```ts
class Builder<T extends object = {}> {
  set<K extends string, V>(key: K, value: V): Builder<T & { [P in K]: V }> { /* ... */ }
  build(): T { /* ... */ }
}
```

`new Builder().set('name', 'Ada').set('age', 36).build()` has the type `{ name: string } & { age: number }`. A plugin registry uses the same idea to remember which plugins, with which configs, were registered.

## as const

`as const` keeps exact literal types and makes everything read-only:

```ts
const transitions = {
  idle: { fetch: 'loading' },
  loading: { resolve: 'success', reject: 'failure' },
} as const;

type State = keyof typeof transitions;                          // 'idle' | 'loading'
type EventFor<S extends State> = keyof (typeof transitions)[S];  // depends on the state
```

Without it, `'loading'` would widen to `string` and the types couldn't say which state comes next.

## Casts at the boundary

Sometimes the types outside a function are exact but TypeScript can't follow the code inside it. A cast in one well-understood place is fine:

```ts
return this as unknown as PluginRegistry<Registered & { [K in N]: C }>;
```

Keep casts inside the implementation, never in the types callers see, and make sure the runtime behaviour really matches.

## Methods versus function properties

With `strictFunctionTypes`, a function-typed **property** checks its parameters strictly, but a **method** is checked loosely:

```ts
interface Plugin<C> {
  init: (config: C) => string;   // strict: init must accept a C
  // init(config: C): string;    // method: a mismatched init would slip through
}
```

Use property syntax when the parameter type matters.

## Exhaustive reducers

```ts
function assertNever(value: never): never {
  throw new Error(`Unhandled action: ${JSON.stringify(value)}`);
}

switch (action.type) {
  case 'increment': /* ... */
  case 'reset': /* ... */
  default: return assertNever(action);
}
```

Every case returns a **new** state; the old one is never changed. Forget a case and `action` isn't `never` in `default`, so the call stops compiling.
