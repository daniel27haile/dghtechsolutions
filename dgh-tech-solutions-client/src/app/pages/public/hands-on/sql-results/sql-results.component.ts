import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SqlOutput, SqlStatement } from '../runtime/runners';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
type Block =
  | { kind: 'table'; s: SqlStatement; index: number }
  | { kind: 'done'; statements: number; affected: number };

/**
 * Results of a SQL run: a table for each statement that returns rows; statements that
 * don't (CREATE, INSERT, UPDATE…) are grouped into one line with the rows affected.
 */
@Component({
  selector: 'app-sql-results',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (b of blocks(); track $index) {
      @if (b.kind === 'table') {
        <div class="sqlr">
          <p class="sqlr__meta">
            @if (tableCount() > 1) { Result {{ b.index }} · }
            {{ b.s.rowCount }} {{ b.s.rowCount === 1 ? 'row' : 'rows' }}
            @if (b.s.rowCount > b.s.rows.length) { · showing the first {{ b.s.rows.length }} }
          </p>
          <div class="sqlr__scroll" tabindex="0" [attr.aria-label]="'Query result with ' + b.s.rowCount + ' rows'">
            <table>
              <thead><tr>@for (c of b.s.columns; track $index) { <th scope="col">{{ c }}</th> }</tr></thead>
              <tbody>
                @for (r of b.s.rows; track $index) {
                  <tr>@for (v of r; track $index) { <td [class.is-null]="v === null">{{ v ?? 'NULL' }}</td> }</tr>
                }
                @if (!b.s.rows.length) { <tr><td class="sqlr__none" [attr.colspan]="b.s.columns.length">No rows</td></tr> }
              </tbody>
            </table>
          </div>
        </div>
      } @else {
        <p class="sqlr__done">
          <app-icon name="check" [size]="14" [stroke]="2.5" />
          {{ b.statements === 1 ? '1 statement ran' : b.statements + ' statements ran' }}@if (b.affected) { · {{ b.affected }} {{ b.affected === 1 ? 'row' : 'rows' }} affected }
        </p>
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .sqlr { margin-bottom: 1rem; }
    .sqlr__meta { margin: 0 0 .35rem; font-size: var(--fs-xs); color: var(--muted); }
    .sqlr__scroll {
      overflow: auto; max-height: 340px; border: 1px solid var(--line); border-radius: var(--radius-sm);
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }
    table { border-collapse: collapse; width: max-content; min-width: 100%; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .8125rem; }
    th, td { padding: .35rem .7rem; text-align: left; border-bottom: 1px solid var(--line); white-space: pre; vertical-align: top; }
    th { position: sticky; top: 0; background: var(--surface); font-weight: 600; color: var(--ink); border-bottom-color: var(--line-2); }
    tbody tr:last-child td { border-bottom: none; }
    td { color: var(--ink-2); }
    td.is-null { color: var(--muted); font-style: italic; }
    .sqlr__none { color: var(--muted); font-family: var(--font-sans); }
    .sqlr__done { margin: 0 0 .75rem; font-size: var(--fs-md); color: var(--body); span { color: var(--success); font-weight: 700; margin-right: .2rem; } }
  `],
})
export class SqlResultsComponent {
  readonly output = input<SqlOutput | null>(null);

  readonly blocks = computed<Block[]>(() => {
    const out: Block[] = [];
    let n = 0;
    for (const s of this.output()?.statements ?? []) {
      if (s.columns.length) { out.push({ kind: 'table', s, index: ++n }); continue; }
      const last = out[out.length - 1];
      if (last?.kind === 'done') { last.statements++; last.affected += s.affectedRows; }
      else out.push({ kind: 'done', statements: 1, affected: s.affectedRows });
    }
    return out;
  });
  readonly tableCount = computed(() => this.blocks().filter(b => b.kind === 'table').length);
}
