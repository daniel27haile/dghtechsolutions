import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { AskedQuestion } from '../../../../../core/models';
import { IconComponent } from '../../../../../shared/components/icon/icon.component';
import { AutosizeDirective } from '../questions-editor/questions-editor.component';

export type AnswerFilter = 'all' | 'open' | 'answered';
export type CardSaveState = 'idle' | 'saving' | 'saved' | 'error';

/** Questions per page. */
export const PAGE_SIZE = 10;
/** From this many questions on, a search box helps find one. */
export const SEARCH_FROM = 8;

/**
 * The questions asked in an interview round, on the round card. Long lists show ten at a
 * time with previous and next buttons, or all at once. Answers stay hidden until the
 * learner opens one with its own button. When editable, answers are added and edited in
 * place (the parent saves them as the learner types).
 */
@Component({
  selector: 'app-round-questions',
  standalone: true,
  imports: [IconComponent, AutosizeDirective],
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

      @if (showFilters()) {
        <div class="rq__filters" role="group" aria-label="Show questions">
          <button type="button" class="rq__chip" [attr.aria-pressed]="filter() === 'all'" (click)="setFilter('all')">All <span>{{ questions().length }}</span></button>
          <button type="button" class="rq__chip" [attr.aria-pressed]="filter() === 'open'" (click)="setFilter('open')">Needs an answer <span>{{ questions().length - answered() }}</span></button>
          <button type="button" class="rq__chip" [attr.aria-pressed]="filter() === 'answered'" (click)="setFilter('answered')">Answered <span>{{ answered() }}</span></button>
        </div>
      }

      <ol class="rq__list">
        @for (row of rows(); track row.index) {
          <li class="rq__item">
            <div class="rq__q">
              <span class="rq__n">{{ row.index + 1 }}.</span>
              <span class="rq__text">{{ row.item.question }}</span>
              @if (editing() === row.index) {
                <!-- the answer box below has the actions -->
              } @else if (row.item.answer) {
                <button type="button" class="rq__ans-btn" [class.is-open]="isOpen(row.index)"
                        [attr.aria-expanded]="isOpen(row.index)" [attr.aria-controls]="uid + '-a' + row.index"
                        [attr.aria-label]="(isOpen(row.index) ? 'Hide the answer to question ' : 'View the answer to question ') + (row.index + 1)"
                        (click)="toggle(row.index)">
                  {{ isOpen(row.index) ? 'Hide' : 'Answer' }}
                  <app-icon name="chevron-down" [size]="14" />
                </button>
              } @else if (editable()) {
                <button type="button" class="rq__add-btn" (click)="startEdit(row.index)" [attr.aria-label]="'Add an answer to question ' + (row.index + 1)">
                  <app-icon name="plus" [size]="14" /> Add answer
                </button>
              }
            </div>
            @if (editing() === row.index) {
              <div class="rq__edit">
                <textarea appAutosize class="rq__input" rows="3" [id]="uid + '-e' + row.index" [attr.aria-label]="'Answer to question ' + (row.index + 1)"
                          maxlength="5000" placeholder="What you answered, or a better answer to remember"
                          [value]="draft()" (input)="typed($any($event.target).value)"
                          (keydown.meta.enter)="done($event)" (keydown.control.enter)="done($event)" (keydown.escape)="done($event)"></textarea>
                <div class="rq__edit-foot">
                  <span class="rq__state" [class.is-error]="saveState() === 'error'" role="status" aria-live="polite">
                    @switch (saveState()) {
                      @case ('saving') { Saving… }
                      @case ('saved') { <app-icon name="check" [size]="14" /> Saved }
                      @case ('error') { Couldn’t save. <button type="button" class="rq__retry" (click)="retry.emit()">Try again</button> }
                      @default { Saves as you type }
                    }
                  </span>
                  @if (nextOpen() !== null) {
                    <button type="button" class="rq__next" (click)="saveAndNext()">Save and next</button>
                  }
                  <button type="button" class="rq__done" (click)="done()">Done</button>
                </div>
              </div>
            } @else if (row.item.answer && isOpen(row.index)) {
              <div class="rq__a" [id]="uid + '-a' + row.index">
                {{ row.item.answer }}
                @if (editable()) {
                  <button type="button" class="rq__edit-btn" (click)="startEdit(row.index)" [attr.aria-label]="'Edit the answer to question ' + (row.index + 1)">
                    <app-icon name="pencil" [size]="13" /> Edit
                  </button>
                }
              </div>
            }
          </li>
        } @empty {
          <li class="rq__none">
            @if (query()) { No question matches “{{ query() }}”. }
            @else if (filter() === 'open') { Every question has an answer. }
            @else { No answers yet. }
          </li>
        }
      </ol>

      @if (!query() && listed().length > pageSize) {
        <div class="rq__pager">
          @if (showAll()) {
            <span class="rq__range">All {{ listed().length }}</span>
            <button type="button" class="rq__more" (click)="showAll.set(false)">
              Show fewer <app-icon name="chevron-up" [size]="15" />
            </button>
          } @else {
            <button type="button" class="rq__nav" [disabled]="page() === 0" (click)="go(-1)" aria-label="Previous questions">
              <app-icon name="chevron-left" [size]="18" />
            </button>
            <span class="rq__range" aria-live="polite">{{ page() * pageSize + 1 }}–{{ pageEnd() }} of {{ listed().length }}</span>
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
    .rq__filters { display: flex; flex-wrap: wrap; gap: .35rem; margin-bottom: .5rem; }
    .rq__chip {
      display: inline-flex; align-items: center; gap: .35rem; height: 30px; padding: 0 .7rem; border: 1px solid var(--line); border-radius: 999px;
      background: #fff; font: inherit; font-size: var(--fs-sm); font-weight: 500; color: var(--body); cursor: pointer;
    }
    .rq__chip span { color: var(--muted); font-variant-numeric: tabular-nums; }
    .rq__chip:hover { border-color: var(--line-2); }
    .rq__chip[aria-pressed='true'] { border-color: var(--brand); background: var(--brand-50); color: var(--brand); font-weight: 600; }
    .rq__chip[aria-pressed='true'] span { color: var(--brand); }
    .rq__add-btn {
      flex: none; display: inline-flex; align-items: center; gap: .2rem; height: 26px; margin: -.1rem 0; padding: 0 .55rem;
      border: 1px dashed var(--line-2); border-radius: 6px; background: #fff;
      font: inherit; font-size: var(--fs-xs); font-weight: 600; color: var(--body); cursor: pointer;
    }
    .rq__add-btn:hover { border-color: var(--brand); color: var(--brand); }
    .rq__edit { margin: 0 .75rem .65rem 2.85rem; }
    .rq__input {
      display: block; width: 100%; box-sizing: border-box; padding: .5rem .65rem; border: 1.5px solid var(--brand); border-radius: 7px;
      background: #fff; font: inherit; font-size: var(--fs-md); line-height: var(--lh-body); color: #111827; resize: none; outline: none;
      box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .12);
    }
    .rq__edit-foot { display: flex; align-items: center; gap: .5rem; margin-top: .45rem; }
    .rq__state { display: inline-flex; align-items: center; gap: .25rem; margin-right: auto; font-size: var(--fs-sm); color: var(--muted); }
    .rq__state.is-error { color: #b91c1c; }
    .rq__retry { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--brand); text-decoration: underline; cursor: pointer; }
    .rq__done, .rq__next {
      height: 30px; padding: 0 .8rem; border-radius: 6px; font: inherit; font-size: var(--fs-sm); font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .rq__done { border: 0; background: var(--brand); color: #fff; }
    .rq__done:hover { background: var(--brand-hover); }
    .rq__next { border: 1px solid var(--line); background: #fff; color: var(--ink-2); }
    .rq__next:hover { border-color: var(--line-2); background: var(--surface); }
    .rq__edit-btn {
      display: inline-flex; align-items: center; gap: .25rem; margin-left: .5rem; padding: 0; border: 0; background: none;
      font: inherit; font-size: var(--fs-sm); font-weight: 600; color: var(--brand); cursor: pointer; white-space: nowrap;
    }
    .rq__edit-btn:hover { text-decoration: underline; }
    .rq__chip:focus-visible, .rq__add-btn:focus-visible, .rq__done:focus-visible, .rq__next:focus-visible, .rq__edit-btn:focus-visible {
      outline: 2px solid var(--brand); outline-offset: 2px;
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
      .rq__q { display: grid; grid-template-columns: auto 1fr; padding: .55rem .5rem .55rem .6rem; gap: .35rem .4rem; }
      .rq__n { min-width: 0; }
      .rq__ans-btn, .rq__add-btn { grid-column: 2; justify-self: start; margin: 0; }
      .rq__a, .rq__edit { margin: 0 .6rem .6rem; }
      .rq__edit-foot { flex-wrap: wrap; }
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
  /** Answers can be added and edited here. */
  readonly editable = input(false);
  /** Save state of the answer being edited (owned by the parent). */
  readonly saveState = input<CardSaveState>('idle');
  /** An answer changed (every keystroke; the parent saves after a pause). */
  readonly answerChange = output<{ index: number; answer: string }>();
  /** The learner finished an answer: save now. */
  readonly commit = output<void>();
  readonly retry = output<void>();

  private host = inject(ElementRef<HTMLElement>);
  private injector = inject(Injector);

  readonly query = signal('');
  readonly showAll = signal(false);
  readonly page = signal(0);
  readonly filter = signal<AnswerFilter>('all');
  readonly editing = signal<number | null>(null);
  readonly draft = signal('');
  private readonly open = signal<ReadonlySet<number>>(new Set());

  readonly answered = computed(() => this.questions().filter(q => q.answer).length);
  /** Filters help when some questions have answers and some do not. */
  readonly showFilters = computed(() => {
    const n = this.questions().length, a = this.answered();
    return n > 1 && (this.editable() ? a > 0 : a > 0 && a < n);
  });

  /** Questions in the current filter, with their place in the full list. The one being edited stays listed. */
  readonly listed = computed(() => {
    const f = this.showFilters() ? this.filter() : 'all';
    const editing = this.editing();
    return this.questions()
      .map((item, index) => ({ item, index }))
      .filter(r => f === 'all' || r.index === editing || (f === 'open' ? !r.item.answer : !!r.item.answer));
  });
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.listed().length / PAGE_SIZE)));
  readonly pageEnd = computed(() => Math.min(this.listed().length, (this.page() + 1) * PAGE_SIZE));

  readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (q) return this.listed().filter(r => r.item.question.toLowerCase().includes(q) || (r.item.answer ?? '').toLowerCase().includes(q));
    if (this.showAll()) return this.listed();
    return this.listed().slice(this.page() * PAGE_SIZE, (this.page() + 1) * PAGE_SIZE);
  });

  /** The next question after the one being edited that still needs an answer. */
  readonly nextOpen = computed(() => {
    const i = this.editing();
    if (i === null) return null;
    const qs = this.questions();
    for (let k = i + 1; k < qs.length; k++) if (!qs[k].answer) return k;
    return null;
  });

  constructor() {
    // A shorter list (after an edit or a filter change) keeps the page in range.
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

  setFilter(f: AnswerFilter): void { this.filter.set(f); this.page.set(0); }

  startEdit(i: number): void {
    if (this.editing() !== null && this.editing() !== i) this.commit.emit();
    this.editing.set(i);
    this.draft.set(this.questions()[i]?.answer ?? '');
    this.showPageOf(i);
    this.afterRender(() => {
      const box = (this.host.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(`#${this.uid}-e${i}`);
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  }

  typed(answer: string): void {
    this.draft.set(answer);
    this.answerChange.emit({ index: this.editing()!, answer });
  }

  /** Done (or Cmd/Ctrl+Enter, Escape): save now, close the box and show the answer. */
  done(e?: Event): void {
    e?.preventDefault();
    const i = this.editing();
    if (i === null) return;
    this.commit.emit();
    this.editing.set(null);
    if (this.draft().trim()) this.open.update(s => new Set(s).add(i));
    this.afterRender(() => (this.host.nativeElement as HTMLElement).querySelector<HTMLElement>(`[aria-controls="${this.uid}-a${i}"]`)?.focus());
  }

  saveAndNext(): void {
    const next = this.nextOpen();
    const i = this.editing();
    if (next === null || i === null) return;
    if (this.draft().trim()) this.open.update(s => new Set(s).add(i));
    this.startEdit(next);
  }

  /** Paging follows the edited question (Save and next can move to the next page). */
  private showPageOf(i: number): void {
    if (this.showAll() || this.query()) return;
    const pos = this.listed().findIndex(r => r.index === i);
    if (pos >= 0) this.page.set(Math.floor(pos / PAGE_SIZE));
  }

  private afterRender(fn: () => void): void { afterNextRender(fn, { injector: this.injector }); }
}
