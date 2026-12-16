# A global hotel booking system: model answer

## 1. Clarify the problem and scope

**What we are designing:** a hotel booking site for travelers worldwide. People search availability across many hotels and book rooms. It must survive a whole regional outage, and the same room must never be booked twice for the same night, even when two people on different continents click at the same moment.

**Users and main use cases**

- A traveler searches hotels and sees which rooms are free for their dates.
- A traveler books a room for one or more nights and pays.
- A hotel sees its bookings.

**Facts from the question:** 30,000 searches a second, 500 bookings a second, p99 of 200 ms, 99.99% availability.

**Assumptions**

- About half the traffic comes from the Americas and half from Europe *(assumption)*.
- Each hotel has a **home region** near the hotel (US hotels in us-east, European hotels in eu-west) *(assumption)*.
- Payment is taken after the rooms are held, with a 10-minute hold *(assumption)*.

**Out of scope:** pricing and revenue management, reviews, the hotels' own systems (channel managers).

## 2. Define requirements

**Functional requirements**

1. Search availability by city and dates.
2. Book a room for a range of nights; never twice for the same night.
3. Hold rooms for 10 minutes during payment, then confirm or release.
4. Show the traveler and the hotel the booking.

**Non-functional requirements**

- **Scale:** 30,000 reads/s and 500 writes/s *(from the question)*.
- **Latency:** p99 of 200 ms or less *(from the question)*, wherever the traveler is.
- **Availability:** at least 99.99% *(from the question)*: about 52 minutes of downtime a year, so a regional outage can't take the site down.
- **Consistency:** availability searches may be a few seconds stale; the booking itself must be exact *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Per region | 30,000 ÷ 2 searches, 500 ÷ 2 bookings | 15,000 + 250 req/s | Each region serves its half. |
| App servers per region | 15,250 ÷ 20,000 | ≈ 76% | Twenty per region. During a regional failover one region carries everything: it needs about 40, so autoscaling must allow it. |
| Availability cache per region | 15,250 ÷ (2 × 50,000) | ≈ 15% | 90% of searches answered here. |
| Database reads per region | 15,000 × (1 − 0.9) | 1,500/s | |
| US database | 1,500 ÷ 9,000 + 250 ÷ 1,000 | 17% + 25% ≈ 42% | Primary + 2 replicas. |
| EU database | 1,500 ÷ 9,000 + (250 + 250 replicated) ÷ 1,000 | 17% + 50% ≈ 67% | Also applies the US writes. |
| Room-nights booked per day | 500 × 86,400 × 2 nights | ≈ 86 million rows/day | Old nights are archived. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Search, average | LB 2 + app 20 + cache 1 + 10% × 10 | 24 ms |
| Search, p99 (a miss) | 2 + 20 + 1 + 10 | 33 ms, under 200 ms |
| Book a hotel in your own region | 2 + 20 + 1 + 10 | 33 ms |
| Book a hotel homed in the other region | + about 80 ms ocean round trip | ≈ 113 ms, still under 200 ms |
| Availability (canvas) | two complete regions | above 99.99% |

**What this tells us:** searches dominate (60 to 1), so they are served locally from caches. Bookings are few but must be exact, so each one goes to exactly one database: the hotel's home region. Crossing the ocean for some bookings (about 113 ms) still fits the target.

## 4. Identify the main flows

1. **Search.** DNS sends the traveler to the nearest region; the app reads cached availability for the city and dates (90% hits), falling back to the regional database replica.
2. **Book.** The app sends the booking to the hotel's home region; there, one transaction inserts a hold for each (room, night); if any insert fails, the whole booking fails and the traveler picks another room.
3. **Pay and confirm.** Payment runs; on success the hold becomes confirmed; on failure or after 10 minutes it is released.
4. **Regional outage.** DNS moves everyone to the healthy region, which promotes its replica of the failed region's hotels.

**Edge cases**

- **Two travelers click the same room at once:** both inserts reach the same home database; the unique key lets exactly one win; the other sees "just booked, here are similar rooms".
- **Search showed a room that is now taken:** expected with cached search; the booking re-checks and fails cleanly.
- **Payment succeeds but confirmation times out:** the booking id is the idempotency key; the retry confirms the same booking.
- **Hold expires during payment:** payment is refused or refunded; the traveler is told the room was released.
- **Regional failover mid-booking:** a booking in flight may fail; the traveler retries with the same idempotency key.

## 5. Define APIs or system interfaces

```
GET  /search?city=lisbon&checkIn=2027-03-10&checkOut=2027-03-12&guests=2
200 { hotels: [ { hotelId, name, rooms: [ { roomType, price, available: true } ] } ], asOf: "…" }

POST /bookings
Idempotency-Key: 6f1c…
{ hotelId, roomId, checkIn, checkOut, guest }
201 { bookingId, status: "held", holdExpiresAt }
409 { error: "room_unavailable", alternatives: [...] }

POST /bookings/{id}/confirm     { paymentToken }  → 200 { status: "confirmed" }
```

`asOf` tells the page how fresh the search is. The booking API is the only place that decides.

## 6. Define the data model

**In each hotel's home-region database (SQL):**

```
hotels(hotel_id PK, home_region, city, …)
rooms(room_id PK, hotel_id, room_type, …)
room_nights(room_id, night, booking_id, status,     -- status: held | confirmed
            PRIMARY KEY (room_id, night))            -- one booking per room per night
bookings(booking_id PK, hotel_id, guest_id, check_in, check_out, status, hold_expires_at, idempotency_key UNIQUE)
```

**Availability cache (per region):** `avail:{city}:{date}` → free room types and prices per hotel, short expiry, refreshed when bookings change.

**Access patterns**

- Search: cache `avail:{city}:{date}` for each night; on a miss, the regional replica's free `room_nights`.
- Book: one transaction on the home primary: insert one `room_nights` row per night plus the `bookings` row; a duplicate key means the room is taken.
- Release: a job finds `held` bookings past `hold_expires_at` and deletes their `room_nights` rows.
- Replication: each region's primary streams its hotels' changes to the other region.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **DNS (health-checked):** sends each traveler to the nearest healthy region.
- **Load balancer and app servers × 20 in each region:** search locally; forward each booking to the hotel's home region.
- **Availability cache (2 nodes per region):** cached search results, 90% hits.
- **Bookings database in each region (primary + 2 replicas, failover):** the primary for that region's hotels, with the unique (room, night) key; replicas serve searches.
- **Cross-region replication:** gives each region a copy of the other's hotels, for searches and for taking over in a regional outage.

**Booking flow**

1. The app finds the hotel's home region.
2. On that region's primary, one transaction inserts the `room_nights` rows and the booking as `held`.
3. If every insert succeeds, the room is the traveler's; if any fails, the transaction rolls back and returns `409`.
4. After payment, the booking becomes `confirmed`; the change updates the caches and replicates to the other region.

## 8. Deep-dive into the hardest parts

**Why a home region per hotel.** If both regions accepted bookings for the same hotel, two people could book the same room in different regions within the replication delay, and both would succeed locally. Making each hotel's bookings go to one database (its home region) means one unique key decides every room-night. The cost is that a traveler in Europe booking a US hotel waits for an ocean round trip (about 80 ms), which the 200 ms budget allows.

**Search is allowed to be stale; booking is not.** Searches are 98% of traffic, so they read caches and replicas that may be seconds behind. That is fine because the booking transaction re-checks with the unique key. The worst case is a traveler seeing a room that was just taken and being offered an alternative, which is far better than overbooking.

**Surviving a regional outage.** Each region has a full copy of the other's hotels (replicated asynchronously, seconds behind). If us-east fails, DNS sends everyone to eu-west, which promotes its replica of the US hotels and takes their bookings. The last few seconds of US bookings may be lost (the replication lag), so they are reconciled with the payment provider afterwards. The surviving region must be able to grow to carry all traffic (about 40 app servers).

**Alternative considered:** one global primary database for all bookings. It is the simplest way to avoid double bookings, but every booking from the far region pays the ocean round trip, and losing that one region stops all bookings worldwide, which can't meet 99.99%.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Home region per hotel:** no double bookings and no write conflicts, but cross-region bookings are slower and failover needs promotion.
- **Cached search:** fast and cheap, but occasionally shows a room that is already gone.
- **Asynchronous replication between regions:** fast writes, but a regional disaster can lose a few seconds of bookings.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| A region fails | Seconds to minutes of errors for its travelers | DNS moves traffic; promote the replica of its hotels; reconcile recent bookings. |
| Database primary fails | Bookings for that region's hotels pause about 30 s | In-region failover. |
| Cache node fails | Slightly slower searches | The second node; the database has room. |
| Replication link down | Searches in the other region get staler | Lag alerts; bookings still go to home primaries. |

**Availability:** two complete regions, each with redundant app servers, a two-node cache and a database with failover, give **above 99.99%** on the canvas. Each region must have room for all traffic during a failover, and failover must be rehearsed for the number to hold.

**Security, privacy and abuse protections**

- **Payment details go only to the payment provider** (tokens), never stored.
- **Bot protection and rate limits** on search and holds, so scrapers or scalpers can't hold every room.
- **Guest data replicated to another region** must be allowed by privacy law; EU-only data can stay in eu-west (see the data residency exercise).

## 10. Cover operations and validate the design

**What to watch**

- Booking success and `409` rates; holds expiring without payment.
- Search p99 per region and cache hit rate.
- Cross-region replication lag (the possible data loss in a regional outage).
- Headroom in each region for a full failover; failover drill results.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| No double booking | One home primary per hotel; unique (room_id, night). |
| Fast search everywhere | Regional caches (90% hits) and replicas: 33 ms p99. |
| Bookings within 200 ms | 33 ms locally, about 113 ms across the ocean. |
| 30,000 searches/s, 500 bookings/s | App 76% per region, cache 15%, databases 42% and 67%. |
| 99.99% | Two complete regions; above 99.99% on the canvas. |

**Summary:** serve searches from caches in the nearest region, send every booking to its hotel's home database where a unique (room, night) key makes double booking impossible, and keep a replica of every hotel in the other region so either region can carry the whole site.

**Next improvement:** autoscaling sized for a full regional failover, and a third region so a failover never leaves a single region carrying everything.

**Limitations:** cross-region bookings are slower; a regional disaster can lose a few seconds of bookings that must be reconciled.

**If requirements grow:** more regions with hotels homed in each, a search index for rich filters (price, amenities, map), and overbooking rules per hotel.
