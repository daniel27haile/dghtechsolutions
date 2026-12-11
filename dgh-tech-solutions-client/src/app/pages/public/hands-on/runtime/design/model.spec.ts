import { BlockType } from './catalog';
import { DesignDoc, Requirements, analyseDesign, parseDesign } from './model';
import { designTestSource } from './prelude';

type Props = Record<string, string | number | boolean>;
const node = (id: string, type: BlockType, props?: Props) => ({ id, type, x: 0, y: 0, ...(props ? { props } : {}) });
const edge = (from: string, to: string, props?: Props) => ({ id: `${from}>${to}`, from, to, ...(props ? { props } : {}) });
const doc = (requirements: Requirements, nodes: DesignDoc['nodes'], edges: DesignDoc['edges']): DesignDoc => ({ version: 1, requirements, nodes, edges });

/** Runs test code against the analysis with the real prelude, the way the JS worker does. */
function check(d: DesignDoc, code: string): string | null {
  const assert = (ok: unknown, msg: string) => { if (!ok) throw new Error(msg); };
  try {
    new Function('assert', `${designTestSource(d, analyseDesign(d))}\n${code}`)(assert);
    return null;
  } catch (e) { return (e as Error).message; }
}

describe('design model', () => {
  const web = (instances: number, dbProps?: Props, req: Requirements = { readRps: 3000, writeRps: 300, p99Ms: 100 }) => doc(req,
    [node('c', 'client'), node('lb', 'loadBalancer'), node('app', 'appServer', { instances }), node('db', 'sqlDatabase', dbProps)],
    [edge('c', 'lb'), edge('lb', 'app'), edge('app', 'db')]);

  it('parses design.json and rejects broken JSON', () => {
    const d = web(4);
    expect(parseDesign(JSON.stringify(d)).nodes.length).toBe(4);
    expect(() => parseDesign('{ nope')).toThrow();
  });

  it('adds latency along the path and measures load against capacity', () => {
    const a = analyseDesign(web(5, { replicas: 1 }));
    expect(a.nodes['app'].load.total).toBe(3300);
    expect(a.nodes['app'].status).toBe('ok');
    expect(a.latency.reads!.p99).toBe(32); // 2 + 20 + 10
    expect(a.meets).toEqual({ load: true, latency: true, availability: null });
  });

  it('marks overloaded blocks and gives no latency for their path', () => {
    const a = analyseDesign(web(2));
    expect(a.nodes['app'].status).toBe('overloaded');
    expect(a.latency.reads).toBeNull();
  });

  it('lets only cache misses reach the database', () => {
    const d = web(4);
    d.nodes.push(node('cache', 'cache', { hitRate: 0.9 }));
    d.edges.push(edge('app', 'cache'));
    expect(analyseDesign(d).nodes['db'].load.reads).toBeCloseTo(300, 5);
  });

  it('turns everything entering a queue into messages for its workers', () => {
    const d = doc({ readRps: 1000, writeRps: 100 },
      [node('c', 'client'), node('app', 'appServer', { instances: 2 }), node('q', 'queue'), node('w', 'worker', { instances: 30 })],
      [edge('c', 'app'), edge('app', 'q', { traffic: 'reads' }), edge('q', 'w')]);
    const a = analyseDesign(d);
    expect(a.nodes['q'].load.writes).toBe(1000);
    expect(a.nodes['q'].drainRate).toBe(1500);
    expect(a.nodes['q'].backlogGrowing).toBeFalse();
  });

  it('counts a gateway\'s cache as a side call, not a split target', () => {
    const d = doc({ readRps: 2000 },
      [node('c', 'client'), node('gw', 'apiGateway'), node('rl', 'cache'), node('app', 'appServer', { instances: 3 })],
      [edge('c', 'gw'), edge('gw', 'rl'), edge('gw', 'app')]);
    const a = analyseDesign(d);
    expect(a.nodes['app'].load.reads).toBe(2000);
    expect(a.nodes['rl'].load.reads).toBe(2000);
  });

  it('finds single points of failure and clears them with copies and failover', () => {
    expect(analyseDesign(web(1)).spof.sort()).toEqual(['app', 'db']);
    expect(analyseDesign(web(4, { replicas: 1 })).spof).toEqual(['db']); // replicas alone don't save writes
    expect(analyseDesign(web(4, { replicas: 1, failover: true })).spof).toEqual([]);
  });

  it('multiplies availability in series and combines copies in parallel', () => {
    const req = { readRps: 100, writeRps: 10, availability: 99.9 };
    const one = analyseDesign(web(1, undefined, req)).availability.writes!;
    const two = analyseDesign(web(2, { replicas: 1, failover: true }, req)).availability.writes!;
    expect(one).toBeLessThan(0.995);
    expect(two).toBeGreaterThan(0.9997);
  });

  it('reports a retry storm unless a circuit breaker stops it', () => {
    const storm = (cb: boolean) => doc({ readRps: 3000 },
      [node('c', 'client'), node('api', 'appServer', { instances: 5 }), node('svc', 'appServer', { instances: 2 })],
      [edge('c', 'api'), edge('api', 'svc', { retries: 3, circuitBreaker: cb })]);
    expect(analyseDesign(storm(false)).issues.some(i => /retry storm/.test(i))).toBeTrue();
    expect(analyseDesign(storm(true)).issues.some(i => /retry storm/.test(i))).toBeFalse();
  });
});

describe('design test prelude', () => {
  const d = doc({ readRps: 3000, writeRps: 300, p99Ms: 100 },
    [node('c', 'client'), node('lb', 'loadBalancer'), node('app', 'appServer', { instances: 4 }), node('db', 'sqlDatabase', { replicas: 1 })],
    [edge('c', 'lb'), edge('lb', 'app'), edge('app', 'db')]);

  it('passes the standard checks on a good design', () => {
    expect(check(d, 'checkConnected(); checkLoad(); checkLatency();')).toBeNull();
  });

  it('answers graph questions', () => {
    expect(check(d, "assert(reaches('client', 'sqlDatabase'), 'reach'); assert(onlyThrough('appServer', 'sqlDatabase'), 'through'); assert(!linked('client', 'sqlDatabase'), 'direct');")).toBeNull();
  });

  it('explains what to fix when a check fails', () => {
    const slow = { ...d, nodes: d.nodes.map(n => (n.id === 'app' ? { ...n, props: { instances: 2 } } : n)) };
    expect(check(slow, 'checkLoad();')).toContain('App server is overloaded');
    expect(check(d, "need('cache', 'a Cache');")).toBe('Add a Cache to your design.');
    expect(check(d, 'checkNoSpof();')).toContain('single point of failure');
  });
});
