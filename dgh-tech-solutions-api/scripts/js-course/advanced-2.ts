/** JavaScript Advanced level, questions 26–37: events, observables, middleware, routing, a tiny virtual DOM, components and state. */
import { domTest, js, page, question, test } from './build';
import type { JsSpec, PageSpec } from './build';

const q = (s: JsSpec) => question('Advanced', s);
const p = (s: PageSpec) => page('Advanced', s);

export const advancedPart2 = [
  q({
    n: 26, title: 'Event emitter', slug: 'event-emitter', topic: 'patterns', minutes: 25,
    summary: 'on, off, once and emit: the pattern behind DOM events and Node streams.',
    question: 'Implement an event emitter with on, off, once, and emit.',
    details: [
      'Write `class EventEmitter` with `on(event, listener)`, `once(event, listener)`, `off(event, listener)` and `emit(event, ...args)`',
      '`on` and `once` return a function that removes that listener. `once` listeners run at most one time',
      '`emit` calls the event\'s listeners in the order they were added, with the arguments, and returns `true` if there were any listeners (`false` otherwise)',
      'Listeners added or removed **while** an event is being emitted don\'t change who is called for that emit. Add `listenerCount(event)` too',
    ],
    example: js`const chat = new EventEmitter();
const stop = chat.on('message', (from, text) => console.log(from + ': ' + text));
chat.once('message', () => console.log('first message!'));
chat.emit('message', 'ada', 'hi');   // both run
chat.emit('message', 'bo', 'hey');   // only the first
stop();`,
    starter: js`class EventEmitter {
  on(event, listener) {
  }

  once(event, listener) {
  }

  off(event, listener) {
  }

  emit(event, ...args) {
    return false;
  }

  listenerCount(event) {
    return 0;
  }
}`,
    solution: js`class EventEmitter {
  #listeners = new Map();

  #add(event, listener, once) {
    if (!this.#listeners.has(event)) {
      this.#listeners.set(event, []);
    }
    const entry = { listener, once };
    this.#listeners.get(event).push(entry);
    return () => this.#remove(event, entry);
  }

  #remove(event, entry) {
    const list = this.#listeners.get(event);
    if (!list) return;
    const index = list.indexOf(entry);
    if (index !== -1) list.splice(index, 1);
    if (list.length === 0) this.#listeners.delete(event);
  }

  on(event, listener) {
    return this.#add(event, listener, false);
  }

  once(event, listener) {
    return this.#add(event, listener, true);
  }

  off(event, listener) {
    const entry = this.#listeners.get(event)?.find(e => e.listener === listener);
    if (entry) this.#remove(event, entry);
  }

  emit(event, ...args) {
    const list = this.#listeners.get(event);
    if (!list || list.length === 0) {
      return false;
    }
    for (const entry of [...list]) {
      if (entry.once) this.#remove(event, entry);
      entry.listener.apply(this, args);
    }
    return true;
  }

  listenerCount(event) {
    return this.#listeners.get(event)?.length ?? 0;
  }
}`,
    tests: [
      test('on and emit', js`_fn(typeof EventEmitter, 'EventEmitter');
const e = new EventEmitter();
const log = [];
const stop = e.on('msg', (a, b) => log.push('1:' + a + b));
e.on('msg', a => log.push('2:' + a));
e.on('other', () => log.push('other'));
_eq(e.emit('msg', 'x', 'y'), true, 'emit with listeners returns');
_eq(log, ['1:xy', '2:x'], 'listeners called in order with the arguments');
_eq(e.emit('nobody'), false, 'emit without listeners returns');
_fn(typeof stop, 'the function returned by on()');
stop();
e.emit('msg', 'z');
_eq(log, ['1:xy', '2:x', '2:z'], 'after calling the function returned by on()');
_eq(e.listenerCount('msg'), 1, 'listenerCount("msg")');`),
      test('once and off', js`const e = new EventEmitter();
let n = 0;
e.once('ping', () => n++);
e.emit('ping'); e.emit('ping');
_eq(n, 1, 'a once listener after two emits');
_eq(e.listenerCount('ping'), 0, 'listenerCount after the once listener ran');
const f = () => n++;
e.on('ping', f);
e.off('ping', f);
e.emit('ping');
_eq(n, 1, 'after off()');
const g = () => n++;
e.once('ping', g);
e.off('ping', g);
e.emit('ping');
_eq(n, 1, 'a once listener removed with off() before it ran');
e.off('never-added', g);`),
      test('Changes during emit apply from the next emit', js`const e = new EventEmitter();
const log = [];
let second;
e.on('go', () => { log.push('a'); e.on('go', () => log.push('late')); e.off('go', second); });
second = () => log.push('b');
e.on('go', second);
e.emit('go');
_eq(log, ['a', 'b'], 'the first emit (late listener not called yet; b still called)');
log.length = 0;
e.emit('go');
_eq(log.includes('late') && !log.includes('b'), true, 'the second emit uses the updated listeners: ' + JSON.stringify(log));`),
    ],
    hints: ['Keep a `Map` from event name to an array of `{ listener, once }` entries.', 'In `emit`, loop over a **copy** of the array (`[...list]`) so changes during the loop don\'t affect it.'],
  }),
  q({
    n: 27, title: 'Observable', slug: 'observable', topic: 'patterns', minutes: 30,
    summary: 'A stream of values over time, with complete, error and unsubscribe.',
    question: 'Implement a simple observable pattern.',
    details: [
      'Write `class Observable` whose constructor takes `producer(subscriber)`. The producer calls `subscriber.next(value)`, `subscriber.error(err)` and `subscriber.complete()`, and may return a **teardown** function',
      '`subscribe(observer)` takes a function (used as `next`) or an object with any of `next`, `error`, `complete`. It runs the producer and returns `{ unsubscribe() }`',
      'After `complete`, `error` or `unsubscribe`, no more callbacks reach the observer, and the teardown runs **exactly once**. If the producer throws, that is an `error`',
      'Add `map(fn)`, which returns a new Observable of transformed values',
    ],
    example: js`const ticks = new Observable(sub => {
  let n = 0;
  const id = setInterval(() => sub.next(n++), 1000);
  return () => clearInterval(id);
});
const s = ticks.map(n => n * 10).subscribe(v => console.log(v));  // 0, 10, 20…
setTimeout(() => s.unsubscribe(), 3500);`,
    starter: js`class Observable {
  constructor(producer) {
    this.producer = producer;
  }

  subscribe(observer) {
    return { unsubscribe() {} };
  }

  map(fn) {
  }
}`,
    solution: js`class Observable {
  #producer;

  constructor(producer) {
    this.#producer = producer;
  }

  subscribe(observerOrNext) {
    const observer = typeof observerOrNext === 'function' ? { next: observerOrNext } : observerOrNext ?? {};
    let closed = false;
    let teardown = null;

    const close = () => {
      if (closed) return;
      closed = true;
      if (typeof teardown === 'function') teardown();
    };

    const subscriber = {
      next: value => { if (!closed) observer.next?.(value); },
      error: err => {
        if (closed) return;
        observer.error?.(err);
        close();
      },
      complete: () => {
        if (closed) return;
        observer.complete?.();
        close();
      },
      get closed() { return closed; },
    };

    try {
      teardown = this.#producer(subscriber);
    } catch (error) {
      subscriber.error(error);
    }
    // The producer may have completed before it returned its teardown.
    if (closed && typeof teardown === 'function') teardown();

    return { unsubscribe: close };
  }

  map(fn) {
    return new Observable(subscriber => {
      const inner = this.subscribe({
        next: value => subscriber.next(fn(value)),
        error: err => subscriber.error(err),
        complete: () => subscriber.complete(),
      });
      return () => inner.unsubscribe();
    });
  }
}`,
    tests: [
      test('Delivers values and stops after complete', js`_fn(typeof Observable, 'Observable');
let teardowns = 0;
const obs = new Observable(sub => { sub.next(1); sub.next(2); sub.complete(); sub.next(3); return () => teardowns++; });
const got = [];
let completed = 0;
obs.subscribe({ next: v => got.push(v), complete: () => completed++ });
_eq(got, [1, 2], 'values (nothing after complete)');
_eq(completed, 1, 'complete calls');
_eq(teardowns, 1, 'teardown runs once after a synchronous complete');
const fnGot = [];
obs.subscribe(v => fnGot.push(v));
_eq(fnGot, [1, 2], 'subscribing with a plain function');`),
      test('unsubscribe stops values and runs the teardown once', js`const c = _clock();
try {
  let teardowns = 0;
  const ticks = new Observable(sub => {
    let n = 0;
    const id = setInterval(() => sub.next(n++), 100);
    return () => { teardowns++; clearInterval(id); };
  });
  const got = [];
  const s = ticks.subscribe(v => got.push(v));
  _fn(typeof s.unsubscribe, 'unsubscribe');
  await c.tick(350);
  s.unsubscribe();
  s.unsubscribe();
  await c.tick(500);
  _eq(got, [0, 1, 2], 'values before unsubscribe');
  _eq(teardowns, 1, 'teardown calls');
  _eq(c.pending(), 0, 'timers left running');
} finally { c.restore(); }`),
      test('Errors end the subscription', js`let teardowns = 0, err, after = [];
const obs = new Observable(sub => { sub.next('a'); sub.error(new Error('broken')); sub.next('b'); sub.complete(); return () => teardowns++; });
let completes = 0;
obs.subscribe({ next: v => after.push(v), error: e => { err = e.message; }, complete: () => completes++ });
_eq([after, err, completes, teardowns], [['a'], 'broken', 0, 1], '[values, error, completes, teardowns]');
let thrown;
new Observable(() => { throw new Error('producer failed'); }).subscribe({ error: e => { thrown = e.message; } });
_eq(thrown, 'producer failed', 'a producer that throws');`),
      test('map transforms values', js`const got = [];
let done = false;
const source = new Observable(sub => { [1, 2, 3].forEach(n => sub.next(n)); sub.complete(); });
const mapped = source.map(n => n * 10);
assert(mapped instanceof Observable, 'map should return a new Observable');
mapped.subscribe({ next: v => got.push(v), complete: () => { done = true; } });
_eq(got, [10, 20, 30], 'mapped values');
_eq(done, true, 'complete passes through map');`),
    ],
    hints: [
      'In `subscribe`, wrap the observer in a "safe subscriber" with a `closed` flag: once closed, ignore every call.',
      'Store the teardown the producer returns, and call it from one `close()` function used by complete, error and unsubscribe.',
      'If the producer completes synchronously, the teardown isn\'t known yet when `complete` runs: call it after the producer returns.',
    ],
  }),
  q({
    n: 28, title: 'Pub-sub by topic', slug: 'pub-sub', topic: 'patterns', minutes: 20,
    summary: 'Publishers and subscribers that only share topic names.',
    question: 'Implement a pub-sub system that lets subscribers listen to specific topics.',
    details: [
      'Write `createPubSub()` returning `{ subscribe(topic, handler), publish(topic, data) }`',
      '`subscribe` returns an unsubscribe function. Handlers are called with `(data, topic)`',
      'A handler subscribed to `"*"` receives every topic. `publish` returns how many handlers it called',
      'One handler throwing must not stop the others: catch the error and report it with `console.error`',
    ],
    example: js`const bus = createPubSub();
const off = bus.subscribe('order.created', order => sendEmail(order));
bus.subscribe('*', (data, topic) => console.log('[log]', topic, data));
bus.publish('order.created', { id: 7 });  // 2
off();`,
    starter: js`function createPubSub() {
  return {
    subscribe(topic, handler) {
      return () => {};
    },
    publish(topic, data) {
      return 0;
    },
  };
}`,
    solution: js`function createPubSub() {
  const topics = new Map();

  return {
    subscribe(topic, handler) {
      if (!topics.has(topic)) {
        topics.set(topic, new Set());
      }
      topics.get(topic).add(handler);
      return () => {
        topics.get(topic)?.delete(handler);
      };
    },

    publish(topic, data) {
      const handlers = [...(topics.get(topic) ?? [])];
      if (topic !== '*') {
        handlers.push(...(topics.get('*') ?? []));
      }
      for (const handler of handlers) {
        try {
          handler(data, topic);
        } catch (error) {
          console.error(error);
        }
      }
      return handlers.length;
    },
  };
}`,
    tests: [
      test('Delivers only to the topic\'s subscribers', js`_fn(typeof createPubSub, 'createPubSub');
const bus = createPubSub();
const log = [];
bus.subscribe('a', (d, t) => log.push(['a1', d, t]));
bus.subscribe('a', d => log.push(['a2', d]));
bus.subscribe('b', d => log.push(['b', d]));
_eq(bus.publish('a', 1), 2, 'publish("a") returns');
_eq(log, [['a1', 1, 'a'], ['a2', 1]], 'calls');
_eq(bus.publish('nobody', 1), 0, 'publish to a topic with no subscribers');`),
      test('Unsubscribe and wildcard', js`const bus = createPubSub();
const log = [];
const off = bus.subscribe('news', d => log.push('news ' + d));
bus.subscribe('*', (d, t) => log.push('all ' + t + ' ' + d));
bus.publish('news', 1);
off();
_eq(bus.publish('news', 2), 1, 'handlers called after unsubscribing');
bus.publish('sport', 3);
_eq(log, ['news 1', 'all news 1', 'all news 2', 'all sport 3'], 'calls');`),
      test('A failing handler does not stop the others', js`const bus = createPubSub();
const errors = [];
const realError = console.error;
console.error = (...a) => errors.push(a);
try {
  const log = [];
  bus.subscribe('t', () => { throw new Error('bad handler'); });
  bus.subscribe('t', d => log.push(d));
  _eq(bus.publish('t', 'x'), 2, 'publish returns');
  _eq(log, ['x'], 'the second handler still ran');
  _eq(errors.length, 1, 'console.error calls');
} finally { console.error = realError; }`),
    ],
    hints: ['A `Map` from topic to a `Set` of handlers makes unsubscribing easy.', 'Wrap each handler call in `try { … } catch (e) { console.error(e); }`.'],
  }),
  q({
    n: 29, title: 'Middleware pipeline', slug: 'middleware', topic: 'patterns', minutes: 30,
    summary: 'Chain async functions that each decide when to call next().',
    question: 'Implement a middleware pipeline where each function can call next.',
    details: [
      'Write `createPipeline()` returning `{ use(fn), run(context) }`. `use` returns the pipeline so calls can be chained',
      'Each middleware is `async (context, next) => …`. Calling `await next()` runs the rest of the chain and then continues: code after it runs on the way back ("onion" order)',
      'A middleware that doesn\'t call `next` stops the chain. `run(context)` returns a Promise that resolves with the context, or rejects if any middleware throws (an earlier one can catch it with try/catch around `next()`)',
      'Calling `next()` twice in the same middleware rejects with `"next() called multiple times"`',
    ],
    example: js`const app = createPipeline()
  .use(async (ctx, next) => { const t = Date.now(); await next(); ctx.ms = Date.now() - t; })
  .use(async (ctx, next) => { if (!ctx.user) { ctx.status = 401; return; } await next(); })
  .use(async ctx => { ctx.body = 'Hello ' + ctx.user; });
await app.run({ user: 'ada' });`,
    starter: js`function createPipeline() {
  const middleware = [];
  return {
    use(fn) {
      middleware.push(fn);
      return this;
    },
    async run(context) {
      return context;
    },
  };
}`,
    solution: js`function createPipeline() {
  const middleware = [];

  return {
    use(fn) {
      middleware.push(fn);
      return this;
    },

    run(context) {
      let lastIndex = -1;
      const dispatch = async index => {
        if (index <= lastIndex) {
          throw new Error('next() called multiple times');
        }
        lastIndex = index;
        const fn = middleware[index];
        if (fn) {
          await fn(context, () => dispatch(index + 1));
        }
      };
      return dispatch(0).then(() => context);
    },
  };
}`,
    tests: [
      test('Onion order with async middleware', js`_fn(typeof createPipeline, 'createPipeline');
const log = [];
const app = createPipeline();
const same = app.use(async (ctx, next) => { log.push('a in'); await next(); log.push('a out'); });
assert(same === app, 'use() should return the pipeline');
app.use(async (ctx, next) => { log.push('b in'); await tick(5); await next(); log.push('b out'); })
  .use(async ctx => { log.push('c'); ctx.body = 'done'; });
const ctx = { id: 1 };
const out = await app.run(ctx);
_eq(log, ['a in', 'b in', 'c', 'b out', 'a out'], 'order');
assert(out === ctx, 'run() should resolve with the context');
_eq(ctx.body, 'done', 'ctx.body');`),
      test('Not calling next stops the chain', js`const log = [];
const app = createPipeline()
  .use(async (ctx, next) => { if (!ctx.user) { ctx.status = 401; return; } await next(); })
  .use(async ctx => { log.push('handler'); ctx.status = 200; });
_eq((await app.run({})).status, 401, 'status without a user');
_eq(log, [], 'later middleware calls');
_eq((await app.run({ user: 'ada' })).status, 200, 'status with a user (each run starts fresh)');`),
      test('Errors reject or can be caught upstream', js`const failing = createPipeline().use(async (ctx, next) => next()).use(async () => { throw new Error('db down'); });
const err = await _rejects(() => failing.run({}), 'a pipeline whose last middleware throws');
_eq(err && err.message, 'db down', 'the error');
const handled = createPipeline()
  .use(async (ctx, next) => { try { await next(); } catch (e) { ctx.status = 500; ctx.error = e.message; } })
  .use(async () => { throw new Error('boom'); });
_eq(await handled.run({}), { status: 500, error: 'boom' }, 'context after an upstream try/catch');
const twice = createPipeline().use(async (ctx, next) => { await next(); await next(); });
const e2 = await _rejects(() => twice.run({}), 'calling next() twice');
_eq(e2 && e2.message, 'next() called multiple times', 'the error message');`),
    ],
    hints: ['Write `dispatch(i)` that runs middleware `i` with `next = () => dispatch(i + 1)`.', 'Remember the highest index dispatched so far; dispatching an index again means next() was called twice.'],
  }),
  q({
    n: 30, title: 'Router with parameters', slug: 'router', topic: 'patterns', minutes: 25,
    summary: 'Match "/users/:id" style paths and pass the parameters to handlers.',
    question: 'Implement a router that maps URL paths to handlers and supports route parameters.',
    details: [
      'Write `createRouter()` returning `{ add(pattern, handler), resolve(url) }`; `add` returns the router for chaining',
      'Patterns are like `/users/:id/posts/:postId`: `:name` segments match any one segment, others must match exactly',
      '`resolve(url)` calls the **first** matching route\'s handler with `{ params, query, path }` and returns what it returns. Parameters are URL-decoded; `query` is an object built from the `?…` part; a trailing `/` and any `#hash` are ignored',
      'A route added with the pattern `"*"` is the fallback when nothing matches. With no match and no fallback, return `null`',
    ],
    example: js`const router = createRouter()
  .add('/', () => 'home')
  .add('/users/:id', ({ params, query }) => \`user \${params.id}, tab \${query.tab}\`)
  .add('*', () => 'not found');
router.resolve('/users/42?tab=posts');  // "user 42, tab posts"`,
    starter: js`function createRouter() {
  const routes = [];
  return {
    add(pattern, handler) {
      routes.push({ pattern, handler });
      return this;
    },
    resolve(url) {
      return null;
    },
  };
}`,
    solution: js`function createRouter() {
  const routes = [];
  let fallback = null;
  const segments = path => path.split('/').filter(Boolean);

  return {
    add(pattern, handler) {
      if (pattern === '*') {
        fallback = handler;
      } else {
        routes.push({ parts: segments(pattern), handler });
      }
      return this;
    },

    resolve(url) {
      const [pathname, search = ''] = url.split('#')[0].split('?');
      const query = Object.fromEntries(new URLSearchParams(search));
      const parts = segments(pathname);

      for (const route of routes) {
        if (route.parts.length !== parts.length) continue;
        const params = {};
        const matches = route.parts.every((part, i) => {
          if (part.startsWith(':')) {
            params[part.slice(1)] = decodeURIComponent(parts[i]);
            return true;
          }
          return part === parts[i];
        });
        if (matches) {
          return route.handler({ params, query, path: pathname });
        }
      }
      return fallback ? fallback({ params: {}, query, path: pathname }) : null;
    },
  };
}`,
    tests: [
      test('Static routes and parameters', js`_fn(typeof createRouter, 'createRouter');
const r = createRouter();
const same = r.add('/', () => 'home');
assert(same === r, 'add() should return the router');
r.add('/about', () => 'about')
 .add('/users/:id', ({ params }) => 'user ' + params.id)
 .add('/users/:id/posts/:postId', ({ params }) => params.id + '/' + params.postId);
_eq(r.resolve('/'), 'home', 'resolve("/")');
_eq(r.resolve('/about'), 'about', 'resolve("/about")');
_eq(r.resolve('/users/42'), 'user 42', 'resolve("/users/42")');
_eq(r.resolve('/users/7/posts/99'), '7/99', 'resolve("/users/7/posts/99")');
_eq(r.resolve('/users/a%20b'), 'user a b', 'parameters are decoded');
_eq(r.resolve('/users'), null, 'no match and no fallback');`),
      test('Query, trailing slash and hash', js`const r = createRouter().add('/search/:kind', ctx => ctx);
const ctx = r.resolve('/search/books/?q=js&page=2#top');
_eq(ctx && ctx.params, { kind: 'books' }, 'params');
_eq(ctx && ctx.query, { q: 'js', page: '2' }, 'query');
_eq(ctx && ctx.path, '/search/books/', 'path (without the query and hash)');`),
      test('First match wins; fallback', js`const r = createRouter()
  .add('/users/me', () => 'me')
  .add('/users/:id', () => 'by id')
  .add('*', ({ path }) => 'not found: ' + path);
_eq(r.resolve('/users/me'), 'me', 'the first matching route');
_eq(r.resolve('/users/5'), 'by id', 'the parameter route');
_eq(r.resolve('/nope/x'), 'not found: /nope/x', 'the fallback');`),
    ],
    hints: ['Split patterns and paths into segments with `split(\'/\').filter(Boolean)`; that also ignores a trailing slash.', 'A route matches when both have the same number of segments and each segment is equal or is a `:param`.', '`new URLSearchParams(search)` parses the query string.'],
  }),
  p({
    n: 31, title: 'Virtual DOM: create and render', slug: 'vdom-render', topic: 'virtual-dom', minutes: 30,
    summary: 'Describe the UI with plain objects, then turn them into real DOM.',
    question: 'Implement a simple virtual DOM representation and render it to the real DOM.',
    details: [
      'Write `h(type, props, ...children)` returning `{ type, props, children }`. `props` is `{}` when null. Children are flattened (arrays inside arrays), `null`/`undefined`/`true`/`false` are dropped, and numbers become strings. Text children are plain strings',
      'Write `render(vnode, container)` that replaces the container\'s contents with real DOM built from the vnode',
      'Props: functions named `onSomething` become event listeners (`onClick` → `"click"`), `className` sets the class, `true` sets an empty attribute, `false`/`null` are skipped, everything else uses `setAttribute`',
      'Strings become **text nodes**, so `"<b>"` shows up as text, not as HTML',
    ],
    example: js`const view = h('ul', { className: 'list' },
  h('li', null, 'Apples'),
  ['Pears', 'Plums'].map(f => h('li', null, f)),
  h('button', { onClick: () => alert('hi') }, 'Count: ', 3));
render(view, document.getElementById('app'));`,
    body: `<div id="app"></div>`,
    css: `.list { padding-left: 1.25rem; }`,
    starter: js`function h(type, props, ...children) {
  return { type, props, children };
}

function render(vnode, container) {
  // Build real elements and text nodes from the vnode
}

render(h('p', null, 'Hello from the virtual DOM'), document.getElementById('app'));`,
    solution: js`function normalize(children) {
  const out = [];
  for (const child of children) {
    if (Array.isArray(child)) {
      out.push(...normalize(child));
    } else if (child === null || child === undefined || typeof child === 'boolean') {
      continue;
    } else {
      out.push(typeof child === 'object' ? child : String(child));
    }
  }
  return out;
}

function h(type, props, ...children) {
  return { type, props: props ?? {}, children: normalize(children) };
}

function createNode(vnode) {
  if (typeof vnode === 'string') {
    return document.createTextNode(vnode);
  }
  const el = document.createElement(vnode.type);
  for (const [name, value] of Object.entries(vnode.props)) {
    if (name.startsWith('on') && typeof value === 'function') {
      el.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (name === 'className') {
      el.className = value;
    } else if (value === true) {
      el.setAttribute(name, '');
    } else if (value !== false && value !== null && value !== undefined) {
      el.setAttribute(name, value);
    }
  }
  for (const child of vnode.children) {
    el.appendChild(createNode(child));
  }
  return el;
}

function render(vnode, container) {
  container.replaceChildren(createNode(vnode));
}

let count = 0;
const app = document.getElementById('app');
function view() {
  return h('div', null,
    h('ul', { className: 'list' }, ['Apples', 'Pears', 'Plums'].map(f => h('li', null, f))),
    h('button', { type: 'button', onClick: () => { count++; render(view(), app); } }, 'Clicked ', count, ' times'));
}
render(view(), app);`,
    tests: [
      domTest('h() builds vnodes', js`_fn(typeof h, 'h');
const v = h('ul', { className: 'list' }, h('li', null, 'a'), [h('li', null, 'b'), [h('li', null, 'c')]], null, false, 5);
_eq(v.type, 'ul', 'type');
_eq(v.props, { className: 'list' }, 'props');
_eq(v.children.length, 4, 'children (flattened, null/false dropped)');
_eq(v.children[3], '5', 'a number child becomes a string');
_eq(v.children[2], { type: 'li', props: {}, children: ['c'] }, 'a nested child (props {} when null)');`),
      domTest('render() builds real DOM', js`_fn(typeof render, 'render');
const box = _mount('<div class="target"><p>old content</p></div>');
try {
  const target = box.firstElementChild;
  render(h('section', { className: 'card', id: 'main', 'data-x': '1', hidden: false, title: null },
    h('h2', null, 'Title'),
    h('p', null, 'Hello <b>world</b>'),
    h('input', { type: 'checkbox', checked: true })), target);
  _eq(target.children.length, 1, 'children of the container (old content replaced)');
  const s = target.firstElementChild;
  _eq(s.tagName, 'SECTION', 'tag');
  _eq([s.className, s.id, s.getAttribute('data-x')], ['card', 'main', '1'], 'class, id and data-x');
  _eq([s.hasAttribute('hidden'), s.hasAttribute('title')], [false, false], 'false and null props are skipped');
  _eq(s.querySelector('p').textContent, 'Hello <b>world</b>', 'text stays text');
  _eq(s.querySelector('b'), null, 'no <b> element is created from text');
  _eq(s.querySelector('input').hasAttribute('checked'), true, 'a true prop sets the attribute');
} finally { box.remove(); }`),
      domTest('Event props become listeners', js`const box = _mount('<div></div>');
try {
  let clicks = 0;
  render(h('button', { onClick: () => clicks++ }, 'Go'), box.firstElementChild);
  const button = box.querySelector('button');
  _eq(button.hasAttribute('onClick') || button.hasAttribute('onclick'), false, 'onClick should not be an attribute');
  _click(button);
  _click(button);
  _eq(clicks, 2, 'clicks handled');
} finally { box.remove(); }`),
    ],
    hints: ['Flatten children recursively, skipping `null`, `undefined` and booleans.', 'A recursive `createNode(vnode)`: text nodes for strings, elements (with props and children) for objects.', 'Use `container.replaceChildren(node)` to swap the contents.'],
  }),
  q({
    n: 32, title: 'Virtual DOM diff', slug: 'vdom-diff', topic: 'virtual-dom', minutes: 35,
    summary: 'Compare two virtual trees and list exactly what changed.',
    question: 'Implement a diff algorithm that compares two virtual DOM trees and identifies added, removed, and changed nodes.',
    details: [
      'Vnodes are `{ type, props, children }` (as `h()` makes them); text nodes are strings. Write `diff(oldTree, newTree)` returning an array of changes. A `path` is the list of child indexes from the root (`[]` is the root, `[1, 0]` is the first child of the second child)',
      '`{ type: "add", path, node }` and `{ type: "remove", path }` when a child exists only in the new or only in the old tree (children are compared by index)',
      '`{ type: "replace", path, node }` when the element types differ, or one side is text and the other an element. `{ type: "text", path, value }` when two strings differ',
      '`{ type: "props", path, set, remove }` when props differ: `set` holds new or changed props, `remove` lists removed prop names in their old order',
      'Order: for each node, its props change (if any) comes first, then its children from index 0 up, depth first. Identical trees give `[]`',
    ],
    example: js`const before = { type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['A'] }] };
const after = { type: 'ul', props: { class: 'x' }, children: [{ type: 'li', props: {}, children: ['B'] }, 'new'] };
diff(before, after);
// [{ type: 'props', path: [], set: { class: 'x' }, remove: [] },
//  { type: 'text', path: [0, 0], value: 'B' },
//  { type: 'add', path: [1], node: 'new' }]`,
    starter: js`function diff(oldTree, newTree) {
  const changes = [];
  return changes;
}`,
    solution: js`const isText = node => typeof node === 'string';

function diffProps(oldProps, newProps) {
  const set = {};
  const remove = [];
  for (const [key, value] of Object.entries(newProps)) {
    if (!Object.hasOwn(oldProps, key) || !Object.is(oldProps[key], value)) {
      set[key] = value;
    }
  }
  for (const key of Object.keys(oldProps)) {
    if (!Object.hasOwn(newProps, key)) {
      remove.push(key);
    }
  }
  return Object.keys(set).length > 0 || remove.length > 0 ? { set, remove } : null;
}

function diff(oldNode, newNode, path = [], changes = []) {
  if (oldNode === undefined) {
    changes.push({ type: 'add', path, node: newNode });
  } else if (newNode === undefined) {
    changes.push({ type: 'remove', path });
  } else if (isText(oldNode) && isText(newNode)) {
    if (oldNode !== newNode) changes.push({ type: 'text', path, value: newNode });
  } else if (isText(oldNode) || isText(newNode) || oldNode.type !== newNode.type) {
    changes.push({ type: 'replace', path, node: newNode });
  } else {
    const props = diffProps(oldNode.props, newNode.props);
    if (props) changes.push({ type: 'props', path, ...props });
    const length = Math.max(oldNode.children.length, newNode.children.length);
    for (let i = 0; i < length; i++) {
      diff(oldNode.children[i], newNode.children[i], [...path, i], changes);
    }
  }
  return changes;
}`,
    tests: [
      test('Identical trees, text and props', js`_fn(typeof diff, 'diff');
const h = (type, props, ...children) => ({ type, props: props || {}, children });
const a = h('div', { id: 'x' }, h('p', null, 'hi'), 'tail');
_eq(diff(a, h('div', { id: 'x' }, h('p', null, 'hi'), 'tail')), [], 'identical trees');
_eq(diff(a, h('div', { id: 'x' }, h('p', null, 'bye'), 'tail')), [{ type: 'text', path: [0, 0], value: 'bye' }], 'a text change');
_eq(diff(h('a', { href: '/a', title: 't', rel: 'x' }), h('a', { href: '/b', rel: 'x', target: '_blank' })),
  [{ type: 'props', path: [], set: { href: '/b', target: '_blank' }, remove: ['title'] }], 'props changes');`),
      test('Added, removed and replaced nodes', js`const h = (type, props, ...children) => ({ type, props: props || {}, children });
_eq(diff(h('ul', null, h('li', null, 'A')), h('ul', null, h('li', null, 'A'), h('li', null, 'B'))),
  [{ type: 'add', path: [1], node: h('li', null, 'B') }], 'an added child');
_eq(diff(h('ul', null, h('li', null, 'A'), h('li', null, 'B'), 'C'), h('ul', null, h('li', null, 'A'))),
  [{ type: 'remove', path: [1] }, { type: 'remove', path: [2] }], 'removed children');
_eq(diff(h('div', null, h('p', null, 'x')), h('div', null, h('span', null, 'x'))),
  [{ type: 'replace', path: [0], node: h('span', null, 'x') }], 'a different element type');
_eq(diff(h('div', null, 'text'), h('div', null, h('b', null, 'text'))),
  [{ type: 'replace', path: [0], node: h('b', null, 'text') }], 'text replaced by an element');
_eq(diff(h('div'), h('section')), [{ type: 'replace', path: [], node: h('section') }], 'a different root');`),
      test('Order of several changes', js`const h = (type, props, ...children) => ({ type, props: props || {}, children });
const before = h('ul', {}, h('li', { class: 'a' }, 'A', h('em', null, 'x')), h('li', null, 'B'));
const after = h('ul', { class: 'list' }, h('li', { class: 'b' }, 'A2', h('em', null, 'y')), h('li', null, 'B'), h('li', null, 'C'));
_eq(diff(before, after), [
  { type: 'props', path: [], set: { class: 'list' }, remove: [] },
  { type: 'props', path: [0], set: { class: 'b' }, remove: [] },
  { type: 'text', path: [0, 0], value: 'A2' },
  { type: 'text', path: [0, 1, 0], value: 'y' },
  { type: 'add', path: [2], node: h('li', null, 'C') },
], 'all changes, in order');`),
    ],
    hints: ['Recurse with the path so far and one shared `changes` array.', 'Check the cases in order: only new → add, only old → remove, both text, different kinds → replace, otherwise props then children.', 'Loop children up to the **longer** of the two lists; a missing side is `undefined`.'],
  }),
  p({
    n: 33, title: 'Component system', slug: 'component-system', topic: 'components', minutes: 30,
    summary: 'A small base class with props, state and automatic re-rendering.',
    question: 'Implement a basic component system that supports state, props, and render updates.',
    details: [
      'Write `class Component` with `constructor(props = {})` that sets `this.props`, `this.state = {}` and `this.element = null`',
      'Subclasses implement `render()`, which returns a DOM element. `mount(container)` renders, appends the element, stores it in `this.element` and returns `this`',
      '`setState(update)` merges an object (or the result of `update(state, props)` when it\'s a function) into `this.state`, then re-renders: the new element **replaces** the old one in the page',
      '`setProps(partial)` merges new props and re-renders the same way. Before `mount`, both just update the data',
    ],
    example: js`class Counter extends Component {
  constructor(props) { super(props); this.state = { count: 0 }; }
  render() {
    const button = document.createElement('button');
    button.textContent = \`\${this.props.label}: \${this.state.count}\`;
    button.onclick = () => this.setState(s => ({ count: s.count + 1 }));
    return button;
  }
}
new Counter({ label: 'Likes' }).mount(document.getElementById('app'));`,
    body: `<div id="app"></div>`,
    starter: js`class Component {
  constructor(props = {}) {
    this.props = props;
    this.state = {};
    this.element = null;
  }

  setState(update) {
  }

  setProps(partial) {
  }

  mount(container) {
    return this;
  }

  render() {
    throw new Error('Components must implement render()');
  }
}`,
    solution: js`class Component {
  constructor(props = {}) {
    this.props = props;
    this.state = {};
    this.element = null;
  }

  setState(update) {
    const partial = typeof update === 'function' ? update(this.state, this.props) : update;
    this.state = { ...this.state, ...partial };
    this.update();
  }

  setProps(partial) {
    this.props = { ...this.props, ...partial };
    this.update();
  }

  mount(container) {
    this.element = this.render();
    container.appendChild(this.element);
    return this;
  }

  update() {
    if (!this.element) return;
    const next = this.render();
    this.element.replaceWith(next);
    this.element = next;
  }

  render() {
    throw new Error('Components must implement render()');
  }
}

class Counter extends Component {
  constructor(props) {
    super(props);
    this.state = { count: 0 };
  }

  render() {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = \`\${this.props.label}: \${this.state.count}\`;
    button.addEventListener('click', () => this.setState(s => ({ count: s.count + 1 })));
    return button;
  }
}

new Counter({ label: 'Likes' }).mount(document.getElementById('app'));`,
    tests: [
      domTest('mount renders into the container', js`_fn(typeof Component, 'Component');
class Hello extends Component {
  render() { const p = document.createElement('p'); p.textContent = 'Hi ' + this.props.name; return p; }
}
const box = _mount('<div></div>');
try {
  const c = new Hello({ name: 'Ada' });
  _eq([c.state, c.element], [{}, null], 'state and element before mount');
  const ret = c.mount(box.firstElementChild);
  assert(ret === c, 'mount() should return the component');
  _eq(box.firstElementChild.innerHTML, '<p>Hi Ada</p>', 'the container');
  assert(c.element === box.querySelector('p'), 'this.element should be the rendered element');
} finally { box.remove(); }`),
      domTest('setState merges and re-renders in place', js`class Counter extends Component {
  constructor(props) { super(props); this.state = { count: props.start, other: 'kept' }; }
  render() {
    const b = document.createElement('button');
    b.textContent = this.props.label + ': ' + this.state.count;
    b.addEventListener('click', () => this.setState(s => ({ count: s.count + 1 })));
    return b;
  }
}
const box = _mount('<div><span>before</span><i></i><span>after</span></div>');
try {
  const host = box.firstElementChild;
  const c = new Counter({ label: 'Likes', start: 5 });
  c.mount(host.querySelector('i'));
  _click(host.querySelector('button'));
  _click(host.querySelector('button'));
  _eq(_text(host.querySelector('button')), 'Likes: 7', 'text after two clicks');
  _eq(host.querySelectorAll('button').length, 1, 'buttons in the page (the old one must be replaced)');
  assert(c.element === host.querySelector('button'), 'this.element should be the new element');
  c.setState({ count: 0 });
  _eq(c.state, { count: 0, other: 'kept' }, 'state after setState (merged)');
  c.setState(s => ({ count: s.count + 1 }));
  c.setState(s => ({ count: s.count + 1 }));
  _eq(_text(c.element), 'Likes: 2', 'two function updates in a row');
} finally { box.remove(); }`),
      domTest('setProps re-renders; updates before mount are safe', js`class Label extends Component {
  render() { const s = document.createElement('span'); s.textContent = this.props.text + (this.state.mark || ''); return s; }
}
const box = _mount('<div></div>');
try {
  const c = new Label({ text: 'one', size: 1 });
  c.setState({ mark: '!' });
  c.setProps({ text: 'two' });
  _eq(c.props, { text: 'two', size: 1 }, 'props after setProps (merged)');
  c.mount(box.firstElementChild);
  _eq(_text(box), 'two!', 'rendered after mount');
  c.setProps({ text: 'three' });
  _eq(_text(box), 'three!', 'after setProps');
} finally { box.remove(); }`),
    ],
    hints: ['Keep the rendered element in `this.element`; on update, call `render()` again and swap with `this.element.replaceWith(next)`.', 'Before mount there\'s no element, so just update the data.'],
  }),
  q({
    n: 34, title: 'A small store', slug: 'store', topic: 'state', minutes: 20,
    summary: 'getState, dispatch and subscribe around a reducer: the core of Redux.',
    question: 'Implement a store with getState, dispatch, subscribe, and reducer support.',
    details: [
      'Write `createStore(reducer, initialState)` returning `{ getState, dispatch, subscribe }`. If `initialState` is `undefined`, start from `reducer(undefined, { type: "@@INIT" })`',
      '`dispatch(action)` requires an object with a string `type` (otherwise throw a `TypeError`), sets the state to `reducer(state, action)`, calls every listener, and returns the action',
      '`subscribe(listener)` returns an unsubscribe function. Listeners take no arguments: they call `getState()`. Unsubscribing during a dispatch doesn\'t skip anyone in that dispatch',
    ],
    example: js`const counter = (state = { count: 0 }, action) =>
  action.type === 'add' ? { count: state.count + action.by } : state;
const store = createStore(counter);
store.subscribe(() => console.log(store.getState()));
store.dispatch({ type: 'add', by: 2 });  // { count: 2 }`,
    starter: js`function createStore(reducer, initialState) {
  let state = initialState;
  return {
    getState: () => state,
    dispatch(action) {},
    subscribe(listener) {
      return () => {};
    },
  };
}`,
    solution: js`function createStore(reducer, initialState) {
  let state = initialState === undefined ? reducer(undefined, { type: '@@INIT' }) : initialState;
  let listeners = [];

  return {
    getState: () => state,

    dispatch(action) {
      if (action === null || typeof action !== 'object' || typeof action.type !== 'string') {
        throw new TypeError('Actions must be objects with a string "type"');
      }
      state = reducer(state, action);
      for (const listener of [...listeners]) {
        listener();
      }
      return action;
    },

    subscribe(listener) {
      listeners.push(listener);
      return () => {
        listeners = listeners.filter(l => l !== listener);
      };
    },
  };
}`,
    tests: [
      test('Reducer, initial state and dispatch', js`_fn(typeof createStore, 'createStore');
const counter = (state = { count: 0 }, action) => action.type === 'add' ? { count: state.count + action.by } : state;
const s = createStore(counter);
_eq(s.getState(), { count: 0 }, 'state from the reducer default');
const action = { type: 'add', by: 3 };
assert(s.dispatch(action) === action, 'dispatch should return the action');
_eq(s.getState(), { count: 3 }, 'state after dispatch');
_eq(createStore(counter, { count: 10 }).getState(), { count: 10 }, 'an explicit initial state');
_throws(() => s.dispatch('add'), 'dispatching a string');
_throws(() => s.dispatch({ by: 1 }), 'dispatching an action without a type');`),
      test('Listeners see the new state; unsubscribe', js`const s = createStore((st = 0, a) => a.type === 'inc' ? st + 1 : st);
const seen = [];
const off = s.subscribe(() => seen.push(s.getState()));
s.dispatch({ type: 'inc' }); s.dispatch({ type: 'noop' });
off(); off();
s.dispatch({ type: 'inc' });
_eq(seen, [1, 1], 'states seen by the listener');
_eq(s.getState(), 2, 'final state');`),
      test('Unsubscribing during a dispatch skips nobody', js`const s = createStore((st = 0) => st + 1);
const calls = [];
let offB;
s.subscribe(() => { calls.push('a'); offB(); });
offB = s.subscribe(() => calls.push('b'));
s.subscribe(() => calls.push('c'));
s.dispatch({ type: 'x' });
_eq(calls, ['a', 'b', 'c'], 'calls in the first dispatch');
calls.length = 0;
s.dispatch({ type: 'x' });
_eq(calls, ['a', 'c'], 'calls in the next dispatch');`),
    ],
    hints: ['Keep `state` and an array of listeners in the closure.', 'Loop over a copy of the listeners in `dispatch`, and make unsubscribe build a new array without the listener.'],
  }),
  q({
    n: 35, title: 'Undo and redo', slug: 'undo-redo', topic: 'state', minutes: 20,
    summary: 'Past, present and future stacks for an editor\'s history.',
    question: 'Implement undo and redo functionality for a text editor or drawing application.',
    details: [
      'Write `createHistory(initial, { limit = 100 } = {})` returning an object with a `state` getter, `push(next)`, `undo()`, `redo()`, and `canUndo` / `canRedo` getters',
      '`push` makes `next` the current state and clears the redo history. Pushing a value equal to the current one (`Object.is`) does nothing',
      '`undo` and `redo` move one step and return the new current state; with nothing to undo/redo they return the current state unchanged',
      'Keep at most `limit` undo steps: the oldest are dropped',
    ],
    example: js`const doc = createHistory('');
doc.push('H'); doc.push('Hi'); doc.push('Hi!');
doc.undo();   // "Hi"
doc.undo();   // "H"
doc.redo();   // "Hi"
doc.push('Hey');  // the redo history ("Hi!") is gone
doc.canRedo;  // false`,
    starter: js`function createHistory(initial, { limit = 100 } = {}) {
  let present = initial;
  return {
    get state() { return present; },
    push(next) { present = next; },
    undo() { return present; },
    redo() { return present; },
    get canUndo() { return false; },
    get canRedo() { return false; },
  };
}`,
    solution: js`function createHistory(initial, { limit = 100 } = {}) {
  const past = [];
  let present = initial;
  let future = [];

  return {
    get state() { return present; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },

    push(next) {
      if (Object.is(next, present)) return present;
      past.push(present);
      if (past.length > limit) past.shift();
      present = next;
      future = [];
      return present;
    },

    undo() {
      if (past.length > 0) {
        future.push(present);
        present = past.pop();
      }
      return present;
    },

    redo() {
      if (future.length > 0) {
        past.push(present);
        present = future.pop();
      }
      return present;
    },
  };
}`,
    tests: [
      test('Undo and redo move through the history', js`_fn(typeof createHistory, 'createHistory');
const h = createHistory('');
_eq([h.canUndo, h.canRedo], [false, false], '[canUndo, canRedo] at the start');
h.push('H'); h.push('Hi'); h.push('Hi!');
_eq([h.undo(), h.undo(), h.state], ['Hi', 'H', 'H'], 'two undos');
_eq([h.canUndo, h.canRedo], [true, true], '[canUndo, canRedo] in the middle');
_eq([h.redo(), h.redo(), h.redo()], ['Hi', 'Hi!', 'Hi!'], 'three redos (the last has nothing to redo)');
_eq([h.undo(), h.undo(), h.undo(), h.undo()], ['Hi', 'H', '', ''], 'undo past the start');`),
      test('push clears redo; equal values are ignored', js`const h = createHistory(0);
h.push(1); h.push(2); h.undo();
h.push(5);
_eq([h.state, h.canRedo], [5, false], 'state and canRedo after pushing');
h.push(5);
h.undo();
_eq(h.state, 1, 'pushing the same value again added no step');
const shapes = [{ id: 1 }];
const d = createHistory(shapes);
d.push([...shapes, { id: 2 }]);
_eq(d.undo(), [{ id: 1 }], 'works with arrays of shapes');`),
      test('The limit drops the oldest steps', js`const h = createHistory('a', { limit: 2 });
h.push('b'); h.push('c'); h.push('d');
_eq([h.undo(), h.undo(), h.undo()], ['c', 'b', 'b'], 'undo with limit 2');
_eq(h.canUndo, false, 'canUndo after reaching the limit');`),
    ],
    hints: ['Keep three things: a `past` stack, the `present` value and a `future` stack.', 'Undo moves present onto future and pops past; redo is the mirror. A new push empties future.'],
  }),
  q({
    n: 36, title: 'Form state manager', slug: 'form-state', topic: 'state', minutes: 30,
    summary: 'Values, errors, touched fields and submission in one place.',
    question: 'Implement a form state manager that tracks values, errors, touched fields, and validation.',
    details: [
      'Write `createForm({ initialValues, validate })`. `validate(values)` returns an object of error messages by field (fields with no error are left out)',
      'Return `getState()` → `{ values, errors, touched, isValid }` (copies, so changing them doesn\'t change the form), `setValue(name, value)`, `setTouched(name)` and `fieldError(name)`: the error message, but only once the field is touched (otherwise `null`)',
      '`submit(onSubmit)` marks every field as touched; if the form is valid it calls `onSubmit(values)` and returns `true`, otherwise `false`. `reset()` restores the initial values and clears touched',
      '`subscribe(listener)` calls `listener(state)` after every change and returns an unsubscribe function. Errors are recalculated on every change',
    ],
    example: js`const form = createForm({
  initialValues: { email: '', password: '' },
  validate: v => ({
    ...(v.email.includes('@') ? {} : { email: 'Enter a valid email' }),
    ...(v.password.length >= 8 ? {} : { password: 'At least 8 characters' }),
  }),
});
form.setValue('email', 'ada@example.com');
form.fieldError('password');  // null: not touched yet
form.submit(values => api.signUp(values));  // false; now every error shows`,
    starter: js`function createForm({ initialValues, validate = () => ({}) }) {
  let values = { ...initialValues };
  return {
    getState: () => ({ values, errors: {}, touched: {}, isValid: true }),
    setValue(name, value) {},
    setTouched(name) {},
    fieldError(name) { return null; },
    submit(onSubmit) { return false; },
    reset() {},
    subscribe(listener) { return () => {}; },
  };
}`,
    solution: js`function createForm({ initialValues, validate = () => ({}) }) {
  let values = { ...initialValues };
  let touched = {};
  const listeners = new Set();

  const check = () => Object.fromEntries(Object.entries(validate(values) ?? {}).filter(([, message]) => message));
  let errors = check();

  const getState = () => ({
    values: { ...values },
    errors: { ...errors },
    touched: { ...touched },
    isValid: Object.keys(errors).length === 0,
  });

  const changed = () => {
    errors = check();
    const state = getState();
    for (const listener of [...listeners]) listener(state);
  };

  return {
    getState,

    setValue(name, value) {
      values = { ...values, [name]: value };
      changed();
    },

    setTouched(name) {
      touched = { ...touched, [name]: true };
      changed();
    },

    fieldError(name) {
      return touched[name] ? errors[name] ?? null : null;
    },

    submit(onSubmit) {
      touched = Object.fromEntries(Object.keys({ ...values, ...errors }).map(name => [name, true]));
      changed();
      if (Object.keys(errors).length > 0) {
        return false;
      }
      onSubmit({ ...values });
      return true;
    },

    reset() {
      values = { ...initialValues };
      touched = {};
      changed();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}`,
    tests: [
      test('Values, errors and isValid', js`_fn(typeof createForm, 'createForm');
const validate = v => ({ ...(v.email.includes('@') ? {} : { email: 'Enter a valid email' }), ...(v.age >= 18 ? {} : { age: 'Must be 18+' }) });
const f = createForm({ initialValues: { email: '', age: 20 }, validate });
_eq(f.getState(), { values: { email: '', age: 20 }, errors: { email: 'Enter a valid email' }, touched: {}, isValid: false }, 'initial state');
f.setValue('email', 'ada@example.com');
f.setValue('age', 16);
_eq(f.getState().errors, { age: 'Must be 18+' }, 'errors after changes');
f.setValue('age', 30);
_eq(f.getState().isValid, true, 'isValid when there are no errors');
const st = f.getState();
st.values.email = 'changed';
_eq(f.getState().values.email, 'ada@example.com', 'getState() returns copies');`),
      test('Errors show only for touched fields', js`const f = createForm({ initialValues: { name: '' }, validate: v => v.name ? {} : { name: 'Required' } });
_eq(f.fieldError('name'), null, 'fieldError before touching');
f.setTouched('name');
_eq(f.fieldError('name'), 'Required', 'fieldError after touching');
f.setValue('name', 'Ada');
_eq(f.fieldError('name'), null, 'fieldError once fixed');
_eq(f.getState().touched, { name: true }, 'touched');`),
      test('submit, reset and subscribe', js`const f = createForm({ initialValues: { email: '', password: '' }, validate: v => ({ ...(v.email ? {} : { email: 'Required' }), ...(v.password.length >= 8 ? {} : { password: 'Too short' }) }) });
const states = [];
const off = f.subscribe(s => states.push(s.isValid));
let submitted = null;
_eq(f.submit(v => { submitted = v; }), false, 'submit when invalid');
_eq(submitted, null, 'onSubmit when invalid');
_eq(f.getState().touched, { email: true, password: true }, 'touched after submit');
_eq([f.fieldError('email'), f.fieldError('password')], ['Required', 'Too short'], 'errors after submit');
f.setValue('email', 'a@b.co'); f.setValue('password', 'longenough');
_eq(f.submit(v => { submitted = v; }), true, 'submit when valid');
_eq(submitted, { email: 'a@b.co', password: 'longenough' }, 'values passed to onSubmit');
off();
f.reset();
_eq(f.getState().values, { email: '', password: '' }, 'values after reset');
_eq(f.getState().touched, {}, 'touched after reset');
_eq(states, [false, false, true, true], 'isValid seen by the listener (none after unsubscribing)');`),
    ],
    hints: ['Keep `values`, `touched` and `errors` in the closure; recompute `errors = validate(values)` in one `changed()` function.', 'Return copies from `getState()` with spread.', 'Submitting marks every field as touched before checking validity.'],
  }),
  q({
    n: 37, title: 'API cache with expiry', slug: 'api-cache', topic: 'caching', minutes: 20,
    summary: 'Cache responses for a while, and throw them away on demand.',
    question: 'Implement an API cache with expiration and invalidation.',
    details: [
      'Write `createApiCache({ fetcher, ttl = 60000 })`. `fetcher(key)` returns a promise of the data',
      '`get(key)` returns a promise: the cached value if it was stored less than `ttl` ms ago (`Date.now()`), otherwise a fresh `fetcher(key)` result, which is then cached',
      'Failed fetches are not cached. `invalidate(key)` removes one entry; `invalidate(fn)` removes every entry whose key makes `fn(key)` true; `invalidate()` clears everything',
    ],
    example: js`const users = createApiCache({ fetcher: id => fetch('/api/users/' + id).then(r => r.json()), ttl: 30000 });
await users.get(1);  // network
await users.get(1);  // cache
users.invalidate(1); // after editing the user
users.invalidate(key => String(key).startsWith('team:'));`,
    starter: js`function createApiCache({ fetcher, ttl = 60000 }) {
  return {
    get(key) {
      return fetcher(key);
    },
    invalidate(keyOrFn) {},
  };
}`,
    solution: js`function createApiCache({ fetcher, ttl = 60000 }) {
  const entries = new Map();

  return {
    async get(key) {
      const entry = entries.get(key);
      if (entry && Date.now() - entry.storedAt < ttl) {
        return entry.value;
      }
      const value = await fetcher(key);
      entries.set(key, { value, storedAt: Date.now() });
      return value;
    },

    invalidate(keyOrFn) {
      if (keyOrFn === undefined) {
        entries.clear();
      } else if (typeof keyOrFn === 'function') {
        for (const key of [...entries.keys()]) {
          if (keyOrFn(key)) entries.delete(key);
        }
      } else {
        entries.delete(keyOrFn);
      }
    },
  };
}`,
    tests: [
      test('Serves from the cache until the ttl passes', js`_fn(typeof createApiCache, 'createApiCache');
const c = _clock();
try {
  const calls = [];
  const cache = createApiCache({ fetcher: async key => { calls.push(key); return 'data ' + key + ' #' + calls.length; }, ttl: 1000 });
  _eq(await cache.get('a'), 'data a #1', 'first get');
  await c.tick(999);
  _eq(await cache.get('a'), 'data a #1', 'get before the ttl');
  _eq(await cache.get('b'), 'data b #2', 'a different key');
  await c.tick(1);
  _eq(await cache.get('a'), 'data a #3', 'get once the ttl has passed');
  _eq(calls, ['a', 'b', 'a'], 'fetcher calls');
} finally { c.restore(); }`),
      test('Invalidation', js`const calls = [];
const cache = createApiCache({ fetcher: async key => { calls.push(key); return key; } });
for (const k of ['user:1', 'user:2', 'team:1']) await cache.get(k);
cache.invalidate('user:1');
await cache.get('user:1'); await cache.get('user:2');
_eq(calls.slice(3), ['user:1'], 'after invalidating one key');
cache.invalidate(k => k.startsWith('user:'));
await cache.get('user:2'); await cache.get('team:1');
_eq(calls.slice(4), ['user:2'], 'after invalidating with a function');
cache.invalidate();
await cache.get('team:1');
_eq(calls.slice(5), ['team:1'], 'after invalidate()');`),
      test('Failures are not cached', js`let n = 0;
const cache = createApiCache({ fetcher: async () => { n++; if (n === 1) throw new Error('offline'); return 'ok'; } });
const err = await _rejects(() => cache.get('x'), 'a failing fetch');
_eq(err && err.message, 'offline', 'the error');
_eq(await cache.get('x'), 'ok', 'the next get tries again');
_eq(await cache.get('x'), 'ok', 'and then caches');
_eq(n, 2, 'fetcher calls');`),
    ],
    hints: ['Store `{ value, storedAt }` in a `Map`; an entry is fresh while `Date.now() - storedAt < ttl`.', 'Only call `set` after the fetch succeeded.'],
  }),
];
