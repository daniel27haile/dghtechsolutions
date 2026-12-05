import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject, input, output, signal,
} from '@angular/core';
import { ApplicationStatus } from '../../../../../core/models';

/** In-progress stages first, then outcomes — same order as the rest of the workspace. */
export const STATUS_GROUPS: { label: string; stages: ApplicationStatus[] }[] = [
  { label: 'In progress', stages: ['Preparing', 'Applied', 'Interview scheduled', 'Interviewed'] },
  { label: 'Outcome',     stages: ['Offer', 'Rejected', 'Withdrawn', 'No Response'] },
];
const ALL = STATUS_GROUPS.flatMap(g => g.stages);

/**
 * Status switcher for an application: the coloured status pill with a ⌄ that opens a menu
 * (desktop) or a bottom sheet with large rows (phones). Keyboard: arrows, Home/End,
 * Enter/Space to choose, Esc to close.
 */
@Component({
  selector: 'app-status-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button #trigger type="button" class="sp__btn" [class]="'sp__btn sp--' + slug(value())" [class.is-open]="open()"
            aria-haspopup="listbox" [attr.aria-expanded]="open()" aria-controls="sp-list" [disabled]="disabled()"
            [attr.aria-label]="'Status: ' + value() + '. Change status'" (click)="toggle()" (keydown)="onTriggerKey($event)">
      <span>{{ value() }}</span>
      <svg class="sp__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>

    @if (open()) {
      <div class="sp__backdrop" (click)="close(true)" aria-hidden="true"></div>
      <div class="sp__panel" role="dialog" aria-label="Change status">
        <div class="sp__head">
          <span class="sp__title">Change status</span>
          <button type="button" class="sp__close" aria-label="Close" (click)="close(true)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <ul #list id="sp-list" class="sp__list" role="listbox" tabindex="-1" aria-label="Statuses"
            [attr.aria-activedescendant]="'sp-opt-' + active()" (keydown)="onListKey($event)">
          @for (g of groups; track g.label) {
            <li class="sp__group" role="presentation">{{ g.label }}</li>
            @for (s of g.stages; track s) {
              <li [id]="'sp-opt-' + index(s)" role="option" class="sp__opt" [class.is-active]="active() === index(s)"
                  [class.is-selected]="s === value()" [attr.aria-selected]="s === value()"
                  (click)="choose(s)" (mousemove)="active.set(index(s))">
                <span class="sp__dot" [class]="'sp__dot sp--' + slug(s)" aria-hidden="true"></span>
                <span class="sp__name">{{ s }}</span>
                @if (s === value()) {
                  <svg class="sp__tick" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                }
              </li>
            }
          }
        </ul>
      </div>
    }
  `,
  styles: [`
    :host { position: relative; display: inline-block; }
    .sp__btn {
      display: inline-flex; align-items: center; gap: .35rem; padding: .3rem .55rem .3rem .8rem; border: 1px solid transparent;
      border-radius: 999px; font: inherit; font-size: var(--fs-md); font-weight: 700; cursor: pointer; white-space: nowrap;
      transition: box-shadow var(--transition), border-color var(--transition);
      &:hover:not(:disabled) { border-color: currentColor; }
      &.is-open { box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .15); border-color: currentColor; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      &:disabled { opacity: .6; cursor: progress; }
    }
    .sp__chev { opacity: .8; transition: transform var(--transition); }
    .sp__btn.is-open .sp__chev { transform: rotate(180deg); }

    /* Status colours (pill background + text; dots use the text colour) */
    .sp--preparing           { background: #f1f5f9; color: #475569; }
    .sp--applied             { background: #eff6ff; color: #154ab5; }
    .sp--interview-scheduled { background: #f5f3ff; color: #6d28d9; }
    .sp--interviewed         { background: #eef2ff; color: #4338ca; }
    .sp--offer               { background: #f0fdf4; color: #166534; }
    .sp--rejected            { background: #fee2e2; color: #991b1b; }
    .sp--withdrawn           { background: #f1f5f9; color: #4b5563; }
    .sp--no-response         { background: #f1f5f9; color: #4b5563; }
    .sp__dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; background: currentColor !important; }

    /* Desktop: menu under the pill */
    .sp__backdrop { position: fixed; inset: 0; z-index: 40; }
    .sp__panel {
      position: absolute; top: calc(100% + 6px); right: 0; z-index: 41; min-width: 230px;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      box-shadow: var(--shadow-lg); padding: .35rem; animation: sp-in .14s ease-out;
    }
    .sp__head { display: none; }
    .sp__list { list-style: none; margin: 0; padding: 0; outline: none; }
    .sp__group {
      padding: .55rem .6rem .25rem; font-size: var(--fs-xs); font-weight: 600; color: var(--muted);
      & + .sp__opt { margin-top: 0; }
    }
    .sp__group:not(:first-child) { margin-top: .25rem; border-top: 1px solid var(--line); padding-top: .65rem; }
    .sp__opt {
      display: flex; align-items: center; gap: .65rem; padding: .5rem .6rem; border-radius: var(--radius-sm);
      cursor: pointer; font-size: var(--fs-md); font-weight: 500; color: var(--ink-2);
      &.is-active { background: var(--surface-2); }
      &.is-selected { color: var(--ink); font-weight: 600; }
    }
    .sp__name { flex: 1; }
    .sp__tick { color: var(--brand); }
    .sp__list:focus-visible .sp__opt.is-active { box-shadow: inset 0 0 0 2px var(--brand); }
    @keyframes sp-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }

    /* Phones: bottom sheet with large, readable rows */
    @media (max-width: 640px) {
      .sp__backdrop { background: rgba(7, 19, 40, .45); animation: sp-fade .16s ease-out; }
      .sp__panel {
        position: fixed; top: auto; left: 0; right: 0; bottom: 0; min-width: 0; max-height: 85vh; overflow-y: auto;
        border-radius: var(--radius-lg) var(--radius-lg) 0 0; border: none;
        padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom));
        animation: sp-up .2s ease-out;
      }
      .sp__head {
        display: flex; align-items: center; justify-content: space-between;
        padding: .4rem .25rem .6rem .5rem; border-bottom: 1px solid var(--line); margin-bottom: .2rem;
      }
      .sp__title { font-size: var(--fs-lg); font-weight: 600; color: var(--ink); }
      .sp__close {
        display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px;
        border: none; border-radius: 50%; background: var(--surface-2); color: var(--ink-2); cursor: pointer;
      }
      .sp__group { font-size: var(--fs-sm); padding-left: .5rem; }
      .sp__opt { min-height: 52px; padding: .55rem .6rem; font-size: 1.0625rem; }
      .sp__dot { width: 12px; height: 12px; }
    }
    @keyframes sp-up { from { transform: translateY(100%); } to { transform: none; } }
    @keyframes sp-fade { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .sp__panel, .sp__backdrop { animation: none; } }
  `],
})
export class StatusPickerComponent {
  readonly value = input.required<ApplicationStatus>();
  readonly disabled = input(false);
  readonly changed = output<ApplicationStatus>();

  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('list') set listRef(ref: ElementRef<HTMLUListElement> | undefined) {
    if (ref) queueMicrotask(() => ref.nativeElement.focus());
  }

  readonly groups = STATUS_GROUPS;
  readonly open = signal(false);
  readonly active = signal(0);
  private host = inject(ElementRef<HTMLElement>);

  index(s: ApplicationStatus): number { return ALL.indexOf(s); }
  slug(s: string): string { return s.toLowerCase().replace(/\s+/g, '-'); }

  toggle(): void { this.open() ? this.close(false) : this.show(); }

  private show(): void {
    this.active.set(Math.max(0, ALL.indexOf(this.value())));
    this.open.set(true);
  }

  close(returnFocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    if (returnFocus) queueMicrotask(() => this.trigger?.nativeElement.focus());
  }

  choose(s: ApplicationStatus): void {
    this.close(true);
    if (s !== this.value()) this.changed.emit(s);
  }

  onTriggerKey(e: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp'].includes(e.key) && !this.open()) { e.preventDefault(); this.show(); }
  }

  onListKey(e: KeyboardEvent): void {
    const n = ALL.length;
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); this.active.update(i => (i + 1) % n); break;
      case 'ArrowUp': e.preventDefault(); this.active.update(i => (i - 1 + n) % n); break;
      case 'Home': e.preventDefault(); this.active.set(0); break;
      case 'End': e.preventDefault(); this.active.set(n - 1); break;
      case 'Enter': case ' ': e.preventDefault(); this.choose(ALL[this.active()]); break;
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
