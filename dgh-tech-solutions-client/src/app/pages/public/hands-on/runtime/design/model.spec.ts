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
    expect(a.meets).toEqual({ load: true, latency: true, availability: null, cost: null });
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

  describe('LLM API', () => {
    const chat = (llm: Props, req: Requirements = { writeRps: 10, p99Ms: 1500, costPerDay: 400, dailyAverageShare: 0.25 }) => doc(req,
      [node('c', 'client'), node('app', 'appServer'), node('llm', 'llmApi', llm)],
      [edge('c', 'app'), edge('app', 'llm', { timeoutMs: 15000 })]);

    it('uses the rate limit as capacity', () => {
      const a = analyseDesign(chat({ rateLimit: 8 }));
      expect(a.nodes['llm'].capacity).toBe(8);
      expect(a.nodes['llm'].status).toBe('overloaded');
      expect(analyseDesign(chat({})).nodes['llm'].utilisation).toBe(0.2);
    });

    it('counts the first token when streaming, the whole answer otherwise', () => {
      expect(analyseDesign(chat({ outputTokens: 250, streaming: true })).latency.writes!.p99).toBe(520);
      expect(analyseDesign(chat({ outputTokens: 250 })).latency.writes!.p99).toBe(5520);
    });

    it('works out cost per day from the daily average, input and output tokens', () => {
      const a = analyseDesign(chat({ inputTokens: 600, outputTokens: 250, streaming: true }));
      expect(a.cost!.callsPerDay).toBe(216000);
      expect(a.cost!.blocks[0].perCall).toBe(0.0016);
      expect(a.cost!.perDay).toBe(345.6);
      expect(a.meets.cost).toBeTrue();
      const pricey = chat({ inputTokens: 600, outputTokens: 1000 });
      expect(analyseDesign(pricey).meets.cost).toBeFalse();
      expect(check(pricey, 'checkCost();')).toContain('$993.60 a day, over the $400.00 budget');
    });

    it('has no cost without a model block', () => {
      const a = analyseDesign(doc({ readRps: 100 }, [node('c', 'client'), node('app', 'appServer')], [edge('c', 'app')]));
      expect(a.cost).toBeNull();
      expect(a.meets.cost).toBeNull();
    });

    it('halves the price in batch mode', () => {
      expect(analyseDesign(chat({ inputTokens: 600, outputTokens: 250, batchMode: true })).cost!.perDay).toBe(172.8);
    });
  });

  describe('other AI blocks', () => {
    const req: Requirements = { readRps: 100, dailyAverageShare: 0.5 };
    const via = (mid: DesignDoc['nodes'], edges: DesignDoc['edges']) =>
      doc(req, [node('c', 'client'), node('app', 'appServer'), ...mid], [edge('c', 'app'), ...edges]);

    it('sizes GPU servers by tokens per second and charges per GPU-hour', () => {
      // 4 GPUs × 700 tokens/s × 3 (batching) ÷ 300 tokens = 28 answers/s.
      const a = analyseDesign(via([node('gpu', 'gpuModelServer', { instances: 4, outputTokens: 300 })], [edge('app', 'gpu')]));
      expect(a.nodes['gpu'].capacity).toBe(28);
      expect(a.nodes['gpu'].status).toBe('overloaded');
      expect(a.cost!.perDay).toBe(192);
      const unbatched = analyseDesign(via([node('gpu', 'gpuModelServer', { instances: 4, outputTokens: 300, batching: false, streaming: true })], [edge('app', 'gpu')]));
      expect(unbatched.nodes['gpu'].capacity).toBeCloseTo(9.33, 1);
    });

    it('sends everything to the primary in failover, and counts both for availability', () => {
      const d = via([node('gw', 'modelGateway', { instances: 2 }), node('a', 'llmApi', { rateLimit: 500 }), node('b', 'llmApi', { rateLimit: 500 })],
        [edge('app', 'gw'), edge('gw', 'a'), edge('gw', 'b')]);
      const a = analyseDesign(d);
      expect(a.nodes['a'].load.total).toBe(100);
      expect(a.nodes['b'].load.total).toBe(0);
      const single = analyseDesign(via([node('gw', 'modelGateway', { instances: 2 }), node('a', 'llmApi', { rateLimit: 500 })], [edge('app', 'gw'), edge('gw', 'a')]));
      expect(a.availability.reads!).toBeGreaterThan(single.availability.reads!);
    });

    it('lets semantic cache hits skip the model', () => {
      const a = analyseDesign(via([node('sc', 'semanticCache', { hitRate: 0.4 }), node('llm', 'llmApi', { rateLimit: 500 })], [edge('app', 'sc'), edge('sc', 'llm')]));
      expect(a.nodes['llm'].load.total).toBe(60);
    });

    it('multiplies model calls by an agent\'s steps, and flags a missing limit', () => {
      const run = (maxSteps: number) => analyseDesign(via([node('ag', 'agentOrchestrator', { maxSteps }), node('llm', 'llmApi', { rateLimit: 5000, streaming: true }), node('db', 'sqlDatabase')],
        [edge('app', 'ag'), edge('ag', 'llm'), edge('ag', 'db')]));
      expect(run(4).nodes['llm'].load.total).toBe(400);
      expect(run(4).nodes['db'].load.total).toBe(100);
      expect(run(4).latency.reads!.p99).toBe(20 + 10 + 4 * 500 + 10);
      expect(run(0).nodes['llm'].load.total).toBe(1000);
      expect(run(0).issues.join(' ')).toContain('no step limit');
    });

    it('adds guardrail time per check, and keeps off-path blocks out of the traffic', () => {
      const d = via([node('g', 'guardrails', { checkInput: true, checkOutput: true }), node('ev', 'evaluationPipeline'), node('llm', 'llmApi', { rateLimit: 500, streaming: true })],
        [edge('app', 'g'), edge('app', 'llm'), edge('app', 'ev')]);
      const a = analyseDesign(d);
      expect(a.latency.reads!.p99).toBe(20 + 60 + 500);
      expect(a.nodes['ev'].load.total).toBe(0);
      expect(a.edges['app>ev'].kind).toBe('config');
    });

    it('flags a vector database with too many vectors per shard', () => {
      const a = analyseDesign(via([node('v', 'vectorDatabase', { vectorsMillions: 500, nodes: 2 })], [edge('app', 'v')]));
      expect(a.issues.join(' ')).toContain('250 million vectors per shard');
    });
  });
});
