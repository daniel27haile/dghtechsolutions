/**
 * Helpers available to system design tests. Tests run in the JavaScript worker after this prelude,
 * with `design` (the learner's design.json) and `analysis` (from analyseDesign) as plain JSON, so
 * tests are only assertions. `assert(condition, message)` comes from the worker.
 *
 * Every helper that checks something fails with a message that says what to change.
 */
import type { ExerciseTest } from '../../../../../core/models/exercise';
import type { DesignAnalysis, DesignDoc } from './model';

export const DESIGN_TEST_PRELUDE = String.raw`
var N = Object.keys(analysis.nodes).map(function (k) { return analysis.nodes[k]; });
var E = Object.keys(analysis.edges).map(function (k) { return analysis.edges[k]; });
var REQ = analysis.requirements || {};
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
function pct(x) { return (Math.round(x * 10000) / 100) + '%'; }
function all(type) { return N.filter(function (n) { return n.type === type; }); }
function one(type) { return all(type)[0] || null; }
function has(type, min) { return all(type).length >= (min || 1); }
function byId(id) { return analysis.nodes[id]; }
function names(list) { return list.map(function (n) { return n.label; }).join(', '); }
var TRAFFIC_KINDS = ['request', 'async', 'consume', 'replication', 'feed'];
function outEdges(id, kinds) { kinds = kinds || TRAFFIC_KINDS; return E.filter(function (e) { return e.from === id && kinds.indexOf(e.kind) >= 0; }); }
function inEdges(id, kinds) { kinds = kinds || TRAFFIC_KINDS; return E.filter(function (e) { return e.to === id && kinds.indexOf(e.kind) >= 0; }); }
/** A direct connection from any block of type a to any block of type b. */
function linked(a, b) { return E.some(function (e) { return byId(e.from).type === a && byId(e.to).type === b; }); }
function edgesBetween(a, b) { return E.filter(function (e) { return byId(e.from).type === a && byId(e.to).type === b; }); }
/** Can traffic get from a block of type a to a block of type b? opts.sync: only request edges (no queues). */
function reaches(a, b, opts) {
  opts = opts || {};
  var kinds = opts.sync ? ['request'] : TRAFFIC_KINDS;
  var seen = {}, stack = all(a).map(function (n) { return n.id; });
  while (stack.length) {
    var id = stack.pop();
    if (seen[id]) continue;
    seen[id] = true;
    if (byId(id).type === b && all(a).every(function (n) { return n.id !== id; })) return true;
    outEdges(id, kinds).forEach(function (e) { stack.push(e.to); });
  }
  return false;
}
/** Does every path from the clients to a block of type b pass through a block of type via? */
function onlyThrough(via, b) {
  var seen = {}, stack = all('client').map(function (n) { return n.id; });
  while (stack.length) {
    var id = stack.pop();
    if (seen[id]) continue;
    seen[id] = true;
    var t = byId(id).type;
    if (t === b) return false;
    if (t === via) continue;
    outEdges(id, ['request', 'async']).forEach(function (e) { stack.push(e.to); });
  }
  return true;
}
function regions(type) {
  var r = {};
  all(type).forEach(function (n) { if (n.region) r[n.region] = true; });
  return Object.keys(r);
}

var FIX = {
  appServer: 'Add instances (or turn on autoscaling with a high enough maximum).',
  worker: 'Add workers, or make each one faster.',
  cache: 'Add cache nodes.',
  sqlDatabase: 'For reads, add a cache or read replicas; for writes, shard by a key.',
  nosqlStore: 'Add nodes.',
  searchIndex: 'Add instances.',
  queue: 'Add partitions.',
  realtimeGateway: 'Add instances.',
  authService: 'Add instances.',
  externalService: 'Call it less often: cache its answers, batch calls, or move the calls behind a queue.',
  llmApi: 'Ask the provider for a higher rate limit, cache repeated answers, or queue requests so bursts are spread out.',
};

/** Requires a block of this type, with a friendly message. */
function need(type, what) {
  assert(has(type), 'Add ' + what + ' to your design.');
  return one(type);
}
function checkConnected() {
  var lonely = (analysis.disconnected || []).map(byId);
  assert(!lonely.length, 'Connect ' + names(lonely) + ': a block with no connections doesn\'t take part in the design.');
}
function checkLoad() {
  var hot = N.filter(function (n) { return n.status === 'overloaded'; });
  assert(!hot.length, hot.map(function (n) {
    return n.label + ' is overloaded: ' + fmt(n.load.total) + ' req/s against a capacity of ' + fmt(n.capacity) + ' (' + pct(n.utilisation) + '). ' + (FIX[n.type] || '');
  }).join(' '));
}
function checkLatency(limit) {
  limit = limit || REQ.p99Ms;
  ['reads', 'writes'].forEach(function (k) {
    if (!analysis.totals[k]) return;
    var l = analysis.latency[k];
    assert(l !== null, 'The ' + k + ' path has no estimate: a block on it is overloaded, or ' + k + ' can\'t reach the end of the path. Look at the Analysis tab.');
    assert(l.p99 <= limit, 'Estimated p99 for ' + k + ' is ' + fmt(l.p99) + ' ms, over the ' + fmt(limit) + ' ms target. Look for slow blocks on the path: move slow work behind a queue, add a cache, or add a timeout with a fallback.');
  });
}
function checkAvailability(target) {
  target = target || REQ.availability;
  ['reads', 'writes'].forEach(function (k) {
    if (!analysis.totals[k]) return;
    var a = analysis.availability[k] || 0;
    assert(a * 100 >= target - 1e-9, 'Estimated availability for ' + k + ' is ' + pct(a) + ', under the ' + target + '% target. Remove single points of failure (more instances, database failover) and protect calls to unreliable services.');
  });
}
function checkNoSpof() {
  var s = analysis.spof.map(byId);
  assert(!s.length, names(s) + (s.length === 1 ? ' is a single point of failure' : ' are single points of failure') + ': if it fails, nobody can use the system. Run at least two copies (instances, nodes, or a database with a replica and automatic failover).');
}
function checkQueueKeepsUp() {
  all('queue').forEach(function (q) {
    assert(q.drainRate > 0, q.label + ' has no consumers: connect it to workers that process its messages.');
    assert(!q.backlogGrowing, q.label + ' receives ' + fmt(q.load.writes) + ' messages/s but its workers only finish ' + fmt(q.drainRate) + '/s, so the backlog grows forever. Add workers.');
  });
}
function money(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function checkCost(budget) {
  budget = budget || REQ.costPerDay;
  var c = analysis.cost;
  assert(c !== null, 'Your design has no model block, so there is no model cost to check.');
  assert(c.perDay <= budget + 1e-9, 'Estimated model cost is ' + money(c.perDay) + ' a day, over the ' + money(budget) + ' budget. Send fewer tokens (shorter instructions, a limit on answer length), call the model less often (cache repeated questions), or use a cheaper model.');
}
function prop(n, key) { return n && n.props ? n.props[key] : undefined; }
`;

/** The program the JavaScript worker runs for a design exercise: data, helpers, then the tests. */
export function designTestSource(design: DesignDoc, analysis: DesignAnalysis): string {
  return `var design = ${JSON.stringify(design)};\nvar analysis = ${JSON.stringify(analysis)};\n${DESIGN_TEST_PRELUDE}`;
}

export type { ExerciseTest };
