/**
 * Building blocks for the diagrams in figures*.ts. Everything is plain HTML (div / span / table /
 * code) styled by figures.scss and figures-code.scss, so it survives Angular's [innerHTML] sanitizer.
 * Helpers escape the text they are given; pass trusted HTML (from other helpers) through `html`
 * parameters only.
 */

export interface Figure {
  /** What the drawing shows, for screen readers. */
  label: string;
  /** Visible caption: plain text with `code` and **bold**. */
  caption: string;
  html: string;
}

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Text with `code`, **bold**, and ✓ / ✕ coloured as pass / fail. */
export const inline = (s: string) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/✓/g, '<span class="fg-ok">✓</span>').replace(/✕/g, '<span class="fg-no">✕</span>');

export const ok = '<span class="fg-ok">✓</span>';
export const no = '<span class="fg-no">✕</span>';

/** Colour families used across the code diagrams. */
export type Tone = '' | 'blue' | 'amber' | 'green' | 'pink' | 'grey' | 'red' | 'navy';
const t = (base: string, tone: Tone) => (tone ? `${base} ${base}--${tone}` : base);

/** A small monospace pill: a value, a type, a variable name. */
export const chip = (text: string, tone: Tone = '') => `<span class="${t('fx-chip', tone)}">${esc(text)}</span>`;

/** A labelled box: a bold title and an optional smaller line under it. */
export const box = (title: string, sub = '', tone: Tone = 'blue', extra = '') =>
  `<span class="${t('fx-box', tone)}${extra ? ' ' + extra : ''}"><b>${inline(title)}</b>${sub ? `<small>${inline(sub)}</small>` : ''}</span>`;

/** An arrow, optionally with a short label (e.g. "resolve →"). */
export const arr = (label = '→') => `<span class="fx-arr">${inline(label)}</span>`;

/** A small code listing, one string per line. */
export const code = (lines: string[]) => `<div class="fx-code">${lines.map(l => `<span>${esc(l) || ' '}</span>`).join('')}</div>`;

export const title = (text: string) => `<span class="fx-title">${inline(text)}</span>`;
export const note = (text: string) => `<span class="fx-note">${inline(text)}</span>`;
export const panel = (inner: string, extra = '') => `<div class="fx-panel${extra ? ' ' + extra : ''}">${inner}</div>`;
export const cols = (panels: string[], extra = '') => `<div class="fx-cols${extra ? ' ' + extra : ''}">${panels.join('')}</div>`;
export const flow = (parts: string[], extra = '') => `<div class="fx-flow${extra ? ' ' + extra : ''}">${parts.join('')}</div>`;

/** A start box that splits into two outcomes, each reached through a labelled arrow. */
export const branch = (start: string, a: [string, string], b: [string, string]) =>
  `<div class="fx-branch"><div class="fx-branch__start">${start}</div>${arr(a[0])}<div>${a[1]}</div>${arr(b[0])}<div>${b[1]}</div></div>`;

/** A row of array cells. marks: index → class suffixes (hot, dim, ok, bad) and a pointer label under the cell. */
export interface CellMark { cls?: string; ptr?: string }
export const cells = (values: (string | number)[], marks: Record<number, CellMark> = {}, dimOutside?: [number, number]) =>
  `<span class="fx-cells">${values.map((v, i) => {
    const m = marks[i] ?? {};
    const dim = dimOutside && (i < dimOutside[0] || i > dimOutside[1]) ? ' is-dim' : '';
    const cls = (m.cls ?? '').split(' ').filter(Boolean).map(c => ` is-${c}`).join('');
    return `<span class="fx-cell${dim}${cls}"><span class="fx-cell__v">${esc(String(v))}</span><span class="fx-cell__p">${esc(m.ptr ?? '')}</span></span>`;
  }).join('')}</span>`;

/** Rows of "left | right" pairs (a step and what happens), stacking on phones. */
export const steps = (rows: [string, string][]) =>
  `<div class="fx-steps">${rows.map(([a, b]) => `<div class="fx-steps__row"><div class="fx-steps__a">${a}</div><div class="fx-steps__b">${b}</div></div>`).join('')}</div>`;

/** A table. Cells are text; prefix a cell with "!tone " to colour it, e.g. "!green 1". Row classes via rowCls. */
export const table = (head: string[], rows: string[][], rowCls: Record<number, string> = {}, extra = '') => {
  const cell = (tag: 'td' | 'th', c: string) => {
    const m = /^!(\w+) ([\s\S]*)$/.exec(c);
    return m ? `<${tag} class="is-${m[1]}">${inline(m[2])}</${tag}>` : `<${tag}>${inline(c)}</${tag}>`;
  };
  return `<table class="fx-tbl${extra ? ' ' + extra : ''}"><thead><tr>${head.map(h => cell('th', h)).join('')}</tr></thead><tbody>${rows
    .map((r, i) => `<tr${rowCls[i] ? ` class="${rowCls[i].split(' ').map(c => 'is-' + c).join(' ')}"` : ''}>${r.map(c => cell('td', c)).join('')}</tr>`)
    .join('')}</tbody></table>`;
};

/**
 * Timelines on a 12-column track. Each bar: start column (1-12), length in columns, text, tone,
 * and the sub-row (1-4) when bars overlap. A bar with length 0 is drawn as a dot.
 */
export interface Bar { s: number; l: number; text?: string; tone?: Tone; r?: number }
export const lanes = (rows: { label: string; bars: Bar[]; end?: string }[], axis?: string) =>
  `<div class="fx-lanes">${rows.map(row => `<div class="fx-lane"><span class="fx-lane__label">${inline(row.label)}</span><div class="fx-track">${row.bars
    .map(b => b.l === 0
      ? `<span class="fx-dot fx-s${b.s}${b.r ? ' fx-r' + b.r : ''}${b.tone ? ' fx-dot--' + b.tone : ''}"></span>`
      : `<span class="${t('fx-bar', b.tone ?? 'blue')} fx-s${b.s} fx-l${b.l}${b.r ? ' fx-r' + b.r : ''}">${esc(b.text ?? '')}</span>`)
    .join('')}</div><span class="fx-lane__end">${inline(row.end ?? '')}</span></div>`).join('')}${axis ? `<div class="fx-lane fx-lane--axis"><span></span><span class="fx-lane__axis">${inline(axis)}</span><span></span></div>` : ''}</div>`;

/** A tree: each node is a box; kids are drawn indented with connector lines. */
export interface TreeNode { html: string; kids?: TreeNode[] }
export const tree = (node: TreeNode): string =>
  `<div class="fx-tree"><div class="fx-tree__node">${node.html}</div>${node.kids?.length ? `<div class="fx-tree__kids">${node.kids.map(tree).join('')}</div>` : ''}</div>`;

/** Nested layers (middleware, decorators, event propagation): name, text on the way in, inner HTML, text on the way out. */
export interface Layer { name: string; before?: string; after?: string; tone?: Tone }
export const onion = (layers: Layer[], core: string): string => {
  const [first, ...rest] = layers;
  if (!first) return `<div class="fx-onion__core">${core}</div>`;
  return `<div class="${t('fx-onion', first.tone ?? 'blue')}"><span class="fx-onion__name">${inline(first.name)}</span>${first.before ? `<span class="fx-onion__in">${inline(first.before)}</span>` : ''}${onion(rest, core)}${first.after ? `<span class="fx-onion__out">${inline(first.after)}</span>` : ''}</div>`;
};
