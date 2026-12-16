/**
 * System design blocks: what each one is, its teaching numbers and the settings a learner can change.
 *
 * The numbers are ROUND TEACHING NUMBERS, not benchmarks. They're chosen so the maths in a question
 * is easy to do by hand (1,000 requests/s per app server, 3,000 reads/s per database copy…), and the
 * notes say so. Change them here only together with the questions that depend on them.
 *
 * Pure TypeScript (no Angular): the canvas, the checks engine and the content checker all use it.
 */

export type BlockType =
  | 'client' | 'cdn' | 'loadBalancer' | 'apiGateway' | 'appServer' | 'worker' | 'realtimeGateway'
  | 'authService' | 'idService' | 'cache' | 'sqlDatabase' | 'nosqlStore' | 'objectStorage' | 'searchIndex'
  | 'queue' | 'scheduler' | 'externalService' | 'monitoring' | 'secretsManager'
  | 'llmApi' | 'gpuModelServer' | 'modelGateway' | 'semanticCache' | 'embeddingService' | 'vectorDatabase' | 'reranker'
  | 'guardrails' | 'agentOrchestrator' | 'featureStore' | 'modelRegistry' | 'trainingPipeline' | 'evaluationPipeline';

export type PropValue = number | string | boolean;

export interface PropSpec {
  key: string;
  label: string;
  kind: 'number' | 'boolean' | 'select' | 'text';
  default: PropValue;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  /** One sentence shown under the field. */
  help?: string;
}

export interface BlockSpec {
  type: BlockType;
  label: string;
  group: 'Users' | 'Traffic' | 'Compute' | 'Data' | 'Messaging' | 'Operations' | 'AI';
  /** What it does, one sentence (palette tooltip and notes). */
  summary: string;
  /** A managed cloud service: the provider runs it on many machines, so it's never a single point of failure. */
  managed: boolean;
  /** Requests (or messages) per second ONE instance handles. 0 = not on the request path. */
  capacity: number;
  /** Time this block adds to a request, in ms. */
  latencyMs: number;
  /** Chance one instance is up (0.995 = 99.5%). */
  availability: number;
  /** The setting that counts copies of this block, if it scales out. */
  scaleProp?: 'instances' | 'nodes';
  /** Data stores (load ends here; edges between two stores are replication). */
  store?: boolean;
  props: PropSpec[];
}

const REGIONS = [
  { value: '', label: 'Not set' },
  { value: 'us-east', label: 'US East' },
  { value: 'us-west', label: 'US West' },
  { value: 'eu-west', label: 'EU West' },
  { value: 'ap-south', label: 'Asia Pacific' },
];

/** Settings every block has. */
export const COMMON_PROPS: PropSpec[] = [
  { key: 'region', label: 'Region', kind: 'select', default: '', options: REGIONS, help: 'Where this block runs. Matters for multi-region and data residency questions.' },
];

const MODEL_KINDS = [
  { value: 'text', label: 'Text' }, { value: 'vision', label: 'Vision (reads images)' },
  { value: 'speech-to-text', label: 'Speech to text' }, { value: 'text-to-speech', label: 'Text to speech' },
  { value: 'image', label: 'Image generation' },
];

const instances = (label = 'Instances', max = 50): PropSpec =>
  ({ key: 'instances', label, kind: 'number', default: 1, min: 1, max, step: 1, help: 'Identical copies behind the same address. More copies = more capacity and no single point of failure.' });

export const CATALOG: Record<BlockType, BlockSpec> = {
  client: {
    type: 'client', label: 'Client', group: 'Users', managed: true, capacity: 0, latencyMs: 0, availability: 1,
    summary: 'Browsers and mobile apps. All traffic in the question starts here.',
    props: [],
  },
  cdn: {
    type: 'cdn', label: 'CDN', group: 'Traffic', managed: true, capacity: 1_000_000, latencyMs: 10, availability: 0.9999,
    summary: 'Copies of static files (images, scripts) on servers close to users. Serves hits itself and asks its origin only on a miss.',
    props: [
      { key: 'hitRate', label: 'Hit rate', kind: 'number', default: 0.9, min: 0, max: 0.99, step: 0.01, help: 'Share of requests answered from the CDN\'s copy (0.9 = 90%).' },
    ],
  },
  loadBalancer: {
    type: 'loadBalancer', label: 'Load balancer', group: 'Traffic', managed: true, capacity: 50_000, latencyMs: 2, availability: 0.9999,
    summary: 'Spreads incoming requests evenly across the servers behind it and skips servers that are down.',
    props: [],
  },
  apiGateway: {
    type: 'apiGateway', label: 'API gateway', group: 'Traffic', managed: true, capacity: 50_000, latencyMs: 5, availability: 0.9999,
    summary: 'The front door for an API: routing, authentication checks and rate limits in one place.',
    props: [
      { key: 'rateLimit', label: 'Rate limit per client (req/s)', kind: 'number', default: 0, min: 0, max: 100_000, step: 1, help: '0 = no limit. Requests over the limit get 429 Too Many Requests.' },
      { key: 'auth', label: 'Checks authentication', kind: 'boolean', default: false },
    ],
  },
  appServer: {
    type: 'appServer', label: 'App server', group: 'Compute', managed: false, capacity: 1_000, latencyMs: 20, availability: 0.995, scaleProp: 'instances',
    summary: 'Runs your application code: handles each request and calls the services and data stores it needs.',
    props: [
      instances(),
      { key: 'stateless', label: 'Stateless', kind: 'boolean', default: true, help: 'Keeps no user data in its own memory (sessions live in a shared store), so any instance can serve any request.' },
      { key: 'autoscale', label: 'Autoscaling', kind: 'boolean', default: false, help: 'Adds instances when traffic rises, up to the maximum.' },
      { key: 'maxInstances', label: 'Autoscaling maximum', kind: 'number', default: 10, min: 1, max: 200, step: 1 },
      { key: 'deploy', label: 'Deployments', kind: 'select', default: 'all-at-once', options: [
        { value: 'all-at-once', label: 'All at once' }, { value: 'rolling', label: 'Rolling' },
        { value: 'canary', label: 'Canary (small % first)' }, { value: 'blue-green', label: 'Blue-green' }] },
    ],
  },
  worker: {
    type: 'worker', label: 'Worker', group: 'Compute', managed: false, capacity: 50, latencyMs: 0, availability: 0.995, scaleProp: 'instances',
    summary: 'Runs background jobs it takes from a queue, so slow work never makes a user wait.',
    props: [
      instances(),
      { key: 'jobRate', label: 'Jobs per second (each)', kind: 'number', default: 50, min: 1, max: 10_000, step: 1, help: 'How many jobs one worker finishes per second.' },
    ],
  },
  realtimeGateway: {
    type: 'realtimeGateway', label: 'Realtime gateway', group: 'Compute', managed: false, capacity: 5_000, latencyMs: 5, availability: 0.995, scaleProp: 'instances',
    summary: 'Keeps open WebSocket connections so the server can push messages to users the moment they happen.',
    props: [instances()],
  },
  authService: {
    type: 'authService', label: 'Auth service', group: 'Compute', managed: false, capacity: 20_000, latencyMs: 5, availability: 0.999, scaleProp: 'instances',
    summary: 'Signs users in and checks who is allowed to do what (identity and permissions).',
    props: [instances()],
  },
  idService: {
    type: 'idService', label: 'ID generator', group: 'Compute', managed: false, capacity: 100_000, latencyMs: 1, availability: 0.999, scaleProp: 'instances',
    summary: 'Hands out unique IDs for new records.',
    props: [
      instances(),
      { key: 'scheme', label: 'ID scheme', kind: 'select', default: 'auto-increment', options: [
        { value: 'auto-increment', label: 'One shared counter' }, { value: 'uuid', label: 'Random UUIDs' },
        { value: 'snowflake', label: 'Time + machine ID + sequence' }] },
    ],
  },
  cache: {
    type: 'cache', label: 'Cache', group: 'Data', managed: false, capacity: 50_000, latencyMs: 1, availability: 0.999, scaleProp: 'nodes', store: true,
    summary: 'Keeps recently used data in memory so most reads never reach the database.',
    props: [
      { key: 'nodes', label: 'Nodes', kind: 'number', default: 1, min: 1, max: 50, step: 1, help: 'Cache servers. More nodes = more capacity and no single point of failure.' },
      { key: 'hitRate', label: 'Hit rate', kind: 'number', default: 0.8, min: 0, max: 0.99, step: 0.01, help: 'Share of reads found in the cache (0.8 = 80%).' },
      { key: 'ttlSeconds', label: 'Expiry (TTL, seconds)', kind: 'number', default: 300, min: 0, max: 86_400 * 30, step: 1, help: 'How long a cached value lives before it\'s fetched again. 0 = never expires.' },
      { key: 'writePolicy', label: 'On updates', kind: 'select', default: 'cache-aside', options: [
        { value: 'cache-aside', label: 'Cache-aside (delete the key, refill on next read)' },
        { value: 'write-through', label: 'Write-through (update cache and database together)' }] },
      { key: 'persistent', label: 'Survives restarts', kind: 'boolean', default: false, help: 'Writes its data to disk, so a restart doesn\'t empty it.' },
    ],
  },
  sqlDatabase: {
    type: 'sqlDatabase', label: 'SQL database', group: 'Data', managed: false, capacity: 3_000, latencyMs: 10, availability: 0.999, store: true,
    summary: 'Relational database (PostgreSQL, MySQL): tables, joins, transactions and constraints. One primary takes the writes.',
    props: [
      { key: 'replicas', label: 'Read replicas', kind: 'number', default: 0, min: 0, max: 15, step: 1, help: 'Copies that serve reads. Each adds 3,000 reads/s. They lag slightly behind the primary.' },
      { key: 'failover', label: 'Automatic failover', kind: 'boolean', default: false, help: 'Promotes a replica if the primary fails. Needs at least one replica.' },
      { key: 'readFrom', label: 'Reads go to', kind: 'select', default: 'replicas', options: [
        { value: 'replicas', label: 'Primary and replicas (spread out)' }, { value: 'primary', label: 'Primary only (always fresh)' }] },
      { key: 'replication', label: 'Replication', kind: 'select', default: 'async', options: [
        { value: 'async', label: 'Asynchronous (fast, replicas can lag)' }, { value: 'sync', label: 'Synchronous (no lag, slower writes)' }] },
      { key: 'indexed', label: 'Indexes on searched columns', kind: 'boolean', default: true, help: 'Without an index, every query scans the whole table: 20× slower.' },
      { key: 'uniqueKeys', label: 'Unique constraint', kind: 'text', default: '', help: 'Columns that must be unique together, e.g. doctor_id + slot.' },
      { key: 'concurrency', label: 'Concurrent updates', kind: 'select', default: 'last-write-wins', options: [
        { value: 'last-write-wins', label: 'Last write wins (earlier changes can be lost)' },
        { value: 'optimistic', label: 'Optimistic (version number; a stale update is rejected and retried)' },
        { value: 'locking', label: 'Row locks (one update at a time)' }] },
      { key: 'shards', label: 'Shards', kind: 'number', default: 1, min: 1, max: 256, step: 1, help: 'Splits the data across separate databases by a shard key. Each shard has its own primary.' },
      { key: 'shardKey', label: 'Shard key', kind: 'text', default: '', help: 'The column that decides which shard a row lives on, e.g. tenant_id.' },
      { key: 'appendOnly', label: 'Append-only', kind: 'boolean', default: false, help: 'Rows can be added but never updated or deleted.' },
      { key: 'backups', label: 'Backups', kind: 'select', default: 'none', options: [
        { value: 'none', label: 'None' }, { value: 'daily', label: 'Daily snapshots' }, { value: 'continuous', label: 'Continuous (point-in-time recovery)' }] },
      { key: 'tenancy', label: 'Tenant isolation', kind: 'select', default: 'none', options: [
        { value: 'none', label: 'None' }, { value: 'row-level', label: 'Row-level security (tenant_id on every row)' },
        { value: 'schema', label: 'Schema per tenant' }, { value: 'database', label: 'Database per tenant' }] },
    ],
  },
  nosqlStore: {
    type: 'nosqlStore', label: 'NoSQL store', group: 'Data', managed: false, capacity: 10_000, latencyMs: 5, availability: 0.999, scaleProp: 'nodes', store: true,
    summary: 'Key-value or document store (DynamoDB, Cassandra): spreads data across many nodes by a partition key.',
    props: [
      { key: 'nodes', label: 'Nodes', kind: 'number', default: 3, min: 1, max: 500, step: 1 },
      { key: 'replicationFactor', label: 'Copies of each item', kind: 'number', default: 3, min: 1, max: 7, step: 1, help: 'Each item is stored on this many nodes. Each write costs this many node writes.' },
      { key: 'partitionKey', label: 'Partition key', kind: 'text', default: '', help: 'Decides which nodes hold an item, e.g. user_id.' },
      { key: 'consistency', label: 'Reads', kind: 'select', default: 'eventual', options: [
        { value: 'eventual', label: 'Eventual (fastest, may be stale)' }, { value: 'quorum', label: 'Quorum (majority of copies)' }, { value: 'strong', label: 'Strong (always latest)' }] },
      { key: 'conflicts', label: 'Concurrent write conflicts', kind: 'select', default: 'last-write-wins', options: [
        { value: 'last-write-wins', label: 'Last write wins' }, { value: 'version-vectors', label: 'Version vectors (detect, then merge)' }, { value: 'crdt', label: 'CRDTs (merge automatically)' }] },
    ],
  },
  objectStorage: {
    type: 'objectStorage', label: 'Object storage', group: 'Data', managed: true, capacity: 100_000, latencyMs: 50, availability: 0.9999, store: true,
    summary: 'Durable storage for files (S3-style): photos, videos, uploads and backups.',
    props: [
      { key: 'multipart', label: 'Resumable (multipart) uploads', kind: 'boolean', default: false, help: 'Large files go up in parts; an interrupted upload resumes from the last part.' },
      { key: 'versioning', label: 'Keep old versions', kind: 'boolean', default: false },
    ],
  },
  searchIndex: {
    type: 'searchIndex', label: 'Search index', group: 'Data', managed: false, capacity: 2_000, latencyMs: 15, availability: 0.999, scaleProp: 'instances', store: true,
    summary: 'Full-text and prefix search (Elasticsearch-style), kept in sync from the main database.',
    props: [instances()],
  },
  queue: {
    type: 'queue', label: 'Message queue', group: 'Messaging', managed: true, capacity: 5_000, latencyMs: 5, availability: 0.9999,
    summary: 'Holds messages until workers take them. The sender doesn\'t wait for the work to be done.',
    props: [
      { key: 'partitions', label: 'Partitions', kind: 'number', default: 1, min: 1, max: 1_000, step: 1, help: 'Each partition handles 5,000 messages/s. Order is kept within a partition.' },
      { key: 'ordering', label: 'Ordering', kind: 'select', default: 'none', options: [
        { value: 'none', label: 'No order guarantee' }, { value: 'per-key', label: 'In order per key' }, { value: 'global', label: 'One global order' }] },
      { key: 'orderingKey', label: 'Ordering key', kind: 'text', default: '', help: 'Messages with the same key stay in order, e.g. account_id.' },
      { key: 'dlq', label: 'Dead-letter queue', kind: 'boolean', default: false, help: 'Messages that keep failing are moved aside after a few tries, so they don\'t block the rest.' },
      { key: 'retentionHours', label: 'Keeps messages for (hours)', kind: 'number', default: 24, min: 1, max: 24 * 365, step: 1 },
    ],
  },
  scheduler: {
    type: 'scheduler', label: 'Scheduler', group: 'Messaging', managed: true, capacity: 10_000, latencyMs: 0, availability: 0.9999,
    summary: 'Starts jobs at a set time or on a repeating schedule (cron).',
    props: [],
  },
  externalService: {
    type: 'externalService', label: 'External service', group: 'Operations', managed: true, capacity: 1_000, latencyMs: 200, availability: 0.99,
    summary: 'A service another company runs: payments, email, SMS, maps. You can\'t make it faster or more reliable, only protect yourself from it.',
    props: [
      { key: 'latencyMs', label: 'Typical latency (ms)', kind: 'number', default: 200, min: 1, max: 30_000, step: 1 },
      { key: 'availabilityPct', label: 'Availability (%)', kind: 'number', default: 99, min: 50, max: 100, step: 0.01 },
      { key: 'capacity', label: 'Requests/s it accepts', kind: 'number', default: 1_000, min: 1, max: 1_000_000, step: 1 },
    ],
  },
  monitoring: {
    type: 'monitoring', label: 'Monitoring', group: 'Operations', managed: true, capacity: 0, latencyMs: 0, availability: 1,
    summary: 'Collects metrics, logs and traces from the other blocks, and alerts people when something is wrong.',
    props: [
      { key: 'metrics', label: 'Metrics', kind: 'boolean', default: true },
      { key: 'logs', label: 'Logs', kind: 'boolean', default: true },
      { key: 'traces', label: 'Distributed traces', kind: 'boolean', default: false },
      { key: 'alerts', label: 'Alerts on user-facing symptoms', kind: 'boolean', default: false },
    ],
  },
  secretsManager: {
    type: 'secretsManager', label: 'Secrets manager', group: 'Operations', managed: true, capacity: 0, latencyMs: 0, availability: 1,
    summary: 'Stores passwords, API keys and certificates, and hands them only to the services allowed to use them.',
    props: [
      { key: 'rotationDays', label: 'Rotate every (days)', kind: 'number', default: 0, min: 0, max: 365, step: 1, help: '0 = never rotated automatically.' },
    ],
  },
  // AI blocks. Prices are ROUND EXAMPLE PRICES (not any provider's price list), so the cost maths is easy by hand.
  llmApi: {
    type: 'llmApi', label: 'LLM API', group: 'AI', managed: true, capacity: 50, latencyMs: 500, availability: 0.999,
    summary: 'A large language model hosted by a provider, called over HTTPS with an API key. Slow, priced per token, and limited to a number of requests per second.',
    props: [
      { key: 'rateLimit', label: 'Rate limit (requests/s)', kind: 'number', default: 50, min: 1, max: 100_000, step: 1, help: 'The most requests per second the provider accepts from your account. Over it, calls fail with 429 Too Many Requests.' },
      { key: 'inputTokens', label: 'Input tokens per request', kind: 'number', default: 500, min: 1, max: 1_000_000, step: 1, help: 'Instructions + the user\'s message + any history or documents sent. A token is about ¾ of a word.' },
      { key: 'outputTokens', label: 'Max output tokens per answer', kind: 'number', default: 1000, min: 1, max: 100_000, step: 1, help: 'The longest answer the model may write. Longer answers cost more and take longer.' },
      { key: 'inputPrice', label: 'Price per 1M input tokens ($)', kind: 'number', default: 1, min: 0, max: 1000, step: 0.01, help: 'Example price. Real prices differ by model and change often.' },
      { key: 'outputPrice', label: 'Price per 1M output tokens ($)', kind: 'number', default: 4, min: 0, max: 1000, step: 0.01, help: 'Example price. Writing tokens usually costs more than reading them.' },
      { key: 'firstTokenMs', label: 'Time to first token (ms)', kind: 'number', default: 500, min: 1, max: 60_000, step: 1, help: 'How long the model takes before it starts writing.' },
      { key: 'tokensPerSecond', label: 'Output speed (tokens/s)', kind: 'number', default: 50, min: 1, max: 10_000, step: 1, help: 'How fast the model writes once it has started.' },
      { key: 'streaming', label: 'Streams the answer', kind: 'boolean', default: false, help: 'Sends words to the user as they are written. The user waits only for the first token, not the whole answer.' },
      { key: 'modelKind', label: 'Kind of model', kind: 'select', default: 'text', options: MODEL_KINDS, help: 'What the model reads and writes. A label only: set tokens, speed and prices to match.' },
      { key: 'batchMode', label: 'Batch mode (half price)', kind: 'boolean', default: false, help: 'Requests are sent in bulk and answered within hours, at half the price. Only for work nobody is waiting for.' },
    ],
  },
  gpuModelServer: {
    type: 'gpuModelServer', label: 'GPU model server', group: 'AI', managed: false, capacity: 0, latencyMs: 200, availability: 0.995, scaleProp: 'instances',
    summary: 'A model you run yourself on rented GPUs (an open model, or your own). Paid per GPU-hour whether busy or idle; capacity grows with GPUs.',
    props: [
      instances('GPUs', 500),
      { key: 'outputTokens', label: 'Max output tokens per answer', kind: 'number', default: 500, min: 1, max: 100_000, step: 1, help: 'Longer answers use more of each GPU\'s throughput.' },
      { key: 'batching', label: 'Batches requests', kind: 'boolean', default: true, help: 'Runs many requests through the GPU together: about 3× the throughput, for +50 ms before the first token.' },
      { key: 'gpuTokensPerSecond', label: 'Throughput per GPU (tokens/s, unbatched)', kind: 'number', default: 700, min: 1, max: 1_000_000, step: 1, help: 'Output tokens one GPU writes per second across all requests, without batching. Batching triples it.' },
      { key: 'firstTokenMs', label: 'Time to first token (ms)', kind: 'number', default: 200, min: 1, max: 60_000, step: 1 },
      { key: 'tokensPerSecond', label: 'Output speed per answer (tokens/s)', kind: 'number', default: 40, min: 1, max: 10_000, step: 1 },
      { key: 'streaming', label: 'Streams the answer', kind: 'boolean', default: false },
      { key: 'gpuHourPrice', label: 'Price per GPU-hour ($)', kind: 'number', default: 2, min: 0, max: 1000, step: 0.01, help: 'Example price. You pay for every hour a GPU runs.' },
      { key: 'modelKind', label: 'Kind of model', kind: 'select', default: 'text', options: MODEL_KINDS },
    ],
  },
  modelGateway: {
    type: 'modelGateway', label: 'Model gateway', group: 'AI', managed: false, capacity: 20_000, latencyMs: 5, availability: 0.999, scaleProp: 'instances',
    summary: 'One entry point for model calls: routes each request to a model or provider, fails over when one is down, and enforces keys, quotas and logging.',
    props: [
      instances(),
      { key: 'routing', label: 'Routing', kind: 'select', default: 'failover', options: [
        { value: 'failover', label: 'Failover (primary first, then the next)' }, { value: 'split', label: 'Split evenly' }],
        help: 'Failover: all traffic goes to the first connection; the others take over if it fails.' },
      { key: 'quotas', label: 'Quotas per team or customer', kind: 'boolean', default: false },
      { key: 'auditLog', label: 'Logs every call (audit)', kind: 'boolean', default: false },
      { key: 'redactsPii', label: 'Removes personal data before sending', kind: 'boolean', default: false },
    ],
  },
  semanticCache: {
    type: 'semanticCache', label: 'Semantic cache', group: 'AI', managed: false, capacity: 20_000, latencyMs: 25, availability: 0.999, scaleProp: 'nodes', store: true,
    summary: 'Returns a saved answer when a new question means the same as an earlier one (compared as embeddings). Hits skip the model entirely.',
    props: [
      { key: 'nodes', label: 'Nodes', kind: 'number', default: 1, min: 1, max: 50, step: 1 },
      { key: 'hitRate', label: 'Hit rate', kind: 'number', default: 0.3, min: 0, max: 0.95, step: 0.01, help: 'Share of questions answered from the cache. Depends on how repetitive the questions are.' },
      { key: 'similarity', label: 'Similarity threshold', kind: 'number', default: 0.95, min: 0.5, max: 1, step: 0.01, help: 'How alike two questions must be to share an answer. Lower = more hits, more wrong answers.' },
      { key: 'ttlSeconds', label: 'Expiry (TTL, seconds)', kind: 'number', default: 86_400, min: 0, max: 86_400 * 30, step: 1 },
    ],
  },
  embeddingService: {
    type: 'embeddingService', label: 'Embedding service', group: 'AI', managed: false, capacity: 1_000, latencyMs: 20, availability: 0.995, scaleProp: 'instances',
    summary: 'Turns text (or images) into embeddings: lists of numbers where similar meanings are close together. Used for search, retrieval and caching.',
    props: [instances()],
  },
  vectorDatabase: {
    type: 'vectorDatabase', label: 'Vector database', group: 'AI', managed: false, capacity: 1_000, latencyMs: 10, availability: 0.999, store: true,
    summary: 'Stores embeddings and finds the nearest ones to a query: the "find similar" step of retrieval and semantic search.',
    props: [
      { key: 'nodes', label: 'Shards', kind: 'number', default: 1, min: 1, max: 1_000, step: 1, help: 'Each shard holds part of the vectors. Up to 100 million vectors fit on one shard.' },
      { key: 'replicas', label: 'Copies of each shard', kind: 'number', default: 1, min: 1, max: 9, step: 1, help: 'Each copy adds query capacity and survives a node failing.' },
      { key: 'vectorsMillions', label: 'Vectors stored (millions)', kind: 'number', default: 1, min: 0, max: 1_000_000, step: 1 },
      { key: 'index', label: 'Search', kind: 'select', default: 'approximate', options: [
        { value: 'approximate', label: 'Approximate (fast, 1,000 queries/s per copy, 10 ms)' },
        { value: 'exact', label: 'Exact (compares every vector: 50 queries/s, 100 ms)' }] },
      { key: 'metadataFilter', label: 'Filters by metadata', kind: 'boolean', default: false, help: 'Limits results by fields such as tenant or permissions, inside the search.' },
    ],
  },
  reranker: {
    type: 'reranker', label: 'Reranker', group: 'AI', managed: false, capacity: 500, latencyMs: 50, availability: 0.995, scaleProp: 'instances',
    summary: 'A small model that re-orders the top search results by how well they answer the question, so the best few go to the LLM.',
    props: [instances()],
  },
  guardrails: {
    type: 'guardrails', label: 'Guardrails', group: 'AI', managed: false, capacity: 2_000, latencyMs: 30, availability: 0.995, scaleProp: 'instances',
    summary: 'Checks what goes into a model (prompt injection, personal data) and what comes out (harmful content, leaked data) before anyone sees it.',
    props: [
      instances(),
      { key: 'checkInput', label: 'Checks input', kind: 'boolean', default: false, help: '30 ms. Blocks prompt injection and removes personal data before the model sees it.' },
      { key: 'checkOutput', label: 'Checks output', kind: 'boolean', default: false, help: '30 ms. Blocks harmful content and leaked data before the user sees it.' },
    ],
  },
  agentOrchestrator: {
    type: 'agentOrchestrator', label: 'Agent orchestrator', group: 'AI', managed: false, capacity: 500, latencyMs: 10, availability: 0.995, scaleProp: 'instances',
    summary: 'Runs an agent: asks the model what to do next, calls the tools it chooses, and repeats until the task is done or a limit is hit.',
    props: [
      instances(),
      { key: 'maxSteps', label: 'Step limit', kind: 'number', default: 0, min: 0, max: 100, step: 1, help: 'Most model calls per task. 0 = no limit (counted as 10; a looping agent can run up any bill).' },
      { key: 'toolAllowlist', label: 'Only allowed tools', kind: 'boolean', default: false, help: 'The agent can call only the tools you listed, with the user\'s permissions.' },
      { key: 'approval', label: 'Asks a person before risky actions', kind: 'boolean', default: false, help: 'Refunds, deletions and payments wait for a human to approve.' },
    ],
  },
  featureStore: {
    type: 'featureStore', label: 'Feature store', group: 'AI', managed: false, capacity: 20_000, latencyMs: 2, availability: 0.999, scaleProp: 'nodes', store: true,
    summary: 'Precomputed facts about users and items (features) for models to use: fresh values for live scoring, history for training.',
    props: [
      { key: 'nodes', label: 'Nodes', kind: 'number', default: 1, min: 1, max: 100, step: 1 },
      { key: 'online', label: 'Online store (millisecond reads)', kind: 'boolean', default: true },
    ],
  },
  modelRegistry: {
    type: 'modelRegistry', label: 'Model registry', group: 'AI', managed: true, capacity: 0, latencyMs: 0, availability: 1,
    summary: 'Keeps every version of a model or prompt with its test results, so releases are traceable and a bad one can be rolled back. Not on the request path.',
    props: [
      { key: 'rollout', label: 'Releases', kind: 'select', default: 'all-at-once', options: [
        { value: 'all-at-once', label: 'All at once' }, { value: 'canary', label: 'Canary (small % first)' }, { value: 'shadow', label: 'Shadow (runs alongside, not shown)' }] },
    ],
  },
  trainingPipeline: {
    type: 'trainingPipeline', label: 'Training pipeline', group: 'AI', managed: false, capacity: 0, latencyMs: 0, availability: 1,
    summary: 'Trains or fine-tunes models from stored data on a schedule. Off the request path: it produces new model versions.',
    props: [
      { key: 'schedule', label: 'Runs', kind: 'select', default: 'weekly', options: [
        { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'on-demand', label: 'On demand' }] },
    ],
  },
  evaluationPipeline: {
    type: 'evaluationPipeline', label: 'Evaluation pipeline', group: 'AI', managed: false, capacity: 0, latencyMs: 0, availability: 1,
    summary: 'Scores model answers against test sets and samples of live traffic, and blocks releases that get worse. Off the request path.',
    props: [
      { key: 'sampleRate', label: 'Share of live traffic sampled', kind: 'number', default: 0, min: 0, max: 1, step: 0.01 },
      { key: 'gatesReleases', label: 'Blocks releases that score worse', kind: 'boolean', default: false },
    ],
  },
};

/** Settings on a connection. */
export const EDGE_PROPS: PropSpec[] = [
  { key: 'traffic', label: 'Carries', kind: 'select', default: 'all', options: [
    { value: 'all', label: 'Everything' }, { value: 'reads', label: 'Reads only' }, { value: 'writes', label: 'Writes only' }, { value: 'static', label: 'Static files only' }] },
  { key: 'timeoutMs', label: 'Timeout (ms)', kind: 'number', default: 0, min: 0, max: 60_000, step: 1, help: '0 = wait forever.' },
  { key: 'retries', label: 'Retries', kind: 'number', default: 0, min: 0, max: 10, step: 1 },
  { key: 'backoff', label: 'Exponential backoff with jitter', kind: 'boolean', default: false, help: 'Waits longer between each retry, with some randomness, so retries don\'t arrive all at once.' },
  { key: 'circuitBreaker', label: 'Circuit breaker', kind: 'boolean', default: false, help: 'Stops calling a failing service for a while instead of piling more requests onto it.' },
  { key: 'fallback', label: 'Fallback if it fails', kind: 'boolean', default: false, help: 'The request still succeeds without this call (cached or default data, or "try again later").' },
  { key: 'idempotencyKey', label: 'Sends an idempotency key', kind: 'boolean', default: false, help: 'Each request carries a unique key, so a repeated request has no extra effect.' },
];

export const BLOCK_TYPES = Object.keys(CATALOG) as BlockType[];

/** A block's setting, falling back to the catalogue default. */
export function propOf(type: BlockType, props: Record<string, PropValue> | undefined, key: string): PropValue | undefined {
  if (props && key in props) return props[key];
  const spec = CATALOG[type]?.props.find(p => p.key === key) ?? COMMON_PROPS.find(p => p.key === key);
  return spec?.default;
}

export function edgePropOf(props: Record<string, PropValue> | undefined, key: string): PropValue | undefined {
  if (props && key in props) return props[key];
  return EDGE_PROPS.find(p => p.key === key)?.default;
}
