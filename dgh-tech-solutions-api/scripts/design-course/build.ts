/**
 * Builds one system design question: slug, instructions, starter and solution files, tests.
 *
 * A design exercise has two files:
 * - design.json: the diagram (blocks, connections, settings) plus the question's requirements.
 *   The browser analyses it (load, latency, availability, single points of failure) and the
 *   tests are JavaScript assertions over that analysis (helpers: client hands-on/runtime/design/prelude.ts).
 * - answer.md: the learner's write-up, following the ten steps from the notes. Not graded.
 *   The solution's answer.md is the full model answer from answers/<slug>.md (10 steps; see
 *   answers/README.md), with {{diagram}} replaced by a Mermaid diagram generated from the
 *   solution design, so the answer's diagram always matches the graded one. Without a file, the
 *   key points from the question are used.
 *
 * Block positions are laid out automatically (column = distance from the client), so a question
 * only lists blocks and connections.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { ExerciseTest, LevelKey, ReactExercise } from '../react-course/types';

export interface DesignExercise extends ReactExercise { runtime: 'design' }

type Props = Record<string, number | string | boolean>;
export interface NodeSpec { id: string; type: string; props?: Props; label?: string; }
export interface EdgeSpec { from: string; to: string; props?: Props; }
export interface Requirements {
  readRps?: number; writeRps?: number; staticRps?: number; jobsRps?: number; p99Ms?: number; availability?: number;
  /** Most the design may spend per day on AI models, in dollars (example prices). */
  costPerDay?: number;
  /** Average traffic over a day as a share of the peak (0.25 = a quarter). Used for daily cost. */
  dailyAverageShare?: number;
  /** What reads and writes are in this question, e.g. { writes: 'chat messages' }. */
  trafficNames?: { reads?: string; writes?: string };
}
export interface Diagram { nodes: NodeSpec[]; edges: EdgeSpec[]; }

/** A block: N('db', 'sqlDatabase', { replicas: 1 }, 'Orders DB'). */
export const N = (id: string, type: string, props?: Props, label?: string): NodeSpec => ({ id, type, ...(props ? { props } : {}), ...(label ? { label } : {}) });
/** A connection: E('app>db') or E('app>pay', { timeoutMs: 300 }). */
export const E = (spec: string, props?: Props): EdgeSpec => {
  const [from, to] = spec.split('>').map(s => s.trim());
  return { from, to, ...(props ? { props } : {}) };
};
/** Several plain connections: chain('c>lb', 'lb>app'). */
export const edges = (...specs: (string | EdgeSpec)[]) => specs.map(s => (typeof s === 'string' ? E(s) : s));
export const D = (nodes: NodeSpec[], edgeList: (string | EdgeSpec)[]): Diagram => ({ nodes, edges: edges(...edgeList) });

export const test = (name: string, code: string): ExerciseTest => ({ name, code });
export const tConnected = test('Every block is connected', 'checkConnected();');
export const tLoad = test('Every block can handle the traffic', 'checkLoad();');
export const tSpof = test('No single point of failure', 'checkNoSpof();');
export const tQueue = test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();');
export const tLatency = (ms: number) => test(`Estimated p99 is ${ms.toLocaleString('en-US')} ms or less`, 'checkLatency();');
export const tAvail = (pct: number) => test(`Estimated availability is at least ${pct}%`, 'checkAvailability();');
export const tCost = (dollars: number) => test(`Estimated model cost is $${dollars.toLocaleString('en-US')} a day or less`, 'checkCost();');
export const tNeed = (type: string, what: string, name?: string) => test(name ?? `Uses ${what}`, `need(${JSON.stringify(type)}, ${JSON.stringify(what)});`);

export interface DesignSpec {
  n: number;
  title: string;
  slug: string;
  topic: string;
  summary: string;
  /** The situation, in a sentence or two. */
  scenario: string;
  requirements: Requirements;
  /** What to build or change on the canvas: shown as a list. */
  task: string[];
  /** Write-up prompts for answer.md (not graded). */
  think: string[];
  /** The model answer's key points (in the solution's answer.md). */
  answer: string[];
  starter: Diagram;
  solution: Diagram;
  /** Tests after the standard ones. */
  tests: ExerciseTest[];
  /** Standard tests to add: load, latency, availability, single points of failure. Default: those the requirements imply. */
  standard?: ('load' | 'latency' | 'availability' | 'spof' | 'cost')[];
  hints: string[];
  minutes?: number;
  /** Extra search words: the names interviewers use for this problem (e.g. "tinyurl", "dropbox"). */
  keywords?: string[];
}

export const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };
const minutesFor = (level: LevelKey, m?: number) => m ?? (level === 'Beginner' ? 15 : level === 'Intermediate' ? 20 : 30);
const fmt = (n: number) => n.toLocaleString('en-US');

/** Columns by distance from the clients (longest path), rows in listing order. */
export function layout(d: Diagram): { id: string; type: string; x: number; y: number; props?: Props; label?: string }[] {
  const depth = new Map<string, number>(d.nodes.map(n => [n.id, 0]));
  for (let pass = 0; pass < d.nodes.length; pass++) {
    let changed = false;
    for (const e of d.edges) {
      const to = d.nodes.find(n => n.id === e.to);
      if (!to || OFF_PATH.includes(to.type)) continue;
      const next = (depth.get(e.from) ?? 0) + 1;
      if (next > (depth.get(e.to) ?? 0) && next < 12) { depth.set(e.to, next); changed = true; }
    }
    if (!changed) break;
  }
  const rows = new Map<number, number>();
  return d.nodes.map(n => {
    const col = OFF_PATH.includes(n.type) ? Math.max(1, ...depth.values()) + 1 : depth.get(n.id)!;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    return { id: n.id, type: n.type, x: 40 + col * 230, y: 60 + row * 130, ...(n.props ? { props: n.props } : {}), ...(n.label ? { label: n.label } : {}) };
  });
}

export function designJson(d: Diagram, req: Requirements): string {
  for (const e of d.edges) {
    if (!d.nodes.some(n => n.id === e.from) || !d.nodes.some(n => n.id === e.to)) throw new Error(`Connection ${e.from}>${e.to} points at a missing block.`);
  }
  const doc = {
    version: 1,
    requirements: req,
    nodes: layout(d),
    edges: d.edges.map((e, i) => ({ id: `e${i + 1}`, from: e.from, to: e.to, ...(e.props ? { props: e.props } : {}) })),
  };
  return JSON.stringify(doc, null, 2) + '\n';
}

export function requirementLines(r: Requirements): string[] {
  const out: string[] = [];
  if (r.readRps) out.push(`**${fmt(r.readRps)}** ${r.trafficNames?.reads ?? 'reads'} per second${r.trafficNames?.reads ? ' at peak (reads)' : ''}`);
  if (r.writeRps) out.push(`**${fmt(r.writeRps)}** ${r.trafficNames?.writes ?? 'writes'} per second${r.trafficNames?.writes ? ' at peak (writes)' : ''}`);
  if (r.staticRps) out.push(`**${fmt(r.staticRps)}** image/file downloads per second`);
  if (r.jobsRps) out.push(`**${fmt(r.jobsRps)}** scheduled jobs per second`);
  if (r.p99Ms) out.push(`p99 latency of **${fmt(r.p99Ms)} ms** or less`);
  if (r.availability) out.push(`**${r.availability}%** availability`);
  if (r.dailyAverageShare) out.push(`Over a whole day, traffic averages **${Math.round(r.dailyAverageShare * 100)}%** of the peak`);
  if (r.costPerDay) out.push(`AI model budget of **$${fmt(r.costPerDay)} a day** or less (example prices)`);
  return out;
}

// The same ten steps, with the same names, as the model answers, so learners can compare step by step.
// Each heading carries the step's questions as a comment (hidden in the preview).
const WRITE_UP_STEPS: { title: string; ask: string[] }[] = [
  { title: 'Clarify the problem and scope', ask: ['Who uses the system, and what are the main use cases?', "What's in scope and out of scope?", 'Separate facts in the question from assumptions you make.'] },
  { title: 'Define requirements', ask: ['Functional: what must the system do?', 'Non-functional: how well must it work? Scale, latency, availability, consistency, durability, security, cost.', "Use the question's targets; label your own as assumptions."] },
  { title: 'Estimate the scale', ask: ['Peak requests per second, read/write ratio, storage, bandwidth, growth.', 'Show the rough calculation and what it implies. Skip numbers that would not change the design.'] },
  { title: 'Identify the main flows', ask: ['The most important user actions and how data moves through the system.', 'Edge cases: duplicate requests, missing data, retries, races.'] },
  { title: 'Define APIs or system interfaces', ask: ['Endpoints, events or operations with inputs, outputs and important errors.', 'Cover every in-scope function. Not every system needs REST.'] },
  { title: 'Define the data model', ask: ['Main records, keys, indexes and access patterns.', 'How the model supports the APIs and the load.'] },
  { title: 'Draw the high-level design', ask: ['The blocks and connections on your canvas.', 'Walk through the read, write or event paths. Start with the simplest design that works.'] },
  { title: 'Deep-dive into the hardest parts', ask: ['One or two risks or bottlenecks.', 'How your approach works, the alternatives, and why yours fits.'] },
  { title: 'Review trade-offs, failures, and protections', ask: ['Costs and benefits of your main choices.', 'Failures, retries, timeouts, recovery, degraded operation.', 'Security, privacy and abuse protections.'] },
  { title: 'Cover operations and validate the design', ask: ['Metrics and alerts: latency, errors, saturation, data lag.', 'Check each requirement against your design.', "Summary, limitations, and what you'd change if requirements grow."] },
];

function writeUp(title: string, think: string[]): string {
  return [
    `# ${title}: my write-up`,
    '',
    '<!-- Not graded. Answer each step in a few lines, then compare with the model answer step by step.',
    'For this question, think about:',
    ...think.map(t => `  - ${t}`),
    '-->',
    '',
    ...WRITE_UP_STEPS.flatMap((st, i) => [`## ${i + 1}. ${st.title}`, '', `<!-- ${st.ask.join(' ')} -->`, '', '']),
  ].join('\n');
}

const TYPE_LABEL: Record<string, string> = {
  client: 'Client', cdn: 'CDN', loadBalancer: 'Load balancer', apiGateway: 'API gateway', appServer: 'App server', worker: 'Worker',
  realtimeGateway: 'Realtime gateway', authService: 'Auth service', idService: 'ID generator', cache: 'Cache', sqlDatabase: 'SQL database',
  nosqlStore: 'NoSQL store', objectStorage: 'Object storage', searchIndex: 'Search index', queue: 'Message queue', scheduler: 'Scheduler',
  externalService: 'External service', monitoring: 'Monitoring', secretsManager: 'Secrets manager', llmApi: 'LLM API',
  gpuModelServer: 'GPU model server', modelGateway: 'Model gateway', semanticCache: 'Semantic cache', embeddingService: 'Embedding service',
  vectorDatabase: 'Vector database', reranker: 'Reranker', guardrails: 'Guardrails', agentOrchestrator: 'Agent orchestrator',
  featureStore: 'Feature store', modelRegistry: 'Model registry', trainingPipeline: 'Training pipeline', evaluationPipeline: 'Evaluation pipeline',
};
const STORES = new Set(['cache', 'sqlDatabase', 'nosqlStore', 'objectStorage', 'searchIndex', 'semanticCache', 'vectorDatabase', 'featureStore']);
const CACHE_TYPES = new Set(['cache', 'semanticCache']);
/** Blocks off the request path, drawn in the last column. */
const OFF_PATH = ['monitoring', 'secretsManager', 'modelRegistry', 'trainingPipeline', 'evaluationPipeline'];

/** "4 instances · autoscale", "1 replica · failover"…: the settings that matter on a diagram. */
function blockDetail(n: NodeSpec): string {
  const p = n.props ?? {}, bits: string[] = [];
  const plural = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (typeof p.instances === 'number') bits.push(plural(p.instances, 'instance'));
  if (p.autoscale) bits.push(`autoscale to ${p.maxInstances ?? '?'}`);
  if (typeof p.nodes === 'number') bits.push(plural(p.nodes, 'node'));
  if (typeof p.shards === 'number' && p.shards > 1) bits.push(`${p.shards} shards${p.shardKey ? ` by ${p.shardKey}` : ''}`);
  if (typeof p.replicas === 'number' && p.replicas > 0) bits.push(plural(p.replicas, 'replica'));
  if (p.failover) bits.push('auto failover');
  if (typeof p.hitRate === 'number') bits.push(`${Math.round(p.hitRate * 100)}% hits`);
  if (typeof p.partitions === 'number') bits.push(plural(p.partitions, 'partition'));
  if (typeof p.maxSteps === 'number' && p.maxSteps > 0) bits.push(`max ${p.maxSteps} steps`);
  if (p.checkInput || p.checkOutput) bits.push(['input', 'output'].filter(k => p[k === 'input' ? 'checkInput' : 'checkOutput']).join(' + ') + ' checks');
  if (p.routing === 'split') bits.push('split'); else if (typeof p.routing === 'string') bits.push('failover');
  if (p.batchMode) bits.push('batch mode');
  if (p.batching === false) bits.push('no batching');
  if (p.index === 'exact') bits.push('exact search');
  if (p.metadataFilter) bits.push('metadata filters');
  if (typeof p.outputTokens === 'number') bits.push(`max ${fmt(p.outputTokens)} output tokens`);
  if (p.streaming) bits.push('streaming');
  if (p.region) bits.push(String(p.region));
  return bits.join(' · ');
}

/** Icon name in the "dgh" Mermaid icon pack: the block type in kebab case ("sqlDatabase" → "sql-database"). */
export const iconName = (type: string) => type.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

/** A Mermaid flowchart of a design (shapes by block type, dashed lines for async and replication). */
export function mermaidFor(d: Diagram): string {
  const id = (x: string) => `n_${x.replace(/[^A-Za-z0-9_]/g, '_')}`;
  const q = (s: string) => `"${s.replace(/"/g, '#quot;')}"`;
  const type = (x: string) => d.nodes.find(n => n.id === x)?.type ?? '';
  const out = ['flowchart LR'];
  for (const n of d.nodes) {
    const name = n.label ?? TYPE_LABEL[n.type] ?? n.type, detail = blockDetail(n);
    const text = q(detail ? `${name}<br/>${detail}` : name);
    // The same icon as the block on the canvas (icon pack "dgh", registered by the client's renderer).
    out.push(`  ${id(n.id)}@{ icon: "dgh:${iconName(n.type)}", form: "rounded", label: ${text}, pos: "b", h: 44 }`);
  }
  for (const e of d.edges) {
    const a = type(e.from), b = type(e.to), p = e.props ?? {};
    const notes = [
      typeof p.traffic === 'string' && p.traffic !== 'all' ? String(p.traffic) : '',
      typeof p.timeoutMs === 'number' ? `timeout ${p.timeoutMs} ms` : '',
      typeof p.retries === 'number' && p.retries > 0 ? `${p.retries} ${p.retries === 1 ? 'retry' : 'retries'}${p.backoff ? ' + backoff' : ''}` : '',
      p.circuitBreaker ? 'circuit breaker' : '', p.fallback ? 'fallback' : '', p.idempotencyKey ? 'idempotency key' : '',
    ].filter(Boolean);
    let kind = '';
    if (b === 'monitoring' || a === 'monitoring') kind = 'metrics';
    else if (b === 'secretsManager' || a === 'secretsManager') kind = 'secrets';
    else if (OFF_PATH.includes(a) || OFF_PATH.includes(b)) kind = 'off path';
    else if (b === 'queue' && a !== 'queue') kind = 'async';
    else if (STORES.has(a) && STORES.has(b) && !CACHE_TYPES.has(a)) kind = 'replicates';
    else if (STORES.has(a) && !CACHE_TYPES.has(a)) kind = 'change feed';
    const label = [kind, ...notes].filter(Boolean).join(', ');
    const dashed = ['metrics', 'secrets', 'off path', 'async', 'replicates', 'change feed'].includes(kind);
    out.push(`  ${id(e.from)} ${dashed ? (label ? `-. ${q(label)} .->` : '-.->') : (label ? `-- ${q(label)} -->` : '-->')} ${id(e.to)}`);
  }
  return out.join('\n');
}

const ANSWERS_DIR = path.join(__dirname, 'answers');

/** Which path a question belongs to: its slug prefix and where its model answers live. */
export interface CourseOptions { slugPrefix: string; answersDir: string; tag: string; }
const SYSTEM_DESIGN: CourseOptions = { slugPrefix: 'sd', answersDir: ANSWERS_DIR, tag: 'system-design-course' };

/** Plain-language explanations of each block, for the "Start here" part of every model answer. */
export const BASICS: Record<string, string> = {
  client: 'The user\'s browser or mobile app. It sends requests (read this, save that) and shows the answers. Every design starts here.',
  cdn: 'A content delivery network: copies of files (images, scripts, videos) kept in data centers close to users, so they load fast and never reach your servers.',
  loadBalancer: 'Spreads incoming requests across several copies of a server, and stops sending traffic to a copy that fails its health check. It is what lets you add servers.',
  apiGateway: 'One front door for many back-end services: it routes each request to the right service and handles shared jobs such as authentication and rate limits.',
  appServer: 'Runs your application code: checks the request, applies the business rules, reads and writes data. Keep it stateless so any copy can serve any request.',
  worker: 'A background process that takes jobs from a queue and does slow work (emails, image resizing, imports) so the user doesn\'t wait for it.',
  realtimeGateway: 'Holds long-lived connections (WebSockets) open to users so the server can push messages to them the moment something happens.',
  authService: 'Checks who the user is (login, tokens, sessions) so the other services don\'t each have to.',
  idService: 'Hands out unique IDs (for orders, short links, messages) quickly and without two servers ever giving out the same one.',
  cache: 'A fast in-memory copy of data that is read often (for example Redis). A hit skips the database; a miss falls through to the database and fills the cache.',
  sqlDatabase: 'A relational database (for example PostgreSQL or MySQL): tables, transactions and strong consistency. Replicas take read traffic; the primary takes all writes.',
  nosqlStore: 'A key-value or document store (for example DynamoDB or Cassandra) that spreads data over many nodes, for very large scale with simple lookups by key.',
  objectStorage: 'Stores large files (photos, videos, backups) cheaply and durably, addressed by a key (for example Amazon S3). Not for data you query.',
  searchIndex: 'A search engine (for example Elasticsearch) that keeps a copy of your data organized for text search, filters and ranking.',
  queue: 'A buffer between a producer and a worker (for example SQS or Kafka). The producer drops a job and moves on; workers process it at their own pace, and nothing is lost if they are slow.',
  scheduler: 'Starts jobs at set times or intervals (every night, every minute), like a cron service.',
  externalService: 'A service you don\'t run (payments, email, maps). It can be slow or fail, so calls need timeouts, retries and a fallback.',
  monitoring: 'Collects metrics, logs and traces from every part of the system and alerts people when something goes wrong.',
  secretsManager: 'Keeps passwords, API keys and certificates out of the code and hands them to services that are allowed to use them.',
  gpuModelServer: 'A model you run yourself on rented GPUs. You pay for every GPU-hour, busy or idle; batching many requests together makes each GPU do about three times the work.',
  modelGateway: 'One front door for model calls: it routes each request to a model or provider, switches to a backup when one fails, and applies keys, quotas and logging in one place.',
  semanticCache: 'Saves answers and returns one when a new question means the same as an earlier one (compared as embeddings). A hit skips the model, saving its time and cost.',
  embeddingService: 'Turns text or images into embeddings: lists of numbers where similar meanings are close together. They make "find things like this" possible.',
  vectorDatabase: 'Stores embeddings and quickly finds the ones nearest to a query, usually approximately: the "find similar" step in retrieval and semantic search.',
  reranker: 'A small model that re-orders the top search results by how well each answers the question, so only the best few are sent to the LLM.',
  guardrails: 'Checks text going into a model (prompt injection, personal data) and coming out (harmful content, leaked data) before anyone acts on it.',
  agentOrchestrator: 'Runs an agent: asks the model what to do next, calls the tool it picks, and repeats, within a step limit and a list of allowed tools.',
  featureStore: 'Keeps precomputed facts about users and items (features), fresh for live scoring and with history for training, so both use the same values.',
  modelRegistry: 'Keeps every version of a model or prompt with its test results, so each release is traceable and a bad one can be rolled back.',
  trainingPipeline: 'Trains or fine-tunes a model from stored data on a schedule, off the request path, and produces a new model version.',
  evaluationPipeline: 'Scores answers against test sets and samples of live traffic, and stops a release that scores worse than the current one.',
  llmApi: 'A large language model run by a provider, called over HTTPS with a secret API key. It is slow (hundreds of milliseconds before the first word), charged per token (about ¾ of a word), and limited to a number of requests per second.',
};

/** Why each kind of connection exists, by the block it points to. */
const CONNECT_WHY: Record<string, string> = {
  cdn: 'static files are served from the edge', loadBalancer: 'requests are spread across the servers behind it',
  apiGateway: 'every request enters through one front door', appServer: 'the application code handles the request',
  worker: 'background work runs off the request path', realtimeGateway: 'updates are pushed to connected users',
  authService: 'the user is checked before anything else happens', idService: 'new records get unique IDs',
  cache: 'reads try the cache first; a miss falls through to the database', sqlDatabase: 'data is stored and read with transactions',
  nosqlStore: 'data is stored and read by key at large scale', objectStorage: 'large files are stored and fetched by key',
  searchIndex: 'search queries go to the index instead of the database', queue: 'work is handed over without waiting for it to finish',
  scheduler: 'jobs start on a timetable', externalService: 'the outside service is called, with care for slowness and failure',
  monitoring: 'metrics and logs are collected', secretsManager: 'credentials are fetched securely',
  llmApi: 'the model writes the answer; only the server holds the API key',
  gpuModelServer: 'the self-hosted model writes the answer', modelGateway: 'model calls go through one place that routes and fails over',
  semanticCache: 'similar questions are answered from the cache; misses go on to the model', embeddingService: 'text is turned into embeddings',
  vectorDatabase: 'the nearest matching chunks are found', reranker: 'the best matches are picked before the model sees them',
  guardrails: 'input and output are checked', agentOrchestrator: 'the agent plans and calls tools step by step',
  featureStore: 'fresh features are read for scoring', modelRegistry: 'model versions are recorded and released',
  trainingPipeline: 'new data trains the next model version', evaluationPipeline: 'answers are sampled and scored',
};

/** Blocks in build order: from the clients along the arrows, then anything left (monitoring, secrets). */
function buildOrder(d: Diagram): NodeSpec[] {
  const seen = new Set<string>(), order: NodeSpec[] = [];
  const queue = d.nodes.filter(n => n.type === 'client');
  if (!queue.length && d.nodes[0]) queue.push(d.nodes[0]);
  while (queue.length) {
    const n = queue.shift()!;
    if (seen.has(n.id)) continue;
    seen.add(n.id); order.push(n);
    for (const e of d.edges) if (e.from === n.id) { const t = d.nodes.find(x => x.id === e.to); if (t && !seen.has(t.id)) queue.push(t); }
  }
  for (const n of d.nodes) if (!seen.has(n.id)) order.push(n);
  return order;
}

function edgeNotes(p: Props): string[] {
  return [
    typeof p.traffic === 'string' && p.traffic !== 'all' ? `${p.traffic} only` : '',
    typeof p.timeoutMs === 'number' ? `timeout ${p.timeoutMs} ms` : '',
    typeof p.retries === 'number' && p.retries > 0 ? `${p.retries} ${p.retries === 1 ? 'retry' : 'retries'}${p.backoff ? ' with backoff' : ''}` : '',
    p.circuitBreaker ? 'circuit breaker' : '', p.fallback ? 'fallback' : '', p.idempotencyKey ? 'idempotency key' : '',
  ].filter(Boolean);
}

/** "Start here": the building blocks this answer uses, explained from the basics. */
export function basicsSection(d: Diagram): string {
  const types = [...new Set(buildOrder(d).map(n => n.type))];
  return [
    '## Start here: the building blocks in this design',
    '',
    'New to some of these? Each block below appears on the canvas with the same icon and color.',
    '',
    ...types.map(t => `- **${TYPE_LABEL[t] ?? t}:** ${BASICS[t] ?? ''}`),
    '',
    '**Reading the diagram:** a solid arrow is a request that waits for an answer; a dashed arrow is work handed over without waiting (a queue), copying (replication), or metrics. Numbers under a block are its settings, such as how many copies run.',
    '',
  ].join('\n');
}

/** "Build it on the canvas": every block and connection of the solution, in order, with the reason. */
export function stepsSection(d: Diagram): string {
  const name = (id: string) => { const n = d.nodes.find(x => x.id === id); return n ? (n.label ?? TYPE_LABEL[n.type] ?? n.type) : id; };
  const lines: string[] = ['### Build it on the canvas, step by step', ''];
  let k = 0;
  const placed = new Set<string>();
  for (const n of buildOrder(d)) {
    const type = TYPE_LABEL[n.type] ?? n.type, nm = n.label ?? type, detail = blockDetail(n);
    const incoming = d.edges.filter(e => e.to === n.id && placed.has(e.from));
    const outgoingBack = d.edges.filter(e => e.from === n.id && placed.has(e.to));
    const parts = [`${++k}. **Add ${nm}**${n.label ? ` (${type})` : ''}.`];
    if (detail) parts.push(`Set it to ${detail.replace(/ · /g, ', ')}.`);
    for (const e of [...incoming, ...outgoingBack]) {
      const notes = edgeNotes(e.props ?? {});
      const target = d.nodes.find(x => x.id === e.to)?.type ?? '';
      parts.push(`Connect ${name(e.from)} → ${name(e.to)}${notes.length ? ` (${notes.join(', ')})` : ''}: ${CONNECT_WHY[target] ?? 'they work together'}.`);
    }
    lines.push(parts.join(' '));
    placed.add(n.id);
  }
  lines.push(`${++k}. **Press Run tests.** Every test should pass. Then open the Analysis tab and compare its numbers with section 3 (Estimates) of this answer.`);
  return lines.join('\n') + '\n';
}

/** "Check your answer": the question's tests as a checklist, plus what to compare by eye. */
export function checkSection(tests: ExerciseTest[]): string {
  return [
    '## Check your own answer',
    '',
    'Your design is correct when **Run tests** passes all of these:',
    '',
    ...tests.map(t => `- ${t.name}`),
    '',
    'Then compare with this answer: the same kinds of blocks on the request path, similar settings (copies, replicas, hit rate), and a write-up that explains each choice and its trade-off. A different design is fine if the tests pass and you can say why you chose it.',
    '',
  ].join('\n');
}

/** The full model answer (answers/<slug>.md) with its diagram filled in, or the key points. */
function modelAnswer(slug: string, title: string, answer: string[], solution: Diagram, tests: ExerciseTest[], answersDir = ANSWERS_DIR): string {
  const file = path.join(answersDir, `${slug}.md`);
  const diagram = '```mermaid\n' + mermaidFor(solution) + '\n```\n\n' + stepsSection(solution);
  if (fs.existsSync(file)) {
    const md = fs.readFileSync(file, 'utf8');
    if (!md.includes('{{diagram}}')) throw new Error(`${slug}.md has no {{diagram}} placeholder.`);
    // Title, then the basics, then steps 1–10 (the diagram and build steps in step 7), then the checklist.
    const body = md.replace('{{diagram}}', diagram).replace(/\s*$/, '\n');
    const nl = body.indexOf('\n');
    return [body.slice(0, nl), '', basicsSection(solution), body.slice(nl + 1).replace(/^\s+/, ''), checkSection(tests)].join('\n').replace(/\s*$/, '\n');
  }
  return [`# ${title}: model answer (key points)`, '', basicsSection(solution), ...answer.map(a => `- ${a}`), '', diagram, checkSection(tests)].join('\n');
}

export function question(level: LevelKey, s: DesignSpec, course: CourseOptions = SYSTEM_DESIGN): DesignExercise {
  const r = s.requirements;
  const standard = s.standard ?? [
    'load' as const,
    ...(r.p99Ms ? ['latency' as const] : []),
    ...(r.availability ? ['availability' as const] : []),
    ...(r.costPerDay ? ['cost' as const] : []),
  ];
  const std: ExerciseTest[] = [tConnected];
  if (standard.includes('load')) std.push(tLoad);
  if (standard.includes('latency') && r.p99Ms) std.push(tLatency(r.p99Ms));
  if (standard.includes('availability') && r.availability) std.push(tAvail(r.availability));
  if (standard.includes('spof')) std.push(tSpof);
  if (standard.includes('cost') && r.costPerDay) std.push(tCost(r.costPerDay));
  const reqs = requirementLines(r);
  const slug = `${course.slugPrefix}-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`;
  return {
    slug,
    title: s.title,
    summary: s.summary,
    level,
    runtime: 'design',
    estimatedMinutes: minutesFor(level, s.minutes),
    tags: [course.tag, s.topic, ...(s.keywords ?? [])],
    instructions: [
      `**Scenario:** ${s.scenario}`,
      '',
      ...(reqs.length ? ['**Requirements**', '', ...reqs.map(x => `- ${x}`), ''] : []),
      '**Your task**',
      '',
      ...s.task.map(t => `- ${t}`),
      '',
      'Build the design on the **canvas**. The **Analysis** tab updates as you edit (load on every block, latency, availability); **Run tests** checks it against the requirements.',
      '',
      '**Write-up** (answer.md, not graded): follow the ten steps from the notes. In particular, think about:',
      '',
      ...s.think.map(t => `- ${t}`),
    ].join('\n').trim(),
    starterFiles: [
      { name: 'design.json', content: designJson(s.starter, r) },
      { name: 'answer.md', content: writeUp(s.title, s.think) },
    ],
    solutionFiles: [
      { name: 'design.json', content: designJson(s.solution, r) },
      { name: 'answer.md', content: modelAnswer(slug, s.title, s.answer, s.solution, [...std, ...s.tests], course.answersDir) },
    ],
    tests: [...std, ...s.tests],
    hints: s.hints,
  };
}
