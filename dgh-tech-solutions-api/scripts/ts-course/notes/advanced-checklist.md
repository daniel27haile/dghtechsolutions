You've finished the folder when you can tick every item below.

- Every Advanced question shows as passed, with no type errors.
- You can read the type checks in any question and explain what each one asks for.
- You can write a `Result<T, E>` type and functions that return one instead of throwing.
- You can write conditional types with `infer`, and recursive types that handle nested objects, arrays and functions correctly.
- You can write mapped types that add or remove `readonly` and `?`, and combine `Omit`, `Pick` and `Partial` to change only some properties.
- You can build string types with template literal types and check strings at runtime with a type guard.
- You can drive a generic class or function from a type map, so names and payloads always match.
- You can infer tuples with `[...T]` and map over them to keep each element's type.
- You can write a method whose return type grows with each call, as in the builder and the plugin registry.
- You know when a cast is acceptable, and why function properties are safer than methods for callbacks.

Self-test: design a typed router. A `routes` object maps paths such as `'/users/:id'` to handler functions. Using template literal types and `infer`, make the handler for `'/users/:id/posts/:postId'` receive `{ id: string; postId: string }`. If you can build it, and explain each type, you write TypeScript at a level most teams would be glad to have.
