/**
 * System Design, Advanced level: 30 questions in three parts: partitioning, replication and
 * consistency (1–10), messaging and event-driven systems (11–18), reliability, security and
 * operations (19–30).
 */
import { D, DesignExercise, E, N, question, tNeed, tQueue, test } from './build';

type P = Record<string, number | string | boolean>;
const C = N('c', 'client');
const LB = N('lb', 'loadBalancer');
const app = (instances = 2, props: P = {}, id = 'app', label?: string) => N(id, 'appServer', { instances, ...props }, label);
const db = (props?: P, label?: string, id = 'db') => N(id, 'sqlDatabase', props, label);
const HA = { replicas: 1, failover: true };
const web = ['c>lb', 'lb>app', 'app>db'];
const q = (s: Parameters<typeof question>[1]) => question('Advanced', s);
const at = (region: string, props: P = {}) => ({ region, ...props });

/** Test: the edge(s) from blocks of type a to type b have these settings. */
const edgeHas = (a: string, b: string, cond: string, msg: string) =>
  `var es = edgesBetween('${a}', '${b}'); assert(es.length, ${JSON.stringify(`Connect ${a} → ${b}.`)}); assert(es.every(function (e) { var p = e.props; return ${cond}; }), ${JSON.stringify(msg)});`;
const dlq = test('Messages that keep failing go to a dead-letter queue', "assert(all('queue').length && all('queue').every(function (x) { return prop(x, 'dlq') === true; }), 'Turn on the dead-letter queue on every queue.');");

export const advancedQuestions: DesignExercise[] = [
  // ── Partitioning, replication and consistency ─────────────────────────
  q({
    n: 1, slug: 'distributed-kv-store', topic: 'partitioning', title: 'A distributed key-value store for profiles',
    summary: 'Partition 45,000 requests a second across nodes, keep three copies, read with a quorum.',
    scenario: 'User profiles outgrew a single SQL server: 40,000 reads and 5,000 writes a second, and losing a server must not lose data or stop reads.',
    requirements: { readRps: 40000, writeRps: 5000, p99Ms: 50, availability: 99.95 },
    task: [
      'Store profiles in a **NoSQL store** with a **partition key** (user_id) and **3 copies** of each item.',
      'Read with **quorum** consistency, so a read always overlaps the latest write\'s copies.',
      'Size the nodes and app servers for the load.',
    ],
    think: ['How does consistent hashing decide which nodes hold a key, and what moves when you add a node?', 'With N = 3 copies, why does W = 2 and R = 2 guarantee you read the latest write?'],
    answer: [
      'Partition by hash(user_id) on a consistent-hash ring with virtual nodes; adding a node moves only ~1/N of keys.',
      'N = 3 copies on different racks/zones. Quorum: W = 2, R = 2, so R + W > N and every read overlaps the latest write.',
      'Load: 40,000 reads + 5,000 writes × 3 copies = 55,000 node operations/s → 8 nodes at ~70%.',
      'Hinted handoff and read repair fix copies that missed writes while a node was down.',
    ],
    starter: D([C, LB, app(60), db({ replicas: 5 })], web),
    solution: D([C, LB, app(60), N('kv', 'nosqlStore', { nodes: 8, replicationFactor: 3, partitionKey: 'user_id', consistency: 'quorum' }, 'Profiles')], ['c>lb', 'lb>app', 'app>kv']),
    tests: [
      test('Profiles are partitioned with three copies', "var s = one('nosqlStore'); assert(s, 'Store profiles in a NoSQL store.'); assert(String(prop(s, 'partitionKey')).trim(), 'Set a partition key, e.g. user_id.'); assert(prop(s, 'replicationFactor') >= 3, 'Keep at least 3 copies of each item.');"),
      test('Reads use a quorum', "assert(prop(one('nosqlStore'), 'consistency') === 'quorum', 'Set Reads to Quorum: with 3 copies, writing 2 and reading 2 always overlaps.');"),
    ],
    hints: ['Each write costs 3 node writes: 40,000 + 15,000 = 55,000 operations/s; a node handles 10,000.', 'App servers: 45,000 ÷ 1,000 → 45 at 100%; 60 keeps them at 75%.'],
  }),

  q({
    n: 2, slug: 'hot-key', topic: 'partitioning', title: 'One hot key',
    summary: 'A viral post is read 30,000 times a second, and every read lands on one partition.',
    scenario: 'A celebrity\'s post goes viral: 30,000 reads a second for one key. Every read goes to the one partition (one node, 10,000 reads/s) holding that key, so adding nodes doesn\'t help.',
    requirements: { readRps: 30000, writeRps: 100, p99Ms: 50 },
    task: [
      'Put a **cache** with at least 95% hits and **two or more nodes** in front of the store (the hot item is copied to every cache node).',
      'Keep the reads reaching the store under one node\'s capacity (10,000/s).',
    ],
    think: ['How do you detect a hot key before it causes an outage?', 'What other fixes exist (local in-process caches, splitting the key into copies like post#1…post#10)?'],
    answer: [
      'One key = one partition: more nodes don\'t spread it. Replicate the hot item instead.',
      'Cache the post on every cache node (and in each app server\'s memory for a few seconds); 95%+ hits leaves ~1,500 reads/s for the store.',
      'Detect hot keys from per-key metrics or the cache\'s top-keys stats; pre-warm when a post trends.',
      'For hot writes (likes on that post), split the key into N sub-keys and sum on read.',
    ],
    starter: D([C, LB, app(40), N('kv', 'nosqlStore', { nodes: 10, partitionKey: 'post_id' }, 'Posts')], ['c>lb', 'lb>app', 'app>kv']),
    solution: D([C, LB, app(40), N('cache', 'cache', { nodes: 2, hitRate: 0.95, ttlSeconds: 30 }), N('kv', 'nosqlStore', { nodes: 10, partitionKey: 'post_id' }, 'Posts')], ['c>lb', 'lb>app', 'app>cache', 'app>kv']),
    tests: [
      test('A cache with 95%+ hits and two or more nodes', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Add a Cache and connect the app servers to it.'); assert(prop(c, 'hitRate') >= 0.95, 'Set the hit rate to at least 0.95.'); assert(c.copies >= 2, 'Give the cache at least 2 nodes.');"),
      test('Reads of the hot key fit on one partition', "var s = one('nosqlStore'); assert(s.load.reads <= 10000, fmt(s.load.reads) + ' reads/s reach the store, but the hot key lives on one node (10,000 reads/s). Serve it from the cache.');"),
    ],
    hints: ['30,000 × 5% misses = 1,500 reads/s reach the store.', 'The store\'s total capacity doesn\'t matter here: one key, one node.'],
  }),

  q({
    n: 3, slug: 'sharded-tenants', topic: 'partitioning', title: 'Sharding a multi-tenant database',
    summary: 'Writes outgrew one primary. Split tenants across shards by tenant_id.',
    scenario: 'A SaaS app has 5,000 customer companies (tenants): 12,000 reads and 4,000 writes a second. One primary handles about 1,000 writes a second, and replicas don\'t help with writes.',
    requirements: { readRps: 12000, writeRps: 4000, p99Ms: 100 },
    task: ['**Shard** the SQL database (8 or more shards) with **tenant_id** as the shard key.', 'Add replicas per shard if reads need them, and enough app servers.'],
    think: ['What happens to a query that needs data from every tenant (an admin report)?', 'One tenant becomes 50× bigger than the rest: what then?'],
    answer: [
      'Shard by tenant_id: every tenant\'s rows live on one shard, so normal queries never cross shards.',
      'A lookup table (tenant → shard) or consistent hashing routes requests; moving a tenant = copy, catch up, switch.',
      'Cross-tenant reports run on a separate analytics copy (change feed into a warehouse), not on the shards.',
      'A huge tenant gets its own shard (or is split by a second key).',
      'Load: 4,000 writes ÷ 8 shards = 500 per primary; reads 12,000 ÷ (8 × 2 copies) = 750 per copy.',
    ],
    starter: D([C, LB, app(20), db({ replicas: 3 })], web),
    solution: D([C, LB, app(20), db({ shards: 8, shardKey: 'tenant_id', replicas: 1 })], web),
    tests: [
      test('The database is sharded by tenant', "var d = one('sqlDatabase'); assert(prop(d, 'shards') >= 8, 'Split the database into at least 8 shards.'); assert(/tenant/i.test(String(prop(d, 'shardKey'))), 'Use tenant_id as the shard key.');"),
    ],
    hints: ['Writes: 4,000 ÷ 1,000 per primary → 4 shards at 100%; 8 gives headroom.', 'Replicas only add read capacity.'],
  }),

  q({
    n: 4, slug: 'global-users', topic: 'multi-region', title: 'Serving users worldwide',
    summary: 'Static files from a CDN, app servers in two regions, each with a local cache.',
    scenario: 'Half the users are in Europe and see slow pages: everything is served from one US region. Pages load 40 images each (50,000 static requests a second), plus 6,000 API reads and 300 writes.',
    requirements: { readRps: 6000, writeRps: 300, staticRps: 50000, p99Ms: 100 },
    task: [
      'Serve images from a **CDN** (90%+ hits) backed by **Object storage**.',
      'Run app servers in **two regions** (e.g. us-east and eu-west), each behind its own load balancer, with a **cache in each region**.',
    ],
    think: ['Where do writes go when the database primary is in one region?', 'How do users get sent to the nearest region (latency-based DNS, anycast)?'],
    answer: [
      'CDN edges near users serve images; misses go to object storage.',
      'Latency-based DNS sends each user to the nearest region; each region has app servers and a cache of hot data.',
      'One primary database (us-east) with failover; reads mostly hit regional caches. EU writes cross the ocean (~80 ms), which is acceptable for 300 writes/s.',
      'If EU writes grow, move to per-region primaries partitioned by user home region.',
    ],
    starter: D([C, LB, app(7), db({ replicas: 2, failover: true })], web),
    solution: D([
      C, N('cdn', 'cdn', { hitRate: 0.95 }), N('files', 'objectStorage'),
      N('lb1', 'loadBalancer', at('us-east')), N('lb2', 'loadBalancer', at('eu-west')),
      app(4, at('us-east'), 'app1', 'App servers (US)'), app(4, at('eu-west'), 'app2', 'App servers (EU)'),
      N('cache1', 'cache', at('us-east', { hitRate: 0.8 }), 'Cache (US)'), N('cache2', 'cache', at('eu-west', { hitRate: 0.8 }), 'Cache (EU)'),
      db({ replicas: 2, failover: true, region: 'us-east' }),
    ], ['c>cdn', 'cdn>files', 'c>lb1', 'c>lb2', 'lb1>app1', 'lb2>app2', 'app1>cache1', 'app2>cache2', 'app1>db', 'app2>db']),
    tests: [
      test('Images come from a CDN', "var c = one('cdn'); assert(c && linked('client', 'cdn'), 'Add a CDN and connect the Client to it.'); assert(prop(c, 'hitRate') >= 0.9, 'Set the CDN hit rate to at least 0.9.'); assert(linked('cdn', 'objectStorage'), 'Connect CDN → Object storage for misses.');"),
      test('App servers run in two regions', "assert(regions('appServer').length >= 2, 'Run app servers in at least two regions (set Region on each).'); assert(regions('loadBalancer').length >= 2, 'Give each region its own load balancer.');"),
      test('Each region has its own cache', "assert(regions('cache').length >= 2, 'Add a cache in each region.');"),
    ],
    hints: ['Duplicate the load balancer, app servers and cache, and set each copy\'s Region.', 'The Client splits traffic between the two load balancers.'],
  }),

  q({
    n: 5, slug: 'shopping-cart', topic: 'consistency', title: 'A shopping cart that never loses an item',
    summary: 'Highly available writes, with concurrent changes merged instead of overwritten.',
    scenario: 'Customers add items from several devices; during a network blip two copies of a cart can accept changes at once. With last-write-wins, items silently disappear.',
    requirements: { readRps: 6000, writeRps: 2000, p99Ms: 50, availability: 99.95 },
    task: ['Keep carts in a **NoSQL store** partitioned by **user_id**.', 'Merge concurrent changes with **CRDTs** (or detect them with **version vectors**) instead of last-write-wins.'],
    think: ['An item is added on one device and removed on another at the same moment: what should the cart show?', 'Why is availability more important than strict consistency for a cart, but not for payment?'],
    answer: [
      'Cart = an observed-remove set (OR-Set CRDT) of items with quantities; copies merge automatically and never lose an add.',
      'Concurrent add + remove: the add wins (the customer can remove it again), which is the safe choice for sales.',
      'Writes go to any copy (always available); the cart converges within seconds.',
      'Checkout re-reads the cart and validates prices and stock with strong consistency.',
    ],
    starter: D([C, LB, app(10), N('carts', 'nosqlStore', { nodes: 3, partitionKey: 'user_id' }, 'Carts')], ['c>lb', 'lb>app', 'app>carts']),
    solution: D([C, LB, app(10), N('carts', 'nosqlStore', { nodes: 3, partitionKey: 'user_id', conflicts: 'crdt' }, 'Carts')], ['c>lb', 'lb>app', 'app>carts']),
    tests: [
      test('Carts are partitioned by user', "var s = one('nosqlStore'); assert(s && /user/i.test(String(prop(s, 'partitionKey'))), 'Store carts in a NoSQL store with partition key user_id.');"),
      test('Concurrent changes are merged, not overwritten', "assert(prop(one('nosqlStore'), 'conflicts') !== 'last-write-wins', 'Set Concurrent write conflicts to CRDTs (or Version vectors).');"),
    ],
    hints: ['One setting on the NoSQL store.', 'Load: 6,000 + 2,000 × 3 = 12,000 node operations on 3 nodes.'],
  }),

  q({
    n: 6, slug: 'counters-at-scale', topic: 'partitioning', title: 'Like and view counters at scale',
    summary: '20,000 increments a second on a few popular posts. Buffer, batch and spread the counts.',
    scenario: 'Every like and view increments a counter row in SQL: 20,000 increments a second, mostly on a few popular posts. The rows are locked constantly and the database falls over.',
    requirements: { readRps: 20000, writeRps: 20000, p99Ms: 100 },
    task: [
      'Send increments through a **queue** to **workers** that batch them into a **NoSQL store**.',
      'Use a partition key that **spreads one post\'s count over several items** (e.g. post_id#shard), and read counts through a **cache**.',
    ],
    think: ['Does a like count need to be exact and instant?', 'How do you prevent one user liking twice?'],
    answer: [
      'Counts can lag a few seconds and be approximate on screen; the likes table (user_id, post_id UNIQUE) is the source of truth for "did I like it".',
      'Increments → queue → workers sum per post per second → one write per post per batch.',
      'Sharded counter: post_id#0…#15, each incremented independently; reads sum the shards (cached for a few seconds).',
      'Views can be sampled or estimated (HyperLogLog for unique viewers).',
    ],
    starter: D([C, LB, app(50), db({ replicas: 3 })], web),
    solution: D([C, LB, app(50), N('cache', 'cache', { hitRate: 0.95, nodes: 2 }), N('q', 'queue', { partitions: 5 }), N('w', 'worker', { instances: 12, jobRate: 2000 }), N('counts', 'nosqlStore', { nodes: 8, partitionKey: 'post_id#shard' }, 'Counters')],
      ['c>lb', 'lb>app', 'app>cache', E('app>counts', { traffic: 'reads' }), 'app>q', 'q>w', 'w>counts']),
    tests: [
      test('Increments are buffered in a queue and applied by workers', "assert(linked('appServer', 'queue') && linked('queue', 'worker') && linked('worker', 'nosqlStore'), 'App server → Queue → Worker → NoSQL store.'); assert(!has('sqlDatabase') || one('sqlDatabase').load.writes === 0, 'Increments shouldn\\'t hit the SQL database.');"),
      test('One post\'s count is spread over several items', "var s = one('nosqlStore'); assert(s && /shard|#|bucket/i.test(String(prop(s, 'partitionKey'))), 'Use a partition key like post_id#shard, so one popular post\\'s count is split across items.');"),
      tNeed('cache', 'a Cache', 'Counts are read through a cache'),
      tQueue,
    ],
    hints: ['Queue: 20,000 ÷ 5,000 per partition → 4 partitions at 100%; 5 for headroom.', 'NoSQL: 20,000 writes × 3 copies + 1,000 reads ≈ 61,000 operations/s.'],
  }),

  q({
    n: 7, slug: 'unique-ids', topic: 'partitioning', title: 'Unique IDs without a bottleneck',
    summary: 'One shared counter can\'t scale or survive failure. Generate sortable IDs anywhere.',
    scenario: 'Every new record (20,000 a second) gets its ID from one auto-increment counter on one server. It\'s a bottleneck and a single point of failure.',
    requirements: { readRps: 1000, writeRps: 20000, p99Ms: 50 },
    task: ['Switch the **ID generator** to **time + machine ID + sequence** (Snowflake-style) IDs.', 'Run **two or more** ID generator instances.'],
    think: ['Why might you prefer time-sortable IDs over random UUIDs (index locality, sorting)?', 'What happens if a machine\'s clock jumps backwards?'],
    answer: [
      '64-bit IDs: 41 bits of milliseconds + 10 bits machine ID + 12 bits sequence → 4,096 IDs per ms per machine, no coordination.',
      'Time-ordered IDs keep B-tree inserts at the end of the index (fast) and sort by creation time.',
      'Machine IDs are assigned at start-up (from config or a lease); clocks going backwards → wait until time catches up, or refuse.',
      'UUIDv4 needs no service at all but is random (index fragmentation); UUIDv7 is a time-ordered alternative.',
    ],
    starter: D([C, LB, app(27), N('ids', 'idService'), N('kv', 'nosqlStore', { nodes: 8 }, 'Records')], ['c>lb', 'lb>app', 'app>ids', 'app>kv']),
    solution: D([C, LB, app(27), N('ids', 'idService', { scheme: 'snowflake', instances: 2 }), N('kv', 'nosqlStore', { nodes: 8 }, 'Records')], ['c>lb', 'lb>app', 'app>ids', 'app>kv']),
    standard: ['load', 'latency', 'spof'],
    tests: [
      test('IDs are generated without a shared counter', "assert(prop(one('idService'), 'scheme') === 'snowflake', 'Set the ID scheme to Time + machine ID + sequence.');"),
    ],
    hints: ['Two settings on the ID generator: scheme and instances.', 'With Snowflake IDs, instances need no coordination.'],
  }),

  q({
    n: 8, slug: 'flash-sale-inventory', topic: 'consistency', title: 'A flash sale without overselling',
    summary: '1,000 units, 6,000 shoppers a second. Never sell the same unit twice.',
    scenario: 'A flash sale: 1,000 units of a product, 6,000 product-page reads and 500 purchase attempts a second. Last time, 1,140 units were sold: concurrent updates overwrote each other\'s stock decrements.',
    requirements: { readRps: 6000, writeRps: 500, p99Ms: 100, availability: 99.9 },
    task: [
      'Make stock decrements safe: **row locks** or **optimistic** concurrency on the SQL database.',
      'Serve the product page from a **cache** (the shown stock may lag a little); purchases go to the database.',
      'Remove single points of failure.',
    ],
    think: ['UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0: why is this one statement safe?', 'How would you handle a sale with 100,000 purchase attempts a second (queue the buyers, pre-allocate tokens)?'],
    answer: [
      'Atomic conditional update: UPDATE … SET qty = qty − 1 WHERE id = ? AND qty > 0; 0 rows updated = sold out. Row locks or a version number make read-then-write safe too.',
      'The order and the decrement happen in one transaction; payment then confirms or releases the reservation (with a timeout).',
      'Product pages read cached stock ("only a few left"); only purchases need the exact count.',
      'Bigger sales: a queue of buyers, or pre-split stock into tokens in a fast store.',
    ],
    starter: D([C, LB, app(8), db({ ...HA })], web),
    solution: D([C, LB, app(8), N('cache', 'cache', { hitRate: 0.9, nodes: 2, ttlSeconds: 5 }), db({ ...HA, concurrency: 'locking' })], [...web, 'app>cache']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('Stock decrements can\'t overwrite each other', "assert(prop(one('sqlDatabase'), 'concurrency') !== 'last-write-wins', 'Set Concurrent updates to Row locks or Optimistic.');"),
      tNeed('cache', 'a Cache', 'Product pages are served from a cache'),
    ],
    hints: ['Without a cache, 6,000 reads ÷ 2 copies = 3,000 per copy: full before any writes.', 'Cache TTL can be short (5 s): it still absorbs most reads.'],
  }),

  q({
    n: 9, slug: 'multi-region-conflicts', topic: 'consistency', title: 'Multi-region writes and conflicts',
    summary: 'Both regions accept writes. Detect conflicting edits and keep both versions.',
    scenario: 'A notes app runs in us-east and eu-west, and each region accepts writes to its own NoSQL store, replicated to the other. When the same note is edited in both regions, one edit vanishes.',
    requirements: { readRps: 4000, writeRps: 1000, p99Ms: 50 },
    task: [
      'Two regions, each with a load balancer, app servers and a **NoSQL store**; **replicate** between the stores (connect one store to the other).',
      'Set conflicts to **version vectors** (detect, keep both, merge) or **CRDTs** on both stores.',
    ],
    think: ['What does a version vector record, and how does it tell "concurrent" apart from "newer"?', 'How would the app show a conflict to the user?'],
    answer: [
      'Each copy carries a version vector {us: 3, eu: 2}; if neither vector dominates the other, the edits were concurrent → a conflict.',
      'Keep both versions (siblings); the app merges automatically where it can (different fields) or asks the user ("Two versions of this note").',
      'Last-write-wins by timestamp silently drops one edit, and clocks disagree across regions.',
      'Text that many people edit together is better as a CRDT document.',
    ],
    starter: D([C, N('lb1', 'loadBalancer', at('us-east')), N('lb2', 'loadBalancer', at('eu-west')), app(3, at('us-east'), 'app1', 'App servers (US)'), app(3, at('eu-west'), 'app2', 'App servers (EU)'),
      N('kv1', 'nosqlStore', at('us-east'), 'Notes (US)'), N('kv2', 'nosqlStore', at('eu-west'), 'Notes (EU)')],
      ['c>lb1', 'c>lb2', 'lb1>app1', 'lb2>app2', 'app1>kv1', 'app2>kv2', 'kv1>kv2']),
    solution: D([C, N('lb1', 'loadBalancer', at('us-east')), N('lb2', 'loadBalancer', at('eu-west')), app(3, at('us-east'), 'app1', 'App servers (US)'), app(3, at('eu-west'), 'app2', 'App servers (EU)'),
      N('kv1', 'nosqlStore', at('us-east', { conflicts: 'version-vectors' }), 'Notes (US)'), N('kv2', 'nosqlStore', at('eu-west', { conflicts: 'version-vectors' }), 'Notes (EU)')],
      ['c>lb1', 'c>lb2', 'lb1>app1', 'lb2>app2', 'app1>kv1', 'app2>kv2', 'kv1>kv2']),
    tests: [
      test('Stores in two regions replicate to each other', "assert(regions('nosqlStore').length >= 2, 'Put a NoSQL store in each region.'); assert(linked('nosqlStore', 'nosqlStore'), 'Connect one region\\'s store to the other to replicate.');"),
      test('Conflicting edits are detected or merged', "assert(all('nosqlStore').every(function (s) { return prop(s, 'conflicts') !== 'last-write-wins'; }), 'Set Concurrent write conflicts to Version vectors (or CRDTs) on every store.');"),
    ],
    hints: ['Change one setting on each store.', 'The replication connection is drawn one way here; real systems replicate both ways.'],
  }),

  q({
    n: 10, slug: 'online-migration', topic: 'data', title: 'Migrating to a new database with no downtime',
    summary: 'Copy the data, stream every change, switch reads gradually, keep a way back.',
    scenario: 'You\'re moving a busy table from the old SQL database to a new NoSQL store. You can\'t stop the site, and you must be able to roll back if the new store misbehaves.',
    requirements: { readRps: 3000, writeRps: 300, p99Ms: 100 },
    task: [
      'Stream every change from the old database to the new store (**change data capture**: connect SQL database → NoSQL store).',
      'Turn on **continuous backups** on the old database, and roll out the code that switches reads with **canary** or **blue-green** deployments.',
    ],
    think: ['List the phases: backfill, catch up, dual-read and compare, switch reads, switch writes, retire.', 'How do you know the copies match before switching?'],
    answer: [
      'Phase 1: start CDC from the old database\'s log, then backfill existing rows; CDC keeps the new store up to date.',
      'Phase 2: shadow reads: read both, compare, log differences, fix the mapping.',
      'Phase 3: switch reads behind a flag (1% → 10% → 100%); then switch writes (the old store keeps receiving changes back for rollback).',
      'Phase 4: after weeks with no rollback, stop the old path. Backups and the flag make every step reversible.',
    ],
    starter: D([C, LB, app(4), db(HA, 'Old database'), N('new', 'nosqlStore', {}, 'New store')], web),
    solution: D([C, LB, app(4, { deploy: 'canary' }), db({ ...HA, backups: 'continuous' }, 'Old database'), N('new', 'nosqlStore', {}, 'New store')], [...web, 'db>new']),
    tests: [
      test('Changes stream from the old database to the new store', "assert(linked('sqlDatabase', 'nosqlStore'), 'Connect SQL database → NoSQL store, so every change is copied (change data capture).');"),
      test('The old database can be restored to any point', "assert(prop(one('sqlDatabase'), 'backups') === 'continuous', 'Set Backups: Continuous on the old database.');"),
      test('The switch is rolled out gradually', "var d = prop(one('appServer'), 'deploy'); assert(d === 'canary' || d === 'blue-green', 'Set the App server\\'s Deployments to Canary or Blue-green.');"),
    ],
    hints: ['A connection between two stores is replication (it carries writes).', 'Deployments is an App server setting.'],
  }),

  // ── Messaging and event-driven systems ─────────────────────────────────
  q({
    n: 11, slug: 'ordered-events', topic: 'events', title: 'Processing order events in order',
    summary: 'Order status events must be applied in order per order, at 10,000 events a second.',
    scenario: 'Order status events (created, paid, shipped, delivered) arrive at 10,000 a second. Consumers process them in parallel, so "shipped" is sometimes applied before "paid" and orders end up in the wrong state.',
    requirements: { readRps: 2000, writeRps: 10000, p99Ms: 100 },
    task: [
      'Keep events **in order per key** with **order_id** as the ordering key.',
      'Use enough **partitions** for 10,000 events/s (ordering holds within a partition), and enough workers.',
    ],
    think: ['Why does per-key ordering scale while one global order doesn\'t?', 'A consumer crashes mid-partition: what happens to ordering on redelivery?'],
    answer: [
      'Partition by order_id: all events for one order go to one partition and are consumed in order; different orders run in parallel.',
      'Global order means one partition and one consumer: it can\'t scale past one machine.',
      'Consumers also check sequence numbers (ignore an event older than the stored state) so redeliveries are harmless.',
      'Partitions: 10,000 ÷ 5,000 → 2 at 100%; 3 for headroom. Consumers ≤ partitions per group for ordering.',
    ],
    starter: D([C, LB, app(15), N('q', 'queue'), N('w', 'worker', { instances: 25, jobRate: 500 }), N('orders', 'nosqlStore', { nodes: 4 }, 'Orders')],
      ['c>lb', 'lb>app', E('app>orders', { traffic: 'reads' }), 'app>q', 'q>w', 'w>orders']),
    solution: D([C, LB, app(15), N('q', 'queue', { partitions: 3, ordering: 'per-key', orderingKey: 'order_id' }), N('w', 'worker', { instances: 25, jobRate: 500 }), N('orders', 'nosqlStore', { nodes: 4 }, 'Orders')],
      ['c>lb', 'lb>app', E('app>orders', { traffic: 'reads' }), 'app>q', 'q>w', 'w>orders']),
    tests: [
      test('Events stay in order per order', "var x = one('queue'); assert(prop(x, 'ordering') === 'per-key', 'Set the queue\\'s Ordering to In order per key.'); assert(/order/i.test(String(prop(x, 'orderingKey'))), 'Set the ordering key to order_id.');"),
      tQueue,
    ],
    hints: ['10,000 events ÷ 5,000 per partition → at least 2 partitions.', 'Global order would force a single partition.'],
  }),

  q({
    n: 12, slug: 'idempotent-consumers', topic: 'events', title: 'Idempotent consumers',
    summary: 'Messages are delivered at least once. Make processing a duplicate harmless.',
    scenario: 'The queue delivers each message at least once; after a consumer crash, some messages arrive twice. Customers got two shipping emails, and a few refunds were paid twice.',
    requirements: { writeRps: 1000, p99Ms: 100 },
    task: [
      'Record processed message ids in the database with a **unique constraint** on the message id.',
      'Send an **idempotency key** on Worker → Refund provider, so a repeated refund has no effect.',
    ],
    think: ['Why can\'t the queue just guarantee exactly-once delivery?', 'In what order do you write the "processed" record and do the work?'],
    answer: [
      'processed_messages(message_id UNIQUE, processed_at): insert it in the same transaction as the database change; a duplicate fails the insert and is skipped.',
      'For external calls, pass the message id as the idempotency key: the provider returns the first result for a repeat.',
      'Exactly-once delivery is impossible across a network (the ack can be lost); exactly-once effect = at-least-once + idempotent processing.',
      'Keep processed ids for longer than the queue\'s redelivery window.',
    ],
    starter: D([C, LB, app(2), N('q', 'queue'), N('w', 'worker', { instances: 25 }), db(HA), N('refunds', 'externalService', { capacity: 5000 }, 'Refund provider')],
      ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>db', 'w>refunds']),
    solution: D([C, LB, app(2), N('q', 'queue'), N('w', 'worker', { instances: 25 }), db({ ...HA, uniqueKeys: 'message_id' }), N('refunds', 'externalService', { capacity: 5000 }, 'Refund provider')],
      ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>db', E('w>refunds', { idempotencyKey: true })]),
    tests: [
      test('Processed messages are recorded once', "assert(/message|event/i.test(String(prop(one('sqlDatabase'), 'uniqueKeys'))), 'Set a unique constraint on message_id in the SQL database.');"),
      test('Refunds carry an idempotency key', edgeHas('worker', 'externalService', 'p.idempotencyKey === true', 'Turn on Sends an idempotency key on Worker → Refund provider.')),
      tQueue,
    ],
    hints: ['Unique constraint is a SQL database setting.', 'Idempotency key is a connection setting.'],
  }),

  q({
    n: 13, slug: 'transactional-outbox', topic: 'events', title: 'Never lose an event: the outbox',
    summary: 'Saving an order and publishing "order placed" must both happen or neither.',
    scenario: 'The order service saves the order, then publishes an "order placed" event. If it crashes between the two, the order exists but no email or shipment follows; if publishing succeeds but the save fails, a ghost order ships.',
    requirements: { readRps: 2000, writeRps: 500, p99Ms: 100 },
    task: [
      'Stop publishing from the app. Write the event to an **outbox table** in the same transaction, and let the **database feed the queue** (connect SQL database → Queue).',
      'Consumers call the email provider with an **idempotency key** (the relay can publish twice).',
    ],
    think: ['Why is "write to the database, then publish" unsafe even with retries?', 'Polling the outbox table vs reading the database log (CDC): trade-offs?'],
    answer: [
      'In one transaction: INSERT order; INSERT outbox(event_id, type, payload). Either both commit or neither.',
      'A relay (CDC on the log, or a poller) publishes outbox rows to the queue and marks them sent.',
      'The relay may publish twice after a crash, so consumers dedupe by event_id.',
      'CDC: low latency, no polling load; polling: simpler, works everywhere.',
    ],
    starter: D([C, LB, app(3), db({ replicas: 2 }), N('q', 'queue'), N('w', 'worker', { instances: 12 }), N('mail', 'externalService', { capacity: 5000 }, 'Email provider')],
      [...web, 'app>q', 'q>w', 'w>mail']),
    solution: D([C, LB, app(3), db({ replicas: 2 }), N('q', 'queue'), N('w', 'worker', { instances: 12 }), N('mail', 'externalService', { capacity: 5000 }, 'Email provider')],
      [...web, 'db>q', 'q>w', E('w>mail', { idempotencyKey: true })]),
    tests: [
      test('Events are published from the database, not the app', "assert(!linked('appServer', 'queue'), 'Remove App server → Queue: the app writes the event to the outbox table instead.'); assert(linked('sqlDatabase', 'queue'), 'Connect SQL database → Queue (the outbox relay).');"),
      test('Consumers ignore duplicates', edgeHas('worker', 'externalService', 'p.idempotencyKey === true', 'Turn on Sends an idempotency key on Worker → Email provider.')),
      tQueue,
    ],
    hints: ['A connection from a store to a queue is a change feed: it carries every write.', 'Look at the outbox figure in the notes.'],
  }),

  q({
    n: 14, slug: 'booking-saga', topic: 'workflows', title: 'A travel booking saga',
    summary: 'Book a flight, a hotel and a car across three services, and undo cleanly if one fails.',
    scenario: 'A trip books a flight, a hotel and a car from three partner services, called one after another inside the request. If the car fails, the flight and hotel stay booked and the customer is charged for half a trip.',
    requirements: { writeRps: 200, readRps: 1000, p99Ms: 150 },
    task: [
      'Run the booking as a **saga** from **workers** fed by a **queue** (a dead-letter queue for stuck sagas).',
      'Every partner call carries an **idempotency key** with **retries** and **backoff**; the saga\'s state lives in the database.',
    ],
    think: ['Write the compensation for each step.', 'Orchestration (one coordinator) vs choreography (services react to events): which is easier to follow here?'],
    answer: [
      'Steps: book flight → book hotel → book car → confirm. Compensations: cancel car, cancel hotel, cancel flight, in reverse order.',
      'An orchestrator (the workers) stores saga state (step, status) in the database, so a crash resumes where it stopped.',
      'Each call has an idempotency key (saga id + step): retries never double-book.',
      'If a compensation keeps failing, the saga goes to the dead-letter queue and a person resolves it.',
    ],
    starter: D([C, LB, app(4), db(HA), N('fl', 'externalService', { capacity: 2000 }, 'Flights'), N('ho', 'externalService', { capacity: 2000 }, 'Hotels'), N('car', 'externalService', { capacity: 2000 }, 'Cars')],
      [...web, 'app>fl', 'app>ho', 'app>car']),
    solution: D([C, LB, app(4), db(HA), N('q', 'queue', { dlq: true }), N('w', 'worker', { instances: 6 }, 'Saga orchestrator'),
      N('fl', 'externalService', { capacity: 2000 }, 'Flights'), N('ho', 'externalService', { capacity: 2000 }, 'Hotels'), N('car', 'externalService', { capacity: 2000 }, 'Cars')],
      [...web, 'app>q', 'q>w', 'w>db', ...['fl', 'ho', 'car'].map(t => E(`w>${t}`, { idempotencyKey: true, retries: 3, backoff: true }))]),
    tests: [
      test('The request doesn\'t call partners directly', "assert(!reaches('appServer', 'externalService', { sync: true }), 'Remove App server → partner connections; the saga runs in workers.');"),
      test('Partner calls are safe to retry', edgeHas('worker', 'externalService', 'p.idempotencyKey === true && p.retries >= 1 && p.backoff === true', 'On every Worker → partner connection, set Retries, Exponential backoff and Sends an idempotency key.') + " assert(edgesBetween('worker', 'externalService').length >= 3, 'Connect the workers to all three partners.');"),
      test('Saga state is saved', "assert(linked('worker', 'sqlDatabase'), 'Connect Worker → SQL database to store each saga\\'s progress.');"),
      dlq, tQueue,
    ],
    hints: ['200 bookings ÷ 50 per worker → 4 workers at 100%.', 'Three connections from the workers, each with the same three settings.'],
  }),

  q({
    n: 15, slug: 'backlog-recovery', topic: 'queues', title: 'Recovering from a huge backlog',
    summary: 'Consumers were down for 5 hours: 36 million messages wait. Drain them within an hour.',
    scenario: 'A bad deploy stopped the consumers for 5 hours. 36 million messages are waiting, and 2,000 more arrive every second. The business wants the backlog gone within an hour.',
    requirements: { writeRps: 2000, p99Ms: 100 },
    task: [
      'Make the queue drain at least **12,000 messages a second** (2,000 new + 36 million ÷ 3,600 s): more **workers** and **partitions**.',
      'Size the store the workers write to for the faster drain.',
    ],
    think: ['Which downstream systems will feel 6× the usual traffic while you drain?', 'Should some old messages be dropped (expired notifications) instead of processed?'],
    answer: [
      'Drain rate needed: 2,000 + 36,000,000 ÷ 3,600 = 12,000/s. Workers: 12,000 ÷ 100 = 120; partitions ≥ 3 (and ≥ the consumers you need in parallel).',
      'Downstream gets 12,000 writes/s while draining: scale the store first, or rate-limit the drain to what it can take.',
      'Skip what\'s no longer useful (expired notifications); process the rest oldest-first.',
      'Prevention: alert on queue age, not just depth; keep retention well above your worst outage.',
    ],
    starter: D([C, LB, app(3), N('q', 'queue'), N('w', 'worker', { instances: 30, jobRate: 100 }), N('store', 'nosqlStore', { nodes: 2 })], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>store']),
    solution: D([C, LB, app(3), N('q', 'queue', { partitions: 4 }), N('w', 'worker', { instances: 120, jobRate: 100 }), N('store', 'nosqlStore', { nodes: 6 })], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>store']),
    tests: [
      test('The queue drains 12,000 messages a second', "var x = one('queue'); assert(x.drainRate >= 12000, 'The workers finish ' + fmt(x.drainRate) + ' messages/s; you need 12,000 to clear the backlog in an hour. Add workers.'); assert(prop(x, 'partitions') >= 3, 'Use at least 3 partitions: 12,000 messages/s ÷ 5,000 per partition.');"),
      test('The store can take the drain', "var s = one('nosqlStore'); assert(prop(s, 'nodes') * 10000 >= 36000, 'While draining, workers write 12,000 items/s × 3 copies = 36,000 operations/s. Add NoSQL nodes.');"),
      tQueue,
    ],
    hints: ['120 workers × 100 jobs/s = 12,000/s.', 'NoSQL: 36,000 operations ÷ 10,000 per node → 4 at least.'],
  }),

  q({
    n: 16, slug: 'change-data-capture', topic: 'events', title: 'Keeping search in sync with change data capture',
    summary: 'Stop dual writes. Feed the search index from the database\'s change stream.',
    scenario: 'The app writes each product to SQL and then to the search index. When the second write fails, search shows deleted products or misses new ones, and nobody notices for days.',
    requirements: { readRps: 4000, writeRps: 400, p99Ms: 100 },
    task: [
      'The app writes only to the database. The database\'s **change feed** goes to a **queue**; **workers** update the **Search index**.',
      'The app still **reads** from the search index for searches.',
    ],
    think: ['How long can search lag behind the database, and how would you measure it?', 'How do you rebuild the index from scratch?'],
    answer: [
      'CDC reads the database log: every committed change, in order, exactly as stored. No dual-write gaps.',
      'Workers apply changes idempotently (upsert by id with the row\'s version, delete on delete).',
      'Lag is typically < 1 s; monitor it (now − last applied change time).',
      'Rebuild: snapshot into a new index while CDC buffers, then catch up and swap an alias.',
    ],
    starter: D([C, LB, app(5), db(), N('search', 'searchIndex', { instances: 3 })], ['c>lb', 'lb>app', 'app>db', 'app>search']),
    solution: D([C, LB, app(5), db(), N('q', 'queue'), N('w', 'worker', { instances: 10 }), N('search', 'searchIndex', { instances: 3 })],
      ['c>lb', 'lb>app', E('app>db', { traffic: 'writes' }), E('app>search', { traffic: 'reads' }), 'db>q', 'q>w', 'w>search']),
    tests: [
      test('The app doesn\'t write to the search index', "var es = edgesBetween('appServer', 'searchIndex'); assert(es.length, 'Keep App server → Search index for searches.'); assert(es.every(function (e) { return e.flow.writes === 0; }), 'Set App server → Search index to carry Reads only: writes reach it through the change feed.');"),
      test('Changes flow Database → Queue → Workers → Search index', "assert(linked('sqlDatabase', 'queue') && linked('queue', 'worker') && linked('worker', 'searchIndex'), 'Connect SQL database → Queue → Worker → Search index.');"),
      tQueue,
    ],
    hints: ['Set Carries on the two App server connections: Writes to the database, Reads to search.', 'A connection from a store to a queue carries its writes (the change feed).'],
  }),

  q({
    n: 17, slug: 'event-replay', topic: 'events', title: 'Rebuilding a view by replaying events',
    summary: 'A bug corrupted a read model. Keep events long enough, and archived, to rebuild it.',
    scenario: 'A bug in the projection that builds account summaries went unnoticed for 4 days. The events are only kept for 24 hours, so the summaries can\'t be rebuilt.',
    requirements: { writeRps: 3000, p99Ms: 100 },
    task: [
      'Keep messages in the queue for **at least 7 days** (168 hours).',
      'Add a second consumer that **archives every event to Object storage**, so you can replay any history.',
    ],
    think: ['What makes a projection safe to rebuild (deterministic, idempotent)?', 'How do you rebuild without taking the current view offline?'],
    answer: [
      'Events are the source of truth; projections are disposable views derived from them.',
      'Retention ≥ 7 days in the stream for quick replays; an archive in object storage (partitioned by date) for full history.',
      'Rebuild into a new table from offset 0 (or the archive), catch up to live, then switch reads.',
      'Projections must be deterministic and idempotent (upsert by event id/version).',
    ],
    starter: D([C, LB, app(4), N('q', 'queue'), N('w', 'worker', { instances: 40, jobRate: 100 }, 'Projection'), N('view', 'nosqlStore', {}, 'Account summaries')], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>view']),
    solution: D([C, LB, app(4), N('q', 'queue', { retentionHours: 168 }), N('w', 'worker', { instances: 40, jobRate: 100 }, 'Projection'), N('view', 'nosqlStore', {}, 'Account summaries'), N('arch', 'worker', { instances: 4, jobRate: 1000 }, 'Archiver'), N('files', 'objectStorage', {}, 'Event archive')],
      ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>view', 'q>arch', 'arch>files']),
    tests: [
      test('Events are kept for at least a week', "assert(prop(one('queue'), 'retentionHours') >= 168, 'Set the queue to keep messages for at least 168 hours.');"),
      test('Every event is archived', "assert(reaches('queue', 'objectStorage'), 'Add a consumer that writes events to Object storage (Queue → Worker → Object storage).');"),
      tQueue,
    ],
    hints: ['Each consumer gets its share; the queue drains at the sum of their speeds.', 'Retention is a queue setting.'],
  }),

  q({
    n: 18, slug: 'ledger', topic: 'events', title: 'A payments ledger',
    summary: 'Per-account ordering, append-only entries, no duplicates and point-in-time recovery.',
    scenario: 'A wallet app moves money between accounts: 2,000 transfers a second. Balances must never go wrong: no lost, duplicated or reordered entries, and full history for audits.',
    requirements: { writeRps: 2000, p99Ms: 100 },
    task: [
      'Process transfers from a queue **in order per account** (ordering key account_id).',
      'Write to a **sharded**, **append-only** ledger database with a **unique constraint** on the transfer id and **continuous backups**.',
    ],
    think: ['Why double-entry (a debit and a credit row per transfer) instead of updating balances?', 'A transfer between accounts on different shards: how do you keep both sides consistent?'],
    answer: [
      'entries(transfer_id, account_id, amount, direction, at) append-only; balances are derived (sum, or a cached running total).',
      'Double-entry: debit + credit always sum to zero, which makes errors detectable.',
      'Per-account ordering + a unique transfer_id: no reordering, no duplicates.',
      'Cross-shard: write the debit, then the credit via a saga/outbox, each idempotent; reconcile daily.',
    ],
    starter: D([C, LB, app(3), N('q', 'queue'), N('w', 'worker', { instances: 50 }), db(HA, 'Ledger')], ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>db']),
    solution: D([C, LB, app(3), N('q', 'queue', { ordering: 'per-key', orderingKey: 'account_id' }), N('w', 'worker', { instances: 50 }), db({ ...HA, shards: 4, shardKey: 'account_id', appendOnly: true, uniqueKeys: 'transfer_id', backups: 'continuous' }, 'Ledger')],
      ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>db']),
    tests: [
      test('Transfers are processed in order per account', "var x = one('queue'); assert(prop(x, 'ordering') === 'per-key' && /account/i.test(String(prop(x, 'orderingKey'))), 'Set Ordering: In order per key, with ordering key account_id.');"),
      test('The ledger is append-only, deduplicated and recoverable', "var d = one('sqlDatabase'); assert(prop(d, 'appendOnly') === true, 'Make the ledger append-only.'); assert(/transfer/i.test(String(prop(d, 'uniqueKeys'))), 'Add a unique constraint on transfer_id.'); assert(prop(d, 'backups') === 'continuous', 'Set Backups: Continuous.');"),
      test('Writes are spread over shards', "var d = one('sqlDatabase'); assert(prop(d, 'shards') >= 2 && String(prop(d, 'shardKey')).trim(), 'Shard the ledger (for example by account_id): one primary takes 1,000 writes/s.');"),
      tQueue,
    ],
    hints: ['2,000 writes ÷ 1,000 per primary → at least 2 shards; 4 for headroom.', 'Ordering per key is a queue setting.'],
  }),

  // ── Reliability, security and operations ──────────────────────────────
  q({
    n: 19, slug: 'redundancy-everywhere', topic: 'reliability', title: 'Redundancy at every layer',
    summary: 'Hit 99.95% by removing every single point of failure, layer by layer.',
    scenario: 'A booking platform promises 99.95% availability. Its auth service, app server, cache and database each run as one copy.',
    requirements: { readRps: 3000, writeRps: 300, p99Ms: 100, availability: 99.95 },
    task: ['Give **every** layer a second copy: auth service, app servers, cache nodes, database (replica + failover).', 'Check the availability estimate.'],
    think: ['Why do availabilities multiply along a path, and what does that mean for long call chains?', 'What fails together (same rack, same zone) and how do you spread copies?'],
    answer: [
      'Series: multiply. Five 99.9% blocks in a row ≈ 99.5%. Parallel copies: 1 − (1 − a)ⁿ.',
      'Two auth instances, four app servers, a two-node cache, a database with a replica and automatic failover.',
      'Spread copies across availability zones; one zone failing must leave enough capacity (N+1).',
      'Remaining risk: the region itself, and bad deploys: canaries and fast rollback.',
    ],
    starter: D([C, LB, app(1), N('auth', 'authService'), N('cache', 'cache'), db()], [...web, 'app>auth', 'app>cache']),
    solution: D([C, LB, app(4), N('auth', 'authService', { instances: 2 }), N('cache', 'cache', { nodes: 2 }), db(HA)], [...web, 'app>auth', 'app>cache']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('The cache has at least two nodes', "assert(one('cache').copies >= 2, 'Give the cache two nodes: a cold cache after a failure sends every read to the database.');"),
    ],
    hints: ['If the cache fails, reads fall through to the database (the checks count that as still working), but a cold cache can overload it. Give it two nodes anyway.', 'The database needs a replica and automatic failover.'],
  }),

  q({
    n: 20, slug: 'regional-failover', topic: 'multi-region', title: 'Surviving a regional outage at 99.99%',
    summary: 'A whole region can go down. Run two, replicate data across them, fail over automatically.',
    scenario: 'A cloud region outage took the product offline for 6 hours. The new target is 99.99% (about 52 minutes of downtime a year), which one region can\'t deliver.',
    requirements: { readRps: 4000, writeRps: 500, p99Ms: 100, availability: 99.99 },
    task: [
      'Run the full stack in **two regions** (load balancer, app servers, database).',
      '**Replicate** the database across regions (connect one region\'s database to the other\'s), with failover in each.',
    ],
    think: ['Active-active vs active-passive: what does each cost, and how fast is failover?', 'With async cross-region replication, how much data can you lose (RPO) when a region dies?'],
    answer: [
      'Two regions behind health-checked DNS; if one fails, all traffic moves to the other (which must have capacity for 100%).',
      'Cross-region async replication: RPO of a few seconds; sync replication across an ocean adds ~80 ms per write.',
      'Active-passive is simpler (one writer); active-active needs conflict handling or partitioned ownership.',
      'Rehearse regional failover; 99.99% only holds if the failover itself works.',
    ],
    starter: D([C, LB, app(6), db({ replicas: 2, failover: true })], web),
    solution: D([C, N('lb1', 'loadBalancer', at('us-east')), N('lb2', 'loadBalancer', at('us-west')),
      app(4, at('us-east'), 'app1', 'App servers (East)'), app(4, at('us-west'), 'app2', 'App servers (West)'),
      db({ replicas: 2, failover: true, region: 'us-east' }, 'Database (East)', 'db1'), db({ replicas: 2, failover: true, region: 'us-west' }, 'Database (West)', 'db2')],
      ['c>lb1', 'c>lb2', 'lb1>app1', 'lb2>app2', 'app1>db1', 'app2>db2', 'db1>db2']),
    tests: [
      test('The stack runs in two regions', "assert(regions('loadBalancer').length >= 2 && regions('appServer').length >= 2 && regions('sqlDatabase').length >= 2, 'Run a load balancer, app servers and a database in each of two regions.');"),
      test('Data is replicated across regions', "assert(linked('sqlDatabase', 'sqlDatabase'), 'Connect one region\\'s database to the other\\'s to replicate.');"),
    ],
    hints: ['One region tops out around 99.98% here: the load balancer and database failover multiply.', 'Copy the stack, set Region on each block, connect Client to both load balancers.'],
  }),

  q({
    n: 21, slug: 'graceful-degradation', topic: 'reliability', title: 'Graceful degradation',
    summary: 'When optional features fail, the page still works. When payment fails, say so honestly.',
    scenario: 'A product page calls recommendations and reviews (each 97% available) and checkout calls the payment provider. When reviews go down, product pages fail entirely.',
    requirements: { readRps: 3000, writeRps: 200, p99Ms: 300, availability: 99.9 },
    task: [
      'Give the **Recommendations** and **Reviews** calls a **timeout**, a **circuit breaker** and a **fallback**.',
      'Do **not** give the **Payment provider** call a fallback: an order you never charged isn\'t a success.',
    ],
    think: ['Rank the page\'s features: which are essential, which optional?', 'What exactly does each fallback show?'],
    answer: [
      'Essential: product details, price, add to cart, checkout. Optional: recommendations, reviews, recently viewed.',
      'Optional calls: ~200 ms timeout, circuit breaker, fallback (popular products; "Reviews unavailable"; hide the section).',
      'Payment has no fallback: fail clearly ("Payment didn\'t go through, you weren\'t charged") and let the user retry.',
      'Under heavy load, shed optional features first (feature flags / load shedding by priority).',
    ],
    starter: D([C, LB, app(4), db(HA), N('rec', 'externalService', { availabilityPct: 97, capacity: 10000, latencyMs: 150 }, 'Recommendations'), N('rev', 'externalService', { availabilityPct: 97, capacity: 10000, latencyMs: 100 }, 'Reviews'), N('pay', 'externalService', { availabilityPct: 99.99, latencyMs: 200 }, 'Payment provider')],
      [...web, E('app>rec', { traffic: 'reads' }), E('app>rev', { traffic: 'reads' }), E('app>pay', { traffic: 'writes' })]),
    solution: D([C, LB, app(4), db(HA), N('rec', 'externalService', { availabilityPct: 97, capacity: 10000, latencyMs: 150 }, 'Recommendations'), N('rev', 'externalService', { availabilityPct: 97, capacity: 10000, latencyMs: 100 }, 'Reviews'), N('pay', 'externalService', { availabilityPct: 99.99, latencyMs: 200 }, 'Payment provider')],
      [...web, E('app>rec', { traffic: 'reads', timeoutMs: 200, circuitBreaker: true, fallback: true }), E('app>rev', { traffic: 'reads', timeoutMs: 200, circuitBreaker: true, fallback: true }), E('app>pay', { traffic: 'writes', timeoutMs: 2000 })]),
    tests: [
      test('Optional features degrade gracefully', "var opt = E.filter(function (e) { return /recommend|review/i.test(byId(e.to).label); }); assert(opt.length >= 2, 'Keep the Recommendations and Reviews connections.'); assert(opt.every(function (e) { var p = e.props; return p.timeoutMs > 0 && p.circuitBreaker === true && p.fallback === true; }), 'On App server → Recommendations and → Reviews, set a Timeout, Circuit breaker and Fallback.');"),
      test('Payment never pretends to succeed', "var pay = E.filter(function (e) { return /payment/i.test(byId(e.to).label); }); assert(pay.length, 'Keep the Payment provider connection.'); assert(pay.every(function (e) { return e.props.fallback !== true; }), 'Remove the fallback from the Payment provider call: a payment that silently \"succeeds\" without charging is worse than an honest error.');"),
    ],
    hints: ['Both optional services have labels you can match: Recommendations, Reviews.', 'Two 97% services in a row: 94% for the page, without fallbacks.'],
  }),

  q({
    n: 22, slug: 'backup-disaster-recovery', topic: 'operations', title: 'Backups and disaster recovery',
    summary: 'Lose at most 5 minutes of data (RPO) and be back within an hour (RTO), even if a region burns.',
    scenario: 'An engineer ran a DELETE without a WHERE clause; the newest backup was 23 hours old. Leadership now wants an RPO of 5 minutes and an RTO of 1 hour, including for user files.',
    requirements: { readRps: 2000, writeRps: 200, p99Ms: 100 },
    task: [
      '**Continuous backups** (point-in-time recovery) on the main database.',
      'A **standby database in another region** that receives every change (connect main → standby).',
      '**Keep old versions** of user files in Object storage.',
    ],
    think: ['Replication alone doesn\'t protect against a bad DELETE. Why not?', 'How do you know your backups actually restore (and within the RTO)?'],
    answer: [
      'Point-in-time recovery: restore to 1 second before the bad statement (RPO ≈ 0 for mistakes).',
      'Replicas copy the DELETE instantly, so they protect against hardware loss, not mistakes: you need both.',
      'Cross-region standby: if the region is lost, promote it (RPO = replication lag, seconds).',
      'Object versioning + delete protection for files. Restore drills every quarter, timed against the RTO.',
    ],
    starter: D([C, LB, app(3), db(HA, 'Main database'), N('files', 'objectStorage', {}, 'User files')], [...web, 'app>files']),
    solution: D([C, LB, app(3), db({ ...HA, backups: 'continuous', region: 'us-east' }, 'Main database'), db({ region: 'us-west' }, 'Standby (other region)', 'standby'), N('files', 'objectStorage', { versioning: true }, 'User files')],
      [...web, 'app>files', 'db>standby']),
    tests: [
      test('The database can be restored to any point', "assert(all('sqlDatabase').some(function (d) { return prop(d, 'backups') === 'continuous'; }), 'Set Backups: Continuous on the main database.');"),
      test('A standby in another region receives every change', "assert(regions('sqlDatabase').length >= 2 && linked('sqlDatabase', 'sqlDatabase'), 'Add a second SQL database in another region and connect main → standby.');"),
      test('Old versions of files are kept', "assert(prop(one('objectStorage'), 'versioning') === true, 'Turn on Keep old versions in Object storage.');"),
    ],
    hints: ['Set Region on both databases.', 'A connection between databases replicates writes.'],
  }),

  q({
    n: 23, slug: 'distributed-tracing', topic: 'operations', title: 'Observability across microservices',
    summary: 'A request crosses four services. Trace it end to end and alert on what users feel.',
    scenario: 'A checkout request passes through the API, orders, inventory and pricing services. When it\'s slow, each team says their service looks fine.',
    requirements: { readRps: 1000, writeRps: 200, p99Ms: 150 },
    task: [
      'Add **Monitoring** with **metrics, logs, distributed traces and alerts**.',
      'Connect **every service** (each App server block) and the database to it.',
    ],
    think: ['How does a trace id travel between services (headers, queues)?', 'What would you put on a checkout dashboard?'],
    answer: [
      'The gateway starts a trace (W3C traceparent header); every service creates spans and forwards the header, including through queue messages.',
      'Traces show which hop is slow; logs carry the trace id so you can jump from a slow span to its logs.',
      'Alerts on symptoms: checkout error rate and p99; dashboards per service: rate, errors, duration.',
      'Sample traces (e.g. 1% + all errors + all slow requests) to control cost.',
    ],
    starter: D([C, LB, app(2, {}, 'api', 'API'), app(2, {}, 'orders', 'Orders service'), app(2, {}, 'inv', 'Inventory service'), app(2, {}, 'price', 'Pricing service'), db(HA), N('mon', 'monitoring')],
      ['c>lb', 'lb>api', 'api>orders', 'orders>inv', 'orders>price', 'inv>db', 'api>mon']),
    solution: D([C, LB, app(2, {}, 'api', 'API'), app(2, {}, 'orders', 'Orders service'), app(2, {}, 'inv', 'Inventory service'), app(2, {}, 'price', 'Pricing service'), db(HA), N('mon', 'monitoring', { traces: true, alerts: true })],
      ['c>lb', 'lb>api', 'api>orders', 'orders>inv', 'orders>price', 'inv>db', 'api>mon', 'orders>mon', 'inv>mon', 'price>mon', 'db>mon']),
    tests: [
      test('Monitoring has metrics, logs, traces and alerts', "var m = one('monitoring'); assert(prop(m, 'metrics') && prop(m, 'logs') && prop(m, 'traces') && prop(m, 'alerts'), 'Turn on Metrics, Logs, Distributed traces and Alerts.');"),
      test('Every service reports to monitoring', "var mon = one('monitoring'); var quiet = all('appServer').concat(all('sqlDatabase')).filter(function (n) { return !E.some(function (e) { return e.kind === 'telemetry' && ((e.from === n.id && e.to === mon.id) || (e.to === n.id && e.from === mon.id)); }); }); assert(!quiet.length, 'Connect ' + names(quiet) + ' to Monitoring.');"),
    ],
    hints: ['Five connections into Monitoring: four services and the database.', 'Traces and alerts are off by default.'],
  }),

  q({
    n: 24, slug: 'retry-storm', topic: 'reliability', title: 'Stopping a retry storm',
    summary: 'A struggling service gets 4× its traffic from retries. Back off, break the circuit, add capacity.',
    scenario: 'The pricing service slowed down under load. The API retries every failed call 3 times, immediately, which quadrupled the traffic and turned a slowdown into a full outage.',
    requirements: { readRps: 3000, writeRps: 100, p99Ms: 150 },
    task: [
      'On API → Pricing service: at most **2 retries** with **backoff**, a **circuit breaker**, and a **timeout**.',
      'Give the pricing service enough instances for normal traffic.',
    ],
    think: ['Why do immediate retries make an overloaded service worse?', 'Where else should limits live (retry budgets, load shedding in the pricing service)?'],
    answer: [
      'Each failure triggers 3 instant retries → 4× load on a service that\'s already overloaded → nothing recovers.',
      'Exponential backoff with jitter spreads retries out; a circuit breaker stops calls entirely while the service is failing.',
      'A retry budget (e.g. retries ≤ 10% of requests) caps the extra load; the service sheds load (fast 503s) rather than queueing forever.',
      'Capacity: 3,100 req/s ÷ 1,000 → 4 instances.',
    ],
    starter: D([C, LB, app(5, {}, 'api', 'API'), app(2, {}, 'price', 'Pricing service'), db({ replicas: 1 })], ['c>lb', 'lb>api', E('api>price', { retries: 3 }), 'price>db']),
    solution: D([C, LB, app(5, {}, 'api', 'API'), app(4, {}, 'price', 'Pricing service'), db({ replicas: 1 })], ['c>lb', 'lb>api', E('api>price', { retries: 2, backoff: true, circuitBreaker: true, timeoutMs: 300 }), 'price>db']),
    tests: [
      test('Retries are limited, spaced out and stopped by a circuit breaker', "var es = E.filter(function (e) { return byId(e.from).type === 'appServer' && byId(e.to).type === 'appServer'; }); assert(es.length, 'Keep API → Pricing service.'); assert(es.every(function (e) { var p = e.props; return p.retries <= 2 && p.backoff === true && p.circuitBreaker === true && p.timeoutMs > 0; }), 'On API → Pricing service: Retries 2 or fewer, Exponential backoff, Circuit breaker and a Timeout.');"),
      test('No retry storm', "assert(!(analysis.issues || []).some(function (i) { return /retry storm/i.test(i); }), 'Retries are still piling onto an overloaded block.');"),
    ],
    hints: ['Two instances handle 2,000 req/s; normal traffic is 3,100.', 'The connection settings and the capacity both matter.'],
  }),

  q({
    n: 25, slug: 'multi-tenant-security', topic: 'security', title: 'Tenant isolation and authentication',
    summary: 'One company must never see another\'s data, even if a query forgets a filter.',
    scenario: 'A B2B app keeps every customer\'s data in shared tables. A bug in one query showed one company\'s invoices to another. There\'s also no central authentication: each endpoint checks tokens its own way.',
    requirements: { readRps: 3000, writeRps: 300, p99Ms: 100 },
    task: [
      'Put an **API gateway** that **checks authentication** in front of the app servers, and an **Auth service** the app uses for permissions.',
      'Turn on **tenant isolation** in the database (row-level security, or a schema or database per tenant).',
    ],
    think: ['Row-level security vs schema per tenant vs database per tenant: cost, isolation, operations?', 'Where does the tenant id come from in each request, and why must it never come from the request body?'],
    answer: [
      'The gateway validates the token (signature, expiry) on every request and forwards the user and tenant claims.',
      'tenant_id comes from the verified token, never from the body or URL.',
      'Row-level security: the database itself filters by the session\'s tenant, so a forgotten WHERE can\'t leak data. Database-per-tenant gives the strongest isolation for large/regulated customers at higher cost.',
      'Authorisation (roles per tenant) in the auth service; audit log of cross-tenant admin access.',
    ],
    starter: D([C, LB, app(4), db({ replicas: 1 })], web),
    solution: D([C, N('gw', 'apiGateway', { auth: true }), app(4), N('auth', 'authService', { instances: 2 }), db({ replicas: 1, tenancy: 'row-level' })], ['c>gw', 'gw>app', 'app>auth', 'app>db']),
    tests: [
      test('Every request is authenticated at the gateway', "var g = one('apiGateway'); assert(g && onlyThrough('apiGateway', 'appServer'), 'Route every request through an API gateway.'); assert(prop(g, 'auth') === true, 'Turn on Checks authentication on the API gateway.');"),
      test('Permissions come from an auth service', "assert(linked('appServer', 'authService'), 'Connect App server → Auth service.');"),
      test('The database isolates tenants', "assert(prop(one('sqlDatabase'), 'tenancy') !== 'none', 'Set Tenant isolation on the SQL database.');"),
    ],
    hints: ['Replace the load balancer with an API gateway.', 'Row-level security is the cheapest isolation that survives a forgotten filter.'],
  }),

  q({
    n: 26, slug: 'secrets-rotation', topic: 'security', title: 'Managing and rotating secrets',
    summary: 'Database passwords and API keys out of the code, fetched at runtime and rotated.',
    scenario: 'Database passwords and the email provider key are in a config file in the repository. A contractor who left last year still knows them, and changing them means a redeploy of everything.',
    requirements: { readRps: 1000, writeRps: 100, p99Ms: 100 },
    task: [
      'Add a **Secrets manager** and connect the **app servers** and **workers** to it.',
      'Turn on **rotation every 90 days or less**.',
    ],
    think: ['How do you rotate a database password without downtime (two valid credentials during the switch)?', 'How do services prove who they are to the secrets manager (no secret to get secrets)?'],
    answer: [
      'Secrets live only in the secrets manager; services fetch them at start-up and cache them briefly, using their cloud identity (no stored credentials).',
      'Rotation: create the new credential, let both work, roll services to the new one, revoke the old.',
      'Access is per service (least privilege) and every read is audited.',
      'Remove secrets from the repository history and rotate everything that was exposed.',
    ],
    starter: D([C, LB, app(2), db(HA), N('q', 'queue'), N('w', 'worker', { instances: 3 }), N('mail', 'externalService', {}, 'Email provider')], [...web, 'app>q', 'q>w', 'w>mail']),
    solution: D([C, LB, app(2), db(HA), N('q', 'queue'), N('w', 'worker', { instances: 3 }), N('mail', 'externalService', {}, 'Email provider'), N('sec', 'secretsManager', { rotationDays: 30 })], [...web, 'app>q', 'q>w', 'w>mail', 'app>sec', 'w>sec']),
    tests: [
      test('App servers and workers get secrets from a secrets manager', "need('secretsManager', 'a Secrets manager'); assert(linked('appServer', 'secretsManager') && linked('worker', 'secretsManager'), 'Connect the App server and the Worker to the Secrets manager.');"),
      test('Secrets rotate at least every 90 days', "var d = prop(one('secretsManager'), 'rotationDays'); assert(d >= 1 && d <= 90, 'Set Rotate every to between 1 and 90 days.');"),
      tQueue,
    ],
    hints: ['Connections to a secrets manager carry configuration, not traffic.', 'Rotation is off (0) by default.'],
  }),

  q({
    n: 27, slug: 'canary-deploys', topic: 'operations', title: 'Safe deployments with canaries',
    summary: 'Release to a few servers first, watch the alerts, roll back automatically.',
    scenario: 'Deployments replace every server at once. A bad release last week broke checkout for everyone for 40 minutes before anyone noticed and rolled back.',
    requirements: { readRps: 4000, writeRps: 300, p99Ms: 100, availability: 99.9 },
    task: [
      'Set the app servers\' deployments to **canary** (a small percentage first).',
      'Add **Monitoring** with **alerts** connected to the app servers, so a bad canary is caught and rolled back.',
      'Remove single points of failure.',
    ],
    think: ['Which signals decide whether the canary is healthy, and for how long do you watch?', 'What makes a release hard to roll back (database migrations), and how do you handle it?'],
    answer: [
      'Canary: 5% of servers/traffic for ~15 min, compare error rate and p99 with the rest; promote in steps (25%, 50%, 100%) or roll back automatically.',
      'Feature flags separate deploying code from releasing features.',
      'Database changes are expand-then-contract (add columns first, remove later) so old and new code both work.',
      'Blue-green gives instant full rollback at the cost of double capacity during the switch.',
    ],
    starter: D([C, LB, app(6), db({ replicas: 1 })], web),
    solution: D([C, LB, app(6, { deploy: 'canary' }), db({ replicas: 1, failover: true }), N('mon', 'monitoring', { alerts: true })], [...web, 'app>mon']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('Releases go to a canary first', "assert(prop(one('appServer'), 'deploy') === 'canary', 'Set Deployments to Canary on the App server.');"),
      test('Alerts watch the app servers', "var m = one('monitoring'); assert(m && prop(m, 'alerts') === true, 'Add Monitoring with Alerts turned on.'); assert(linked('appServer', 'monitoring'), 'Connect the App server to Monitoring.');"),
    ],
    hints: ['Deployments is an App server setting.', 'The database needs automatic failover for 99.9%.'],
  }),

  q({
    n: 28, slug: 'cost-vs-latency', topic: 'capacity', title: 'Cutting cost without missing targets',
    summary: 'The system is 80% idle. Right-size it while still meeting latency and availability.',
    scenario: 'Finance asks why the bill doubled. The service handles 12,000 reads and 300 writes a second on 60 app servers, a 10-node cache and a database with 8 replicas.',
    requirements: { readRps: 12000, writeRps: 300, p99Ms: 100, availability: 99.9 },
    task: [
      'Bring app server utilisation to **40–80%**.',
      'Use **3 or fewer** cache nodes and **3 or fewer** database replicas, still meeting every target.',
    ],
    think: ['Why not run at 95% utilisation?', 'Which other levers cut cost (autoscaling, reserved capacity, cheaper storage tiers)?'],
    answer: [
      '12,300 req/s ÷ 1,000 → 13 at 100%; 20 instances ≈ 62%: room for a failed instance and short spikes.',
      'Cache: 12,000 reads/s fits on one 50,000/s node; two for redundancy. 90% hits → 1,200 database reads/s → one replica is plenty.',
      'Above ~80% queues form and latency jumps; keep headroom for failures and deploys.',
      'Autoscale for daily peaks instead of running peak capacity all day.',
    ],
    starter: D([C, LB, app(60), N('cache', 'cache', { nodes: 10, hitRate: 0.9 }), db({ replicas: 8, failover: true })], [...web, 'app>cache']),
    solution: D([C, LB, app(20), N('cache', 'cache', { nodes: 2, hitRate: 0.9 }), db({ replicas: 1, failover: true })], [...web, 'app>cache']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('App servers are 40–80% busy', "var a = one('appServer'); assert(a.utilisation >= 0.4 && a.utilisation <= 0.8, 'App servers are at ' + pct(a.utilisation) + '. Change the number of instances to land between 40% and 80%.');"),
      test('The cache and database aren\'t oversized', "assert(one('cache').copies <= 3, 'Use 3 or fewer cache nodes.'); assert(prop(one('sqlDatabase'), 'replicas') <= 3, 'Use 3 or fewer database replicas.');"),
    ],
    hints: ['12,300 ÷ 0.8 ≈ 16 instances minimum; 12,300 ÷ 0.4 ≈ 30 maximum.', 'One replica + failover is enough with a 90% cache.'],
  }),

  q({
    n: 29, slug: 'data-residency', topic: 'security', title: 'Data residency for EU users',
    summary: 'EU users\' data must be stored and processed only in the EU.',
    scenario: 'A new contract requires that EU customers\' personal data is stored and processed only in the EU. Today every user is served from us-east.',
    requirements: { readRps: 4000, writeRps: 400, p99Ms: 100 },
    task: [
      'Serve **EU users** (a separate Client block labelled "EU users") from a stack where **every block is in eu-west**.',
      'US users keep their own stack in a US region.',
    ],
    think: ['How do you decide a user\'s home region, and what happens when they travel?', 'Which shared services (logging, analytics, support tools) could leak EU data out of the region?'],
    answer: [
      'Each account has a home region set at sign-up; a global routing layer (holding no personal data) sends requests there.',
      'EU stack: load balancer, app servers, database, backups and logs all in eu-west.',
      'Travelling EU users are still routed to eu-west (slower, but compliant).',
      'Watch the leaks: logs, analytics, support tools and third-party processors must be EU-hosted or receive no personal data.',
    ],
    starter: D([N('eu', 'client', {}, 'EU users'), N('us', 'client', {}, 'US users'), N('lb', 'loadBalancer', at('us-east')), app(4, at('us-east')), db({ replicas: 1, region: 'us-east' })],
      ['eu>lb', 'us>lb', 'lb>app', 'app>db']),
    solution: D([N('eu', 'client', {}, 'EU users'), N('us', 'client', {}, 'US users'),
      N('lbeu', 'loadBalancer', at('eu-west')), app(3, at('eu-west'), 'appeu', 'App servers (EU)'), db({ replicas: 1, region: 'eu-west' }, 'Database (EU)', 'dbeu'),
      N('lbus', 'loadBalancer', at('us-east')), app(3, at('us-east'), 'appus', 'App servers (US)'), db({ replicas: 1, region: 'us-east' }, 'Database (US)', 'dbus')],
      ['eu>lbeu', 'lbeu>appeu', 'appeu>dbeu', 'us>lbus', 'lbus>appus', 'appus>dbus']),
    tests: [
      test('EU users\' requests stay in eu-west', "var eu = all('client').filter(function (c) { return /\\bEU\\b/i.test(c.label); })[0]; assert(eu, 'Label one Client block \"EU users\".'); var seen = {}, stack = [eu.id], out = []; while (stack.length) { var id = stack.pop(); if (seen[id]) continue; seen[id] = true; if (id !== eu.id && byId(id).region !== 'eu-west') out.push(byId(id)); outEdges(id).forEach(function (e) { stack.push(e.to); }); } assert(Object.keys(seen).length > 1, 'Connect the EU users to their own stack.'); assert(!out.length, names(out) + ' handle EU users\\' requests but aren\\'t in eu-west.');"),
      test('US users have their own stack', "var us = all('client').filter(function (c) { return /\\bUS\\b/i.test(c.label); })[0]; assert(us && outEdges(us.id).length, 'Connect the US users to a stack in a US region.');"),
    ],
    hints: ['Build a second stack (load balancer, app servers, database) and set every block\'s Region to eu-west.', 'Each Client sends half the traffic.'],
  }),

  q({
    n: 30, slug: 'bulkheads', topic: 'reliability', title: 'Isolating third-party failures with bulkheads',
    summary: 'A slow SMS provider must not stop emails. Give each provider its own queue and workers.',
    scenario: 'One worker pool sends both SMS and email. When the SMS provider slowed to 10 seconds per call, every worker got stuck waiting on SMS and emails stopped too.',
    requirements: { writeRps: 1000, p99Ms: 100 },
    task: [
      'Give **each provider its own queue and worker pool** (bulkheads), each sized for 1,000 messages/s.',
      'Every provider call gets a **timeout** and a **circuit breaker**; each queue has a **dead-letter queue**.',
    ],
    think: ['Where else do bulkheads apply (connection pools, thread pools, per-tenant limits)?', 'How do you choose timeouts for each provider?'],
    answer: [
      'Separate queues and worker pools per provider: SMS trouble can only fill the SMS queue.',
      'Timeouts from each provider\'s normal p99 plus margin; circuit breakers stop calls while a provider is failing; messages wait in their own queue.',
      'Dead-letter queues keep messages that never succeed, for replay.',
      'The same idea inside one service: separate connection pools per dependency.',
    ],
    starter: D([C, LB, app(2), N('q', 'queue'), N('w', 'worker', { instances: 40 }), N('sms', 'externalService', { capacity: 5000 }, 'SMS provider'), N('mail', 'externalService', { capacity: 5000 }, 'Email provider')],
      ['c>lb', 'lb>app', 'app>q', 'q>w', 'w>sms', 'w>mail']),
    solution: D([C, LB, app(2), N('q1', 'queue', { dlq: true }, 'SMS queue'), N('w1', 'worker', { instances: 25 }, 'SMS workers'), N('q2', 'queue', { dlq: true }, 'Email queue'), N('w2', 'worker', { instances: 25 }, 'Email workers'),
      N('sms', 'externalService', { capacity: 5000 }, 'SMS provider'), N('mail', 'externalService', { capacity: 5000 }, 'Email provider')],
      ['c>lb', 'lb>app', 'app>q1', 'app>q2', 'q1>w1', 'q2>w2', E('w1>sms', { timeoutMs: 2000, circuitBreaker: true }), E('w2>mail', { timeoutMs: 2000, circuitBreaker: true })]),
    tests: [
      test('Each provider has its own worker pool', "var ws = all('worker'); assert(ws.every(function (w) { return outEdges(w.id).filter(function (e) { return byId(e.to).type === 'externalService'; }).length <= 1; }), 'Give each provider its own workers: no worker block should call two providers.'); assert(all('queue').length >= 2, 'Give each provider its own queue.');"),
      test('Provider calls time out and break the circuit', edgeHas('worker', 'externalService', 'p.timeoutMs > 0 && p.circuitBreaker === true', 'On every Worker → provider connection, set a Timeout and a Circuit breaker.')),
      dlq, tQueue,
    ],
    hints: ['Each queue gets every message meant for its provider: 1,000/s each.', '1,000 ÷ 50 per worker → 20 workers per pool at 100%.'],
  }),
];
