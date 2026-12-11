import {
  MAX_BLOCKS, MAX_LABEL, addBlock, addConnection, clampSetting, connectProblem, duplicateBlock, emptyDesign, moveBlocks,
  nextId, removeBlocks, removeConnection, serializeDesign, setBlockLabel, setBlockProp, setConnectionProp,
} from './editor';
import { DesignDoc, analyseDesign, parseDesign } from './model';
import { requirementLines, summaryLines } from './summary';

describe('design editor', () => {
  const base = () => {
    let d = emptyDesign();
    d = addBlock(d, 'client', 0, 0).doc;
    d = addBlock(d, 'appServer', 200, 0).doc;
    d = addBlock(d, 'sqlDatabase', 400, 0).doc;
    return d;
  };

  it('gives blocks short, unique ids and rounds positions', () => {
    const d = base();
    expect(d.nodes.map(n => n.id)).toEqual(['client', 'app', 'db']);
    const r = addBlock(d, 'appServer', 10.6, 20.2);
    expect(r.id).toBe('app2');
    expect(r.doc.nodes.at(-1)).toEqual({ id: 'app2', type: 'appServer', x: 11, y: 20 });
    expect(nextId('e', ['e', 'e2'])).toBe('e3');
  });

  it('never mutates the input document', () => {
    const d = base();
    const before = serializeDesign(d);
    addBlock(d, 'cache', 0, 0);
    setBlockProp(d, 'app', 'instances', 3);
    moveBlocks(d, [{ id: 'app', x: 5, y: 5 }]);
    removeBlocks(d, ['db']);
    expect(serializeDesign(d)).toBe(before);
  });

  it('stops at the block limit', () => {
    let d = emptyDesign();
    for (let i = 0; i < MAX_BLOCKS; i++) d = addBlock(d, 'worker', i, 0).doc;
    expect(addBlock(d, 'worker', 0, 0).id).toBeNull();
    expect(duplicateBlock(d, 'w').id).toBeNull();
  });

  it('connects blocks and explains why a connection is not allowed', () => {
    let d = base();
    const r = addConnection(d, 'client', 'app');
    expect(r.id).toBe('e');
    d = r.doc;
    expect(connectProblem(d, 'client', 'app')).toContain('already connected');
    expect(connectProblem(d, 'app', 'app')).toContain('itself');
    expect(connectProblem(d, 'app', 'client')).toContain('Client');
    expect(connectProblem(d, 'app', 'nope')).toBeTruthy();
    expect(connectProblem(d, 'app', 'db')).toBeNull();
    expect(addConnection(d, 'app', 'client').id).toBeNull();
  });

  it('removing a block removes its connections', () => {
    let d = base();
    d = addConnection(d, 'client', 'app').doc;
    d = addConnection(d, 'app', 'db').doc;
    const after = removeBlocks(d, ['app']);
    expect(after.nodes.map(n => n.id)).toEqual(['client', 'db']);
    expect(after.edges).toEqual([]);
    expect(removeBlocks(d, ['missing'])).toBe(d);
    expect(removeConnection(d, 'e').edges.map(e => e.id)).toEqual(['e2']);
  });

  it('duplicates a block with its settings, offset so both are visible', () => {
    let d = setBlockProp(base(), 'app', 'instances', 3);
    const r = duplicateBlock(d, 'app');
    d = r.doc;
    expect(r.id).toBe('app2');
    expect(d.nodes.at(-1)).toEqual({ id: 'app2', type: 'appServer', x: 240, y: 40, props: { instances: 3 } });
    // The copy's settings are its own.
    d = setBlockProp(d, 'app2', 'instances', 5);
    expect(d.nodes.find(n => n.id === 'app')!.props).toEqual({ instances: 3 });
  });

  it('moving returns the same document when nothing moved', () => {
    const d = base();
    expect(moveBlocks(d, [{ id: 'app', x: 200.2, y: 0 }])).toBe(d);
    expect(moveBlocks(d, [{ id: 'app', x: 260, y: 30 }]).nodes[1]).toEqual(jasmine.objectContaining({ x: 260, y: 30 }));
  });

  it('stores only settings that differ from the default', () => {
    let d = setBlockProp(base(), 'app', 'instances', 4);
    expect(d.nodes[1].props).toEqual({ instances: 4 });
    d = setBlockProp(d, 'app', 'instances', 1);
    expect('props' in d.nodes[1]).toBeFalse();
    expect(setBlockProp(d, 'app', 'notASetting', 3)).toBe(d);
    d = setBlockLabel(d, 'app', `  Orders   API ${'x'.repeat(60)}`);
    expect(d.nodes[1].label!.startsWith('Orders API')).toBeTrue();
    expect(d.nodes[1].label!.length).toBe(MAX_LABEL);
    expect('label' in setBlockLabel(d, 'app', '   ').nodes[1]).toBeFalse();
  });

  it('sets connection settings the same way', () => {
    let d = addConnection(base(), 'app', 'db').doc;
    d = setConnectionProp(d, 'e', 'retries', 3);
    expect(d.edges[0].props).toEqual({ retries: 3 });
    d = setConnectionProp(d, 'e', 'retries', 0);
    expect('props' in d.edges[0]).toBeFalse();
    expect(setConnectionProp(d, 'e', 'bogus', 1)).toBe(d);
  });

  it('clamps number settings', () => {
    expect(clampSetting(7.6, 1, 5, 1)).toBe(5);
    expect(clampSetting(-3, 1, 50, 1)).toBe(1);
    expect(clampSetting(NaN, 1, 50, 1)).toBe(1);
    expect(clampSetting(0.456, 0, 0.99, 0.01)).toBe(0.456);
  });

  it('round-trips through design.json', () => {
    let d = addConnection(addConnection(base(), 'client', 'app').doc, 'app', 'db').doc;
    d = setBlockProp(d, 'db', 'replicas', 2);
    const text = serializeDesign(d);
    expect(text.endsWith('}\n')).toBeTrue();
    expect(parseDesign(text)).toEqual(d);
  });
});

describe('design summary lines', () => {
  it('describes requirements in words', () => {
    expect(requirementLines({ readRps: 3000, p99Ms: 200, availability: 99.9 })).toEqual([
      { label: 'Reads', value: '3,000 /s' }, { label: 'p99 latency', value: '≤ 200 ms' }, { label: 'Availability', value: '≥ 99.9%' },
    ]);
  });

  it('marks what meets the targets and what does not', () => {
    let d: DesignDoc = { ...base0(), requirements: { readRps: 600, p99Ms: 100 } };
    let lines = summaryLines(analyseDesign(d));
    expect(lines.find(l => l.label === 'Capacity')).toEqual(jasmine.objectContaining({ ok: true }));
    expect(lines.find(l => l.label === 'p99 reads')!.ok).toBeTrue();
    expect(lines.find(l => l.label === 'Single points of failure')!.ok).toBeFalse();
    d = { ...d, requirements: { readRps: 50_000 } };
    lines = summaryLines(analyseDesign(d));
    expect(lines.find(l => l.label === 'Capacity')!.value).toMatch(/overloaded/);
    expect(summaryLines(null)).toEqual([]);
  });

  function base0() {
    let d = emptyDesign();
    d = addBlock(d, 'client', 0, 0).doc;
    d = addBlock(d, 'appServer', 200, 0).doc;
    d = addBlock(d, 'sqlDatabase', 400, 0).doc;
    d = addConnection(d, 'client', 'app').doc;
    return addConnection(d, 'app', 'db').doc;
  }
});
