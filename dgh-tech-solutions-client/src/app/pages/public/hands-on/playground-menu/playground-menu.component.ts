import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ExerciseRuntime, Playground, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';

interface NewOption { runtime: ExerciseRuntime; label: string; note: string; }

/** Languages a new playground can start in, in hands-on order, each with what it's for. */
export const NEW_PLAYGROUND_OPTIONS: NewOption[] = [
  { runtime: 'javascript', label: RUNTIME_LABELS.javascript, note: 'Functions, arrays, async' },
  { runtime: 'typescript', label: RUNTIME_LABELS.typescript, note: 'Typed code, checked as you type' },
  { runtime: 'python', label: RUNTIME_LABELS.python, note: 'With NumPy, pandas and Matplotlib' },
  { runtime: 'web', label: RUNTIME_LABELS.web, note: 'A page with a live preview' },
  { runtime: 'react', label: RUNTIME_LABELS.react, note: 'Components with a live preview' },
  { runtime: 'sql', label: RUNTIME_LABELS.sql, note: 'Your own tables and queries' },
  { runtime: 'design', label: RUNTIME_LABELS.design, note: 'Draw an architecture' },
];

/**
 * The hands-on page's "Playground" menu: start a new playground in any language, reopen a
 * recent one, or (signed out) learn that signing in keeps them. A dropdown on wide screens,
 * a bottom sheet on phones.
 */
@Component({
  selector: 'app-playground-menu',
  standalone: true,
  imports: [RouterLink, DatePipe, LangIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="btn btn--primary pm__btn" aria-haspopup="menu" [attr.aria-expanded]="open()" aria-controls="pm-panel"
            (click)="toggle()" (keydown.arrowdown)="openAndFocus($event)">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/></svg>
      Playground
      <svg class="pm__chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>

    @if (open()) {
      <div class="pm__backdrop" (click)="close()" aria-hidden="true"></div>
      <div class="pm__panel" id="pm-panel" role="menu" aria-label="Playground" (keydown)="onKey($event)">
        <div class="pm__intro">
          <strong>Code playground</strong>
          <span>Write and run your own code in the browser. No tests, nothing to install.</span>
        </div>

        <p class="pm__label" id="pm-new">Start a new playground</p>
        <div class="pm__grid" role="group" aria-labelledby="pm-new">
          @for (o of options; track o.runtime) {
            <a class="pm__item" role="menuitem" [routerLink]="['/hands-on/playground']" [queryParams]="{ lang: o.runtime }" (click)="close()">
              <app-lang-icon [runtime]="o.runtime" size="lg" />
              <span class="pm__text">
                <span class="pm__name">{{ o.label }}</span>
                <span class="pm__note">{{ o.note }}</span>
              </span>
            </a>
          }
        </div>

        <div class="pm__mine">
          @if (signedIn()) {
            <p class="pm__label" id="pm-mine">Your playgrounds</p>
            @if (recent().length) {
              <div role="group" aria-labelledby="pm-mine">
                @for (p of recent(); track p._id) {
                  <a class="pm__item pm__item--row" role="menuitem" [routerLink]="['/hands-on/playground', p._id]" (click)="close()">
                    <app-lang-icon [runtime]="p.runtime" size="sm" />
                    <span class="pm__name pm__name--clip">{{ p.title }}</span>
                    <span class="pm__date">{{ p.updatedAt | date: 'MMM d' }}</span>
                  </a>
                }
              </div>
              @if (playgrounds().length > recent().length) {
                <p class="pm__more">{{ playgrounds().length - recent().length }} more in the playground's "Your playgrounds" list</p>
              }
            } @else {
              <p class="pm__empty">Playgrounds you save appear here.</p>
            }
          } @else {
            <p class="pm__empty">
              <a routerLink="/login" [queryParams]="{ returnUrl: '/hands-on' }" role="menuitem" (click)="close()">Sign in</a>
              to save playgrounds and open them on any device.
            </p>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    :host { position: relative; display: inline-block; }
    .pm__btn { gap: .5rem; }
    .pm__chev { margin-left: .1rem; transition: transform var(--transition); }
    [aria-expanded="true"] .pm__chev { transform: rotate(180deg); }
    .pm__backdrop { position: fixed; inset: 0; z-index: 60; }
    .pm__panel {
      position: absolute; right: 0; top: calc(100% + .5rem); z-index: 61; width: min(560px, calc(100vw - 2rem));
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      box-shadow: 0 12px 32px rgba(15, 23, 42, .14), 0 2px 6px rgba(15, 23, 42, .06); padding: .5rem;
    }
    .pm__intro { display: flex; flex-direction: column; gap: .15rem; padding: .6rem .7rem .75rem; border-bottom: 1px solid var(--line); margin-bottom: .35rem; }
    .pm__intro strong { color: var(--ink); font-size: var(--fs-md); }
    .pm__intro span { color: var(--muted); font-size: var(--fs-sm); }
    .pm__label { margin: .55rem .7rem .3rem; font-size: var(--fs-sm); font-weight: var(--fw-semibold); color: var(--ink-2); }
    .pm__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .1rem; }
    .pm__item {
      display: flex; align-items: center; gap: .7rem; padding: .55rem .7rem; border-radius: var(--radius-sm); color: inherit; text-decoration: none; min-width: 0;
    }
    .pm__item:hover, .pm__item:focus-visible { background: var(--surface); outline: none; }
    .pm__item:hover .pm__name, .pm__item:focus-visible .pm__name { color: var(--brand); }
    .pm__item:focus-visible { box-shadow: inset 0 0 0 2px var(--brand); }
    .pm__text { display: flex; flex-direction: column; min-width: 0; }
    .pm__name { font-weight: var(--fw-semibold); color: var(--ink); font-size: var(--fs-md); }
    .pm__name--clip { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pm__note { font-size: var(--fs-xs); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pm__item--row { padding: .45rem .7rem; }
    .pm__date { flex-shrink: 0; font-size: var(--fs-xs); color: var(--muted); }
    .pm__mine { border-top: 1px solid var(--line); margin-top: .35rem; padding-top: .1rem; }
    .pm__empty, .pm__more { margin: .4rem .7rem .55rem; font-size: var(--fs-sm); color: var(--muted); }
    .pm__empty a { color: var(--brand); font-weight: var(--fw-semibold); }
    @media (max-width: 640px) {
      .pm__backdrop { background: rgba(15, 23, 42, .4); }
      .pm__panel {
        position: fixed; left: 0; right: 0; bottom: 0; top: auto; width: auto; max-height: 85vh; overflow: auto;
        border-radius: var(--radius-md) var(--radius-md) 0 0; padding-bottom: calc(.75rem + env(safe-area-inset-bottom));
      }
      .pm__grid { grid-template-columns: minmax(0, 1fr); }
    }
  `],
})
export class PlaygroundMenuComponent {
  /** The learner's saved playgrounds, newest first (empty when signed out). */
  readonly playgrounds = input<Playground[]>([]);
  readonly signedIn = input(false);

  readonly options = NEW_PLAYGROUND_OPTIONS;
  readonly open = signal(false);
  readonly recent = computed(() => this.playgrounds().slice(0, 5));
  private host: ElementRef<HTMLElement> = inject(ElementRef);

  toggle(): void { this.open() ? this.close() : this.openAndFocus(); }

  openAndFocus(e?: Event): void {
    e?.preventDefault();
    this.open.set(true);
    setTimeout(() => this.items()[0]?.focus());
  }

  close(returnFocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    if (returnFocus) this.host.nativeElement.querySelector<HTMLElement>('.pm__btn')?.focus();
  }

  private items(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }

  /** Arrow keys move between items; Home / End jump; Escape closes and returns to the button. */
  onKey(e: KeyboardEvent): void {
    const items = this.items();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); this.close(true); }
    else if (e.key === 'Tab') this.close();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.close(true); }
}
