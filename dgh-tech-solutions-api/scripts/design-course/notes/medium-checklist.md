You're ready for the Advanced level when you can tick every item below.

- Every Medium question shows as passed.
- You passed most of them without opening the solution. If you needed the solution for one, wait a day, press **Reset** and design it again from the starter.
- You wrote the write-up for at least five questions, with a real deep dive and the failure cases.
- You can compare cache-aside and write-through, and prevent a cache stampede.
- You can explain replication lag and choose between read-your-writes, primary reads and synchronous replication.
- You can explain why cursor pagination beats OFFSET for feeds.
- You can design a rate limiter with shared counters and the right response.
- You can prevent lost updates with optimistic concurrency, locks or atomic statements.
- You use idempotency keys on anything that creates or charges, and you know why.
- You can design a workflow with statuses, retries, a dead-letter queue and a failure path.
- You can set timeouts, retries with backoff, circuit breakers and fallbacks, and explain a retry storm.
- You can choose fan-out on read, on write or a hybrid for a feed.
- You know what to monitor and what to alert on.

Self-test: on a blank canvas, design a food-delivery order flow (3,000 reads/s, 300 orders/s, payment provider at 1 s and 99% availability, restaurants notified by push). Then explain what happens when the payment provider times out. If the tests pass and nobody is charged twice in your explanation, you're ready to move on.
