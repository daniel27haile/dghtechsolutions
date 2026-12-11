You're ready for the Advanced level when you can tick every item below.

- Every Medium question shows as passed, with no type errors.
- You passed most of them without opening the solution. Redo any you needed the solution for, from a blank editor, a day later.
- You can write generic functions, interfaces and classes, and add a constraint with `extends`.
- You can explain what `keyof T` and `T[K]` mean, and write a function whose return type follows the key it is given.
- You know what `Pick`, `Omit`, `Partial`, `Readonly` and `Record` do, and that they don't change anything at runtime.
- You can model states with a discriminated union and make a `switch` exhaustive with `never`.
- You can write a class with private state, a class that `implements` an interface, and a generic class.
- You can type async functions with `Promise<T>`, callbacks with function types, and write overloads.
- You handle caught errors as `unknown`.
- You can split code into modules with `export` and `import`.

Self-test: write a generic `groupBy<T, K extends keyof T>(items: T[], key: K)` that returns a `Map` from each value of that key to the items that have it. Make the Map's key type follow the property's type. If you can do it, and explain each type, you're ready to move on.
