import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LogLine, LogTable } from '../runtime/program';

type Block = { kind: 'text'; lines: LogLine[] } | { kind: 'table'; table: LogTable } | { kind: 'image'; src: string; alt: string };

/**
 * Output of a run, in the order it was produced: lines of text, plus the tables (pandas
 * `display(df)`) and charts (matplotlib `plt.show()`) a Python run can send.
 */
@Component({
  selector: 'app-run-console',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (b of blocks(); track $index) {
      @switch (b.kind) {
        @case ('text') {
          <pre class="ex-console">@for (l of b.lines; track $index) {<span [class]="'ex-log ex-log--' + l.level">{{ l.text }}</span>
}</pre>
        }
        @case ('table') {
          <div class="rc-table">
            <p class="rc-meta">
              {{ b.table.rowCount }} {{ b.table.rowCount === 1 ? 'row' : 'rows' }} × {{ b.table.columns.length - (b.table.index ? 1 : 0) }} {{ b.table.columns.length - (b.table.index ? 1 : 0) === 1 ? 'column' : 'columns' }}
              @if (b.table.rowCount > b.table.rows.length) { · showing the first {{ b.table.rows.length }} }
            </p>
            <div class="rc-scroll" tabindex="0" [attr.aria-label]="'Table with ' + b.table.rowCount + ' rows'">
              <table>
                <thead><tr>@for (c of b.table.columns; track $index) { <th scope="col">{{ c }}</th> }</tr></thead>
                <tbody>
                  @for (r of b.table.rows; track $index) {
                    <tr>
                      @for (v of r; track $index; let first = $first) {
                        @if (first && b.table.index) { <th scope="row">{{ v }}</th> }
                        @else { <td [class.is-null]="v === null">{{ v ?? b.table.nullText }}</td> }
                      }
                    </tr>
                  }
                  @if (!b.table.rows.length) { <tr><td class="rc-none" [attr.colspan]="b.table.columns.length">No rows</td></tr> }
                </tbody>
              </table>
            </div>
          </div>
        }
        @case ('image') {
          <figure class="rc-chart"><img [src]="b.src" [alt]="b.alt" /></figure>
        }
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .ex-console {
      margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .8125rem; line-height: 1.55;
      white-space: pre-wrap; word-break: break-word;
    }
    .ex-log { display: block; padding: .1rem 0; color: var(--ink-2); }
    .ex-log--info { color: var(--muted); }
    .ex-log--warn { color: var(--warning); background: #fdf8ee; }
    .ex-log--error { color: var(--danger); background: #fdf3f3; }
    .rc-table, .rc-chart { margin: .5rem 0 .75rem; }
    .rc-table .rc-meta { display: block; }
    .rc-meta { margin: 0 0 .35rem; font-size: var(--fs-xs); color: var(--muted); }
    .rc-scroll { display: inline-block; vertical-align: top; max-width: 100%; overflow: auto; max-height: 340px; border: 1px solid var(--line); border-radius: var(--radius-sm); }
    .rc-scroll:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    table { border-collapse: collapse; width: max-content; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .8125rem; }
    th, td { padding: .35rem .7rem; text-align: right; border-bottom: 1px solid var(--line); white-space: pre; vertical-align: top; }
    thead th { position: sticky; top: 0; background: var(--surface); font-weight: 600; color: var(--ink); border-bottom-color: var(--line-2); }
    tbody th { font-weight: 600; color: var(--muted); text-align: left; }
    tbody tr:last-child > * { border-bottom: none; }
    td { color: var(--ink-2); }
    td.is-null { color: var(--muted); font-style: italic; }
    .rc-none { color: var(--muted); font-family: var(--font-sans); text-align: left; }
    .rc-chart { display: inline-block; max-width: 100%; padding: .5rem; background: #fff; border: 1px solid var(--line); border-radius: var(--radius-sm); }
    .rc-chart img { display: block; max-width: 100%; height: auto; }
  `],
})
export class RunConsoleComponent {
  readonly logs = input<LogLine[]>([]);

  readonly blocks = computed<Block[]>(() => {
    const out: Block[] = [];
    for (const l of this.logs()) {
      if (l.table) out.push({ kind: 'table', table: l.table });
      else if (l.image) out.push({ kind: 'image', src: l.image, alt: l.alt || 'Chart drawn by your code' });
      else {
        const last = out[out.length - 1];
        if (last?.kind === 'text') last.lines.push(l);
        else out.push({ kind: 'text', lines: [l] });
      }
    }
    return out;
  });
}
