/**
 * System Design, Easy level: 20 questions. 1–5 practice one building block each (the ideas from
 * the Easy notes); 6–20 are small, complete systems.
 */
import { D, DesignExercise, E, N, question, tNeed, tQueue, tSpof, test } from './build';

const C = N('c', 'client');
const LB = N('lb', 'loadBalancer');
const app = (instances = 1, props: Record<string, number | string | boolean> = {}) => N('app', 'appServer', { instances, ...props });
const db = (props?: Record<string, number | string | boolean>) => N('db', 'sqlDatabase', props);
const HA_DB = { replicas: 1, failover: true };
const web = ['c>lb', 'lb>app', 'app>db'];

const q = (s: Parameters<typeof question>[1]) => question('Beginner', s);

export const easyQuestions: DesignExercise[] = [
  q({
    n: 1, slug: 'client-server-database', topic: 'basics', title: 'Client, server and database',
    summary: 'Connect the three blocks every web app has, in the right order.',
    scenario: 'A small guestbook site: visitors read messages and leave new ones. The three blocks are on the canvas but nothing is connected.',
    requirements: { readRps: 100, writeRps: 10, p99Ms: 200 },
    task: ['Connect **Client → App server → SQL database**.', 'The browser must never talk to the database directly: the app server checks every request first.'],
    think: ['What does each of the three blocks do?', 'Why shouldn\'t a browser connect straight to the database?'],
    answer: ['Client: shows the page and sends requests. App server: checks input and permissions, runs the logic. Database: stores messages durably.', 'API: GET /messages, POST /messages { name, text }.', 'Data: messages(id, name, text, created_at).', 'A browser holding database credentials could read or delete everything, so only the server talks to the database.'],
    starter: D([C, app(), db()], []),
    solution: D([C, app(), db()], ['c>app', 'app>db']),
    tests: [
      test('Requests reach the database through the app server', "assert(reaches('client', 'sqlDatabase') && onlyThrough('appServer', 'sqlDatabase'), 'Connect Client → App server → SQL database, so every request passes through the app server.');"),
      test('The client doesn\'t talk to the database directly', "assert(!linked('client', 'sqlDatabase'), 'Remove the connection from the Client to the database: only the app server should reach it.');"),
    ],
    hints: ['Drag from the right-hand dot of one block to the left-hand dot of the next.', 'Two connections are enough: Client → App server, App server → SQL database.'],
  }),

  q({
    n: 2, slug: 'scale-out', topic: 'scaling', title: 'Scale out with a load balancer',
    keywords: ['load balancing', 'horizontal scaling'],
    summary: 'One app server handles 1,000 requests/s. Serve 3,000 by adding servers behind a load balancer.',
    scenario: 'A recipe site got popular. It now gets 3,000 requests a second, but one app server handles about 1,000.',
    requirements: { readRps: 2700, writeRps: 300, p99Ms: 200 },
    task: ['Put a **load balancer** in front of the app servers.', 'Give the app server enough **instances** for 3,000 requests/s (one handles 1,000/s; keep each under 80% busy if you can).'],
    think: ['Vertical scaling (a bigger machine) vs horizontal scaling (more machines): when would you pick each?', 'What must be true of an app server for any instance to serve any request?'],
    answer: ['3,000 req/s ÷ 1,000 per instance = 3 instances at 100%; 4 keeps each at 75%.', 'Horizontal scaling grows further and survives one server failing; vertical scaling is simpler but has a ceiling and stays a single machine.', 'Servers must be stateless: sessions live in a shared store, not in one server\'s memory.'],
    starter: D([C, app(1), db({ replicas: 1 })], ['c>app', 'app>db']),
    solution: D([C, LB, app(4), db({ replicas: 1 })], web),
    tests: [
      test('App servers sit behind a load balancer', "assert(linked('loadBalancer', 'appServer') && onlyThrough('loadBalancer', 'appServer'), 'Send traffic Client → Load balancer → App servers.');"),
      test('There are at least 3 app server instances', "var n = all('appServer').reduce(function (s, a) { return s + a.copies; }, 0); assert(n >= 3, 'You have ' + n + ' app server instance(s); 3,000 req/s needs at least 3.');"),
    ],
    hints: ['Select the App server and raise **Instances**.', '3,000 ÷ 1,000 = 3 instances at 100% busy. Busy servers are slow: 4 is better.'],
  }),

  q({
    n: 3, slug: 'no-single-point-of-failure', topic: 'availability', title: 'Survive a server crash',
    summary: 'Remove the single points of failure so one crash doesn\'t take the site down, and reach 99.9%.',
    scenario: 'A small online shop went down for an hour when its only app server crashed. The owner wants 99.9% availability.',
    requirements: { readRps: 500, writeRps: 50, availability: 99.9 },
    task: ['Run at least **two app server instances**.', 'Give the database a **replica with automatic failover**, so it survives its primary failing.'],
    think: ['Which blocks were single points of failure, and why?', 'What does 99.9% allow per month (look at the uptime table in the notes)?'],
    answer: ['Single points: the one app server and the one database. The load balancer is a managed service, run on many machines.', 'Availability: 99.99% (LB) × 99.9975% (2 app servers) × 99.99% (DB with failover) ≈ 99.98%.', '99.9% allows about 44 minutes down a month.'],
    starter: D([C, LB, app(1), db()], web),
    solution: D([C, LB, app(2), db(HA_DB)], web),
    standard: ['load', 'availability', 'spof'],
    tests: [],
    hints: ['A single copy of anything (that isn\'t a managed service) is a single point of failure.', 'On the database, set Read replicas to 1 and turn on Automatic failover.'],
  }),

  q({
    n: 4, slug: 'add-a-cache', topic: 'caching', title: 'Add a cache for heavy reads',
    keywords: ['caching', 'redis', 'cache'],
    summary: 'The database manages 3,000 reads/s; the site needs 9,000. Put a cache in front of it.',
    scenario: 'A news site serves 9,000 article views a second. Most readers open the same few hundred articles. The database handles about 3,000 reads a second.',
    requirements: { readRps: 9000, writeRps: 300, p99Ms: 100 },
    task: ['Add a **Cache** and connect the app servers to it (cache-aside: the app checks the cache first).', 'Choose a **hit rate** high enough that the misses don\'t overload the database.'],
    think: ['What hit rate do you need? (misses = reads × (1 − hit rate))', 'What happens when an article is edited but the old copy is still cached?'],
    answer: ['Misses must fit the database: 9,000 × (1 − h) + writes ≤ capacity. With h = 0.85 the database sees 1,350 reads/s.', 'Popular articles make high hit rates realistic.', 'Stale data: delete the cached article when it\'s edited, and set a TTL as a safety net.'],
    starter: D([C, LB, app(12), db()], web),
    solution: D([C, LB, app(12), N('cache', 'cache', { hitRate: 0.85 }), db()], [...web, 'app>cache']),
    tests: [
      tNeed('cache', 'a Cache'),
      test('The app servers read from the cache', "assert(linked('appServer', 'cache'), 'Connect the App server to the Cache, so reads check the cache first.');"),
    ],
    hints: ['Connect App server → Cache, and keep App server → SQL database for misses and writes.', 'At 80% hits the database gets 1,800 reads/s plus 300 writes. Check its load in the Analysis tab.'],
  }),

  q({
    n: 5, slug: 'missing-index', topic: 'databases', title: 'Find the missing index',
    summary: 'Every lookup scans the whole table. Add the index and watch latency drop.',
    scenario: 'An order-tracking page looks up orders by customer. It has become slow and the database is struggling, though traffic is modest.',
    requirements: { readRps: 600, writeRps: 60, p99Ms: 100 },
    task: ['Open the **Analysis** tab and find the overloaded block.', 'Fix it with the database setting that stops full-table scans.'],
    think: ['Which column(s) should the index cover for "orders by customer, newest first"?', 'What does an index cost on writes?'],
    answer: ['Index on (customer_id, created_at DESC): finds one customer\'s orders already in date order.', 'Without it each query reads every row (here 20× slower, so 150 reads/s instead of 3,000).', 'Cost: extra storage, and every insert also updates the index. Index the columns you filter and sort by, not everything.'],
    starter: D([C, LB, app(2), db({ indexed: false })], web),
    solution: D([C, LB, app(2), db({ indexed: true })], web),
    tests: [
      test('The database has indexes on the columns you search', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'Turn on \"Indexes on searched columns\" on the SQL database.');"),
    ],
    hints: ['Run, then read the Analysis tab: which block is over 100%?', 'The fix is one setting on the SQL database.'],
  }),

  q({
    n: 6, slug: 'notes-app', topic: 'small-systems', title: 'A personal notes app',
    summary: 'Users create, edit, view and delete notes. Design it to be fast and always available.',
    scenario: 'Design a notes app: users sign in, then create, edit, view and delete their own notes. The current design keeps sessions in server memory and has single points of failure.',
    requirements: { readRps: 800, writeRps: 200, p99Ms: 150, availability: 99.9 },
    task: ['Make the app servers **stateless** and run more than one, behind a load balancer.', 'Make the database survive a failure.'],
    think: ['Write the API: which endpoints, methods and status codes?', 'What does a notes table look like, and how do you stop one user reading another\'s notes?'],
    answer: ['API: GET /notes, GET /notes/:id, POST /notes, PUT /notes/:id, DELETE /notes/:id; 401 if signed out, 404 for someone else\'s note (don\'t reveal it exists).', 'Data: notes(id, user_id, title, body, updated_at), index on (user_id, updated_at).', 'Every query filters by the signed-in user_id.', 'Stateless servers + shared session store, 2+ instances, database with replica + failover.'],
    starter: D([C, app(1, { stateless: false }), db()], ['c>app', 'app>db']),
    solution: D([C, LB, app(2), db(HA_DB)], web),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('App servers are stateless', "assert(all('appServer').every(function (a) { return prop(a, 'stateless') === true; }), 'Turn on Stateless on the app servers: with sessions in one server\\'s memory, a user is signed out whenever another server answers.');"),
    ],
    hints: ['Stateless is a setting on the App server.', 'Load balancer, two app servers, database with a replica and failover.'],
  }),

  q({
    n: 7, slug: 'task-list', topic: 'small-systems', title: 'A task list with filters',
    summary: 'Users mark tasks done and filter by status. Reads are heavy: use an index and read replicas.',
    scenario: 'A team task app: people add tasks, mark them complete, and mostly look at filtered lists ("my open tasks"). Lists are viewed far more than tasks change.',
    requirements: { readRps: 4500, writeRps: 300, p99Ms: 100 },
    task: ['Make filtered lists fast with the right **index**.', 'Spread the reads with **read replicas** so the database isn\'t overloaded.', 'Size the app servers.'],
    think: ['Which index serves "tasks for user X with status open, newest first"?', 'Replicas lag slightly: is it OK if a just-completed task shows as open for a moment?'],
    answer: ['Index on (user_id, status, created_at).', 'Reads: 4,500 ÷ 3 copies (primary + 2 replicas) = 1,500 each; writes stay on the primary.', 'A brief lag is fine for a list; the page can show the change it just made from the write response.', 'App servers: 4,800 req/s ÷ 1,000 → 6 instances at 80%.'],
    starter: D([C, LB, app(3), db({ indexed: false })], web),
    solution: D([C, LB, app(6), db({ indexed: true, replicas: 2 })], web),
    tests: [
      test('The database has indexes on the filtered columns', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'Turn on indexes on the SQL database: filtering by status scans every row without one.');"),
      test('Reads are spread over read replicas', "var d = one('sqlDatabase'); assert(prop(d, 'replicas') >= 1 && prop(d, 'readFrom') === 'replicas', 'Add read replicas (and let reads go to them).');"),
    ],
    hints: ['Two database settings and one app server setting.', 'With 2 replicas, each of the 3 copies serves 1,500 reads/s.'],
  }),

  q({
    n: 8, slug: 'url-shortener', topic: 'small-systems', title: 'A URL shortener',
    keywords: ['tinyurl', 'bitly', 'short link', 'link shortener', 'interview'],
    summary: 'Map short codes to long URLs. Redirects outnumber new links 100 to 1.',
    scenario: 'Design a URL shortener: POST a long URL, get back a short code like dgh.to/x7Kp2; visiting the short link redirects to the long URL.',
    requirements: { readRps: 20000, writeRps: 200, p99Ms: 80 },
    task: ['Serve redirects mostly from a **cache** (hit rate of at least 90%).', 'Make sure two links can never get the same code: a **unique constraint** on the code.', 'Size everything for 20,000 redirects a second.'],
    think: ['How do you generate a short code? (counter + base62, random, hash) What are the trade-offs?', '301 (permanent) or 302 (temporary) redirect, and why does it matter for analytics?'],
    answer: ['Table links(code PRIMARY KEY/UNIQUE, long_url, created_at). Redirect = one lookup by code.', 'Codes: a counter encoded in base62 gives short, unique codes (7 characters ≈ 3.5 trillion); random codes need a retry on collision, which the unique constraint catches.', 'Cache code → URL: redirects are hugely skewed towards popular links, so 90%+ hits is realistic.', '302 lets every click reach you (for analytics); 301 lets browsers cache and skip you.'],
    starter: D([C, LB, app(2), db()], web),
    solution: D([C, LB, app(26), N('cache', 'cache', { hitRate: 0.95 }), db({ uniqueKeys: 'code' })], [...web, 'app>cache']),
    tests: [
      test('Redirects are served from a cache with at least 90% hits', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Add a Cache and connect the app servers to it.'); assert(prop(c, 'hitRate') >= 0.9, 'Set the cache hit rate to at least 0.9: popular links are requested over and over.');"),
      test('Short codes are unique', "assert(/code/i.test(String(prop(one('sqlDatabase'), 'uniqueKeys'))), 'Add a unique constraint on the code column (Unique constraint: code).');"),
    ],
    hints: ['20,000 redirects ÷ 1,000 per app server: you need a lot of small servers.', 'Unique constraint is a text setting on the SQL database: type code.'],
  }),

  q({
    n: 9, slug: 'file-upload', topic: 'small-systems', title: 'A file upload service',
    keywords: ['file storage', 'file sharing', 'upload', 'interview'],
    summary: 'Files go to durable object storage; their details go to the database.',
    scenario: 'Users upload documents (up to 50 MB) and see a list of their files. The current design has nowhere sensible to keep the files themselves.',
    requirements: { readRps: 300, writeRps: 100, p99Ms: 300, availability: 99.9 },
    task: ['Store the **files in object storage**, not in the database.', 'Keep each file\'s details (name, size, owner, storage key) in the **database**.', 'Reach 99.9% availability.'],
    think: ['Why are large files a bad fit for a SQL database?', 'What metadata do you store, and how does a user download a file later?'],
    answer: ['Object storage is built for large, durable blobs and is cheap per GB; big blobs bloat database backups and replication.', 'files(id, owner_id, name, size, content_type, storage_key, created_at).', 'Download: check ownership, then redirect to a short-lived signed URL so the bytes come straight from storage.', 'Medium level: let clients upload straight to storage with a signed URL.'],
    starter: D([C, LB, app(2), db()], web),
    solution: D([C, LB, app(2), db(HA_DB), N('files', 'objectStorage')], [...web, 'app>files']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('Files are stored in object storage', "assert(linked('appServer', 'objectStorage') || linked('client', 'objectStorage'), 'Add Object storage and connect it, so uploaded files have durable storage.');"),
      test('File details are stored in the database', "assert(linked('appServer', 'sqlDatabase'), 'Keep the App server → SQL database connection for file details.');"),
    ],
    hints: ['Add an Object storage block and connect the App server to it.', 'For 99.9%: database replica with failover.'],
  }),

  q({
    n: 10, slug: 'product-search', topic: 'small-systems', title: 'A searchable product catalog',
    keywords: ['search', 'e-commerce', 'catalog'],
    summary: 'Search by name and filter by category without hammering the database.',
    scenario: 'An online store\'s catalog: shoppers type words to search product names and filter by category. Searches are slow and use up the database.',
    requirements: { readRps: 3000, writeRps: 20, p99Ms: 100 },
    task: ['Add a **Search index** for searches, with enough instances (2,000 searches/s each).', 'Send searches to the search index; keep the database for writes (set that connection to carry **writes only**).', 'Keep the index **in sync** from the database.'],
    think: ['Why can\'t a normal index make "contains this word" fast?', 'How fresh must search results be after a product changes?'],
    answer: ['LIKE \'%word%\' can\'t use a B-tree index; a search index tokenizes text (inverted index) and ranks results.', 'Search index with category as a filter field; 3,000 searches ÷ 2,000 → 2 instances.', 'Sync: the database\'s changes flow to the index (a change feed or a queue + worker); a few seconds of delay is fine for a catalog.', 'The database stays the source of truth.'],
    starter: D([C, LB, app(4), db()], web),
    solution: D([C, LB, app(4), db(), N('search', 'searchIndex', { instances: 2 })], ['c>lb', 'lb>app', E('app>db', { traffic: 'writes' }), 'app>search', 'db>search']),
    tests: [
      tNeed('searchIndex', 'a Search index'),
      test('Searches go to the search index', "assert(linked('appServer', 'searchIndex'), 'Connect the App server to the Search index.');"),
      test('The search index is kept in sync from the database', "assert(reaches('sqlDatabase', 'searchIndex'), 'Connect the SQL database to the Search index (directly, or through a queue and worker) so product changes reach search.');"),
    ],
    hints: ['Select the App server → SQL database connection and set Carries: Writes only.', 'Connect SQL database → Search index for the sync.'],
  }),

  q({
    n: 11, slug: 'contact-book', topic: 'small-systems', title: 'A contact book',
    summary: 'Store, find and update contacts, with no duplicate emails per user.',
    scenario: 'A contact book: each user stores people with name, email, phone and notes, searches them by name, and edits them. Duplicate contacts keep appearing.',
    requirements: { readRps: 500, writeRps: 100, p99Ms: 100, availability: 99.9 },
    task: ['Stop duplicates with a **unique constraint** on (user, email).', 'Make lookups fast with **indexes**.', 'Reach 99.9% with no single point of failure.'],
    think: ['Contacts with several phone numbers: one table or two?', 'What should the API return when a user tries to add a duplicate email?'],
    answer: ['contacts(id, user_id, name, email, notes, updated_at) UNIQUE(user_id, email); phones(contact_id, label, number) for many numbers.', 'Index (user_id, name) for search by name.', 'Duplicate → 409 Conflict with the existing contact\'s id.', 'Updates: PUT /contacts/:id; consider optimistic concurrency (Medium level) if two devices edit at once.'],
    starter: D([C, LB, app(2), db({ indexed: false })], web),
    solution: D([C, LB, app(2), db({ ...HA_DB, uniqueKeys: 'user_id + email', indexed: true })], web),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('Emails are unique per user', "var u = String(prop(one('sqlDatabase'), 'uniqueKeys')); assert(/user/i.test(u) && /email/i.test(u), 'Add a unique constraint on user_id + email.');"),
      test('Lookups use indexes', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'Turn on indexes on the SQL database.');"),
    ],
    hints: ['Unique constraint: user_id + email.', 'Replica + failover for availability.'],
  }),

  q({
    n: 12, slug: 'appointment-booking', topic: 'small-systems', title: 'Booking appointments without double-booking',
    keywords: ['booking system', 'reservation', 'calendar', 'double booking'],
    summary: 'Two patients click the same slot at the same moment. Only one may get it.',
    scenario: 'A booking system for one doctor: patients see free 15-minute slots and book one. Twice last week two patients got the same slot.',
    requirements: { readRps: 300, writeRps: 50, p99Ms: 150, availability: 99.9 },
    task: ['Let the **database** enforce one booking per slot: a unique constraint on (doctor, slot).', 'Remove single points of failure.'],
    think: ['Why doesn\'t "check the slot is free, then insert" work when two requests arrive together?', 'What does the second patient see, and what should they see?'],
    answer: ['Check-then-insert is a race: both checks see "free" before either insert.', 'UNIQUE(doctor_id, slot_start) makes the database reject the second insert atomically; the API returns 409 "That slot was just taken" and shows fresh slots.', 'Alternative: SELECT … FOR UPDATE in a transaction, but the constraint is simpler and can\'t be forgotten.', 'bookings(id, doctor_id, slot_start, patient_id, created_at).'],
    starter: D([C, LB, app(2), db()], web),
    solution: D([C, LB, app(2), db({ ...HA_DB, uniqueKeys: 'doctor_id + slot_start' })], web),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('The database rejects a second booking for the same slot', "assert(/slot/i.test(String(prop(one('sqlDatabase'), 'uniqueKeys'))), 'Add a unique constraint on doctor_id + slot_start.');"),
    ],
    hints: ['Constraints are enforced by the database even when two requests race.', 'Unique constraint: doctor_id + slot_start.'],
  }),

  q({
    n: 13, slug: 'confirmation-email', topic: 'queues', title: 'Send a confirmation email',
    keywords: ['email', 'notification'],
    summary: 'The email provider takes 1.5 s. Don\'t make new users wait for it.',
    scenario: 'After signing up, users get a confirmation email. The app calls the email provider during the sign-up request, so sign-up takes almost 2 seconds and fails whenever the provider is down.',
    requirements: { writeRps: 200, p99Ms: 200 },
    task: ['Move sending to the background: **App server → Queue → Workers → Email provider**.', 'Run enough **workers** to keep up (each sends 50 emails/s).'],
    think: ['What happens to queued emails if the provider is down for 10 minutes?', 'How do you avoid sending the same email twice if a worker crashes mid-send?'],
    answer: ['Sign-up writes the user and enqueues "send confirmation" (a few ms), then responds.', 'Workers: 200 emails/s ÷ 50 = 4 workers at 100%; 5 gives headroom.', 'Provider down: messages wait in the queue and are retried with backoff; nothing is lost.', 'Duplicates: store "sent" per user and message id, check before sending (idempotency).'],
    starter: D([C, LB, app(2), db(), N('email', 'externalService', { latencyMs: 1500 }, 'Email provider')], [...web, 'app>email']),
    solution: D([C, LB, app(2), db(), N('q', 'queue'), N('w', 'worker', { instances: 5 }), N('email', 'externalService', { latencyMs: 1500 }, 'Email provider')], [...web, 'app>q', 'q>w', 'w>email']),
    tests: [
      tNeed('queue', 'a Message queue'),
      tQueue,
      test('Sign-up doesn\'t wait for the email provider', "assert(!reaches('appServer', 'externalService', { sync: true }), 'The App server still calls the email provider directly. Remove that connection and send emails from workers.'); assert(reaches('queue', 'externalService'), 'Connect Queue → Worker → Email provider.');"),
    ],
    hints: ['Delete the App server → Email provider connection.', 'Workers: 200 ÷ 50 per worker = 4 at 100%.'],
  }),

  q({
    n: 14, slug: 'image-gallery', topic: 'small-systems', title: 'An image gallery',
    keywords: ['photo sharing', 'instagram', 'images'],
    summary: 'Images in object storage behind a CDN; descriptions in the database.',
    scenario: 'A photo gallery: people browse albums (30,000 image loads a second worldwide) and owners upload photos with captions. Right now every image goes through the app servers.',
    requirements: { readRps: 1000, writeRps: 20, staticRps: 30000, p99Ms: 150 },
    task: ['Keep image **files in object storage** and serve them through a **CDN**: **Client → CDN → Object storage**.', 'Keep captions and albums in the **database**.', 'No image traffic should reach the app servers.'],
    think: ['Where does each piece of data live (file, thumbnail, caption, album)?', 'How do you replace a photo without users seeing the old one from the CDN?'],
    answer: ['Files and thumbnails: object storage. Captions, albums, owners: SQL database.', 'CDN at 90% hits: storage sees 3,000 requests/s instead of 30,000, and users get images from nearby.', 'Uploads: app server (or signed URL) → storage; caption → database.', 'Replacing: use a new file name/version in the URL, so the CDN never serves a stale copy.'],
    starter: D([C, LB, app(2), db(), N('files', 'objectStorage')], [...web, 'app>files']),
    solution: D([C, N('cdn', 'cdn'), LB, app(2), db(), N('files', 'objectStorage')], ['c>cdn', 'cdn>files', ...web, 'app>files']),
    tests: [
      tNeed('cdn', 'a CDN'),
      test('The CDN serves images from object storage', "assert(linked('cdn', 'objectStorage'), 'Connect CDN → Object storage, so the CDN fetches images it doesn\\'t have yet.');"),
      test('Images don\'t go through the app servers', "var busy = all('appServer').filter(function (a) { return a.load.static > 0; }); assert(!busy.length, 'The app servers still handle ' + fmt(busy.reduce(function (s, a) { return s + a.load.static; }, 0)) + ' image requests/s. Connect the Client to the CDN.');"),
    ],
    hints: ['Connect Client → CDN and CDN → Object storage. Image requests then go to the CDN automatically.', 'The CDN answers 90% of image requests itself.'],
  }),

  q({
    n: 15, slug: 'course-platform', topic: 'small-systems', title: 'A course platform',
    summary: 'Learners browse courses and mark lessons complete. Cache the pages, record completions safely.',
    scenario: 'A course platform: learners browse course pages (read-heavy) and mark lessons complete (writes). It must stay up during a big launch.',
    requirements: { readRps: 6000, writeRps: 400, p99Ms: 100, availability: 99.9 },
    task: ['**Cache** course pages.', 'Record each completion once: a **unique constraint** on (learner, lesson).', 'Remove single points of failure and size the app servers.'],
    think: ['How do you show a learner\'s progress (5 of 12 lessons) quickly?', 'What happens if a learner double-clicks "Mark complete"?'],
    answer: ['courses and lessons are cached (they rarely change); completions(learner_id, lesson_id, completed_at) UNIQUE(learner_id, lesson_id).', 'Double-click: the second insert hits the constraint and is ignored (INSERT … ON CONFLICT DO NOTHING).', 'Progress: COUNT completions for the learner and course (indexed), or keep a counter per enrollment.', '6,400 req/s → 8 app servers; database with a replica and failover.'],
    starter: D([C, LB, app(4), db()], web),
    solution: D([C, LB, app(8), N('cache', 'cache', { hitRate: 0.8, nodes: 2 }), db({ ...HA_DB, uniqueKeys: 'learner_id + lesson_id' })], [...web, 'app>cache']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      tNeed('cache', 'a Cache'),
      test('Each completion is recorded once', "assert(/lesson/i.test(String(prop(one('sqlDatabase'), 'uniqueKeys'))), 'Add a unique constraint on learner_id + lesson_id.');"),
    ],
    hints: ['If the cache fails, the app falls back to the database, so a one-node cache isn\'t a single point of failure, but check the database could take every read.', 'Unique constraint: learner_id + lesson_id.'],
  }),

  q({
    n: 16, slug: 'job-tracker-reminders', topic: 'queues', title: 'Job applications with follow-up reminders',
    summary: 'Track applications and interviews, and email reminders on time without slowing the app.',
    scenario: 'A job-search tracker: users log applications and interview dates, and get an email reminder to follow up. Reminders are due all day long.',
    requirements: { readRps: 400, writeRps: 80, jobsRps: 30, p99Ms: 150 },
    task: ['Add a **Scheduler** that starts reminder jobs at the right time.', 'Send reminders through a **Queue → Workers → Email provider**, never from the app servers.'],
    think: ['How does the scheduler find reminders that are due? (which query, which index?)', 'What if the scheduler runs twice for the same minute?'],
    answer: ['applications(id, user_id, company, stage, applied_at); reminders(id, application_id, due_at, sent_at) index on (sent_at, due_at).', 'Every minute: select due, unsent reminders → enqueue one job each.', 'Workers send the email and set sent_at; enqueue and send are idempotent per reminder id, so a double run doesn\'t double-send.', 'App servers only read and write the tracker.'],
    starter: D([C, LB, app(2), db()], web),
    solution: D([C, LB, app(2), db(), N('sched', 'scheduler'), N('q', 'queue'), N('w', 'worker', { instances: 2 }), N('email', 'externalService', { latencyMs: 800 }, 'Email provider')], [...web, 'sched>q', 'q>w', 'w>email', 'w>db']),
    tests: [
      tNeed('scheduler', 'a Scheduler'),
      test('Reminders go Scheduler → Queue → Workers → Email provider', "assert(reaches('scheduler', 'queue') && linked('queue', 'worker') && reaches('worker', 'externalService'), 'Connect Scheduler → Queue → Worker → Email provider.');"),
      tQueue,
      test('App servers never wait for the email provider', "assert(!reaches('appServer', 'externalService', { sync: true }), 'Remove the App server → Email provider connection.');"),
    ],
    hints: ['The Scheduler starts the jobs; the requirements say 30 a second.', 'Workers can also update the database (mark the reminder sent).'],
  }),

  q({
    n: 17, slug: 'restaurant-menu', topic: 'caching', title: 'A restaurant menu',
    summary: 'Thousands read the menu; the admin changes it twice a day. Cache it, with a sensible expiry.',
    scenario: 'A restaurant chain\'s menu service: customers\' apps load the current menu 5,000 times a second; an administrator updates items a few times a day. Updates must show within 10 minutes.',
    requirements: { readRps: 5000, writeRps: 1, p99Ms: 60 },
    task: ['**Cache** the menu with a hit rate of at least 95%.', 'Set an **expiry (TTL)** of 10 minutes or less, so updates always appear in time.'],
    think: ['Cache-aside (delete on update) vs write-through: which fits here?', 'What would you show if the database is down but the cache has the menu?'],
    answer: ['Menu changes rarely and everyone reads the same data: perfect for caching (even a CDN for the menu JSON).', 'On update: write the database, delete the cached menu; TTL ≤ 600 s guarantees updates within 10 minutes even if a delete is missed.', 'If the database is down, serving the cached menu is far better than an error.'],
    starter: D([C, LB, app(7), db()], web),
    solution: D([C, LB, app(7), N('cache', 'cache', { hitRate: 0.98, ttlSeconds: 300 }), db()], [...web, 'app>cache']),
    tests: [
      test('The menu is cached with at least 95% hits', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Add a Cache and connect the app servers to it.'); assert(prop(c, 'hitRate') >= 0.95, 'Everyone reads the same menu, so set the hit rate to at least 0.95.');"),
      test('Updates appear within 10 minutes', "var ttl = prop(one('cache'), 'ttlSeconds'); assert(ttl > 0 && ttl <= 600, 'Set the cache expiry (TTL) to 600 seconds or less (and not 0, which never expires).');"),
    ],
    hints: ['TTL is in seconds: 10 minutes = 600.', 'Hit rate 0.98 is realistic when everyone reads the same thing.'],
  }),

  q({
    n: 18, slug: 'product-reviews', topic: 'small-systems', title: 'Product reviews',
    summary: 'Store a rating and a written review, one per customer per product.',
    scenario: 'Add reviews to a store: a 1–5 star rating and text. Each customer may review a product once (they can edit it). Product pages show the average rating and recent reviews.',
    requirements: { readRps: 2000, writeRps: 100, p99Ms: 100 },
    task: ['Enforce **one review per customer per product** in the database.', 'Index reviews by product so product pages load fast.'],
    think: ['Do you compute the average on every page view, or store it?', 'How do you stop fake or abusive reviews (who may review, moderation)?'],
    answer: ['reviews(id, product_id, user_id, rating, body, created_at) UNIQUE(product_id, user_id), index (product_id, created_at).', 'Store review_count and rating_sum on the product and update them with each review: averages without scanning.', 'Only verified buyers can review; reports go to a moderation queue.'],
    starter: D([C, LB, app(3), db({ indexed: false })], web),
    solution: D([C, LB, app(3), db({ indexed: true, uniqueKeys: 'product_id + user_id' })], web),
    tests: [
      test('One review per customer per product', "var u = String(prop(one('sqlDatabase'), 'uniqueKeys')); assert(/product/i.test(u) && /user/i.test(u), 'Add a unique constraint on product_id + user_id.');"),
      test('Reviews are indexed', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'Turn on indexes so product pages don\\'t scan every review.');"),
    ],
    hints: ['Two database settings.', 'Unique constraint: product_id + user_id.'],
  }),

  q({
    n: 19, slug: 'latest-events', topic: 'small-systems', title: 'The latest ten events',
    summary: 'Show each user their ten most recent events, fast, while events keep arriving.',
    scenario: 'An activity panel shows each user their ten latest events (logins, payments, messages). It\'s on every page, so it\'s read constantly, and new events arrive all the time.',
    requirements: { readRps: 8000, writeRps: 400, p99Ms: 100 },
    task: ['Index events so "latest ten for this user" is one quick lookup.', 'Take the read load off the database with a **cache** (and replicas if you need them).', 'Size the app servers.'],
    think: ['Which index answers "WHERE user_id = ? ORDER BY created_at DESC LIMIT 10"?', 'When a new event arrives, how does the cached list get updated?'],
    answer: ['Index (user_id, created_at DESC): the query reads exactly ten index entries.', 'Cache the list per user (key events:user_id); on a new event, delete or update that one key.', 'With 90% hits the database sees 800 reads/s; one replica spreads them.', 'Old events can be archived; only recent ones need to be fast.'],
    starter: D([C, LB, app(11), db({ indexed: false })], web),
    solution: D([C, LB, app(11), N('cache', 'cache', { hitRate: 0.9 }), db({ indexed: true, replicas: 1 })], [...web, 'app>cache']),
    tests: [
      tNeed('cache', 'a Cache'),
      test('Events are indexed by user and time', "assert(prop(one('sqlDatabase'), 'indexed') === true, 'Turn on indexes on the SQL database.');"),
    ],
    hints: ['8,400 req/s ÷ 1,000 → 11 app servers keeps them under 80%.', 'Index + cache; then check the database\'s load in Analysis.'],
  }),

  q({
    n: 20, slug: 'polls', topic: 'small-systems', title: 'A polling and voting system',
    keywords: ['voting', 'survey'],
    summary: 'Record one vote per person and show live results to everyone.',
    scenario: 'Live polls during a TV show: viewers vote (800 votes a second at peak) and everyone watches the results update (6,000 result views a second).',
    requirements: { readRps: 6000, writeRps: 800, p99Ms: 150 },
    task: ['Allow **one vote per person per poll** (unique constraint).', 'Serve results from a **cache** with a short expiry, so viewers see near-live totals without hammering the database.', 'Keep the database\'s load under 100%.'],
    think: ['Count votes with COUNT(*) on every view, or keep running totals?', 'How "live" must results be: every vote, or every few seconds?'],
    answer: ['votes(poll_id, user_id, option_id, created_at) UNIQUE(poll_id, user_id).', 'Keep totals per option (incremented with each vote, or recomputed every second); cache the results with a TTL of a few seconds.', 'Results a second or two old are fine for viewers and save thousands of queries a second.', 'At larger scale: votes into a queue, workers aggregate in batches.'],
    starter: D([C, LB, app(9), db()], web),
    solution: D([C, LB, app(9), N('cache', 'cache', { hitRate: 0.9, ttlSeconds: 2 }), db({ uniqueKeys: 'poll_id + user_id', replicas: 1 })], [...web, 'app>cache']),
    tests: [
      test('One vote per person per poll', "var u = String(prop(one('sqlDatabase'), 'uniqueKeys')); assert(/poll/i.test(u) && /user/i.test(u), 'Add a unique constraint on poll_id + user_id.');"),
      test('Results are cached with a short expiry', "var c = one('cache'); assert(c && linked('appServer', 'cache'), 'Add a Cache for the results.'); var ttl = prop(c, 'ttlSeconds'); assert(ttl > 0 && ttl <= 10, 'Set the cache TTL to 10 seconds or less so results stay nearly live.');"),
    ],
    hints: ['Writes all go to the primary: 800/s uses 80% of it. Reads must mostly come from the cache.', 'A read replica takes the remaining reads off the primary.'],
  }),
];

void tSpof;
