import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { SqlOutput, SqlStatement } from '../runtime/runners';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

type TableBlock = { kind: 'table'; s: SqlStatement; index: number; numeric: boolean[] };
type Block = TableBlock | { kind: 'done'; statements: number; affected: number };

const NUMBER = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;

/**
 * Results of a SQL run: a card with a table for each statement that returns rows; statements
 * that don't (CREATE, INSERT, UPDATE…) are grouped into one line with the rows affected.
 * Number columns are right-aligned so digits line up; NULL is shown as a marker, not as text;
 * "Copy" puts the table on the clipboard as tab-separated text, which pastes into a spreadsheet.
 */
@Component({
  selector: 'app-sql-results',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (b of blocks(); track $index) {
      @if (b.kind === 'table') {
        <section class="sqlr" [attr.aria-label]="(tableCount() > 1 ? 'Result ' + b.index + ', ' : 'Result, ') + rowsLabel(b.s.rowCount)">
          <header class="sqlr__head">
            <p class="sqlr__meta">
              @if (tableCount() > 1) { <strong>Result {{ b.index }}</strong><span class="sqlr__sep" aria-hidden="true">·</span> }
              {{ rowsLabel(b.s.rowCount) }}<span class="sqlr__sep" aria-hidden="true">·</span>{{ b.s.columns.length }} {{ b.s.columns.length === 1 ? 'column' : 'columns' }}
            </p>
            @if (b.s.rows.length) {
              <button type="button" class="sqlr__copy" (click)="copy(b)" [attr.aria-label]="'Copy result ' + b.index + ' as a table'">
                @if (copied() === b.index) { <app-icon name="check" [size]="13" [stroke]="2.5" /> Copied } @else { <app-icon name="copy" [size]="13" /> Copy }
              </button>
            }
          </header>
          <div class="sqlr__scroll" tabindex="0" [attr.aria-label]="'Query result with ' + rowsLabel(b.s.rowCount) + '. Scroll to see more.'">
            <table>
              <thead>
                <tr>
                  <th class="sqlr__n" scope="col"><span class="sr-only">Row</span></th>
                  @for (c of b.s.columns; track $index) { <th scope="col" [class.is-num]="b.numeric[$index]">{{ c }}</th> }
                </tr>
              </thead>
              <tbody>
                @for (r of b.s.rows; track $index; let i = $index) {
                  <tr>
                    <td class="sqlr__n">{{ i + 1 }}</td>
                    @for (v of r; track $index) {
                      @if (v === null) {
                        <td class="is-null" [class.is-num]="b.numeric[$index]"><span class="sqlr__null">NULL</span></td>
                      } @else {
                        <td [class.is-num]="b.numeric[$index]" [attr.title]="v.length > 40 ? v : null">{{ v }}</td>
                      }
                    }
                  </tr>
                }
                @if (!b.s.rows.length) { <tr><td class="sqlr__none" [attr.colspan]="b.s.columns.length + 1">The query ran and returned no rows.</td></tr> }
              </tbody>
            </table>
          </div>
          @if (b.s.rowCount > b.s.rows.length) {
            <p class="sqlr__foot">Showing the first {{ b.s.rows.length }} of {{ b.s.rowCount }} rows. Add a WHERE or LIMIT to narrow it down.</p>
          }
        </section>
      } @else {
        <p class="sqlr__done">
          <span class="sqlr__ok" aria-hidden="true"><app-icon name="check" [size]="12" [stroke]="3" /></span>
          {{ b.statements === 1 ? '1 statement ran' : b.statements + ' statements ran' }}@if (b.affected) {<span class="sqlr__sep" aria-hidden="true">·</span>{{ b.affected }} {{ b.affected === 1 ? 'row' : 'rows' }} affected }
        </p>
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

    .sqlr {
      margin-bottom: .9rem; background: #fff; border: 1px solid var(--line-2); border-radius: 10px; overflow: hidden;
      box-shadow: 0 1px 2px rgba(15, 23, 42, .04);
    }
    .sqlr__head {
      display: flex; align-items: center; justify-content: space-between; gap: .75rem; min-height: 40px;
      padding: .3rem .4rem .3rem .85rem; background: var(--surface); border-bottom: 1px solid var(--line);
    }
    .sqlr__meta { margin: 0; font-size: var(--fs-sm); color: var(--muted); font-variant-numeric: tabular-nums; strong { color: var(--ink); font-weight: 600; } }
    .sqlr__sep { margin: 0 .4rem; color: var(--line-2); }
    .sqlr__copy {
      display: inline-flex; align-items: center; gap: .3rem; min-height: 30px; padding: 0 .65rem; border: 1px solid transparent; border-radius: 6px;
      background: transparent; color: var(--ink-2); font: inherit; font-size: var(--fs-sm); font-weight: 500; cursor: pointer;
      &:hover { background: #fff; border-color: var(--line-2); color: var(--ink); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }

    .sqlr__scroll {
      overflow: auto; max-height: 360px;
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    }
    table { border-collapse: separate; border-spacing: 0; width: max-content; min-width: 100%; font-size: .8125rem; line-height: 1.45; }
    th, td { padding: .5rem .9rem; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--line); }
    th {
      position: sticky; top: 0; z-index: 1; background: #fff; color: var(--ink); font-weight: 600;
      border-bottom: 1px solid var(--line-2);
    }
    td { color: var(--ink-2); max-width: 22rem; overflow: hidden; text-overflow: ellipsis; }
    tbody tr:nth-child(even) td { background: #fafbfd; }
    tbody tr:hover td { background: #f1f6ff; }
    tbody tr:last-child td { border-bottom: none; }
    .is-num { text-align: right; font-variant-numeric: tabular-nums; }
    td.is-num:not(.is-null) { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .78rem; color: var(--ink); }

    .sqlr__n {
      width: 1%; padding-left: .7rem; padding-right: .55rem; text-align: right; color: var(--muted); font-size: .72rem;
      font-variant-numeric: tabular-nums; user-select: none; border-right: 1px solid var(--line);
    }
    .sqlr__null {
      display: inline-block; padding: 0 .35rem; border-radius: 4px; background: #eef1f5; color: var(--muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .68rem; line-height: 1.6;
    }
    .sqlr__none { padding: 1.25rem; text-align: center; color: var(--muted); white-space: normal; }
    .sqlr__foot { margin: 0; padding: .45rem .85rem; border-top: 1px solid var(--line); background: var(--surface); font-size: var(--fs-sm); color: var(--muted); }

    .sqlr__done {
      display: flex; align-items: center; gap: .5rem; margin: 0 0 .75rem; padding: .5rem .75rem;
      border: 1px solid #cdebd9; border-radius: 8px; background: #f3fbf6; color: #14532d; font-size: var(--fs-sm);
      .sqlr__sep { color: #9fd3b5; }
    }
    .sqlr__ok { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; background: #16a34a; color: #fff; flex-shrink: 0; }
  `],
})
export class SqlResultsComponent {
  readonly output = input<SqlOutput | null>(null);
  /** Index of the result just copied, for the "Copied" confirmation. */
  readonly copied = signal<number | null>(null);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  readonly blocks = computed<Block[]>(() => {
    const out: Block[] = [];
    let n = 0;
    for (const s of this.output()?.statements ?? []) {
      if (s.columns.length) { out.push({ kind: 'table', s, index: ++n, numeric: s.numeric ?? guessNumeric(s) }); continue; }
      const last = out[out.length - 1];
      if (last?.kind === 'done') { last.statements++; last.affected += s.affectedRows; }
      else out.push({ kind: 'done', statements: 1, affected: s.affectedRows });
    }
    return out;
  });
  readonly tableCount = computed(() => this.blocks().filter(b => b.kind === 'table').length);

  rowsLabel(n: number): string { return `${n.toLocaleString('en-US')} ${n === 1 ? 'row' : 'rows'}`; }

  /** Tab-separated, so it pastes into a spreadsheet as columns. NULL becomes an empty cell. */
  copy(b: TableBlock): void {
    const clean = (v: string | null) => (v ?? '').replace(/[\t\n\r]+/g, ' ');
    const text = [b.s.columns.map(clean), ...b.s.rows.map(r => r.map(clean))].map(r => r.join('\t')).join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      this.copied.set(b.index);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(null), 1600);
    }).catch(() => { /* clipboard blocked: nothing to confirm */ });
  }
}

/** Without column types: a column is numeric when every non-NULL value shown is a number (and there is one). */
function guessNumeric(s: SqlStatement): boolean[] {
  return s.columns.map((_, i) => {
    let seen = false;
    for (const r of s.rows) {
      const v = r[i];
      if (v === null) continue;
      if (!NUMBER.test(v)) return false;
      seen = true;
    }
    return seen;
  });
}
