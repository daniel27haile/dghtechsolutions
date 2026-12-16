import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LogLine, LogTable } from '../runtime/program';
import { countLabel, guessNumeric, toTsv } from '../runtime/result-table';
import { CodeLocation, LOCATION_LINE } from '../runtime/run-error';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

type TableBlock = { kind: 'table'; id: number; table: LogTable; numeric: boolean[]; label: string; size: string; foot: string };
/** A line of a warning or error, split off a location at its start ("main.ts:3:7 message") when it has one. */
type NoteLine = { text: string; loc?: CodeLocation & { label: string } };
/** Consecutive lines of one level: plain output, or a warning or error note. */
type Run = { level: 'log' | 'info'; lines: LogLine[] } | { level: 'warn' | 'error'; lines: NoteLine[] };
type Block = { kind: 'text'; runs: Run[] } | TableBlock | { kind: 'image'; id: number; src: string; alt: string; title: string };

/**
 * Output of a run, in the order it was produced: lines of text, plus the tables (pandas
 * `display(df)` or `print(df)`), NumPy array grids and charts (matplotlib `plt.show()`) a Python run can send.
 * Tables and charts are cards: a header saying what they are, then the table or the picture.
 */
@Component({
  selector: 'app-run-console',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (b of blocks(); track $index) {
      @switch (b.kind) {
        @case ('text') {
          <div class="ex-console">
            @for (run of b.runs; track $index) {
              @if (run.level === 'warn' || run.level === 'error') {
                <div class="rc-note" [class]="'rc-note rc-note--' + run.level" [attr.role]="run.level === 'error' ? 'alert' : null">
                  <app-icon [name]="run.level === 'error' ? 'circle-x' : 'triangle-alert'" [size]="14" class="rc-note__icon" />
                  <span class="sr-only">{{ run.level === 'error' ? 'Error:' : 'Warning:' }}</span>
                  <div class="rc-note__text">
                    @for (l of run.lines; track $index) {
                      <span class="ex-log" [class]="'ex-log ex-log--' + run.level">@if (l.loc; as loc) {@if (files().includes(loc.file)) {<button type="button" class="rc-loc" (click)="goTo.emit(loc)" [attr.aria-label]="'Go to ' + loc.file + ', line ' + loc.line + ' in the editor'">{{ loc.label }}</button>} @else {<span class="rc-loc rc-loc--static">{{ loc.label }}</span>} }{{ l.text }}</span>
                    }
                  </div>
                </div>
              } @else {
                @for (l of run.lines; track $index) {<span [class]="'ex-log ex-log--' + run.level">{{ l.text }}</span>}
              }
            }
          </div>
        }
        @case ('table') {
          <section class="rc-card rc-table" [attr.aria-label]="b.label + ', ' + b.size">
            <header class="rc-head">
              <p class="rc-meta">
                @if (b.table.kind) { <strong>{{ b.table.kind }}</strong><span class="rc-sep" aria-hidden="true">·</span> }{{ b.size }}
              </p>
              @if (b.table.rows.length) {
                <button type="button" class="rc-btn" (click)="copy(b)" [attr.aria-label]="'Copy the ' + b.label + ' as a table'">
                  @if (copied() === b.id) { <app-icon name="check" [size]="13" [stroke]="2.5" /> Copied } @else { <app-icon name="copy" [size]="13" /> Copy }
                </button>
              }
            </header>
            <div class="rc-scroll" tabindex="0" [attr.aria-label]="b.label + ' with ' + b.size + '. Scroll to see more.'">
              <table>
                <thead>
                  <tr>
                    @for (c of b.table.columns; track $index; let first = $first) {
                      @if (first && b.table.index) {
                        <th scope="col" class="rc-idx">@if (c) { {{ c }} } @else { <span class="sr-only">Index</span> }</th>
                      } @else {
                        <th scope="col" [class.is-num]="b.numeric[$index]" [class.rc-pos]="b.table.headerIsIndex">{{ c }}</th>
                      }
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (r of b.table.rows; track $index) {
                    <tr>
                      @for (v of r; track $index; let first = $first) {
                        @if (first && b.table.index) {
                          <th scope="row" class="rc-idx">{{ v }}</th>
                        } @else if (v === null) {
                          <td class="is-null" [class.is-num]="b.numeric[$index]"><span class="rc-null">{{ b.table.nullText }}</span></td>
                        } @else {
                          <td [class.is-num]="b.numeric[$index]" [attr.title]="v.length > 40 ? v : null">{{ v }}</td>
                        }
                      }
                    </tr>
                  }
                  @if (!b.table.rows.length) { <tr><td class="rc-none" [attr.colspan]="b.table.columns.length || 1">The table has no rows.</td></tr> }
                </tbody>
              </table>
            </div>
            @if (b.foot) { <p class="rc-foot">{{ b.foot }}</p> }
          </section>
        }
        @case ('image') {
          <figure class="rc-card rc-chart">
            <figcaption class="rc-head">
              <p class="rc-meta"><strong>{{ b.title }}</strong></p>
              <a class="rc-btn" [href]="b.src" [attr.download]="'chart-' + b.id + '.png'" [attr.aria-label]="'Download ' + b.title + ' as a PNG image'">
                <app-icon name="download" [size]="13" /> Download
              </a>
            </figcaption>
            <div class="rc-chart__body"><img [src]="b.src" [alt]="b.alt" /></div>
          </figure>
        }
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .ex-console {
      margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .8125rem; line-height: 1.6;
      white-space: pre-wrap; word-break: break-word; color: var(--ink);
    }
    .ex-log { display: block; padding: .05rem 0; }
    .ex-log--info { color: var(--muted); }

    /* Warnings and errors the code logs: a tinted note with an icon; a run of them shares one note. */
    .rc-note {
      display: flex; gap: .55rem; align-items: flex-start; margin: .35rem 0; padding: .4rem .7rem;
      border: 1px solid; border-radius: 8px;
    }
    .rc-note--warn { background: #fffaeb; border-color: #f5e1a4; color: #8a4b08; }
    .rc-note--error { background: #fdf3f3; border-color: #f1c7c7; color: #991b1b; }
    .rc-note__icon { display: inline-flex; flex-shrink: 0; margin-top: .2rem; }
    .rc-note--warn .rc-note__icon { color: #b45309; }
    .rc-note--error .rc-note__icon { color: #c62828; }
    .rc-note__text { min-width: 0; flex: 1; }
    .rc-loc {
      margin-right: .5rem; padding: 0 .3rem; border: 1px solid currentColor; border-radius: 4px; background: #fff;
      font: inherit; font-size: .75rem; color: inherit; cursor: pointer; opacity: .9;
      &:hover { opacity: 1; text-decoration: underline; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }
    .rc-loc--static, .rc-loc--static:hover { cursor: default; text-decoration: none; }

    /* Tables and charts: cards as wide as their content, up to the width of the panel. */
    .rc-card {
      display: flex; flex-direction: column; width: fit-content; min-width: min(100%, 18rem); max-width: 100%;
      margin: .6rem 0 .9rem; background: #fff; border: 1px solid var(--line-2); border-radius: 10px; overflow: hidden;
      box-shadow: 0 1px 2px rgba(15, 23, 42, .04);
    }
    .rc-head {
      display: flex; align-items: center; justify-content: space-between; gap: .75rem; min-height: 40px;
      padding: .3rem .4rem .3rem .85rem; background: var(--surface); border-bottom: 1px solid var(--line);
    }
    .rc-meta {
      margin: 0; min-width: 0; font-family: var(--font-sans, inherit); font-size: var(--fs-sm); color: var(--muted);
      font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      strong { color: var(--ink); font-weight: 600; }
    }
    .rc-sep { margin: 0 .4rem; color: var(--line-2); }
    .rc-btn {
      display: inline-flex; align-items: center; gap: .3rem; flex-shrink: 0; min-height: 30px; padding: 0 .65rem;
      border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--ink-2);
      font: inherit; font-size: var(--fs-sm); font-weight: 500; text-decoration: none; cursor: pointer;
      &:hover { background: #fff; border-color: var(--line-2); color: var(--ink); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }

    .rc-scroll {
      overflow: auto; max-height: 360px;
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    }
    table { border-collapse: separate; border-spacing: 0; width: max-content; min-width: 100%; font-size: .8125rem; line-height: 1.45; }
    th, td { padding: .45rem .9rem; text-align: left; white-space: pre; border-bottom: 1px solid var(--line); }
    thead th { position: sticky; top: 0; z-index: 1; background: #fff; color: var(--ink); font-weight: 600; border-bottom-color: var(--line-2); }
    td { color: var(--ink-2); max-width: 22rem; overflow: hidden; text-overflow: ellipsis; }
    tbody tr:nth-child(even) > * { background: #fafbfd; }
    tbody tr:hover > * { background: #f1f6ff; }
    tbody tr:last-child > * { border-bottom: none; }
    .is-num { text-align: right; font-variant-numeric: tabular-nums; }
    td.is-num:not(.is-null) { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .78rem; color: var(--ink); }
    .rc-idx {
      color: var(--muted); font-weight: 500; border-right: 1px solid var(--line);
      font-variant-numeric: tabular-nums;
    }
    thead .rc-idx { color: var(--muted); font-weight: 500; }
    /* NumPy arrays: the header and index are positions, so they stay quiet next to the values. */
    thead th.rc-pos { color: var(--muted); font-weight: 500; font-size: .72rem; font-variant-numeric: tabular-nums; }
    .rc-null {
      display: inline-block; padding: 0 .35rem; border-radius: 4px; background: #eef1f5; color: var(--muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .68rem; line-height: 1.6;
    }
    .rc-none { padding: 1.25rem; text-align: center; color: var(--muted); white-space: normal; }
    .rc-foot {
      margin: 0; padding: .45rem .85rem; border-top: 1px solid var(--line); background: var(--surface);
      font-size: var(--fs-sm); color: var(--muted);
    }

    .rc-chart { margin-left: 0; margin-right: 0; }
    .rc-chart__body { padding: .75rem; background: #fff; }
    .rc-chart img { display: block; max-width: 100%; height: auto; margin: 0 auto; }
  `],
})
export class RunConsoleComponent {
  readonly logs = input<LogLine[]>([]);
  /** Files in the editor: locations in these can be opened. */
  readonly files = input<readonly string[]>([]);
  /** Asks the page to move the editor to a file and line. */
  readonly goTo = output<CodeLocation>();
  /** Id of the table just copied, for the "Copied" confirmation. */
  readonly copied = signal<number | null>(null);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  readonly blocks = computed<Block[]>(() => {
    const out: Block[] = [];
    let id = 0;
    for (const l of this.logs()) {
      if (l.table) out.push(tableBlock(++id, l.table));
      else if (l.image) {
        const alt = l.alt || 'Chart drawn by your code';
        out.push({ kind: 'image', id: ++id, src: l.image, alt, title: alt.startsWith('Chart: ') ? alt.slice(7) : 'Chart' });
      } else {
        let last = out[out.length - 1];
        if (last?.kind !== 'text') out.push(last = { kind: 'text', runs: [] });
        addLine(last.runs, l);
      }
    }
    return out;
  });

  copy(b: TableBlock): void {
    const t = b.table;
    /* An array copies as its values alone: the positions are not data. */
    const text = t.headerIsIndex
      ? toTsv([], t.rows.map(r => (t.index ? r.slice(1) : r))).replace(/^\n/, '')
      : toTsv(t.columns, t.rows);
    navigator.clipboard?.writeText(text).then(() => {
      this.copied.set(b.id);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(null), 1600);
    }).catch(() => { /* clipboard blocked: nothing to confirm */ });
  }
}

function addLine(runs: Run[], l: LogLine): void {
  const last = runs[runs.length - 1];
  if (l.level === 'warn' || l.level === 'error') {
    const lines = l.text.split('\n').map(noteLine);
    if (last?.level === l.level) (last.lines as NoteLine[]).push(...lines);
    else runs.push({ level: l.level, lines });
  } else if (last?.level === l.level) (last.lines as LogLine[]).push(l);
  else runs.push({ level: l.level, lines: [l] });
}

function noteLine(text: string): NoteLine {
  const m = LOCATION_LINE.exec(text);
  if (!m) return { text };
  const [, file, line, column, rest] = m;
  return { text: rest, loc: { file, line: +line, column: column ? +column : undefined, label: `${file}:${line}${column ? ':' + column : ''}` } };
}

function tableBlock(id: number, t: LogTable): TableBlock {
  const numeric = (t.numeric ?? guessNumeric(t.columns, t.rows)).slice();
  if (t.index) numeric[0] = false;
  const cols = t.columns.length - (t.index ? 1 : 0);
  const shown = t.rows.length;
  let size: string;
  let foot = '';
  if (t.kind === 'ndarray' && t.shape) {
    const [n, m] = t.shape;
    size = (t.shape.length === 1 ? countLabel(n, 'value') : `${n.toLocaleString('en-US')} × ${m.toLocaleString('en-US')}`) + (t.dtype ? ` · ${t.dtype}` : '');
    const parts: string[] = [];
    if (t.shape.length === 1 && n > cols) parts.push(`the first ${cols} of ${countLabel(n, 'value')}`);
    if (t.shape.length === 2 && n > shown) parts.push(`the first ${shown} of ${countLabel(n, 'row')}`);
    if (t.shape.length === 2 && m > cols) parts.push(`the first ${cols} of ${countLabel(m, 'column')}`);
    if (parts.length) foot = `Showing ${parts.join(' and ')}. Slice the array, like arr[:10], to see other parts.`;
  } else {
    size = t.kind === 'Series'
      ? countLabel(t.rowCount, 'value') + (t.dtype ? ` · ${t.dtype}` : '')
      : `${countLabel(t.rowCount, 'row')} · ${countLabel(cols, 'column')}`;
    if (t.rowCount > shown) foot = `Showing the first ${shown} of ${t.rowCount.toLocaleString('en-US')} rows. Use .head(), .tail() or a filter to see other rows.`;
  }
  return { kind: 'table', id, table: t, numeric, label: t.kind === 'ndarray' ? 'Array' : t.kind ?? 'Table', size, foot };
}
