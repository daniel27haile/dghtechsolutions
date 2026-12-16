/**
 * Pure edits on a design (design.json): every function returns a NEW document, so the canvas can
 * keep an undo history of plain snapshots and Angular sees new references.
 *
 * The limits match the API's validation (models/Exercise.ts designFileProblem).
 */
import { BlockType, CATALOG, COMMON_PROPS, EDGE_PROPS, PropValue } from './catalog';
import { DesignDoc, DesignEdge, DesignNode, DesignNote } from './model';

export const MAX_BLOCKS = 60;
export const MAX_CONNECTIONS = 120;
export const MAX_LABEL = 40;
/** Per reasoning field: 60 blocks with full notes still fit the API's 50,000-character file limit. */
export const MAX_NOTE = 160;

export const emptyDesign = (): DesignDoc => ({ version: 1, requirements: {}, nodes: [], edges: [] });

/** design.json text, formatted like the course content (2-space JSON, trailing newline). */
export function serializeDesign(doc: DesignDoc): string {
  return JSON.stringify(doc, null, 2) + '\n';
}

/** A short id like "cache2" that no block (or connection) uses yet. */
export function nextId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = prefix.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20) || 'b';
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(base + i)) return base + i;
}

const SHORT: Partial<Record<BlockType, string>> = {
  client: 'client', loadBalancer: 'lb', apiGateway: 'gw', appServer: 'app', realtimeGateway: 'rt', authService: 'auth',
  idService: 'ids', sqlDatabase: 'db', nosqlStore: 'kv', objectStorage: 'files', searchIndex: 'search', queue: 'q',
  worker: 'w', scheduler: 'sched', externalService: 'ext', monitoring: 'mon', secretsManager: 'sec', cache: 'cache', cdn: 'cdn', llmApi: 'llm', gpuModelServer: 'gpu', modelGateway: 'mgw', semanticCache: 'scache', embeddingService: 'embed',
  vectorDatabase: 'vdb', reranker: 'rerank', guardrails: 'guard', agentOrchestrator: 'agent', featureStore: 'fs',
  modelRegistry: 'reg', trainingPipeline: 'train', evaluationPipeline: 'eval',
};

export function addBlock(doc: DesignDoc, type: BlockType, x: number, y: number): { doc: DesignDoc; id: string | null } {
  if (doc.nodes.length >= MAX_BLOCKS || !(type in CATALOG)) return { doc, id: null };
  const id = nextId(SHORT[type] ?? type, doc.nodes.map(n => n.id));
  const node: DesignNode = { id, type, x: Math.round(x), y: Math.round(y) };
  return { doc: { ...doc, nodes: [...doc.nodes, node] }, id };
}

export function duplicateBlock(doc: DesignDoc, id: string): { doc: DesignDoc; id: string | null } {
  const src = doc.nodes.find(n => n.id === id);
  if (!src || doc.nodes.length >= MAX_BLOCKS) return { doc, id: null };
  const copyId = nextId(SHORT[src.type] ?? src.type, doc.nodes.map(n => n.id));
  const copy: DesignNode = { ...src, id: copyId, x: src.x + 40, y: src.y + 40, ...(src.props ? { props: { ...src.props } } : {}) };
  return { doc: { ...doc, nodes: [...doc.nodes, copy] }, id: copyId };
}

/** Removes blocks and every connection touching them. */
export function removeBlocks(doc: DesignDoc, ids: string[]): DesignDoc {
  const gone = new Set(ids);
  if (!doc.nodes.some(n => gone.has(n.id))) return doc;
  return { ...doc, nodes: doc.nodes.filter(n => !gone.has(n.id)), edges: doc.edges.filter(e => !gone.has(e.from) && !gone.has(e.to)) };
}

export function moveBlocks(doc: DesignDoc, moves: { id: string; x: number; y: number }[]): DesignDoc {
  const at = new Map(moves.map(m => [m.id, m]));
  let changed = false;
  const nodes = doc.nodes.map(n => {
    const m = at.get(n.id);
    if (!m) return n;
    const x = Math.round(m.x), y = Math.round(m.y);
    if (x === n.x && y === n.y) return n;
    changed = true;
    return { ...n, x, y };
  });
  return changed ? { ...doc, nodes } : doc;
}

/** Why two blocks can't be connected, or null when they can. */
export function connectProblem(doc: DesignDoc, from: string, to: string): string | null {
  if (from === to) return 'A block can\'t connect to itself.';
  if (!doc.nodes.some(n => n.id === from) || !doc.nodes.some(n => n.id === to)) return 'Pick two blocks to connect.';
  if (doc.edges.some(e => e.from === from && e.to === to)) return 'Those blocks are already connected.';
  if (doc.nodes.find(n => n.id === to)?.type === 'client') return 'Nothing sends requests to a Client: connect from the Client instead.';
  if (doc.edges.length >= MAX_CONNECTIONS) return `A design can have at most ${MAX_CONNECTIONS} connections.`;
  return null;
}

export function addConnection(doc: DesignDoc, from: string, to: string): { doc: DesignDoc; id: string | null } {
  if (connectProblem(doc, from, to)) return { doc, id: null };
  const id = nextId('e', doc.edges.map(e => e.id));
  const edge: DesignEdge = { id, from, to };
  return { doc: { ...doc, edges: [...doc.edges, edge] }, id };
}

export function removeConnection(doc: DesignDoc, id: string): DesignDoc {
  return doc.edges.some(e => e.id === id) ? { ...doc, edges: doc.edges.filter(e => e.id !== id) } : doc;
}

/** Keeps design.json small: a setting equal to its default is removed rather than stored. */
function withProp(props: Record<string, PropValue> | undefined, key: string, value: PropValue, def: PropValue | undefined) {
  const next = { ...(props ?? {}) };
  if (value === def) delete next[key]; else next[key] = value;
  return Object.keys(next).length ? next : undefined;
}

export function setBlockProp(doc: DesignDoc, id: string, key: string, value: PropValue): DesignDoc {
  const node = doc.nodes.find(n => n.id === id);
  if (!node) return doc;
  const spec = [...CATALOG[node.type].props, ...COMMON_PROPS].find(p => p.key === key);
  if (!spec) return doc;
  const props = withProp(node.props, key, value, spec.default);
  return { ...doc, nodes: doc.nodes.map(n => (n.id === id ? stripUndefined({ ...n, props }) : n)) };
}

export function setBlockLabel(doc: DesignDoc, id: string, label: string): DesignDoc {
  const clean = label.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
  return { ...doc, nodes: doc.nodes.map(n => (n.id === id ? stripUndefined({ ...n, label: clean || undefined }) : n)) };
}

export function setConnectionProp(doc: DesignDoc, id: string, key: string, value: PropValue): DesignDoc {
  const spec = EDGE_PROPS.find(p => p.key === key);
  if (!spec || !doc.edges.some(e => e.id === id)) return doc;
  return { ...doc, edges: doc.edges.map(e => (e.id === id ? stripUndefined({ ...e, props: withProp(e.props, key, value, spec.default) }) : e)) };
}

export type NoteField = keyof DesignNote;

/** Does this block or connection have any reasoning written? */
export function hasNote(x: { note?: DesignNote } | null | undefined): boolean {
  return !!(x?.note && (x.note.why || x.note.supports || x.note.risk));
}

/** Sets one reasoning field on a block or connection (empty text removes it). */
export function setNote(doc: DesignDoc, kind: 'node' | 'edge', id: string, field: NoteField, value: string): DesignDoc {
  const clean = value.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);
  const item = (kind === 'node' ? doc.nodes : doc.edges).find(x => x.id === id);
  if (!item || (item.note?.[field] ?? '') === clean) return doc;
  const note: DesignNote = { ...(item.note ?? {}) };
  if (clean) note[field] = clean; else delete note[field];
  const next = stripUndefined({ ...item, note: Object.keys(note).length ? note : undefined });
  return kind === 'node'
    ? { ...doc, nodes: doc.nodes.map(n => (n.id === id ? next as DesignNode : n)) }
    : { ...doc, edges: doc.edges.map(e => (e.id === id ? next as DesignEdge : e)) };
}

/** Clamps a number setting to its allowed range (number inputs can hold anything). */
export function clampSetting(value: number, min?: number, max?: number, step?: number): number {
  let v = isFinite(value) ? value : (min ?? 0);
  if (step && step >= 1) v = Math.round(v);
  if (min !== undefined) v = Math.max(min, v);
  if (max !== undefined) v = Math.min(max, v);
  return v;
}

function stripUndefined<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}
