import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject, input, output, signal,
} from '@angular/core';
import { ExerciseRuntime, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';

/**
 * Language switcher for the playground: a button with the current language that opens
 * a menu (desktop) or a bottom sheet with a close button (phones). Keyboard: arrows,
 * Home/End, Enter/Space to choose, Esc to close.
 */
@Component({
  selector: 'app-lang-picker',
  standalone: true,
  imports: [LangIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button #trigger type="button" class="lp__btn" [class.is-open]="open()"
            aria-haspopup="listbox" [attr.aria-expanded]="open()" aria-controls="lp-list"
            [attr.aria-label]="'Language: ' + labels[value()] + '. Change language'"
            (click)="toggle()" (keydown)="onTriggerKey($event)">
      <app-lang-icon [runtime]="value()" />
      <span class="lp__current">{{ labels[value()] }}</span>
      <svg class="lp__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>

    @if (open()) {
      <div class="lp__backdrop" (click)="close(true)" aria-hidden="true"></div>
      <div class="lp__panel" [class.lp__panel--end]="alignEnd()" role="dialog" aria-label="Choose a language">
        <div class="lp__head">
          <span class="lp__title">Choose a language</span>
          <button type="button" class="lp__close" aria-label="Close" (click)="close(true)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <ul #list id="lp-list" class="lp__list" role="listbox" [attr.aria-activedescendant]="'lp-opt-' + active()" tabindex="-1"
            aria-label="Languages" (keydown)="onListKey($event)">
          @for (r of options(); track r; let i = $index) {
            <li [id]="'lp-opt-' + i" role="option" class="lp__opt" [class.is-active]="active() === i" [class.is-selected]="r === value()"
                [attr.aria-selected]="r === value()" (click)="choose(r)" (mousemove)="active.set(i)">
              <app-lang-icon [runtime]="r" size="lg" />
              <span class="lp__name">{{ labels[r] }}</span>
              @if (r === value()) {
                <svg class="lp__tick" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
              }
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: [`
    :host { position: relative; display: inline-block; }
    .lp__btn {
      display: inline-flex; align-items: center; gap: .55rem; height: 38px; padding: 0 .7rem 0 .6rem;
      border: 1px solid var(--line-2); border-radius: var(--radius); background: #fff; cursor: pointer;
      font: inherit; font-size: var(--fs-md); font-weight: var(--fw-semibold); color: var(--ink);
      transition: border-color var(--transition), box-shadow var(--transition);
      &:hover { border-color: var(--ink); }
      &.is-open { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .15); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    }
    .lp__chev { color: var(--muted); transition: transform var(--transition); }
    .lp__btn.is-open .lp__chev { transform: rotate(180deg); }

    /* Desktop: dropdown menu under the button */
    .lp__backdrop { position: fixed; inset: 0; z-index: 40; }
    .lp__panel {
      /* Opens under the button, on whichever side has room (see alignEnd). */
      position: absolute; top: calc(100% + 6px); left: 0; z-index: 41; min-width: 232px; max-width: calc(100vw - 16px);
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      box-shadow: var(--shadow-lg); padding: .35rem; animation: lp-in .14s ease-out;
    }
    .lp__panel--end { left: auto; right: 0; }
    .lp__head { display: none; }
    .lp__list { list-style: none; margin: 0; padding: 0; outline: none; }
    .lp__opt {
      display: flex; align-items: center; gap: .7rem; padding: .5rem .6rem; border-radius: var(--radius-sm);
      cursor: pointer; font-size: var(--fs-md); font-weight: var(--fw-medium); color: var(--ink-2);
      &.is-active { background: var(--surface-2); }
      &.is-selected { color: var(--ink); font-weight: var(--fw-semibold); }
    }
    .lp__name { flex: 1; }
    .lp__tick { color: var(--brand); }
    .lp__list:focus-visible .lp__opt.is-active { box-shadow: inset 0 0 0 2px var(--brand); }
    @keyframes lp-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }

    /* Phones (portrait, and landscape where the screen is short): bottom sheet with a title and close button */
    @media (max-width: 640px), (pointer: coarse) and (max-height: 520px) {
      .lp__btn { height: 44px; font-size: var(--fs-base); }
      .lp__backdrop { background: rgba(7, 19, 40, .45); animation: lp-fade .16s ease-out; }
      .lp__panel {
        position: fixed; top: auto; left: 0; right: 0; bottom: 0; min-width: 0; max-width: none;
        max-height: 85vh; display: flex; flex-direction: column;
        border-radius: var(--radius-lg) var(--radius-lg) 0 0; border: none;
        padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom));
        animation: lp-up .2s ease-out;
      }
      .lp__head { display: flex; align-items: center; justify-content: space-between; padding: .4rem .25rem .6rem .5rem; border-bottom: 1px solid var(--line); margin-bottom: .35rem; }
      .lp__title { font-size: var(--fs-base); font-weight: var(--fw-semibold); color: var(--ink); }
      .lp__close {
        display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px;
        border: none; border-radius: 50%; background: var(--surface-2); color: var(--ink-2); cursor: pointer;
        &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      }
      .lp__list { overflow-y: auto; overscroll-behavior: contain; }
      .lp__opt { min-height: 52px; padding: .55rem .6rem; font-size: var(--fs-base); }
    }
    @keyframes lp-up { from { transform: translateY(100%); } to { transform: none; } }
    @keyframes lp-fade { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .lp__panel, .lp__backdrop { animation: none; } }
  `],
})
export class LangPickerComponent {
  readonly value = input.required<ExerciseRuntime>();
  readonly options = input.required<ExerciseRuntime[]>();
  readonly changed = output<ExerciseRuntime>();

  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('list') set listRef(ref: ElementRef<HTMLUListElement> | undefined) {
    // Focus the list as soon as it opens so arrow keys work straight away.
    if (ref) queueMicrotask(() => ref.nativeElement.focus());
  }

  readonly labels = RUNTIME_LABELS;
  readonly open = signal(false);
  readonly active = signal(0);
  /** Right-align the menu when there isn't room for it to the right of the button. */
  readonly alignEnd = signal(false);
  private host = inject(ElementRef<HTMLElement>);

  toggle(): void { this.open() ? this.close(false) : this.show(); }

  private show(): void {
    this.active.set(Math.max(0, this.options().indexOf(this.value())));
    const r = this.trigger?.nativeElement.getBoundingClientRect();
    this.alignEnd.set(!!r && r.left + 240 > window.innerWidth - 8 && r.right - 240 >= 8);
    this.open.set(true);
  }

  close(returnFocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    if (returnFocus) queueMicrotask(() => this.trigger?.nativeElement.focus());
  }

  choose(r: ExerciseRuntime): void {
    this.close(true);
    if (r !== this.value()) this.changed.emit(r);
  }

  onTriggerKey(e: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp'].includes(e.key) && !this.open()) { e.preventDefault(); this.show(); }
  }

  onListKey(e: KeyboardEvent): void {
    const n = this.options().length;
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); this.active.update(i => (i + 1) % n); break;
      case 'ArrowUp': e.preventDefault(); this.active.update(i => (i - 1 + n) % n); break;
      case 'Home': e.preventDefault(); this.active.set(0); break;
      case 'End': e.preventDefault(); this.active.set(n - 1); break;
      case 'Enter': case ' ': e.preventDefault(); this.choose(this.options()[this.active()]); break;
      case 'Escape': e.preventDefault(); this.close(true); break;
      case 'Tab': this.close(false); break;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(true); }

  /** Close when focus or a click moves outside the picker. */
  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close(false);
  }
}
