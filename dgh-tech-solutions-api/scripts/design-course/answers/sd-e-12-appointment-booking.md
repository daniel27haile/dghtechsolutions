# Booking appointments without double-booking: model answer

## 1. Clarify the problem and scope

**What we are designing:** a booking system for one doctor: patients see free 15-minute slots and book one, and a slot can never be booked twice.

**Users and main use cases**

- A patient views free slots for the coming days.
- A patient books a slot; later they may cancel it.

**Facts from the question:** twice last week two patients got the same slot; 300 reads/s and 50 writes/s.

**Assumptions**

- The doctor's working hours define the slots (for example 9:00–17:00, every 15 minutes) *(assumption)*.
- Patients are signed in *(assumption)*.
- Times are stored in UTC and shown in the clinic's time zone *(assumption)*.

**Out of scope:** several doctors (the design extends naturally), payments, reminders.

## 2. Define requirements

**Functional requirements**

1. Show free slots for a date range.
2. Book a free slot.
3. **Never allow two bookings for the same slot** *(from the question)*.
4. Cancel a booking, freeing the slot.

**Non-functional requirements**

- **Scale:** 300 reads/s and 50 writes/s *(from the question)*.
- **Latency:** p99 of 150 ms or less *(from the question)*.
- **Availability:** 99.9% with no single point of failure *(from the question)*.
- **Correctness over speed:** a booking must be correct even under simultaneous requests *(from the question)*.
- **Durability:** a confirmed booking survives a failover *(assumption)*.
- **Security:** customers see only their own bookings *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Slots per day | 8 hours × 4 per hour | 32 | Very few slots, so popular ones are contested. |
| App servers | 350 ÷ (2 × 1,000) | 17.5% | Two instances for redundancy. |
| Database primary | 150 reads ÷ 3,000 + 50 writes ÷ 1,000 | 5% + 5% = 10% | Load is not the problem: correctness is. |
| Latency (p99 estimate) | 2 + 20 + 10 ms | 32 ms | Meets 150 ms. |
| Availability (writes) | 0.9999 × 0.999975 × 0.9999 | ≈ 99.98% | Meets 99.9%. |

Capacities and availabilities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** traffic is tiny. The real challenge is that 50 booking attempts a second for only 32 slots a day means many people try to grab the same slot at the same moment.

## 4. Identify the main flows

1. **See free slots.** The app server generates the day's slots and removes those already in `bookings`.
2. **Book a slot.** The app server inserts a booking; the unique key on (doctor, slot start) guarantees only one booking per slot.
3. **Cancel.** The app server deletes (or marks cancelled) the booking, freeing the slot.

**Edge cases**

- **Two patients book the same slot at the same moment:** the database accepts one insert; the other gets a unique-key error, and the patient sees "just taken, pick another".
- **Patient double-clicks Book:** the second insert hits the unique key; the app returns the existing booking if it is the same patient.
- **Booking a slot in the past or outside opening hours:** rejected with 400.
- **Cancel then rebook:** a cancelled booking must not block the slot, so cancelled rows are deleted or excluded from the unique key.

## 5. Define APIs or system interfaces

```
GET /slots?from=2026-12-14&to=2026-12-18
200 { "slots": [ { "start": "2026-12-14T09:00:00Z", "free": true }, … ] }

POST /bookings { "slotStart": "2026-12-14T09:00:00Z" }
201 { "bookingId": 7781, "slotStart": "2026-12-14T09:00:00Z" }
409 { "error": "slot_taken", "message": "Sorry, that slot was just taken. Here are the nearest free slots.", "alternatives": [ … ] }

DELETE /bookings/7781   → 204
```

- `400` if the time isn't a valid slot (not on a 15-minute boundary, outside working hours, or in the past).
- Repeating the same `POST` after a timeout either returns `201` (it worked) or `409` because the patient already holds it. The server checks whether the existing booking belongs to this patient and, if so, returns it with `200`, so a retry isn't reported as a failure.

## 6. Define the data model

```
bookings(
  id          bigint PRIMARY KEY,
  doctor_id   bigint NOT NULL,
  slot_start  timestamp NOT NULL,      -- UTC, a 15-minute boundary
  patient_id  bigint NOT NULL,
  created_at  timestamp NOT NULL,
  UNIQUE (doctor_id, slot_start)
)
```

- **Free slots** = all slots in the doctor's working hours for the range, minus the rows in `bookings`. The unique index on `(doctor_id, slot_start)` also makes "bookings for this doctor this week" fast.
- **Cancel** = delete the row (or move it to a history table), which frees the slot.
- Including `doctor_id` now means adding a second doctor needs no schema change.

**Access patterns**

- Free slots for a day: generate the 32 slots from working hours, minus `bookings WHERE doctor_id = ? AND slot_start BETWEEN ? AND ?` (served by the unique index).
- Book: one `INSERT`; the unique key on `(doctor_id, slot_start)` rejects a second booking for the same slot.
- Cancel: delete the row by `id` after checking the patient.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads patients' requests over the app servers.
- **App servers × 2:** validate the slot (on a 15-minute boundary, in working hours, in the future) and turn a unique-key error into "slot taken".
- **SQL database (primary + failover replica):** stores bookings; its unique key is the guarantee that a slot is booked at most once.

**In short:** load balancer, two app servers, and a SQL database with a failover replica and the **unique key on (doctor_id, slot_start)**.

**Booking flow**

1. A patient taps 9:00. `POST /bookings` reaches an app server.
2. The server validates the slot (boundary, hours, not in the past).
3. It runs `INSERT INTO bookings (doctor_id, slot_start, patient_id, …) VALUES (…)`.
4. If the slot is free, the insert succeeds → `201`.
5. If another booking for that slot already exists, the database rejects the insert (unique violation) → `409 slot_taken` with nearby free slots.

**View flow:** generate the day's 32 slots and mark those found in `bookings`: one indexed query.

## 8. Deep-dive into the hardest parts

**Why "check, then insert" fails**

```
Patient A: SELECT … WHERE slot = 9:00   → none, it's free
Patient B: SELECT … WHERE slot = 9:00   → none, it's free
Patient A: INSERT 9:00                  → ok
Patient B: INSERT 9:00                  → ok   ← double booking
```

Both checks run before either insert, so both see "free". This is a *race condition*, and it happens more as traffic grows, or when the two requests run on different app servers. Locks inside one app server can't help, because the requests may be on different servers.

**Options that work**

| Option | How | Verdict |
| --- | --- | --- |
| **Unique constraint (chosen)** | The database rejects a second row with the same (doctor, slot) atomically. | Simplest; can't be forgotten by a future code path. |
| Row lock: `SELECT … FOR UPDATE` in a transaction | Lock a slot row, check, insert, commit. | Works, but needs pre-created slot rows and every code path must remember to lock. |
| Serializable transactions | The database detects conflicting transactions and aborts one. | Works, but retries and tuning add complexity. |

The constraint puts the rule where the data is. Whatever the app does, two rows for the same slot can't exist.

**What the second patient sees:** a clear message ("that slot was just taken") and the nearest free slots, never a generic error or, worse, a "confirmed" message for a slot they didn't get.

**Alternative considered:** locking the slot row while checking (`SELECT … FOR UPDATE`, which makes the second request wait). It also prevents double-booking, but needs a row for every free slot in advance and holds locks during the request. The unique key needs no extra rows and no waiting.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **First come, first served:** fair and simple. A hold ("reserved for 5 minutes while you confirm") would need an expiring reservation; not required here.
- **Database as the referee:** every booking needs the primary, so bookings stop during a failover (about 30 s).

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Two patients book at once | One gets `201`, the other `409` with alternatives | By design. |
| App server crashes after the insert, before replying | The patient sees an error and retries | The retry finds their own booking and returns it (section 5). |
| Database primary fails | About 30 s where booking fails ("try again") | Automatic failover. Replication is asynchronous, so a booking confirmed in the last moment before the crash could be lost; the patient gets a confirmation email *(assumption)* and can recheck. |
| One app server fails | Nothing noticeable | Health checks. |

**Availability:** load balancer 99.99% × two app servers (99.9975%) × database with failover 99.99% gives about **99.98%**, above the 99.9% target. A failover pauses bookings for a few seconds; the patient's app retries safely, because a retried booking of the same slot by the same patient is recognized.

**Security, privacy and abuse protections**

- **Patients see only their own bookings;** other patients' names are never shown.
- **Health data:** keep only what's needed (name, contact, time), encrypt at rest, log staff access.
- **Rate limit bookings per patient** so one person can't hold every slot.

## 10. Cover operations and validate the design

**What to watch**

- `409 slot_taken` rate: normal at popular times; a sudden 100% means a bug.
- Booking p99 (alert above 200 ms) and errors per endpoint.
- Database failovers and replication lag.
- Logs: booking id, slot and status; no medical details.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Show free slots, book, cancel | Three endpoints over one table. |
| Never double-book | `UNIQUE (doctor_id, slot_start)`; the loser gets `409`. |
| 300 reads/s, 50 writes/s | App servers 17.5%, database 10%. |
| p99 ≤ 150 ms | Canvas estimate: about 32 ms. |
| 99.9%, no single point of failure | 2 app servers, database failover: ≈ 99.98%. |

**Summary:** the double bookings came from a check-then-insert race; a unique constraint on (doctor, slot) makes the database reject the second booking atomically, and the second patient is told kindly and offered other slots.

**Next improvement:** multiple doctors and clinics (already supported by `doctor_id`), short "hold while you confirm" reservations, and reminder emails sent in the background.

**Limitations:** one doctor, one time zone; no reminders or waiting list.

**If requirements grow:** many doctors (the key already includes doctor_id), reminders through a queue, and a waiting list.
