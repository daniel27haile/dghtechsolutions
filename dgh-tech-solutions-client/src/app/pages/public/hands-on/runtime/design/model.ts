/**
 * The system design checks engine: turns a diagram (design.json) plus the question's requirements
 * into an analysis: traffic through every block, load against capacity, estimated latency,
 * availability and single points of failure. "Run" shows it; "Run tests" hands it to the tests.
 *
 * It's a TEACHING MODEL. The rules are simple on purpose and every one is explained in the notes:
 *
 * Traffic  Three kinds start at the clients: reads, writes and static files (images, scripts).
 *          Load balancers, API gateways, CDNs, clients and queues SPLIT traffic across what's behind
 *          them; app servers and workers CALL every dependency (each request reaches all of them).
 *          A CDN or a cache only passes its misses on. Writes skip caches. A queue takes writes as
 *          messages and its consumers share them. Edges between data stores are replication.
 * Load     load ÷ (capacity per instance × instances). Over 100% = overloaded, over 80% = busy.
 * Latency  Block latencies add up along a request's path (calls are made one after another).
 *          A busy block counts double; an overloaded block makes the path fail (no number).
 *          p99 includes cache/CDN misses unless fewer than 1% of requests miss.
 *          Work behind a queue isn't on the user's path.
 * Models   An LLM API's capacity is its rate limit; a GPU model server's is GPUs × tokens/s per GPU
 *          (×3 when batching) ÷ output tokens. Latency is the time to the first token when it streams,
 *          else the whole answer (first token + output tokens ÷ tokens per second). A model gateway in
 *          failover mode sends everything to its first connection. An agent calls a model once per
 *          step (its step limit; none counts as 10). Semantic caches work like caches.
 * Cost     Model cost per day = model calls per day × (input tokens × input price + output tokens ×
 *          output price) ÷ 1M (half in batch mode). Calls per day = peak calls/s × 86,400 × the day's
 *          average share of peak. GPUs cost GPUs × 24 h × price per GPU-hour, busy or idle.
 * Uptime   Copies of a block run in parallel: 1 − (1 − a)ⁿ. Blocks on a path multiply.
 *          A dependency with a fallback can't fail the request. An overloaded block fails the
 *          share of requests it can't handle.
 *
 * Pure TypeScript: no Angular, no DOM. Also run by the content checker in Node.
 */
import { BlockType, CATALOG, COMMON_PROPS, PropValue, edgePropOf, propOf } from './catalog';
import { SketchItem, cleanSketch } from './sketch';

export type TrafficKind = 'reads' | 'writes' | 'static';
const KINDS: TrafficKind[] = ['reads', 'writes', 'static'];

/** The learner's reasoning on a block or connection (not graded; the engine ignores it). */
export interface DesignNote {
  /** Why it's in the design. */
  why?: string;
  /** The requirement it helps meet. */
  supports?: string;
  /** Its trade-off or failure risk. */
  risk?: string;
}
export interface DesignNode { id: string; type: BlockType; label?: string; x: number; y: number; props?: Record<string, PropValue>; note?: DesignNote; }
export interface DesignEdge { id: string; from: string; to: string; props?: Record<string, PropValue>; note?: DesignNote; }
export interface Requirements {
  /** API reads per second (page views, lookups, searches). */
  readRps?: number;
  /** Writes per second (creates, updates, uploads, messages sent). */
  writeRps?: number;
  /** Static file requests per second (images, scripts, video). */
  staticRps?: number;
  /** Jobs per second a scheduler starts. */
  jobsRps?: number;
  /** Slowest acceptable p99 latency for reads and writes, in ms. */
  p99Ms?: number;
  /** Required availability in percent, e.g. 99.9. */
  availability?: number;
  /** Most the design may spend per day on AI models, in dollars. */
  costPerDay?: number;
  /** Average traffic over a day as a share of the peak (0.25 = a quarter of peak). Default 1: peak all day. */
  dailyAverageShare?: number;
  /** What reads and writes are in this question, e.g. { writes: 'chat messages' }. Labels only. */
  trafficNames?: { reads?: string; writes?: string };
}
/** Daily cost of the AI models in a design (example prices). */
export interface CostEstimate {
  perDay: number;
  /** Model calls per day, after caches and including retries. */
  callsPerDay: number;
  blocks: { id: string; label: string; callsPerDay: number; perCall: number; perDay: number }[];
}
export interface DesignDoc {
  version: 1; requirements?: Requirements; nodes: DesignNode[]; edges: DesignEdge[];
  /** Free drawings (shapes, text, icons) that explain the design. Never analysed or graded. */
  sketch?: SketchItem[];
}

export type Flow = Record<TrafficKind, number>;
export type EdgeKind = 'request' | 'async' | 'consume' | 'replication' | 'feed' | 'telemetry' | 'config';

export interface NodeAnalysis {
  id: string; type: BlockType; label: string; region: string;
  /** Effective settings (catalogue defaults filled in). */
  props: Record<string, PropValue>;
  /** Copies that serve traffic (instances, nodes, database copies). */
  copies: number;
  load: Flow & { total: number };
  /** Requests/s this block can handle in total (0 = not on the request path). */
  capacity: number;
  utilisation: number;
  status: 'ok' | 'busy' | 'overloaded' | 'idle';
  /** Queues: messages/s the consumers can finish, and whether the backlog grows. */
  drainRate?: number;
  backlogGrowing?: boolean;
}
export interface EdgeAnalysis { id: string; from: string; to: string; kind: EdgeKind; flow: Flow; props: Record<string, PropValue>; }
export interface LatencyResult { avg: number; p99: number; }
export interface DesignAnalysis {
  nodes: Record<string, NodeAnalysis>;
  edges: Record<string, EdgeAnalysis>;
  requirements: Requirements;
  totals: Flow;
  /** Per traffic kind; null = no path, or a block on the path is overloaded. */
  latency: Record<TrafficKind, LatencyResult | null>;
  /** Per traffic kind, 0–1; null when that kind has no traffic. */
  availability: Record<TrafficKind, number | null>;
  /** Blocks whose failure stops reads or writes for everyone. */
  spof: string[];
  /** Blocks with no connections at all. */
  disconnected: string[];
  /** Plain-language problems found while analysing (loops, missing settings…). */
  issues: string[];
  /** AI model cost; null when the design has no model blocks. */
  cost: CostEstimate | null;
  meets: { load: boolean; latency: boolean | null; availability: boolean | null; cost: boolean | null };
}

const SPLIT: BlockType[] = ['client', 'loadBalancer', 'apiGateway', 'cdn', 'queue', 'modelGateway'];
const STATIC_TARGETS: BlockType[] = ['cdn', 'objectStorage', 'loadBalancer', 'apiGateway', 'appServer'];
const OFF_PATH: BlockType[] = ['monitoring', 'secretsManager', 'modelRegistry', 'trainingPipeline', 'evaluationPipeline'];
/** Caches: reads they hit end there; misses go on to what is behind them. */
const CACHES: BlockType[] = ['cache', 'semanticCache'];
/** Blocks that run a model (an agent calls them once per step). */
const MODELS: BlockType[] = ['llmApi', 'gpuModelServer', 'modelGateway'];

const zero = (): Flow => ({ reads: 0, writes: 0, static: 0 });
const num = (v: PropValue | undefined, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const round = (n: number, p = 4) => Math.round(n * 10 ** p) / 10 ** p;
const fmtN = (n: number) => Math.round(n).toLocaleString('en-US');

/** Parses and lightly validates design.json. Throws an Error with a learner-friendly message. */
export function parseDesign(text: string): DesignDoc {
  let doc: any;
  try { doc = JSON.parse(text || '{}'); } catch { throw new Error('design.json is not valid JSON.'); }
  if (!doc || typeof doc !== 'object') throw new Error('design.json must be an object.');
  const nodes = Array.isArray(doc.nodes) ? doc.nodes : [];
  const edges = Array.isArray(doc.edges) ? doc.edges : [];
  const ids = new Set<string>();
  for (const n of nodes) {
    if (!n || typeof n.id !== 'string' || !(n.type in CATALOG)) throw new Error(`Unknown block: ${JSON.stringify(n?.type ?? n)}.`);
    if (ids.has(n.id)) throw new Error(`Two blocks share the id "${n.id}".`);
    ids.add(n.id);
  }
  const cleanEdges = edges.filter((e: any) => e && ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const sketch = cleanSketch(doc.sketch);
  return { version: 1, requirements: doc.requirements ?? {}, nodes, edges: cleanEdges, ...(sketch.length ? { sketch } : {}) };
}

export function analyseDesign(doc: DesignDoc, requirementsOverride?: Requirements): DesignAnalysis {
  const req: Requirements = { ...(doc.requirements ?? {}), ...(requirementsOverride ?? {}) };
  const issues: string[] = [];
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  const spec = (id: string) => CATALOG[byId.get(id)!.type];
  const typeOf = (id: string) => byId.get(id)!.type;
  const prop = (id: string, key: string) => propOf(typeOf(id), byId.get(id)!.props, key);
  const eprop = (e: DesignEdge, key: string) => edgePropOf(e.props, key);

  // ── Edge kinds ──────────────────────────────────────────────────────────
  const kindOf = (e: DesignEdge): EdgeKind => {
    const a = typeOf(e.from), b = typeOf(e.to);
    if (b === 'monitoring' || a === 'monitoring') return 'telemetry';
    if (OFF_PATH.includes(a) || OFF_PATH.includes(b)) return 'config';
    if (b === 'queue' && a !== 'queue') return 'async';
    if (a === 'queue') return 'consume';
    if (CATALOG[a].store && CATALOG[b].store && !CACHES.includes(a)) return 'replication';
    if (CATALOG[a].store && !CACHES.includes(a)) return 'feed';
    return 'request';
  };
  const edges = doc.edges.map(e => ({ e, kind: kindOf(e) }));
  const out = new Map<string, { e: DesignEdge; kind: EdgeKind }[]>(doc.nodes.map(n => [n.id, []]));
  for (const x of edges) out.get(x.e.from)!.push(x);
  const trafficOut = (id: string) => out.get(id)!.filter(x => x.kind !== 'telemetry' && x.kind !== 'config');

  const clientHasCdn = (id: string) => out.get(id)!.some(x => typeOf(x.e.to) === 'cdn');
  /** Does this edge carry this kind of traffic? */
  const carries = (x: { e: DesignEdge; kind: EdgeKind }, k: TrafficKind): boolean => {
    const explicit = eprop(x.e, 'traffic');
    if (explicit && explicit !== 'all') return explicit === k;
    const a = typeOf(x.e.from), b = typeOf(x.e.to);
    if (x.kind === 'replication' || x.kind === 'feed' || x.kind === 'async') return k === 'writes';
    if (x.kind === 'consume') return k === 'writes';
    if (b === 'cdn') return k === 'static';
    if (b === 'objectStorage') return k === 'static' || k === 'writes';
    if (k === 'static' && !STATIC_TARGETS.includes(b)) return false;
    if (a === 'client' && k === 'static' && clientHasCdn(x.e.from)) return false;
    return true;
  };

  // ── Copies and capacity ─────────────────────────────────────────────────
  const copies = (id: string): number => {
    const t = typeOf(id), s = CATALOG[t];
    if (t === 'sqlDatabase') return 1 + num(prop(id, 'replicas'));
    if (t === 'vectorDatabase') return Math.max(1, Math.floor(num(prop(id, 'replicas'), 1)));
    if (t === 'nosqlStore') return Math.max(1, Math.min(num(prop(id, 'nodes'), 1), num(prop(id, 'replicationFactor'), 1)));
    if (!s.scaleProp) return 1;
    let n = Math.max(1, Math.floor(num(prop(id, s.scaleProp), 1)));
    if (t === 'appServer' && prop(id, 'autoscale') === true) n = Math.max(n, num(prop(id, 'maxInstances'), n));
    return n;
  };
  const shardsOf = (id: string) => {
    const s = Math.max(1, Math.floor(num(prop(id, 'shards'), 1)));
    return s > 1 && String(prop(id, 'shardKey') ?? '').trim() ? s : 1;
  };

  /** Cache-aside: reads from `id` to other stores are only the misses of its caches that have no downstream. */
  const missFactor = (id: string): number => trafficOut(id)
    .filter(x => CACHES.includes(typeOf(x.e.to)) && carries(x, 'reads') && trafficOut(x.e.to).length === 0)
    .reduce((m, x) => m * (1 - num(prop(x.e.to, 'hitRate'), 0.8)), 1);
  const isAsideStore = (x: { e: DesignEdge }) => ['sqlDatabase', 'nosqlStore', 'searchIndex'].includes(typeOf(x.e.to));
  /** A cache called from a load balancer or gateway: every request touches it, it isn't a split target. */
  const isSideCache = (x: { e: DesignEdge }) => CACHES.includes(typeOf(x.e.to)) && typeOf(x.e.from) !== 'client' && SPLIT.includes(typeOf(x.e.from));

  /** A model gateway in failover mode sends everything to its first connection (the primary). */
  const failoverOnly = (id: string) => typeOf(id) === 'modelGateway' && prop(id, 'routing') !== 'split';
  /** Model calls per task an agent makes (its step limit; no limit counts as 10). */
  const agentSteps = (id: string) => num(prop(id, 'maxSteps')) > 0 ? num(prop(id, 'maxSteps')) : 10;
  /** An agent calls a model once per step; everything else once per task. */
  const stepsTo = (id: string, x: { e: DesignEdge }) => typeOf(id) === 'agentOrchestrator' && MODELS.includes(typeOf(x.e.to)) ? agentSteps(id) : 1;

  // ── Traffic flow (topological order; loops are reported and cut) ────────
  const order: string[] = [];
  {
    const indeg = new Map(doc.nodes.map(n => [n.id, 0]));
    for (const x of edges) if (x.kind !== 'telemetry' && x.kind !== 'config') indeg.set(x.e.to, indeg.get(x.e.to)! + 1);
    const ready = doc.nodes.filter(n => indeg.get(n.id) === 0).map(n => n.id);
    while (ready.length) {
      const id = ready.shift()!;
      order.push(id);
      for (const x of trafficOut(id)) { indeg.set(x.e.to, indeg.get(x.e.to)! - 1); if (indeg.get(x.e.to) === 0) ready.push(x.e.to); }
    }
    if (order.length < doc.nodes.length) {
      issues.push('Your design has a loop (requests going round in a circle). The checks ignore the connections that close the loop.');
      for (const n of doc.nodes) if (!order.includes(n.id)) order.push(n.id);
    }
  }
  const pos = new Map(order.map((id, i) => [id, i]));

  const runFlow = (edgeFactor: Map<string, number>) => {
    const inflow = new Map(doc.nodes.map(n => [n.id, zero()]));
    const eflow = new Map(doc.edges.map(e => [e.id, zero()]));
    const clients = doc.nodes.filter(n => n.type === 'client');
    for (const c of clients) {
      const f = inflow.get(c.id)!;
      f.reads += num(req.readRps) / clients.length;
      f.writes += num(req.writeRps) / clients.length;
      f.static += num(req.staticRps) / clients.length;
    }
    for (const s of doc.nodes.filter(n => n.type === 'scheduler')) inflow.get(s.id)!.writes += num(req.jobsRps) / Math.max(1, doc.nodes.filter(n => n.type === 'scheduler').length);

    for (const id of order) {
      const t = typeOf(id), f = inflow.get(id)!;
      const outs = trafficOut(id).filter(x => pos.get(x.e.to)! > pos.get(id)!);
      const send = (x: { e: DesignEdge }, k: TrafficKind, amount: number) => {
        const a = amount * (edgeFactor.get(x.e.id) ?? 1);
        eflow.get(x.e.id)![k] += a;
        // Whatever enters a queue becomes messages for its consumers (counted as writes).
        inflow.get(x.e.to)![typeOf(x.e.to) === 'queue' ? 'writes' : k] += a;
      };
      for (const k of KINDS) {
        let amount = f[k];
        if (!amount) continue;
        if (t === 'cdn' && k === 'static') amount *= 1 - num(prop(id, 'hitRate'), 0.9);
        if (CACHES.includes(t)) { if (k === 'reads') amount *= 1 - num(prop(id, 'hitRate'), 0.8); }
        const eligible = outs.filter(x => carries(x, k));
        if (!eligible.length) continue;
        if (CATALOG[t].store && !CACHES.includes(t)) {
          // Stores only pass writes on (replication and change feeds).
          if (k === 'writes') for (const x of eligible) send(x, k, f[k]);
          continue;
        }
        if (SPLIT.includes(t)) {
          // A gateway or load balancer CALLS a cache (e.g. rate-limit counters) and SPLITS the rest.
          const side = eligible.filter(isSideCache), rest = eligible.filter(x => !isSideCache(x));
          for (const x of side) send(x, k, amount);
          if (failoverOnly(id)) { if (rest[0]) send(rest[0], k, amount); continue; }
          for (const x of rest) send(x, k, amount / rest.length);
          continue;
        }
        const miss = k === 'reads' ? missFactor(id) : 1;
        for (const x of eligible) send(x, k, (k === 'reads' && isAsideStore(x) ? amount * miss : amount) * stepsTo(id, x));
      }
    }
    return { inflow, eflow };
  };

  const measure = (inflow: Map<string, Flow>) => {
    const res = new Map<string, { capacity: number; util: number }>();
    for (const n of doc.nodes) {
      const id = n.id, t = n.type, s = CATALOG[t], f = inflow.get(id)!;
      const total = f.reads + f.writes + f.static;
      let capacity = s.capacity * copies(id), util = 0;
      if (t === 'externalService') capacity = num(prop(id, 'capacity'), 1000);
      if (t === 'llmApi') capacity = num(prop(id, 'rateLimit'), s.capacity);
      if (t === 'gpuModelServer') capacity = copies(id) * num(prop(id, 'gpuTokensPerSecond'), 700) * (prop(id, 'batching') === true ? 3 : 1) / Math.max(1, num(prop(id, 'outputTokens'), 500));
      if (t === 'vectorDatabase') capacity = Math.max(1, num(prop(id, 'nodes'), 1)) * copies(id) * (prop(id, 'index') === 'exact' ? 50 : 1000);
      if (t === 'queue') capacity = s.capacity * Math.max(1, num(prop(id, 'partitions'), 1));
      if (t === 'worker') capacity = num(prop(id, 'jobRate'), 50) * copies(id);
      if (t === 'cache') capacity = s.capacity * copies(id);
      if (t === 'sqlDatabase') {
        const shards = shardsOf(id), reps = num(prop(id, 'replicas'));
        const readCap = prop(id, 'indexed') === false ? 150 : 3000;
        const readCopies = prop(id, 'readFrom') === 'primary' ? 1 : 1 + reps;
        const readsPerCopy = f.reads / shards / readCopies;
        const primary = readsPerCopy / readCap + f.writes / shards / 1000;
        util = Math.max(primary, reps && readCopies > 1 ? readsPerCopy / readCap : 0);
        capacity = shards * (readCap * readCopies);
      } else if (t === 'nosqlStore') {
        const nodes = Math.max(1, num(prop(id, 'nodes'), 1)), rf = Math.max(1, num(prop(id, 'replicationFactor'), 1));
        capacity = nodes * s.capacity;
        util = (f.reads + f.writes * rf) / capacity;
      } else if (capacity > 0) util = total / capacity;
      else if (t === 'gpuModelServer' && total > 0) util = Infinity;
      res.set(id, { capacity, util });
    }
    return res;
  };

  // First pass, then retry storms: retries to an overloaded block multiply its load (unless a circuit breaker stops them).
  let { inflow, eflow } = runFlow(new Map());
  let m = measure(inflow);
  const factors = new Map<string, number>();
  for (const x of edges) {
    const r = num(eprop(x.e, 'retries'));
    if (r > 0 && m.get(x.e.to)!.util > 1 && eprop(x.e, 'circuitBreaker') !== true) factors.set(x.e.id, eprop(x.e, 'backoff') === true ? 1 + r * 0.25 : 1 + r);
  }
  if (factors.size) {
    ({ inflow, eflow } = runFlow(factors));
    m = measure(inflow);
    issues.push('Retries are piling extra requests onto an overloaded block (a retry storm).');
  }

  // ── Per-block results ───────────────────────────────────────────────────
  const nodes: Record<string, NodeAnalysis> = {};
  for (const n of doc.nodes) {
    const f = inflow.get(n.id)!, { capacity, util } = m.get(n.id)!;
    const props: Record<string, PropValue> = {};
    for (const p of [...COMMON_PROPS, ...CATALOG[n.type].props]) props[p.key] = propOf(n.type, n.props, p.key)!;
    const total = f.reads + f.writes + f.static;
    nodes[n.id] = {
      id: n.id, type: n.type, label: n.label || CATALOG[n.type].label, region: String(props['region'] ?? ''), props,
      copies: copies(n.id),
      load: { reads: round(f.reads, 2), writes: round(f.writes, 2), static: round(f.static, 2), total: round(total, 2) },
      capacity: round(capacity, 2), utilisation: round(util),
      status: capacity === 0 && n.type !== 'sqlDatabase' ? 'idle' : util > 1 ? 'overloaded' : util > 0.8 ? 'busy' : total > 0 ? 'ok' : 'idle',
    };
    if (n.type === 'queue') {
      const drain = trafficOut(n.id).filter(x => x.kind === 'consume').reduce((s, x) => s + (m.get(x.e.to)!.capacity || 0), 0);
      nodes[n.id].drainRate = round(drain, 2);
      nodes[n.id].backlogGrowing = f.writes > drain + 1e-9;
    }
    if (n.type === 'sqlDatabase' && num(prop(n.id, 'shards'), 1) > 1 && !String(prop(n.id, 'shardKey') ?? '').trim())
      issues.push(`${nodes[n.id].label} has several shards but no shard key, so it can't split the data. It's counted as one database.`);
    if (n.type === 'vectorDatabase') {
      const per = num(prop(n.id, 'vectorsMillions'), 1) / Math.max(1, num(prop(n.id, 'nodes'), 1));
      if (per > 100) issues.push(`${nodes[n.id].label} holds ${fmtN(per)} million vectors per shard, but a shard fits about 100 million. Add shards.`);
    }
    if (n.type === 'agentOrchestrator' && !(num(prop(n.id, 'maxSteps')) > 0))
      issues.push(`${nodes[n.id].label} has no step limit, so a confused agent can loop and keep calling the model. It's counted as 10 steps; set a limit.`);
    if (n.type === 'sqlDatabase' && prop(n.id, 'failover') === true && !num(prop(n.id, 'replicas')))
      issues.push(`${nodes[n.id].label} has automatic failover but no replica to fail over to.`);
  }
  const edgeOut: Record<string, EdgeAnalysis> = {};
  for (const x of edges) {
    const props: Record<string, PropValue> = {};
    for (const k of ['traffic', 'timeoutMs', 'retries', 'backoff', 'circuitBreaker', 'fallback', 'idempotencyKey']) props[k] = edgePropOf(x.e.props, k)!;
    const f = eflow.get(x.e.id)!;
    edgeOut[x.e.id] = { id: x.e.id, from: x.e.from, to: x.e.to, kind: x.kind, props, flow: { reads: round(f.reads, 2), writes: round(f.writes, 2), static: round(f.static, 2) } };
  }

  // ── Latency ─────────────────────────────────────────────────────────────
  const ownLatency = (id: string, k: TrafficKind): number => {
    const t = typeOf(id), u = m.get(id)!.util;
    let ms = t === 'externalService' ? num(prop(id, 'latencyMs'), 200) : spec(id).latencyMs;
    if (t === 'llmApi' || t === 'gpuModelServer') {
      ms = num(prop(id, 'firstTokenMs'), t === 'llmApi' ? 500 : 200) + (t === 'gpuModelServer' && prop(id, 'batching') === true ? 50 : 0);
      if (prop(id, 'streaming') !== true) ms += num(prop(id, 'outputTokens'), 1000) / Math.max(1, num(prop(id, 'tokensPerSecond'), 50)) * 1000;
    }
    if (t === 'guardrails') ms = spec(id).latencyMs * ((prop(id, 'checkInput') === true ? 1 : 0) + (prop(id, 'checkOutput') === true ? 1 : 0));
    if (t === 'vectorDatabase' && prop(id, 'index') === 'exact') ms = 100;
    if (t === 'sqlDatabase' && k === 'reads' && prop(id, 'indexed') === false) ms = 200;
    if (t === 'sqlDatabase' && k === 'writes' && prop(id, 'replication') === 'sync') ms += 10;
    if (u > 1) return Infinity;
    return u > 0.8 ? ms * 2 : ms;
  };
  const latMemo = new Map<string, LatencyResult>();
  const latency = (id: string, k: TrafficKind, stack: Set<string>): LatencyResult => {
    const key = id + '|' + k;
    if (latMemo.has(key)) return latMemo.get(key)!;
    if (stack.has(id)) return { avg: 0, p99: 0 };
    stack.add(id);
    const t = typeOf(id), own = ownLatency(id, k);
    let r: LatencyResult;
    const deps = trafficOut(id).filter(x => (x.kind === 'request' || x.kind === 'async' || x.kind === 'consume') && carries(x, k));
    const child = (x: { e: DesignEdge }) => latency(x.e.to, k, stack);
    if (!isFinite(own)) r = { avg: Infinity, p99: Infinity };
    else if (t === 'queue' || (CATALOG[t].store && !CACHES.includes(t))) r = { avg: own, p99: own };
    else if ((t === 'cdn' && k === 'static') || (CACHES.includes(t) && k === 'reads')) {
      const miss = 1 - num(prop(id, 'hitRate'), t === 'cdn' ? 0.9 : 0.8);
      const down = deps.length ? mix(deps.map(child)) : null;
      r = down ? { avg: own + miss * down.avg, p99: own + (miss >= 0.01 ? down.p99 : 0) } : { avg: own, p99: own };
    } else if (SPLIT.includes(t)) {
      const side = deps.filter(isSideCache).map(child), rest = deps.filter(x => !isSideCache(x));
      const sideAvg = side.reduce((a, c) => a + c.avg, 0), sideP99 = side.reduce((a, c) => a + c.p99, 0);
      const m = rest.length ? (failoverOnly(id) ? child(rest[0]) : mix(rest.map(child))) : { avg: 0, p99: 0 };
      r = { avg: own + sideAvg + m.avg, p99: own + sideP99 + m.p99 };
    } else {
      const miss = k === 'reads' ? missFactor(id) : 1;
      let avg = own, p99 = own;
      for (const x of deps) {
        if (CACHES.includes(typeOf(x.e.to)) && k === 'reads' && trafficOut(x.e.to).length === 0) { const c = child(x); avg += c.avg; p99 += c.p99; continue; }
        let c = child(x);
        const steps = stepsTo(id, x);
        if (steps > 1) c = { avg: c.avg * steps, p99: c.p99 * steps };
        if (k === 'reads' && isAsideStore(x) && miss < 1) c = { avg: miss * c.avg, p99: miss >= 0.01 ? c.p99 : 0 };
        const timeout = num(eprop(x.e, 'timeoutMs'));
        if (timeout > 0) {
          const capped = { avg: Math.min(c.avg, timeout), p99: Math.min(c.p99, timeout) };
          c = isFinite(c.p99) || eprop(x.e, 'fallback') === true ? capped : c;
        } else if (!isFinite(c.p99) && eprop(x.e, 'fallback') === true) c = { avg: 0, p99: 0 };
        avg += c.avg; p99 += c.p99;
      }
      r = { avg, p99 };
    }
    stack.delete(id);
    latMemo.set(key, r);
    return r;
  };
  function mix(list: LatencyResult[]): LatencyResult {
    return { avg: list.reduce((s, x) => s + x.avg, 0) / list.length, p99: Math.max(...list.map(x => x.p99)) };
  }

  // ── Availability (also used, with every block up or one block down, to find single points of failure) ──
  const ownAvailability = (id: string, k: TrafficKind): number => {
    const t = typeOf(id), s = spec(id), n = copies(id);
    let a: number;
    if (t === 'externalService') a = num(prop(id, 'availabilityPct'), 99) / 100;
    else if (s.managed) a = s.availability;
    else if (t === 'sqlDatabase') {
      const reps = num(prop(id, 'replicas'));
      const primary = prop(id, 'failover') === true && reps >= 1 ? 0.9999 : s.availability;
      a = k === 'reads' && prop(id, 'readFrom') !== 'primary' ? 1 - (1 - s.availability) ** (1 + reps) : primary;
      if (k === 'reads' && prop(id, 'readFrom') !== 'primary') a = Math.max(a, primary);
    } else if (t === 'nosqlStore') {
      const c = prop(id, 'consistency'), need = c === 'strong' ? n : c === 'quorum' ? Math.floor(n / 2) + 1 : 1;
      a = 1 - (1 - s.availability) ** Math.max(1, n - need + 1);
    } else a = 1 - (1 - s.availability) ** n;
    const u = m.get(id)!.util;
    return u > 1 ? a / u : a;
  };
  const availability = (id: string, k: TrafficKind, down: string | null, mode: 'real' | 'bool', stack: Set<string>): number => {
    if (id === down) return 0;
    if (stack.has(id)) return 1;
    stack.add(id);
    const t = typeOf(id), own = mode === 'bool' ? 1 : ownAvailability(id, k);
    const deps = trafficOut(id).filter(x => (x.kind === 'request' || x.kind === 'async') && carries(x, k));
    const child = (x: { e: DesignEdge }) => availability(x.e.to, k, down, mode, stack);
    let a: number;
    if (t === 'queue' || (CATALOG[t].store && !CACHES.includes(t))) a = own;
    else if ((t === 'cdn' && k === 'static') || (CACHES.includes(t) && k === 'reads')) {
      const miss = 1 - num(prop(id, 'hitRate'), t === 'cdn' ? 0.9 : 0.8);
      const downA = deps.length ? 1 - deps.reduce((p, x) => p * (1 - child(x)), 1) : 1;
      a = mode === 'bool' ? (deps.length ? downA : 1) : own * ((1 - miss) + miss * downA);
    } else if (SPLIT.includes(t)) {
      const rest = deps.filter(x => !isSideCache(x)); // side caches fail open
      a = rest.length ? own * (1 - rest.reduce((p, x) => p * (1 - child(x)), 1)) : (t === 'client' ? 0 : own);
    } else {
      const miss = k === 'reads' ? missFactor(id) : 1;
      a = own;
      for (const x of deps) {
        if (eprop(x.e, 'fallback') === true) continue;
        if (CACHES.includes(typeOf(x.e.to)) && k === 'reads' && trafficOut(x.e.to).length === 0
          && trafficOut(id).some(y => isAsideStore(y) && carries(y, 'reads'))) continue; // fails open to the database
        let c = child(x);
        const r = num(eprop(x.e, 'retries'));
        if (mode === 'real' && r > 0 && c > 0) c = 1 - (1 - c) ** (r + 1);
        if (mode === 'real' && k === 'reads' && isAsideStore(x) && miss < 1) c = (1 - miss) + miss * c;
        a *= c;
      }
    }
    stack.delete(id);
    return a;
  };

  const clients = doc.nodes.filter(n => n.type === 'client').map(n => n.id);
  const totals: Flow = { reads: num(req.readRps), writes: num(req.writeRps), static: num(req.staticRps) };
  const active = KINDS.filter(k => totals[k] > 0);
  const latencyOut = {} as Record<TrafficKind, LatencyResult | null>;
  const availabilityOut = {} as Record<TrafficKind, number | null>;
  for (const k of KINDS) {
    if (!totals[k] || !clients.length) { latencyOut[k] = null; availabilityOut[k] = totals[k] ? 0 : null; continue; }
    const per = clients.map(c => latency(c, k, new Set()));
    const l = mix(per);
    const reachable = clients.some(c => trafficOut(c).some(x => carries(x, k)));
    latencyOut[k] = reachable && isFinite(l.p99) ? { avg: round(l.avg, 1), p99: round(l.p99, 1) } : null;
    availabilityOut[k] = round(clients.reduce((s, c) => s + availability(c, k, null, 'real', new Set()), 0) / clients.length, 6);
  }

  // Single points of failure: one copy, not managed, and taking it away stops reads or writes for everyone.
  const spof: string[] = [];
  for (const n of doc.nodes) {
    // Read replicas don't save writes: without automatic failover the primary is still a single point.
    if (CATALOG[n.type].managed || (n.type !== 'sqlDatabase' && copies(n.id) > 1)) continue;
    if (n.type === 'sqlDatabase' && prop(n.id, 'failover') === true && num(prop(n.id, 'replicas')) >= 1) continue;
    for (const k of active.filter(k => k !== 'static')) {
      const up = clients.some(c => availability(c, k, null, 'bool', new Set()) > 0);
      const without = clients.some(c => availability(c, k, n.id, 'bool', new Set()) > 0);
      if (up && !without) { spof.push(n.id); break; }
    }
  }

  const linked = new Set(doc.edges.flatMap(e => [e.from, e.to]));
  const disconnected = doc.nodes.filter(n => !linked.has(n.id) && doc.nodes.length > 1).map(n => n.id);
  if (!clients.length && doc.nodes.length) issues.push('There is no Client block, so no traffic enters the design.');

  // ── Cost of AI models (example prices) ──────────────────────────────────
  const share = Math.min(1, Math.max(0, num(req.dailyAverageShare, 1)));
  const models = doc.nodes.filter(n => n.type === 'llmApi' || n.type === 'gpuModelServer');
  let cost: CostEstimate | null = null;
  if (models.length) {
    const blocks = models.map(n => {
      const calls = nodes[n.id].load.total * 86_400 * share;
      if (n.type === 'gpuModelServer') {
        // GPUs are paid by the hour, busy or idle.
        const perDay = copies(n.id) * 24 * num(prop(n.id, 'gpuHourPrice'), 2);
        return { id: n.id, label: nodes[n.id].label, callsPerDay: Math.round(calls), perCall: calls ? round(perDay / calls, 6) : 0, perDay: round(perDay, 2) };
      }
      const perCall = (num(prop(n.id, 'inputTokens'), 500) * num(prop(n.id, 'inputPrice'), 1)
        + num(prop(n.id, 'outputTokens'), 1000) * num(prop(n.id, 'outputPrice'), 4)) / 1e6 * (prop(n.id, 'batchMode') === true ? 0.5 : 1);
      return { id: n.id, label: nodes[n.id].label, callsPerDay: Math.round(calls), perCall: round(perCall, 6), perDay: round(calls * perCall, 2) };
    });
    cost = { perDay: round(blocks.reduce((a, b) => a + b.perDay, 0), 2), callsPerDay: blocks.reduce((a, b) => a + b.callsPerDay, 0), blocks };
  }

  const overloaded = Object.values(nodes).some(n => n.status === 'overloaded');
  const p99s = active.filter(k => k !== 'static').map(k => latencyOut[k]);
  return {
    nodes, edges: edgeOut, requirements: req, totals,
    latency: latencyOut, availability: availabilityOut, spof, disconnected, issues, cost,
    meets: {
      load: !overloaded,
      latency: req.p99Ms ? p99s.every(l => l !== null && l.p99 <= req.p99Ms!) : null,
      availability: req.availability ? active.filter(k => k !== 'static').every(k => (availabilityOut[k] ?? 0) * 100 >= req.availability! - 1e-9) : null,
      cost: req.costPerDay ? (cost?.perDay ?? 0) <= req.costPerDay + 1e-9 : null,
    },
  };
}
