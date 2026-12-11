## Event systems

An **event emitter** keeps a `Map` from event name to a list of listeners. Two details matter: loop over a **copy** of the list in `emit` (listeners may add or remove listeners while it runs), and make `once` listeners remove themselves before they're called.

An **observable** is a producer of values over time with a strict contract: after `complete`, `error` or `unsubscribe`, nothing more reaches the observer, and the producer's teardown (clear the interval, close the socket…) runs exactly once.

**Pub-sub** decouples senders and receivers completely: they only share topic names. Isolate handlers with `try`/`catch` so one bug doesn't break every subscriber.

## Middleware and routing

Koa-style middleware is `async (ctx, next) => {}`. `await next()` runs everything after it, then comes back: "onion" order. The core is a `dispatch(i)` function that calls middleware `i` with `() => dispatch(i + 1)`.

A router splits paths into segments and compares them with each pattern; `:name` segments capture parameters. In a real app, call `resolve(location.pathname)` on page load and on `popstate`, and use `history.pushState` for in-app links.

```figure middleware
```

## Virtual DOM and components

A virtual DOM describes the UI as plain objects (`{ type, props, children }`), builds real DOM from them, and on updates **diffs** old and new trees so that only the changes touch the page. The diff walks both trees together; children are compared by index, which is why real frameworks ask for `key`s on lists.

A component keeps `props` and `state` and re-renders when they change. A store (`getState`, `dispatch`, `subscribe`) keeps the whole app state in one place and changes it only through a pure **reducer**: `(state, action) => newState`. Undo/redo is three things: a past stack, the present and a future stack.

```figure virtual-dom
```

## Talking to APIs

- **Auth**: add `Authorization: Bearer <token>`. On `401`, refresh the token once and retry once. Store the refresh promise in a variable so parallel requests share one refresh.
- **Deduplication**: keep a `Map` of in-flight GET promises by URL, and remove each one in `finally`.
- **Caching**: store `{ value, storedAt }` and treat entries older than the TTL as missing. Never cache failures.
- **Search boxes**: debounce the input, abort the previous request, and give each request an increasing id so that only the latest may update the page. Aborting alone isn't enough, because some APIs ignore the signal.

## Accessible components

- **Modal**: remember `document.activeElement`, focus the first focusable element, wrap `Tab`/`Shift+Tab` at the ends, close on `Escape`, then restore focus. Add the keydown listener when opening and remove it when closing.
- **Tree**: `role="tree"`, `role="treeitem"`, `aria-expanded` on parents, `aria-selected` on the selection, and nested `role="group"` lists.
- **Drag and drop**: `dragover` must call `preventDefault()` or `drop` never fires. Always offer a keyboard alternative (here, `Alt+Arrow`) and announce moves in an `aria-live` region.
- **Infinite scroll**: an `IntersectionObserver` watching a sentinel element is cheaper and more reliable than `scroll` events. Guard against loading twice, and disconnect when there's nothing more.

## Platform features

**Web components**: `class X extends HTMLElement`, `customElements.define('x-name', X)`, `attachShadow({ mode: 'open' })` for encapsulated markup and styles, `static observedAttributes` with `attributeChangedCallback` for updates, `<slot>` for content passed in, and `CustomEvent` with `composed: true` so events cross the shadow boundary.

**Web Workers** run code on another thread so heavy work doesn't freeze the page. They communicate only by messages, so tag each task with an id and match the replies.

**Uploads**: report progress as a whole percentage, use a fresh `AbortController` for each attempt, and ignore anything a cancelled attempt reports later.

**WebSockets** drop. Reconnect with capped exponential backoff and reset it after a successful open. Queue messages while offline. Give each message an id, so the server can acknowledge it (`delivered`), you can re-send unacknowledged messages after reconnecting, and duplicates can be ignored on both sides.

## Designing for tests

The worker runner, uploader and chat client take their dependencies (`createWorker`, `upload`, `createSocket`) as parameters. That is good design, not just a testing trick: the same code runs with real Workers, XHR and WebSockets in the app, and with fakes in tests.
