import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { AskedQuestion } from '../../../../../core/models';
import { IconComponent } from '../../../../../shared/components/icon/icon.component';

/** Questions per page. */
export const PAGE_SIZE = 10;
/** From this many questions on, a search box helps find one. */
export const SEARCH_FROM = 8;

/**
 * The questions asked in an interview round, on the round card. Long lists show ten at a
 * time with previous and next buttons, or all at once. Answers stay hidden until the
 * learner opens one with its own button.
 */
@Component({
  selector: 'app-round-questions',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rq" [attr.aria-labelledby]="uid + '-h'">
      <div class="rq__head">
        <h4 class="rq__title" [id]="uid + '-h'">Questions asked</h4>
        <span class="rq__meta">
          {{ questions().length }} {{ questions().length === 1 ? 'question' : 'questions' }}@if (answered()) {, {{ answered() }} with {{ answered() === 1 ? 'an answer' : 'answers' }}}
        </span>
      </div>

      @if (questions().length >= searchFrom) {
        <label class="rq__search">
          <app-icon name="search" [size]="15" />
          <span class="sr-only">Search questions and answers</span>
          <input type="search" placeholder="Search questions" [value]="query()" (input)="setQuery($any($event.target).value)" />
        </label>
      }

      <ol class="rq__list">
        @for (row of rows(); track row.index) {
          <li class="rq__item">
            <div class="rq__q">
              <span class="rq__n">{{ row.index + 1 }}.</span>
              <span class="rq__text">{{ row.item.question }}</span>
              @if (row.item.answer) {
                <button type="button" class="rq__ans-btn" [class.is-open]="isOpen(row.index)"
                        [attr.aria-expanded]="isOpen(row.index)" [attr.aria-controls]="uid + '-a' + row.index"
                        [attr.aria-label]="(isOpen(row.index) ? 'Hide the answer to question ' : 'View the answer to question ') + (row.index + 1)"
                        (click)="toggle(row.index)">
                  {{ isOpen(row.index) ? 'Hide' : 'Answer' }}
                  <app-icon name="chevron-down" [size]="14" />
                </button>
              }
            </div>
            @if (row.item.answer && isOpen(row.index)) {
              <div class="rq__a" [id]="uid + '-a' + row.index">{{ row.item.answer }}</div>
            }
          </li>
        } @empty {
          <li class="rq__none">No question matches “{{ query() }}”.</li>
        }
      </ol>

      @if (!query() && questions().length > pageSize) {
        <div class="rq__pager">
          @if (showAll()) {
            <span class="rq__range">All {{ questions().length }} questions</span>
            <button type="button" class="rq__more" (click)="showAll.set(false)">
              Show fewer <app-icon name="chevron-up" [size]="15" />
            </button>
          } @else {
            <button type="button" class="rq__nav" [disabled]="page() === 0" (click)="go(-1)" aria-label="Previous questions">
              <app-icon name="chevron-left" [size]="18" />
            </button>
            <span class="rq__range" aria-live="polite">{{ page() * pageSize + 1 }}–{{ pageEnd() }} of {{ questions().length }}</span>
            <button type="button" class="rq__nav" [disabled]="page() === pageCount() - 1" (click)="go(1)" aria-label="Next questions">
              <app-icon name="chevron-right" [size]="18" />
            </button>
            <button type="button" class="rq__more" (click)="showAll.set(true)">
              Show all <app-icon name="chevron-down" [size]="15" />
            </button>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    :host { display: block; margin-top: .6rem; container-type: inline-size; }
    .rq__head { display: flex; align-items: baseline; flex-wrap: wrap; gap: .25rem .6rem; margin-bottom: .45rem; }
    .rq__title { margin: 0; font-size: var(--fs-md); font-weight: 600; color: var(--ink); }
    .rq__meta { font-size: var(--fs-sm); color: var(--muted); }

    .rq__search {
      display: flex; align-items: center; gap: .45rem; margin-bottom: .5rem; padding: 0 .65rem; height: 36px;
      border: 1px solid var(--line); border-radius: var(--radius); background: #fff; color: var(--muted);
    }
    .rq__search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .12); }
    .rq__search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; font-size: var(--fs-md); color: var(--ink); }

    .rq__list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line); border-radius: var(--radius); background: #fff; overflow: hidden; }
    .rq__item + .rq__item { border-top: 1px solid var(--line); }
    .rq__q { display: flex; align-items: flex-start; gap: .5rem; padding: .55rem .6rem .55rem .75rem; font-size: var(--fs-md); line-height: var(--lh-snug); color: var(--ink-2); }
    .rq__n { flex: none; min-width: 1.6rem; color: var(--muted); font-variant-numeric: tabular-nums; }
    .rq__text { flex: 1; min-width: 0; padding-top: .1rem; overflow-wrap: anywhere; white-space: pre-wrap; }

    .rq__ans-btn {
      flex: none; display: inline-flex; align-items: center; gap: .2rem; height: 26px; margin: -.1rem 0; padding: 0 .45rem 0 .6rem;
      border: 1px solid var(--brand-100); border-radius: 6px; background: var(--brand-50);
      font: inherit; font-size: var(--fs-xs); font-weight: 600; color: var(--brand); cursor: pointer;
    }
    .rq__ans-btn:hover { border-color: var(--brand); }
    .rq__ans-btn app-icon { transition: transform .15s ease; }
    .rq__ans-btn.is-open app-icon { transform: rotate(180deg); }
    .rq__a {
      margin: 0 .75rem .65rem 2.85rem; padding: .55rem .7rem; border-radius: var(--radius-sm); background: var(--surface);
      font-size: var(--fs-md); line-height: var(--lh-body); color: var(--body); white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .rq__none { padding: .7rem .75rem; font-size: var(--fs-md); color: var(--muted); }

    .rq__pager { display: flex; align-items: center; gap: .35rem; margin-top: .5rem; }
    .rq__range { font-size: var(--fs-sm); color: var(--muted); font-variant-numeric: tabular-nums; padding: 0 .2rem; white-space: nowrap; }
    .rq__nav {
      display: inline-grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--line); border-radius: 7px;
      background: #fff; color: var(--ink-2); cursor: pointer;
    }
    .rq__nav:hover:not(:disabled) { border-color: var(--line-2); background: var(--surface); }
    .rq__nav:disabled { color: var(--line-2); cursor: default; }
    .rq__more {
      display: inline-flex; align-items: center; gap: .3rem; margin-left: auto; padding: .25rem 0; border: 0; background: none; white-space: nowrap;
      font: inherit; font-size: var(--fs-sm); font-weight: 600; color: var(--brand); cursor: pointer;
    }
    .rq__more:hover { text-decoration: underline; }
    .rq__ans-btn:focus-visible, .rq__nav:focus-visible, .rq__more:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }

    @container (max-width: 420px) {
      .rq__q { flex-wrap: wrap; padding: .55rem .5rem .55rem .6rem; gap: .35rem; }
      .rq__n { min-width: 1.35rem; }
      .rq__text { flex-basis: calc(100% - 1.7rem); }
      .rq__ans-btn { margin: 0 0 0 1.7rem; }
      .rq__a { margin: 0 .6rem .6rem; }
    }
    @media (prefers-reduced-motion: reduce) { .rq__ans-btn app-icon { transition: none; } }
  `],
})
export class RoundQuestionsComponent {
  private static seq = 0;
  readonly uid = `rq${++RoundQuestionsComponent.seq}`;
  readonly pageSize = PAGE_SIZE;
  readonly searchFrom = SEARCH_FROM;

  readonly questions = input.required<AskedQuestion[]>();
  readonly query = signal('');
  readonly showAll = signal(false);
  readonly page = signal(0);
  private readonly open = signal<ReadonlySet<number>>(new Set());

  readonly answered = computed(() => this.questions().filter(q => q.answer).length);
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.questions().length / PAGE_SIZE)));
  readonly pageEnd = computed(() => Math.min(this.questions().length, (this.page() + 1) * PAGE_SIZE));

  readonly rows = computed(() => {
    const rows = this.questions().map((item, index) => ({ item, index }));
    const q = this.query().trim().toLowerCase();
    if (q) return rows.filter(r => r.item.question.toLowerCase().includes(q) || (r.item.answer ?? '').toLowerCase().includes(q));
    if (this.showAll()) return rows;
    return rows.slice(this.page() * PAGE_SIZE, (this.page() + 1) * PAGE_SIZE);
  });

  constructor() {
    // A shorter list (after an edit) keeps the page in range.
    effect(() => {
      const last = this.pageCount() - 1;
      if (untracked(this.page) > last) this.page.set(last);
    }, { allowSignalWrites: true });
  }

  isOpen(i: number): boolean { return this.open().has(i); }

  toggle(i: number): void {
    const next = new Set(this.open());
    if (next.has(i)) next.delete(i); else next.add(i);
    this.open.set(next);
  }

  go(step: number): void { this.page.set(Math.min(this.pageCount() - 1, Math.max(0, this.page() + step))); }

  setQuery(value: string): void { this.query.set(value); }
}
