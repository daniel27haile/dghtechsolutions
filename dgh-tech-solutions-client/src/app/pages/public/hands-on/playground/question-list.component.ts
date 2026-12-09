import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, computed, input, output, signal,
} from '@angular/core';
import { PlaygroundQuestion } from '../../../../core/models/exercise';

export interface QuestionMove { id: string; by: -1 | 1; }
export interface QuestionRename { id: string; title: string; }

/**
 * The questions inside a saved playground. Desktop and tablets: an inline list.
 * Phones: a bar with the open question that opens the list as a bottom sheet.
 * The open question shows its actions (rename, move, delete) under its row.
 */
@Component({
  selector: 'app-question-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Phones: current question bar -->
    <button type="button" class="ql__bar" (click)="sheet.set(true)" aria-haspopup="dialog" [attr.aria-expanded]="sheet()">
      <span class="ql__bar-text">
        <span class="ql__bar-name">{{ activeIndex() + 1 }}. {{ activeTitle() }}</span>
        <span class="ql__bar-meta">Question {{ activeIndex() + 1 }} of {{ questions().length }}@if (doneCount()) { · {{ doneCount() }} done}</span>
      </span>
      <span class="ql__bar-action">All questions
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </span>
    </button>

    @if (sheet()) { <div class="ql__backdrop" (click)="sheet.set(false)" aria-hidden="true"></div> }

    <section class="ql" [class.is-sheet-open]="sheet()" [attr.role]="sheet() ? 'dialog' : null" [attr.aria-label]="sheet() ? 'Questions' : null" aria-labelledby="ql-title">
      <div class="ql__head">
        <h2 id="ql-title" class="ql__title">Questions <span class="ql__progress">{{ doneCount() }} of {{ questions().length }} done</span></h2>
        <button type="button" class="ql__close" aria-label="Close" (click)="sheet.set(false)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <ol class="ql__list">
        @for (q of questions(); track q._id; let i = $index, first = $first, last = $last) {
          <li class="ql__item" [class.is-active]="q._id === activeId()" [class.is-done]="q.done">
            @if (renaming() === q._id) {
              <form class="ql__rename" (submit)="saveRename(q, $event)">
                <label class="sr-only" [for]="'ql-name-' + q._id">Question name</label>
                <input #renameInput class="ql__input" [id]="'ql-name-' + q._id" type="text" maxlength="100" [value]="q.title" (keydown.escape)="cancelRename($event)" />
                <button type="submit" class="btn btn--primary btn--sm" [disabled]="busy()">Save</button>
                <button type="button" class="btn btn--ghost btn--sm" (click)="renaming.set(null)">Cancel</button>
              </form>
            } @else {
              <div class="ql__row">
                <button type="button" class="ql__check" role="checkbox" [attr.aria-checked]="q.done"
                        [attr.aria-label]="'Mark ' + q.title + (q.done ? ' as not done' : ' as done')" (click)="toggleDone.emit(q._id)">
                  @if (q.done) { <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg> }
                </button>
                <button type="button" class="ql__open" [attr.aria-current]="q._id === activeId() ? 'true' : null" (click)="pick(q._id)">
                  <span class="ql__num">{{ i + 1 }}.</span><span class="ql__name">{{ q.title }}</span>
                </button>
              </div>
              @if (q._id === activeId()) {
                <div class="ql__actions">
                  <button type="button" class="ql__act" (click)="startRename(q._id)">Rename</button>
                  <button type="button" class="ql__act" [disabled]="first || busy()" (click)="move.emit({ id: q._id, by: -1 })" [attr.aria-label]="'Move ' + q.title + ' up'">Move up</button>
                  <button type="button" class="ql__act" [disabled]="last || busy()" (click)="move.emit({ id: q._id, by: 1 })" [attr.aria-label]="'Move ' + q.title + ' down'">Move down</button>
                  @if (questions().length > 1) {
                    <button type="button" class="ql__act ql__act--danger" [disabled]="busy()" (click)="remove.emit(q._id)">Delete</button>
                  }
                </div>
              }
            }
          </li>
        }
      </ol>

      <button type="button" class="btn btn--secondary btn--sm ql__add" (click)="add.emit()" [disabled]="busy() || questions().length >= max">
        + Add question
      </button>
      @if (questions().length >= max) { <p class="ql__hint">This playground is full ({{ max }} questions). Start a new playground for more.</p> }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

    .ql__bar { display: none; }
    .ql__backdrop { display: none; }
    .ql__close { display: none; }

    .ql__head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin-bottom: .5rem; }
    .ql__title { margin: 0; font-size: var(--fs-md); font-weight: var(--fw-semibold); color: var(--ink); display: flex; align-items: baseline; gap: .5rem; flex-wrap: wrap; }
    .ql__progress { font-size: var(--fs-sm); font-weight: var(--fw-regular); color: var(--muted); }

    .ql__list { list-style: none; margin: 0 0 .65rem; padding: 0; border: 1px solid var(--line); border-radius: var(--radius); background: #fff; }
    .ql__item { & + & { border-top: 1px solid var(--line); } &.is-active { background: var(--surface); } }
    .ql__row { display: flex; align-items: center; gap: .15rem; padding-left: .5rem; }
    .ql__check {
      flex-shrink: 0; width: 22px; height: 22px; margin: 0 .25rem; display: inline-flex; align-items: center; justify-content: center;
      border: 1.5px solid var(--line-2); border-radius: 6px; background: #fff; color: #fff; cursor: pointer; padding: 0;
      &:hover { border-color: var(--ink); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    }
    .is-done .ql__check { background: var(--success); border-color: var(--success); }
    .ql__open {
      flex: 1; min-width: 0; display: flex; gap: .35rem; align-items: baseline; text-align: left;
      min-height: 40px; padding: .55rem .6rem .55rem .25rem; border: 0; background: none; cursor: pointer;
      font: inherit; font-size: var(--fs-md); color: var(--ink-2);
      &:hover .ql__name { color: var(--brand); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; border-radius: var(--radius-sm); }
    }
    .ql__num { color: var(--muted); font-variant-numeric: tabular-nums; flex-shrink: 0; }
    .ql__name { overflow-wrap: anywhere; }
    .is-active .ql__open { color: var(--ink); font-weight: var(--fw-semibold); }
    .is-done .ql__name { color: var(--muted); }

    .ql__actions { display: flex; flex-wrap: wrap; gap: .1rem .25rem; padding: 0 .5rem .45rem 2.35rem; }
    .ql__act {
      border: 0; background: none; padding: .3rem .4rem; border-radius: var(--radius-sm); cursor: pointer;
      font: inherit; font-size: var(--fs-sm); font-weight: var(--fw-medium); color: var(--ink-2);
      &:hover:not(:disabled) { background: var(--surface-2); color: var(--ink); }
      &:disabled { color: var(--line-2); cursor: default; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }
    .ql__act--danger { color: var(--danger); &:hover:not(:disabled) { background: #fdecec; color: var(--danger); } }

    .ql__rename { display: flex; gap: .4rem; align-items: center; flex-wrap: wrap; padding: .45rem .5rem; }
    .ql__input {
      flex: 1 1 160px; min-width: 0; height: 36px; padding: 0 .6rem; border: 1px solid var(--brand); border-radius: var(--radius-sm);
      font: inherit; font-size: var(--fs-md); color: var(--ink); box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .15);
      &:focus { outline: none; }
    }
    .ql__add { width: 100%; justify-content: center; }
    .ql__hint { margin: .5rem 0 0; font-size: var(--fs-sm); color: var(--muted); }

    /* Phones: bar + bottom sheet */
    @media (max-width: 640px) {
      .ql__bar {
        display: flex; align-items: center; justify-content: space-between; gap: .75rem; width: 100%; min-height: 56px;
        padding: .55rem .75rem; border: 1px solid var(--line-2); border-radius: var(--radius); background: #fff; cursor: pointer;
        font: inherit; text-align: left;
        &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      }
      .ql__bar-text { min-width: 0; display: flex; flex-direction: column; gap: .1rem; }
      .ql__bar-name { font-size: var(--fs-base); font-weight: var(--fw-semibold); color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ql__bar-meta { font-size: var(--fs-sm); color: var(--muted); }
      .ql__bar-action { flex-shrink: 0; display: inline-flex; align-items: center; gap: .3rem; font-size: var(--fs-md); font-weight: var(--fw-semibold); color: var(--brand); }

      .ql { display: none; }
      .ql.is-sheet-open {
        display: flex; flex-direction: column; position: fixed; left: 0; right: 0; bottom: 0; z-index: 61; max-height: 85vh;
        background: #fff; border-radius: var(--radius-lg) var(--radius-lg) 0 0; box-shadow: var(--shadow-lg);
        padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom)); animation: ql-up .2s ease-out;
      }
      .ql__backdrop { display: block; position: fixed; inset: 0; z-index: 60; background: rgba(7, 19, 40, .45); animation: ql-fade .16s ease-out; }
      .ql__head { padding: .4rem .25rem .6rem .5rem; border-bottom: 1px solid var(--line); margin-bottom: .5rem; }
      .ql__title { font-size: var(--fs-base); }
      .ql__progress { font-size: var(--fs-md); }
      .ql__close {
        display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; flex-shrink: 0;
        border: none; border-radius: 50%; background: var(--surface-2); color: var(--ink-2); cursor: pointer;
        &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      }
      .ql__list { overflow-y: auto; overscroll-behavior: contain; flex: 1 1 auto; border: 0; }
      .ql__check { width: 26px; height: 26px; margin: 0 .35rem; }
      .ql__open { min-height: 52px; font-size: var(--fs-base); }
      .ql__actions { padding-left: 2.85rem; gap: .25rem; }
      .ql__act { min-height: 44px; padding: 0 .6rem; font-size: var(--fs-md); }
      .ql__input { height: 44px; font-size: 16px; }
      .ql__rename .btn--sm, .ql__add { height: 44px; }
      .ql__add { flex-shrink: 0; }
    }
    @keyframes ql-up { from { transform: translateY(100%); } to { transform: none; } }
    @keyframes ql-fade { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .ql.is-sheet-open, .ql__backdrop { animation: none; } }
  `],
})
export class QuestionListComponent {
  readonly questions = input.required<PlaygroundQuestion[]>();
  readonly activeId = input<string | null>(null);
  readonly busy = input(false);
  readonly max = 30;

  readonly selected = output<string>();
  readonly add = output<void>();
  readonly rename = output<QuestionRename>();
  readonly toggleDone = output<string>();
  readonly remove = output<string>();
  readonly move = output<QuestionMove>();

  readonly sheet = signal(false);
  readonly renaming = signal<string | null>(null);
  readonly activeIndex = computed(() => Math.max(0, this.questions().findIndex(q => q._id === this.activeId())));
  readonly activeTitle = computed(() => this.questions()[this.activeIndex()]?.title ?? '');
  readonly doneCount = computed(() => this.questions().filter(q => q.done).length);

  @ViewChild('renameInput') set renameInputRef(ref: ElementRef<HTMLInputElement> | undefined) {
    if (ref) queueMicrotask(() => { ref.nativeElement.focus(); ref.nativeElement.select(); });
  }

  pick(id: string): void {
    this.sheet.set(false);
    if (id !== this.activeId()) this.selected.emit(id);
  }

  startRename(id: string): void { this.renaming.set(id); }

  saveRename(q: PlaygroundQuestion, e: Event): void {
    e.preventDefault();
    const input = (e.target as HTMLFormElement).querySelector('input') as HTMLInputElement;
    const title = input.value.trim();
    this.renaming.set(null);
    if (title && title !== q.title) this.rename.emit({ id: q._id, title });
  }

  cancelRename(e: Event): void { e.stopPropagation(); this.renaming.set(null); }

  @HostListener('document:keydown.escape')
  onEscape(): void { if (!this.renaming()) this.sheet.set(false); }
}
