/** JavaScript Advanced level, questions 38–50: real-world clients and UI components. */
import { domTest, js, page, question, test } from './build';
import type { JsSpec, PageSpec } from './build';

const q = (s: JsSpec) => question('Advanced', s);
const p = (s: PageSpec) => page('Advanced', s);

/** Fake fetch responses for the API questions. */
const RESPONSE = js`const _res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });`;

/** Swaps document.activeElement / focus() for a tracked value: focus inside the test frame isn't reliable. */
const FOCUS = js`let _active = document.body;
const _realFocus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function () { _active = this; };
Object.defineProperty(document, 'activeElement', { configurable: true, get: () => _active });
const _unfocus = () => { HTMLElement.prototype.focus = _realFocus; delete document.activeElement; };`;

export const advancedPart3 = [
  q({
    n: 38, title: 'API client with token refresh', slug: 'api-client', topic: 'api', minutes: 30,
    summary: 'Authorization headers, one shared token refresh, and a single retry.',
    question: 'Implement an API client that adds authentication headers, refreshes expired tokens, and retries the failed request once.',
    details: [
      'Write `createApiClient({ baseUrl = "", fetchFn = fetch, getToken, refreshToken })` returning `{ request(path, options) }`. `getToken()` gives the current token; `refreshToken()` returns a promise of a new one',
      '`request` calls `fetchFn(baseUrl + path, options)` with the header `Authorization: Bearer <token>` added to any headers in `options`',
      'On a `401` response, refresh the token and retry **once** with the new token. If several requests get a 401 at the same time, they share **one** refresh call',
      'If the final response isn\'t ok, throw an `Error` with a `status` property. Otherwise return `response.json()` (or `null` for status 204)',
    ],
    example: js`const api = createApiClient({
  baseUrl: 'https://api.example.com',
  getToken: () => localStorage.getItem('token'),
  refreshToken: async () => { const t = await renewSession(); localStorage.setItem('token', t); return t; },
});
const me = await api.request('/me');`,
    starter: js`function createApiClient({ baseUrl = '', fetchFn = fetch, getToken, refreshToken }) {
  return {
    async request(path, options = {}) {
      const response = await fetchFn(baseUrl + path, options);
      return response.json();
    },
  };
}`,
    solution: js`function createApiClient({ baseUrl = '', fetchFn = (...args) => fetch(...args), getToken, refreshToken }) {
  let refreshing = null;

  const refreshOnce = () => {
    if (!refreshing) {
      refreshing = Promise.resolve()
        .then(() => refreshToken())
        .finally(() => { refreshing = null; });
    }
    return refreshing;
  };

  const send = (path, options, token) => fetchFn(baseUrl + path, {
    ...options,
    headers: { ...(options.headers ?? {}), Authorization: \`Bearer \${token}\` },
  });

  return {
    async request(path, options = {}) {
      let response = await send(path, options, await getToken());
      if (response.status === 401) {
        const token = await refreshOnce();
        response = await send(path, options, token);
      }
      if (!response.ok) {
        const error = new Error(\`Request failed with status \${response.status}\`);
        error.status = response.status;
        throw error;
      }
      return response.status === 204 ? null : response.json();
    },
  };
}`,
    tests: [
      test('Adds the Authorization header', RESPONSE + '\n' + js`_fn(typeof createApiClient, 'createApiClient');
const calls = [];
const api = createApiClient({ baseUrl: 'https://api.test', fetchFn: async (url, opts) => { calls.push([url, opts]); return _res(200, { ok: 1 }); }, getToken: () => 'T1', refreshToken: async () => 'T2' });
_eq(await api.request('/me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), { ok: 1 }, 'the result');
_eq(calls[0][0], 'https://api.test/me', 'url');
_eq(calls[0][1].method, 'POST', 'method passed through');
_eq(calls[0][1].headers, { 'Content-Type': 'application/json', Authorization: 'Bearer T1' }, 'headers');`),
      test('Refreshes once on 401 and retries', RESPONSE + '\n' + js`let token = 'old';
let refreshes = 0;
const seen = [];
const api = createApiClient({
  fetchFn: async (url, opts) => { seen.push(opts.headers.Authorization); return opts.headers.Authorization === 'Bearer new' ? _res(200, 'data') : _res(401, null); },
  getToken: () => token,
  refreshToken: async () => { refreshes++; await tick(5); token = 'new'; return 'new'; },
});
_eq(await api.request('/x'), 'data', 'result after refreshing');
_eq(seen, ['Bearer old', 'Bearer new'], 'Authorization headers sent');
token = 'old';
seen.length = 0;
const [a, b] = await Promise.all([api.request('/a'), api.request('/b')]);
_eq([a, b], ['data', 'data'], 'two requests that both got 401');
_eq(refreshes, 2, 'refresh calls (one for the first request, one shared by the two parallel ones)');`),
      test('Gives up after one retry and reports errors', RESPONSE + '\n' + js`let refreshes = 0;
const always401 = createApiClient({ fetchFn: async () => _res(401, null), getToken: () => 't', refreshToken: async () => { refreshes++; return 't2'; } });
const e1 = await _rejects(() => always401.request('/x'), 'a request that is still 401 after refreshing');
_eq([e1 && e1.status, refreshes], [401, 1], '[error.status, refresh calls]');
let calls = 0;
const serverError = createApiClient({ fetchFn: async () => { calls++; return _res(500, null); }, getToken: () => 't', refreshToken: async () => { refreshes++; return 't'; } });
const e2 = await _rejects(() => serverError.request('/x'), 'a 500 response');
_eq([e2 && e2.status, calls, refreshes], [500, 1, 1], '[error.status, fetch calls, refresh calls] (no retry for 500)');
const empty = createApiClient({ fetchFn: async () => _res(204, undefined), getToken: () => 't', refreshToken: async () => 't' });
_eq(await empty.request('/x', { method: 'DELETE' }), null, 'a 204 response');`),
    ],
    hints: ['Write a `send(token)` helper that merges headers; call it, and on 401 refresh and call it again once.', 'Store the refresh promise in a variable while it runs, so parallel 401s reuse it; clear it in `finally`.'],
  }),
  q({
    n: 39, title: 'Request deduplication', slug: 'dedupe-requests', topic: 'api', minutes: 20,
    summary: 'Identical requests in flight share one network call.',
    question: 'Implement request deduplication so identical API requests share one network call.',
    details: [
      'Write `createDedupedFetch(fetchFn = fetch)` returning `dedupedFetch(url, options)`, which resolves with the parsed JSON (`response.json()`)',
      'While a GET request for a URL is in flight, further GETs for the same URL get the **same** promise instead of calling `fetchFn` again',
      'Once it settles, the next call makes a new request. Requests with any other method (POST, PUT…) are never shared',
      'A response that isn\'t ok rejects with an `Error` that has a `status` property; that rejection is shared too, but not remembered',
    ],
    example: js`const getJson = createDedupedFetch();
// Three components ask for the same user at once: one network request
const [a, b, c] = await Promise.all([getJson('/api/me'), getJson('/api/me'), getJson('/api/me')]);`,
    starter: js`function createDedupedFetch(fetchFn = fetch) {
  return async function dedupedFetch(url, options = {}) {
    const response = await fetchFn(url, options);
    return response.json();
  };
}`,
    solution: js`function createDedupedFetch(fetchFn = (...args) => fetch(...args)) {
  const inFlight = new Map();

  const load = async (url, options) => {
    const response = await fetchFn(url, options);
    if (!response.ok) {
      const error = new Error(\`Request failed with status \${response.status}\`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  };

  return function dedupedFetch(url, options = {}) {
    const method = (options.method ?? 'GET').toUpperCase();
    if (method !== 'GET') {
      return load(url, options);
    }
    if (!inFlight.has(url)) {
      const promise = load(url, options).finally(() => inFlight.delete(url));
      inFlight.set(url, promise);
    }
    return inFlight.get(url);
  };
}`,
    tests: [
      test('Identical GETs share one request', js`_fn(typeof createDedupedFetch, 'createDedupedFetch');
const c = _clock();
try {
  const calls = [];
  const fakeFetch = url => { calls.push(url); return new Promise(r => setTimeout(() => r({ ok: true, status: 200, json: async () => ({ url, n: calls.length }) }), 50)); };
  const get = createDedupedFetch(fakeFetch);
  const results = [];
  get('/me').then(v => results.push(v));
  get('/me').then(v => results.push(v));
  get('/other').then(v => results.push(v));
  await c.tick(50);
  _eq(calls, ['/me', '/other'], 'requests made');
  _eq(results.length, 3, 'callers that got a result');
  assert(results[0] === results[1], 'callers for the same URL should get the same result');
  get('/me');
  await c.tick(50);
  _eq(calls, ['/me', '/other', '/me'], 'a call after the first settled makes a new request');
} finally { c.restore(); }`),
      test('Other methods are never shared', js`const calls = [];
const get = createDedupedFetch(async (url, opts) => { calls.push(opts.method || 'GET'); return { ok: true, status: 200, json: async () => 'ok' }; });
await Promise.all([get('/save', { method: 'POST', body: '1' }), get('/save', { method: 'POST', body: '1' }), get('/save', { method: 'get' }), get('/save')]);
_eq(calls, ['POST', 'POST', 'get'], 'requests made (two POSTs, one shared GET)');`),
      test('Errors are shared but not remembered', js`let n = 0;
const get = createDedupedFetch(async () => { n++; return n === 1 ? { ok: false, status: 503, json: async () => null } : { ok: true, status: 200, json: async () => 'back' }; });
const p1 = get('/x'), p2 = get('/x');
const e1 = await _rejects(() => p1, 'the first caller');
const e2 = await _rejects(() => p2, 'the second caller');
_eq([e1 && e1.status, e1 === e2, n], [503, true, 1], '[status, same error, requests]');
_eq(await get('/x'), 'back', 'the next call tries again');`),
    ],
    hints: ['Keep a `Map` from URL to the in-flight promise.', 'Remove the entry in `.finally(…)`, so the next call after it settles starts fresh.'],
  }),
  p({
    n: 40, title: 'Search box done right', slug: 'search-component', topic: 'async-ui', minutes: 35,
    summary: 'Debounce typing, cancel stale requests and ignore late responses.',
    question: 'Build a search component that debounces input, cancels stale requests, and ignores older responses.',
    details: [
      'Write `setupSearch(root, { search, delay = 300 })`. `root` has an `input.query`, a `p.status` and a `ul.results`. `search(term, signal)` returns a promise of an array of strings',
      'Start a search `delay` ms after the user **stops** typing, with the trimmed text. An empty box clears the results and status without searching',
      'Before each new search, abort the previous one (`AbortController`). While searching, the status says `Searching…`',
      'Only the **latest** search may update the page, even if an older one resolves later. Show each result as an `<li>` (status empty), `No results` for an empty array, and `Search failed` if it rejects (not for aborts)',
    ],
    body: `<div class="search">
  <label>Search fruit <input type="search" class="query" autocomplete="off"></label>
  <p class="status" aria-live="polite"></p>
  <ul class="results"></ul>
</div>`,
    starter: js`function setupSearch(root, { search, delay = 300 }) {
  const input = root.querySelector('.query');
  input.addEventListener('input', async () => {
    const items = await search(input.value, undefined);
    // show the items
  });
}

const FRUITS = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Blueberry', 'Cherry', 'Grape', 'Lemon', 'Mango', 'Orange', 'Peach', 'Pear'];
function fakeSearch(term, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(FRUITS.filter(f => f.toLowerCase().includes(term.toLowerCase()))), 200 + Math.random() * 600);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); });
  });
}

setupSearch(document.querySelector('.search'), { search: fakeSearch });`,
    solution: js`function setupSearch(root, { search, delay = 300 }) {
  const input = root.querySelector('.query');
  const status = root.querySelector('.status');
  const list = root.querySelector('.results');
  let timer = null;
  let controller = null;
  let latest = 0;

  const show = items => {
    list.replaceChildren(...items.map(text => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    status.textContent = items.length === 0 ? 'No results' : '';
  };

  const run = async term => {
    controller?.abort();
    controller = new AbortController();
    const id = ++latest;
    status.textContent = 'Searching…';
    try {
      const items = await search(term, controller.signal);
      if (id === latest) show(items);
    } catch (error) {
      if (id === latest && error.name !== 'AbortError') {
        list.replaceChildren();
        status.textContent = 'Search failed';
      }
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const term = input.value.trim();
    if (!term) {
      controller?.abort();
      latest++;
      list.replaceChildren();
      status.textContent = '';
      return;
    }
    timer = setTimeout(() => run(term), delay);
  });
}

const FRUITS = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Blueberry', 'Cherry', 'Grape', 'Lemon', 'Mango', 'Orange', 'Peach', 'Pear'];
function fakeSearch(term, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(FRUITS.filter(f => f.toLowerCase().includes(term.toLowerCase()))), 200 + Math.random() * 600);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); });
  });
}

setupSearch(document.querySelector('.search'), { search: fakeSearch });`,
    tests: [
      domTest('Waits until typing stops', js`_fn(typeof setupSearch, 'setupSearch');
const c = _clock();
const box = _mount('<div><input class="query"><p class="status"></p><ul class="results"></ul></div>');
try {
  const calls = [];
  setupSearch(box.firstElementChild, { search: (term, signal) => new Promise((res, rej) => calls.push({ term, signal, res, rej })) });
  const input = box.querySelector('input');
  _type(input, 'a'); await c.tick(100);
  _type(input, 'ap'); await c.tick(100);
  _type(input, ' app '); await c.tick(299);
  _eq(calls.length, 0, 'searches while typing');
  await c.tick(1);
  _eq(calls.map(x => x.term), ['app'], 'searches 300 ms after the last keystroke (trimmed)');
  assert(calls[0].signal && typeof calls[0].signal.aborted === 'boolean', 'search should receive an AbortSignal');
  _eq(_text(box.querySelector('.status')), 'Searching…', 'status while searching');
  calls[0].res(['Apple', 'Pineapple']);
  await c.tick(0);
  _eq([...box.querySelectorAll('li')].map(_text), ['Apple', 'Pineapple'], 'results');
  _eq(_text(box.querySelector('.status')), '', 'status after results');
} finally { box.remove(); c.restore(); }`),
      domTest('Aborts stale searches and ignores late answers', js`const c = _clock();
const box = _mount('<div><input class="query"><p class="status"></p><ul class="results"></ul></div>');
try {
  const calls = [];
  setupSearch(box.firstElementChild, { search: (term, signal) => new Promise((res, rej) => calls.push({ term, signal, res, rej })), delay: 200 });
  const input = box.querySelector('input');
  _type(input, 'ap'); await c.tick(200);
  _type(input, 'apr'); await c.tick(200);
  _eq(calls.map(x => x.term), ['ap', 'apr'], 'searches');
  _eq([calls[0].signal.aborted, calls[1].signal.aborted], [true, false], 'aborted signals');
  calls[1].res(['Apricot']);
  await c.tick(0);
  calls[0].res(['Apple', 'Apricot', 'Grape']);
  await c.tick(0);
  _eq([...box.querySelectorAll('li')].map(_text), ['Apricot'], 'results (the old answer arrived late and must be ignored)');
  calls[0].rej(new DOMException('Aborted', 'AbortError'));
  await c.tick(0);
  _eq(_text(box.querySelector('.status')), '', 'status is unchanged by the old search');
} finally { box.remove(); c.restore(); }`),
      domTest('Empty input, no results and failures', js`const c = _clock();
const box = _mount('<div><input class="query"><p class="status"></p><ul class="results"></ul></div>');
try {
  const calls = [];
  setupSearch(box.firstElementChild, { search: (term, signal) => new Promise((res, rej) => calls.push({ term, signal, res, rej })) });
  const input = box.querySelector('input');
  const status = box.querySelector('.status');
  _type(input, 'kiwi'); await c.tick(300);
  calls[0].res([]);
  await c.tick(0);
  _eq(_text(status), 'No results', 'status for an empty result');
  _type(input, 'x'); await c.tick(300);
  calls[1].rej(new Error('500'));
  await c.tick(0);
  _eq(_text(status), 'Search failed', 'status after a failure');
  _type(input, 'pear'); await c.tick(300);
  calls[2].res(['Pear']);
  await c.tick(0);
  _type(input, '   ');
  await c.tick(1000);
  _eq([calls.length, box.querySelectorAll('li').length, _text(status)], [3, 0, ''], '[searches, results, status] after clearing the box');
} finally { box.remove(); c.restore(); }`),
    ],
    hints: [
      'Debounce: `clearTimeout(timer); timer = setTimeout(() => run(term), delay)` on every input.',
      'Give each search an increasing id; when it resolves, only update the page if its id is still the latest.',
      'Keep the current `AbortController` and call `abort()` on it before starting the next search.',
    ],
  }),
  p({
    n: 41, title: 'Infinite scroll', slug: 'infinite-scroll', topic: 'async-ui', minutes: 30,
    summary: 'Load the next page when a sentinel element scrolls into view.',
    question: 'Build an infinite scroll feature that loads more data when the user reaches the bottom of the page.',
    details: [
      'Write `setupInfiniteScroll(root, loadPage)`. `root` has a `ul.items`, a `div.sentinel` after it, and a `p.status`. `loadPage(page)` returns a promise of `{ items, hasMore }`; pages start at 1',
      'Use an `IntersectionObserver` on the sentinel: whenever it becomes visible, load the next page and append each item as an `<li>`. Never start a second load while one is running',
      'Show `Loading…` while loading and clear it afterwards. When `hasMore` is false, show `No more items` and stop observing (`disconnect()`)',
      'If loading fails, show `Could not load more.`; the next time the sentinel is visible, try the **same** page again',
    ],
    body: `<div class="feed">
  <ul class="items"></ul>
  <div class="sentinel" aria-hidden="true"></div>
  <p class="status" aria-live="polite"></p>
</div>`,
    css: `.items li { padding: 1.5rem 0.5rem; border-bottom: 1px solid #e5e7eb; }
.sentinel { height: 1px; }`,
    starter: js`function setupInfiniteScroll(root, loadPage) {
  // Observe root.querySelector('.sentinel') with an IntersectionObserver
}

function fakeLoadPage(page) {
  return new Promise(resolve => setTimeout(() => resolve({
    items: Array.from({ length: 10 }, (_, i) => \`Post \${(page - 1) * 10 + i + 1}\`),
    hasMore: page < 5,
  }), 400));
}

setupInfiniteScroll(document.querySelector('.feed'), fakeLoadPage);`,
    solution: js`function setupInfiniteScroll(root, loadPage) {
  const list = root.querySelector('.items');
  const sentinel = root.querySelector('.sentinel');
  const status = root.querySelector('.status');
  let page = 1;
  let loading = false;
  let finished = false;

  const loadMore = async () => {
    if (loading || finished) return;
    loading = true;
    status.textContent = 'Loading…';
    try {
      const { items, hasMore } = await loadPage(page);
      for (const text of items) {
        const li = document.createElement('li');
        li.textContent = text;
        list.appendChild(li);
      }
      page++;
      if (hasMore) {
        status.textContent = '';
      } else {
        finished = true;
        observer.disconnect();
        status.textContent = 'No more items';
      }
    } catch {
      status.textContent = 'Could not load more.';
    } finally {
      loading = false;
    }
  };

  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      loadMore();
    }
  });
  observer.observe(sentinel);
}

function fakeLoadPage(page) {
  return new Promise(resolve => setTimeout(() => resolve({
    items: Array.from({ length: 10 }, (_, i) => \`Post \${(page - 1) * 10 + i + 1}\`),
    hasMore: page < 5,
  }), 400));
}

setupInfiniteScroll(document.querySelector('.feed'), fakeLoadPage);`,
    tests: [
      domTest('Loads pages when the sentinel is visible', js`_fn(typeof setupInfiniteScroll, 'setupInfiniteScroll');
const RealIO = window.IntersectionObserver;
const observers = [];
window.IntersectionObserver = class { constructor(cb) { this.cb = cb; this.targets = new Set(); observers.push(this); } observe(t) { this.targets.add(t); } unobserve(t) { this.targets.delete(t); } disconnect() { this.targets.clear(); this.disconnected = true; } takeRecords() { return []; } fire(on = true) { this.cb([...this.targets].map(target => ({ isIntersecting: on, target })), this); } };
const box = _mount('<div><ul class="items"></ul><div class="sentinel"></div><p class="status"></p></div>');
try {
  const calls = [];
  setupInfiniteScroll(box.firstElementChild, page => new Promise((res, rej) => calls.push({ page, res, rej })));
  const io = observers[observers.length - 1];
  assert(io && io.targets.has(box.querySelector('.sentinel')), 'Observe the .sentinel element with an IntersectionObserver');
  io.fire(false);
  _eq(calls.length, 0, 'loads when the sentinel is not intersecting');
  io.fire();
  io.fire();
  _eq(calls.map(x => x.page), [1], 'pages requested (no second load while one is running)');
  _eq(_text(box.querySelector('.status')), 'Loading…', 'status while loading');
  calls[0].res({ items: ['a', 'b'], hasMore: true });
  await tick(0);
  _eq([...box.querySelectorAll('li')].map(_text), ['a', 'b'], 'items after page 1');
  _eq(_text(box.querySelector('.status')), '', 'status after loading');
  io.fire();
  calls[1].res({ items: ['c'], hasMore: true });
  await tick(0);
  _eq([calls.map(x => x.page), [...box.querySelectorAll('li')].map(_text)], [[1, 2], ['a', 'b', 'c']], '[pages, items] after page 2');
} finally { box.remove(); window.IntersectionObserver = RealIO; }`),
      domTest('Stops at the end; retries after a failure', js`const RealIO = window.IntersectionObserver;
const observers = [];
window.IntersectionObserver = class { constructor(cb) { this.cb = cb; this.targets = new Set(); observers.push(this); } observe(t) { this.targets.add(t); } unobserve(t) { this.targets.delete(t); } disconnect() { this.targets.clear(); this.disconnected = true; } takeRecords() { return []; } fire(on = true) { this.cb([...this.targets].map(target => ({ isIntersecting: on, target })), this); } };
const box = _mount('<div><ul class="items"></ul><div class="sentinel"></div><p class="status"></p></div>');
try {
  const calls = [];
  setupInfiniteScroll(box.firstElementChild, page => new Promise((res, rej) => calls.push({ page, res, rej })));
  const io = observers[observers.length - 1];
  io.fire();
  calls[0].rej(new Error('offline'));
  await tick(0);
  _eq(_text(box.querySelector('.status')), 'Could not load more.', 'status after a failure');
  io.fire();
  _eq(calls.map(x => x.page), [1, 1], 'pages requested (the failed page is tried again)');
  calls[1].res({ items: ['last'], hasMore: false });
  await tick(0);
  _eq(_text(box.querySelector('.status')), 'No more items', 'status at the end');
  _eq(io.disconnected === true || io.targets.size === 0, true, 'the observer stops watching the sentinel');
  io.cb([{ isIntersecting: true, target: box.querySelector('.sentinel') }], io);
  _eq(calls.length, 2, 'no more loads after the end');
} finally { box.remove(); window.IntersectionObserver = RealIO; }`),
    ],
    hints: ['Create one `IntersectionObserver` and `observe` the sentinel; in its callback, check `entry.isIntersecting`.', 'A `loading` flag prevents double loads; increase the page number only after a successful load.'],
  }),
  p({
    n: 42, title: 'Drag-and-drop list with keyboard support', slug: 'sortable-list', topic: 'dom', minutes: 35,
    summary: 'Reorder items with the mouse or with Alt + arrow keys.',
    question: 'Build a drag-and-drop list that lets users reorder items and supports keyboard controls.',
    details: [
      'Write `setupSortable(root, onChange)`. `root` has a `ul.sortable` and a `p.status`. Make every `<li>` `draggable` and focusable (`tabindex="0"`)',
      'Drag and drop: on `dragstart` remember the item; on `dragover` call `preventDefault()` so dropping is allowed; on `drop` onto another item, move the dragged item **after** it when moving down the list, or **before** it when moving up',
      'Keyboard: with an item focused, `Alt+ArrowUp` / `Alt+ArrowDown` moves it one place (nothing at the ends), calls `preventDefault()`, and keeps focus on the moved item',
      'After every move, call `onChange(texts)` with the new order and set the status to `Moved "<text>" to position <n> of <total>`',
    ],
    body: `<div class="board">
  <ul class="sortable" aria-label="Reading list">
    <li>Eloquent JavaScript</li>
    <li>You Don't Know JS</li>
    <li>JavaScript: The Good Parts</li>
    <li>Refactoring</li>
  </ul>
  <p class="status" aria-live="polite"></p>
</div>`,
    css: `.sortable { list-style: none; padding: 0; max-width: 24rem; }
.sortable li { padding: 0.6rem 0.8rem; margin: 0.3rem 0; border: 1px solid #d1d5db; border-radius: 6px; background: white; cursor: grab; }
.sortable li:focus { outline: 2px solid #4f46e5; }
.sortable li.dragging { opacity: 0.5; }`,
    starter: js`function setupSortable(root, onChange = () => {}) {
  const list = root.querySelector('.sortable');
  // Make items draggable and focusable, then handle dragstart / dragover / drop and keydown
}

setupSortable(document.querySelector('.board'), order => console.log(order));`,
    solution: js`function setupSortable(root, onChange = () => {}) {
  const list = root.querySelector('.sortable');
  const status = root.querySelector('.status');
  let dragged = null;

  const items = () => [...list.children];
  for (const li of items()) {
    li.draggable = true;
    li.tabIndex = 0;
  }

  const moved = item => {
    const order = items();
    status.textContent = \`Moved "\${item.textContent}" to position \${order.indexOf(item) + 1} of \${order.length}\`;
    onChange(order.map(li => li.textContent));
  };

  list.addEventListener('dragstart', event => {
    dragged = event.target.closest('li');
    if (!dragged) return;
    event.dataTransfer?.setData('text/plain', dragged.textContent);
    dragged.classList.add('dragging');
  });

  list.addEventListener('dragover', event => {
    if (dragged) event.preventDefault();
  });

  list.addEventListener('drop', event => {
    event.preventDefault();
    const target = event.target.closest('li');
    if (!dragged || !target || target === dragged) return;
    const order = items();
    if (order.indexOf(dragged) < order.indexOf(target)) {
      target.after(dragged);
    } else {
      target.before(dragged);
    }
    moved(dragged);
  });

  list.addEventListener('dragend', () => {
    dragged?.classList.remove('dragging');
    dragged = null;
  });

  list.addEventListener('keydown', event => {
    const item = event.target.closest('li');
    if (!item || !event.altKey) return;
    let sibling = null;
    if (event.key === 'ArrowUp') sibling = item.previousElementSibling;
    else if (event.key === 'ArrowDown') sibling = item.nextElementSibling;
    else return;
    event.preventDefault();
    if (!sibling) return;
    if (event.key === 'ArrowUp') sibling.before(item);
    else sibling.after(item);
    item.focus();
    moved(item);
  });
}

setupSortable(document.querySelector('.board'), order => console.log(order));`,
    tests: [
      domTest('Items become draggable and focusable', js`_fn(typeof setupSortable, 'setupSortable');
const box = _mount('<div><ul class="sortable"><li>A</li><li>B</li><li>C</li></ul><p class="status"></p></div>');
try {
  setupSortable(box.firstElementChild, () => {});
  _eq([...box.querySelectorAll('li')].map(li => [li.draggable, li.tabIndex]), [[true, 0], [true, 0], [true, 0]], '[draggable, tabIndex] of each item');
} finally { box.remove(); }`),
      domTest('Drag and drop reorders', js`const box = _mount('<div><ul class="sortable"><li>A</li><li>B</li><li>C</li><li>D</li></ul><p class="status"></p></div>');
try {
  const changes = [];
  setupSortable(box.firstElementChild, order => changes.push(order));
  const li = t => [...box.querySelectorAll('li')].find(x => x.textContent === t);
  const order = () => [...box.querySelectorAll('li')].map(x => x.textContent);
  const drag = (from, to) => {
    const dt = new DataTransfer();
    const fire = (el, type) => { const ev = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }); el.dispatchEvent(ev); return ev; };
    fire(li(from), 'dragstart');
    const over = fire(li(to), 'dragover');
    assert(over.defaultPrevented, 'Call preventDefault() on dragover, otherwise dropping is not allowed');
    fire(li(to), 'drop');
    fire(li(from), 'dragend');
  };
  drag('D', 'B');
  _eq(order(), ['A', 'D', 'B', 'C'], 'after dropping D on B (moving up goes before)');
  drag('A', 'B');
  _eq(order(), ['D', 'B', 'A', 'C'], 'after dropping A on B (moving down goes after)');
  _eq(changes, [['A', 'D', 'B', 'C'], ['D', 'B', 'A', 'C']], 'onChange calls');
  _eq(_text(box.querySelector('.status')), 'Moved "A" to position 3 of 4', 'status');
} finally { box.remove(); }`),
      domTest('Alt + arrow keys move the focused item', FOCUS + '\n' + js`const box = _mount('<div><ul class="sortable"><li>A</li><li>B</li><li>C</li></ul><p class="status"></p></div>');
try {
  const changes = [];
  setupSortable(box.firstElementChild, order => changes.push(order));
  const li = t => [...box.querySelectorAll('li')].find(x => x.textContent === t);
  const order = () => [...box.querySelectorAll('li')].map(x => x.textContent);
  const ev = _key(li('A'), 'ArrowDown', { altKey: true });
  _eq(order(), ['B', 'A', 'C'], 'after Alt+ArrowDown on A');
  _eq(ev.defaultPrevented, true, 'the key event is prevented');
  assert(document.activeElement === li('A'), 'focus should stay on the moved item');
  _eq(_text(box.querySelector('.status')), 'Moved "A" to position 2 of 3', 'status');
  _key(li('C'), 'ArrowUp', { altKey: true });
  _eq(order(), ['B', 'C', 'A'], 'after Alt+ArrowUp on C');
  _key(li('B'), 'ArrowUp', { altKey: true });
  _key(li('A'), 'ArrowDown', { altKey: true });
  _key(li('B'), 'ArrowDown');
  _eq(order(), ['B', 'C', 'A'], 'moves at the ends, and without Alt, change nothing');
  _eq(changes.length, 2, 'onChange calls');
} finally { box.remove(); _unfocus(); }`),
    ],
    hints: ['Use event delegation: listen on the `<ul>` and find the item with `event.target.closest(\'li\')`.', 'Compare the indexes of the dragged and target items to decide between `target.after(dragged)` and `target.before(dragged)`.', 'Moving an element in the DOM can lose focus, so call `item.focus()` after moving it.'],
  }),
  p({
    n: 43, title: 'Data table', slug: 'data-table', topic: 'dom', minutes: 40,
    summary: 'Sorting, filtering, pagination and column selection in one component.',
    question: 'Build a data table component that supports sorting, filtering, pagination, and column selection.',
    details: [
      'Write `setupDataTable(root, { columns, rows, pageSize = 5 })`. `columns` is `[{ key, label }]`. `root` has an `input.filter`, a `fieldset.columns`, a `table` with an empty `thead` and `tbody`, and `button.prev`, `span.info`, `button.next`',
      'Header cells are `<th><button data-key="…">Label</button></th>`. Clicking one sorts by that column ascending, clicking again descending; numbers sort as numbers, text with `localeCompare`. The sorted `<th>` gets `aria-sort="ascending"` or `"descending"`',
      'Typing in the filter keeps rows where **any visible** column contains the text (case-insensitive) and goes back to page 1',
      'Show `pageSize` rows per page with `Page 1 of 3` in the info span; Previous/Next are disabled at the ends. For each column, add a checked `<input type="checkbox" value="key">` (inside a label) to the fieldset; unchecking it hides that column',
    ],
    body: `<div class="data-table">
  <input type="search" class="filter" placeholder="Filter…" aria-label="Filter rows">
  <fieldset class="columns"><legend>Columns</legend></fieldset>
  <table>
    <thead></thead>
    <tbody></tbody>
  </table>
  <div class="pager">
    <button type="button" class="prev">Previous</button>
    <span class="info"></span>
    <button type="button" class="next">Next</button>
  </div>
</div>`,
    css: `table { border-collapse: collapse; margin: 0.75rem 0; min-width: 28rem; }
th, td { border-bottom: 1px solid #e5e7eb; padding: 0.4rem 0.6rem; text-align: left; }
th button { all: unset; cursor: pointer; font-weight: 600; }
th[aria-sort="ascending"] button::after { content: ' ▲'; }
th[aria-sort="descending"] button::after { content: ' ▼'; }
.columns label { margin-right: 0.75rem; }`,
    starter: js`function setupDataTable(root, { columns, rows, pageSize = 5 }) {
  // Keep sort, filter, page and visible columns in variables, and redraw the table from them
}

const PEOPLE = [
  { name: 'Ada', age: 36, city: 'London' }, { name: 'Grace', age: 45, city: 'New York' },
  { name: 'Linus', age: 28, city: 'Helsinki' }, { name: 'Margaret', age: 33, city: 'Boston' },
  { name: 'Alan', age: 41, city: 'Manchester' }, { name: 'Barbara', age: 52, city: 'Boston' },
  { name: 'Dennis', age: 39, city: 'Bronxville' }, { name: 'Radia', age: 30, city: 'Seattle' },
];
setupDataTable(document.querySelector('.data-table'), {
  columns: [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }, { key: 'city', label: 'City' }],
  rows: PEOPLE,
});`,
    solution: js`function setupDataTable(root, { columns, rows, pageSize = 5 }) {
  const filterInput = root.querySelector('.filter');
  const columnBox = root.querySelector('.columns');
  const thead = root.querySelector('thead');
  const tbody = root.querySelector('tbody');
  const prev = root.querySelector('.prev');
  const next = root.querySelector('.next');
  const info = root.querySelector('.info');

  const visible = new Set(columns.map(c => c.key));
  let sortKey = null;
  let sortDir = 1;
  let filter = '';
  let page = 1;

  for (const col of columns) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = col.key;
    box.checked = true;
    box.addEventListener('change', () => {
      if (box.checked) visible.add(col.key);
      else visible.delete(col.key);
      draw();
    });
    label.append(box, ' ' + col.label);
    columnBox.appendChild(label);
  }

  const compare = (a, b) =>
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));

  function draw() {
    const shown = columns.filter(c => visible.has(c.key));
    const term = filter.toLowerCase();
    let data = rows.filter(row => !term || shown.some(c => String(row[c.key]).toLowerCase().includes(term)));
    if (sortKey) {
      data = [...data].sort((a, b) => compare(a[sortKey], b[sortKey]) * sortDir);
    }
    const pageCount = Math.max(1, Math.ceil(data.length / pageSize));
    page = Math.min(page, pageCount);
    const pageRows = data.slice((page - 1) * pageSize, page * pageSize);

    const headRow = document.createElement('tr');
    for (const col of shown) {
      const th = document.createElement('th');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.key = col.key;
      button.textContent = col.label;
      if (col.key === sortKey) {
        th.setAttribute('aria-sort', sortDir === 1 ? 'ascending' : 'descending');
      }
      th.appendChild(button);
      headRow.appendChild(th);
    }
    thead.replaceChildren(headRow);

    tbody.replaceChildren(...pageRows.map(row => {
      const tr = document.createElement('tr');
      for (const col of shown) {
        const td = document.createElement('td');
        td.textContent = row[col.key];
        tr.appendChild(td);
      }
      return tr;
    }));

    info.textContent = \`Page \${page} of \${pageCount}\`;
    prev.disabled = page === 1;
    next.disabled = page === pageCount;
  }

  thead.addEventListener('click', event => {
    const button = event.target.closest('button[data-key]');
    if (!button) return;
    if (sortKey === button.dataset.key) {
      sortDir = -sortDir;
    } else {
      sortKey = button.dataset.key;
      sortDir = 1;
    }
    draw();
  });
  filterInput.addEventListener('input', () => {
    filter = filterInput.value.trim();
    page = 1;
    draw();
  });
  prev.addEventListener('click', () => { page--; draw(); });
  next.addEventListener('click', () => { page++; draw(); });

  draw();
}

const PEOPLE = [
  { name: 'Ada', age: 36, city: 'London' }, { name: 'Grace', age: 45, city: 'New York' },
  { name: 'Linus', age: 28, city: 'Helsinki' }, { name: 'Margaret', age: 33, city: 'Boston' },
  { name: 'Alan', age: 41, city: 'Manchester' }, { name: 'Barbara', age: 52, city: 'Boston' },
  { name: 'Dennis', age: 39, city: 'Bronxville' }, { name: 'Radia', age: 30, city: 'Seattle' },
];
setupDataTable(document.querySelector('.data-table'), {
  columns: [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }, { key: 'city', label: 'City' }],
  rows: PEOPLE,
});`,
    tests: [
      domTest('Renders the first page', js`_fn(typeof setupDataTable, 'setupDataTable');
const HTML = '<div><input class="filter"><fieldset class="columns"></fieldset><table><thead></thead><tbody></tbody></table><button class="prev">P</button><span class="info"></span><button class="next">N</button></div>';
const ROWS = [['Ada', 36, 'London'], ['Grace', 45, 'NYC'], ['Linus', 9, 'Helsinki'], ['Margaret', 33, 'Boston'], ['Alan', 41, 'Leeds'], ['Barbara', 52, 'Boston'], ['Dennis', 10, 'Bronx'], ['Radia', 30, 'Seattle'], ['Ken', 100, 'Berkeley'], ['Frances', 64, 'Albany'], ['Karen', 27, 'York']].map(([name, age, city]) => ({ name, age, city }));
const COLS = [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }, { key: 'city', label: 'City' }];
const box = _mount(HTML);
try {
  setupDataTable(box.firstElementChild, { columns: COLS, rows: ROWS });
  _eq([...box.querySelectorAll('thead th button')].map(b => [b.textContent, b.dataset.key]), [['Name', 'name'], ['Age', 'age'], ['City', 'city']], 'header buttons');
  _eq([...box.querySelectorAll('tbody tr')].map(tr => tr.firstElementChild.textContent), ['Ada', 'Grace', 'Linus', 'Margaret', 'Alan'], 'first page');
  _eq(_text(box.querySelector('.info')), 'Page 1 of 3', 'info');
  _eq([box.querySelector('.prev').disabled, box.querySelector('.next').disabled], [true, false], '[prev, next] disabled');
  _click(box.querySelector('.next')); _click(box.querySelector('.next'));
  _eq([...box.querySelectorAll('tbody tr')].map(tr => tr.firstElementChild.textContent), ['Karen'], 'last page');
  _eq([_text(box.querySelector('.info')), box.querySelector('.next').disabled], ['Page 3 of 3', true], '[info, next disabled] on the last page');
} finally { box.remove(); }`),
      domTest('Sorting by a column', js`const HTML = '<div><input class="filter"><fieldset class="columns"></fieldset><table><thead></thead><tbody></tbody></table><button class="prev">P</button><span class="info"></span><button class="next">N</button></div>';
const ROWS = [['Ada', 36, 'London'], ['Grace', 45, 'NYC'], ['Linus', 9, 'Helsinki'], ['Margaret', 33, 'Boston'], ['Alan', 41, 'Leeds'], ['Barbara', 52, 'Boston'], ['Dennis', 10, 'Bronx'], ['Radia', 30, 'Seattle'], ['Ken', 100, 'Berkeley'], ['Frances', 64, 'Albany'], ['Karen', 27, 'York']].map(([name, age, city]) => ({ name, age, city }));
const COLS = [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }, { key: 'city', label: 'City' }];
const box = _mount(HTML);
try {
  setupDataTable(box.firstElementChild, { columns: COLS, rows: ROWS });
  const head = key => box.querySelector('thead button[data-key="' + key + '"]');
  const col = i => [...box.querySelectorAll('tbody tr')].map(tr => tr.children[i].textContent);
  _click(head('age'));
  _eq(col(1), ['9', '10', '27', '30', '33'], 'ages ascending (as numbers)');
  _eq(head('age').closest('th').getAttribute('aria-sort'), 'ascending', 'aria-sort');
  _click(head('age'));
  _eq(col(1), ['100', '64', '52', '45', '41'], 'ages descending');
  _eq(head('age').closest('th').getAttribute('aria-sort'), 'descending', 'aria-sort after the second click');
  _click(head('name'));
  _eq(col(0), ['Ada', 'Alan', 'Barbara', 'Dennis', 'Frances'], 'names ascending');
  _eq(head('age').closest('th').hasAttribute('aria-sort'), false, 'the previous column loses aria-sort');
} finally { box.remove(); }`),
      domTest('Filtering and column selection', js`const HTML = '<div><input class="filter"><fieldset class="columns"></fieldset><table><thead></thead><tbody></tbody></table><button class="prev">P</button><span class="info"></span><button class="next">N</button></div>';
const ROWS = [['Ada', 36, 'London'], ['Grace', 45, 'NYC'], ['Linus', 9, 'Helsinki'], ['Margaret', 33, 'Boston'], ['Alan', 41, 'Leeds'], ['Barbara', 52, 'Boston'], ['Dennis', 10, 'Bronx'], ['Radia', 30, 'Seattle'], ['Ken', 100, 'Berkeley'], ['Frances', 64, 'Albany'], ['Karen', 27, 'York']].map(([name, age, city]) => ({ name, age, city }));
const COLS = [{ key: 'name', label: 'Name' }, { key: 'age', label: 'Age' }, { key: 'city', label: 'City' }];
const box = _mount(HTML);
try {
  setupDataTable(box.firstElementChild, { columns: COLS, rows: ROWS });
  const names = () => [...box.querySelectorAll('tbody tr')].map(tr => tr.firstElementChild.textContent);
  _click(box.querySelector('.next'));
  _type(box.querySelector('.filter'), 'a');
  _eq(_text(box.querySelector('.info')), 'Page 1 of 2', 'info after filtering on "a" from page 2 (filtering goes back to page 1)');
  _click(box.querySelector('.next'));
  _type(box.querySelector('.filter'), 'BOSTON');
  _eq(names(), ['Margaret', 'Barbara'], 'rows matching "BOSTON"');
  _eq(_text(box.querySelector('.info')), 'Page 1 of 1', 'info after filtering (back to page 1)');
  const boxes = [...box.querySelectorAll('.columns input[type="checkbox"]')];
  _eq(boxes.map(b => [b.value, b.checked]), [['name', true], ['age', true], ['city', true]], 'column checkboxes');
  boxes[2].checked = false;
  boxes[2].dispatchEvent(new Event('change', { bubbles: true }));
  _eq([...box.querySelectorAll('thead th')].map(_text), ['Name', 'Age'], 'headers without City');
  _eq(box.querySelector('tbody tr') ? box.querySelector('tbody tr').children.length : 0, 0, 'rows: none match "BOSTON" once City is hidden');
  _type(box.querySelector('.filter'), '');
  _eq(box.querySelector('tbody tr').children.length, 2, 'cells per row without City');
} finally { box.remove(); }`),
    ],
    hints: ['Keep all the settings (sort key and direction, filter, page, visible columns) in variables and write one `draw()` that rebuilds the head and body from them.', 'Each event handler only changes a setting and calls `draw()`.', 'Filter, then sort a copy, then slice out the current page.'],
  }),
  p({
    n: 44, title: 'Tree view', slug: 'tree-view', topic: 'dom', minutes: 30,
    summary: 'Nested items that expand, collapse and can be selected.',
    question: 'Build a tree view component that supports expanding, collapsing, and selecting nested items.',
    details: [
      'Write `setupTree(root, nodes, onSelect)`. Each node is `{ label, children? }`. Render a `<ul role="tree">` into `root`, with one `<li role="treeitem" aria-selected="false">` per node containing a `<span class="label">`',
      'Nodes with children get `aria-expanded="false"` and a nested `<ul role="group">` that starts `hidden`',
      'Clicking a label selects that item (only one item has `aria-selected="true"`) and calls `onSelect(node)` with the original node object. If the item has children, the click also toggles it open or closed',
      'Keyboard, on a focused tree item: `ArrowRight` expands, `ArrowLeft` collapses, `Enter` selects',
    ],
    body: `<div class="tree-view"></div>
<p class="picked"></p>`,
    css: `[role="tree"], [role="group"] { list-style: none; padding-left: 1.1rem; }
[role="treeitem"] > .label { cursor: pointer; padding: 0.1rem 0.3rem; border-radius: 4px; }
[role="treeitem"][aria-expanded="false"] > .label::before { content: '▸ '; }
[role="treeitem"][aria-expanded="true"] > .label::before { content: '▾ '; }
[role="treeitem"][aria-selected="true"] > .label { background: #e0e7ff; }`,
    starter: js`function setupTree(root, nodes, onSelect = () => {}) {
  // Build nested lists recursively, then handle clicks and keys
}

const FILES = [
  { label: 'src', children: [
    { label: 'app', children: [{ label: 'main.js' }, { label: 'router.js' }] },
    { label: 'styles.css' },
  ] },
  { label: 'package.json' },
];
setupTree(document.querySelector('.tree-view'), FILES, node => {
  document.querySelector('.picked').textContent = 'Selected: ' + node.label;
});`,
    solution: js`function setupTree(root, nodes, onSelect = () => {}) {
  const nodeFor = new Map();

  const build = list => {
    const ul = document.createElement('ul');
    for (const node of list) {
      const li = document.createElement('li');
      li.setAttribute('role', 'treeitem');
      li.setAttribute('aria-selected', 'false');
      li.tabIndex = -1;
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = node.label;
      li.appendChild(label);
      if (node.children && node.children.length > 0) {
        li.setAttribute('aria-expanded', 'false');
        const group = build(node.children);
        group.setAttribute('role', 'group');
        group.hidden = true;
        li.appendChild(group);
      }
      nodeFor.set(li, node);
      ul.appendChild(li);
    }
    return ul;
  };

  const tree = build(nodes);
  tree.setAttribute('role', 'tree');
  root.replaceChildren(tree);
  const first = tree.querySelector('[role="treeitem"]');
  if (first) first.tabIndex = 0;

  const setExpanded = (li, open) => {
    if (!li.hasAttribute('aria-expanded')) return;
    li.setAttribute('aria-expanded', String(open));
    li.querySelector(':scope > [role="group"]').hidden = !open;
  };

  const select = li => {
    for (const item of tree.querySelectorAll('[role="treeitem"]')) {
      item.setAttribute('aria-selected', String(item === li));
      item.tabIndex = item === li ? 0 : -1;
    }
    onSelect(nodeFor.get(li));
  };

  tree.addEventListener('click', event => {
    const label = event.target.closest('.label');
    if (!label) return;
    const li = label.parentElement;
    select(li);
    setExpanded(li, li.getAttribute('aria-expanded') === 'false');
  });

  tree.addEventListener('keydown', event => {
    const li = event.target.closest('[role="treeitem"]');
    if (!li) return;
    if (event.key === 'ArrowRight') setExpanded(li, true);
    else if (event.key === 'ArrowLeft') setExpanded(li, false);
    else if (event.key === 'Enter') select(li);
    else return;
    event.preventDefault();
  });
}

const FILES = [
  { label: 'src', children: [
    { label: 'app', children: [{ label: 'main.js' }, { label: 'router.js' }] },
    { label: 'styles.css' },
  ] },
  { label: 'package.json' },
];
setupTree(document.querySelector('.tree-view'), FILES, node => {
  document.querySelector('.picked').textContent = 'Selected: ' + node.label;
});`,
    tests: [
      domTest('Renders the nested structure', js`_fn(typeof setupTree, 'setupTree');
const DATA = [{ label: 'src', children: [{ label: 'app', children: [{ label: 'main.js' }] }, { label: '<b>x</b>.css' }] }, { label: 'README' }];
const box = _mount('<div></div>');
try {
  setupTree(box.firstElementChild, DATA, () => {});
  const tree = box.querySelector('[role="tree"]');
  assert(tree, 'Render a <ul role="tree">');
  const items = [...box.querySelectorAll('[role="treeitem"]')];
  _eq(items.map(li => li.querySelector('.label').textContent), ['src', 'app', 'main.js', '<b>x</b>.css', 'README'], 'labels in document order');
  _eq(items.map(li => li.getAttribute('aria-expanded')), ['false', 'false', null, null, null], 'aria-expanded (only on items with children)');
  _eq(items.map(li => li.getAttribute('aria-selected')), ['false', 'false', 'false', 'false', 'false'], 'aria-selected');
  _eq([...tree.children].map(li => li.querySelector('.label').textContent), ['src', 'README'], 'top-level items');
  const group = items[0].querySelector('[role="group"]');
  assert(group && group.hidden, 'children start in a hidden <ul role="group">');
  _eq(box.querySelector('b'), null, 'labels are text, not HTML');
} finally { box.remove(); }`),
      domTest('Clicking selects and toggles', js`const DATA = [{ label: 'src', children: [{ label: 'app', children: [{ label: 'main.js' }] }, { label: 'a.css' }] }, { label: 'README' }];
const box = _mount('<div></div>');
try {
  const picked = [];
  setupTree(box.firstElementChild, DATA, node => picked.push(node));
  const item = t => [...box.querySelectorAll('[role="treeitem"]')].find(li => li.querySelector('.label').textContent === t);
  _click(item('src').querySelector('.label'));
  _eq([item('src').getAttribute('aria-expanded'), item('src').querySelector('[role="group"]').hidden], ['true', false], 'src after one click');
  _click(item('app').querySelector('.label'));
  _click(item('main.js').querySelector('.label'));
  _eq([...box.querySelectorAll('[aria-selected="true"]')].map(li => li.querySelector('.label').textContent), ['main.js'], 'selected items');
  assert(picked[2] === DATA[0].children[0].children[0], 'onSelect should receive the original node object');
  _eq(picked.map(n => n.label), ['src', 'app', 'main.js'], 'onSelect calls');
  _click(item('src').querySelector('.label'));
  _eq([item('src').getAttribute('aria-expanded'), item('src').querySelector('[role="group"]').hidden], ['false', true], 'src after clicking again');
} finally { box.remove(); }`),
      domTest('Keyboard controls', js`const DATA = [{ label: 'src', children: [{ label: 'a.js' }] }, { label: 'README' }];
const box = _mount('<div></div>');
try {
  const picked = [];
  setupTree(box.firstElementChild, DATA, node => picked.push(node.label));
  const src = box.querySelector('[role="treeitem"]');
  _key(src, 'ArrowRight');
  _eq(src.getAttribute('aria-expanded'), 'true', 'after ArrowRight');
  _key(src, 'ArrowLeft');
  _eq([src.getAttribute('aria-expanded'), src.querySelector('[role="group"]').hidden], ['false', true], 'after ArrowLeft');
  const readme = [...box.querySelectorAll('[role="treeitem"]')].pop();
  _key(readme, 'Enter');
  _eq([readme.getAttribute('aria-selected'), picked], ['true', ['README']], 'after Enter on README');
} finally { box.remove(); }`),
    ],
    hints: ['Build the lists with a recursive function that returns a `<ul>`.', 'Keep a `Map` from each `<li>` to its node so `onSelect` gets the original object.', 'Use one click listener and one keydown listener on the tree (event delegation).'],
  }),
  p({
    n: 45, title: 'Accessible modal', slug: 'modal', topic: 'accessibility', minutes: 30,
    summary: 'Trap focus inside the dialog, close on Escape, and put focus back.',
    question: 'Build a modal that traps focus, closes with the Escape key, and restores focus to the previously focused element.',
    details: [
      'Write `setupModal(root)` returning `{ open, close }`. `root` has a `button.open` and a hidden `div.modal` (`role="dialog"`) containing focusable elements and a `button.close`',
      '`open()` (also on clicking the open button) remembers `document.activeElement`, shows the modal and focuses its **first** focusable element',
      'While open, `Tab` on the last focusable element moves focus to the first, and `Shift+Tab` on the first moves to the last (call `preventDefault()` in both cases). `Escape` closes',
      '`close()` (also the close button) hides the modal, stops handling keys, and focuses the element that was focused before opening',
    ],
    body: `<div class="modal-demo">
  <button type="button" class="open">Edit profile</button>
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" hidden>
    <h2 id="modal-title">Edit profile</h2>
    <label>Name <input type="text" name="name"></label>
    <button type="button" class="save">Save</button>
    <button type="button" class="close">Close</button>
  </div>
</div>`,
    css: `.modal { position: fixed; inset: 20% auto auto 50%; transform: translateX(-50%); background: white; padding: 1.25rem; border-radius: 10px; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.25); display: grid; gap: 0.75rem; min-width: 18rem; }
.modal[hidden] { display: none; }`,
    starter: js`function setupModal(root) {
  const modal = root.querySelector('.modal');

  function open() {
    modal.hidden = false;
  }

  function close() {
    modal.hidden = true;
  }

  root.querySelector('.open').addEventListener('click', open);
  return { open, close };
}

setupModal(document.querySelector('.modal-demo'));`,
    solution: js`const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function setupModal(root) {
  const modal = root.querySelector('.modal');
  let returnFocus = null;

  const focusables = () => [...modal.querySelectorAll(FOCUSABLE)];

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables();
    const first = items[0];
    const last = items[items.length - 1];
    if (!modal.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function open() {
    if (!modal.hidden) return;
    returnFocus = document.activeElement;
    modal.hidden = false;
    focusables()[0]?.focus();
    document.addEventListener('keydown', onKeydown);
  }

  function close() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.removeEventListener('keydown', onKeydown);
    returnFocus?.focus();
    returnFocus = null;
  }

  root.querySelector('.open').addEventListener('click', open);
  modal.querySelector('.close').addEventListener('click', close);
  return { open, close };
}

setupModal(document.querySelector('.modal-demo'));`,
    tests: [
      domTest('Opening moves focus in; Escape closes and restores it', FOCUS + '\n' + js`_fn(typeof setupModal, 'setupModal');
const box = _mount('<div><button class="open">Open</button><div class="modal" role="dialog" hidden><h2>T</h2><input class="name"><button class="save">Save</button><button class="close">Close</button></div></div>');
const api = setupModal(box.firstElementChild);
try {
  assert(api && typeof api.open === 'function' && typeof api.close === 'function', 'setupModal should return { open, close }');
  const opener = box.querySelector('.open');
  opener.focus();
  _click(opener);
  _eq(box.querySelector('.modal').hidden, false, 'modal hidden after clicking open');
  assert(document.activeElement === box.querySelector('.name'), 'focus should move to the first focusable element in the modal');
  _key(document.activeElement, 'Escape');
  _eq(box.querySelector('.modal').hidden, true, 'modal hidden after Escape');
  assert(document.activeElement === opener, 'focus should return to the open button');
} finally { if (api && api.close) api.close(); box.remove(); _unfocus(); }`),
      domTest('Tab and Shift+Tab stay inside', FOCUS + '\n' + js`const box = _mount('<div><button class="open">Open</button><div class="modal" role="dialog" hidden><h2>T</h2><input class="name"><button class="save">Save</button><button class="close">Close</button></div></div>');
const api = setupModal(box.firstElementChild);
try {
  box.querySelector('.open').focus();
  api.open();
  const [name, save, closeBtn] = ['.name', '.save', '.close'].map(s => box.querySelector(s));
  save.focus();
  _eq(_key(save, 'Tab').defaultPrevented, false, 'Tab in the middle is left to the browser');
  closeBtn.focus();
  const t = _key(closeBtn, 'Tab');
  assert(t.defaultPrevented && document.activeElement === name, 'Tab on the last element should prevent default and focus the first');
  const st = _key(name, 'Tab', { shiftKey: true });
  assert(st.defaultPrevented && document.activeElement === closeBtn, 'Shift+Tab on the first element should prevent default and focus the last');
} finally { api.close(); box.remove(); _unfocus(); }`),
      domTest('The close button restores focus and stops the trap', FOCUS + '\n' + js`const box = _mount('<div><input class="before"><button class="open">Open</button><div class="modal" role="dialog" hidden><input class="name"><button class="close">Close</button></div></div>');
const api = setupModal(box.firstElementChild);
try {
  const before = box.querySelector('.before');
  before.focus();
  api.open();
  _click(box.querySelector('.close'));
  _eq(box.querySelector('.modal').hidden, true, 'modal hidden after clicking close');
  assert(document.activeElement === before, 'focus should return to the element focused before opening');
  const name = box.querySelector('.name');
  name.focus();
  _eq(_key(name, 'Tab', { shiftKey: true }).defaultPrevented, false, 'keys after closing are not trapped');
  box.querySelector('.close').focus();
  _key(document.body, 'Escape');
  assert(document.activeElement === box.querySelector('.close'), 'Escape after closing does nothing');
} finally { api.close(); box.remove(); _unfocus(); }`),
    ],
    hints: [
      'Save `document.activeElement` in `open()`, and call `.focus()` on it in `close()`.',
      'Add the keydown listener to `document` when opening and remove it when closing.',
      'Find focusable elements with a selector like `button:not([disabled]), input, [tabindex]:not([tabindex="-1"])` and compare `document.activeElement` with the first and last.',
    ],
  }),
  p({
    n: 46, title: 'Web component', slug: 'web-component', topic: 'web-components', minutes: 30,
    summary: 'A reusable <user-card> element with Shadow DOM, attributes and a custom event.',
    question: 'Build a reusable web component using Custom Elements and Shadow DOM.',
    details: [
      'Define `<user-card>` with `customElements.define(\'user-card\', UserCard)`. Attach an **open** shadow root and render the card inside it (not in the light DOM)',
      'Show the `name` attribute in an `<h3 class="name">` (default `Anonymous`) and `role` in a `<p class="role">`, as text. Changing either attribute updates the card (`observedAttributes`)',
      'Include `<slot name="bio">` so pages can pass extra content, and a `<button class="follow">`',
      'The button toggles a `following` attribute (also a `following` boolean property), shows `Following` / `Follow`, sets `aria-pressed`, and dispatches a `follow-change` event with `detail: { following }` that bubbles out of the shadow root (`composed: true`)',
    ],
    body: `<user-card name="Ada Lovelace" role="Mathematician">
  <span slot="bio">Wrote the first published algorithm.</span>
</user-card>
<user-card name="Grace Hopper" role="Computer scientist"></user-card>
<p class="log"></p>`,
    css: `user-card { margin-bottom: 1rem; }`,
    starter: js`class UserCard extends HTMLElement {
  constructor() {
    super();
    // this.attachShadow({ mode: 'open' })
  }
}

customElements.define('user-card', UserCard);`,
    solution: js`class UserCard extends HTMLElement {
  static observedAttributes = ['name', 'role', 'following'];

  #shadow;

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'open' });
    this.#shadow.innerHTML = \`
      <style>
        :host { display: block; max-width: 20rem; padding: 1rem; border: 1px solid #d1d5db; border-radius: 10px; font-family: system-ui, sans-serif; }
        h3 { margin: 0; }
        .role { margin: 0.2rem 0 0.6rem; color: #4b5563; }
        button { margin-top: 0.6rem; }
      </style>
      <h3 class="name"></h3>
      <p class="role"></p>
      <slot name="bio"></slot>
      <button type="button" class="follow" aria-pressed="false">Follow</button>\`;
    this.#shadow.querySelector('.follow').addEventListener('click', () => {
      this.following = !this.following;
      this.dispatchEvent(new CustomEvent('follow-change', {
        detail: { following: this.following },
        bubbles: true,
        composed: true,
      }));
    });
  }

  get following() {
    return this.hasAttribute('following');
  }

  set following(value) {
    this.toggleAttribute('following', Boolean(value));
  }

  connectedCallback() {
    this.#render();
  }

  attributeChangedCallback() {
    this.#render();
  }

  #render() {
    this.#shadow.querySelector('.name').textContent = this.getAttribute('name') || 'Anonymous';
    this.#shadow.querySelector('.role').textContent = this.getAttribute('role') || '';
    const button = this.#shadow.querySelector('.follow');
    button.textContent = this.following ? 'Following' : 'Follow';
    button.setAttribute('aria-pressed', String(this.following));
  }
}

customElements.define('user-card', UserCard);

document.addEventListener('follow-change', event => {
  document.querySelector('.log').textContent =
    \`\${event.target.getAttribute('name')}: \${event.detail.following ? 'following' : 'not following'}\`;
});`,
    tests: [
      domTest('Renders inside an open shadow root', js`assert(customElements.get('user-card'), 'Define the element with customElements.define("user-card", …)');
const box = _mount('<user-card name="Ada" role="Mathematician"><span slot="bio">Bio text</span></user-card>');
try {
  const card = box.querySelector('user-card');
  const sr = card.shadowRoot;
  assert(sr, 'Attach an open shadow root (attachShadow({ mode: "open" }))');
  _eq([_text(sr.querySelector('.name')), _text(sr.querySelector('.role'))], ['Ada', 'Mathematician'], '[name, role] in the shadow root');
  _eq(card.querySelector('h3'), null, 'the card markup should be in the shadow root, not the light DOM');
  assert(sr.querySelector('slot[name="bio"]'), 'Include <slot name="bio">');
  _eq(sr.querySelector('slot[name="bio"]').assignedElements().map(_text), ['Bio text'], 'slotted content');
} finally { box.remove(); }`),
      domTest('Attributes update the card', js`const card = document.createElement('user-card');
const box = _mount('<div></div>');
try {
  box.firstElementChild.appendChild(card);
  _eq(_text(card.shadowRoot.querySelector('.name')), 'Anonymous', 'name without the attribute');
  card.setAttribute('name', '<b>Grace</b>');
  card.setAttribute('role', 'Admiral');
  _eq(_text(card.shadowRoot.querySelector('.name')), '<b>Grace</b>', 'name after changing the attribute (as text)');
  _eq(card.shadowRoot.querySelector('b'), null, 'attributes are shown as text, not HTML');
  _eq(_text(card.shadowRoot.querySelector('.role')), 'Admiral', 'role after changing the attribute');
} finally { box.remove(); }`),
      domTest('Follow button, property and event', js`const box = _mount('<div><user-card name="Ada"></user-card></div>');
try {
  const card = box.querySelector('user-card');
  const button = card.shadowRoot.querySelector('.follow');
  assert(button, 'Include a button.follow in the shadow root');
  const events = [];
  box.addEventListener('follow-change', e => events.push([e.detail.following, e.composed, e.bubbles]));
  button.click();
  _eq([card.hasAttribute('following'), card.following, _text(button), button.getAttribute('aria-pressed')], [true, true, 'Following', 'true'], 'after one click');
  button.click();
  _eq([card.hasAttribute('following'), _text(button), button.getAttribute('aria-pressed')], [false, 'Follow', 'false'], 'after two clicks');
  _eq(events, [[true, true, true], [false, true, true]], 'follow-change events [following, composed, bubbles]');
  card.following = true;
  _eq([card.hasAttribute('following'), _text(button)], [true, 'Following'], 'after setting the property');
} finally { box.remove(); }`),
    ],
    hints: ['Create the shadow DOM once in the constructor, and update its text in a `render()` called from `connectedCallback` and `attributeChangedCallback`.', 'List the attributes to watch in `static observedAttributes`.', 'Use `toggleAttribute(\'following\', value)` in the property setter so the attribute and property stay in sync.'],
  }),
  q({
    n: 47, title: 'Worker task runner', slug: 'worker-pool', topic: 'workers', minutes: 35,
    summary: 'Send tasks to a pool of Web Workers and match replies to promises.',
    question: 'Implement a worker-based task runner that executes heavy computations without blocking the main thread.',
    details: [
      'Write `createTaskRunner({ size = 2, createWorker })` returning `{ run(data), terminate() }`. `createWorker()` returns a Worker (in the app, `() => new Worker(\'worker.js\')`; the tests pass a fake)',
      'Protocol: post `{ id, data }` to a worker. The worker replies with a `message` event whose `data` is `{ id, result }` or `{ id, error }` (an error message). Listen with `worker.onmessage`',
      '`run(data)` returns a promise of the result (or rejects with `new Error(error)`). Each worker handles **one task at a time**; extra tasks wait in a queue and start in order. Create workers only when needed, never more than `size`',
      '`terminate()` terminates every worker and rejects all running and queued tasks with `"Runner terminated"`; `run` after that rejects the same way',
    ],
    example: js`// worker.js: self.onmessage = e => self.postMessage({ id: e.data.id, result: fib(e.data.data) });
const runner = createTaskRunner({ size: navigator.hardwareConcurrency, createWorker: () => new Worker('worker.js') });
const results = await Promise.all([35, 36, 37].map(n => runner.run(n)));`,
    starter: js`function createTaskRunner({ size = 2, createWorker }) {
  return {
    run(data) {
      return Promise.reject(new Error('Not implemented'));
    },
    terminate() {},
  };
}`,
    solution: js`function createTaskRunner({ size = 2, createWorker }) {
  const workers = [];
  const idle = [];
  const queue = [];
  const running = new Map();
  let nextId = 1;
  let terminated = false;

  const addWorker = () => {
    const worker = createWorker();
    worker.onmessage = event => {
      const { id, result, error } = event.data;
      const task = running.get(id);
      if (!task) return;
      running.delete(id);
      if (error !== undefined) task.reject(new Error(error));
      else task.resolve(result);
      idle.push(worker);
      pump();
    };
    workers.push(worker);
    return worker;
  };

  const pump = () => {
    while (queue.length > 0) {
      const worker = idle.pop() ?? (workers.length < size ? addWorker() : null);
      if (!worker) return;
      const task = queue.shift();
      running.set(task.id, task);
      worker.postMessage({ id: task.id, data: task.data });
    }
  };

  return {
    run(data) {
      if (terminated) {
        return Promise.reject(new Error('Runner terminated'));
      }
      return new Promise((resolve, reject) => {
        queue.push({ id: nextId++, data, resolve, reject });
        pump();
      });
    },

    terminate() {
      terminated = true;
      for (const worker of workers) worker.terminate();
      const error = new Error('Runner terminated');
      for (const task of [...running.values(), ...queue]) task.reject(error);
      running.clear();
      queue.length = 0;
      workers.length = 0;
      idle.length = 0;
    },
  };
}`,
    tests: [
      test('Runs tasks on a limited number of workers', js`_fn(typeof createTaskRunner, 'createTaskRunner');
const c = _clock();
try {
  const made = [];
  let overlap = false;
  const createWorker = () => {
    const w = { busy: false, onmessage: null, terminated: false, listeners: [],
      addEventListener(t, f) { if (t === 'message') this.listeners.push(f); },
      postMessage(msg) {
        if (this.busy) overlap = true;
        this.busy = true;
        setTimeout(() => { if (this.terminated) return; this.busy = false; const ev = { data: { id: msg.id, result: msg.data * 2 } }; if (this.onmessage) this.onmessage(ev); this.listeners.forEach(f => f(ev)); }, 10 * msg.data);
      },
      terminate() { this.terminated = true; } };
    made.push(w);
    return w;
  };
  const runner = createTaskRunner({ size: 2, createWorker });
  const first = runner.run(1);
  _eq(made.length, 1, 'workers created for one task');
  const rest = [3, 2, 1, 4].map(n => runner.run(n));
  await c.tick(200);
  _eq(await Promise.all([first, ...rest]), [2, 6, 4, 2, 8], 'results');
  _eq(made.length, 2, 'workers created (never more than size)');
  _eq(overlap, false, 'a worker received a second task while busy');
} finally { c.restore(); }`),
      test('Errors reject only their task', js`const c = _clock();
try {
  const createWorker = () => ({ onmessage: null, postMessage(msg) { setTimeout(() => this.onmessage({ data: msg.data < 0 ? { id: msg.id, error: 'negative input' } : { id: msg.id, result: Math.sqrt(msg.data) } }), 5); }, terminate() {} });
  const runner = createTaskRunner({ size: 1, createWorker });
  const bad = runner.run(-1);
  const good = runner.run(16);
  let err, val;
  bad.catch(e => { err = e; });
  good.then(v => { val = v; });
  await c.tick(20);
  _eq([err instanceof Error, err && err.message, val], [true, 'negative input', 4], '[Error?, message, next result]');
} finally { c.restore(); }`),
      test('terminate() stops everything', js`const c = _clock();
try {
  const made = [];
  const createWorker = () => { const w = { onmessage: null, terminated: false, postMessage(msg) { setTimeout(() => { if (!this.terminated) this.onmessage({ data: { id: msg.id, result: 'late' } }); }, 100); }, terminate() { this.terminated = true; } }; made.push(w); return w; };
  const runner = createTaskRunner({ size: 1, createWorker });
  const outcomes = [];
  runner.run('a').then(v => outcomes.push('a ' + v), e => outcomes.push('a ' + e.message));
  runner.run('b').then(v => outcomes.push('b ' + v), e => outcomes.push('b ' + e.message));
  await c.tick(10);
  runner.terminate();
  await c.tick(200);
  _eq(outcomes, ['a Runner terminated', 'b Runner terminated'], 'running and queued tasks');
  _eq(made.map(w => w.terminated), [true], 'workers terminated');
  const err = await _rejects(() => runner.run('c'), 'run() after terminate()');
  _eq(err && err.message, 'Runner terminated', 'the error');
} finally { c.restore(); }`),
    ],
    hints: ['Give each task an id and keep running tasks in a `Map` from id to `{ resolve, reject }`.', 'Keep a list of idle workers; `pump()` gives queued tasks to idle workers (creating new ones up to `size`).', 'When a reply arrives, settle that task, mark the worker idle and call `pump()` again.'],
  }),
  q({
    n: 48, title: 'File uploader', slug: 'file-uploader', topic: 'async', minutes: 30,
    summary: 'Track each upload\'s progress, and let users cancel and retry.',
    question: 'Implement a file uploader with progress tracking, cancellation, retry, and file size validation.',
    details: [
      'Write `createUploader({ upload, maxSize, onChange = () => {} })` returning `{ add(file) }`. `upload(file, { onProgress, signal })` returns a promise and calls `onProgress(loaded, total)` as bytes go out (in the app it wraps `XMLHttpRequest` or `fetch`; tests pass a fake)',
      '`add(file)` returns a task object `{ id, file, status, progress, error, cancel(), retry() }` and calls `onChange(task)` whenever it changes. Files bigger than `maxSize` bytes get status `"invalid"` and an error mentioning "too large", and are not uploaded',
      'Status goes `"uploading"` → `"done"` (progress 100) or `"error"` (with `error` set to the message). `progress` is a whole percentage',
      '`cancel()` aborts the signal and sets status `"cancelled"`; anything the cancelled upload reports later is ignored. `retry()` restarts an `"error"` or `"cancelled"` task from 0% (and does nothing otherwise)',
    ],
    example: js`const uploader = createUploader({
  maxSize: 5 * 1024 * 1024,
  upload: (file, { onProgress, signal }) => sendWithXhr('/upload', file, onProgress, signal),
  onChange: task => renderRow(task),
});
fileInput.onchange = () => [...fileInput.files].forEach(f => uploader.add(f));`,
    starter: js`function createUploader({ upload, maxSize, onChange = () => {} }) {
  let nextId = 1;
  return {
    add(file) {
      const task = { id: nextId++, file, status: 'uploading', progress: 0, error: null, cancel() {}, retry() {} };
      upload(file, {});
      return task;
    },
  };
}`,
    solution: js`function createUploader({ upload, maxSize, onChange = () => {} }) {
  let nextId = 1;

  const start = task => {
    const controller = new AbortController();
    const { signal } = controller;
    task.status = 'uploading';
    task.progress = 0;
    task.error = null;
    task.cancel = () => {
      if (task.status !== 'uploading') return;
      controller.abort();
      task.status = 'cancelled';
      onChange(task);
    };
    onChange(task);

    const onProgress = (loaded, total) => {
      if (signal.aborted) return;
      task.progress = Math.round((loaded / total) * 100);
      onChange(task);
    };

    Promise.resolve()
      .then(() => upload(task.file, { onProgress, signal }))
      .then(() => {
        if (signal.aborted) return;
        task.status = 'done';
        task.progress = 100;
        onChange(task);
      }, error => {
        if (signal.aborted) return;
        task.status = 'error';
        task.error = error?.message ?? String(error);
        onChange(task);
      });
  };

  return {
    add(file) {
      const task = {
        id: nextId++,
        file,
        status: 'pending',
        progress: 0,
        error: null,
        cancel() {},
        retry() {
          if (task.status === 'error' || task.status === 'cancelled') start(task);
        },
      };
      if (file.size > maxSize) {
        task.status = 'invalid';
        task.error = \`\${file.name} is too large (max \${maxSize} bytes)\`;
        onChange(task);
        return task;
      }
      start(task);
      return task;
    },
  };
}`,
    tests: [
      test('Validates the size', js`_fn(typeof createUploader, 'createUploader');
const calls = [];
const up = createUploader({ maxSize: 1000, upload: (file, opts) => { calls.push(file.name); return new Promise(() => {}); } });
const big = up.add({ name: 'big.png', size: 1001 });
_eq(big.status, 'invalid', 'status of a file that is too big');
assert(/too large/i.test(big.error || ''), 'The error should say the file is too large, got ' + big.error);
const ok = up.add({ name: 'ok.png', size: 1000 });
_eq(ok.status, 'uploading', 'status of a file exactly at the limit');
await tick(0);
_eq(calls, ['ok.png'], 'files uploaded');
assert(big.id !== ok.id, 'tasks need different ids');`),
      test('Progress and completion', js`const calls = [];
const statuses = [];
const up = createUploader({ maxSize: 1e6, upload: (file, opts) => new Promise((res, rej) => calls.push({ opts, res, rej })), onChange: t => statuses.push(t.status + ' ' + t.progress) });
const task = up.add({ name: 'a.txt', size: 200 });
await tick(0);
const { opts } = calls[0];
assert(typeof opts.onProgress === 'function' && opts.signal && opts.signal.aborted === false, 'upload should receive onProgress and an AbortSignal');
opts.onProgress(50, 200);
opts.onProgress(133, 200);
_eq(task.progress, 67, 'progress as a whole percentage');
calls[0].res();
await tick(0);
_eq([task.status, task.progress], ['done', 100], '[status, progress] when finished');
_eq(statuses, ['uploading 0', 'uploading 25', 'uploading 67', 'done 100'], 'onChange calls');`),
      test('Cancel, errors and retry', js`const calls = [];
const up = createUploader({ maxSize: 1e6, upload: (file, opts) => new Promise((res, rej) => calls.push({ opts, res, rej })) });
const task = up.add({ name: 'a.txt', size: 10 });
await tick(0);
calls[0].opts.onProgress(5, 10);
task.cancel();
_eq([task.status, calls[0].opts.signal.aborted], ['cancelled', true], '[status, signal.aborted] after cancel');
calls[0].opts.onProgress(10, 10);
calls[0].res();
await tick(0);
_eq([task.status, task.progress], ['cancelled', 50], 'the cancelled upload\'s late reports are ignored');
task.retry();
await tick(0);
_eq([task.status, task.progress, calls.length, calls[1].opts.signal.aborted], ['uploading', 0, 2, false], '[status, progress, uploads, new signal aborted] after retry');
calls[1].rej(new Error('Network error'));
await tick(0);
_eq([task.status, task.error], ['error', 'Network error'], '[status, error] after a failure');
task.retry();
await tick(0);
calls[2].res();
await tick(0);
_eq(task.status, 'done', 'status after retrying the failed upload');
task.retry();
await tick(0);
_eq(calls.length, 3, 'retry() on a finished task does nothing');`),
    ],
    hints: ['Write a `start(task)` function that creates a new `AbortController` for each attempt; retry just calls it again.', 'Ignore progress and results when that attempt\'s `signal.aborted` is true.'],
  }),
  q({
    n: 49, title: 'Module loader', slug: 'module-loader', topic: 'modules', minutes: 30,
    summary: 'Resolve dependencies once, in order, and catch circular imports.',
    question: 'Implement a module loader that resolves dependencies and detects circular imports.',
    details: [
      'Write `createModuleSystem()` returning `{ define(name, deps, factory), require(name) }`',
      '`define` only records the module. `require(name)` first requires each dependency, then calls `factory(...dependencyExports)` and returns what it returns',
      'Each factory runs at most once: later requires get the cached result. A factory that throws is not cached',
      'Unknown modules throw `Module not found: <name>`. A circular dependency throws `Circular dependency: a -> b -> a` (the cycle, starting and ending with the repeated module)',
    ],
    example: js`const modules = createModuleSystem();
modules.define('config', [], () => ({ apiUrl: '/api' }));
modules.define('http', ['config'], config => ({ get: path => fetch(config.apiUrl + path) }));
modules.define('users', ['http'], http => ({ list: () => http.get('/users') }));
modules.require('users').list();`,
    starter: js`function createModuleSystem() {
  const definitions = new Map();
  return {
    define(name, deps, factory) {
      definitions.set(name, { deps, factory });
    },
    require(name) {
      return definitions.get(name).factory();
    },
  };
}`,
    solution: js`function createModuleSystem() {
  const definitions = new Map();
  const cache = new Map();
  const loading = [];

  function load(name) {
    if (cache.has(name)) {
      return cache.get(name);
    }
    if (loading.includes(name)) {
      const cycle = [...loading.slice(loading.indexOf(name)), name];
      throw new Error(\`Circular dependency: \${cycle.join(' -> ')}\`);
    }
    const definition = definitions.get(name);
    if (!definition) {
      throw new Error(\`Module not found: \${name}\`);
    }
    loading.push(name);
    try {
      const exports = definition.factory(...definition.deps.map(load));
      cache.set(name, exports);
      return exports;
    } finally {
      loading.pop();
    }
  }

  return {
    define(name, deps, factory) {
      definitions.set(name, { deps, factory });
    },
    require: load,
  };
}`,
    tests: [
      test('Resolves dependencies in order, once', js`_fn(typeof createModuleSystem, 'createModuleSystem');
const m = createModuleSystem();
const runs = [];
m.define('config', [], () => { runs.push('config'); return { url: '/api' }; });
m.define('http', ['config'], cfg => { runs.push('http'); return { base: cfg.url }; });
m.define('log', [], () => { runs.push('log'); return 'logger'; });
m.define('users', ['http', 'log', 'config'], (http, log, cfg) => { runs.push('users'); return [http.base, log, cfg.url]; });
_eq(runs, [], 'factories run by define()');
_eq(m.require('users'), ['/api', 'logger', '/api'], 'require("users")');
_eq(runs, ['config', 'http', 'log', 'users'], 'factory runs (config only once)');
assert(m.require('http') === m.require('http'), 'require should return the cached exports');
_eq(runs.length, 4, 'no factory ran again');`),
      test('Missing modules', js`const m = createModuleSystem();
m.define('app', ['missing'], () => 1);
_throws(() => m.require('nope'), 'require("nope")', /Module not found: nope/);
_throws(() => m.require('app'), 'a missing dependency', /Module not found: missing/);`),
      test('Circular dependencies', js`const m = createModuleSystem();
m.define('self', ['self'], () => 1);
m.define('a', ['b'], () => 1);
m.define('b', ['a'], () => 1);
m.define('x', ['y'], () => 1);
m.define('y', ['z'], () => 1);
m.define('z', ['x'], () => 1);
m.define('top', ['x'], () => 1);
_throws(() => m.require('self'), 'a module that needs itself', /Circular dependency: self -> self$/);
_throws(() => m.require('a'), 'a <-> b', /Circular dependency: a -> b -> a$/);
_throws(() => m.require('top'), 'top -> x -> y -> z -> x', /Circular dependency: x -> y -> z -> x$/);`),
      test('Failures are not cached and leave no trace', js`const m = createModuleSystem();
let attempts = 0;
m.define('flaky', [], () => { attempts++; if (attempts === 1) throw new Error('init failed'); return 'ready'; });
m.define('app', ['flaky'], f => 'app ' + f);
_throws(() => m.require('app'), 'the first require', /init failed/);
_eq(m.require('app'), 'app ready', 'the second require (not a circular-dependency error)');
_eq(attempts, 2, 'factory attempts');`),
    ],
    hints: ['Keep a cache of loaded exports and a stack of modules currently loading.', 'If a module is already on the loading stack, the part of the stack from it onwards is the cycle.', 'Pop the stack in `finally`, so an error doesn\'t leave stale entries behind.'],
  }),
  q({
    n: 50, title: 'Real-time chat client', slug: 'chat-client', topic: 'websockets', minutes: 40,
    summary: 'WebSocket messaging with reconnection, delivery status and duplicate handling.',
    question: 'Implement a real-time chat client using WebSockets with reconnection, message status, and duplicate-message handling.',
    details: [
      'Write `createChatClient({ url, createSocket, onMessage, onStatus })` returning `{ connect(), send(text), close() }`. `createSocket(url)` returns a WebSocket (tests pass a fake). Report `onStatus("connecting" | "open" | "closed")`',
      '`send(text)` returns a message `{ id, text, status }` with a unique `id`. When the socket is open (`readyState === 1`) it sends `JSON.stringify({ type: "message", id, text })` and the status becomes `"sent"`; otherwise it waits as `"queued"` and is sent, in order, when the socket opens. An incoming `{ type: "ack", id }` sets that message to `"delivered"`',
      'Incoming `{ type: "message", id, … }` objects go to `onMessage` **once** per id (servers may resend after a reconnect)',
      'If the socket closes unexpectedly, reconnect after 1 s, then 2 s, 4 s… up to 30 s; a successful open resets the delay. Messages sent but not yet acknowledged go back to `"queued"` and are re-sent after reconnecting. `close()` closes for good: no reconnect',
    ],
    example: js`const chat = createChatClient({
  url: 'wss://chat.example.com',
  createSocket: url => new WebSocket(url),
  onMessage: m => showMessage(m),
  onStatus: s => statusBadge.textContent = s,
});
chat.connect();
const msg = chat.send('Hello!');  // msg.status: "queued" → "sent" → "delivered"`,
    starter: js`function createChatClient({ url, createSocket, onMessage = () => {}, onStatus = () => {} }) {
  let socket = null;
  return {
    connect() {
      socket = createSocket(url);
    },
    send(text) {
      socket.send(text);
      return { id: 1, text, status: 'sent' };
    },
    close() {
      socket.close();
    },
  };
}`,
    solution: js`function createChatClient({ url, createSocket, onMessage = () => {}, onStatus = () => {} }) {
  const prefix = Math.random().toString(36).slice(2, 8);
  let nextId = 1;
  let socket = null;
  let attempts = 0;
  let timer = null;
  let stopped = false;
  const outbox = [];
  const unacked = new Map();
  const seen = new Set();

  const flush = () => {
    while (socket && socket.readyState === 1 && outbox.length > 0) {
      const message = outbox.shift();
      socket.send(JSON.stringify({ type: 'message', id: message.id, text: message.text }));
      message.status = 'sent';
      unacked.set(message.id, message);
    }
  };

  const scheduleReconnect = () => {
    const delay = Math.min(1000 * 2 ** attempts, 30000);
    attempts++;
    timer = setTimeout(open, delay);
  };

  function open() {
    timer = null;
    onStatus('connecting');
    const ws = createSocket(url);
    socket = ws;
    ws.onopen = () => {
      attempts = 0;
      onStatus('open');
      flush();
    };
    ws.onmessage = event => {
      const data = JSON.parse(event.data);
      if (data.type === 'ack') {
        const message = unacked.get(data.id);
        if (message) {
          message.status = 'delivered';
          unacked.delete(data.id);
        }
      } else if (data.type === 'message' && !seen.has(data.id)) {
        seen.add(data.id);
        onMessage(data);
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      onStatus('closed');
      const pending = [...unacked.values()];
      unacked.clear();
      for (const message of pending) message.status = 'queued';
      outbox.unshift(...pending);
      if (!stopped) scheduleReconnect();
    };
  }

  return {
    connect() {
      stopped = false;
      if (!socket && !timer) open();
    },

    send(text) {
      const message = { id: \`\${prefix}-\${nextId++}\`, text, status: 'queued' };
      outbox.push(message);
      flush();
      return message;
    },

    close() {
      stopped = true;
      clearTimeout(timer);
      timer = null;
      socket?.close();
    },
  };
}`,
    tests: [
      test('Connects, sends and tracks delivery', js`_fn(typeof createChatClient, 'createChatClient');
const sockets = [];
const createSocket = url => { const s = { url, readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null,
  send(d) { if (this.readyState !== 1) throw new Error('socket not open'); this.sent.push(JSON.parse(d)); },
  close() { if (this.readyState === 3) return; this.readyState = 3; if (this.onclose) this.onclose({ code: 1000 }); },
  open() { this.readyState = 1; if (this.onopen) this.onopen({}); },
  receive(o) { if (this.onmessage) this.onmessage({ data: JSON.stringify(o) }); } };
  sockets.push(s); return s; };
const statuses = [];
const chat = createChatClient({ url: 'wss://chat.test', createSocket, onStatus: s => statuses.push(s) });
chat.connect();
_eq([sockets.length, sockets[0].url, statuses], [1, 'wss://chat.test', ['connecting']], '[sockets, url, statuses] after connect()');
const early = chat.send('first');
_eq([early.status, sockets[0].sent.length], ['queued', 0], '[status, frames sent] before the socket opens');
sockets[0].open();
const later = chat.send('second');
_eq(sockets[0].sent, [{ type: 'message', id: early.id, text: 'first' }, { type: 'message', id: later.id, text: 'second' }], 'frames sent (queued first, in order)');
assert(early.id !== later.id, 'message ids must be unique');
_eq([early.status, later.status, statuses], ['sent', 'sent', ['connecting', 'open']], '[statuses of the messages, connection statuses]');
sockets[0].receive({ type: 'ack', id: later.id });
_eq([early.status, later.status], ['sent', 'delivered'], 'after an ack for the second message');
chat.close();`),
      test('Reconnects with backoff and re-sends unacknowledged messages', js`const c = _clock();
try {
  const sockets = [];
  const createSocket = url => { const s = { url, readyState: 0, sent: [], send(d) { if (this.readyState !== 1) throw new Error('socket not open'); this.sent.push(JSON.parse(d)); }, close() { if (this.readyState === 3) return; this.readyState = 3; if (this.onclose) this.onclose({ code: 1000 }); }, open() { this.readyState = 1; if (this.onopen) this.onopen({}); }, drop() { this.readyState = 3; if (this.onclose) this.onclose({ code: 1006 }); } }; sockets.push(s); return s; };
  const statuses = [];
  const chat = createChatClient({ url: 'wss://x', createSocket, onStatus: s => statuses.push(s) });
  chat.connect();
  sockets[0].open();
  const msg = chat.send('hello');
  sockets[0].drop();
  _eq([msg.status, statuses[statuses.length - 1]], ['queued', 'closed'], '[message status, connection status] after the drop');
  const gaps = [];
  for (let i = 0; i < 6; i++) {
    const before = sockets.length, t0 = c.now;
    while (sockets.length === before && c.now - t0 < 60000) await c.tick(500);
    gaps.push(c.now - t0);
    sockets[sockets.length - 1].drop();
  }
  _eq(gaps, [1000, 2000, 4000, 8000, 16000, 30000], 'waits before each reconnect');
  await c.tick(30000);
  const s = sockets[sockets.length - 1];
  s.open();
  _eq(s.sent, [{ type: 'message', id: msg.id, text: 'hello' }], 'the unacknowledged message is sent again after reconnecting');
  _eq(msg.status, 'sent', 'its status');
  s.drop();
  const before = sockets.length;
  await c.tick(1000);
  _eq(sockets.length, before + 1, 'a successful open resets the wait to 1 s');
  chat.close();
} finally { c.restore(); }`),
      test('Ignores duplicates; close() stops reconnecting', js`const c = _clock();
try {
  const sockets = [];
  const createSocket = url => { const s = { url, readyState: 0, send() {}, close() { if (this.readyState === 3) return; this.readyState = 3; if (this.onclose) this.onclose({ code: 1000 }); }, open() { this.readyState = 1; if (this.onopen) this.onopen({}); }, receive(o) { this.onmessage({ data: JSON.stringify(o) }); } }; sockets.push(s); return s; };
  const got = [];
  const statuses = [];
  const chat = createChatClient({ url: 'wss://x', createSocket, onMessage: m => got.push(m.id + ':' + m.text), onStatus: s => statuses.push(s) });
  chat.connect();
  sockets[0].open();
  sockets[0].receive({ type: 'message', id: 'm1', text: 'hi', from: 'ada' });
  sockets[0].receive({ type: 'message', id: 'm1', text: 'hi', from: 'ada' });
  sockets[0].receive({ type: 'message', id: 'm2', text: 'yo', from: 'bo' });
  _eq(got, ['m1:hi', 'm2:yo'], 'messages passed to onMessage');
  chat.close();
  await c.tick(120000);
  _eq([sockets.length, statuses[statuses.length - 1]], [1, 'closed'], '[sockets created, last status] after close()');
} finally { c.restore(); }`),
    ],
    hints: [
      'Keep an outbox array of queued messages and a `Map` of sent-but-unacknowledged ones; `flush()` sends the outbox while the socket is open.',
      'In `onclose`, move unacknowledged messages back to the front of the outbox and, unless `close()` was called, schedule a reconnect with `Math.min(1000 * 2 ** attempts, 30000)`.',
      'A `Set` of incoming ids you\'ve already seen filters duplicates.',
    ],
  }),
];
