/**
 * System Design, Medium level: 25 questions in three parts: data, performance and APIs (1–10),
 * queues, events and workflows (11–20), reliability and trade-offs (21–25).
 */
import { D, DesignExercise, E, N, question, tNeed, tQueue, test } from './build';

type P = Record<string, number | string | boolean>;
const C = N('c', 'client');
const LB = N('lb', 'loadBalancer');
const app = (instances = 2, props: P = {}) => N('app', 'appServer', { instances, ...props });
const db = (props?: P, label?: string) => N('db', 'sqlDatabase', props, label);
const HA = { replicas: 1, failover: true };
const web = ['c>lb', 'lb>app', 'app>db'];
const q = (s: Parameters<typeof question>[1]) => question('Intermediate', s);

/** Test: the edge(s) from blocks of type a to type b have these settings. */
const edgeHas = (a: string, b: string, cond: string, msg: string) =>
  `var es = edgesBetween('${a}', '${b}'); assert(es.length, ${JSON.stringify(`Connect ${a} → ${b}.`)}); assert(es.every(function (e) { var p = e.props; return ${cond}; }), ${JSON.stringify(msg)});`;

export const mediumQuestions: DesignExercise[] = [
  // ── Data, performance and APIs ─────────────────────────────────────────
  q({
    n: 1, slug: 'url-shortener-analytics', topic: 'performance', title: 'URL shortener: aliases, expiry and click analytics',
    summary: 'Count every click without slowing the redirect: analytics goes through a queue.',
    scenario: 'The URL shortener now supports custom aliases, expiry dates and click analytics. Today every redirect writes a click row to the analytics store before redirecting, and redirects have become slow.',
    requirements: { readRps: 20000, writeRps: 50, p99Ms: 50 },
    task: [
      'Keep the redirect path to **cache → database lookup** only.',
      'Send one **click event per redirect** to a **queue** (set the App server → Queue connection to carry **Reads**: one message per redirect).',
      'Workers write click counts to a **NoSQL store**. Size the queue partitions, workers and store for 20,000 events/s.',
    ],
    think: ['What must the redirect path read, and what can wait?', 'How do expiry and custom aliases change the links table and the lookup?'],
    answer: [
      'Redirect path: code → long_url (+ expires_at) from the cache, falling back to the database. Nothing else.',
      'links(code UNIQUE, long_url, owner_id, expires_at, is_custom). Custom aliases share the code namespace (the unique constraint stops clashes); expired links return 410 Gone.',
      'Each redirect publishes {code, time, referrer, country} to a queue; workers batch-increment counters per code per hour in a NoSQL store.',
      'Analytics can lag by seconds; redirects can\'t. If the queue is down, drop or buffer events rather than fail redirects.',
    ],
    starter: D([C, LB, app(26), N('cache', 'cache', { hitRate: 0.95 }), db({ uniqueKeys: 'code' }), N('stats', 'nosqlStore', { nodes: 8 }, 'Click analytics')],
      [...web, 'app>cache', E('app>stats', { traffic: 'reads' })]),
    solution: D([C, LB, app(26), N('cache', 'cache', { hitRate: 0.95 }), db({ uniqueKeys: 'code' }), N('q', 'queue', { partitions: 5 }), N('w', 'worker', { instances: 25, jobRate: 1000 }), N('stats', 'nosqlStore', { nodes: 8 }, 'Click analytics')],
      [...web, 'app>cache', E('app>q', { traffic: 'reads' }), 'q>w', 'w>stats']),
    tests: [
      test('Redirects don\'t wait for analytics writes', "assert(!reaches('appServer', 'nosqlStore', { sync: true }), 'The App server still writes clicks to the analytics store during the redirect. Send click events to a queue instead.');"),
      test('Every redirect publishes a click event', "var es = edgesBetween('appServer', 'queue'); assert(es.length, 'Connect the App server to a Queue.'); assert(es.some(function (e) { return e.flow.reads > 0; }), 'Set the App server → Queue connection to carry Reads, so each redirect sends one click event.');"),
      tQueue,
      test('Workers store the counts', "assert(reaches('queue', 'nosqlStore'), 'Connect Queue → Worker → NoSQL store.');"),
    ],
    hints: ['A queue partition handles 5,000 messages/s: 20,000 needs 4 or more.', 'Workers batch: set Jobs per second to 1,000 each (one batched write per thousand events).'],
  }),

  q({
    n: 2, slug: 'autocomplete', topic: 'performance', title: 'Search autocomplete',
    summary: 'Suggestions on every keystroke in under 50 ms: cache popular prefixes, search the rest.',
    scenario: 'A search box suggests completions as people type: 20,000 keystrokes a second. Suggestions currently come from a LIKE \'prefix%\' query on the products table.',
    requirements: { readRps: 20000, writeRps: 10, p99Ms: 50 },
    task: ['Serve popular prefixes from a **cache** (hit rate at least 90%).', 'Answer the rest from a **Search index** built for prefixes, not the SQL database.', 'Keep p99 under 50 ms.'],
    think: ['How would you rank suggestions (popularity, personalisation)?', 'How can the client cut requests (debounce, minimum prefix length, caching in the browser)?'],
    answer: ['Precompute top-10 suggestions per prefix (a trie or an edge-n-gram index) from search logs; cache prefix → suggestions.', 'Popular prefixes repeat constantly ("ip", "iph"…), so 90%+ hits is realistic; misses go to the search index.', 'Client: debounce ~100 ms, start after 2 characters, cache responses locally, cancel stale requests.', 'Rebuild rankings hourly from logs; suggestions can lag a little.'],
    starter: D([C, LB, app(26), db()], web),
    solution: D([C, LB, app(26), N('cache', 'cache', { hitRate: 0.9 }), N('search', 'searchIndex', { instances: 2 }), db()],
      ['c>lb', 'lb>app', 'app>cache', 'app>search', E('app>db', { traffic: 'writes' }), 'db>search']),
    tests: [
      test('Popular prefixes come from a cache (90%+ hits)', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Add a Cache and connect the app servers to it.'); assert(prop(c, 'hitRate') >= 0.9, 'Set the cache hit rate to at least 0.9.');"),
      test('Misses are answered by a search index', "assert(linked('appServer', 'searchIndex'), 'Connect the App server to a Search index for cache misses.');"),
      test('The SQL database isn\'t on the suggestion path', "var d = one('sqlDatabase'); assert(!d || d.load.reads < 1000, 'Suggestions still read from the SQL database (' + fmt(d ? d.load.reads : 0) + ' reads/s). Set App server → SQL database to carry Writes only.');"),
    ],
    hints: ['Misses: 20,000 × 10% = 2,000/s; one search instance handles 2,000/s, so use two.', 'Keep the database for writes; sync it into the search index.'],
  }),

  q({
    n: 3, slug: 'paginated-feed', topic: 'apis', title: 'A paginated activity feed',
    summary: 'Page through a long activity feed without slow deep pages.',
    scenario: 'An activity feed API returns 20 items per page. Users scroll deep, and pages far down (OFFSET 5000) have become slow; the database is overloaded.',
    requirements: { readRps: 6000, writeRps: 300, p99Ms: 100 },
    task: ['Make page queries use an **index** (cursor pagination: WHERE created_at < cursor ORDER BY created_at DESC LIMIT 20).', 'Spread reads with enough **read replicas** that the database stays under 100%.'],
    think: ['Why does OFFSET get slower the deeper you go?', 'When is offset pagination still fine?', 'What should the cursor contain if two items have the same timestamp?'],
    answer: ['OFFSET n still reads and throws away n rows; a cursor (last item\'s created_at, id) jumps straight there using the index.', 'Index (user_id, created_at DESC, id). Cursor = opaque base64 of (created_at, id) to break ties.', 'Offset is fine for small, stable lists or "jump to page 7" UIs; cursors suit infinite scroll and changing data (no duplicates or gaps when new items arrive).', 'Response: { items, next_cursor }.'],
    starter: D([C, LB, app(8), db({ indexed: false })], web),
    solution: D([C, LB, app(8), db({ indexed: true, replicas: 3 })], web),
    tests: [
      test('Page queries use an index', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'Turn on indexes: cursor pagination needs an index on (user_id, created_at).');"),
      test('Reads are spread over replicas', "assert(prop(one('sqlDatabase'), 'replicas') >= 1, 'Add read replicas.');"),
    ],
    hints: ['With an index, each copy handles 3,000 reads/s; writes use the primary\'s capacity too.', 'Try 3 replicas and check the database\'s load.'],
  }),

  q({
    n: 4, slug: 'slow-search-investigation', topic: 'performance', title: 'Investigate a slow search endpoint',
    summary: 'Measure before you fix: add tracing, find the slow block, then fix it.',
    scenario: 'Product search is slow and nobody knows whether it\'s the API, the query, a missing index or the network. There\'s no monitoring.',
    requirements: { readRps: 1500, writeRps: 50, p99Ms: 100 },
    task: ['Add **Monitoring** with **distributed traces**, and connect the app servers and the database to it.', 'Use the analysis to find the slow block, and fix it.'],
    think: ['Which measurements tell you where the time goes (per-span timings, query plans, network time)?', 'How would you confirm the fix worked?'],
    answer: ['A trace per request shows time in the API, each database query and each network hop.', 'The database span dominates: EXPLAIN shows a sequential scan; add the index on the searched columns.', 'Confirm with p99 before and after, and keep an alert on search p99.'],
    starter: D([C, LB, app(3), db({ indexed: false })], web),
    solution: D([C, LB, app(3), db({ indexed: true }), N('mon', 'monitoring', { traces: true })], [...web, 'app>mon', 'db>mon']),
    tests: [
      test('Monitoring collects distributed traces', "var m = one('monitoring'); assert(m, 'Add a Monitoring block.'); assert(prop(m, 'traces') === true, 'Turn on Distributed traces in Monitoring.');"),
      test('The app servers and the database report to monitoring', "assert(linked('appServer', 'monitoring') && linked('sqlDatabase', 'monitoring'), 'Connect the App server and the SQL database to Monitoring.');"),
      test('The slow query is fixed', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'The traces point at the database: add the missing index.');"),
    ],
    hints: ['Connections into Monitoring carry telemetry, not user traffic.', 'The overloaded block in Analysis is the answer.'],
  }),

  q({
    n: 5, slug: 'catalog-caching', topic: 'caching', title: 'Caching a product catalog',
    summary: 'Many reads, occasional changes: choose how updates refresh the cache.',
    scenario: 'A product catalog gets 12,000 reads a second; prices and stock text change a few times a minute. Customers must never see a wrong price for long.',
    requirements: { readRps: 12000, writeRps: 50, p99Ms: 80, availability: 99.9 },
    task: ['Add a **cache** with at least 90% hits and **two or more nodes**.', 'Choose an update policy, and set an **expiry (TTL)** between 1 minute and 1 hour as a safety net.', 'Remove single points of failure.'],
    think: ['Cache-aside (delete on update) vs write-through: which risks stale prices, and when?', 'What happens to the database when a popular key expires and thousands of requests miss at once (a stampede)?'],
    answer: ['Cache-aside: update the database, then delete the key; next read refills it. Write-through: update both together (fresher, but writes take longer).', 'TTL of a few minutes bounds staleness if a delete is lost.', 'Stampede protection: one request refills while others wait or get the old value (request coalescing), plus TTL jitter.', 'Prices shown at checkout are always re-read from the database.'],
    starter: D([C, LB, app(16), db()], web),
    solution: D([C, LB, app(16), N('cache', 'cache', { hitRate: 0.92, nodes: 2, ttlSeconds: 300, writePolicy: 'cache-aside' }), db(HA)], [...web, 'app>cache']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('A cache with 90%+ hits and at least two nodes', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Add a Cache and connect the app servers to it.'); assert(prop(c, 'hitRate') >= 0.9, 'Set the hit rate to at least 0.9.'); assert(c.copies >= 2, 'Give the cache at least 2 nodes.');"),
      test('Cached prices expire within an hour', "var ttl = prop(one('cache'), 'ttlSeconds'); assert(ttl >= 60 && ttl <= 3600, 'Set a TTL between 60 and 3,600 seconds as a safety net against stale prices.');"),
    ],
    hints: ['12,050 req/s ÷ 1,000 → 16 app servers.', 'Database: replica + failover.'],
  }),

  q({
    n: 6, slug: 'large-uploads', topic: 'apis', title: 'Large file uploads',
    summary: 'Upload straight to storage in resumable parts, and make "upload complete" safe to repeat.',
    scenario: 'Users upload videos up to 5 GB, often on flaky mobile connections. Today the bytes stream through the app servers; failed uploads start over and retries sometimes create duplicate records.',
    requirements: { readRps: 500, writeRps: 200, p99Ms: 300 },
    task: [
      'Let the client upload **directly to Object storage** (connect Client → Object storage; the app hands out signed URLs).',
      'Turn on **resumable (multipart) uploads**.',
      'Send an **idempotency key** with the "upload complete" request (Client → Load balancer connection), so a retry doesn\'t create a duplicate.',
    ],
    think: ['Walk through the API calls: start upload, upload parts, complete. What does each return?', 'What happens to parts of an abandoned upload?'],
    answer: ['POST /uploads → { upload_id, part_urls (signed, short-lived) }; client PUTs parts straight to storage; POST /uploads/:id/complete with Idempotency-Key.', 'Failed parts are retried alone; the upload resumes from the last part.', 'The complete call is idempotent: same key → same file record, no duplicate.', 'A lifecycle rule deletes unfinished multipart uploads after a day. App servers never touch the bytes.'],
    starter: D([C, LB, app(2), db(), N('files', 'objectStorage')], [...web, 'app>files']),
    solution: D([C, LB, app(2), db(), N('files', 'objectStorage', { multipart: true })], [E('c>lb', { idempotencyKey: true }), 'lb>app', 'app>db', 'c>files']),
    tests: [
      test('Clients upload straight to object storage', "assert(linked('client', 'objectStorage'), 'Connect the Client to Object storage, so file bytes skip the app servers.'); assert(!linked('appServer', 'objectStorage'), 'Remove App server → Object storage: the app only hands out signed URLs.');"),
      test('Uploads are resumable', "assert(prop(one('objectStorage'), 'multipart') === true, 'Turn on resumable (multipart) uploads in Object storage.');"),
      test('"Upload complete" is safe to retry', edgeHas('client', 'loadBalancer', 'p.idempotencyKey === true', 'Turn on "Sends an idempotency key" on the Client → Load balancer connection.')),
    ],
    hints: ['Signed URLs let the client write to storage without your servers in the middle.', 'Idempotency key is a setting on a connection.'],
  }),

  q({
    n: 7, slug: 'rate-limiter', topic: 'apis', title: 'A rate limiter for a public API',
    summary: 'Limit each client\'s requests at the gateway, with counters shared by every gateway instance.',
    scenario: 'A public API is being hammered by a few clients\' runaway scripts, which slows it down for everyone. You need per-client rate limits.',
    requirements: { readRps: 5000, writeRps: 200, p99Ms: 100 },
    task: ['Put an **API gateway** in front of the app servers with a **rate limit per client** (1–1,000 requests/s).', 'Keep the counters in a shared **Cache** connected to the gateway, so every gateway instance sees the same counts.'],
    think: ['Token bucket vs fixed window vs sliding window: what do bursts look like under each?', 'What does a limited client receive (status code, headers)?'],
    answer: ['Token bucket per API key in the cache: refills at the limit rate, allows short bursts up to the bucket size.', 'Over the limit: 429 Too Many Requests with Retry-After and X-RateLimit-Remaining headers.', 'Counters must be shared (or every instance would allow the full limit); an atomic increment with expiry in the cache does it.', 'If the cache is down, fail open (allow) for a short time rather than block everyone.'],
    starter: D([C, LB, app(6), db({ replicas: 2 })], web),
    solution: D([C, N('gw', 'apiGateway', { rateLimit: 100 }), N('rl', 'cache', {}, 'Rate-limit counters'), app(6), db({ replicas: 2 })], ['c>gw', 'gw>rl', 'gw>app', 'app>db']),
    tests: [
      test('An API gateway sits in front of the app servers', "assert(has('apiGateway') && onlyThrough('apiGateway', 'appServer'), 'Route every request Client → API gateway → App servers.');"),
      test('Each client has a rate limit', "var r = prop(one('apiGateway'), 'rateLimit'); assert(r >= 1 && r <= 1000, 'Set a rate limit per client between 1 and 1,000 requests/s on the API gateway.');"),
      test('Counters live in a shared cache', "assert(linked('apiGateway', 'cache'), 'Connect the API gateway to a Cache that holds the counters.');"),
    ],
    hints: ['The gateway calls the cache on every request, then forwards to the app servers.', 'You can replace the load balancer with the gateway.'],
  }),

  q({
    n: 8, slug: 'notification-preferences', topic: 'data', title: 'Notification preferences without lost updates',
    summary: 'Two devices change settings at once. Don\'t silently drop one of the changes.',
    scenario: 'Users change notification preferences from their phone and laptop. When two changes land together, one quietly overwrites the other.',
    requirements: { readRps: 1000, writeRps: 200, p99Ms: 100, availability: 99.9 },
    task: ['Set the database\'s **concurrent updates** to **optimistic** (a version number) or **row locks**.', 'Remove single points of failure.'],
    think: ['Walk through two concurrent updates under last-write-wins and under optimistic concurrency.', 'Would storing each preference as its own row avoid most conflicts?'],
    answer: ['Last-write-wins: both read version 3, both write; the second silently erases the first.', 'Optimistic: UPDATE … SET …, version = 4 WHERE id = ? AND version = 3. The second update matches 0 rows → 409 Conflict → client re-reads and retries (or merges).', 'Better data model: one row per (user, channel, type) so different settings never conflict.', 'Locks work too, but hold rows while waiting; optimistic suits rare conflicts.'],
    starter: D([C, LB, app(2), db({ replicas: 1 })], web),
    solution: D([C, LB, app(2), db({ ...HA, concurrency: 'optimistic' })], web),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('Concurrent updates aren\'t silently lost', "assert(prop(one('sqlDatabase'), 'concurrency') !== 'last-write-wins', 'Set Concurrent updates to Optimistic (or Row locks) on the SQL database.');"),
    ],
    hints: ['The setting is on the SQL database: Concurrent updates.', 'Failover needs a replica.'],
  }),

  q({
    n: 9, slug: 'audit-log', topic: 'data', title: 'An audit log for admin actions',
    summary: 'Record every admin action in a log that can\'t be edited or lost.',
    scenario: 'Regulators require a record of every administrative action (who, what, when, before and after). Records must be hard to change and must survive failures.',
    requirements: { readRps: 50, writeRps: 300, p99Ms: 150 },
    task: ['Write audit events through a **queue** to a separate **SQL database** for the audit log.', 'Make that database **append-only**, with **continuous backups** and a **replica**.'],
    think: ['What fields does an audit record need?', 'How could you detect tampering even by a database administrator?'],
    answer: ['audit_events(id, actor_id, action, target_type, target_id, before, after, ip, at), append-only (no UPDATE/DELETE grants).', 'Written via a queue so admin actions don\'t fail if the audit store is slow; the queue is durable, so nothing is lost.', 'Tamper evidence: each record stores a hash of the previous one (a hash chain), and copies are exported to write-once object storage.', 'Continuous backups + a replica protect against loss.'],
    starter: D([C, LB, app(2), db(HA, 'Main database')], web),
    solution: D([C, LB, app(2), db(HA, 'Main database'), N('q', 'queue'), N('w', 'worker', { instances: 7 }), N('audit', 'sqlDatabase', { appendOnly: true, backups: 'continuous', replicas: 1, failover: true }, 'Audit log')],
      [...web, 'app>q', 'q>w', 'w>audit']),
    tests: [
      test('Audit events go through a queue to their own database', "var a = all('sqlDatabase').filter(function (d) { return prop(d, 'appendOnly') === true; }); assert(a.length, 'Add a second SQL database for the audit log and make it append-only.'); assert(reaches('queue', 'sqlDatabase') && linked('appServer', 'queue'), 'Send audit events App server → Queue → Worker → audit database.');"),
      test('The audit log is backed up continuously and replicated', "var a = all('sqlDatabase').filter(function (d) { return prop(d, 'appendOnly') === true; })[0]; assert(a, 'Make the audit database append-only.'); assert(prop(a, 'backups') === 'continuous', 'Set Backups: Continuous on the audit database.'); assert(prop(a, 'replicas') >= 1, 'Give the audit database a replica.');"),
      tQueue,
    ],
    hints: ['Add a second SQL database and label it "Audit log".', '300 events/s ÷ 50 per worker → 6 workers at 100%.'],
  }),

  q({
    n: 10, slug: 'sessions', topic: 'data', title: 'Storing user sessions',
    summary: 'Sessions in a shared, replicated store, so restarts and scaling don\'t sign people out.',
    scenario: 'Every request checks the user\'s session. Sessions live in each app server\'s memory, so deployments sign everyone out and users bounce between "signed in" and "signed out".',
    requirements: { readRps: 8000, writeRps: 200, p99Ms: 50, availability: 99.9 },
    task: ['Make the app servers **stateless**.', 'Keep sessions in a shared **Cache** with **two or more nodes** that **survives restarts**.', 'The users database only handles sign-ins (set App server → SQL database to carry **Writes**).'],
    think: ['What does a session record hold, and how long should it live?', 'Server-side sessions vs signed tokens (JWT): what does each make easy or hard (for example, signing a user out everywhere)?'],
    answer: ['session:{id} → { user_id, created_at, expires_at }, TTL = idle timeout (e.g. 30 min, refreshed on use).', 'Expired → 401 → sign in again. A restart loses nothing: the store is replicated and persistent.', 'Signed tokens need no lookup but can\'t be revoked before they expire without a deny-list; server-side sessions revoke instantly.', 'The session cookie is HttpOnly, Secure, SameSite.'],
    starter: D([C, LB, app(11, { stateless: false }), db()], web),
    solution: D([C, LB, app(11), N('sess', 'cache', { nodes: 2, persistent: true, hitRate: 0.99, ttlSeconds: 1800 }, 'Session store'), db(HA)], ['c>lb', 'lb>app', 'app>sess', E('app>db', { traffic: 'writes' })]),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('App servers are stateless', "assert(all('appServer').every(function (a) { return prop(a, 'stateless') === true; }), 'Turn on Stateless on the app servers.');"),
      test('Sessions live in a replicated store that survives restarts', "var s = one('cache'); assert(s && linked('appServer', 'cache'), 'Add a Cache for sessions and connect the app servers to it.'); assert(s.copies >= 2, 'Give the session store at least 2 nodes.'); assert(prop(s, 'persistent') === true, 'Turn on \"Survives restarts\" on the session store.');"),
    ],
    hints: ['Sessions aren\'t a cache of the database here: the store is the only copy, so it needs 2 nodes.', 'Connection settings: App server → SQL database carries Writes only.'],
  }),

  // ── Queues, events and workflows ───────────────────────────────────────
  q({
    n: 11, slug: 'notification-service', topic: 'queues', title: 'A notification service that drains a backlog',
    summary: 'Send 4,000 push and email notifications a second without slowing the main app.',
    scenario: 'A notification service sends push and email messages for the whole company: 4,000 a second at peak, and campaigns can add a big backlog. Right now the queue grows all evening.',
    requirements: { writeRps: 4000, p99Ms: 100 },
    task: ['Size the **queue partitions** and **workers** so the backlog drains (each worker sends 200 a second).', 'Add a **dead-letter queue** for messages that keep failing.'],
    think: ['How do you keep a big marketing campaign from delaying password-reset emails?', 'What should happen to a message for a device that no longer exists?'],
    answer: ['Separate queues (or priorities) for transactional vs bulk messages, so campaigns never delay password resets.', 'Workers: 4,000 ÷ 200 = 20 at 100%, 25 for headroom; partitions: 4,000 ÷ 5,000 → 1, but 2 gives headroom and parallelism.', 'Retries with backoff for temporary errors; permanent errors (invalid token) are dropped and the token deleted; repeated failures go to the dead-letter queue.', 'Respect user preferences and quiet hours before sending.'],
    starter: D([C, LB, app(5), N('q', 'queue'), N('w', 'worker', { instances: 5, jobRate: 200 }), N('push', 'externalService', { capacity: 10000, latencyMs: 300 }, 'Push & email providers')], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>push']),
    solution: D([C, LB, app(5), N('q', 'queue', { partitions: 2, dlq: true }), N('w', 'worker', { instances: 25, jobRate: 200 }), N('push', 'externalService', { capacity: 10000, latencyMs: 300 }, 'Push & email providers')], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>push']),
    tests: [
      tQueue,
      test('Failing messages go to a dead-letter queue', "assert(all('queue').every(function (x) { return prop(x, 'dlq') === true; }), 'Turn on the dead-letter queue.');"),
    ],
    hints: ['4,000 ÷ 200 per worker = 20 workers at 100%.', 'Dead-letter queue is a queue setting.'],
  }),

  q({
    n: 12, slug: 'order-workflow', topic: 'workflows', title: 'An order workflow',
    summary: 'Accept the order fast, then reserve stock, charge and notify in the background, safely.',
    scenario: 'Checkout reserves inventory, charges the card, then emails the customer, all inside one request. The payment provider takes up to 2 seconds and sometimes times out, leaving orders half-done or charged twice.',
    requirements: { writeRps: 300, p99Ms: 200 },
    task: [
      'Save the order as **pending** and respond; run the steps from a **queue** with **workers**.',
      'Call the **payment provider** from the workers with **retries**, **backoff** and an **idempotency key**.',
      'Turn on a **dead-letter queue** for orders that keep failing.',
    ],
    think: ['If payment fails after inventory was reserved, what happens to the reservation?', 'Which order states does the customer see?'],
    answer: ['States: pending → stock_reserved → paid → confirmed, or → failed (with compensations: release stock, cancel order).', 'Each step is idempotent: payment uses an idempotency key = order id, so a retry never charges twice.', 'Retries with exponential backoff and jitter for temporary errors; after N tries the message goes to the dead-letter queue and support is alerted.', 'The customer sees "Order received" at once and gets an email when it\'s confirmed.'],
    starter: D([C, LB, app(2), db(), N('pay', 'externalService', { latencyMs: 2000, availabilityPct: 99 }, 'Payment provider')], [...web, 'app>pay']),
    solution: D([C, LB, app(2), db(), N('q', 'queue', { dlq: true }), N('w', 'worker', { instances: 8 }), N('pay', 'externalService', { latencyMs: 2000, availabilityPct: 99 }, 'Payment provider')],
      [...web, 'app>q', 'q>w', E('w>pay', { retries: 3, backoff: true, idempotencyKey: true }), 'w>db']),
    tests: [
      test('Checkout doesn\'t wait for the payment provider', "assert(!reaches('appServer', 'externalService', { sync: true }), 'Remove App server → Payment provider; charge from workers.');"),
      test('Payments are retried safely', edgeHas('worker', 'externalService', 'p.retries >= 1 && p.backoff === true && p.idempotencyKey === true', 'On Worker → Payment provider, set Retries (1 or more), Exponential backoff, and Sends an idempotency key.')),
      test('Failing orders go to a dead-letter queue', "assert(all('queue').every(function (x) { return prop(x, 'dlq') === true; }), 'Turn on the dead-letter queue.');"),
      tQueue,
    ],
    hints: ['300 orders/s ÷ 50 per worker → 6 workers at 100%.', 'Workers also update the order\'s status in the database.'],
  }),

  q({
    n: 13, slug: 'thumbnails', topic: 'queues', title: 'Background thumbnail generation',
    summary: 'Upload returns at once; workers make thumbnails and save them to storage.',
    scenario: 'After a photo upload, the app makes three thumbnail sizes before responding. Each photo takes about 100 ms of CPU per worker, and uploads time out at busy times.',
    requirements: { writeRps: 100, p99Ms: 200 },
    task: ['Store the original, enqueue a **thumbnail job**, and respond.', 'Workers (10 jobs/s each) read the original and write the thumbnails to **Object storage**. Run enough of them.'],
    think: ['What does the page show before the thumbnails exist?', 'How do you avoid re-processing a photo if a job is delivered twice?'],
    answer: ['Upload → original to storage, photo row (status = processing) → enqueue {photo_id} → 201 response.', 'Workers: fetch original, resize, write thumbnails under deterministic names (photo_id/small.jpg), set status = ready.', 'Duplicates are harmless: the same names are overwritten with the same result.', 'Until ready, show the original scaled down or a placeholder.'],
    starter: D([C, LB, app(2), db(), N('files', 'objectStorage'), N('w', 'worker', { instances: 4, jobRate: 10 })], [...web, 'app>files', 'app>w', 'w>files']),
    solution: D([C, LB, app(2), db(), N('files', 'objectStorage'), N('q', 'queue'), N('w', 'worker', { instances: 12, jobRate: 10 })], [...web, 'app>files', 'app>q', 'q>w', 'w>files', 'w>db']),
    tests: [
      tNeed('queue', 'a Message queue'),
      tQueue,
      test('Workers save thumbnails to object storage', "assert(linked('worker', 'objectStorage'), 'Connect Worker → Object storage.');"),
      test('Uploads don\'t wait for thumbnails', "assert(!linked('appServer', 'worker'), 'Remove App server → Worker: enqueue a job instead of calling workers directly.');"),
    ],
    hints: ['100 uploads/s ÷ 10 per worker = 10 workers at 100%.', 'Workers can also mark the photo ready in the database.'],
  }),

  q({
    n: 14, slug: 'csv-import', topic: 'workflows', title: 'Importing large CSV files',
    summary: 'Upload, process in the background, and report errors row by row.',
    scenario: 'Customers import CSV files with up to a million rows. The import runs inside the upload request and times out; when it fails, nobody knows which rows were bad.',
    requirements: { writeRps: 50, readRps: 200, p99Ms: 300 },
    task: [
      'Save the file to **Object storage** and enqueue an **import job**.',
      'Workers (5 imports/s each) read the file, write good rows and **row-level errors** to the database.',
      'Turn on a **dead-letter queue** for files that can\'t be processed.',
    ],
    think: ['How does the user see progress and errors?', 'How do you make a re-run of the same import safe?'],
    answer: ['POST /imports → file to storage, imports row (queued) → job → 202 with import id.', 'Workers stream the file in chunks, validate each row, insert good rows in batches, write import_errors(import_id, row, column, message).', 'GET /imports/:id shows progress (rows done/total) and a downloadable error report.', 'Idempotent: rows carry (import_id, row_number) with a unique constraint, so a re-run skips what\'s already in.'],
    starter: D([C, LB, app(2), db()], web),
    solution: D([C, LB, app(2), db(), N('files', 'objectStorage'), N('q', 'queue', { dlq: true }), N('w', 'worker', { instances: 12, jobRate: 5 })], [...web, 'app>files', 'app>q', 'q>w', 'w>files', 'w>db']),
    tests: [
      test('Files are saved to object storage and processed by workers', "assert(linked('appServer', 'objectStorage') && linked('appServer', 'queue') && linked('queue', 'worker'), 'App server → Object storage (the file) and App server → Queue → Worker (the job).');"),
      test('Workers record results and errors in the database', "assert(linked('worker', 'sqlDatabase'), 'Connect Worker → SQL database for imported rows and row errors.');"),
      test('Unprocessable files go to a dead-letter queue', "assert(all('queue').every(function (x) { return prop(x, 'dlq') === true; }), 'Turn on the dead-letter queue.');"),
      tQueue,
    ],
    hints: ['50 imports/s ÷ 5 per worker = 10 workers at 100%.', 'Workers read the file back from storage: connect Worker → Object storage.'],
  }),

  q({
    n: 15, slug: 'webhooks', topic: 'workflows', title: 'Delivering webhooks',
    summary: 'Retry failed deliveries without hammering customers or causing duplicate effects.',
    scenario: 'Your platform notifies customers\' servers of events by webhook (2,000 a second). Some customer endpoints are slow or down for hours; when you retry, some customers process the same event twice.',
    requirements: { writeRps: 2000, p99Ms: 100 },
    task: [
      'Deliver from **workers** fed by a **queue** (each worker delivers 100/s).',
      'On Worker → Customer endpoints: **retries** with **backoff**, a **circuit breaker**, and an **idempotency key** (the event id) so receivers can ignore duplicates.',
      'A **dead-letter queue** keeps events that exhausted their retries.',
    ],
    think: ['How long should you keep retrying, and how does a customer replay missed events?', 'How does the receiver verify the webhook really came from you?'],
    answer: ['Each event has a unique id sent in a header; receivers store processed ids and skip repeats.', 'Retries with exponential backoff and jitter over ~24 h; a circuit breaker per endpoint stops hammering one that\'s down (and protects your workers).', 'Exhausted events go to a dead-letter store; customers can replay from a dashboard.', 'Sign each payload (HMAC with a per-customer secret + timestamp) so receivers can verify it.'],
    starter: D([C, LB, app(4), N('q', 'queue'), N('w', 'worker', { instances: 25, jobRate: 100 }), N('hooks', 'externalService', { latencyMs: 500, availabilityPct: 95, capacity: 100000 }, 'Customer endpoints')], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>hooks']),
    solution: D([C, LB, app(4), N('q', 'queue', { dlq: true }), N('w', 'worker', { instances: 25, jobRate: 100 }), N('hooks', 'externalService', { latencyMs: 500, availabilityPct: 95, capacity: 100000 }, 'Customer endpoints')],
      ['c>lb', 'lb>app', 'app>q', 'q>w', E('w>hooks', { retries: 5, backoff: true, circuitBreaker: true, idempotencyKey: true })]),
    tests: [
      tQueue,
      test('Deliveries retry politely and receivers can spot duplicates', edgeHas('worker', 'externalService', 'p.retries >= 1 && p.backoff === true && p.circuitBreaker === true && p.idempotencyKey === true', 'On Worker → Customer endpoints, set Retries, Exponential backoff, Circuit breaker and Sends an idempotency key.')),
      test('Exhausted events go to a dead-letter queue', "assert(all('queue').every(function (x) { return prop(x, 'dlq') === true; }), 'Turn on the dead-letter queue.');"),
    ],
    hints: ['Four settings on one connection.', 'The queue and worker sizes are already right.'],
  }),

  q({
    n: 16, slug: 'chat', topic: 'realtime', title: 'Direct-message chat',
    summary: 'Deliver live over WebSockets, store by conversation, and push to offline users.',
    scenario: 'A direct-message chat: 5,000 messages sent a second and 20,000 history loads a second. Online users must get messages instantly; offline users get a push notification.',
    requirements: { readRps: 20000, writeRps: 5000, p99Ms: 100 },
    task: [
      'Send messages over a **Realtime gateway** (Client → Realtime gateway carrying **Writes**); history loads go through the load balancer (carrying **Reads**).',
      'Store messages in a **NoSQL store** partitioned by **conversation**.',
      'Notify offline users through a **queue → workers → push provider**.',
    ],
    think: ['How does the server know which gateway instance a user is connected to?', 'How do you order messages in a conversation, and what does "delivered" or "read" mean in the data?'],
    answer: ['messages partitioned by conversation_id, sorted by (sent_at, message_id); history = one partition query, newest first.', 'Presence/connection registry in a cache: user → gateway instance; the app routes live messages there.', 'If the recipient is offline, enqueue a push; workers call the push provider.', 'Client-generated message ids make sends idempotent (retries don\'t duplicate); delivered/read receipts are small updates per message or per conversation.'],
    starter: D([C, LB, app(25), db()], web),
    solution: D([C, N('rt', 'realtimeGateway', { instances: 2 }), LB, app(32), N('msgs', 'nosqlStore', { nodes: 5, partitionKey: 'conversation_id' }, 'Messages'), N('q', 'queue'), N('w', 'worker', { instances: 110 }), N('push', 'externalService', { capacity: 10000, latencyMs: 300 }, 'Push provider')],
      [E('c>rt', { traffic: 'writes' }), E('c>lb', { traffic: 'reads' }), 'rt>app', 'lb>app', 'app>msgs', 'app>q', 'q>w', 'w>push']),
    tests: [
      test('Messages are delivered over a realtime gateway', "var g = one('realtimeGateway'); assert(g && linked('client', 'realtimeGateway'), 'Add a Realtime gateway and connect the Client to it.'); assert(g.load.writes > 0, 'Set Client → Realtime gateway to carry Writes (sent messages).');"),
      test('Messages are stored by conversation', "var s = one('nosqlStore'); assert(s, 'Store messages in a NoSQL store.'); assert(/conversation/i.test(String(prop(s, 'partitionKey'))), 'Set the partition key to conversation_id.');"),
      test('Offline users get push notifications from workers', "assert(reaches('queue', 'externalService') && linked('appServer', 'queue'), 'App server → Queue → Worker → Push provider.');"),
      tQueue,
    ],
    hints: ['Gateway: 5,000 messages ÷ 5,000 per instance → 2 instances.', 'NoSQL writes cost 3 node-writes each (3 copies).'],
  }),

  q({
    n: 17, slug: 'news-feed', topic: 'feeds', title: 'A social news feed',
    summary: 'Precompute feeds when people post, so opening the app is one fast lookup.',
    scenario: 'A social app: 1,000 posts a second, 45,000 feed opens a second. The feed is built on request with a big SQL join across follows and posts, and the database can\'t keep up.',
    requirements: { readRps: 45000, writeRps: 1000, p99Ms: 100 },
    task: [
      'Fan out on write: posts go to a **queue**; **workers** add each post to followers\' feeds in a **NoSQL store**.',
      'Serve feeds from a **cache** (90%+ hits) in front of the feed store; the SQL database only stores posts (**Writes**).',
    ],
    think: ['What goes wrong with fan-out on write for an account with 50 million followers?', 'How would you mix the two approaches?'],
    answer: ['feeds partitioned by user_id: a list of recent post ids; reading a feed = one lookup + fetch posts (cached).', 'Post → queue → workers append the post id to each follower\'s feed.', 'Celebrities: don\'t fan out; merge their recent posts into the feed at read time (hybrid).', 'Inactive users\' feeds can be rebuilt on demand instead of maintained.'],
    starter: D([C, LB, app(64), db({ replicas: 5 })], web),
    solution: D([C, LB, app(64), N('cache', 'cache', { hitRate: 0.95, nodes: 2 }), N('feeds', 'nosqlStore', { nodes: 3, partitionKey: 'user_id' }, 'Feeds'), db(), N('q', 'queue'), N('w', 'worker', { instances: 25 })],
      ['c>lb', 'lb>app', 'app>cache', E('app>feeds', { traffic: 'reads' }), E('app>db', { traffic: 'writes' }), 'app>q', 'q>w', 'w>feeds']),
    tests: [
      test('Posts fan out to feeds through a queue and workers', "assert(linked('appServer', 'queue') && linked('queue', 'worker') && linked('worker', 'nosqlStore'), 'App server → Queue → Worker → feed store (NoSQL).');"),
      test('Feeds are read from a cache in front of the feed store', "var c = one('cache'); assert(c && linked('appServer', 'cache') && prop(c, 'hitRate') >= 0.9, 'Read feeds through a Cache with at least 0.9 hit rate.'); assert(linked('appServer', 'nosqlStore'), 'Connect App server → feed store for cache misses.');"),
      test('Feed reads don\'t hit the SQL database', "var d = one('sqlDatabase'); assert(!d || d.load.reads === 0, 'Set App server → SQL database to carry Writes only: feeds come from the feed store.');"),
      tQueue,
    ],
    hints: ['Three connections from the App server: cache, feed store (reads), SQL database (writes).', 'Workers: 1,000 posts ÷ 50 = 20 at 100%.'],
  }),

  q({
    n: 18, slug: 'document-presence', topic: 'realtime', title: 'Shared documents with live presence',
    summary: 'Show who\'s editing and push changes to everyone in the document.',
    scenario: 'A shared document editor: people see each other\'s cursors ("Ada is editing") and changes appear live. Presence is stored in the database and polled every second, which overloads it.',
    requirements: { readRps: 3000, writeRps: 500, p99Ms: 100 },
    task: [
      'Push edits and presence through a **Realtime gateway** (Client → Realtime gateway carrying **Writes**; page loads via the load balancer carrying **Reads**).',
      'Keep presence in a **Cache** with a short **expiry (60 s or less)**, so people who close the tab disappear.',
    ],
    think: ['How do you merge two people typing in the same paragraph (operational transforms, CRDTs)?', 'How often should clients send presence heartbeats?'],
    answer: ['presence:{doc_id} → set of {user, cursor, last_seen} with TTL ~30 s, refreshed by heartbeats every ~10 s.', 'Edits travel over the gateway to everyone in the document, and are saved (batched) to the database.', 'Concurrent edits merge with OT or CRDTs so everyone converges to the same text.', 'Page load reads the latest snapshot plus recent operations.'],
    starter: D([C, LB, app(5), db()], web),
    solution: D([C, N('rt', 'realtimeGateway', { instances: 1 }), LB, app(5), N('pres', 'cache', { ttlSeconds: 30, hitRate: 0.9 }, 'Presence'), db({ replicas: 1 })],
      [E('c>rt', { traffic: 'writes' }), E('c>lb', { traffic: 'reads' }), 'rt>app', 'lb>app', 'app>pres', 'app>db']),
    tests: [
      test('Edits and presence are pushed through a realtime gateway', "var g = one('realtimeGateway'); assert(g && g.load.writes > 0, 'Add a Realtime gateway; connect Client → Realtime gateway carrying Writes.');"),
      test('Presence expires within a minute', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Keep presence in a Cache.'); var ttl = prop(c, 'ttlSeconds'); assert(ttl > 0 && ttl <= 60, 'Set the presence cache TTL to 60 seconds or less.');"),
    ],
    hints: ['Realtime gateway → App server, and Load balancer → App server.', 'Presence TTL: 30 s.'],
  }),

  q({
    n: 19, slug: 'job-scheduler', topic: 'workflows', title: 'A job scheduling system',
    summary: 'Run jobs at the requested time, retry failures and record the outcome.',
    scenario: 'Customers schedule jobs ("run this report at 06:00 every day"). 200 jobs fall due every second. Jobs currently run on the web servers, and failures vanish without a trace.',
    requirements: { readRps: 300, writeRps: 50, jobsRps: 200, p99Ms: 150 },
    task: [
      'A **Scheduler** enqueues due jobs; **workers** run them (50 jobs/s each) and **record success or failure** in the database.',
      'A **dead-letter queue** keeps jobs that failed every retry.',
    ],
    think: ['How do you avoid running the same job twice if two scheduler instances wake up together?', 'How do users see a job\'s history?'],
    answer: ['jobs(id, owner_id, schedule, next_run_at) index on next_run_at; runs(id, job_id, started_at, finished_at, status, error).', 'The scheduler claims due jobs atomically (UPDATE … SET next_run_at = next WHERE id = ? AND next_run_at = old) before enqueueing: only one claim succeeds.', 'Workers record each run; failures retry with backoff, then go to the dead-letter queue and alert the owner.', 'The UI lists runs per job.'],
    starter: D([C, LB, app(2), db(), N('sched', 'scheduler'), N('w', 'worker', { instances: 2 })], [...web, 'sched>w']),
    solution: D([C, LB, app(2), db(), N('sched', 'scheduler'), N('q', 'queue', { dlq: true }), N('w', 'worker', { instances: 5 })], [...web, 'sched>q', 'q>w', 'w>db']),
    tests: [
      test('Due jobs go Scheduler → Queue → Workers', "assert(linked('scheduler', 'queue') && linked('queue', 'worker'), 'Connect Scheduler → Queue → Worker.');"),
      test('Workers record each run in the database', "assert(linked('worker', 'sqlDatabase'), 'Connect Worker → SQL database to store run results.');"),
      test('Jobs that keep failing go to a dead-letter queue', "assert(all('queue').length && all('queue').every(function (x) { return prop(x, 'dlq') === true; }), 'Turn on the dead-letter queue.');"),
      tQueue,
    ],
    hints: ['200 jobs/s ÷ 50 per worker = 4 workers at 100%.', 'Put a queue between the scheduler and the workers.'],
  }),

  q({
    n: 20, slug: 'async-payments', topic: 'workflows', title: 'Asynchronous payments with a visible status',
    summary: 'Charge in the background, and let the user see pending, completed or failed.',
    scenario: 'Payments take up to 3 seconds at the provider. Users stare at a spinner, and when the page times out they pay again.',
    requirements: { readRps: 2000, writeRps: 200, p99Ms: 150 },
    task: [
      'Record the payment as **pending** and respond; **workers** call the provider from a **queue**.',
      'Use an **idempotency key** on Worker → Payment provider so a retry never charges twice.',
      'Users read the status from the database (polling or a push).',
    ],
    think: ['Which states can a payment be in, and which transitions are allowed?', 'The provider charged the card but your worker crashed before saving: how do you find out?'],
    answer: ['payments(id, user_id, amount, status: pending|completed|failed, provider_ref, idempotency_key UNIQUE).', 'POST /payments → pending → 202 + id; client polls GET /payments/:id (or gets a push).', 'Idempotency key = payment id on every provider call: retries are safe.', 'Reconcile: the provider\'s webhook or a periodic job compares provider records with pending payments.'],
    starter: D([C, LB, app(3), db({ replicas: 2 }), N('pay', 'externalService', { latencyMs: 3000 }, 'Payment provider')], [...web, 'app>pay']),
    solution: D([C, LB, app(3), db({ replicas: 2 }), N('q', 'queue'), N('w', 'worker', { instances: 12 }), N('pay', 'externalService', { latencyMs: 3000 }, 'Payment provider')],
      [...web, 'app>q', 'q>w', E('w>pay', { idempotencyKey: true, retries: 2, backoff: true }), 'w>db']),
    tests: [
      test('Users don\'t wait for the payment provider', "assert(!reaches('appServer', 'externalService', { sync: true }), 'Remove App server → Payment provider; charge from workers.');"),
      test('Provider calls carry an idempotency key', edgeHas('worker', 'externalService', 'p.idempotencyKey === true', 'Turn on Sends an idempotency key on Worker → Payment provider.')),
      test('Workers save the result', "assert(linked('worker', 'sqlDatabase'), 'Connect Worker → SQL database to update the payment status.');"),
      tQueue,
    ],
    hints: ['200 payments/s ÷ 50 per worker = 4 workers at 100%; each payment also writes its result, so the database sees two writes per payment.', 'The status lives in the database; the client reads it there.'],
  }),

  // ── Reliability and trade-offs ─────────────────────────────────────────
  q({
    n: 21, slug: 'database-down', topic: 'reliability', title: 'When the database becomes unavailable',
    summary: 'Fail over automatically, and keep serving cached reads while it happens.',
    scenario: 'Last month the database primary failed and the whole site returned errors for 20 minutes. The business wants 99.95%, and reads should keep working even during a failover.',
    requirements: { readRps: 4000, writeRps: 200, p99Ms: 100, availability: 99.95 },
    task: ['Give the database **replicas and automatic failover**.', 'Put a **cache** in front, so most reads succeed even while the database is switching over.', 'Remove every single point of failure.'],
    think: ['What should users see during the 30 seconds of a failover (reads vs writes)?', 'What\'s acceptable: stale data, a read-only mode, a friendly error?'],
    answer: ['Failover promotes a replica in ~30 s; clients reconnect via the database endpoint.', 'Reads: served from the cache (possibly slightly stale) during the switch. Writes: retried briefly, then "We couldn\'t save, please try again" (or queued if safe).', 'Show a read-only banner rather than a broken page.', 'Practise failover regularly so it\'s routine.'],
    starter: D([C, LB, app(6), db()], web),
    solution: D([C, LB, app(6), N('cache', 'cache', { hitRate: 0.8, nodes: 2 }), db({ replicas: 2, failover: true })], [...web, 'app>cache']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('The database fails over automatically', "var d = one('sqlDatabase'); assert(prop(d, 'failover') === true && prop(d, 'replicas') >= 1, 'Give the database a replica and turn on automatic failover.');"),
      tNeed('cache', 'a Cache', 'Reads can be served from a cache'),
    ],
    hints: ['99.95% for writes needs failover on the database.', 'The cache also takes most of the read load.'],
  }),

  q({
    n: 22, slug: 'slow-downstream', topic: 'reliability', title: 'A slow downstream service',
    summary: 'Timeouts, a circuit breaker and a fallback keep a slow dependency from slowing you down.',
    scenario: 'Product pages call a recommendations service that sometimes takes 1.5 seconds and fails 2% of the time. When it\'s slow, product pages are slow; when it\'s down, they fail.',
    requirements: { readRps: 2000, writeRps: 50, p99Ms: 300, availability: 99.9 },
    task: [
      'On App server → Recommendations: a **timeout** of 250 ms or less, a **circuit breaker** and a **fallback** (show popular products instead).',
      'If you add retries, use at most 2, with **backoff**.',
    ],
    think: ['When do retries make an outage worse?', 'Which fallback is good enough for recommendations, and for a payment?'],
    answer: ['Timeout ~200 ms: the page never waits longer; on timeout, show cached popular products.', 'Circuit breaker: after repeated failures stop calling for 30 s, so a struggling service can recover and pages don\'t wait at all.', 'Retries multiply load on a service that\'s already overloaded; keep them few, with backoff and jitter, and only for idempotent calls.', 'Payments can\'t "fall back"; recommendations can.'],
    starter: D([C, LB, app(3), db(HA), N('rec', 'externalService', { latencyMs: 1500, availabilityPct: 98, capacity: 10000 }, 'Recommendations')], [...web, 'app>rec']),
    solution: D([C, LB, app(3), db(HA), N('rec', 'externalService', { latencyMs: 1500, availabilityPct: 98, capacity: 10000 }, 'Recommendations')],
      [...web, E('app>rec', { timeoutMs: 200, circuitBreaker: true, fallback: true })]),
    tests: [
      test('Calls to recommendations time out quickly and fall back', edgeHas('appServer', 'externalService', 'p.timeoutMs > 0 && p.timeoutMs <= 250 && p.fallback === true && p.circuitBreaker === true', 'On App server → Recommendations, set Timeout (250 ms or less), Circuit breaker and Fallback if it fails.')),
      test('Retries are few and spaced out', edgeHas('appServer', 'externalService', 'p.retries <= 2 && (p.retries === 0 || p.backoff === true)', 'Use at most 2 retries, with exponential backoff.')),
    ],
    hints: ['Three settings on the App server → Recommendations connection.', 'With a fallback, the recommendations service can\'t fail the page.'],
  }),

  q({
    n: 23, slug: 'health-and-monitoring', topic: 'operations', title: 'Health checks and monitoring',
    summary: 'Know about problems before users tell you: metrics, logs and alerts on symptoms.',
    scenario: 'A web service has no monitoring. Outages are reported by customers on social media, and nobody can tell what went wrong afterwards.',
    requirements: { readRps: 1000, writeRps: 100, p99Ms: 100, availability: 99.9 },
    task: [
      'Add **Monitoring** with **metrics**, **logs** and **alerts on user-facing symptoms**.',
      'Connect the **load balancer**, **app servers** and **database** to it.',
      'Remove single points of failure.',
    ],
    think: ['Which user-facing signals would you alert on (the four golden signals)?', 'What does the load balancer\'s health check call, and what should it check?'],
    answer: ['Golden signals per endpoint: latency (p50/p99), traffic, errors (5xx rate), saturation (CPU, connections, queue depth).', 'Alert on symptoms users feel (error rate > 1%, p99 > 500 ms for 5 min), not on every CPU spike.', 'Health check: GET /healthz checks the process can serve (and, for readiness, reach the database); failing instances are removed from the load balancer.', 'Logs are structured and carry a request id; dashboards per service.'],
    starter: D([C, LB, app(1), db()], web),
    solution: D([C, LB, app(2), db(HA), N('mon', 'monitoring', { alerts: true })], [...web, 'lb>mon', 'app>mon', 'db>mon']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('Monitoring has metrics, logs and alerts', "var m = one('monitoring'); assert(m, 'Add a Monitoring block.'); assert(prop(m, 'metrics') && prop(m, 'logs') && prop(m, 'alerts'), 'Turn on Metrics, Logs and Alerts on user-facing symptoms.');"),
      test('The load balancer, app servers and database report to monitoring', "assert(linked('loadBalancer', 'monitoring') && linked('appServer', 'monitoring') && linked('sqlDatabase', 'monitoring'), 'Connect the Load balancer, App server and SQL database to Monitoring.');"),
    ],
    hints: ['Three connections into Monitoring.', 'Two app servers and a database with failover.'],
  }),

  q({
    n: 24, slug: 'daily-spike', topic: 'capacity', title: 'Planning for a daily traffic spike',
    summary: 'Normal traffic is 3,000 req/s; every evening it hits 12,600. Scale the right parts.',
    scenario: 'A streaming guide is quiet all day and peaks at 12,600 requests a second at 8 pm. Running peak capacity all day is expensive; running daytime capacity at 8 pm falls over.',
    requirements: { readRps: 12000, writeRps: 600, p99Ms: 100 },
    task: [
      'Turn on **autoscaling** for the app servers with a **maximum** that covers the peak (keep a few instances as the minimum).',
      'Protect the database with a **cache** (and replicas if needed) so it survives the peak.',
    ],
    think: ['Estimate: requests per second at peak ÷ capacity per instance, plus headroom. What headroom and why?', 'Which parts scale independently, and which can\'t scale quickly (databases)?'],
    answer: ['Peak 12,600 ÷ 1,000 = 13 instances at 100%; with ~25% headroom, a maximum of 16+. Minimum ~3 for daytime and redundancy.', 'Scale on CPU or requests per instance, and scale up ahead of the known peak (scheduled scaling) since new instances take minutes to start.', 'Databases don\'t autoscale quickly: absorb reads with a cache and replicas sized for the peak.', 'Load-test at 1.5× peak before relying on it.'],
    starter: D([C, LB, app(3), db()], web),
    solution: D([C, LB, app(3, { autoscale: true, maxInstances: 16 }), N('cache', 'cache', { hitRate: 0.9 }), db({ replicas: 1 })], [...web, 'app>cache']),
    tests: [
      test('App servers autoscale up to the peak', "var a = one('appServer'); assert(prop(a, 'autoscale') === true, 'Turn on Autoscaling on the App server.'); assert(prop(a, 'maxInstances') >= 13, 'Set the autoscaling maximum to cover the peak (12,600 req/s ÷ 1,000).');"),
      tNeed('cache', 'a Cache', 'The database is protected by a cache'),
    ],
    hints: ['Autoscaling maximum: 13 at 100%, 16 for headroom.', 'Cache at 90% hits, plus one replica.'],
  }),

  q({
    n: 25, slug: 'stale-read-after-write', topic: 'consistency', title: '"I saved it, but it shows the old value"',
    summary: 'Replicas lag behind the primary. Give users read-your-writes consistency.',
    scenario: 'Users update their profile, the save succeeds, and the next page shows the old name. Reads go to asynchronous replicas a moment behind the primary.',
    requirements: { readRps: 3000, writeRps: 100, p99Ms: 100 },
    task: [
      'Make reads see the latest write: **synchronous replication**, or **reads from the primary** (check the primary can handle the load).',
      'Keep the database under 100%.',
    ],
    think: ['Which consistency does the product actually need: for the user who made the change, or for everyone instantly?', 'What\'s the cost of each fix (write latency, primary load)?'],
    answer: ['The cause is replication lag: async replicas are ~100 ms behind.', 'Read-your-writes is usually enough: route a user\'s reads to the primary for a few seconds after they write (or pass the write\'s position and wait for a replica to catch up).', 'Synchronous replication removes lag for everyone but makes every write wait for a replica.', 'Here: sync replication with 2 replicas keeps reads spread and fresh.'],
    starter: D([C, LB, app(4), db({ replicas: 2 })], web),
    solution: D([C, LB, app(4), db({ replicas: 2, replication: 'sync' })], web),
    tests: [
      test('Reads see the latest write', "var d = one('sqlDatabase'); assert(prop(d, 'replication') === 'sync' || prop(d, 'readFrom') === 'primary', 'Use synchronous replication, or send reads to the primary only.');"),
    ],
    hints: ['Reads from the primary only: 3,000 reads on one copy is 100% before writes. Check the load.', 'Synchronous replication keeps replicas fresh.'],
  }),
];
