import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CodeLocation, parseRunError } from '../runtime/run-error';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

/**
 * The error a run stopped with, as a card: the error type and message first, then where it happened
 * (a link that moves the editor to that line) with the code there, a plain explanation of the
 * error, and the full traceback behind a toggle.
 */
@Component({
  selector: 'app-run-error',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let e = parsed();
    <section class="re" role="alert">
      <header class="re__head">
        <app-icon name="circle-x" [size]="16" class="re__icon" />
        <h3 class="re__type">{{ e.type || (language() === 'PostgreSQL' ? 'The query failed' : 'Your code stopped') }}</h3>
        @if (e.where; as w) {
          @if (canGo(w)) {
            <button type="button" class="re__where" (click)="goTo.emit(w)" [attr.aria-label]="'Go to ' + w.file + ', line ' + w.line + ' in the editor'">
              {{ w.file }}, line {{ w.line }}
            </button>
          } @else {
            <span class="re__where re__where--static">{{ w.file }}, line {{ w.line }}</span>
          }
        }
      </header>
      <div class="re__body">
        @if (e.message) { <p class="re__msg" [class.re__msg--plain]="!e.type">{{ e.message }}</p> }
        @if (e.code && e.where) {
          <pre class="re__code"><span class="re__ln" aria-hidden="true">{{ e.where.line }}</span>{{ e.code }}</pre>
        }
        @if (e.explain) { <p class="re__explain">{{ e.explain }}</p> }
        @if (e.trace) {
          <details class="re__trace">
            <summary><app-icon name="chevron-right" [size]="14" class="re__chev" />Full traceback</summary>
            <pre>{{ e.trace }}</pre>
          </details>
        }
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; margin-top: .6rem; }
    .re { background: #fff; border: 1px solid #f1c7c7; border-radius: 10px; overflow: hidden; }
    .re__head {
      display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .55rem; padding: .55rem .85rem;
      background: #fdf3f3; border-bottom: 1px solid #f6dada;
    }
    .re__icon { color: #c62828; display: inline-flex; }
    .re__type { margin: 0; font-size: var(--fs-md); font-weight: 600; color: #991b1b; line-height: 1.4; }
    .re__where {
      margin-left: auto; padding: .15rem .55rem; border: 1px solid #f1c7c7; border-radius: 6px; background: #fff;
      font: inherit; font-size: var(--fs-sm); font-weight: 500; color: #991b1b; cursor: pointer;
      font-variant-numeric: tabular-nums;
      &:hover { border-color: #e29a9a; text-decoration: underline; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }
    .re__where--static, .re__where--static:hover { cursor: default; border-color: #f1c7c7; text-decoration: none; }
    .re__body { padding: .7rem .85rem .8rem; }
    .re__msg {
      margin: 0; color: var(--ink); white-space: pre-wrap; word-break: break-word;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .8125rem; line-height: 1.55;
    }
    .re__msg--plain { font-family: inherit; font-size: var(--fs-md); }
    .re__code {
      margin: .6rem 0 0; padding: .45rem .7rem; border-radius: 6px; background: var(--surface); border: 1px solid var(--line);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .8125rem; line-height: 1.5;
      color: var(--ink); white-space: pre-wrap; word-break: break-word;
    }
    .re__ln { display: inline-block; min-width: 2ch; margin-right: .85rem; color: var(--muted); text-align: right; user-select: none; }
    .re__explain { margin: .6rem 0 0; font-size: var(--fs-sm); line-height: 1.55; color: var(--body); }
    .re__trace {
      margin-top: .6rem;
      summary {
        display: inline-flex; align-items: center; gap: .25rem; list-style: none; cursor: pointer; font-size: var(--fs-sm); font-weight: 500; color: var(--ink-2);
        &:hover { color: var(--ink); text-decoration: underline; }
        &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; border-radius: 2px; }
      }
      summary::-webkit-details-marker { display: none; }
      .re__chev { display: inline-flex; transition: transform .15s ease; }
      &[open] .re__chev { transform: rotate(90deg); }
      pre {
        margin: .45rem 0 0; padding: .55rem .7rem; border-radius: 6px; background: var(--surface); border: 1px solid var(--line);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .78rem; line-height: 1.5;
        color: var(--ink-2); white-space: pre-wrap; word-break: break-word; max-height: 260px; overflow: auto;
      }
    }
  `],
})
export class RunErrorComponent {
  readonly text = input.required<string>();
  /** Name of the language, used in the explanation of syntax errors. */
  readonly language = input('your code');
  /** Files in the editor: locations in these can be opened. */
  readonly files = input<readonly string[]>([]);
  readonly goTo = output<CodeLocation>();

  readonly parsed = computed(() => parseRunError(this.text(), this.language(), this.files()));

  canGo(w: CodeLocation): boolean { return this.files().includes(w.file); }
}
