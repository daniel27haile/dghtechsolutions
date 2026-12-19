import { AfterViewInit, ChangeDetectionStrategy, Component, Directive, ElementRef, HostListener, Injector, afterNextRender, computed, inject, input, model, output, signal, viewChild } from '@angular/core';
import { ASKED_QUESTION_LIMITS, AskedQuestion } from '../../../../../core/models';
import { parseQuestionLines } from '../../../../../core/utils/interview-questions';
import { IconComponent } from '../../../../../shared/components/icon/icon.component';

/** Questions per page while editing. */
const PAGE_SIZE = 10;

/** Grows a textarea with its text (no inner scrollbar). */
@Directive({ selector: 'textarea[appAutosize]', standalone: true })
export class AutosizeDirective implements AfterViewInit {
  private el = inject(ElementRef<HTMLTextAreaElement>);
  ngAfterViewInit(): void { this.fit(); }
  @HostListener('input') fit(): void {
    const t = this.el.nativeElement;
    t.style.height = 'auto';
    t.style.height = `${t.scrollHeight + 2}px`;
  }
}

/**
 * The questions asked in an interview: one row per question, each with an optional answer.
 * Add questions one at a time (Enter adds the next) or paste a whole list at once.
 */
@Component({
  selector: 'app-questions-editor',
  standalone: true,
  imports: [IconComponent, AutosizeDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="qe">
      <div class="qe__head">
        <span class="qe__label" id="qe-label">Questions asked</span>
        @if (items().length) {
          <span class="qe__meta">{{ items().length }} {{ items().length === 1 ? 'question' : 'questions' }}@if (answered()) {, {{ answered() }} with {{ answered() === 1 ? 'an answer' : 'answers' }}}</span>
        }
        @if (saveState() !== 'off') {
          <span class="qe__save" [class.is-error]="saveState() === 'error'" role="status" aria-live="polite">
            @switch (saveState()) {
              @case ('saving') { Saving… }
              @case ('saved') { <app-icon name="check" [size]="14" /> Saved }
              @case ('error') { Couldn’t save. <button type="button" class="qe__retry" (click)="retry.emit()">Try again</button> }
              @default { Saves as you type }
            }
          </span>
        }
      </div>

      @if (items().length) {
        <ol class="qe__list" aria-labelledby="qe-label">
          @for (i of pageIndexes(); track i) {
            @let q = items()[i];
            <li class="qe__row">
              <span class="qe__n">{{ i + 1 }}.</span>
              <div class="qe__fields">
                <textarea appAutosize class="qe__input" rows="1" [attr.aria-label]="'Question ' + (i + 1)" [maxLength]="limits.question"
                          [value]="q.question" (input)="setQuestion(i, $any($event.target).value)"></textarea>
                @if (answerShown(i)) {
                  <textarea appAutosize class="qe__input qe__answer" rows="2" [id]="'qe-a' + i" [attr.aria-label]="'Answer to question ' + (i + 1)" [maxLength]="limits.answer"
                            placeholder="What you answered, or a better answer to remember"
                            [value]="q.answer ?? ''" (input)="setAnswer(i, $any($event.target).value)"
                            (keydown.meta.enter)="doneAnswer(i, $event)" (keydown.control.enter)="doneAnswer(i, $event)"></textarea>
                  <div class="qe__answer-foot">
                    <button type="button" class="qe__done" (click)="doneAnswer(i)">Done</button>
                  </div>
                }
              </div>
              <div class="qe__actions">
                <button type="button" class="qe__btn" [class.is-open]="answerShown(i)" (click)="toggleAnswer(i)"
                        [attr.aria-expanded]="answerShown(i)" [attr.aria-controls]="answerShown(i) ? 'qe-a' + i : null"
                        [attr.aria-label]="answerLabel(i)">
                  @if (!q.answer?.trim() && !answerShown(i)) { <app-icon name="plus" [size]="14" /> Answer }
                  @else { {{ answerShown(i) ? 'Hide' : 'Answer' }} <app-icon class="qe__chev" name="chevron-down" [size]="14" /> }
                </button>
                <button type="button" class="qe__icon" (click)="remove(i)" [attr.aria-label]="'Remove question ' + (i + 1)">
                  <app-icon name="x" [size]="16" />
                </button>
              </div>
            </li>
          }
        </ol>
        @if (pageCount() > 1) {
          <div class="qe__pager">
            <button type="button" class="qe__nav" [disabled]="page() === 0" (click)="go(-1)" aria-label="Previous questions">
              <app-icon name="chevron-left" [size]="18" />
            </button>
            <span class="qe__range" aria-live="polite">{{ pageIndexes()[0] + 1 }}–{{ pageIndexes()[pageIndexes().length - 1] + 1 }} of {{ items().length }}</span>
            <button type="button" class="qe__nav" [disabled]="page() === pageCount() - 1" (click)="go(1)" aria-label="Next questions">
              <app-icon name="chevron-right" [size]="18" />
            </button>
          </div>
        }
      }

      @if (pasting()) {
        <div class="qe__paste">
          <label class="qe__paste-label" for="qe-paste">Paste your questions, one per line. Numbers and bullets are removed.</label>
          <textarea id="qe-paste" #pasteBox class="qe__input" rows="6" [value]="pasteText()" (input)="pasteText.set($any($event.target).value)"
                    placeholder="1. Design a traffic light&#10;2. What is the difference between switchMap and mergeMap?"></textarea>
          <div class="qe__paste-actions">
            <button type="button" class="qe__secondary" (click)="cancelPaste()">Cancel</button>
            <button type="button" class="qe__primary" [disabled]="!pasteCount() || room() === 0" (click)="addPasted()">
              {{ pasteCount() ? 'Add ' + pasteCount() + (pasteCount() === 1 ? ' question' : ' questions') : 'Add questions' }}
            </button>
          </div>
        </div>
      } @else if (room() > 0) {
        <div class="qe__add">
          <input #addBox class="qe__input qe__add-input" type="text" [maxLength]="limits.question"
                 [placeholder]="items().length ? 'Add another question' : 'Type a question, then press Enter'"
                 aria-label="New question" [value]="draft()" (input)="draft.set($any($event.target).value)" (keydown.enter)="addDraft($event)" />
          <button type="button" class="qe__secondary" [disabled]="!draft().trim()" (click)="addDraft()">Add</button>
        </div>
        <button type="button" class="qe__link" (click)="startPaste()">Paste a list instead</button>
      }
      @if (room() === 0) {
        <p class="qe__note">A round can hold up to {{ limits.count }} questions.</p>
      } @else if (pasteCount() > room()) {
        <p class="qe__note">Only the first {{ room() }} will be added. A round can hold up to {{ limits.count }} questions.</p>
      }
    </div>
  `,
  styles: [`
    :host { display: block; container-type: inline-size; }
    .qe__head { display: flex; align-items: baseline; flex-wrap: wrap; gap: .25rem .6rem; margin-bottom: .45rem; }
    .qe__label { font-size: var(--fs-md); font-weight: 600; color: #374151; }
    .qe__meta { font-size: var(--fs-sm); color: var(--muted); }
    .qe__save { display: inline-flex; align-items: center; gap: .25rem; margin-left: auto; font-size: var(--fs-sm); color: var(--muted); }
    .qe__save.is-error { color: #b91c1c; }
    .qe__retry { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--brand); text-decoration: underline; cursor: pointer; }

    .qe__list { list-style: none; margin: 0 0 .5rem; padding: 0; border: 1px solid var(--line); border-radius: var(--radius); background: #fff; }
    .qe__row { display: flex; align-items: flex-start; gap: .5rem; padding: .5rem .6rem; }
    .qe__row + .qe__row { border-top: 1px solid var(--line); }
    .qe__n { flex: none; min-width: 1.6rem; padding-top: .5rem; font-size: var(--fs-md); color: var(--muted); font-variant-numeric: tabular-nums; }
    .qe__fields { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .4rem; }
    .qe__input {
      width: 100%; box-sizing: border-box; padding: .45rem .6rem; border: 1.5px solid var(--line); border-radius: 7px; background: #fff;
      font: inherit; font-size: var(--fs-md); line-height: var(--lh-snug); color: #111827; resize: none; outline: none;
    }
    .qe__input:focus { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .12); }
    .qe__answer { background: var(--surface); line-height: var(--lh-body); }
    .qe__answer:focus { background: #fff; }
    .qe__answer-foot { display: flex; align-items: center; justify-content: flex-end; gap: .6rem; margin-top: -.1rem; }
    .qe__done {
      height: 28px; padding: 0 .75rem; border: 0; border-radius: 6px; background: var(--brand); color: #fff;
      font: inherit; font-size: var(--fs-sm); font-weight: 600; cursor: pointer;
    }
    .qe__done:hover { background: var(--brand-hover); }
    .qe__done:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .qe__actions { flex: none; display: flex; align-items: center; gap: .15rem; padding-top: .2rem; }
    .qe__btn {
      display: inline-flex; align-items: center; gap: .25rem; height: 30px; padding: 0 .55rem; border: 0; border-radius: 6px; background: none;
      font: inherit; font-size: var(--fs-sm); font-weight: 600; color: var(--brand); cursor: pointer; white-space: nowrap;
    }
    .qe__btn:hover { background: var(--brand-50); }
    .qe__chev { transition: transform .15s ease; }
    .qe__btn.is-open .qe__chev { transform: rotate(180deg); }
    .qe__pager { display: flex; align-items: center; gap: .35rem; margin: 0 0 .6rem; }
    .qe__range { font-size: var(--fs-sm); color: var(--muted); font-variant-numeric: tabular-nums; padding: 0 .2rem; }
    .qe__nav {
      display: inline-grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--line); border-radius: 7px;
      background: #fff; color: var(--ink-2); cursor: pointer;
    }
    .qe__nav:hover:not(:disabled) { border-color: var(--line-2); background: var(--surface); }
    .qe__nav:disabled { color: var(--line-2); cursor: default; }
    .qe__nav:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .qe__icon {
      display: inline-grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 6px; background: none; color: var(--muted); cursor: pointer;
    }
    .qe__icon:hover { background: #fee2e2; color: #b91c1c; }
    .qe__btn:focus-visible, .qe__icon:focus-visible, .qe__link:focus-visible, .qe__primary:focus-visible, .qe__secondary:focus-visible {
      outline: 2px solid var(--brand); outline-offset: 2px;
    }

    .qe__add { display: flex; gap: .5rem; }
    .qe__add-input { flex: 1; min-width: 0; height: 38px; }
    .qe__secondary, .qe__primary {
      flex: none; height: 38px; padding: 0 .9rem; border-radius: 7px; font: inherit; font-size: var(--fs-md); font-weight: 600; cursor: pointer;
    }
    .qe__secondary { border: 1.5px solid var(--line); background: #fff; color: var(--ink-2); }
    .qe__secondary:hover:not(:disabled) { border-color: var(--line-2); background: var(--surface); }
    .qe__primary { border: 0; background: var(--brand); color: #fff; }
    .qe__primary:hover:not(:disabled) { background: var(--brand-hover); }
    .qe__secondary:disabled, .qe__primary:disabled { opacity: .55; cursor: not-allowed; }
    .qe__link {
      margin-top: .4rem; padding: .2rem 0; border: 0; background: none; font: inherit; font-size: var(--fs-sm); font-weight: 600;
      color: var(--brand); cursor: pointer;
    }
    .qe__link:hover { text-decoration: underline; }

    .qe__paste { display: flex; flex-direction: column; gap: .45rem; }
    .qe__paste-label { font-size: var(--fs-sm); color: var(--muted); }
    .qe__paste textarea { resize: vertical; min-height: 120px; }
    .qe__paste-actions { display: flex; justify-content: flex-end; gap: .5rem; }
    .qe__note { margin: .4rem 0 0; font-size: var(--fs-sm); color: var(--muted); }

    @container (max-width: 480px) {
      .qe__row { flex-wrap: wrap; padding: .5rem; gap: .35rem; }
      .qe__n { min-width: 1.35rem; }
      .qe__fields { flex-basis: calc(100% - 1.7rem); }
      .qe__actions { width: 100%; justify-content: flex-end; padding: 0; }
    }
  `],
})
export class QuestionsEditorComponent {
  private host = inject(ElementRef<HTMLElement>);
  private injector = inject(Injector);

  /** Runs once the change is on screen (rendering waits for the next frame). */
  private afterRender(fn: () => void): void { afterNextRender(fn, { injector: this.injector }); }
  readonly limits = ASKED_QUESTION_LIMITS;
  readonly items = model.required<AskedQuestion[]>();
  /** 'off' when the parent saves only with its own Save button. */
  readonly saveState = input<'off' | 'idle' | 'saving' | 'saved' | 'error'>('off');
  /** The learner changed the questions (not when the parent replaces them). */
  readonly edited = output<void>();
  readonly retry = output<void>();
  /** The learner finished an answer (Done, or Cmd/Ctrl+Enter): save now. */
  readonly commit = output<void>();

  readonly draft = signal('');
  readonly pasting = signal(false);
  readonly pasteText = signal('');
  /** Rows whose answer box is open (answers stay closed until asked for). */
  private readonly answerOpen = signal<ReadonlySet<number>>(new Set());

  private readonly addBox = viewChild<ElementRef<HTMLInputElement>>('addBox');
  private readonly pasteBox = viewChild<ElementRef<HTMLTextAreaElement>>('pasteBox');

  readonly answered = computed(() => this.items().filter(q => q.answer?.trim()).length);
  readonly room = computed(() => Math.max(0, this.limits.count - this.items().length));
  readonly pasteCount = computed(() => (this.pasting() ? parseQuestionLines(this.pasteText()).length : 0));

  readonly page = signal(0);
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.items().length / PAGE_SIZE)));
  /** Positions of the questions on the current page (kept in range when the list shrinks). */
  readonly pageIndexes = computed(() => {
    const page = Math.min(this.page(), this.pageCount() - 1);
    const start = page * PAGE_SIZE;
    return Array.from({ length: Math.max(0, Math.min(PAGE_SIZE, this.items().length - start)) }, (_, k) => start + k);
  });

  go(step: number): void { this.page.set(Math.min(this.pageCount() - 1, Math.max(0, Math.min(this.page(), this.pageCount() - 1) + step))); }
  private toLastPage(): void { this.page.set(this.pageCount() - 1); }

  answerShown(i: number): boolean { return this.answerOpen().has(i); }

  answerLabel(i: number): string {
    if (this.answerShown(i)) return `Hide the answer to question ${i + 1}`;
    return this.items()[i]?.answer?.trim() ? `View the answer to question ${i + 1}` : `Add an answer to question ${i + 1}`;
  }

  /** Done closes the answer and asks the parent to save it now; focus returns to its button. */
  doneAnswer(i: number, e?: Event): void {
    e?.preventDefault();
    this.commit.emit();
    this.answerOpen.update(s => { const n = new Set(s); n.delete(i); return n; });
    this.afterRender(() => (this.host.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>(`.qe__row:has(textarea[aria-label="Question ${i + 1}"]) .qe__btn`)?.focus());
  }

  toggleAnswer(i: number): void {
    if (this.answerShown(i)) { this.answerOpen.update(s => { const n = new Set(s); n.delete(i); return n; }); return; }
    this.showAnswer(i);
  }

  setQuestion(i: number, question: string): void { this.items.update(list => list.map((q, k) => (k === i ? { ...q, question } : q))); this.edited.emit(); }
  setAnswer(i: number, answer: string): void { this.items.update(list => list.map((q, k) => (k === i ? { ...q, answer } : q))); this.edited.emit(); }

  showAnswer(i: number): void {
    this.answerOpen.update(s => new Set(s).add(i));
    this.afterRender(() => (this.host.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(`#qe-a${i}`)?.focus());
  }

  remove(i: number): void {
    this.items.update(list => list.filter((_, k) => k !== i));
    this.edited.emit();
    // Open answer boxes after the removed row move up one place.
    this.answerOpen.update(s => new Set([...s].filter(k => k !== i).map(k => (k > i ? k - 1 : k))));
  }

  /** Enter (or Add) puts the typed question at the end and keeps the cursor in the box for the next one. */
  addDraft(e?: Event): void {
    e?.preventDefault();
    const text = this.draft().trim();
    if (!text || !this.room()) return;
    this.items.update(list => [...list, { question: text }]);
    this.edited.emit();
    this.toLastPage();
    this.draft.set('');
    this.afterRender(() => this.addBox()?.nativeElement.focus());
  }

  startPaste(): void {
    this.pasting.set(true);
    this.pasteText.set(this.draft());
    this.draft.set('');
    this.afterRender(() => this.pasteBox()?.nativeElement.focus());
  }

  cancelPaste(): void { this.pasting.set(false); this.pasteText.set(''); }

  addPasted(): void {
    const lines = parseQuestionLines(this.pasteText()).slice(0, this.room());
    if (!lines.length) return;
    this.items.update(list => [...list, ...lines.map(question => ({ question }))]);
    this.edited.emit();
    this.toLastPage();
    this.cancelPaste();
    this.afterRender(() => this.addBox()?.nativeElement.focus());
  }
}
