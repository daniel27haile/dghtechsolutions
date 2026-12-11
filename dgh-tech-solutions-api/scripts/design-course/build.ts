/**
 * Builds one system design question: slug, instructions, starter and solution files, tests.
 *
 * A design exercise has two files:
 * - design.json: the diagram (blocks, connections, settings) plus the question's requirements.
 *   The browser analyses it (load, latency, availability, single points of failure) and the
 *   tests are JavaScript assertions over that analysis (helpers: client hands-on/runtime/design/prelude.ts).
 * - answer.md: the learner's write-up, following the seven steps from the notes. Not graded;
 *   the solution's answer.md holds the model answer's key points.
 *
 * Block positions are laid out automatically (column = distance from the client), so a question
 * only lists blocks and connections.
 */
import type { ExerciseTest, LevelKey, ReactExercise } from '../react-course/types';

export interface DesignExercise extends ReactExercise { runtime: 'design' }

type Props = Record<string, number | string | boolean>;
export interface NodeSpec { id: string; type: string; props?: Props; label?: string; }
export interface EdgeSpec { from: string; to: string; props?: Props; }
export interface Requirements { readRps?: number; writeRps?: number; staticRps?: number; jobsRps?: number; p99Ms?: number; availability?: number; }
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
  standard?: ('load' | 'latency' | 'availability' | 'spof')[];
  hints: string[];
  minutes?: number;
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
      if (!to || ['monitoring', 'secretsManager'].includes(to.type)) continue;
      const next = (depth.get(e.from) ?? 0) + 1;
      if (next > (depth.get(e.to) ?? 0) && next < 12) { depth.set(e.to, next); changed = true; }
    }
    if (!changed) break;
  }
  const rows = new Map<number, number>();
  return d.nodes.map(n => {
    const col = ['monitoring', 'secretsManager'].includes(n.type) ? Math.max(1, ...depth.values()) + 1 : depth.get(n.id)!;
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
  if (r.readRps) out.push(`**${fmt(r.readRps)}** reads per second`);
  if (r.writeRps) out.push(`**${fmt(r.writeRps)}** writes per second`);
  if (r.staticRps) out.push(`**${fmt(r.staticRps)}** image/file downloads per second`);
  if (r.jobsRps) out.push(`**${fmt(r.jobsRps)}** scheduled jobs per second`);
  if (r.p99Ms) out.push(`p99 latency of **${fmt(r.p99Ms)} ms** or less`);
  if (r.availability) out.push(`**${r.availability}%** availability`);
  return out;
}

const WRITE_UP_HEADINGS = [
  'Who uses it, and what must it do?',
  'Quality requirements (speed, availability, durability, security, cost)',
  'APIs and data',
  'The simplest design that works',
  'What changes as traffic or data grows?',
  'What can fail, and what happens then?',
  'How would you measure and improve it?',
];

function writeUp(title: string, think: string[]): string {
  return [
    `# ${title}: my write-up`,
    '',
    '<!-- Not graded. Answer in a few lines each. Think about:',
    ...think.map(t => `  - ${t}`),
    '-->',
    '',
    ...WRITE_UP_HEADINGS.flatMap(h => [`## ${h}`, '', '']),
  ].join('\n');
}

function modelAnswer(title: string, answer: string[]): string {
  return [`# ${title}: model answer (key points)`, '', ...answer.map(a => `- ${a}`), ''].join('\n');
}

export function question(level: LevelKey, s: DesignSpec): DesignExercise {
  const r = s.requirements;
  const standard = s.standard ?? [
    'load' as const,
    ...(r.p99Ms ? ['latency' as const] : []),
    ...(r.availability ? ['availability' as const] : []),
  ];
  const std: ExerciseTest[] = [tConnected];
  if (standard.includes('load')) std.push(tLoad);
  if (standard.includes('latency') && r.p99Ms) std.push(tLatency(r.p99Ms));
  if (standard.includes('availability') && r.availability) std.push(tAvail(r.availability));
  if (standard.includes('spof')) std.push(tSpof);
  const reqs = requirementLines(r);
  return {
    slug: `sd-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    runtime: 'design',
    estimatedMinutes: minutesFor(level, s.minutes),
    tags: ['system-design-course', s.topic],
    instructions: [
      `**Scenario:** ${s.scenario}`,
      '',
      ...(reqs.length ? ['**Requirements**', '', ...reqs.map(x => `- ${x}`), ''] : []),
      '**Your task**',
      '',
      ...s.task.map(t => `- ${t}`),
      '',
      'Build the design on the **Diagram** tab. **Run** shows the analysis (load on every block, latency, availability); **Run tests** checks it against the requirements.',
      '',
      '**Write-up** (answer.md, not graded): use the seven steps from the notes. In particular, think about:',
      '',
      ...s.think.map(t => `- ${t}`),
    ].join('\n').trim(),
    starterFiles: [
      { name: 'design.json', content: designJson(s.starter, r) },
      { name: 'answer.md', content: writeUp(s.title, s.think) },
    ],
    solutionFiles: [
      { name: 'design.json', content: designJson(s.solution, r) },
      { name: 'answer.md', content: modelAnswer(s.title, s.answer) },
    ],
    tests: [...std, ...s.tests],
    hints: s.hints,
  };
}
