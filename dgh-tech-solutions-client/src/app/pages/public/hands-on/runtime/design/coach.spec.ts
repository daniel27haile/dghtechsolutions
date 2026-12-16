import { BlockType } from './catalog';
import { coachFindings } from './coach';
import { MAX_NOTE, hasNote, setNote } from './editor';
import { DesignDoc, Requirements, analyseDesign } from './model';
import { NOTES_END, NOTES_START, mergeNotes, noteCount, notesMarkdown, writeUpForPreview } from './notes';

type Props = Record<string, string | number | boolean>;
const node = (id: string, type: BlockType, props?: Props) => ({ id, type, x: 0, y: 0, ...(props ? { props } : {}) });
const edge = (from: string, to: string) => ({ id: `${from}>${to}`, from, to });
const doc = (requirements: Requirements, nodes: DesignDoc['nodes'], edges: DesignDoc['edges']): DesignDoc => ({ version: 1, requirements, nodes, edges });
const coach = (d: DesignDoc) => coachFindings(d, analyseDesign(d));

describe('design coach', () => {
  const web = (instances: number, dbProps?: Props, req: Requirements = { readRps: 3000, writeRps: 300, p99Ms: 100 }) => doc(req,
    [node('c', 'client'), node('lb', 'loadBalancer'), node('app', 'appServer', { instances }), node('db', 'sqlDatabase', dbProps)],
    [edge('c', 'lb'), edge('lb', 'app'), edge('app', 'db')]);

  it('says nothing about an empty design', () => {
    expect(coachFindings(doc({}, [], []), null)).toEqual([]);
  });

  it('points at an overloaded block and asks a question instead of giving the answer', () => {
    const f = coach(web(1)).find(x => x.id === 'overloaded:app')!;
    expect(f.severity).toBe('problem');
    expect(f.targets).toEqual(['app']);
    expect(f.title).toContain('App server is overloaded');
    expect(f.explain).toContain('1,000');
    expect(f.ask).toMatch(/\?$/);
  });

  it('asks about indexes for an unindexed database and about read copies otherwise', () => {
    const slow = coach(web(4, { indexed: false }, { readRps: 600, writeRps: 60 })).find(x => x.id === 'overloaded:db')!;
    expect(slow.ask).toContain('whole tables');
    const busy = coach(web(20, {}, { readRps: 9000, writeRps: 100 })).find(x => x.id === 'overloaded:db')!;
    expect(busy.ask).toContain('Most of its load is reads');
  });

  it('flags single points of failure, and stops once there is a failover replica', () => {
    expect(coach(web(4)).some(x => x.id === 'spof:db')).toBeTrue();
    expect(coach(web(4, { replicas: 1, failover: true })).some(x => x.id === 'spof:db')).toBeFalse();
  });

  it('explains a missing client and a missing path', () => {
    const noClient = coach(doc({ readRps: 10 }, [node('app', 'appServer')], []));
    expect(noClient[0].id).toBe('no-client');
    const noPath = coach(doc({ readRps: 10 }, [node('c', 'client'), node('app', 'appServer', { instances: 2 })], []));
    expect(noPath.some(x => x.id === 'nopath:reads')).toBeTrue();
  });

  it('lists disconnected blocks as a warning after the problems', () => {
    const d = web(4);
    d.nodes.push(node('q', 'queue'));
    const f = coach(d);
    const lonely = f.find(x => x.id.startsWith('lonely:'))!;
    expect(lonely.targets).toEqual(['q']);
    expect(lonely.severity).toBe('warning');
    expect(f.indexOf(lonely)).toBeGreaterThan(f.findIndex(x => x.severity === 'problem'));
  });

  it('reports latency over the target', () => {
    const f = coach(web(4, {}, { readRps: 100, writeRps: 10, p99Ms: 5 }));
    expect(f.some(x => x.id === 'latency:reads')).toBeTrue();
  });
});

describe('design notes', () => {
  const d = (): DesignDoc => doc({}, [node('c', 'client'), node('cache', 'cache'), node('db', 'sqlDatabase')], [edge('c', 'cache')]);

  it('sets, trims and removes reasoning without touching the input', () => {
    const start = d();
    let x = setNote(start, 'node', 'cache', 'why', '  Reads   repeat  ');
    expect(start.nodes[1].note).toBeUndefined();
    expect(x.nodes[1].note).toEqual({ why: 'Reads repeat' });
    expect(hasNote(x.nodes[1])).toBeTrue();
    expect(setNote(x, 'node', 'cache', 'why', 'Reads repeat')).toBe(x);
    x = setNote(x, 'node', 'cache', 'why', '');
    expect('note' in x.nodes[1]).toBeFalse();
    expect(setNote(x, 'edge', 'c>cache', 'risk', 'a'.repeat(500)).edges[0].note!.risk!.length).toBe(MAX_NOTE);
  });

  it('writes a Design notes section and replaces only that section', () => {
    let x = setNote(d(), 'node', 'cache', 'why', 'Reads repeat');
    x = setNote(x, 'node', 'cache', 'risk', 'Stale data');
    x = setNote(x, 'edge', 'c>cache', 'supports', 'p99 under 100 ms');
    expect(noteCount(x)).toBe(2);
    const md = notesMarkdown(x);
    expect(md).toContain('**Cache**\n- Why: Reads repeat\n- Trade-off / risk: Stale data');
    expect(md).toContain('**Client → Cache**\n- Supports: p99 under 100 ms');

    const first = mergeNotes('# My answer\n\nMine.\n', x).text;
    expect(first.startsWith('# My answer\n\nMine.\n\n' + NOTES_START)).toBeTrue();
    const y = setNote(x, 'node', 'cache', 'why', 'Changed');
    const second = mergeNotes(first + '\nAfter.\n', y).text;
    expect(second).toContain('Why: Changed');
    expect(second).not.toContain('Why: Reads repeat');
    expect(second.split(NOTES_END).length).toBe(2);
    expect(second.endsWith('\nAfter.\n')).toBeTrue();
    expect(mergeNotes('keep', d())).toEqual({ text: 'keep', count: 0 });
    expect(writeUpForPreview(second)).not.toContain('<!--');
  });
});
