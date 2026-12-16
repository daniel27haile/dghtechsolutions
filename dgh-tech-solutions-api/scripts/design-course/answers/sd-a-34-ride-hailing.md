# Matching riders with nearby drivers: model answer

## 1. Clarify the problem and scope

**What we are designing:** the core of a ride-hailing app: drivers stream their locations, and when a rider requests a ride we find the nearest available drivers and offer the ride to one of them. Today locations are written to SQL and searched with a distance query, which can't keep up.

**Users and main use cases**

- An online driver's phone sends its location every 4 seconds.
- A rider requests a ride; the system finds nearby available drivers and offers the ride to one.
- The rider sees the matched driver approaching.

**Facts from the question:** 200,000 online drivers sending a location every 4 seconds (50,000 updates a second), 5,000 ride requests a second, p99 of 200 ms, 99.95% availability.

**Assumptions**

- "Nearby" means within about 2 km in a city *(assumption)*.
- A driver has 10 seconds to accept an offer before it goes to the next driver *(assumption)*.
- Trips are stored permanently; locations are only needed while fresh *(assumption)*.

**Out of scope:** pricing and surge, routing and ETAs (an external maps service), payments, ratings.

## 2. Define requirements

**Functional requirements**

1. Accept location updates from online drivers.
2. Find available drivers within about 2 km of a rider, nearest first.
3. Offer the ride to one driver at a time; a driver can never be matched to two riders.
4. Save every trip.

**Non-functional requirements**

- **Scale:** 50,000 location updates/s and 5,000 ride requests/s *(from the question)*.
- **Latency:** p99 of 200 ms or less for a match lookup *(from the question)*.
- **Freshness:** a driver's position is at most a few seconds old *(assumption)*.
- **Availability:** at least 99.95% *(from the question)*, with no single point of failure.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Location updates | 200,000 drivers ÷ 4 s | 50,000/s | Ten times the ride requests. |
| SQL today | 50,000 writes ÷ 1,000 per primary | 5,000% | Locations can't live in a database. |
| Realtime gateway | 50,000 ÷ (14 × 5,000) | ≈ 71% | Holds the drivers' connections. |
| App servers | (50,000 + 5,000) ÷ 70,000 | ≈ 79% | 70 instances. |
| Geo index (cache) | 55,000 ÷ (2 × 50,000) | 55% | Two nodes; split by city as it grows. |
| Location memory | 200,000 drivers × ~100 B | ≈ 20 MB | Tiny: it is all in memory. |
| Trip records | 5,000/s through a queue | 2 partitions at 50% | |
| Trip writers | 5,000 ÷ (32 × 200) | ≈ 78% | Batched inserts. |
| Trips database | 5,000 ÷ (8 shards × 1,000) | 62.5% | Sharded by city. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Location update | realtime gateway 5 + app 20 + geo index 1 | 26 ms |
| Ride request (find drivers, record the trip) | LB 2 + app 20 + geo index 1 + enqueue 5 | 28 ms, under 200 ms |
| Availability (canvas) | 14 gateway instances, 70 app servers, two cache nodes, a queue, a sharded database with failover | requests ≈ 99.98%, locations ≈ 99.9999% |

**What this tells us:** the heavy traffic is location updates, and they are small, frequent and disposable: each one replaces the last within 4 seconds. They belong in memory, never in a database. The durable data (trips) is ten times smaller and goes to a database in the background.

## 4. Identify the main flows

1. **Location update.** The driver app sends `{lat, lng}` over its open connection; the app stores the driver under the geohash cell for that position (moving it if the cell changed).
2. **Ride request.** The app computes the rider's cell, reads drivers in that cell and its 8 neighbors, keeps the available ones, sorts by distance, and offers the ride to the nearest.
3. **Offer and accept.** The offer atomically claims the driver for 10 seconds; if they accept, the trip starts and a trip event is queued; if not, the claim expires and the next driver gets the offer.
4. **Trip saved.** A worker writes the trip to the database shard for the city.

**Edge cases**

- **Two riders want the same driver:** the claim is an atomic "set if not set, expire in 10 s": only one rider gets the offer.
- **Driver goes offline without saying so:** locations expire after 30 seconds without updates.
- **No drivers within 2 km:** widen the search ring by ring, up to a limit, then say "no cars available".
- **City borders and the dateline:** neighboring cells are computed properly; cells are small enough that a 2 km search needs only the 3 × 3 block.
- **Rider cancels during the offer:** the claim is released at once.

## 5. Define APIs or system interfaces

**Driver connection (WebSocket):**

```
→ { "type": "location", "lat": 38.7223, "lng": -9.1393, "ts": 1765461802 }
← { "type": "offer", "tripId": "t-501", "pickup": {...}, "expiresIn": 10 }
→ { "type": "accept", "tripId": "t-501" }
```

**Rider API:**

```
POST /rides     { pickup: {lat, lng}, dropoff: {lat, lng} }
202 { tripId: "t-501", status: "searching" }

GET  /rides/t-501  → { status: "driver_assigned", driver: {...}, driverLocation: {...} }
```

The rider app is updated by push (or a poll every few seconds) as the status changes.

## 6. Define the data model

**Geo index (in memory, per city):**

```
cell:{geohash6}       → set of driverIds in that cell (about 1 km × 0.6 km)
driver:{id}           → { lat, lng, cell, status: available | on_trip, updatedAt }   TTL 30 s
claim:{driverId}      → tripId                                                         TTL 10 s
```

**Trips (SQL, sharded by `city_id`):**

```
trips(trip_id PK, city_id, rider_id, driver_id, pickup, dropoff, status, requested_at, started_at, ended_at)
```

**Access patterns**

- Location update: overwrite `driver:{id}`; if the cell changed, move the id between `cell:` sets.
- Find drivers: read `cell:` for the rider's cell and its 8 neighbors, then `driver:{id}` for each; filter available and sort by distance.
- Claim: `SET claim:{driverId} tripId NX EX 10` (only one rider can hold it).
- Trip saved: insert into the city's shard (through the queue).

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Realtime gateway × 14:** keeps 200,000 drivers' connections open and carries their location updates and ride offers.
- **Load balancer:** spreads riders' requests over the app servers.
- **Location and matching service (70 app servers):** updates the geo index and finds and claims drivers for each ride.
- **Geo index (cache, 2 nodes):** current driver positions grouped by geohash cell, plus the short-lived claims.
- **Trip events queue and trip writers × 32:** save trips without slowing the match.
- **Trips database (8 shards by city, replica + failover):** the permanent trip records.

**Matching flow**

1. The rider requests a ride; the app finds the rider's cell and its neighbors.
2. It reads the drivers in those 9 cells from the geo index, keeps the available ones, and sorts by distance.
3. It claims the nearest driver atomically and sends the offer over the gateway, about 28 ms.
4. On accept, it enqueues the trip; a worker saves it to the city's shard.

## 8. Deep-dive into the hardest parts

**Turning "nearby" into lookups.** A distance query over every driver doesn't scale. A **geohash** turns a latitude and longitude into a short string; nearby points share a prefix, and a 6-character geohash is a cell of about 1 km by 0.6 km. Each driver is filed under their cell, so "drivers within 2 km" becomes "read 9 small sets" (the rider's cell and its neighbors), then compute exact distances for those few dozen drivers. Quadtrees or hexagonal grids (H3) work the same way with different cell shapes.

**Never matching a driver twice.** Many requests run at once on 70 servers. The claim is one atomic operation in the shared index: "set `claim:{driver}` only if it doesn't exist, expire in 10 seconds". The first request wins; the others move on to the next driver. The expiry makes sure a crashed server or an ignored offer can't lock a driver forever.

**Scaling by city.** Riders and drivers only meet within a city, so the geo index and the trips database both split naturally by city: each city's cells live together, and a very busy city can get its own nodes. Nothing ever needs to search across cities.

**Alternative considered:** storing locations in a database with a spatial index (PostGIS). It answers "within 2 km" well, but 50,000 updates a second is fifty times one primary's write capacity, and each location is overwritten 4 seconds later, so durability is wasted on it.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **In-memory locations:** fast and cheap, but lost on a crash (they come back within 4 seconds as drivers keep sending).
- **Trips through a queue:** fast matches, but a trip record lands in the database a moment later.
- **Geohash cells:** simple and fast; edge effects need the neighbor cells, and cell size is a tuning choice.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Geo index node down | A few seconds of missing drivers | The second node; positions refill from the next updates. |
| Gateway instance down | Its drivers reconnect | Other instances; the app reconnects automatically. |
| Trip writers behind | Nothing for riders | Queue buffers; add workers. |
| Trips shard primary down | Trip saving pauses about 30 s | Failover; events wait in the queue. |

**Availability:** 14 gateway instances, 70 app servers, a two-node geo index, a queue and a sharded database with failover give about **99.98% for ride requests** and **99.9999% for location updates** on the canvas, above the 99.95% target, with no single point of failure.

**Security, privacy and abuse protections**

- **Locations are personal data:** kept only while fresh, never logged in full; riders see a driver's location only during their trip.
- **Driver identity checked on connect;** location jumps that are physically impossible are flagged (GPS spoofing).
- **Rate limits** on ride requests and cancellations.

## 10. Cover operations and validate the design

**What to watch**

- Time to match (request → driver accepted) and match rate per city.
- Location update lag (age of the newest position per driver).
- Geo index load per node and per city.
- Offer acceptance rate and claims expiring; trip queue age.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| 50,000 location updates/s | Realtime gateway → app → in-memory geo index (55%). |
| Nearby drivers fast | Geohash cells: 9 small lookups. |
| A driver matched once | Atomic claim with a 10 s expiry. |
| Trips saved | Queue → workers → database sharded by city (62.5%). |
| p99 ≤ 200 ms | Canvas estimate: 28 ms per request. |
| 99.95% | About 99.98% on the canvas; no single point of failure. |

**Summary:** keep driver locations in an in-memory geo index grouped by geohash cell, find drivers by reading the nearby cells, claim a driver atomically with an expiry, and save trips through a queue to a database sharded by city.

**Next improvement:** split the geo index by city so each city scales on its own, and batch matching (consider several riders and drivers together) in busy areas.

**Limitations:** positions are only as fresh as the last update (up to 4 seconds); a 2 km radius ignores roads and traffic.

**If requirements grow:** ETAs from a routing service instead of straight-line distance, surge pricing per cell, and multi-region deployment per country.
