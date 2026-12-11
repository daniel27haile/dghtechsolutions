/** Diagrams for the System Design path. See figure-kit.ts for the building blocks. */
import { Figure, arr, box, chip, cols, flow, note, panel, steps, table, title } from './figure-kit';

export const DESIGN_FIGURES: Record<string, Figure> = {
  'sd-request-path': {
    label: 'A web request: the browser looks up the address with DNS, sends an HTTP request to a load balancer, which passes it to one app server; the app server reads from the database and sends back a response.',
    caption: '**One request, start to finish.** DNS turns the name into an address, the load balancer picks a healthy server, the server runs your code and asks the database, and the response travels back the same way. Every arrow adds time; every box can fail.',
    html: `${flow([box('Browser', 'GET /notes/42'), arr('DNS lookup'), box('Load balancer', 'picks a server', 'navy'), arr(), box('App server', 'runs your code'), arr('SQL query'), box('Database', 'returns the row', 'green')])}
${steps([['1', 'DNS: notes.example.com → 203.0.113.7'], ['2', 'HTTP request: method, path, headers, body'], ['3', 'Server: check the session, run the code, query the data'], ['4', 'HTTP response: status code (200, 404, 500…), headers, body (JSON or HTML)']])}`,
  },

  'sd-latency-throughput': {
    label: 'Latency is how long one request takes, in milliseconds. Throughput is how many requests finish per second. A system can have low latency and low throughput, or the other way round.',
    caption: '**Latency vs throughput.** Latency is the time for *one* trip; throughput is how many trips finish per second. Adding servers raises throughput but doesn\'t make one request faster; a cache makes requests faster *and* takes load off the database.',
    html: cols([
      panel(`${title('Latency: time per request')}${flow([box('request', '', 'grey'), arr('120 ms'), box('response', '', 'green')])}${note('Measured as p50 (typical) and p99 (the slowest 1 in 100).')}`),
      panel(`${title('Throughput: requests per second')}<div class="fx-row">${chip('req', 'blue')}${chip('req', 'blue')}${chip('req', 'blue')}${chip('req', 'blue')}${chip('…', 'grey')}</div>${note('2,000 requests/s finish. One server handles 1,000/s, so this needs two.')}`),
    ]),
  },

  'sd-vertical-horizontal': {
    label: 'Vertical scaling makes one server bigger. Horizontal scaling adds more identical servers behind a load balancer.',
    caption: '**Scaling up vs out.** A bigger machine is simple but has a ceiling and is still one machine that can fail. More machines behind a load balancer grow further and survive one failure, but only if the servers are **stateless** (no user data kept in one server\'s memory).',
    html: cols([
      panel(`${title('Vertical: a bigger server')}${flow([box('Server', '4 CPUs', 'grey'), arr('upgrade'), box('Server', '32 CPUs', 'blue')])}${note('Limit: the biggest machine you can buy. Still one point of failure.')}`),
      panel(`${title('Horizontal: more servers')}${flow([box('Load balancer', '', 'navy'), arr(), `<div class="fx-chain fx-chain--tight">${box('Server 1')}${box('Server 2')}${box('Server 3')}</div>`])}${note('Grows by adding copies. One can fail and the rest carry on.')}`),
    ]),
  },

  'sd-sql-vs-kv': {
    label: 'A relational database stores rows in tables with relationships and supports joins and transactions. A key-value store looks up a value by its key, very fast, and spreads keys across many machines.',
    caption: '**Relational vs key-value.** Pick relational when data has relationships and rules (orders and their items, bookings that must not clash). Pick key-value when you always fetch by one key and need huge scale (sessions, carts, profiles by user ID).',
    html: cols([
      panel(`${title('Relational (SQL)')}${table(['order_id', 'customer_id', 'total'], [['10', '1', '30.00'], ['11', '2', '15.50']])}${note('Joins, constraints, transactions. One primary takes writes.')}`),
      panel(`${title('Key-value / NoSQL')}${table(['key', 'value'], [['cart:ada', '{ items: [3, 7] }'], ['session:9f2', '{ user: 1 }']])}${note('Fetch by key in ~5 ms. Spreads across many nodes by key.')}`),
    ]),
  },

  'sd-index': {
    label: 'Without an index the database reads every row to find matches. With an index it jumps straight to the matching rows, like a book index, but every write must also update the index.',
    caption: '**An index** is a sorted lookup structure on one or more columns. Reads that filter or sort by those columns go from scanning everything to a few steps. The cost: extra storage, and every insert or update also updates the index.',
    html: cols([
      panel(`${title('No index: scan every row')}<div class="fx-chain fx-chain--tight">${chip('row 1 ✕', 'grey')}${chip('row 2 ✕', 'grey')}${chip('row 3 ✕', 'grey')}${chip('… 1,000,000 rows', 'grey')}${chip('row 734,201 ✓', 'green')}</div>`),
      panel(`${title('Index on user_id')}${flow([box('index', 'user_id = 42', 'amber'), arr('jump'), box('3 matching rows', '', 'green')])}${note('Fast reads; slightly slower writes.')}`),
    ]),
  },

  'sd-cache-aside': {
    label: 'Cache-aside: on a read, the app asks the cache first; on a miss it reads the database and stores the result in the cache. On an update it writes the database and deletes the cached copy.',
    caption: '**Cache-aside.** Reads check the cache first and fill it on a miss. Updates write the database, then **delete** the cached key so the next read fetches fresh data. A TTL (expiry) bounds how stale anything can get if a delete is missed.',
    html: cols([
      panel(`${title('Read')}${steps([['1', 'GET product:7 from the cache'], ['2', 'Hit → return it (1 ms)'], ['3', 'Miss → read the database (10 ms)'], ['4', 'Store it in the cache with a TTL']])}`),
      panel(`${title('Update')}${steps([['1', 'UPDATE the row in the database'], ['2', 'DELETE product:7 from the cache'], ['3', 'Next read misses and refills with fresh data']])}${note('Stale data risk: a reader can refill the old value just before the delete. Short TTLs limit the damage.')}`),
    ]),
  },

  'sd-availability-math': {
    label: 'Blocks in a row multiply: 99.9% times 99.9% is about 99.8%. Copies side by side combine: two 99.5% servers give 99.9975%, because both must fail at once.',
    caption: '**Availability maths.** In **series**, every block must work, so availabilities multiply and the total is always lower than the weakest link. In **parallel**, only one copy must work: 1 − (1 − a)ⁿ. That\'s why removing single points of failure matters more than buying better hardware.',
    html: cols([
      panel(`${title('In series: multiply')}${flow([box('LB', '99.99%', 'navy'), arr('×'), box('App', '99.5%'), arr('×'), box('DB', '99.9%', 'green')])}${note('= 99.39%: about 53 hours down a year.')}`),
      panel(`${title('In parallel: 1 − (1 − a)ⁿ')}${flow([box('LB', '', 'navy'), arr(), `<div class="fx-chain fx-chain--tight">${box('App', '99.5%')}${box('App', '99.5%')}</div>`])}${note('Both down at once: 0.5% × 0.5% = 0.0025%, so 99.9975%.')}`),
    ]),
  },

  'sd-uptime-table': {
    label: 'Downtime per year for each availability target: 99% is about 3.65 days, 99.9% about 8.8 hours, 99.95% about 4.4 hours, 99.99% about 53 minutes, 99.999% about 5 minutes.',
    caption: '**What the nines mean.** Each extra nine cuts allowed downtime by ten. The downtime you\'re allowed is your **error budget**: spend it on deployments and experiments, and slow down when it runs out.',
    html: table(['Availability', 'Down per year', 'Down per month'], [
      ['99%', '3.65 days', '7.3 hours'], ['99.9%', '8.8 hours', '44 minutes'], ['99.95%', '4.4 hours', '22 minutes'],
      ['!amber 99.99%', '53 minutes', '4.4 minutes'], ['99.999%', '5.3 minutes', '26 seconds'],
    ]),
  },

  'sd-queue': {
    label: 'The app server puts a job on a queue and answers the user straight away; workers take jobs from the queue and do the slow work, such as sending an email, in the background.',
    caption: '**A queue decouples slow work.** The user waits only for the enqueue (a few ms). Workers drain the queue at their own pace; if they fall behind, jobs wait instead of failing. Rule of thumb: workers × jobs per worker per second must be more than jobs arriving per second, or the backlog grows forever.',
    html: `${flow([box('App server', 'saves the user', 'blue'), arr('enqueue: 5 ms'), box('Queue', 'jobs wait here', 'amber'), arr('take'), `<div class="fx-chain fx-chain--tight">${box('Worker', '', 'green')}${box('Worker', '', 'green')}</div>`, arr('2 s'), box('Email provider', '', 'grey')])}
<div class="fx-row fx-row--out">${chip('user waits ~30 ms, not 2 s', 'green')}${chip('workers: 4 × 50 jobs/s = 200/s', 'blue')}</div>`,
  },

  'sd-replication-lag': {
    label: 'Writes go to the primary database, which copies them to replicas a moment later. A read from a replica straight after a write can return the old value.',
    caption: '**Replication lag.** Asynchronous replicas are a little behind the primary. If a user saves a change and the next page reads from a replica, they may see the old value. Fixes: read your own recent writes from the primary, use synchronous replication (slower writes), or show the saved value from the write response.',
    html: `${flow([box('Write: name = "Ada L."', '', 'blue'), arr(), box('Primary', 'has the new value', 'green'), arr('copies ~100 ms later'), box('Replica', 'still "Ada"', 'amber')])}
<div class="fx-row fx-row--out">${chip('read from replica → old value', 'amber')}${chip('read from primary → new value', 'green')}</div>`,
  },

  'sd-retries-breaker': {
    label: 'A timeout stops waiting on a slow call. Retries with exponential backoff and jitter try again, spaced out. A circuit breaker stops calling a failing service for a while and uses a fallback instead.',
    caption: '**Protecting yourself from a slow or failing dependency.** Always set a **timeout**. **Retry** only safe (idempotent) calls, a few times, with **backoff and jitter** so retries don\'t arrive together. A **circuit breaker** opens after repeated failures: calls fail fast to a **fallback** instead of piling up, then a trial call checks whether the service is back.',
    html: cols([
      panel(`${title('Timeout + retries')}${steps([['try 1', 'times out at 300 ms'], ['wait', '100 ms ± jitter'], ['try 2', 'times out'], ['wait', '200 ms ± jitter'], ['try 3', 'succeeds']])}`),
      panel(`${title('Circuit breaker')}${flow([box('Closed', 'calls go through', 'green'), arr('too many failures'), box('Open', 'fail fast → fallback', 'red'), arr('after 30 s'), box('Half-open', 'one trial call', 'amber')])}`),
    ]),
  },

  'sd-idempotency': {
    label: 'The client sends a payment request with an idempotency key. The network drops the reply and the client retries with the same key. The server sees the key was already processed and returns the first result without charging again.',
    caption: '**Idempotency keys.** Networks lose replies, so clients retry, and queues deliver some messages twice. If each request carries a unique key and the server stores the result per key (a unique constraint makes this safe), a repeat has no extra effect: the customer is charged once.',
    html: steps([
      ['1', 'POST /payments  Idempotency-Key: 7f3a…  → charge $20, store result under 7f3a'],
      ['2', 'The reply is lost on the way back'],
      ['3', 'Client retries: same request, same key 7f3a'],
      ['4', 'Server finds 7f3a → returns the stored result. No second charge.'],
    ]),
  },

  'sd-feed-fanout': {
    label: 'Fan-out on write: when someone posts, workers copy the post into every follower\'s precomputed feed, so reading a feed is one fast lookup. Fan-out on read: the feed is assembled when it\'s requested, by fetching recent posts from everyone the user follows.',
    caption: '**Building a feed.** *On write* makes reads cheap (one lookup) but a celebrity with millions of followers creates millions of writes per post. *On read* makes posting cheap but every feed view does many lookups. Large systems mix them: fan out for most users, merge celebrity posts at read time.',
    html: cols([
      panel(`${title('Fan-out on write')}${flow([box('New post', '', 'blue'), arr(), box('Workers', '', 'green'), arr('copy to each follower'), box('Feeds (cache)', 'ready to read', 'amber')])}`),
      panel(`${title('Fan-out on read')}${flow([box('Open feed', '', 'blue'), arr(), box('App', 'fetch 300 followees', 'grey'), arr('merge + sort'), box('Feed', 'built now', 'amber')])}`),
    ]),
  },

  'sd-partitioning': {
    label: 'Keys are hashed onto a ring of nodes. Each key belongs to the next node clockwise and is copied to the following nodes. Adding a node moves only the keys between it and its neighbour.',
    caption: '**Partitioning with consistent hashing.** hash(key) picks a position on a ring; the key lives on the next node clockwise and is **replicated** to the next N − 1 nodes. Adding or removing a node only moves the keys next to it, not everything. The partition key matters: a key that\'s much busier than the rest (a **hot key**) overloads its nodes.',
    html: `${flow([box('hash("user:42")', '→ position 117', 'grey'), arr('next node clockwise'), box('Node B', 'primary copy', 'blue'), arr('replicate'), box('Node C', 'copy 2', 'green'), arr(), box('Node D', 'copy 3', 'green')])}
${note('Ring: A (0) · B (120) · C (240) · D (300). Adding node E at 180 moves only keys 121–180 from C to E.')}`,
  },

  'sd-cap': {
    label: 'During a network partition, two parts of a system can\'t talk. Each must either refuse requests to stay consistent, or keep serving and accept that the two sides may disagree until the partition heals.',
    caption: '**Partitions force a choice.** When the network splits, a system can stay **consistent** (refuse or delay requests that might conflict) or stay **available** (answer anyway and reconcile later). Bank balances usually choose consistency; shopping carts and likes usually choose availability.',
    html: cols([
      panel(`${title('Choose consistency')}${flow([box('Region A', '', 'blue'), arr('✕ link down'), box('Region B', 'rejects writes', 'red')])}${note('No conflicting data, but some users get errors.')}`),
      panel(`${title('Choose availability')}${flow([box('Region A', 'accepts writes', 'blue'), arr('✕ link down'), box('Region B', 'accepts writes', 'green')])}${note('Everyone is served; conflicts are merged when the link returns.')}`),
    ]),
  },

  'sd-saga': {
    label: 'A saga runs a workflow as steps across services. If a later step fails, earlier steps are undone by compensating actions: release the inventory, refund the payment.',
    caption: '**Sagas.** There\'s no single transaction across services, so each step commits on its own and the workflow records its state. If a step fails, the saga runs **compensations** for the steps already done, in reverse. Every step and compensation must be safe to retry.',
    html: `${flow([box('1. Create order', 'pending', 'blue'), arr(), box('2. Reserve stock', '', 'blue'), arr(), box('3. Charge card', 'fails ✕', 'red')])}
${flow([box('undo 2: release stock', '', 'amber'), arr(), box('undo 1: cancel order', '', 'amber'), arr(), box('Tell the customer', '', 'grey')])}`,
  },

  'sd-multi-region': {
    label: 'Two regions each run load balancers, app servers and a database copy. DNS sends users to the nearest healthy region. The databases replicate across regions.',
    caption: '**Multi-region.** Each region can serve users on its own. DNS or a global load balancer routes users to the nearest healthy region and moves them if a region fails. The hard part is data: cross-region replication adds lag, and two regions accepting writes to the same record can conflict.',
    html: `${flow([box('Users', '', 'grey'), arr('DNS: nearest healthy'), `<div class="fx-chain fx-chain--tight">${box('US East: LB → App → DB', '', 'blue')}${box('EU West: LB → App → DB', '', 'green')}</div>`])}
${note('DB US East ⇄ DB EU West: replicated, ~80 ms apart.')}`,
  },

  'sd-outbox': {
    label: 'Transactional outbox: the service writes the business change and an outbox row in one database transaction. A relay publishes outbox rows to the queue, so an event is never lost and never sent for a change that didn\'t happen.',
    caption: '**The outbox pattern.** Writing to the database *and* publishing to a queue are two systems: one can succeed while the other fails. Instead, write the change and an "event to send" row in **one transaction**; a relay publishes those rows. Consumers may still see an event twice, so they deduplicate by event ID.',
    html: flow([box('One transaction', 'UPDATE orders + INSERT outbox', 'blue'), arr(), box('Relay', 'reads new outbox rows', 'amber'), arr('publish'), box('Queue', '', 'grey'), arr('at least once'), box('Consumer', 'dedupes by event ID', 'green')]),
  },
};
