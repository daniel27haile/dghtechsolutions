import { AfterViewInit, Component, ElementRef, HostListener, ViewChild, input, output } from '@angular/core';
import { OFFER_NEXT_STEPS } from '../../../core/utils/offer';

interface Piece { left: number; delay: number; duration: number; drift: number; rotate: number; color: string; w: number; h: number; }

const COLORS = ['#1b5bd9', '#0b1b34', '#15803d', '#d98a00', '#c8341e', '#7c3aed'];

/**
 * Shown once, right after an application is marked as an offer: a short celebration,
 * a sincere note and the practical steps before saying yes.
 */
@Component({
  selector: 'app-offer-celebration',
  standalone: true,
  template: `
    <div class="oc" (click)="closed.emit()">
      @if (!reducedMotion) {
        <div class="oc__confetti" aria-hidden="true">
          @for (p of pieces; track $index) {
            <span [style.left.%]="p.left" [style.background]="p.color" [style.width.px]="p.w" [style.height.px]="p.h"
                  [style.animation-delay.ms]="p.delay" [style.animation-duration.ms]="p.duration"
                  [style.--drift.px]="p.drift" [style.--rot.deg]="p.rotate"></span>
          }
        </div>
      }
      <div class="oc__card" role="dialog" aria-modal="true" aria-labelledby="oc-title" (click)="$event.stopPropagation()">
        <svg class="oc__icon" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>
        </svg>
        <h2 id="oc-title">Congratulations, you got the offer!</h2>
        <p class="oc__role">{{ jobTitle() }} · {{ company() }}</p>
        <p class="oc__msg">
          Every application, interview and follow-up led to this. Take a moment to enjoy it; you earned it.
        </p>

        <h3>Before you say yes</h3>
        <ol class="oc__steps">
          @for (s of steps; track s.title) {
            <li><strong>{{ s.title }}.</strong> {{ s.detail }}</li>
          }
        </ol>

        @if (otherOpen() > 0) {
          <p class="oc__note">
            You still have {{ otherOpen() }} other application{{ otherOpen() === 1 ? '' : 's' }} in progress.
            Once you accept, mark {{ otherOpen() === 1 ? 'it' : 'them' }} as Withdrawn so the reminders stop.
          </p>
        }

        <p class="oc__wish">Wishing you a great start at {{ company() }}.</p>
        <button #done type="button" class="btn btn--primary" (click)="closed.emit()">Thank you</button>
      </div>
    </div>
  `,
  styles: [`
    .oc {
      position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 1rem;
      background: rgba(11, 27, 52, .45); overflow-y: auto;
    }
    .oc__card {
      position: relative; z-index: 1; width: 100%; max-width: 480px; padding: 1.75rem 1.75rem 1.5rem;
      background: #fff; border-radius: 14px; box-shadow: 0 24px 60px rgba(11, 27, 52, .28);
      animation: oc-in .28s ease-out both;
      h2 { margin: .5rem 0 .25rem; font-size: var(--fs-2xl); font-weight: var(--fw-bold); color: var(--ink); line-height: 1.25; }
      h3 { margin: 1.25rem 0 .5rem; font-size: var(--fs-base); font-weight: 600; color: var(--ink); }
      .btn { width: 100%; margin-top: 1.1rem; }
    }
    @media (max-width: 480px) { .oc__card { padding: 1.5rem 1.25rem 1.25rem; } }
    .oc__icon { color: var(--success); display: block; }
    .oc__role { margin: 0; font-size: var(--fs-base); font-weight: 600; color: var(--body); }
    .oc__msg { margin: .75rem 0 0; color: var(--body); line-height: 1.6; }
    .oc__steps {
      margin: 0; padding-left: 1.2rem; list-style: decimal; display: grid; gap: .45rem; color: var(--body); font-size: var(--fs-md); line-height: 1.5;
      li::marker { color: var(--muted); font-weight: 600; }
      strong { color: var(--ink); font-weight: 600; }
    }
    .oc__note {
      margin: 1rem 0 0; padding: .65rem .8rem; border-radius: 8px; background: var(--surface); border: 1px solid var(--line);
      font-size: var(--fs-md); color: var(--body); line-height: 1.5;
    }
    .oc__wish { margin: 1rem 0 0; font-weight: 600; color: var(--ink); }

    /* A short burst, once (skipped when reduced motion is preferred). */
    .oc__confetti { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
    .oc__confetti span {
      position: absolute; top: -16px; border-radius: 2px; opacity: 0;
      animation-name: oc-fall; animation-timing-function: cubic-bezier(.25, .6, .45, 1); animation-fill-mode: forwards;
    }
    @keyframes oc-fall {
      0%   { opacity: 1; transform: translate(0, 0) rotate(0); }
      85%  { opacity: 1; }
      100% { opacity: 0; transform: translate(var(--drift), 105vh) rotate(var(--rot)); }
    }
    @keyframes oc-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .oc__card { animation: none; } }
  `],
})
export class OfferCelebrationComponent implements AfterViewInit {
  company = input.required<string>();
  jobTitle = input.required<string>();
  otherOpen = input(0);
  closed = output<void>();

  @ViewChild('done') doneBtn?: ElementRef<HTMLButtonElement>;

  readonly steps = OFFER_NEXT_STEPS;
  readonly reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly pieces: Piece[] = Array.from({ length: 70 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 500,
    duration: 1700 + Math.random() * 1300,
    drift: (Math.random() - 0.5) * 160,
    rotate: (Math.random() - 0.5) * 900,
    color: COLORS[i % COLORS.length],
    w: 6 + Math.round(Math.random() * 4),
    h: 9 + Math.round(Math.random() * 6),
  }));

  ngAfterViewInit(): void { this.doneBtn?.nativeElement.focus(); }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.closed.emit(); }
}
