## Events and messages

An **event emitter** keeps a list of listener functions per event name. `emit` calls them in order. Two details matter:

- Loop over a **copy** of the listener list, so a listener that adds or removes listeners doesn't confuse the loop.
- A `once` listener removes itself before (or right after) it runs.

An **observable** holds a value and tells subscribers when it changes. **Publish-subscribe** adds topics, often with wildcards (`"orders.*"`), and subscription tokens so a subscriber can leave.

## Middleware and routing

Web frameworks pass each request through a chain of **middleware**. Each one receives the request and a `next` function: calling `next()` runs the rest of the chain, and code after it runs on the way back.

```python
def dispatch(i):
    if i == len(middlewares):
        return
    middlewares[i](ctx, lambda: dispatch(i + 1))
```

A **router** splits paths into parts and compares them with each pattern; parts like `:id` capture values into a dictionary.

```figure middleware
```

## UI ideas, without a UI

Several questions model what a user interface does, as plain Python logic: no window needed. That logic is the hard part of any interface, and it's what you'd connect to buttons and keys in a real GUI.

- **Virtual tree:** describe the page as nested dictionaries (`{"tag", "props", "children"}`), render it to HTML with escaping, and **diff** two trees to find the smallest set of changes.
- **Component:** state and props; changing them re-renders, but only when something really changed.
- **Store:** all state in one place, changed only by `dispatch(action)` through a **reducer** `(state, action) -> new state`. Reducers return a *new* object for a change, so `new is old` means "nothing changed".
- **Undo/redo:** two stacks, past and future. A new change clears the future.
- **Form state:** values, touched fields and errors; show an error only after the user has left the field.
- **Lists, tables, trees and modals:** selection, keyboard keys, sorting, filtering, paging, expand/collapse and focus handling.

## Async services

These questions combine the async tools from the first half:

- **API cache:** store `(time, value)` and compare with the current time; take the clock as a parameter so tests can move time.
- **Token refresh:** on a 401, refresh once and retry once. When several requests fail together, share one refresh task.
- **Request deduplication:** a dictionary of key → running task; callers await the same task.
- **Search:** debounce, cancel the previous request, and number each search so an old, slow answer never overwrites a newer one.
- **Paginated list, uploader and chat client:** state attributes (`loading`, `error`, `status`) plus careful handling of failure, retry and cancellation.

## Running in the browser

Python here runs inside your browser, which can't open desktop windows, start processes or open network connections. Where a question would normally need one of those, the slow or outside part is **passed in as a parameter**:

- The **widget** question builds the widget's logic as a class; on your computer you'd connect its methods to `tkinter` buttons and key bindings.
- The **parallel task runner** takes an `executor` with a `submit` method, exactly like `concurrent.futures.ProcessPoolExecutor`. The tests pass a stand-in; on your computer, pass a real process pool.
- The **chat client** takes a `connect` function that returns a socket; on your computer it would open a real WebSocket.

Passing dependencies in like this is good design anyway: it's how professional code is tested without real networks, clocks or processes.
