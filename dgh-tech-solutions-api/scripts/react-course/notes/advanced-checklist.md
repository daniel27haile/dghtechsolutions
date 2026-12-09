You've mastered this folder when you can tick every item below.

- Every Advanced question shows as passed, most of them without opening the solution. Redo the ones you needed help with from a blank editor a few days later.
- For each task you can explain your state choices, the edge cases you handled, and how you would test the behaviour.
- You can find an unnecessary re-render with the Profiler, fix it, and explain the tradeoff of your fix.
- You can keep async data correct: cancel or ignore stale requests, update optimistically with rollback, and guard against duplicate requests.
- You can write hooks with stable identities and complete cleanups, and connect external state with `useSyncExternalStore`.
- You can build an accessible combobox, dialog and tabs that work with the keyboard alone.
- You can organise an app by feature, model a flow as a state machine, and keep view state in the URL.
- You can add error boundaries and Suspense fallbacks, keep server and client renders consistent, and make effects safe under Strict Mode.
- You can write component tests that act like a user and that fail when the behaviour breaks.

Final project: build a small "orders" app. It has a typed API layer, an orders list with URL-backed search, sort and paging, an order page loaded lazily, optimistic status changes with rollback, a confirmation dialog, an error boundary per page, and at least five user-style tests. Profile it once and fix the biggest unnecessary render.
