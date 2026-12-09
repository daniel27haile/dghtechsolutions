import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, computed, inject, input, output, signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Playground, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';

/**
 * "Your playgrounds": a button that opens the learner's saved playgrounds as a menu
 * (desktop) or a bottom sheet (phones). Replaces a native <select>, whose option list
 * phones draw in their own small system style.
 */
@Component({
  selector: 'app-playground-picker',
  standalone: true,
  imports: [LangIconComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button #trigger type="button" class="pp__btn" [class.is-open]="open()"
            aria-haspopup="listbox" [attr.aria-expanded]="open()" aria-controls="pp-list"
            (click)="toggle()" (keydown)="onTriggerKey($event)">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>
      <span class="pp__label">Your playgrounds <span class="pp__count">{{ items().length }}</span></span>
      <svg class="pp__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>

    @if (open()) {
      <div class="pp__backdrop" (click)="close(true)" aria-hidden="true"></div>
      <div class="pp__panel" [class.pp__panel--end]="alignEnd()" role="dialog" aria-label="Your playgrounds">
        <div class="pp__head">
          <span class="pp__title">Your playgrounds</span>
          <button type="button" class="pp__close" aria-label="Close" (click)="close(true)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <ul #list id="pp-list" class="pp__list" role="listbox" tabindex="-1" aria-label="Your playgrounds"
            [attr.aria-activedescendant]="'pp-opt-' + active()" (keydown)="onListKey($event)">
          @for (p of items(); track p._id; let i = $index) {
            <li [id]="'pp-opt-' + i" role="option" class="pp__opt" [class.is-active]="active() === i" [class.is-current]="p._id === currentId()"
                [attr.aria-selected]="p._id === currentId()" (click)="choose(p)" (mousemove)="active.set(i)">
              <app-lang-icon [runtime]="p.runtime" size="lg" />
              <span class="pp__text">
                <span class="pp__name">{{ p.title }}</span>
                <span class="pp__meta">
                  {{ labels[p.runtime] }}
                  · {{ (p.questionCount ?? 1) === 1 ? '1 question' : p.questionCount + ' questions' }}@if (p.doneCount) {, {{ p.doneCount }} done}
                  · {{ p.updatedAt | date:'MMM d' }}
                </span>
              </span>
              @if (p._id === currentId()) {
                <svg class="pp__tick" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-label="Open now"><path d="M20 6 9 17l-5-5"/></svg>
              }
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: [`
    :host { position: relative; display: inline-block; min-width: 0; }
    .pp__btn {
      display: inline-flex; align-items: center; gap: .5rem; height: 38px; max-width: 100%; padding: 0 .7rem;
      border: 1px solid var(--line-2); border-radius: var(--radius); background: #fff; cursor: pointer;
      font: inherit; font-size: var(--fs-md); font-weight: var(--fw-medium); color: var(--ink);
      transition: border-color var(--transition), box-shadow var(--transition);
      &:hover { border-color: var(--ink); }
      &.is-open { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .15); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      svg { flex-shrink: 0; color: var(--muted); }
    }
    .pp__label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pp__count { margin-left: .2rem; padding: 0 .45rem; border-radius: 999px; background: var(--surface-2); font-size: var(--fs-xs); font-weight: var(--fw-semibold); color: var(--ink-2); }
    .pp__chev { transition: transform var(--transition); }
    .pp__btn.is-open .pp__chev { transform: rotate(180deg); }

    .pp__backdrop { position: fixed; inset: 0; z-index: 40; }
    .pp__panel {
      position: absolute; top: calc(100% + 6px); left: 0; z-index: 41; width: 340px; max-width: calc(100vw - 16px);
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      box-shadow: var(--shadow-lg); padding: .35rem; animation: pp-in .14s ease-out;
    }
    .pp__panel--end { left: auto; right: 0; }
    .pp__head { display: none; }
    .pp__list { list-style: none; margin: 0; padding: 0; outline: none; max-height: min(420px, 60vh); overflow-y: auto; overscroll-behavior: contain; }
    .pp__opt {
      display: flex; align-items: center; gap: .7rem; padding: .5rem .6rem; border-radius: var(--radius-sm); cursor: pointer;
      &.is-active { background: var(--surface-2); }
    }
    .pp__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .1rem; }
    .pp__name { font-size: var(--fs-md); font-weight: var(--fw-semibold); color: var(--ink); overflow-wrap: anywhere; }
    .pp__meta { font-size: var(--fs-sm); color: var(--muted); }
    .pp__tick { flex-shrink: 0; color: var(--brand); }
    .pp__list:focus-visible .pp__opt.is-active { box-shadow: inset 0 0 0 2px var(--brand); }
    @keyframes pp-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }

    @media (max-width: 640px), (pointer: coarse) and (max-height: 520px) {
      .pp__btn { height: 44px; font-size: var(--fs-base); }
      .pp__backdrop { background: rgba(7, 19, 40, .45); animation: pp-fade .16s ease-out; }
      .pp__panel {
        position: fixed; top: auto; left: 0; right: 0; bottom: 0; width: auto; max-width: none; max-height: 85vh;
        display: flex; flex-direction: column;
        border-radius: var(--radius-lg) var(--radius-lg) 0 0; border: none;
        padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom)); animation: pp-up .2s ease-out;
      }
      .pp__head { display: flex; align-items: center; justify-content: space-between; padding: .4rem .25rem .6rem .5rem; border-bottom: 1px solid var(--line); margin-bottom: .35rem; }
      .pp__title { font-size: var(--fs-base); font-weight: var(--fw-semibold); color: var(--ink); }
      .pp__close {
        display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px;
        border: none; border-radius: 50%; background: var(--surface-2); color: var(--ink-2); cursor: pointer;
        &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      }
      .pp__list { max-height: none; flex: 1; }
      .pp__opt { min-height: 52px; padding: .6rem; }
      .pp__name { font-size: var(--fs-base); }
      .pp__meta { font-size: var(--fs-md); }
    }
    @keyframes pp-up { from { transform: translateY(100%); } to { transform: none; } }
    @keyframes pp-fade { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .pp__panel, .pp__backdrop { animation: none; } }
  `],
})
export class PlaygroundPickerComponent {
  readonly items = input.required<Playground[]>();
  readonly currentId = input<string | null>(null);
  readonly picked = output<string>();

  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('list') set listRef(ref: ElementRef<HTMLUListElement> | undefined) {
    if (ref) queueMicrotask(() => ref.nativeElement.focus());
  }

  readonly labels = RUNTIME_LABELS;
  readonly open = signal(false);
  readonly active = signal(0);
  readonly alignEnd = signal(false);
  private readonly currentIndex = computed(() => Math.max(0, this.items().findIndex(p => p._id === this.currentId())));
  private host = inject(ElementRef<HTMLElement>);

  toggle(): void { this.open() ? this.close(false) : this.show(); }

  private show(): void {
    this.active.set(this.currentIndex());
    const r = this.trigger?.nativeElement.getBoundingClientRect();
    this.alignEnd.set(!!r && r.left + 348 > window.innerWidth - 8 && r.right - 348 >= 8);
    this.open.set(true);
  }

  close(returnFocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    if (returnFocus) queueMicrotask(() => this.trigger?.nativeElement.focus());
  }

  choose(p: Playground): void {
    this.close(true);
    if (p._id !== this.currentId()) this.picked.emit(p._id);
  }

  onTriggerKey(e: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp'].includes(e.key) && !this.open()) { e.preventDefault(); this.show(); }
  }

  onListKey(e: KeyboardEvent): void {
    const n = this.items().length;
    if (!n) return;
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); this.active.update(i => (i + 1) % n); break;
      case 'ArrowUp': e.preventDefault(); this.active.update(i => (i - 1 + n) % n); break;
      case 'Home': e.preventDefault(); this.active.set(0); break;
      case 'End': e.preventDefault(); this.active.set(n - 1); break;
      case 'Enter': case ' ': e.preventDefault(); this.choose(this.items()[this.active()]); break;
      case 'Escape': e.preventDefault(); this.close(true); break;
      case 'Tab': this.close(false); break;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(true); }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close(false);
  }
}
