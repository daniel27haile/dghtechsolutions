You're ready for the Advanced level when you can tick every item below.

- Every Medium question shows as passed, most of them without opening the solution. For any you needed the solution for, wait a day, press **Reset** and solve it again.
- For any question you solved, you can explain your state choices: what is in state, where it lives, and what is derived.
- You can name the edge cases you handled (blank input, empty list, double click, failed or late request) and say how a test would check each one.
- You can lift state up to a common parent and pass changes back with callback props.
- You can build a validated form that shows errors at the right time and doesn't reload the page.
- You can filter, sort and paginate a list in render, resetting to page 1 when the filter changes.
- You can fetch data with loading, error and success states, cancel stale requests with `AbortController`, and debounce a search.
- You can build a small hash router with a `Link` component, and share a value through context with a hook that throws outside its provider.
- You can write a custom hook and explain when `useMemo`, `useCallback` and `memo` help.

Self-test: build a "users" page from scratch. It loads users from `/api/users` (show Loading… and an error with Retry), has a debounced search box, sorts by name or email, shows 5 per page, and a **Details** link per user that opens `#/users/3`. Then write down three tests you would run against it.
