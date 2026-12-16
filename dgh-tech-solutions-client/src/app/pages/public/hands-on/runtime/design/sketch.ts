/**
 * Free drawing on the design canvas: rectangles, circles, lines, arrows, pen strokes, text, sticky
 * notes and icons, stored in design.json under "sketch". Drawings explain a design (a region box, an
 * arrow with a comment, an S3 icon) but are never analysed or graded: the engine only reads blocks
 * and connections.
 *
 * Coordinates are canvas coordinates (the same space as block x/y), rounded to whole pixels so the
 * file stays small. Lines, arrows and pen strokes keep their points relative to (x, y), so moving an
 * item only changes x and y.
 *
 * Pure TypeScript: no Angular, no DOM.
 */
export type SketchKind = 'rect' | 'ellipse' | 'line' | 'arrow' | 'pen' | 'text' | 'note' | 'icon';
export const SKETCH_KINDS: readonly SketchKind[] = ['rect', 'ellipse', 'line', 'arrow', 'pen', 'text', 'note', 'icon'];

export type SketchColor = 'ink' | 'blue' | 'green' | 'red' | 'amber' | 'purple';
export const SKETCH_COLORS: readonly { key: SketchColor; label: string; hex: string }[] = [
  { key: 'ink', label: 'Black', hex: '#1f2937' },
  { key: 'blue', label: 'Blue', hex: '#2563eb' },
  { key: 'green', label: 'Green', hex: '#15803d' },
  { key: 'red', label: 'Red', hex: '#dc2626' },
  { key: 'amber', label: 'Amber', hex: '#b45309' },
  { key: 'purple', label: 'Purple', hex: '#7c3aed' },
];
export type SketchSize = 'sm' | 'md' | 'lg';
export const TEXT_PX: Record<SketchSize, number> = { sm: 13, md: 16, lg: 24 };
export type SketchFont = 'sans' | 'serif' | 'mono';
export type SketchAlign = 'left' | 'center' | 'right';
export const SKETCH_FONTS: readonly { key: SketchFont; label: string; family: string }[] = [
  { key: 'sans', label: 'Sans', family: 'inherit' },
  { key: 'serif', label: 'Serif', family: "Georgia, 'Times New Roman', serif" },
  { key: 'mono', label: 'Mono', family: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" },
];
export const MIN_FONT_PX = 10;
export const MAX_FONT_PX = 72;
/** Steps used by the − / + buttons. */
export const FONT_STEPS = [10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 72];

export interface SketchItem {
  id: string;
  kind: SketchKind;
  x: number;
  y: number;
  /** Box size: rect, ellipse, text, note, icon. */
  w?: number;
  h?: number;
  /** line / arrow: [0, 0, dx, dy]; pen: [dx1, dy1, dx2, dy2, …], relative to (x, y). */
  points?: number[];
  /** Text, note body, or the label of a box or icon. */
  text?: string;
  /** Icon id (see design-canvas/sketch-icons.ts). */
  icon?: string;
  color?: SketchColor;
  /** Soft fill for rect, ellipse. */
  fill?: boolean;
  dashed?: boolean;
  /** Older preset size; `fontSize` (px) wins when both are set. */
  size?: SketchSize;
  font?: SketchFont;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: SketchAlign;
  /** line / arrow (wires): the shapes its ends are attached to (they follow the shape when it moves). */
  from?: string;
  to?: string;
  /** The side of the shape each end is pinned to; unset = the side facing the other end (auto). */
  fromSide?: SketchSide;
  toSide?: SketchSide;
  /** Curved (leaves each shape at a right angle), elbow (right angles) or straight (the default). */
  route?: SketchRoute;
  /** Moves the middle of a curved or elbow wire (an offset, so it follows the shapes). */
  bend?: number[];
  /** Arrowheads. Unset: an arrow has one at the end, a line none. */
  heads?: SketchHeads;
  /** Line width in px (wires), 1 to 8; unset = 2. */
  width?: number;
  /** Curved and straight wires: bend points it passes through, [x1, y1, x2, y2, …] in canvas coordinates. */
  via?: number[];
}
export type SketchRoute = 'straight' | 'curve' | 'elbow';
export type SketchSide = 't' | 'r' | 'b' | 'l';
export const SKETCH_SIDES: readonly SketchSide[] = ['t', 'r', 'b', 'l'];
export type SketchHeads = 'none' | 'start' | 'end' | 'both';
export const MIN_WIRE_WIDTH = 1;
export const MAX_WIRE_WIDTH = 8;
/** Bend points per wire. */
export const MAX_WIRE_POINTS = 12;
export interface Pt { x: number; y: number; }

export const MAX_SKETCH_ITEMS = 200;
export const MAX_SKETCH_TEXT = 300;
/** Numbers per pen stroke (x, y pairs). */
export const MAX_PEN_NUMBERS = 800;
/** Upper bound for the drawings in design.json (the API stores at most 50,000 characters per file). */
export const MAX_SKETCH_CHARS = 30_000;
const LIMIT = 50_000;
const MIN_BOX = 8;
const MAX_BOX = 4_000;

const isColor = (v: unknown): v is SketchColor => SKETCH_COLORS.some(c => c.key === v);
const isSize = (v: unknown): v is SketchSize => v === 'sm' || v === 'md' || v === 'lg';
const int = (v: unknown, min: number, max: number, d = 0): number => {
  const n = typeof v === 'number' && isFinite(v) ? Math.round(v) : d;
  return Math.min(max, Math.max(min, n));
};

export function colorHex(c: SketchColor | undefined): string {
  return (SKETCH_COLORS.find(x => x.key === c) ?? SKETCH_COLORS[0]).hex;
}
export function hasBox(kind: SketchKind): boolean {
  return kind === 'rect' || kind === 'ellipse' || kind === 'text' || kind === 'note' || kind === 'icon';
}
export function hasPoints(kind: SketchKind): boolean { return kind === 'line' || kind === 'arrow' || kind === 'pen'; }
/** Items that show text (their own text, a label or a caption) and can be formatted. */
export function hasText(kind: SketchKind): boolean { return kind === 'text' || kind === 'note' || kind === 'rect' || kind === 'ellipse' || kind === 'icon'; }
/** Font size in px: the exact size if set, else the preset (notes default smaller). */
export function fontPx(s: SketchItem): number {
  return s.fontSize ?? (s.kind === 'icon' ? 11.5 : isConnector(s.kind) ? 12 : TEXT_PX[s.size ?? (s.kind === 'note' ? 'sm' : 'md')]);
}
export function fontFamily(s: SketchItem): string { return (SKETCH_FONTS.find(f => f.key === s.font) ?? SKETCH_FONTS[0]).family; }
/** The default alignment: left for text and notes, centred for shape labels and icon captions. */
export function textAlign(s: SketchItem): SketchAlign { return s.align ?? (s.kind === 'text' || s.kind === 'note' ? 'left' : 'center'); }
/** The next size up or down from `px` on FONT_STEPS. */
export function stepFont(px: number, dir: 1 | -1): number {
  const next = dir > 0 ? FONT_STEPS.find(v => v > px) : [...FONT_STEPS].reverse().find(v => v < px);
  return next ?? (dir > 0 ? MAX_FONT_PX : MIN_FONT_PX);
}

/** Keeps only valid, bounded drawing items (from design.json, which a learner can edit by hand). */
export function cleanSketch(raw: unknown): SketchItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SketchItem[] = [];
  const ids = new Set<string>();
  for (const r of raw.slice(0, MAX_SKETCH_ITEMS)) {
    if (!r || typeof r !== 'object') continue;
    const s = r as Record<string, unknown>;
    const kind = s['kind'] as SketchKind;
    const id = typeof s['id'] === 'string' ? s['id'].slice(0, 40) : '';
    if (!id || ids.has(id) || !SKETCH_KINDS.includes(kind)) continue;
    const item: SketchItem = { id, kind, x: int(s['x'], -LIMIT, LIMIT), y: int(s['y'], -LIMIT, LIMIT) };
    if (hasBox(kind)) { item.w = int(s['w'], MIN_BOX, MAX_BOX, 120); item.h = int(s['h'], MIN_BOX, MAX_BOX, 80); }
    if (hasPoints(kind)) {
      const pts = Array.isArray(s['points']) ? (s['points'] as unknown[]).slice(0, kind === 'pen' ? MAX_PEN_NUMBERS : 4) : [];
      const nums = pts.map(p => int(p, -LIMIT, LIMIT));
      if (nums.length < 4 || nums.length % 2) continue;
      item.points = nums;
    }
    if (typeof s['text'] === 'string' && s['text'].trim()) item.text = s['text'].slice(0, MAX_SKETCH_TEXT);
    if (kind === 'icon') {
      // A generic icon name ("Database") or an official icon ("aws/amazon-simple-storage-service").
      if (typeof s['icon'] !== 'string' || !/^(?:(?:aws|azure|gcp|tech)\/[a-z0-9-]{1,80}|[A-Za-z0-9]{1,40})$/.test(s['icon'])) continue;
      item.icon = s['icon'];
    }
    if (isColor(s['color'])) item.color = s['color'];
    if (s['fill'] === true && (kind === 'rect' || kind === 'ellipse')) item.fill = true;
    if (s['dashed'] === true && (kind === 'rect' || kind === 'ellipse' || kind === 'line' || kind === 'arrow')) item.dashed = true;
    if (isSize(s['size'])) item.size = s['size'];
    if (kind === 'line' || kind === 'arrow') {
      for (const k of ['from', 'to'] as const) {
        const v = s[k];
        if (typeof v === 'string' && v && v !== id && v.length <= 40) item[k] = v;
      }
      if (s['route'] === 'curve' || s['route'] === 'elbow') item.route = s['route'];
      const b = s['bend'];
      if (Array.isArray(b) && b.length === 2 && b.every(v => typeof v === 'number' && isFinite(v))) item.bend = b.map(v => int(v, -LIMIT, LIMIT));
      if (item.from && SKETCH_SIDES.includes(s['fromSide'] as SketchSide)) item.fromSide = s['fromSide'] as SketchSide;
      if (item.to && SKETCH_SIDES.includes(s['toSide'] as SketchSide)) item.toSide = s['toSide'] as SketchSide;
      const heads = s['heads'];
      if (heads === 'none' || heads === 'start' || heads === 'end' || heads === 'both') item.heads = heads;
      else if (s['twoWay'] === true && kind === 'arrow') item.heads = 'both'; // older files
      const via = s['via'];
      if (Array.isArray(via) && via.length >= 2 && via.length % 2 === 0 && via.every(v => typeof v === 'number' && isFinite(v))) {
        item.via = via.slice(0, MAX_WIRE_POINTS * 2).map(v => int(v, -LIMIT, LIMIT));
      }
      if (typeof s['width'] === 'number' && isFinite(s['width'])) item.width = int(s['width'], MIN_WIRE_WIDTH, MAX_WIRE_WIDTH);
      if (typeof s['fontSize'] === 'number' && isFinite(s['fontSize'])) item.fontSize = int(s['fontSize'], MIN_FONT_PX, MAX_FONT_PX);
    }
    if (hasText(kind)) {
      if (SKETCH_FONTS.some(f => f.key === s['font']) && s['font'] !== 'sans') item.font = s['font'] as SketchFont;
      if (typeof s['fontSize'] === 'number' && isFinite(s['fontSize'])) item.fontSize = int(s['fontSize'], MIN_FONT_PX, MAX_FONT_PX);
      if (s['bold'] === true) item.bold = true;
      if (s['italic'] === true) item.italic = true;
      if (s['underline'] === true) item.underline = true;
      if (s['align'] === 'left' || s['align'] === 'center' || s['align'] === 'right') item.align = s['align'];
    }
    ids.add(id);
    out.push(item);
  }
  return out;
}

export function sketchChars(items: SketchItem[]): number { return JSON.stringify(items).length; }

export function nextSketchId(items: SketchItem[]): string {
  let i = items.length + 1;
  const taken = new Set(items.map(s => s.id));
  while (taken.has(`s${i}`)) i++;
  return `s${i}`;
}

/** Drops pen points closer than `minGap` to the previous kept point, and rounds them. */
export function simplifyStroke(points: number[], minGap = 3): number[] {
  if (points.length < 4) return points.map(Math.round);
  const out = [Math.round(points[0]), Math.round(points[1])];
  for (let i = 2; i < points.length; i += 2) {
    const dx = points[i] - out[out.length - 2], dy = points[i + 1] - out[out.length - 1];
    if (dx * dx + dy * dy >= minGap * minGap || i === points.length - 2) out.push(Math.round(points[i]), Math.round(points[i + 1]));
  }
  // Too long: keep every other point until it fits.
  let pts = out;
  while (pts.length > MAX_PEN_NUMBERS) pts = pts.filter((_, j) => Math.floor(j / 2) % 2 === 0 || j >= pts.length - 2);
  return pts;
}

/** SVG path for a pen stroke (smoothed with quadratic curves through the midpoints). */
export function strokePath(points: number[]): string {
  if (points.length < 4) return '';
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    const mx = (points[i] + points[i + 2]) / 2, my = (points[i + 1] + points[i + 3]) / 2;
    d += ` Q${points[i]} ${points[i + 1]} ${mx} ${my}`;
  }
  return d + ` L${points[points.length - 2]} ${points[points.length - 1]}`;
}

/** The item's bounding box in canvas coordinates. */
export function sketchBounds(s: SketchItem): { x: number; y: number; w: number; h: number } {
  if (s.points?.length) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < s.points.length; i += 2) {
      minX = Math.min(minX, s.points[i]); maxX = Math.max(maxX, s.points[i]);
      minY = Math.min(minY, s.points[i + 1]); maxY = Math.max(maxY, s.points[i + 1]);
    }
    return { x: s.x + minX, y: s.y + minY, w: maxX - minX, h: maxY - minY };
  }
  return { x: s.x, y: s.y, w: s.w ?? 0, h: s.h ?? 0 };
}

// ── Pure edits (each returns a new list) ────────────────────────────────────
export function addSketchItem(items: SketchItem[], item: Omit<SketchItem, 'id'>): { items: SketchItem[]; id: string | null } {
  if (items.length >= MAX_SKETCH_ITEMS) return { items, id: null };
  const id = nextSketchId(items);
  const next = [...items, ...cleanSketch([{ ...item, id }])];
  if (next.length === items.length || sketchChars(next) > MAX_SKETCH_CHARS) return { items, id: null };
  return { items: next, id };
}
export function updateSketchItem(items: SketchItem[], id: string, patch: Partial<Omit<SketchItem, 'id' | 'kind'>>): SketchItem[] {
  const i = items.findIndex(s => s.id === id);
  if (i < 0) return items;
  const merged: Record<string, unknown> = { ...items[i], ...patch };
  for (const k of Object.keys(patch)) if ((patch as Record<string, unknown>)[k] === undefined || (patch as Record<string, unknown>)[k] === '') delete merged[k];
  const [clean] = cleanSketch([merged]);
  if (!clean) return items;
  const next = items.slice();
  next[i] = clean;
  return sketchChars(next) > MAX_SKETCH_CHARS ? items : next;
}
/** Removes an item. Lines attached to it keep their current shape and become free at that end. */
export function removeSketchItem(items: SketchItem[], id: string): SketchItem[] {
  return items.filter(s => s.id !== id).map(s => {
    if (s.from !== id && s.to !== id) return s;
    const g = connectorGeometry(s, items);
    const next: SketchItem = { ...s, points: [g.p0.x - s.x, g.p0.y - s.y, g.p1.x - s.x, g.p1.y - s.y].map(Math.round) };
    if (s.from === id) { delete next.from; delete next.fromSide; }
    if (s.to === id) { delete next.to; delete next.toSide; }
    return next;
  });
}

// ── Wires: lines and arrows that attach to shapes ───────────────────────────
export const isConnector = (kind: SketchKind): boolean => kind === 'line' || kind === 'arrow';
const r1 = (v: number) => Math.round(v * 10) / 10;
const centre = (s: SketchItem): Pt => ({ x: s.x + (s.w ?? 0) / 2, y: s.y + (s.h ?? 0) / 2 });
const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < .5 && Math.abs(a.y - b.y) < .5;
const GAP = 4;
/** How far an elbow wire runs straight out of a side before it turns. */
const STUB = 20;
const NORMAL: Record<SketchSide, Pt> = { t: { x: 0, y: -1 }, r: { x: 1, y: 0 }, b: { x: 0, y: 1 }, l: { x: -1, y: 0 } };
export const SIDE_LABEL: Record<SketchSide, string> = { t: 'top', r: 'right', b: 'bottom', l: 'left' };

/** Where the line from the shape's centre towards `toward` leaves its outline (a little outside it). */
export function borderPoint(s: SketchItem, toward: Pt): Pt {
  const c = centre(s), dx = toward.x - c.x, dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const hw = (s.w ?? 0) / 2 + GAP, hh = (s.h ?? 0) / 2 + GAP;
  const t = s.kind === 'ellipse'
    ? 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh))
    : Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return { x: r1(c.x + dx * t), y: r1(c.y + dy * t) };
}
/** The anchor in the middle of one side of a shape (a little outside it), where wires attach. */
export function anchorPoint(s: SketchItem, side: SketchSide): Pt {
  const c = centre(s), w = (s.w ?? 0) / 2 + GAP, h = (s.h ?? 0) / 2 + GAP;
  return side === 'l' ? { x: c.x - w, y: c.y } : side === 'r' ? { x: c.x + w, y: c.y } : side === 't' ? { x: c.x, y: c.y - h } : { x: c.x, y: c.y + h };
}
/** The side whose anchor is within `radius` of p (the closest one), or null. */
export function anchorAt(s: SketchItem, p: Pt, radius = 14): SketchSide | null {
  let best: SketchSide | null = null, bestD = radius;
  for (const side of SKETCH_SIDES) {
    const a = anchorPoint(s, side), d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d <= bestD) { best = side; bestD = d; }
  }
  return best;
}
/** The side of a shape at `from` that faces `toward` (by the larger of the two distances). */
function facingSide(from: Pt, toward: Pt): SketchSide {
  const dx = toward.x - from.x, dy = toward.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'r' : 'l') : (dy >= 0 ? 'b' : 't');
}

export function headsOf(s: SketchItem): { start: boolean; end: boolean } {
  const h = s.heads ?? (s.kind === 'arrow' ? 'end' : 'none');
  return { start: h === 'start' || h === 'both', end: h === 'end' || h === 'both' };
}
export function headsValue(start: boolean, end: boolean): SketchHeads {
  return start && end ? 'both' : start ? 'start' : end ? 'end' : 'none';
}
export function wireWidth(s: SketchItem): number { return s.width ?? 2; }

export interface ConnectorGeo {
  p0: Pt; p1: Pt;
  /** SVG path. */
  d: string;
  /** The point the line comes from just before each end (for arrowhead direction). */
  beforeEnd: Pt; afterStart: Pt;
  /** The middle of the wire (its label sits here; on an elbow, the handle that moves the middle part). */
  mid: Pt;
  /** The sides used where the ends are attached. */
  side0?: SketchSide; side1?: SketchSide;
  /** Which way the middle handle moves the wire: x or y (elbow), xy (curve or straight), none (an L-shaped elbow). */
  bendAxis: 'x' | 'y' | 'xy' | 'none';
  /** Curved and straight wires: the bend points it passes through, and the middle of each part (drag to add a bend point). */
  via: Pt[];
  segMids: Pt[];
}

/** The bend points of a wire (curved and straight wires pass through them). */
export function viaOf(s: SketchItem): Pt[] {
  const v = s.via ?? [], out: Pt[] = [];
  for (let i = 0; i + 1 < v.length; i += 2) out.push({ x: v[i], y: v[i + 1] });
  return out;
}
export function flatVia(pts: Pt[]): number[] | undefined {
  return pts.length ? pts.slice(0, MAX_WIRE_POINTS).flatMap(p => [Math.round(p.x), Math.round(p.y)]) : undefined;
}

/** The drawn shape of a wire, following any shapes its ends are attached to. */
export function connectorGeometry(s: SketchItem, items: readonly SketchItem[]): ConnectorGeo {
  const box = (id?: string) => (id ? items.find(i => i.id === id && hasBox(i.kind)) : undefined);
  const A = box(s.from), B = box(s.to);
  const pts = s.points ?? [0, 0, 0, 0];
  const free0: Pt = { x: s.x + pts[0], y: s.y + pts[1] }, free1: Pt = { x: s.x + pts[2], y: s.y + pts[3] };
  const route = s.route ?? 'straight';
  const via = route === 'elbow' ? [] : viaOf(s);
  // What each end points at: the nearest bend point, else the other shape's pinned anchor, its centre, or the other free end.
  const aim0 = via[0] ?? (B ? (s.toSide ? anchorPoint(B, s.toSide) : centre(B)) : free1);
  const aim1 = via[via.length - 1] ?? (A ? (s.fromSide ? anchorPoint(A, s.fromSide) : centre(A)) : free0);

  if (route === 'straight') {
    const p0 = A ? (s.fromSide ? anchorPoint(A, s.fromSide) : borderPoint(A, aim0)) : free0;
    const p1 = B ? (s.toSide ? anchorPoint(B, s.toSide) : borderPoint(B, aim1)) : free1;
    const all = [p0, ...via, p1];
    const segMids = all.slice(1).map((p, i) => ({ x: r1((all[i].x + p.x) / 2), y: r1((all[i].y + p.y) / 2) }));
    return {
      p0, p1, d: 'M' + all.map(p => `${r1(p.x)} ${r1(p.y)}`).join(' L'), beforeEnd: all[all.length - 2], afterStart: all[1],
      side0: s.fromSide, side1: s.toSide, mid: midOfList(all, segMids), bendAxis: 'xy', via, segMids,
    };
  }

  // Curved and elbow wires leave an attached shape through the middle of a side, at a right angle.
  const side0 = A ? s.fromSide ?? facingSide(centre(A), aim0) : undefined;
  const side1 = B ? s.toSide ?? facingSide(centre(B), aim1) : undefined;
  const p0 = A ? anchorPoint(A, side0!) : free0, p1 = B ? anchorPoint(B, side1!) : free1;
  const n0 = side0 ? NORMAL[side0] : null, n1 = side1 ? NORMAL[side1] : null;

  if (route === 'curve') {
    if (via.length) {
      // A smooth curve through every bend point; attached ends still leave their side at a right angle.
      const all = [p0, ...via, p1];
      let d = `M${r1(p0.x)} ${r1(p0.y)}`;
      const segMids: Pt[] = [];
      let first: Pt = p1, last: Pt = p0;
      for (let i = 0; i < all.length - 1; i++) {
        const a = all[i], b = all[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y), k = Math.min(120, len * .45);
        const prev = all[i - 1] ?? a, next = all[i + 2] ?? b;
        const c1 = i === 0 && n0 ? { x: a.x + n0.x * k, y: a.y + n0.y * k } : { x: a.x + (b.x - prev.x) / 6, y: a.y + (b.y - prev.y) / 6 };
        const c2 = i === all.length - 2 && n1 ? { x: b.x + n1.x * k, y: b.y + n1.y * k } : { x: b.x - (next.x - a.x) / 6, y: b.y - (next.y - a.y) / 6 };
        d += ` C${r1(c1.x)} ${r1(c1.y)} ${r1(c2.x)} ${r1(c2.y)} ${r1(b.x)} ${r1(b.y)}`;
        segMids.push({ x: r1((a.x + 3 * c1.x + 3 * c2.x + b.x) / 8), y: r1((a.y + 3 * c1.y + 3 * c2.y + b.y) / 8) });
        if (i === 0) first = same(c1, p0) ? b : c1;
        if (i === all.length - 2) last = same(c2, p1) ? a : c2;
      }
      return { p0, p1, side0, side1, d, beforeEnd: last, afterStart: first, mid: midOfList(all, segMids), bendAxis: 'xy', via, segMids };
    }
    const bend = s.bend ?? [0, 0];
    const k = Math.min(160, Math.max(30, Math.hypot(p1.x - p0.x, p1.y - p0.y) * .4));
    const m0 = n0 ?? { x: 0, y: 0 }, m1 = n1 ?? { x: 0, y: 0 };
    // An older single bend shifts both control points, so the middle moves ¾ as far.
    const c0 = { x: r1(p0.x + m0.x * k + bend[0]), y: r1(p0.y + m0.y * k + bend[1]) };
    const c1 = { x: r1(p1.x + m1.x * k + bend[0]), y: r1(p1.y + m1.y * k + bend[1]) };
    const mid = { x: r1((p0.x + 3 * c0.x + 3 * c1.x + p1.x) / 8), y: r1((p0.y + 3 * c0.y + 3 * c1.y + p1.y) / 8) };
    return {
      p0, p1, side0, side1, d: `M${p0.x} ${p0.y} C${c0.x} ${c0.y} ${c1.x} ${c1.y} ${p1.x} ${p1.y}`,
      beforeEnd: !same(c1, p1) ? c1 : !same(c0, p1) ? c0 : p0,
      afterStart: !same(c0, p0) ? c0 : !same(c1, p0) ? c1 : p1, mid, bendAxis: 'xy', via, segMids: [mid],
    };
  }

  // Elbow. A free end runs towards the other end.
  const e0 = n0 ?? NORMAL[facingSide(p0, p1)], e1 = n1 ?? NORMAL[facingSide(p1, p0)];
  const r = elbowRoute(p0, e0, p1, e1, s.bend ?? [0, 0]);
  const path = r.pts.filter((p, i) => i === 0 || !same(p, r.pts[i - 1]));
  const before = [...path].reverse().find(p => !same(p, p1)) ?? p0;
  const after = path.find(p => !same(p, p0)) ?? p1;
  return {
    p0, p1, side0, side1, d: 'M' + path.map(p => `${r1(p.x)} ${r1(p.y)}`).join(' L'), beforeEnd: before, afterStart: after,
    mid: { x: r1(r.mid.x), y: r1(r.mid.y) }, bendAxis: r.axis, via: [], segMids: [],
  };
}
/** The label point: the middle bend point, or the middle of the middle part. */
function midOfList(all: Pt[], segMids: Pt[]): Pt {
  const n = all.length - 1;
  return n % 2 ? segMids[(n - 1) / 2] : all[n / 2];
}
/** Which part of a curved or straight wire is closest to p (a new bend point goes there). */
export function nearestPart(g: ConnectorGeo, p: Pt): number {
  const all = [g.p0, ...g.via, g.p1];
  let best = 0, bestD = Infinity;
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i], b = all[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const d = Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
    const dm = g.segMids[i] ? Math.hypot(g.segMids[i].x - p.x, g.segMids[i].y - p.y) : Infinity;
    if (Math.min(d, dm) < bestD) { bestD = Math.min(d, dm); best = i; }
  }
  return best;
}

/**
 * A right-angle route from p0 (leaving along n0) to p1 (arriving against n1). Worked out for an end that
 * leaves sideways; an end that leaves up or down is the same route with x and y swapped.
 */
function elbowRoute(p0: Pt, n0: Pt, p1: Pt, n1: Pt, bend: number[]): { pts: Pt[]; mid: Pt; axis: 'x' | 'y' | 'none' } {
  if (!n0.x) {
    const T = (p: Pt): Pt => ({ x: p.y, y: p.x });
    const r = elbowRoute(T(p0), T(n0), T(p1), T(n1), [bend[1], bend[0]]);
    return { pts: r.pts.map(T), mid: T(r.mid), axis: r.axis === 'x' ? 'y' : r.axis === 'y' ? 'x' : 'none' };
  }
  const s0 = { x: p0.x + n0.x * STUB, y: p0.y }, s1 = { x: p1.x + n1.x * STUB, y: p1.y + n1.y * STUB };
  const midOf = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  if (n1.x) {
    if (n1.x === n0.x) {
      // Both ends leave the same way (right and right): go out past the further one and come back.
      const x = (n0.x > 0 ? Math.max(s0.x, s1.x) : Math.min(s0.x, s1.x)) + bend[0];
      const pts = [p0, { x, y: p0.y }, { x, y: p1.y }, p1];
      return { pts, mid: midOf(pts[1], pts[2]), axis: 'x' };
    }
    if (n0.x * (s1.x - s0.x) >= 0) {
      // Facing sides: across, along, across. The middle part sits halfway, moved by the bend.
      const lo = Math.min(s0.x, s1.x), hi = Math.max(s0.x, s1.x);
      const x = Math.min(hi, Math.max(lo, (p0.x + p1.x) / 2 + bend[0]));
      const pts = [p0, { x, y: p0.y }, { x, y: p1.y }, p1];
      return { pts, mid: midOf(pts[1], pts[2]), axis: 'x' };
    }
    // The target is behind: step out, go around through the middle, step in.
    const y = (p0.y + p1.y) / 2 + bend[1];
    const pts = [p0, s0, { x: s0.x, y }, { x: s1.x, y }, s1, p1];
    return { pts, mid: midOf(pts[2], pts[3]), axis: 'y' };
  }
  // One end leaves sideways, the other up or down: one corner if it lies in front of both ends.
  const corner = { x: p1.x, y: p0.y };
  if (n0.x * (corner.x - p0.x) > 0 && n1.y * (corner.y - p1.y) > 0) return { pts: [p0, corner, p1], mid: corner, axis: 'none' };
  const pts = [p0, s0, { x: s0.x, y: s1.y }, s1, p1];
  return { pts, mid: pts[2], axis: 'none' };
}

/** The `bend` that moves the middle of the wire to m (curve: through m; elbow: the middle part to m). */
export function bendThrough(s: SketchItem, m: Pt, items: readonly SketchItem[] = []): number[] {
  const g = connectorGeometry(s, items), b = s.bend ?? [0, 0];
  if (s.route === 'elbow') {
    if (g.bendAxis === 'x') return [Math.round(b[0] + m.x - g.mid.x), b[1]];
    if (g.bendAxis === 'y') return [b[0], Math.round(b[1] + m.y - g.mid.y)];
    return b.slice();
  }
  return [Math.round(b[0] + (m.x - g.mid.x) / .75), Math.round(b[1] + (m.y - g.mid.y) / .75)];
}

/** A new curve: an attached wire already curves out of its shapes; a free one bows a fifth of its length. */
export function defaultBend(s: SketchItem, items: readonly SketchItem[] = []): number[] | undefined {
  if (s.from || s.to) return undefined;
  const g = connectorGeometry({ ...s, route: 'straight', bend: undefined }, items);
  const dx = g.p1.x - g.p0.x, dy = g.p1.y - g.p0.y, len = Math.hypot(dx, dy) || 1, k = len * .2;
  return bendThrough({ ...s, route: 'curve', bend: undefined }, { x: g.mid.x - (dy / len) * k, y: g.mid.y + (dx / len) * k }, items);
}

/** The same wire pointing the other way (ends, pinned sides and arrowheads swapped). */
export function reversedWire(s: SketchItem): Partial<Omit<SketchItem, 'id' | 'kind'>> {
  const p = s.points ?? [0, 0, 0, 0], h = headsOf(s);
  return {
    from: s.to, to: s.from, fromSide: s.toSide, toSide: s.fromSide, points: [p[2], p[3], p[0], p[1]], heads: headsValue(h.end, h.start),
    via: flatVia(viaOf(s).reverse()),
  };
}

/** The top-most shape a line can attach to under point p (a few px of slack around its outline). */
export function attachTarget(items: readonly SketchItem[], p: Pt, exclude?: string): SketchItem | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const s = items[i];
    if (!hasBox(s.kind) || s.id === exclude) continue;
    const slack = 16;
    if (p.x >= s.x - slack && p.x <= s.x + (s.w ?? 0) + slack && p.y >= s.y - slack && p.y <= s.y + (s.h ?? 0) + slack) return s;
  }
  return null;
}
/** A wire's free copy: the same drawn shape, unattached. */
function freeWire(s: SketchItem, items: readonly SketchItem[], dx = 0): Omit<SketchItem, 'id'> {
  const g = connectorGeometry(s, items);
  const { id: _old, ...rest } = s;
  const copy: Omit<SketchItem, 'id'> = { ...rest, x: Math.round(g.p0.x) + dx, y: Math.round(g.p0.y) + dx,
    points: [0, 0, Math.round(g.p1.x - g.p0.x), Math.round(g.p1.y - g.p0.y)] };
  delete copy.from; delete copy.to; delete copy.fromSide; delete copy.toSide; delete copy.bend;
  if (s.via) copy.via = s.via.map(v => v + dx);
  return copy;
}
export function duplicateSketchItem(items: SketchItem[], id: string): { items: SketchItem[]; id: string | null } {
  const s = items.find(x => x.id === id);
  if (!s) return { items, id: null };
  // A copy of an attached wire is a free wire in the same place, a little to the side.
  if (isConnector(s.kind) && (s.from || s.to)) return addSketchItem(items, freeWire(s, items, 24));
  const { id: _old, ...rest } = s;
  return addSketchItem(items, { ...rest, x: s.x + 24, y: s.y + 24, ...(s.via ? { via: s.via.map(v => v + 24) } : {}) });
}
/** Front = drawn last (on top of other drawings). Blocks always stay above drawings. */
export function reorderSketchItem(items: SketchItem[], id: string, where: 'front' | 'back'): SketchItem[] {
  const s = items.find(x => x.id === id);
  if (!s) return items;
  const rest = items.filter(x => x.id !== id);
  return where === 'front' ? [...rest, s] : [s, ...rest];
}
