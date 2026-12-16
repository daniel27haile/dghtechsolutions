import { parseDesign } from './model';
import {
  MAX_PEN_NUMBERS, MAX_SKETCH_ITEMS, MAX_SKETCH_TEXT, SketchItem, addSketchItem, cleanSketch, duplicateSketchItem, nextSketchId,
  removeSketchItem, reorderSketchItem, simplifyStroke, sketchBounds, strokePath, updateSketchItem,
  attachTarget, bendThrough, connectorGeometry, defaultBend, anchorAt, anchorPoint, headsOf, reversedWire, nearestPart, viaOf,
} from './sketch';
import { searchIcons, sketchIcon } from '../../design-canvas/sketch-icons';
import { brandFallbackLabel, brandIcon, brandIcons, isBrandIconId, loadBrandIcons, searchBrandIcons } from '../../design-canvas/arch-icons';

const rect = (id: string, x = 0, y = 0): SketchItem => ({ id, kind: 'rect', x, y, w: 100, h: 50 });

describe('sketch: cleanSketch', () => {
  it('keeps valid items and drops broken ones', () => {
    const out = cleanSketch([
      rect('a'),
      { id: 'b', kind: 'arrow', x: 0, y: 0, points: [0, 0, 50, 0] },
      { id: 'c', kind: 'arrow', x: 0, y: 0, points: [0, 0, 50] },  // odd number of points
      { id: 'd', kind: 'star', x: 0, y: 0 },                        // unknown kind
      { id: 'a', kind: 'rect', x: 0, y: 0, w: 10, h: 10 },          // duplicate id
      { id: 'e', kind: 'icon', x: 0, y: 0, w: 48, h: 48, icon: '<script>' },
      { id: 'f', kind: 'icon', x: 0, y: 0, w: 48, h: 48, icon: 'Database' },
      null, 'text',
    ]);
    expect(out.map(s => s.id)).toEqual(['a', 'b', 'f']);
  });
  it('clamps sizes, trims text and ignores bad styles', () => {
    const [s] = cleanSketch([{ id: 'n', kind: 'note', x: 1.6, y: 2, w: 2, h: 99999, text: 'x'.repeat(500), color: 'pink', fill: true, size: 'xl' }]);
    expect(s.x).toBe(2);
    expect(s.w).toBe(8);
    expect(s.h).toBe(4000);
    expect(s.text!.length).toBe(MAX_SKETCH_TEXT);
    expect(s.color).toBeUndefined();
    expect(s.fill).toBeUndefined();  // only rectangles and circles fill
    expect(s.size).toBeUndefined();
  });
  it('caps the number of items and pen points', () => {
    const many = Array.from({ length: MAX_SKETCH_ITEMS + 20 }, (_, i) => rect('r' + i));
    expect(cleanSketch(many).length).toBe(MAX_SKETCH_ITEMS);
    const pts = Array.from({ length: MAX_PEN_NUMBERS + 100 }, (_, i) => i);
    expect(cleanSketch([{ id: 'p', kind: 'pen', x: 0, y: 0, points: pts }])[0].points!.length).toBe(MAX_PEN_NUMBERS);
    expect(cleanSketch('nope')).toEqual([]);
  });
});

describe('sketch: edits', () => {
  it('adds with the next free id', () => {
    const r = addSketchItem([rect('s1'), rect('s3')], { kind: 'ellipse', x: 0, y: 0, w: 40, h: 40 });
    expect(r.id).toBe('s4');
    expect(nextSketchId([rect('s2')])).toBe('s3');
    expect(r.items.length).toBe(3);
  });
  it('refuses to add past the limit or an invalid item', () => {
    const full = Array.from({ length: MAX_SKETCH_ITEMS }, (_, i) => rect('r' + i));
    expect(addSketchItem(full, { kind: 'rect', x: 0, y: 0, w: 10, h: 10 }).id).toBeNull();
    expect(addSketchItem([], { kind: 'line', x: 0, y: 0, points: [0, 0] }).id).toBeNull();
  });
  it('updates, clears empty fields and keeps the kind', () => {
    const items = [{ ...rect('a'), text: 'Hi' }];
    const next = updateSketchItem(items, 'a', { x: 10, text: '', color: 'red' });
    expect(next[0]).toEqual({ id: 'a', kind: 'rect', x: 10, y: 0, w: 100, h: 50, color: 'red' });
    expect(items[0].text).toBe('Hi');  // not mutated
    expect(updateSketchItem(items, 'missing', { x: 1 })).toBe(items);
  });
  it('duplicates with an offset, removes and reorders', () => {
    const d = duplicateSketchItem([rect('a', 10, 10)], 'a');
    expect(d.items[1]).toEqual(jasmine.objectContaining({ id: d.id!, x: 34, y: 34 }));
    const three = [rect('a'), rect('b'), rect('c')];
    expect(removeSketchItem(three, 'b').map(s => s.id)).toEqual(['a', 'c']);
    expect(reorderSketchItem(three, 'a', 'front').map(s => s.id)).toEqual(['b', 'c', 'a']);
    expect(reorderSketchItem(three, 'c', 'back').map(s => s.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('sketch: geometry', () => {
  it('simplifies a stroke but keeps its ends', () => {
    const pts = [0, 0, 1, 0, 2, 0, 5, 0, 6, 0, 10.4, 0];
    expect(simplifyStroke(pts)).toEqual([0, 0, 5, 0, 10, 0]);
  });
  it('builds a smooth path and a bounding box', () => {
    expect(strokePath([0, 0, 10, 10])).toBe('M0 0 L10 10');
    expect(strokePath([0, 0, 10, 10, 20, 0])).toBe('M0 0 Q10 10 15 5 L20 0');
    expect(sketchBounds({ id: 'l', kind: 'line', x: 100, y: 100, points: [0, 0, -40, 30] })).toEqual({ x: 60, y: 100, w: 40, h: 30 });
    expect(sketchBounds(rect('a', 5, 6))).toEqual({ x: 5, y: 6, w: 100, h: 50 });
  });
});

describe('sketch: design.json', () => {
  it('parseDesign keeps a cleaned sketch and omits an empty one', () => {
    const base = { version: 1, nodes: [], edges: [] };
    const withSketch = parseDesign(JSON.stringify({ ...base, sketch: [rect('a'), { id: 'x', kind: 'bad' }] }));
    expect(withSketch.sketch).toEqual([rect('a')]);
    const without = parseDesign(JSON.stringify(base));
    expect('sketch' in without).toBeFalse();
  });
});

describe('sketch icons', () => {
  it('finds object storage by a product name', () => {
    const r = searchIcons('s3');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].label.toLowerCase()).toContain('storage');
  });
  it('needs every word to match, and an empty query lists everything', () => {
    expect(searchIcons('database zzzz').length).toBe(0);
    expect(searchIcons('').length).toBeGreaterThan(100);
    expect(sketchIcon('NotAnIcon')).toBeNull();
  });
});

describe('sketch: official icon ids', () => {
  const icon = (id: string, icon: string) => ({ id, kind: 'icon', x: 0, y: 0, w: 48, h: 48, icon });
  it('accepts provider icons and generic names, rejects anything path-like', () => {
    const out = cleanSketch([
      icon('a', 'aws/amazon-simple-storage-service'), icon('b', 'Database'), icon('c', 'tech/apachekafka'),
      icon('d', 'aws/../../secret'), icon('e', 'evil/x'), icon('f', 'https://x.test/a.svg'), icon('g', 'AWS/Upper'),
    ]);
    expect(out.map(s => s.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('brand icons', () => {
  it('loads the manifest and ranks short names first', async () => {
    const icons = [
      { id: 'aws/amazon-simple-storage-service', label: 'Amazon Simple Storage Service', provider: 'aws', group: 'Storage', keys: 's3' },
      { id: 'aws/amazon-s3-on-outposts', label: 'Amazon S3 on Outposts', provider: 'aws', group: 'Storage' },
      { id: 'azure/storage-accounts', label: 'Storage Accounts', provider: 'azure', group: 'Storage', keys: 'blob storage s3 object' },
      { id: '../bad', label: 'Bad', provider: 'aws', group: 'x' },
    ];
    spyOn(window, 'fetch').and.returnValue(Promise.resolve(new Response(JSON.stringify({ icons }))));
    await loadBrandIcons();
    expect(brandIcons().length).toBe(3);
    expect(searchBrandIcons('s3', 'aws').map(i => i.id)).toEqual(['aws/amazon-simple-storage-service', 'aws/amazon-s3-on-outposts']);
    expect(searchBrandIcons('s3').map(i => i.provider)).toContain('azure');
    expect(brandIcon('azure/storage-accounts')?.label).toBe('Storage Accounts');
    expect(brandFallbackLabel('aws/amazon-simple-queue-service')).toBe('Amazon Simple Queue Service');
    expect(isBrandIconId('Database')).toBeFalse();
  });
});

describe('sketch: connectors', () => {
  // Two 100×50 boxes: A centred at (50, 25), B centred at (350, 225).
  const A = rect('a', 0, 0), B = rect('b', 300, 200);
  const arrow = (extra: Partial<SketchItem> = {}): SketchItem => ({ id: 'c', kind: 'arrow', x: 0, y: 0, points: [0, 0, 10, 0], from: 'a', to: 'b', ...extra });

  it('keeps the wire fields through cleanSketch and drops bad ones', () => {
    const [c] = cleanSketch([arrow({ route: 'curve', bend: [10, -20], fromSide: 'b', toSide: 't', heads: 'both', width: 5 })]);
    expect(c.from).toBe('a'); expect(c.to).toBe('b'); expect(c.route).toBe('curve'); expect(c.bend).toEqual([10, -20]);
    expect(c.fromSide).toBe('b'); expect(c.toSide).toBe('t'); expect(c.heads).toBe('both'); expect(c.width).toBe(5);
    const [bad] = cleanSketch([{ ...arrow(), from: 'c', route: 'zigzag', bend: [1], fromSide: 'x', heads: 'many', width: 40 }]);
    expect(bad.from).toBeUndefined(); expect(bad.route).toBeUndefined(); expect(bad.bend).toBeUndefined();
    expect(bad.fromSide).toBeUndefined(); expect(bad.heads).toBeUndefined(); expect(bad.width).toBe(8);
    // A side without a shape at that end means nothing.
    const [loose] = cleanSketch([{ ...arrow(), from: undefined, fromSide: 'l' }]);
    expect(loose.fromSide).toBeUndefined();
    // Older files: an arrow with twoWay has heads at both ends.
    const [old] = cleanSketch([{ ...arrow(), twoWay: true }]);
    expect(old.heads).toBe('both');
  });

  it('arrowheads: an arrow has one at the end, a line none, unless set', () => {
    expect(headsOf(arrow())).toEqual({ start: false, end: true });
    expect(headsOf({ ...arrow(), kind: 'line' })).toEqual({ start: false, end: false });
    expect(headsOf(arrow({ heads: 'start' }))).toEqual({ start: true, end: false });
  });

  it('straight: the ends sit on the shape outlines, not the stored points', () => {
    const g = connectorGeometry(arrow(), [A, B]);
    // Centre to centre is (300, 200): steeper than A's corner, so it leaves A's bottom edge and enters B's top edge (4px gap).
    expect(g.p0.y).toBe(54); expect(g.p0.x).toBeCloseTo(93.5, 1);
    expect(g.p1.y).toBe(196); expect(g.p1.x).toBeCloseTo(306.5, 1);
    expect(g.d.startsWith('M')).toBeTrue();
    // A pinned side wins.
    const pinned = connectorGeometry(arrow({ fromSide: 'r' }), [A, B]);
    expect(pinned.p0).toEqual(anchorPoint(A, 'r'));
  });

  it('follows a shape when it moves', () => {
    const before = connectorGeometry(arrow(), [A, B]);
    const after = connectorGeometry(arrow(), [A, { ...B, x: 600 }]);
    expect(after.p1.x).toBeGreaterThan(before.p1.x + 250);
  });

  it('anchors: one in the middle of each side, found near the pointer', () => {
    expect(anchorPoint(A, 'r')).toEqual({ x: 104, y: 25 });
    expect(anchorPoint(A, 't')).toEqual({ x: 50, y: -4 });
    expect(anchorAt(A, { x: 106, y: 28 })).toBe('r');
    expect(anchorAt(A, { x: 50, y: 25 })).toBeNull();
  });

  it('elbow: facing sides, with the middle part moved by the bend', () => {
    const g = connectorGeometry(arrow({ route: 'elbow' }), [A, B]);
    expect(g.side0).toBe('r'); expect(g.side1).toBe('l'); expect(g.bendAxis).toBe('x');
    expect(g.p0).toEqual({ x: 104, y: 25 }); expect(g.p1).toEqual({ x: 296, y: 225 });
    expect(g.d).toBe('M104 25 L200 25 L200 225 L296 225');
    const bend = bendThrough(arrow({ route: 'elbow' }), { x: 150, y: 0 }, [A, B]);
    expect(connectorGeometry(arrow({ route: 'elbow', bend }), [A, B]).mid.x).toBe(150);
  });

  it('elbow: pinned sides route top-to-bottom, into an L, or around when the target is behind', () => {
    const down = connectorGeometry(arrow({ route: 'elbow', fromSide: 'b', toSide: 't' }), [A, B]);
    expect(down.d).toBe('M50 54 L50 125 L350 125 L350 196'); expect(down.bendAxis).toBe('y');
    const ell = connectorGeometry(arrow({ route: 'elbow', fromSide: 'r', toSide: 't' }), [A, B]);
    expect(ell.d).toBe('M104 25 L350 25 L350 196'); expect(ell.bendAxis).toBe('none');
    const behind = connectorGeometry(arrow({ route: 'elbow', fromSide: 'r', toSide: 'l' }), [A, rect('b', -300, 200)]);
    expect(behind.d).toBe('M104 25 L124 25 L124 125 L-324 125 L-324 225 L-304 225'); expect(behind.bendAxis).toBe('y');
  });

  it('curve: leaves each shape at a right angle, bends through a point, and keeps its bend when shapes move', () => {
    const base = arrow({ route: 'curve' });
    const plain = connectorGeometry(base, [A, B]);
    expect(plain.d).toContain('C'); expect(plain.side0).toBe('r');
    // The first control point is straight out of A's right side.
    expect(plain.afterStart.y).toBe(25); expect(plain.afterStart.x).toBeGreaterThan(104);
    const bend = bendThrough(base, { x: 260, y: 60 }, [A, B]);
    const curved = connectorGeometry({ ...base, bend }, [A, B]);
    expect(Math.abs(curved.mid.x - 260)).toBeLessThan(1.5);
    expect(Math.abs(curved.mid.y - 60)).toBeLessThan(1.5);
    const shifted = connectorGeometry({ ...base, bend }, [{ ...A, x: 100 }, { ...B, x: 400 }]);
    expect(Math.abs(shifted.mid.x - curved.mid.x - 100)).toBeLessThan(1);
    // Attached wires already curve; a free one gets a gentle bow.
    expect(defaultBend(base, [A, B])).toBeUndefined();
    expect(defaultBend({ id: 'f', kind: 'line', x: 0, y: 0, points: [0, 0, 200, 0] })!.length).toBe(2);
  });

  it('bend points: curved and straight wires pass through every one, in order', () => {
    const via = [200, -100, 250, 300];
    const curved = connectorGeometry(arrow({ route: 'curve', via }), [A, B]);
    expect(curved.via).toEqual([{ x: 200, y: -100 }, { x: 250, y: 300 }]);
    expect(curved.d).toContain('200 -100'); expect(curved.d).toContain('250 300');
    expect(curved.d.split('C').length).toBe(4); expect(curved.segMids.length).toBe(3);
    // A leaves through the side facing the first bend point (above it, to the right: its right side).
    expect(curved.side0).toBe('r');
    const straight = connectorGeometry(arrow({ via }), [A, B]);
    expect(straight.d.split('L').length).toBe(4);
    // Elbows ignore bend points.
    expect(connectorGeometry(arrow({ route: 'elbow', via }), [A, B]).via).toEqual([]);
    // A new point near the middle of the second part goes between the two.
    expect(nearestPart(curved, curved.segMids[1])).toBe(1);
    expect(viaOf(reversedWire(arrow({ via })) as SketchItem)).toEqual([{ x: 250, y: 300 }, { x: 200, y: -100 }]);
    const [c] = cleanSketch([arrow({ via: [1, 2, 3] })]);
    expect(c.via).toBeUndefined();
  });

  it('reversing swaps the ends, pinned sides and arrowheads', () => {
    const r = reversedWire(arrow({ fromSide: 'r', points: [1, 2, 3, 4] }));
    expect(r.from).toBe('b'); expect(r.to).toBe('a'); expect(r.toSide).toBe('r'); expect(r.fromSide).toBeUndefined();
    expect(r.points).toEqual([3, 4, 1, 2]); expect(r.heads).toBe('start');
  });

  it('attachTarget finds the top shape under a point, with a little slack', () => {
    expect(attachTarget([A, B], { x: 50, y: 25 })?.id).toBe('a');
    expect(attachTarget([A, B], { x: 105, y: 25 })?.id).toBe('a');
    expect(attachTarget([A, B], { x: 200, y: 120 })).toBeNull();
    expect(attachTarget([A, B], { x: 50, y: 25 }, 'a')).toBeNull();
  });

  it('removing a shape frees the line at that end where it was drawn', () => {
    const items = [A, B, arrow()];
    const g = connectorGeometry(arrow(), items);
    const [, c] = removeSketchItem(items, 'a');
    expect(c.from).toBeUndefined(); expect(c.to).toBe('b');
    expect(c.x + c.points![0]).toBe(Math.round(g.p0.x));
  });

  it('duplicating an attached line gives a free copy', () => {
    const r = duplicateSketchItem([A, B, arrow()], 'c');
    const copy = r.items.find(s => s.id === r.id)!;
    expect(copy.from).toBeUndefined(); expect(copy.to).toBeUndefined(); expect(copy.points!.length).toBe(4);
  });
});
