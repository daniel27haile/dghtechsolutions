# A travel booking saga: model answer

## 1. Clarify the problem and scope

**What we are designing:** booking a trip (flight, hotel, car) from three partner services. Today the request calls them one after another; if the car fails, the flight and hotel stay booked and the customer pays for half a trip. We want "all three or none", without a transaction across companies.

**Users and main use cases**

- A traveler books a trip and sees its progress.
- Support staff resolve the rare booking that can't be completed or undone automatically.

**Facts from the question:** 1,000 reads/s, 200 bookings (writes)/s, p99 of 150 ms or less.

**Assumptions**

- Each partner call takes 200 ms to 2 s and fails about 1% of the time *(assumption)*.
- Every partner offers a cancel operation, and accepts an idempotency key *(assumption)*.
- Payment is taken after all three bookings succeed *(assumption)*.

**Out of scope:** search and pricing; the payment step itself.

## 2. Define requirements

**Functional requirements**

1. Start a trip booking and return immediately with a booking id.
2. Book the flight, hotel and car.
3. If any step fails, cancel the steps already done (in reverse order).
4. Show the booking's status.
5. Send bookings that can't finish or undo to a person.

**Non-functional requirements**

- **Scale:** 1,000 reads/s and 200 bookings/s *(from the question)*.
- **Latency:** p99 of 150 ms or less for the request; partner calls happen in the background *(from the question)*.
- **Consistency:** eventually all three booked or none; never stuck half-booked without someone knowing *(from the scenario)*.
- **Durability:** the saga's progress survives any crash *(from the task)*.
- **Availability:** a partner outage delays bookings, it doesn't lose them *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Database | 1,000 reads ÷ (2 × 3,000) + (200 app + 200 worker) writes ÷ 1,000 | 17% + 40% = 57% | Saga state updates double the writes. |
| Orchestrator workers | 200 ÷ (6 × 50 jobs/s) | 67% | Six workers. |
| Queue | 200 ÷ 5,000 | 4% | One partition, plus a dead-letter queue. |
| Each partner | 200 ÷ 2,000 | 10% | Retries add a little; well within limits. |
| App servers | 1,200 ÷ (4 × 1,000) | 30% | Plenty of room. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Check status | LB 2 + app 20 + SQL 10 | 32 ms, under 150 ms |
| Start a booking | 2 + 20 + SQL write 10 + enqueue 5 | 37 ms, under 150 ms |

The partner calls (seconds in total) happen in the background, which is why the request is fast.

**What this tells us:** the load is light (database 57%, workers 67%, each partner 10%), so the hard part is not capacity but partial failure across three companies that share no transaction. Starting a booking takes about 37 ms because the partner calls move to background workers. Saving the saga state after every step doubles the database writes, which is the price of being able to resume after any crash.

## 4. Identify the main flows

1. **Book a trip.** The app saves the saga as `pending`, queues it, and returns 202 with the trip id.
2. **Run the saga.** The orchestrator books the flight, then the hotel, then the car, saving the state after each step.
3. **Undo on failure.** If a step fails for good, it cancels the completed steps in reverse order.
4. **Check status.** The page polls the trip's status.

**Edge cases**

- **Partner times out:** retry with the same idempotency key; no double booking.
- **Worker crashes between steps:** another worker resumes from the saved step.
- **A cancel fails repeatedly:** the saga goes to the dead-letter queue and support resolves it.
- **Customer cancels while the saga runs:** the orchestrator switches to compensating.

## 5. Define APIs or system interfaces

```
POST /trips
Idempotency-Key: 8e0a…
{ "flightOffer": "F-123", "hotelOffer": "H-77", "carOffer": "C-9" }
202 { "tripId": "t-501", "status": "pending" }

GET /trips/t-501
200 { "tripId": "t-501", "status": "booking_hotel" | "confirmed" | "cancelled" | "needs_attention", "steps": [...] }

Worker → partner (each step):
POST /bookings          Idempotency-Key: t-501:flight
POST /bookings/{id}/cancel   Idempotency-Key: t-501:flight:cancel
```

## 6. Define the data model

```sql
sagas (
  trip_id     text PRIMARY KEY,
  state       text NOT NULL,      -- pending, booking_flight, booking_hotel, booking_car, confirmed, compensating, cancelled, needs_attention
  step        int  NOT NULL,
  updated_at  timestamptz,
  version     int  NOT NULL       -- optimistic locking: only one worker can advance a saga
)
saga_steps (trip_id, name, status, partner_ref, attempts, last_error, PRIMARY KEY (trip_id, name))
```

**Access patterns**

- Start: `INSERT INTO sagas (state = 'pending', step = 0)` and enqueue "run trip".
- Advance: `UPDATE sagas SET state, step, version = version + 1 WHERE trip_id = ? AND version = ?`; 0 rows means another worker moved it.
- Record a step: upsert `saga_steps (trip_id, name)` with `status`, `partner_ref` and `attempts`.
- Status: `sagas` and `saga_steps WHERE trip_id = ?`.
- Support: `sagas WHERE state = 'needs_attention'`.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 4:** start bookings and answer status checks.
- **SQL database (primary + replica):** the saga state and each step's result, saved after every step.
- **Queue (with a dead-letter queue):** hands each saga to a worker and redelivers it after a crash; sagas that can't finish go to the dead-letter queue.
- **Orchestrator workers × 6:** call the partners in order, with retries and idempotency keys, and run compensations on failure.
- **Flight, hotel and car partners:** outside our control; each booking has a matching cancel.

**Start:** Client → LB → App: insert the saga (`pending`) and put a "run trip t-501" message on the **queue**, return 202.

**Run (the orchestrator, a worker):**

1. Book the flight (key `t-501:flight`) → save step done.
2. Book the hotel → save.
3. Book the car → save.
4. Mark `confirmed` (and trigger payment).

Each call has a timeout, **3 retries with exponential backoff**, and an idempotency key. The saga state is saved after every step, so a crashed worker's message is redelivered and the next worker continues from the saved step.

**Status:** Client → LB → App → database.

## 8. Deep-dive into the hardest parts

**Compensation for each step.** If a step fails for good (after retries, or the partner says "sold out"), undo the completed steps in reverse:

| Step | Action | Compensation |
| --- | --- | --- |
| 1 | Book flight | Cancel the flight (refund per fare rules) |
| 2 | Book hotel | Cancel the hotel |
| 3 | Book car | Cancel the car |
| 4 | Confirm and charge | Refund the payment |

The saga moves to `compensating`, runs the cancels (also idempotent and retried), then `cancelled`. Compensations are business actions, not a database rollback: a cancelled flight may cost a fee, and the customer is told.

**When compensation itself keeps failing**, the message goes to the **dead-letter queue** after its retries and the saga is `needs_attention`: a person sees exactly which steps are booked and cancels by hand.

**Orchestration vs choreography.**

- **Orchestration** (chosen): one coordinator holds the sequence. The whole flow and its state are in one place, easy to read, monitor and change.
- **Choreography:** each service reacts to the previous one's event ("flight booked" → hotel service books). No central component, but the flow is spread across services and harder to follow or debug.

With three external partners we don't control, orchestration is clearly easier.

**Alternative considered:** choreography: each step publishes an event and the next service reacts, with no central orchestrator. It avoids one coordinating component, but the trip's progress is spread across events, which makes "where is this booking, and what needs undoing?" hard to answer, and three partners outside our company can't listen to our events anyway.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Saga instead of a distributed transaction:** works across companies, but the trip is briefly half-booked while it runs, and compensations may cost fees.
- **Asynchronous booking:** fast request (37 ms), but the customer waits a few seconds for confirmation (show progress).
- **Retries:** absorb brief failures, but add delay; idempotency keys make them safe.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Partner timeout | Booking takes longer | Retry with backoff and the same key. |
| Partner says no (sold out) | "Car unavailable; we cancelled the rest" | Compensations in reverse order. |
| Worker crashes mid-saga | Short pause | Message redelivered; resumes from saved state. |
| Cancel keeps failing | "We're finishing your cancellation" | Dead-letter queue; support resolves. |
| Database primary fails | Status briefly unavailable | Failover to the replica. |

**Availability:** no availability number is given; the requirement is that a partner outage delays bookings without losing them. Sagas wait in the queue and the database, retries cover short outages, and a saga that can't finish lands in the dead-letter queue for a person. The database primary fails over to its replica.

**Security, privacy and abuse protections**

- **Partner credentials** live in a secret store, used only by the orchestrator.
- **Customers can see and cancel only their own trips.**
- **Payment happens last,** after all bookings succeed, with fraud checks.

## 10. Cover operations and validate the design

**What to watch**

- Sagas by state, especially `compensating` and `needs_attention`.
- Time to confirm (p50, p99).
- Partner error and retry rates.
- Dead-letter queue size and worker load (67%).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Start fast | App saves and enqueues; 202. |
| Book all three | Orchestrator workers, step by step. |
| None if one fails | Compensations in reverse order. |
| Safe retries | Idempotency keys + 3 retries with backoff on each partner call. |
| Survive crashes | Saga state in the database after each step. |
| Human escalation | Dead-letter queue, `needs_attention`. |
| 1,000 reads/s, 200 bookings/s | Database 57%, workers 67%, partners 10%. |
| p99 ≤ 150 ms | Canvas estimates: 32 ms status, 37 ms start. |

**Summary:** run the booking as an orchestrated saga in workers, saving its state after every step, with idempotent, retried partner calls and a compensation for each step, and a dead-letter queue for the rare case that needs a person.

**Next improvement:** hold-then-confirm reservations with partners that support them, which shrinks the half-booked window and the cost of compensations.

**Limitations:** the trip is briefly half-booked while the saga runs.

**If requirements grow:** more steps (insurance, transfers) as new saga steps, and hold-then-confirm with partners that support it.
