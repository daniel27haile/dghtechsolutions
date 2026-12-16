/**
 * The design coach: turns the analysis into plain-language cards a beginner can act on.
 * Each card says what's wrong, points at the blocks involved (the canvas highlights them) and asks
 * a question that leads towards a fix, without giving the answer away.
 *
 * Pure TypeScript (no Angular): the canvas, the exercise page and the tests use it.
 */
import { BlockType, CATALOG, propOf } from './catalog';
import { DesignAnalysis, DesignDoc, NodeAnalysis } from './model';
import { fmt, pct } from './summary';

export type CoachSeverity = 'problem' | 'warning';

export interface CoachFinding {
  /** Stable id (rule + blocks), for tracking open hints. */
  id: string;
  severity: CoachSeverity;
  /** Block or connection ids to highlight on the canvas (may be empty). */
  targets: string[];
  title: string;
  /** What's happening, in plain words. */
  explain: string;
  /** A question that leads towards a fix (shown behind "Need a hint?"). */
  ask: string;
}

const SCALE_OUT: Partial<Record<BlockType, string>> = {
  appServer: 'One app server handles about 1,000 requests/s. How could several of them share the traffic, and what would spread it between them?',
  worker: 'Each worker finishes a fixed number of jobs per second. How could more workers share the messages?',
  realtimeGateway: 'How could more gateway instances share the open connections?',
  authService: 'How could more instances share the sign-in checks?',
  idService: 'How could more instances share the work of handing out ids?',
  searchIndex: 'How could more search instances share the queries?',
  nosqlStore: 'A NoSQL store grows by adding nodes. How many would share this load?',
  cache: 'How could more cache nodes share the lookups?',
  queue: 'A queue takes more messages at once when it has more partitions. How many would it need?',
  externalService: 'You can\'t scale someone else\'s service. How could you call it less often, or not wait for it?',
};

const SPOF_ASK: Partial<Record<BlockType, string>> = {
  sqlDatabase: 'If this database\'s machine fails, what could take over, and how would traffic find it?',
  cache: 'If this cache restarts, where do the reads go? Could a second node help?',
  appServer: 'What happens to users while this one server restarts? What would a second copy need in front of it?',
  worker: 'If the only worker stops, what happens to the messages? How could a second one help?',
};

function overloadAsk(n: NodeAnalysis, doc: DesignDoc): string {
  if (n.type === 'sqlDatabase') {
    const node = doc.nodes.find(x => x.id === n.id)!;
    if (propOf('sqlDatabase', node.props, 'indexed') === false)
      return 'Is the database reading whole tables to find a few rows? What would make each lookup fast?';
    return n.load.reads >= n.load.writes
      ? 'Most of its load is reads. Where else could a read be answered: a copy of the database, or something in front of it that remembers recent answers?'
      : 'Every write goes to one primary. How could you split the data so several databases share the writes?';
  }
  return SCALE_OUT[n.type] ?? 'What could share this block\'s load?';
}

/** Blocks the client can reach by following request arrows (to see whether a request can finish). */
function reachableFromClients(doc: DesignDoc): Set<string> {
  const seen = new Set<string>(doc.nodes.filter(n => n.type === 'client').map(n => n.id));
  const queue = [...seen];
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of doc.edges) if (e.from === id && !seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
  }
  return seen;
}

export function coachFindings(doc: DesignDoc, a: DesignAnalysis | null): CoachFinding[] {
  if (!a || !doc.nodes.length) return [];
  const out: CoachFinding[] = [];
  const label = (id: string) => a.nodes[id]?.label ?? id;
  const nodes = Object.values(a.nodes);

  if (!doc.nodes.some(n => n.type === 'client')) {
    out.push({
      id: 'no-client', severity: 'problem', targets: [], title: 'Add a Client',
      explain: 'Traffic starts at a Client block (your users\' browsers or apps). Without one, nothing flows through the design, so nothing can be checked.',
      ask: 'Who sends requests to your system? Add them, then connect them to the first block a request reaches.',
    });
  }

  for (const n of nodes.filter(x => x.status === 'overloaded')) {
    out.push({
      id: `overloaded:${n.id}`, severity: 'problem', targets: [n.id], title: `${n.label} is overloaded (${pct(n.utilisation)})`,
      explain: `It receives about ${fmt(n.load.total)} requests/s but can handle about ${fmt(n.capacity)}/s. The requests it can't handle fail, and nothing behind it gets a latency estimate.`,
      ask: overloadAsk(n, doc),
    });
  }

  for (const n of nodes.filter(x => x.type === 'queue' && x.backlogGrowing)) {
    const consumers = doc.edges.filter(e => e.from === n.id).map(e => e.to);
    out.push({
      id: `backlog:${n.id}`, severity: 'problem', targets: [n.id, ...consumers], title: `Messages pile up in ${n.label}`,
      explain: consumers.length
        ? `About ${fmt(n.load.writes)} messages/s arrive but the workers finish only ${fmt(n.drainRate ?? 0)}/s, so the backlog grows without end and messages wait longer and longer.`
        : 'Messages arrive but nothing takes them off the queue, so they wait forever.',
      ask: consumers.length ? 'What decides how fast messages leave the queue? How could you raise it?' : 'Which block should process these messages? Connect the queue to it.',
    });
  }

  for (const id of a.spof) {
    const n = a.nodes[id];
    if (!n) continue;
    out.push({
      id: `spof:${id}`, severity: 'problem', targets: [id], title: `${n.label} is a single point of failure`,
      explain: 'It runs as one copy and every read or write passes through it. If that one machine goes down, the whole system is down for everyone.',
      ask: SPOF_ASK[n.type] ?? 'What would a second copy of this block change? What would decide which copy gets each request?',
    });
  }

  // Latency: over the target, or no estimate at all (no complete path).
  const req = a.requirements;
  const overloaded = nodes.some(n => n.status === 'overloaded');
  const reach = reachableFromClients(doc);
  for (const k of ['reads', 'writes'] as const) {
    if (!a.totals[k] || !doc.nodes.some(n => n.type === 'client')) continue;
    const l = a.latency[k];
    if (!l) {
      if (overloaded) continue; // the overloaded card explains it
      const stores = doc.nodes.filter(n => CATALOG[n.type].store && n.type !== 'cache' && n.type !== 'semanticCache');
      const reachedStore = stores.some(s => reach.has(s.id));
      out.push({
        id: `nopath:${k}`, severity: 'problem', targets: doc.nodes.filter(n => n.type === 'client').map(n => n.id),
        title: `${k === 'reads' ? 'Reads' : 'Writes'} have no complete path`,
        explain: reachedStore
          ? `Some ${k} can't finish: follow the arrows from the Client and check that every branch ends where the data lives.`
          : `Follow the arrows from the Client: a ${k === 'reads' ? 'read' : 'write'} never reaches a database or store, so it can't be answered.`,
        ask: `Where does the data for a ${k === 'reads' ? 'read' : 'write'} live? Which blocks does a request pass through on its way there?`,
      });
      continue;
    }
    if (req.p99Ms && l.p99 > req.p99Ms) {
      const slow = nodes
        .filter(n => reach.has(n.id) && n.load.total > 0 && (n.status === 'busy'
          || n.type === 'externalService' || n.type === 'objectStorage'
          || (n.type === 'sqlDatabase' && n.props['indexed'] === false)))
        .map(n => n.id);
      out.push({
        id: `latency:${k}`, severity: 'problem', targets: slow, title: `${k === 'reads' ? 'Reads' : 'Writes'} are too slow`,
        explain: `The slowest 1% of ${k} take about ${fmt(l.p99)} ms; the target is ${fmt(req.p99Ms)} ms. Every block on the path adds its time, and a busy block counts double.`,
        ask: slow.length
          ? 'The highlighted blocks are the slowest on the path. Could a request skip them, or could they answer faster?'
          : 'Which block on the path takes the longest? Could most requests be answered before they reach it?',
      });
    }
  }

  // Availability under the target (single points of failure have their own cards).
  if (req.availability) {
    for (const k of ['reads', 'writes'] as const) {
      const v = a.availability[k];
      if (v === null || !a.totals[k] || v * 100 >= req.availability - 1e-9) continue;
      const weak = nodes.filter(n => !CATALOG[n.type].managed && n.copies === 1 && n.load.total > 0 && !a.spof.includes(n.id)).map(n => n.id);
      out.push({
        id: `availability:${k}`, severity: 'problem', targets: weak,
        title: `${k === 'reads' ? 'Reads' : 'Writes'} are up less than ${req.availability}% of the time`,
        explain: `Estimated ${(Math.floor(v * 100000) / 1000).toFixed(3).replace(/\.?0+$/, '')}% for ${k}. The uptimes of the blocks on a path multiply, so each block that runs one copy pulls the total down.`,
        ask: 'Which blocks run only one copy? What would a second copy, ready to take over, do to the total?',
      });
    }
  }

  for (const n of nodes.filter(x => x.status === 'busy')) {
    out.push({
      id: `busy:${n.id}`, severity: 'warning', targets: [n.id], title: `${n.label} is busy (${pct(n.utilisation)})`,
      explain: 'It\'s above 80% of what it can handle, so requests queue up and its latency doubles. A traffic spike would overload it.',
      ask: 'How much spare room would you leave for a busy day? What would add it?',
    });
  }

  if (a.disconnected.length) {
    out.push({
      id: `lonely:${a.disconnected.join(',')}`, severity: 'warning', targets: a.disconnected,
      title: `Not connected: ${a.disconnected.map(label).join(', ')}`,
      explain: 'A block with no connections gets no traffic, so it does nothing in the checks.',
      ask: 'Which block should send requests to it, or which block should it call?',
    });
  }

  for (const issue of a.issues) {
    if (issue.startsWith('There is no Client block')) continue; // its own card above
    const loop = issue.includes('loop'), storm = issue.includes('retry storm');
    out.push({
      id: `issue:${issue.slice(0, 40)}`, severity: 'warning', targets: [],
      title: loop ? 'Requests go round in a circle' : storm ? 'A retry storm' : 'Check a setting',
      explain: issue,
      ask: loop ? 'Follow the arrows: which connection points back to a block the request already passed?'
        : storm ? 'Retrying an overloaded block adds even more load. What could stop callers retrying for a while?'
          : 'Select the block named above and look at that setting.',
    });
  }

  return out;
}
