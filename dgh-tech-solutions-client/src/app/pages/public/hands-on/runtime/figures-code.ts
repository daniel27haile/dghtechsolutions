/**
 * Diagrams for the programming paths: shared JavaScript / Python ideas, then JavaScript, Python,
 * React and TypeScript. See figure-kit.ts for the building blocks.
 */
import {
  Figure, arr, box, branch, cells, chip, code, cols, flow, lanes, note, ok, onion, panel, steps, table, title, tree,
} from './figure-kit';

// ── Shared by JavaScript and Python ────────────────────────────────────────────────────────────

const closure = (py: boolean): Figure => ({
  label: 'Two counters made by the same factory function. Each returned function keeps its own count variable alive after the factory has finished: one has counted to 2, the other is still at 0.',
  caption: py
    ? '**A closure.** `make_counter` has returned, but `inc` still uses its `count`, so Python keeps that variable alive. Every call to `make_counter` creates a fresh `count`, so `a` and `b` count separately. `nonlocal` lets `inc` change it.'
    : '**A closure.** `makeCounter` has returned, but the arrow function still uses its `count`, so JavaScript keeps that variable alive. Every call to `makeCounter` creates a fresh `count`, so `a` and `b` count separately, and nothing outside can reach it.',
  html: cols([
    panel(code(py
      ? ['def make_counter():', '    count = 0', '    def inc():', '        nonlocal count', '        count += 1', '        return count', '    return inc', '', 'a = make_counter()', 'a(); a()        # 1, 2', 'b = make_counter()']
      : ['function makeCounter() {', '  let count = 0;', '  return () => ++count;', '}', '', 'const a = makeCounter();', 'a(); a();        // 1, 2', 'const b = makeCounter();'])),
    panel(`${title('What each function carries')}
      <div class="fx-ref">${chip('a', 'navy')}${arr()}${box('function', 'remembers ↓', 'blue')}<span></span><span></span>${box('count: 2', 'its own variable', 'amber')}</div>
      <div class="fx-ref">${chip('b', 'navy')}${arr()}${box('function', 'remembers ↓', 'blue')}<span></span><span></span>${box('count: 0', 'a separate one', 'amber')}</div>`),
  ]),
});

const inheritance = (py: boolean): Figure => ({
  label: 'Looking up a method: first on the object, then on its class Dog, then on the parent class Animal, then on the base object. speak is found on Dog, eat on Animal, and fly nowhere, which is an error.',
  caption: py
    ? '**Inheritance: how a method is found.** Python looks on the object, then its class, then each parent in order (the MRO, see `Dog.__mro__`). `Dog.speak` overrides `Animal.speak`; `super().speak()` calls the parent\'s version.'
    : '**Inheritance: how a method is found.** JavaScript looks on the object, then up its prototype chain: `Dog.prototype`, then `Animal.prototype`, then `Object.prototype`. `Dog`\'s `speak` overrides `Animal`\'s; `super.speak()` calls the parent\'s version.',
  html: cols([
    panel(`${title('Looked up in this order')}<div class="fx-chain">
      ${box('rex', py ? 'the object: name = "Rex"' : 'the object: { name: "Rex" }', 'navy')}${arr('↓')}
      ${box(py ? 'class Dog(Animal)' : 'class Dog extends Animal', 'speak() → "Woof"', 'blue')}${arr('↓')}
      ${box('class Animal', 'speak() → "…",  eat()', 'blue')}${arr('↓')}
      ${box(py ? 'object' : 'Object.prototype', py ? '__str__, __eq__, …' : 'toString(), hasOwnProperty(), …', 'grey')}</div>`),
    panel(`${title('Three calls')}${table(['call', 'found on'], [
      ['rex.speak()', '!green Dog (wins over Animal)'],
      ['rex.eat()', '!green Animal'],
      ['rex.fly()', py ? '!red nowhere: AttributeError' : '!red nowhere: TypeError, not a function'],
    ])}`),
  ]),
});

const SHARED: Record<string, Figure> = {
  'references': {
    label: 'Copying a number gives an independent copy; assigning a list or object to a second variable makes both names point at the same list, so a change through one is seen through the other.',
    caption: '**Values and references.** Numbers, strings and booleans can\'t change, so assigning one behaves like a copy. Lists, arrays, dicts and objects are shared: `b = a` makes a second name for the **same** list. Make a real copy with `[...a]` / `structuredClone(a)` in JavaScript or `a.copy()` / `copy.deepcopy(a)` in Python.',
    html: cols([
      panel(`${title('Numbers and strings: copied')}${code(['x = 5', 'y = x', 'y = 6'])}
        <div class="fx-row">${box('x', '5', 'blue')}${box('y', '6', 'blue')}</div>${note('`y` got its own value, so `x` is still 5.')}`),
      panel(`${title('Lists and objects: shared')}${code(['a = [1, 2]', 'b = a', 'b.push(3)     # Python: b.append(3)'])}
        <div class="fx-ref">${chip('a', 'navy')}${arr()}${box('[1, 2, 3]', 'one list in memory', 'amber', 'fx-ref__target')}${chip('b', 'navy')}${arr()}</div>${note('Both names point at the same list, so `a` sees the 3 too.')}`),
    ]),
  },

  'big-o': {
    label: 'A table of roughly how many steps algorithms take for 10, 1,000 and 1,000,000 items. Constant and logarithmic stay tiny, linear grows with the input, and a loop inside a loop explodes to a trillion steps.',
    caption: '**How work grows with the input.** A loop inside a loop (O(n²)) is fine for 10 items and hopeless for a million. Replacing the inner loop with a `Set` / `dict` lookup, which costs about the same at any size, is the most common speed-up in these exercises.',
    html: table(['items (n)', 'O(1)', 'O(log n)', 'O(n)', 'O(n log n)', 'O(n²)'], [
      ['example', 'Set / dict lookup', 'binary search', 'one loop', 'sorting', 'loop in a loop'],
      ['10', '!green 1', '!green 3', '!green 10', '!green 33', '!amber 100'],
      ['1,000', '!green 1', '!green 10', '!green 1,000', '!amber 10,000', '!red 1,000,000'],
      ['1,000,000', '!green 1', '!green 20', '!amber 1,000,000', '!amber 20,000,000', '!red 10¹² (a trillion)'],
    ], { 0: 'muted' }, 'fx-tbl--num'),
  },

  'two-pointers': {
    label: 'Finding two numbers that add up to 10 in the sorted list 1, 3, 4, 6, 8, 11. A left pointer starts at the beginning and a right pointer at the end; the sum decides which one moves, and after five steps 4 + 6 = 10.',
    caption: '**Two pointers on a sorted list.** Too big? Move the right pointer left. Too small? Move the left pointer right. Each step throws away one number for good, so the whole search is one pass, O(n), instead of trying every pair, O(n²).',
    html: steps([
      [cells([1, 3, 4, 6, 8, 11], { 0: { cls: 'hot', ptr: 'L' }, 5: { cls: 'hot', ptr: 'R' } }), '1 + 11 = 12, too big: move R left'],
      [cells([1, 3, 4, 6, 8, 11], { 0: { cls: 'hot', ptr: 'L' }, 4: { cls: 'hot', ptr: 'R' } }, [0, 4]), '1 + 8 = 9, too small: move L right'],
      [cells([1, 3, 4, 6, 8, 11], { 1: { cls: 'hot', ptr: 'L' }, 4: { cls: 'hot', ptr: 'R' } }, [1, 4]), '3 + 8 = 11, too big: move R left'],
      [cells([1, 3, 4, 6, 8, 11], { 1: { cls: 'hot', ptr: 'L' }, 3: { cls: 'hot', ptr: 'R' } }, [1, 3]), '3 + 6 = 9, too small: move L right'],
      [cells([1, 3, 4, 6, 8, 11], { 2: { cls: 'ok', ptr: 'L' }, 3: { cls: 'ok', ptr: 'R' } }, [2, 3]), `4 + 6 = 10 ${ok} found`],
    ]),
  },

  'recursion-stack': {
    label: 'factorial(3) calls factorial(2), which calls factorial(1), the base case. Each call waits on the call stack; then the answers come back up: 1, then 2 × 1 = 2, then 3 × 2 = 6.',
    caption: '**Recursion and the call stack.** Each call waits on the stack until the smaller call answers. The **base case** stops the calls going down; without one the stack overflows (`RangeError: Maximum call stack size exceeded` in JavaScript, `RecursionError` in Python).',
    html: table(['calls go down ↓', 'while waiting', 'answers come back up ↑'], [
      ['factorial(3)', 'needs factorial(2)', '!green 3 × 2 = 6'],
      ['factorial(2)', 'needs factorial(1)', '!green 2 × 1 = 2'],
      ['factorial(1)', '!amber base case: no more calls', '!green 1'],
    ], { 1: 'ind1', 2: 'ind2' }, 'fx-tbl--key'),
  },

  'binary-search': {
    label: 'Binary search for 23 in ten sorted numbers. Check the middle (16): too small, so keep the right half. Middle 56: too big, keep the left part. Middle 23: found, in three checks.',
    caption: '**Binary search.** On a **sorted** list, compare with the middle item and throw away the half that can\'t contain the target. 10 items take at most 4 checks; a million take about 20. `mid = (lo + hi) // 2` in Python, `Math.floor((lo + hi) / 2)` in JavaScript.',
    html: steps([
      [cells([2, 5, 8, 12, 16, 23, 38, 56, 72, 91], { 0: { ptr: 'lo' }, 4: { cls: 'hot', ptr: 'mid' }, 9: { ptr: 'hi' } }), '16 < 23: keep the right half'],
      [cells([2, 5, 8, 12, 16, 23, 38, 56, 72, 91], { 5: { ptr: 'lo' }, 7: { cls: 'hot', ptr: 'mid' }, 9: { ptr: 'hi' } }, [5, 9]), '56 > 23: keep the left part'],
      [cells([2, 5, 8, 12, 16, 23, 38, 56, 72, 91], { 5: { cls: 'ok', ptr: 'mid' }, 6: { ptr: 'hi' } }, [5, 6]), `23 ${ok} found in 3 checks`],
    ]),
  },

  'stack-queue': {
    label: 'A stack adds and removes at the top, so the last item in is the first out. A queue adds at the back and removes from the front, so the first item in is the first out.',
    caption: '**Stack vs queue.** A stack is LIFO (undo history, matching brackets, depth-first search). A queue is FIFO (tasks in order, breadth-first search). JavaScript: `push`/`pop` for a stack, `push`/`shift` for a small queue. Python: `append`/`pop`, and `collections.deque` with `popleft()` for a queue.',
    html: cols([
      panel(`${title('Stack: last in, first out')}<div class="fx-stackv">${note('push / append → on top')}${box('C', 'top: pop() takes this', 'amber')}${box('B', '', 'blue')}${box('A', 'bottom', 'blue')}</div>`),
      panel(`${title('Queue: first in, first out')}<div class="fx-queue">${note('front')}${box('A', 'shift() / popleft() takes this', 'amber')}${box('B', '', 'blue')}${box('C', 'new items join here', 'blue')}${note('back')}</div>`),
    ]),
  },

  'closure': closure(false),
  'py-closure': closure(true),
  'inheritance': inheritance(false),
  'py-inheritance': inheritance(true),

  'async-timeline': {
    label: 'Four tasks taking 3, 2, 3 and 2 seconds. Awaited one after another they take 10 seconds; started together they take 3 seconds, as long as the slowest; with at most two at a time they take 5 seconds.',
    caption: '**Waiting in sequence vs together.** `await` inside a loop waits for each task before starting the next. Start them together with `Promise.all` (JavaScript) or `asyncio.gather` (Python) and the total is the slowest task. A pool limit (at most 2 at a time) protects a server from a flood of requests.',
    html: lanes([
      { label: 'one after another', bars: [{ s: 1, l: 3, text: 'A' }, { s: 4, l: 2, text: 'B' }, { s: 6, l: 3, text: 'C' }, { s: 9, l: 2, text: 'D' }], end: '10 s' },
      { label: 'all together', bars: [{ s: 1, l: 3, text: 'A', r: 1 }, { s: 1, l: 2, text: 'B', r: 2 }, { s: 1, l: 3, text: 'C', r: 3 }, { s: 1, l: 2, text: 'D', r: 4 }], end: '**3 s**' },
      { label: 'at most 2 at a time', bars: [{ s: 1, l: 3, text: 'A', r: 1 }, { s: 1, l: 2, text: 'B', r: 2 }, { s: 3, l: 3, text: 'C', r: 2 }, { s: 4, l: 2, text: 'D', r: 1 }], end: '5 s' },
    ], 'time → (one column = 1 second)'),
  },

  'debounce-throttle': {
    label: 'Six events in two bursts. Debounce fires once after each burst, when things go quiet. Throttle fires at most once per interval: at the first event, then at regular gaps while events continue.',
    caption: '**Debounce vs throttle.** Debounce waits for a pause, then runs once: search-as-you-type, saving a draft. Throttle runs at most once per interval while events keep coming: scroll and resize handlers, rate-limited buttons.',
    html: lanes([
      { label: 'events (typing)', bars: [1, 2, 3, 5, 9, 10].map(s => ({ s, l: 0, tone: 'grey' as const })) },
      { label: 'debounce (wait 2)', bars: [{ s: 7, l: 0, tone: 'green' }, { s: 12, l: 0, tone: 'green' }], end: '2 calls' },
      { label: 'throttle (every 4)', bars: [{ s: 1, l: 0, tone: 'amber' }, { s: 5, l: 0, tone: 'amber' }, { s: 9, l: 0, tone: 'amber' }], end: '3 calls' },
    ], 'time →'),
  },

  'middleware': {
    label: 'Middleware as layers around a handler. A request passes inward through logging and auth to the handler; the response passes back outward through the same layers in reverse order. Auth can stop the request early.',
    caption: '**Middleware.** Each layer does something on the way in, calls `next()` to pass the request inward, and can act again on the way out. A layer that doesn\'t call `next()` ends the request there, which is how auth returns 401 without reaching the handler.',
    html: `<div class="fx-onion-wrap">${note('request ↓')}${onion([
      { name: 'logger', before: 'in: note the start time', after: 'out: log the method, path and time taken', tone: 'blue' },
      { name: 'auth', before: 'in: check the token, or stop here with 401', after: 'out: nothing to do', tone: 'amber' },
    ], box('handler', 'builds the response', 'green'))}${note('response ↑')}</div>`,
  },
};

// ── JavaScript ─────────────────────────────────────────────────────────────────────────────────

const JS: Record<string, Figure> = {
  'js-event-loop': {
    label: 'The event loop. The script runs first and prints A and D. Then every microtask (the promise callback) runs and prints C. Only then does the next task (the setTimeout callback) run and print B. Output: A, D, C, B.',
    caption: '**The event loop.** JavaScript runs one thing at a time. After the current code finishes it empties the **microtask** queue (promise callbacks, code after `await`), then takes **one** task (timers, events, network) and repeats. That\'s why the promise prints before the timeout, even with a 0 ms delay.',
    html: cols([
      panel(`${title('The code')}${code(["console.log('A');", "setTimeout(() => console.log('B'), 0);", "Promise.resolve().then(() => console.log('C'));", "console.log('D');"])}`),
      panel(`${title('Where each part waits')}<div class="fx-chain">
        ${box('1. Call stack', 'runs the script now: prints A, D', 'navy')}${arr('↓ then')}
        ${box('2. Microtask queue', 'promise callbacks, after await: prints C', 'amber')}${arr('↓ then')}
        ${box('3. Task queue', 'setTimeout, clicks, I/O: prints B', 'blue')}</div>`),
    ]) + `<div class="fx-row fx-row--out">${note('printed:')}${['A', 'D', 'C', 'B'].map(x => chip(x, 'green')).join('')}</div>`,
  },

  'js-promise-states': {
    label: 'A promise starts pending. It settles once: fulfilled with a value, which goes to then, or rejected with an error, which goes to catch. finally runs either way.',
    caption: '**Promise states.** A promise is pending until it settles, exactly once, as fulfilled (with a value) or rejected (with an error). `await` gives you the value or throws the error, so `try`/`catch` handles rejections in async functions. `.finally()` runs either way.',
    html: branch(box('pending', 'still waiting', 'grey'),
      ['resolve(value) →', box('fulfilled', '.then(value => …) or await gives value', 'green')],
      ['reject(error) or throw →', box('rejected', '.catch(error => …) or try / catch around await', 'red')]) +
      `<div class="fx-row fx-row--out">${note('either way:')}${chip('.finally(() => hide the spinner)', 'blue')}</div>`,
  },

  'js-this': {
    label: 'A table of what this refers to for six ways of calling a function: method call, a detached function, call or bind, new, an arrow function, and an event listener.',
    caption: '**What `this` is.** For normal functions `this` is decided by **how the function is called**, not where it was written: look left of the dot at the call. Arrow functions have no `this` of their own and use the one around them, which is why they work well as callbacks inside methods.',
    html: table(['how it\'s called', 'this is'], [
      ['user.greet()', '!green user, the object before the dot'],
      ['const f = user.greet; f()', '!red undefined (the dot is gone)'],
      ['f.call(admin)   f.bind(admin)()', '!green admin, chosen explicitly'],
      ['new User()', '!green the new object'],
      ['() => this.name   (arrow)', '!amber the this of the surrounding code'],
      ["button.addEventListener('click', function () {})", '!green the button'],
    ], {}, 'fx-tbl--key'),
  },

  'js-event-bubbling': {
    label: 'A click on a button inside a list item inside a list. The event travels down from the document to the button (capture), reaches the target, then bubbles back up through the list item, the list and the document. One listener on the list can handle every item.',
    caption: '**Event bubbling and delegation.** Most events bubble up from the clicked element (`event.target`) through every ancestor. So one listener on the `<ul>` can handle clicks on all its items, including ones added later: `event.target.closest(\'li\')` finds which. `event.currentTarget` is the element whose listener is running.',
    html: cols([
      `<div class="fx-onion-wrap">${onion([
        { name: 'document', tone: 'grey' },
        { name: 'ul.menu: one listener here handles every item', tone: 'blue' },
        { name: 'li', tone: 'amber' },
      ], box('button', 'clicked: event.target', 'green'))}</div>`,
      panel(`${title('The trip')}<div class="fx-chain">${box('1. Capture', 'document → ul → li (rarely used)', 'grey')}${arr('↓')}${box('2. Target', 'the button\'s own listeners', 'green')}${arr('↓')}${box('3. Bubble', 'li → ul → document: delegation works here', 'blue')}</div>${note('`event.stopPropagation()` stops the trip; use it sparingly.')}`),
    ]),
  },

  'js-array-pipeline': {
    label: 'The array 1 to 5 goes through filter, keeping the even numbers 2 and 4, then map, multiplying by 10 to get 20 and 40, then reduce, adding them up to 60.',
    caption: '**filter, map, reduce.** `filter` keeps the items that pass a test, `map` turns each item into a new one (same length), and `reduce` folds everything into one value, starting from the second argument. None of them change the original array.',
    html: steps([
      [chip('[1, 2, 3, 4, 5]', 'navy'), 'start'],
      [chip('.filter(n => n % 2 === 0)', 'blue'), cells([2, 4])],
      [chip('.map(n => n * 10)', 'blue'), cells([20, 40])],
      [chip('.reduce((sum, n) => sum + n, 0)', 'blue'), cells([60], { 0: { cls: 'ok' } })],
    ]),
  },

  'virtual-dom': {
    label: 'The old and new virtual trees of a shopping list. Comparing them finds one changed text and one new item, so only those two changes are made to the real page.',
    caption: '**Virtual DOM diffing.** Rendering builds a cheap tree of plain objects. Comparing it with the previous tree finds what changed, and only those changes touch the real DOM, which is the slow part. Keys tell the diff which list item is which when items move.',
    html: cols([
      panel(`${title('Old tree')}${tree({ html: chip('ul', 'grey'), kids: [{ html: chip('li  "Milk"', 'grey') }, { html: chip('li  "Eggs"', 'grey') }] })}`),
      panel(`${title('New tree')}${tree({ html: chip('ul', 'grey'), kids: [{ html: chip('li  "Milk"', 'grey') }, { html: chip('li  "Eggs ✓"', 'amber') }, { html: chip('li  "Bread"', 'green') }] })}`),
      panel(`${title('Patch: 2 DOM changes')}<div class="fx-chain">${box('update text', 'Eggs → Eggs ✓', 'amber')}${box('insert node', 'li "Bread"', 'green')}${note('"Milk" and the ul are untouched.')}</div>`),
    ], 'fx-cols--3'),
  },
};

// ── Python ─────────────────────────────────────────────────────────────────────────────────────

const PY: Record<string, Figure> = {
  'py-decorator': {
    label: 'A decorator wraps a function. Calling greet now calls the wrapper, which runs code before, calls the original greet, runs code after, and returns the result.',
    caption: '**A decorator.** `@timer` above `def greet` means `greet = timer(greet)`: the name now points at `wrapper`, which calls the original inside. Add `@functools.wraps(func)` to the wrapper so `greet.__name__` and the docstring survive.',
    html: cols([
      panel(code(['import functools, time', '', 'def timer(func):', '    @functools.wraps(func)', '    def wrapper(*args, **kwargs):', '        start = time.perf_counter()', '        result = func(*args, **kwargs)', '        print(time.perf_counter() - start)', '        return result', '    return wrapper', '', '@timer', 'def greet(name):', '    return f"Hi {name}"'])),
      `<div class="fx-onion-wrap">${note('greet("Ada") ↓')}${onion([
        { name: 'wrapper (made by timer)', before: 'before: start = perf_counter()', after: 'after: print the time, return the result', tone: 'blue' },
      ], box('original greet', 'returns "Hi Ada"', 'green'))}${note('"Hi Ada" ↑')}</div>`,
    ]),
  },
};

// ── React ──────────────────────────────────────────────────────────────────────────────────────

const REACT: Record<string, Figure> = {
  'react-data-flow': {
    label: 'A component tree. App owns the todos state. Data flows down as props to TodoList, TodoItem and Counter. Events flow up: TodoForm and TodoItem call functions that App passed down, and App updates its state.',
    caption: '**Props down, events up.** State lives in the closest common parent (here `App`). It passes data down as props and passes functions down too; children call those functions to ask for a change. When `App`\'s state changes, everything below it re-renders with the new props.',
    html: tree({ html: `${box('App', 'state: todos, setTodos', 'navy')}`, kids: [
      { html: `${box('TodoForm', '', 'blue')} ${chip('↑ calls onAdd(text)', 'amber')}` },
      { html: `${box('TodoList', '', 'blue')} ${chip('↓ todos', 'blue')}`, kids: [
        { html: `${box('TodoItem', '', 'blue')} ${chip('↓ todo', 'blue')} ${chip('↑ calls onToggle(id)', 'amber')}` },
      ] },
      { html: `${box('Counter', '', 'blue')} ${chip('↓ count={todos.length}', 'blue')}` },
    ] }) + `<div class="fx-row fx-row--out">${chip('↓ props: data going down', 'blue')}${chip('↑ callbacks: requests going up', 'amber')}</div>`,
  },

  'react-render-cycle': {
    label: 'The React update cycle: a trigger such as setState, then render, where React calls your component, then commit, where React updates only the changed parts of the page, then effects run. Then React waits for the next trigger.',
    caption: '**Trigger, render, commit, effects.** Rendering only calculates the new UI, so it must be pure: no fetching or changing things there. React then commits the differences to the DOM, and after the browser paints it runs your effects. `setState` doesn\'t change the variable now; it schedules the next render.',
    html: flow([
      box('1. Trigger', 'setState, new props, parent re-rendered', 'amber'), arr(),
      box('2. Render', 'React calls your component; it returns JSX', 'blue'), arr(),
      box('3. Commit', 'React updates only the DOM that changed', 'green'), arr(),
      box('4. Effects', 'useEffect callbacks run after paint', 'pink'), arr('↺ wait'),
    ], 'fx-flow--cycle'),
  },

  'react-effect-lifecycle': {
    label: 'When useEffect runs. On mount the effect runs. When a dependency changes, React first runs the cleanup with the old values, then the effect with the new ones. When nothing in the dependency list changed, the effect is skipped. On unmount only the cleanup runs.',
    caption: '**An effect\'s life.** `useEffect(() => { subscribe(roomId); return () => unsubscribe(roomId); }, [roomId])`. The cleanup always sees the **old** values, so every subscription is undone exactly once. In development Strict Mode runs mount, cleanup and mount again on purpose to catch missing cleanups.',
    html: steps([
      [chip('mount', 'navy'), flow([chip('render'), arr(), chip('effect: subscribe(1)', 'green')])],
      [chip('roomId 1 → 2', 'navy'), flow([chip('render'), arr(), chip('cleanup: unsubscribe(1)', 'amber'), arr(), chip('effect: subscribe(2)', 'green')])],
      [chip('other state changed', 'navy'), flow([chip('render'), arr(), chip('effect skipped: [roomId] is the same', 'grey')])],
      [chip('unmount', 'navy'), flow([chip('cleanup: unsubscribe(2)', 'amber')])],
    ]),
  },

  'react-immutable': {
    label: 'Mutating an array and passing it back to setState keeps the same reference, so React sees no change and skips the update. Creating a new array gives a new reference, so React re-renders.',
    caption: '**Why state updates need new objects.** React compares the old and new state with `Object.is`, which checks the **reference**, not the contents. Mutate and pass the same array back, and React thinks nothing changed. Copy instead: `[...items, x]`, `items.filter(…)`, `items.map(…)`, `{ ...user, name }`.',
    html: cols([
      panel(`${title('✕ Mutate')}${code(["items.push('c');", 'setItems(items);'])}<div class="fx-row">${box('before', 'array #1', 'grey')}${arr('same →')}${box('after', 'array #1 (changed inside)', 'red')}</div>${note('#1 === #1, so React skips the render: the screen doesn\'t update.')}`),
      panel(`${title('✓ Copy')}${code(["setItems([...items, 'c']);"])}<div class="fx-row">${box('before', 'array #1', 'grey')}${arr('new →')}${box('after', 'array #2', 'green')}</div>${note('#1 !== #2, so React re-renders with the new list.')}`),
    ]),
  },

  'react-context': {
    label: 'Prop drilling passes user through Layout and Sidebar, which don\'t use it, to reach Avatar. With context, App provides user once and Avatar reads it directly; the components in between don\'t mention it.',
    caption: '**Context instead of prop drilling.** A Provider makes a value available to everything below it; any component reads it with `useContext`. Good for things many components need (the user, the theme, the language). Every reader re-renders when the value changes, so keep it focused.',
    html: cols([
      panel(`${title('Prop drilling')}${tree({ html: box('App', 'has user', 'navy'), kids: [{ html: box('Layout', 'user={user}: only passes it on', 'grey'), kids: [{ html: box('Sidebar', 'user={user}: only passes it on', 'grey'), kids: [{ html: box('Avatar', 'uses user', 'blue') }] }] }] })}`),
      panel(`${title('Context')}${tree({ html: box('App', '<UserContext.Provider value={user}>', 'navy'), kids: [{ html: box('Layout', 'nothing about user', 'grey'), kids: [{ html: box('Sidebar', 'nothing about user', 'grey'), kids: [{ html: box('Avatar', 'useContext(UserContext)', 'green') }] }] }] })}`),
    ]),
  },

  'react-rerender': {
    label: 'App\'s state changes, so App, Header, List and both Items re-render. Footer is wrapped in memo and its props are unchanged, so React skips it.',
    caption: '**Who re-renders.** When a component\'s state changes, it and **all** its children re-render by default. That\'s usually fine: re-rendering isn\'t a DOM update. `memo` skips a child whose props are equal by reference, so pass it stable values (`useMemo`) and functions (`useCallback`), or the skip never happens.',
    html: tree({ html: `${box('App', 'setCount(…) called', 'amber')}`, kids: [
      { html: box('Header', 're-renders', 'amber') },
      { html: box('List', 're-renders', 'amber'), kids: [{ html: box('Item', 're-renders', 'amber') }, { html: box('Item', 're-renders', 'amber') }] },
      { html: box('memo(Footer)', 'same props: skipped', 'grey') },
    ] }) + `<div class="fx-row fx-row--out">${chip('re-rendered', 'amber')}${chip('skipped', 'grey')}</div>`,
  },

  'react-race': {
    label: 'Typing r then re starts two requests. The second one answers first and shows results for re; then the slow first one answers and overwrites the screen with results for r. With the fix, the stale response is ignored.',
    caption: '**A request race.** Responses can come back in any order. Without a guard, the slow, older response wins. Ignore stale responses: an `ignore` flag set in the effect\'s cleanup, an `AbortController`, or a request id that must match the latest one.',
    html: lanes([
      { label: 'fetch("r")', bars: [{ s: 1, l: 9, text: 'slow request', tone: 'grey' }] },
      { label: 'fetch("re")', bars: [{ s: 3, l: 3, text: 'fast', tone: 'blue' }] },
      { label: 'screen, no guard', bars: [{ s: 6, l: 4, text: '"re" ✓', tone: 'green' }, { s: 10, l: 3, text: '"r" ✕', tone: 'red' }] },
      { label: 'screen, with guard', bars: [{ s: 6, l: 7, text: '"re" ✓ (old answer ignored)', tone: 'green' }] },
    ], 'time →'),
  },

  'state-machine': {
    label: 'A request as a state machine: idle, then loading; loading ends in success with data or error with a message; from error, retry goes back to loading.',
    caption: '**One status instead of several booleans.** With `isLoading`, `data` and `error` as separate pieces of state, impossible mixes (loading **and** an error) can happen. A union with a `status` field allows exactly one state at a time, each carrying only its own data, and TypeScript checks every case.',
    html: `<div class="fx-row">${box('idle', 'nothing yet', 'grey')}${arr('fetch →')}${branch(box('loading', 'show a spinner', 'amber'), ['ok →', box('success', '{ status: "success", data }', 'green')], ['fails →', box('error', '{ status: "error", error }  retry → loading', 'red')])}</div>${code(['type State =', '  | { status: "idle" }', '  | { status: "loading" }', '  | { status: "success"; data: Item[] }', '  | { status: "error"; error: string };'])}`,
  },
};

// ── TypeScript ─────────────────────────────────────────────────────────────────────────────────

const TS: Record<string, Figure> = {
  'ts-type-sets': {
    label: 'Types as sets of values. unknown contains every value. Inside it are string, number and boolean; literal types like "hello" or 42 are smaller sets inside those. never is the empty set. any sits outside and turns checking off.',
    caption: '**Types are sets of values.** A literal type like `"hello"` is a set of one value inside `string`. A union `string | number` joins two sets. `unknown` holds everything but lets you do nothing until you narrow it; `never` holds nothing. `any` isn\'t a set at all: it switches checking off.',
    html: `<div class="fx-sets"><div class="fx-set fx-set--outer"><span class="fx-set__name">unknown: every value</span><div class="fx-set__in">
      <div class="fx-set"><span class="fx-set__name">string</span><div class="fx-set__in">${chip('"hello"', 'blue')}${chip('"a" | "b"', 'blue')}</div></div>
      <div class="fx-set"><span class="fx-set__name">number</span><div class="fx-set__in">${chip('42', 'blue')}${chip('0', 'blue')}</div></div>
      <div class="fx-set"><span class="fx-set__name">boolean</span><div class="fx-set__in">${chip('true', 'blue')}${chip('false', 'blue')}</div></div>
      <div class="fx-set"><span class="fx-set__name">objects, arrays, …</span><div class="fx-set__in">${chip('{ id: 1 }', 'blue')}</div></div>
      <div class="fx-set fx-set--empty"><span class="fx-set__name">never: no values</span></div>
    </div></div><div class="fx-set fx-set--any"><span class="fx-set__name">any</span>${note('outside the system: no checks')}</div></div>`,
  },

  'ts-narrowing': {
    label: 'A value of type string or number. Inside the if typeof value equals string branch, TypeScript treats it as a string; in the else branch, as a number.',
    caption: '**Narrowing.** TypeScript follows your checks. Inside each branch the type is only what can still be true there, so string methods work in one branch and number methods in the other. `typeof`, `instanceof`, `in`, `===`, `Array.isArray` and your own type guards all narrow.',
    html: branch(`${chip('value: string | number', 'navy')}`,
      ['if (typeof value === "string") →', `${chip('value: string', 'green')} ${note('value.toUpperCase() ✓')}`],
      ['else →', `${chip('value: number', 'green')} ${note('value.toFixed(2) ✓')}`]),
  },

  'ts-mapped': {
    label: 'A User type with id, name and email. Partial of User makes each key optional; Readonly of User makes each key read-only. Both go through every key of User and change it the same way.',
    caption: '**Mapped types.** `Partial`, `Required`, `Readonly`, `Pick` and `Record` all loop over keys: `{ [K in keyof User]?: User[K] }` means "for every key of User, the same type, but optional". Write your own the same way.',
    html: `${code(['type Partial<T>  = { [K in keyof T]?: T[K] };', 'type Readonly<T> = { readonly [K in keyof T]: T[K] };'])}${table(['key (K)', 'User', 'Partial<User>', 'Readonly<User>'], [
      ['id', 'number', '!amber id?: number', '!blue readonly id: number'],
      ['name', 'string', '!amber name?: string', '!blue readonly name: string'],
      ['email', 'string', '!amber email?: string', '!blue readonly email: string'],
    ], {}, 'fx-tbl--code')}`,
  },

  'ts-generics': {
    label: 'The generic function first takes an array of T and returns T or undefined. Called with numbers, T becomes number; with strings, string; with users, User.',
    caption: '**Generics.** A type parameter is a placeholder filled in at each call, usually inferred from the arguments. The connection between input and output is kept: give `first` numbers and you get a number back, not `any`. `<T extends { id: number }>` limits what T may be.',
    html: `${code(['function first<T>(items: T[]): T | undefined {', '  return items[0];', '}'])}${steps([
      [chip('first([1, 2, 3])', 'blue'), flow([chip('T = number', 'amber'), arr(), chip('number | undefined', 'green')])],
      [chip('first(["a", "b"])', 'blue'), flow([chip('T = string', 'amber'), arr(), chip('string | undefined', 'green')])],
      [chip('first(users)', 'blue'), flow([chip('T = User', 'amber'), arr(), chip('User | undefined', 'green')])],
    ])}`,
  },

  'ts-conditional': {
    label: 'A conditional type checked against each member of a union separately: string gives "text", number and boolean give "other", and the results are joined into "text" | "other".',
    caption: '**Conditional types distribute over unions.** `T extends U ? X : Y` is checked for **each** member of a union, and the answers are joined. That\'s how `Exclude<T, U>` and `NonNullable<T>` work. Wrap both sides in brackets, `[T] extends [U]`, to check the union as a whole.',
    html: `${code(['type Kind<T> = T extends string ? "text" : "other";', 'type K = Kind<string | number | boolean>;'])}${steps([
      [chip('string', 'blue'), flow([note('extends string? yes'), arr(), chip('"text"', 'green')])],
      [chip('number', 'blue'), flow([note('extends string? no'), arr(), chip('"other"', 'amber')])],
      [chip('boolean', 'blue'), flow([note('extends string? no'), arr(), chip('"other"', 'amber')])],
      [chip('K', 'navy'), flow([note('joined'), arr(), chip('"text" | "other"', 'green')])],
    ])}`,
  },
};

export const CODE_FIGURES: Record<string, Figure> = { ...SHARED, ...JS, ...PY, ...REACT, ...TS };
