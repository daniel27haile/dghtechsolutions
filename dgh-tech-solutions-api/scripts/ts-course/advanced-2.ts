/** TypeScript Advanced level, questions 14–25: typed tools (cache, retry, concurrency, API client, middleware) and type-safe patterns. */
import { js, question, test } from './build';
import type { TsSpec } from './build';

const q = (s: TsSpec) => question('Advanced', s);

export const advancedPart2 = [
  q({
    n: 14, title: 'Generic LRU cache', slug: 'generic-cache', topic: 'generics', minutes: 20,
    summary: 'A generic class with typed keys and values that forgets the least recently used entry.',
    question: 'Implement a generic cache class that supports typed keys and values.',
    details: [
      'Write `class Cache<K, V>` whose constructor takes a `capacity` (a whole number of at least 1, otherwise throw an `Error`)',
      'Methods: `set(key: K, value: V): void`, `get(key: K): V | undefined`, `has(key: K): boolean` and a `size` getter',
      'When a new key would go over the capacity, remove the **least recently used** entry. Both `get` and `set` count as using a key',
    ],
    example: js`const cache = new Cache<string, number>(2);
cache.set('a', 1);
cache.set('b', 2);
cache.get('a');     // 1 ("a" is now the most recently used)
cache.set('c', 3);  // removes "b"
cache.set(1, 2);    // red underline: keys are strings`,
    starter: js`class Cache {
  constructor(capacity: number) {}

  set(key: any, value: any): void {}

  get(key: any): any {
    return undefined;
  }

  has(key: any): boolean {
    return false;
  }

  get size(): number {
    return 0;
  }
}

const cache = new Cache(2);
cache.set('a', 1);
console.log(cache.get('a'));`,
    solution: js`class Cache<K, V> {
  private entries = new Map<K, V>();

  constructor(private readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new Error('Capacity must be a whole number of at least 1');
    }
  }

  set(key: K, value: V): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    if (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next().value as K;
      this.entries.delete(oldest);
    }
  }

  get(key: K): V | undefined {
    if (!this.entries.has(key)) {
      return undefined;
    }
    const value = this.entries.get(key) as V;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  has(key: K): boolean {
    return this.entries.has(key);
  }

  get size(): number {
    return this.entries.size;
  }
}

const cache = new Cache<string, number>(2);
cache.set('a', 1);
console.log(cache.get('a'));`,
    checks: js`type _checks = [Expect<Equal<ReturnType<Cache<string, number>['get']>, number | undefined>>];

(() => {
  const cache = new Cache<string, number>(2);
  // @ts-expect-error: keys are strings
  cache.set(1, 2);
  // @ts-expect-error: values are numbers
  cache.set('a', 'one');
});`,
    tests: [
      test('Stores and reads values', js`_fn(typeof Cache, 'Cache');
const c = new Cache(3);
c.set('a', 1);
c.set('b', 2);
_eq(c.get('a'), 1, "get('a')");
_eq(c.get('zzz'), undefined, "get('zzz')");
_eq(c.has('b'), true, "has('b')");
_eq(c.size, 2, 'size');
c.set('a', 10);
_eq(c.get('a'), 10, "get('a') after updating it");
_eq(c.size, 2, 'size after updating a key');`),
      test('Removes the least recently used entry', js`const c = new Cache(2);
c.set('a', 1);
c.set('b', 2);
c.get('a');
c.set('c', 3);
_eq(c.has('b'), false, '"b" was least recently used and should be removed');
_eq(c.has('a') && c.has('c'), true, '"a" and "c" stay');
c.set('a', 100);
c.set('d', 4);
_eq(c.has('c'), false, 'set also counts as using a key: "c" should be removed');`),
      test('Rejects a capacity below 1', js`_throws(() => new Cache(0), 'new Cache(0)');
_throws(() => new Cache(1.5), 'new Cache(1.5)');`),
    ],
    hints: ['A `Map` remembers insertion order, so its first key is the least recently used one if you delete and re-insert a key each time it is used.', '`map.keys().next().value` is the first key.'],
  }),
  q({
    n: 15, title: 'Typed retry', slug: 'retry', topic: 'async', minutes: 20,
    summary: 'Retry an async operation and keep its result type.',
    question: 'Create a typed retry function that retries an async operation a specified number of times.',
    details: [
      'Write `retry<T>(operation: () => Promise<T>, attempts: number, delayMs = 0): Promise<T>`',
      '`attempts` is the total number of tries (at least 1, otherwise reject with an `Error`); wait `delayMs` between tries',
      'Resolve with the first success; if every try fails, reject with the **last** error',
    ],
    example: js`const user = await retry(() => fetchUser(1), 3, 200);  // User`,
    starter: js`async function retry(operation: () => Promise<any>, attempts: number, delayMs = 0): Promise<any> {
  return undefined;
}

let calls = 0;
retry(async () => {
  calls++;
  if (calls < 3) throw new Error('flaky');
  return 'ok after ' + calls;
}, 5).then(console.log);`,
    solution: js`const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

async function retry<T>(operation: () => Promise<T>, attempts: number, delayMs = 0): Promise<T> {
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new Error('attempts must be a whole number of at least 1');
  }
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts && delayMs > 0) {
        await wait(delayMs);
      }
    }
  }
  throw lastError;
}

let calls = 0;
retry(async () => {
  calls++;
  if (calls < 3) throw new Error('flaky');
  return 'ok after ' + calls;
}, 5).then(console.log);`,
    checks: js`(() => {
  async function demo() {
    const n: number = await retry(async () => 42, 3);
    // @ts-expect-error: the result is a number
    const s: string = await retry(async () => 42, 3);
  }
});`,
    tests: [
      test('Succeeds after some failures', js`_fn(typeof retry, 'retry');
let calls = 0;
const v = await retry(async () => { calls++; if (calls < 3) throw new Error('fail ' + calls); return 'ok'; }, 5);
_eq(v, 'ok', 'result');
_eq(calls, 3, 'tries');`),
      test('Rejects with the last error after every try fails', js`let calls = 0;
const err = await _rejects(() => retry(async () => { calls++; throw new Error('fail ' + calls); }, 3), 'retry with 3 failing tries');
_eq(calls, 3, 'tries');
_eq(err && err.message, 'fail 3', 'the last error');`),
      test('Waits between tries', js`const clock = _clock();
try {
  let calls = 0;
  const p = retry(async () => { calls++; if (calls < 3) throw new Error('x'); return 'done'; }, 3, 100);
  await clock.tick(0);
  _eq(calls, 1, 'tries before any time passes');
  await clock.tick(100);
  _eq(calls, 2, 'tries after 100 ms');
  await clock.tick(100);
  _eq(await p, 'done', 'result');
} finally { clock.restore(); }`),
      test('Needs at least one try', js`await _rejects(() => retry(async () => 1, 0), 'retry(op, 0)');`),
    ],
    hints: ['Loop over the tries; `return await operation()` inside `try` returns the first success.', 'Remember the error in the `catch`, and throw it after the loop.'],
  }),
  q({
    n: 16, title: 'Concurrency limit', slug: 'concurrency-limit', topic: 'async', minutes: 25,
    summary: 'Run async tasks a few at a time, and keep each result\'s own type.',
    question: 'Write a concurrency-limited function that processes an array of async tasks while preserving result types.',
    details: [
      'Write `runWithLimit(tasks, limit)`: `tasks` is an array of functions that return promises; at most `limit` run at the same time',
      'Resolve with the results **in the same order as the tasks**; reject if any task rejects; reject for a `limit` below 1',
      'Result types follow the tasks: `runWithLimit([async () => 1, async () => \'two\'], 2)` resolves to `[number, string]`',
    ],
    example: js`const [count, name] = await runWithLimit([
  async () => 1,
  async () => 'two',
], 2);  // count: number, name: string`,
    starter: js`async function runWithLimit(tasks: Array<() => Promise<any>>, limit: number): Promise<any[]> {
  return [];
}

runWithLimit([async () => 1, async () => 'two'], 2).then(console.log);`,
    solution: js`type TaskResults<T extends readonly (() => Promise<unknown>)[]> = {
  -readonly [K in keyof T]: T[K] extends () => Promise<infer R> ? R : never;
};

async function runWithLimit<T extends readonly (() => Promise<unknown>)[]>(tasks: [...T], limit: number): Promise<TaskResults<T>> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('limit must be a whole number of at least 1');
  }
  const results: unknown[] = new Array(tasks.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await tasks[index]();
    }
  }
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results as TaskResults<T>;
}

runWithLimit([async () => 1, async () => 'two'], 2).then(console.log);`,
    checks: js`(() => {
  async function demo() {
    const [count, name] = await runWithLimit([async () => 1, async () => 'two'], 2);
    const a: number = count;
    const b: string = name;
    // @ts-expect-error: the second result is a string
    const c: number = name;
  }
});`,
    tests: [
      test('Results come back in task order', js`_fn(typeof runWithLimit, 'runWithLimit');
const delay = (ms, v) => () => new Promise(r => setTimeout(() => r(v), ms));
_eq(await runWithLimit([delay(30, 'a'), delay(5, 'b'), delay(15, 'c')], 2), ['a', 'b', 'c'], 'results');
_eq(await runWithLimit([], 3), [], 'no tasks');`),
      test('Never runs more than limit tasks at once', js`let running = 0, peak = 0, started = 0;
const task = ms => async () => { started++; running++; peak = Math.max(peak, running); await new Promise(r => setTimeout(r, ms)); running--; return ms; };
const out = await runWithLimit([task(20), task(5), task(15), task(5), task(10)], 2);
_eq(out, [20, 5, 15, 5, 10], 'results');
_eq(started, 5, 'tasks started');
assert(peak === 2, 'at most 2 tasks should run at once (and 2 should run together), but ' + peak + ' did');`),
      test('Rejects when a task fails or the limit is below 1', js`await _rejects(() => runWithLimit([async () => 1, async () => { throw new Error('boom'); }], 2), 'a failing task');
await _rejects(() => runWithLimit([async () => 1], 0), 'limit 0');`),
    ],
    hints: [
      'Start `limit` workers. Each one takes the next unstarted task, awaits it, stores the result at the task\'s index and repeats.',
      'To keep each result\'s type, take the tasks as a tuple (`tasks: [...T]`) and map over it: `{ -readonly [K in keyof T]: T[K] extends () => Promise<infer R> ? R : never }`.',
    ],
  }),
  q({
    n: 17, title: 'Typed API client', slug: 'api-client', topic: 'generics', minutes: 20,
    summary: 'One endpoint map types every request and response.',
    question: 'Create a typed API client that maps endpoint names to request parameters and response types.',
    details: [
      'Use the `Endpoints` interface in the starter: each endpoint has `params` and a `response` type',
      'Write `createApiClient(transport)` that returns `{ call(endpoint, params) }`; `call` passes both to `transport` and resolves with its response',
      'Typing: `call<K extends keyof Endpoints>(endpoint: K, params: Endpoints[K][\'params\']): Promise<Endpoints[K][\'response\']>`',
      'If the transport rejects, reject with an `Error` whose message is `"<endpoint> failed: <original message>"`',
    ],
    example: js`const api = createApiClient(transport);
const user = await api.call('getUser', { id: 1 });  // { id: number; name: string }
api.call('getUser', { id: '1' });                   // red underline`,
    starter: js`interface Endpoints {
  getUser: { params: { id: number }; response: { id: number; name: string } };
  listPosts: { params: { userId: number; limit?: number }; response: { id: number; title: string }[] };
  createPost: { params: { userId: number; title: string }; response: { id: number } };
}

type Transport = (endpoint: keyof Endpoints, params: unknown) => Promise<unknown>;

function createApiClient(transport: Transport) {
  return {
    call(endpoint: string, params: any): Promise<any> {
      return Promise.resolve(undefined);
    },
  };
}

const api = createApiClient(async (endpoint, params) => ({ id: 1, name: 'Ada' }));
api.call('getUser', { id: 1 }).then(console.log);`,
    solution: js`interface Endpoints {
  getUser: { params: { id: number }; response: { id: number; name: string } };
  listPosts: { params: { userId: number; limit?: number }; response: { id: number; title: string }[] };
  createPost: { params: { userId: number; title: string }; response: { id: number } };
}

type Transport = (endpoint: keyof Endpoints, params: unknown) => Promise<unknown>;

function createApiClient(transport: Transport) {
  return {
    async call<K extends keyof Endpoints>(endpoint: K, params: Endpoints[K]['params']): Promise<Endpoints[K]['response']> {
      try {
        return await transport(endpoint, params) as Endpoints[K]['response'];
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(\`\${endpoint} failed: \${message}\`);
      }
    },
  };
}

const api = createApiClient(async (endpoint, params) => ({ id: 1, name: 'Ada' }));
api.call('getUser', { id: 1 }).then(user => console.log(user.name));`,
    checks: js`(() => {
  const api = createApiClient(async () => ({}));
  async function demo() {
    const user = await api.call('getUser', { id: 1 });
    const name: string = user.name;
    const posts = await api.call('listPosts', { userId: 1 });
    const title: string = posts[0].title;
    // @ts-expect-error: id is a number
    api.call('getUser', { id: '1' });
    // @ts-expect-error: there is no deleteUser endpoint
    api.call('deleteUser', { id: 1 });
    // @ts-expect-error: createPost needs a title
    api.call('createPost', { userId: 1 });
  }
});`,
    tests: [
      test('Passes the endpoint and params to the transport', js`_fn(typeof createApiClient, 'createApiClient');
const seen = [];
const api = createApiClient(async (endpoint, params) => { seen.push([endpoint, params]); return { id: 7, name: 'Grace' }; });
_eq(await api.call('getUser', { id: 7 }), { id: 7, name: 'Grace' }, "await api.call('getUser', { id: 7 })");
_eq(seen, [['getUser', { id: 7 }]], 'what the transport received');`),
      test('Wraps transport errors', js`const api = createApiClient(async () => { throw new Error('timeout'); });
const err = await _rejects(() => api.call('listPosts', { userId: 1 }), 'a failing transport');
_eq(err && err.message, 'listPosts failed: timeout', 'the error message');`),
    ],
    hints: [
      '`Endpoints[K][\'params\']` reads the params type of whichever endpoint `K` is.',
      'Make `call` async and wrap the transport in `try`/`catch` to reword the error.',
    ],
  }),
  q({
    n: 18, title: 'Typed middleware chain', slug: 'middleware-chain', topic: 'recursive types', minutes: 25,
    summary: 'A recursive type walks a tuple of functions to work out the final result type.',
    question: 'Write a function that accepts a tuple of middleware functions and preserves the resulting types.',
    details: [
      'Each middleware takes a context object and returns a new one, usually with more properties',
      'Define `type Chain<In, Ms>`: the context type after every middleware in the tuple `Ms` has run, starting from `In`',
      'Write `runMiddleware(input, middleware)` that runs the functions left to right and returns the final context, typed as `Chain<In, Ms>`',
    ],
    example: js`const withUser = (ctx: { path: string }) => ({ ...ctx, user: 'ada' });
const withTime = (ctx: { path: string; user: string }) => ({ ...ctx, startedAt: 0 });
const ctx = runMiddleware({ path: '/' }, [withUser, withTime]);
ctx.user;       // string
ctx.startedAt;  // number`,
    starter: js`type Middleware = (ctx: any) => any;

type Chain<In, Ms extends readonly Middleware[]> = any;

function runMiddleware(input: any, middleware: Middleware[]): any {
  return input;
}

const withUser = (ctx: { path: string }) => ({ ...ctx, user: 'ada' });
const withTime = (ctx: { path: string; user: string }) => ({ ...ctx, startedAt: Date.now() });
console.log(runMiddleware({ path: '/' }, [withUser, withTime]));`,
    solution: js`type Middleware = (ctx: any) => any;

type Chain<In, Ms extends readonly Middleware[]> = Ms extends readonly [infer First, ...infer Rest extends readonly Middleware[]]
  ? First extends (ctx: any) => infer Out
    ? Chain<Out, Rest>
    : never
  : In;

function runMiddleware<In, Ms extends Middleware[]>(input: In, middleware: [...Ms]): Chain<In, Ms> {
  let ctx: unknown = input;
  for (const step of middleware) {
    ctx = step(ctx);
  }
  return ctx as Chain<In, Ms>;
}

const withUser = (ctx: { path: string }) => ({ ...ctx, user: 'ada' });
const withTime = (ctx: { path: string; user: string }) => ({ ...ctx, startedAt: Date.now() });
console.log(runMiddleware({ path: '/' }, [withUser, withTime]));`,
    checks: js`type WithUser = (ctx: { path: string }) => { path: string; user: string };
type WithTime = (ctx: { path: string; user: string }) => { path: string; user: string; startedAt: number };
type _checks = [
  Expect<Equal<Chain<{ path: string }, [WithUser, WithTime]>, { path: string; user: string; startedAt: number }>>,
  Expect<Equal<Chain<{ path: string }, [WithUser]>, { path: string; user: string }>>,
  Expect<Equal<Chain<{ path: string }, []>, { path: string }>>,
];

(() => {
  const ctx = runMiddleware({ path: '/' }, [(c: { path: string }) => ({ ...c, id: 1 })]);
  const id: number = ctx.id;
  // @ts-expect-error: nothing added a user
  ctx.user;
});`,
    tests: [
      test('Runs the middleware left to right', js`_fn(typeof runMiddleware, 'runMiddleware');
const out = runMiddleware({ path: '/', steps: [] }, [
  c => Object.assign({}, c, { user: 'ada', steps: c.steps.concat('user') }),
  c => Object.assign({}, c, { steps: c.steps.concat('time') }),
]);
_eq(out, { path: '/', user: 'ada', steps: ['user', 'time'] }, 'the final context');`),
      test('No middleware returns the input', js`const input = { path: '/' };
_eq(runMiddleware(input, []), { path: '/' }, 'runMiddleware(input, [])');`),
    ],
    hints: [
      'Split the tuple: `Ms extends readonly [infer First, ...infer Rest extends readonly Middleware[]]`.',
      'Get the first middleware\'s output with `First extends (ctx: any) => infer Out`, then recurse: `Chain<Out, Rest>`. An empty tuple gives `In`.',
      'Take the middleware as `[...Ms]` so TypeScript infers a tuple, not an array.',
    ],
  }),
  q({
    n: 19, title: 'Command handlers', slug: 'command-handlers', topic: 'discriminated unions', minutes: 20,
    summary: 'Build a command union from a payload map, and require a handler for every command.',
    question: 'Create a type-safe command handler using a discriminated union of commands and their payloads.',
    details: [
      'Use the `CommandMap` in the starter (command name → payload type)',
      'Define `type Command`: one `{ type, payload }` variant per command, built from `CommandMap` with a mapped type',
      'Define `type Handlers`: an object with a handler for **every** command, each receiving that command\'s payload and returning a string',
      'Write `createDispatcher(handlers: Handlers): (command: Command) => string`; an unknown command type throws an `Error` at runtime',
    ],
    example: js`const dispatch = createDispatcher(handlers);
dispatch({ type: 'addItem', payload: { name: 'pen', qty: 2 } });  // "Added 2 × pen"
dispatch({ type: 'addItem', payload: { name: 'pen' } });          // red underline`,
    starter: js`type CommandMap = {
  addItem: { name: string; qty: number };
  removeItem: { name: string };
  clear: undefined;
};

type Command = any;
type Handlers = any;

function createDispatcher(handlers: Handlers): (command: Command) => string {
  return () => '';
}

const dispatch = createDispatcher({
  addItem: (p: any) => \`Added \${p.qty} × \${p.name}\`,
  removeItem: (p: any) => \`Removed \${p.name}\`,
  clear: () => 'Cleared',
});
console.log(dispatch({ type: 'addItem', payload: { name: 'pen', qty: 2 } }));`,
    solution: js`type CommandMap = {
  addItem: { name: string; qty: number };
  removeItem: { name: string };
  clear: undefined;
};

type Command = { [K in keyof CommandMap]: { type: K; payload: CommandMap[K] } }[keyof CommandMap];
type Handlers = { [K in keyof CommandMap]: (payload: CommandMap[K]) => string };

function createDispatcher(handlers: Handlers): (command: Command) => string {
  return command => {
    const handler = handlers[command.type] as ((payload: unknown) => string) | undefined;
    if (!handler) {
      throw new Error(\`No handler for "\${String(command.type)}"\`);
    }
    return handler(command.payload);
  };
}

const dispatch = createDispatcher({
  addItem: p => \`Added \${p.qty} × \${p.name}\`,
  removeItem: p => \`Removed \${p.name}\`,
  clear: () => 'Cleared',
});
console.log(dispatch({ type: 'addItem', payload: { name: 'pen', qty: 2 } }));`,
    checks: js`type _checks = [
  Expect<Equal<Command,
    | { type: 'addItem'; payload: { name: string; qty: number } }
    | { type: 'removeItem'; payload: { name: string } }
    | { type: 'clear'; payload: undefined }>>,
];

(() => {
  // @ts-expect-error: every command needs a handler (clear is missing)
  createDispatcher({ addItem: () => '', removeItem: () => '' });
  const d = createDispatcher({ addItem: p => p.name, removeItem: p => p.name, clear: () => '' });
  // @ts-expect-error: addItem needs a qty
  d({ type: 'addItem', payload: { name: 'pen' } });
});`,
    tests: [
      test('Calls the matching handler with the payload', js`_fn(typeof createDispatcher, 'createDispatcher');
const seen = [];
const d = createDispatcher({
  addItem: p => { seen.push(p); return 'Added ' + p.qty + ' × ' + p.name; },
  removeItem: p => 'Removed ' + p.name,
  clear: () => 'Cleared',
});
_eq(d({ type: 'addItem', payload: { name: 'pen', qty: 2 } }), 'Added 2 × pen', 'addItem');
_eq(seen, [{ name: 'pen', qty: 2 }], 'the payload the handler received');
_eq(d({ type: 'removeItem', payload: { name: 'pen' } }), 'Removed pen', 'removeItem');
_eq(d({ type: 'clear', payload: undefined }), 'Cleared', 'clear');`),
      test('An unknown command throws', js`const d = createDispatcher({ addItem: () => '', removeItem: () => '', clear: () => '' });
_throws(() => d({ type: 'explode', payload: {} }), 'dispatching "explode"');`),
    ],
    hints: [
      'Map each key to its variant, then index with every key to get the union: `{ [K in keyof CommandMap]: { type: K; payload: CommandMap[K] } }[keyof CommandMap]`.',
      'Inside the dispatcher TypeScript can\'t link `handlers[command.type]` to `command.payload`; one cast there is fine, because the types outside guarantee it.',
    ],
  }),
  q({
    n: 20, title: 'Exhaustive reducer', slug: 'exhaustive-reducer', topic: 'discriminated unions', minutes: 20,
    summary: 'A reducer where forgetting an action is a compile error.',
    question: 'Implement an exhaustive reducer for application actions and make TypeScript report unhandled action types.',
    details: [
      'Use the `CounterState` and `Action` types in the starter',
      'Write `assertNever(value: never): never` that throws an `Error`, and call it in the `default` branch of the reducer',
      'Write `reducer(state, action): CounterState`: `increment` / `decrement` change `count` by `action.by`; `reset` sets it to 0; every action also appends the **previous** count to `history`. Never change the old state',
    ],
    example: js`reducer({ count: 1, history: [] }, { type: 'increment', by: 2 });
// { count: 3, history: [1] }`,
    starter: js`interface CounterState {
  count: number;
  history: number[];
}

type Action =
  | { type: 'increment'; by: number }
  | { type: 'decrement'; by: number }
  | { type: 'reset' };

function assertNever(value: any): any {}

function reducer(state: CounterState, action: Action): CounterState {
  return state;
}

console.log(reducer({ count: 1, history: [] }, { type: 'increment', by: 2 }));`,
    solution: js`interface CounterState {
  count: number;
  history: number[];
}

type Action =
  | { type: 'increment'; by: number }
  | { type: 'decrement'; by: number }
  | { type: 'reset' };

function assertNever(value: never): never {
  throw new Error(\`Unhandled action: \${JSON.stringify(value)}\`);
}

function reducer(state: CounterState, action: Action): CounterState {
  const history = [...state.history, state.count];
  switch (action.type) {
    case 'increment':
      return { count: state.count + action.by, history };
    case 'decrement':
      return { count: state.count - action.by, history };
    case 'reset':
      return { count: 0, history };
    default:
      return assertNever(action);
  }
}

console.log(reducer({ count: 1, history: [] }, { type: 'increment', by: 2 }));`,
    checks: js`type _checks = [Expect<Equal<typeof assertNever, (value: never) => never>>];`,
    tests: [
      test('Handles every action', js`_fn(typeof reducer, 'reducer');
let s = { count: 1, history: [] };
s = reducer(s, { type: 'increment', by: 2 });
_eq(s, { count: 3, history: [1] }, 'after increment by 2');
s = reducer(s, { type: 'decrement', by: 5 });
_eq(s, { count: -2, history: [1, 3] }, 'after decrement by 5');
s = reducer(s, { type: 'reset' });
_eq(s, { count: 0, history: [1, 3, -2] }, 'after reset');`),
      test('Never changes the old state', js`const s = { count: 1, history: [0] };
const next = reducer(s, { type: 'increment', by: 1 });
assert(next !== s && next.history !== s.history, 'Return a new state with a new history array');
_eq(s, { count: 1, history: [0] }, 'the old state');`),
      test('An unknown action reaches assertNever and throws', js`_fn(typeof assertNever, 'assertNever');
_throws(() => assertNever('x'), 'assertNever(x)');
_throws(() => reducer({ count: 0, history: [] }, { type: 'jump' }), 'reducer with { type: "jump" }');`),
    ],
    hints: ['When every case returns, `action` has the type `never` in `default`, so `assertNever(action)` compiles. Add a fourth action without a case and it stops compiling.', 'Build the new history with a spread: `[...state.history, state.count]`.'],
  }),
  q({
    n: 21, title: 'Typed builder', slug: 'typed-builder', topic: 'generics', minutes: 20,
    summary: 'Each call adds a property to the builder\'s type.',
    question: 'Create a generic builder that constructs an object while preserving the types of properties added at each step.',
    details: [
      'Write `class Builder<T extends object = {}>` with `set(key, value)` and `build()`',
      '`set` returns a **new** builder whose type includes the new property: `set<K extends string, V>(key: K, value: V): Builder<T & { [P in K]: V }>`',
      '`build()` returns a copy of the object built so far, typed as `T`',
    ],
    example: js`const user = new Builder()
  .set('name', 'Ada')
  .set('age', 36)
  .build();   // { name: string; age: number }
user.email;   // red underline`,
    starter: js`class Builder {
  set(key: string, value: any): Builder {
    return this;
  }

  build(): any {
    return {};
  }
}

const user = new Builder().set('name', 'Ada').set('age', 36).build();
console.log(user);`,
    solution: js`class Builder<T extends object = {}> {
  constructor(private readonly props: T = {} as T) {}

  set<K extends string, V>(key: K, value: V): Builder<T & { [P in K]: V }> {
    return new Builder({ ...this.props, [key]: value } as T & { [P in K]: V });
  }

  build(): T {
    return { ...this.props };
  }
}

const user = new Builder().set('name', 'Ada').set('age', 36).build();
console.log(user);`,
    checks: js`(() => {
  const user = new Builder().set('name', 'Ada').set('age', 36).build();
  const name: string = user.name;
  const age: number = user.age;
  // @ts-expect-error: nothing set an email
  user.email;
  // @ts-expect-error: age is a number
  const wrong: string = user.age;
});`,
    tests: [
      test('Builds the object', js`_fn(typeof Builder, 'Builder');
_eq(new Builder().set('name', 'Ada').set('age', 36).build(), { name: 'Ada', age: 36 }, 'name and age');
_eq(new Builder().build(), {}, 'nothing set');`),
      test('set returns a new builder', js`const base = new Builder().set('a', 1);
const more = base.set('b', 2);
assert(more !== base, 'set should return a new Builder');
_eq(base.build(), { a: 1 }, 'the first builder is unchanged');
_eq(more.build(), { a: 1, b: 2 }, 'the second builder');`),
      test('build returns a copy', js`const b = new Builder().set('x', 1);
const one = b.build();
one.x = 99;
_eq(b.build(), { x: 1 }, 'changing a built object should not change the builder');`),
    ],
    hints: [
      'Keep the properties in a private field and create a new Builder in `set`, so earlier builders never change.',
      '`{ [P in K]: V }` is an object with one property named `K`; intersect it with `T` to add it.',
    ],
  }),
  q({
    n: 22, title: 'Typed deep merge', slug: 'deep-merge', topic: 'recursive types', minutes: 25,
    summary: 'Merge nested objects, with a type that describes the merged result exactly.',
    question: 'Write a type-safe deep-merge function for two objects with overlapping nested properties.',
    details: [
      'Write `deepMerge(a, b)` that returns a **new** object: properties of `b` win, but when both sides hold plain objects they are merged recursively. Arrays are replaced, not merged',
      'Define `type DeepMerge<A, B>` so the return type is the exact merged shape; don\'t change either input',
    ],
    example: js`deepMerge(
  { server: { host: 'localhost', port: 80 }, tags: ['a'] },
  { server: { port: '8080', tls: true }, tags: [1] },
);
// { server: { host: 'localhost', port: '8080', tls: true }, tags: [1] }
// type: { server: { host: string; port: string; tls: boolean }; tags: number[] }`,
    starter: js`type DeepMerge<A, B> = any;

function deepMerge(a: object, b: object): any {
  return { ...a, ...b };
}

console.log(deepMerge({ server: { host: 'localhost', port: 80 } }, { server: { port: 8080 } }));`,
    solution: js`type IsPlainObject<T> = T extends readonly unknown[]
  ? false
  : T extends (...args: any[]) => any
    ? false
    : T extends object ? true : false;

type DeepMerge<A, B> = {
  [K in keyof A | keyof B]: K extends keyof B
    ? K extends keyof A
      ? IsPlainObject<A[K]> extends true
        ? IsPlainObject<B[K]> extends true
          ? DeepMerge<A[K], B[K]>
          : B[K]
        : B[K]
      : B[K]
    : K extends keyof A ? A[K] : never;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge<A extends object, B extends object>(a: A, b: B): DeepMerge<A, B> {
  const result: Record<string, unknown> = { ...(a as Record<string, unknown>) };
  for (const [key, value] of Object.entries(b)) {
    const current = result[key];
    result[key] = isPlainObject(current) && isPlainObject(value) ? deepMerge(current, value) : value;
  }
  return result as DeepMerge<A, B>;
}

console.log(deepMerge({ server: { host: 'localhost', port: 80 } }, { server: { port: 8080 } }));`,
    checks: js`type A1 = { server: { host: string; port: number }; tags: string[]; debug: boolean };
type B1 = { server: { port: string; tls: boolean }; tags: number[] };
type _checks = [
  Expect<Equal<DeepMerge<A1, B1>, { server: { host: string; port: string; tls: boolean }; tags: number[]; debug: boolean }>>,
  Expect<Equal<DeepMerge<{ a: { b: 1 } }, { a: 2 }>, { a: 2 }>>,
];`,
    tests: [
      test('Merges nested objects, b wins', js`_fn(typeof deepMerge, 'deepMerge');
_eq(deepMerge({ server: { host: 'localhost', port: 80 }, debug: true }, { server: { port: 8080, tls: true } }),
  { server: { host: 'localhost', port: 8080, tls: true }, debug: true }, 'nested merge');
_eq(deepMerge({ a: { b: { c: 1, d: 2 } } }, { a: { b: { d: 3 } } }), { a: { b: { c: 1, d: 3 } } }, 'three levels');`),
      test('Arrays and other values are replaced', js`_eq(deepMerge({ tags: ['a', 'b'] }, { tags: ['c'] }), { tags: ['c'] }, 'arrays');
_eq(deepMerge({ a: { b: 1 } }, { a: 2 }), { a: 2 }, 'object replaced by a number');
_eq(deepMerge({ a: 1 }, { a: { b: 2 } }), { a: { b: 2 } }, 'number replaced by an object');`),
      test('Leaves both inputs unchanged', js`const a = { s: { x: 1 } }, b = { s: { y: 2 } };
const out = deepMerge(a, b);
_eq(a, { s: { x: 1 } }, 'a');
_eq(b, { s: { y: 2 } }, 'b');
assert(out.s !== a.s && out.s !== b.s, 'merged objects should be new objects');`),
    ],
    hints: [
      'Build the type with one mapped type over `keyof A | keyof B` (not an intersection), so the result reads as one object.',
      'For each key: only in A → `A[K]`; only in B → `B[K]`; in both and both plain objects → `DeepMerge<A[K], B[K]>`; otherwise `B[K]`.',
      'At runtime, start from a copy of `a` and go through `Object.entries(b)`.',
    ],
  }),
  q({
    n: 23, title: 'Typed form model', slug: 'form-model', topic: 'mapped types', minutes: 20,
    summary: 'Map each field to its validator and error message.',
    question: 'Create a typed form model that maps each field to its value type and validation errors.',
    details: [
      'Define `type Validators<T>`: for each field, an optional function that receives **that field\'s value type** and returns an error message or `undefined`',
      'Define `interface FormState<T> { values: T; errors: { [K in keyof T]?: string }; valid: boolean }`',
      'Write `validateForm<T extends object>(values: T, validators: Validators<T>): FormState<T>`; `valid` is true when there are no errors',
    ],
    example: js`validateForm({ email: 'ada@', age: 15 }, {
  email: v => v.includes('.') ? undefined : 'Enter a full email',
  age: v => v >= 18 ? undefined : 'You must be 18 or older',  // v is a number
});
// { values: …, errors: { email: 'Enter a full email', age: 'You must be 18 or older' }, valid: false }`,
    starter: js`type Validators<T> = any;

interface FormState<T> {
  values: T;
  errors: any;
  valid: boolean;
}

function validateForm<T extends object>(values: T, validators: Validators<T>): FormState<T> {
  return { values, errors: {}, valid: true };
}

console.log(validateForm({ email: 'ada@', age: 15 }, {}));`,
    solution: js`type Validators<T> = { [K in keyof T]?: (value: T[K]) => string | undefined };

interface FormState<T> {
  values: T;
  errors: { [K in keyof T]?: string };
  valid: boolean;
}

function validateForm<T extends object>(values: T, validators: Validators<T>): FormState<T> {
  const errors: { [K in keyof T]?: string } = {};
  for (const key of Object.keys(validators) as (keyof T)[]) {
    const message = validators[key]?.(values[key]);
    if (message) {
      errors[key] = message;
    }
  }
  return { values, errors, valid: Object.keys(errors).length === 0 };
}

console.log(validateForm({ email: 'ada@', age: 15 }, {
  email: v => (v.includes('.') ? undefined : 'Enter a full email'),
  age: v => (v >= 18 ? undefined : 'You must be 18 or older'),
}));`,
    checks: js`type Signup = { email: string; age: number };
type _checks = [
  Expect<Equal<Validators<Signup>, { email?: (value: string) => string | undefined; age?: (value: number) => string | undefined }>>,
  Expect<Equal<FormState<Signup>['errors'], { email?: string; age?: string }>>,
];

(() => {
  // @ts-expect-error: age is a number, so its validator receives a number
  validateForm({ age: 30 }, { age: (v: string) => undefined });
  // @ts-expect-error: the form has no name field
  validateForm({ age: 30 }, { name: () => undefined });
});`,
    tests: [
      test('Collects errors per field', js`_fn(typeof validateForm, 'validateForm');
const values = { email: 'ada@', age: 15, nickname: '' };
const state = validateForm(values, {
  email: v => v.indexOf('.') >= 0 ? undefined : 'Enter a full email',
  age: v => v >= 18 ? undefined : 'You must be 18 or older',
});
_eq(state.errors, { email: 'Enter a full email', age: 'You must be 18 or older' }, 'errors');
_eq(state.valid, false, 'valid');
assert(state.values === values, 'values should be the values you were given');`),
      test('Valid when there are no errors', js`const state = validateForm({ email: 'ada@example.com', age: 36 }, {
  email: v => v.indexOf('.') >= 0 ? undefined : 'Enter a full email',
  age: v => v >= 18 ? undefined : 'Too young',
});
_eq(state.errors, {}, 'errors');
_eq(state.valid, true, 'valid');`),
    ],
    hints: [
      '`{ [K in keyof T]?: (value: T[K]) => string | undefined }` gives each field a validator for its own value type.',
      'Loop over the validators\' keys, call each with `values[key]`, and keep the messages that come back.',
    ],
  }),
  q({
    n: 24, title: 'Type-safe state machine', slug: 'state-machine', topic: 'keyof', minutes: 20,
    summary: 'Which events are allowed depends on the state you are in.',
    question: 'Design a type-safe state machine where valid events depend on the current state.',
    details: [
      'Make `transitions` in the starter read-only and exact with `as const`',
      'Define `type State` (the keys of `transitions`) and `type EventFor<S extends State>` (the events allowed in state `S`)',
      'Write `transition(state, event)` that returns the next state; its return type is the exact next state. An event that isn\'t allowed in a state is a type error, and throws an `Error` at runtime',
    ],
    example: js`transition('idle', 'fetch');       // 'loading'
transition('loading', 'reject');   // 'failure'
transition('idle', 'reset');       // red underline: idle has no reset`,
    starter: js`// Make this exact with "as const"
const transitions = {
  idle: { fetch: 'loading' },
  loading: { resolve: 'success', reject: 'failure' },
  success: { reset: 'idle' },
  failure: { retry: 'loading', reset: 'idle' },
};

type State = string;
type EventFor<S extends State> = string;

function transition(state: State, event: string): State {
  return state;
}

console.log(transition('idle', 'fetch'));`,
    solution: js`const transitions = {
  idle: { fetch: 'loading' },
  loading: { resolve: 'success', reject: 'failure' },
  success: { reset: 'idle' },
  failure: { retry: 'loading', reset: 'idle' },
} as const;

type Transitions = typeof transitions;
type State = keyof Transitions;
type EventFor<S extends State> = keyof Transitions[S];

function transition<S extends State, E extends EventFor<S>>(state: S, event: E): Transitions[S][E] {
  const next = (transitions[state] as Record<PropertyKey, State | undefined>)[event];
  if (!next) {
    throw new Error(\`Can't "\${String(event)}" while \${state}\`);
  }
  return next as Transitions[S][E];
}

console.log(transition('idle', 'fetch'));`,
    checks: js`type _checks = [
  Expect<Equal<State, 'idle' | 'loading' | 'success' | 'failure'>>,
  Expect<Equal<EventFor<'failure'>, 'retry' | 'reset'>>,
  Expect<Equal<EventFor<'idle'>, 'fetch'>>,
  Expect<Equal<ReturnType<typeof transition<'loading', 'reject'>>, 'failure'>>,
];

(() => {
  const next: 'loading' = transition('idle', 'fetch');
  // @ts-expect-error: idle has no reset event
  transition('idle', 'reset');
});`,
    tests: [
      test('Follows the transitions', js`_fn(typeof transition, 'transition');
_eq(transition('idle', 'fetch'), 'loading', "transition('idle', 'fetch')");
_eq(transition('loading', 'resolve'), 'success', "transition('loading', 'resolve')");
_eq(transition('loading', 'reject'), 'failure', "transition('loading', 'reject')");
_eq(transition('failure', 'retry'), 'loading', "transition('failure', 'retry')");
_eq(transition('success', 'reset'), 'idle', "transition('success', 'reset')");`),
      test('An event that isn\'t allowed throws', js`_throws(() => transition('idle', 'reset'), "transition('idle', 'reset')");
_throws(() => transition('success', 'fetch'), "transition('success', 'fetch')");`),
    ],
    hints: [
      '`as const` keeps the exact strings (`\'loading\'`, not `string`) and makes the object read-only.',
      'Make both arguments type parameters, the event depending on the state: `transition<S extends State, E extends EventFor<S>>(state: S, event: E)`.',
      'The return type is then just `Transitions[S][E]`.',
    ],
  }),
  q({
    n: 25, title: 'Plugin registry', slug: 'plugin-registry', topic: 'generics', minutes: 25,
    summary: 'A registry whose type grows with each plugin, so plugins can only be started with their own config.',
    question: 'Create a strongly typed plugin registry that ensures each plugin declares its name, configuration, and initialization function.',
    details: [
      'Define `interface Plugin<Name extends string, Config>` with `name: Name`, `defaults: Config` and `init: (config: Config) => string` (a property, not a method)',
      'Write `class PluginRegistry<Registered extends object = {}>` with `register(plugin)`, which returns the registry typed with the new plugin added (`Registered & { [K in Name]: Config }`), and `start(name, overrides?)`, which calls `init` with the defaults merged with the overrides and returns its result',
      'Also `names(): string[]`. Registering a name twice, or starting an unknown plugin, throws an `Error` at runtime; starting an unknown name or passing the wrong config type is a type error',
    ],
    example: js`const registry = new PluginRegistry()
  .register({ name: 'logger', defaults: { level: 'info' }, init: c => \`logging at \${c.level}\` });
registry.start('logger', { level: 'debug' });  // "logging at debug"
registry.start('metrics');                     // red underline`,
    starter: js`interface Plugin {
  name: string;
  defaults: any;
  init: (config: any) => string;
}

class PluginRegistry {
  register(plugin: Plugin): PluginRegistry {
    return this;
  }

  start(name: string, overrides: any = {}): string {
    return '';
  }

  names(): string[] {
    return [];
  }
}

const registry = new PluginRegistry()
  .register({ name: 'logger', defaults: { level: 'info' }, init: (c: any) => \`logging at \${c.level}\` });
console.log(registry.start('logger', { level: 'debug' }));`,
    solution: js`interface Plugin<Name extends string, Config> {
  name: Name;
  defaults: Config;
  init: (config: Config) => string;
}

class PluginRegistry<Registered extends object = {}> {
  private plugins = new Map<string, Plugin<string, any>>();

  register<N extends string, C extends object>(plugin: Plugin<N, C>): PluginRegistry<Registered & { [K in N]: C }> {
    if (this.plugins.has(plugin.name)) {
      throw new Error(\`Plugin "\${plugin.name}" is already registered\`);
    }
    this.plugins.set(plugin.name, plugin);
    return this as unknown as PluginRegistry<Registered & { [K in N]: C }>;
  }

  start<K extends keyof Registered & string>(name: K, overrides: Partial<Registered[K]> = {}): string {
    const plugin = this.plugins.get(name);
    if (!plugin) {
      throw new Error(\`Plugin "\${name}" is not registered\`);
    }
    return plugin.init({ ...plugin.defaults, ...overrides });
  }

  names(): string[] {
    return [...this.plugins.keys()];
  }
}

const registry = new PluginRegistry()
  .register({ name: 'logger', defaults: { level: 'info' }, init: c => \`logging at \${c.level}\` });
console.log(registry.start('logger', { level: 'debug' }));`,
    checks: js`(() => {
  const registry = new PluginRegistry()
    .register({ name: 'logger', defaults: { level: 'info' }, init: c => \`logging at \${c.level}\` })
    .register({ name: 'cache', defaults: { ttl: 60 }, init: c => \`cache for \${c.ttl}s\` });
  registry.start('logger', { level: 'debug' });
  registry.start('cache');
  // @ts-expect-error: there is no "metrics" plugin
  registry.start('metrics');
  // @ts-expect-error: ttl is a number
  registry.start('cache', { ttl: '5' });
  // @ts-expect-error: init must accept the plugin's own config
  new PluginRegistry().register({ name: 'bad', defaults: { a: 1 }, init: (c: { b: string }) => c.b });
});`,
    tests: [
      test('Starts plugins with defaults and overrides', js`_fn(typeof PluginRegistry, 'PluginRegistry');
const r = new PluginRegistry()
  .register({ name: 'logger', defaults: { level: 'info', color: true }, init: c => c.level + (c.color ? ' (color)' : '') })
  .register({ name: 'cache', defaults: { ttl: 60 }, init: c => 'cache ' + c.ttl });
_eq(r.start('logger'), 'info (color)', "start('logger')");
_eq(r.start('logger', { level: 'debug' }), 'debug (color)', "start('logger', { level: 'debug' })");
_eq(r.start('cache', { ttl: 5 }), 'cache 5', "start('cache', { ttl: 5 })");
_eq(r.names(), ['logger', 'cache'], 'names()');`),
      test('Rejects duplicates and unknown plugins', js`const r = new PluginRegistry().register({ name: 'a', defaults: {}, init: () => 'a' });
_throws(() => r.register({ name: 'a', defaults: {}, init: () => 'again' }), 'registering "a" twice');
_throws(() => r.start('nope'), 'starting an unknown plugin');`),
      test("Overrides don't change the defaults", js`const defaults = { level: 'info' };
const r = new PluginRegistry().register({ name: 'log', defaults, init: c => c.level });
r.start('log', { level: 'debug' });
_eq(defaults, { level: 'info' }, 'the defaults object');
_eq(r.start('log'), 'info', 'starting again without overrides');`),
    ],
    hints: [
      'Like the builder: `register` returns `PluginRegistry<Registered & { [K in N]: C }>`, so each call adds one plugin to the type.',
      'At runtime it can return `this`; the type changes, the object doesn\'t, so the return needs a cast (`as unknown as …`).',
      '`init` as a property (`init: (config: Config) => string`) is checked strictly. As a method it would accept a mismatched config.',
    ],
  }),
];
