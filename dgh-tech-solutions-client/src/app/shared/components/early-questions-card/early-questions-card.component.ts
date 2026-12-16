import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExerciseService } from '../../../core/services/exercise.service';
import { EarlyQuestions, LEVEL_LABELS } from '../../../core/models/exercise';

/** Under this much time left, a card turns amber. */
export const SOON_MS = 3 * 60 * 60 * 1000;

/** "18 h left", "2 h 5 min left", "45 min left", or "Locking now" (at or past the time). */
export function timeLeftLabel(atIso: string, now: number): string {
  const ms = Date.parse(atIso) - now;
  if (ms <= 60_000) return 'Locking now';
  const totalMin = Math.floor(ms / 60_000);
  const h = Math.floor(totalMin / 60), m = totalMin % 60;
  if (h >= 3) return `${h} h left`;
  if (h >= 1) return m ? `${h} h ${m} min left` : `${h} h left`;
  return `${m} min left`;
}

/**
 * "Practise before they lock": the questions the learner opened early from search that still need
 * practice (3 tries or a pass within 24 hours), with the time left, plus a note for a day about any
 * that locked again. Practised questions leave the list and stay open inside their level.
 * Hidden when there is nothing to show.
 */
@Component({
  selector: 'app-early-questions-card',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data(); as d) {
      @if (d.open.length || d.lockedAgain.length) {
        <section class="eq" aria-labelledby="eq-title">
          <header class="eq__head">
            <h2 id="eq-title">Practice before they lock</h2>
            <a routerLink="/hands-on" class="eq__all">Find more questions</a>
          </header>
          @if (d.open.length) {
            <p class="eq__intro">You opened these early. Give each one {{ d.practiseAttempts }} tries or a pass before its time runs out, and it stays open for good.</p>
            <ul class="eq__list">
              @for (q of d.open; track q.slug) {
                @let soon = isSoon(q.at);
                <li class="eq__item" [class.is-soon]="soon">
                  <div class="eq__main">
                    <a class="eq__title" [routerLink]="['/hands-on', q.slug]">{{ q.title }}</a>
                    <span class="eq__meta">
                      <span class="eq__chip">{{ levels[q.level] }}</span>
                      @if (q.folder) { <span>{{ q.folder.title }}</span> }
                    </span>
                  </div>
                  <div class="eq__state">
                    <span class="eq__time" [class.is-soon]="soon">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                      {{ timeLeft(q.at) }}
                    </span>
                    <span class="eq__tries" role="progressbar" [attr.aria-label]="'Tries on ' + q.title"
                          aria-valuemin="0" [attr.aria-valuemax]="d.practiseAttempts" [attr.aria-valuenow]="q.attempts">
                      @for (n of tries(d.practiseAttempts); track n) { <span class="eq__try" [class.is-on]="n < q.attempts"></span> }
                      <span class="eq__count">{{ q.attempts }} of {{ d.practiseAttempts }} tries</span>
                    </span>
                  </div>
                  <a class="btn btn--primary btn--sm" [routerLink]="['/hands-on', q.slug]">{{ q.attempts ? 'Continue' : 'Start' }}</a>
                </li>
              }
            </ul>
          }
          @for (q of d.lockedAgain; track q.slug) {
            <p class="eq__gone">
              <strong>{{ q.title }}</strong> locked again: it wasn't practiced within 24 hours.
              <a routerLink="/hands-on">Request it again from search</a>; your earlier work is kept.
            </p>
          }
        </section>
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .eq {
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      padding: 1.1rem 1.25rem 1.25rem; margin-bottom: 2rem;
      @media (max-width: 560px) { padding: 1rem; }
    }
    .eq__head {
      display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin-bottom: .4rem;
      h2 { margin: 0; font-size: var(--fs-lg); }
    }
    .eq__all { font-size: var(--fs-sm); font-weight: var(--fw-medium); }
    .eq__intro { margin: 0 0 .85rem; color: var(--muted); font-size: var(--fs-sm); }
    .eq__list { list-style: none; margin: 0; padding: 0; display: grid; gap: .6rem; }
    .eq__item {
      display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: .5rem 1rem;
      padding: .75rem .9rem; border: 1px solid var(--line); border-radius: var(--radius);
      &.is-soon { background: #fffbeb; border-color: #fcd34d; }
      @media (max-width: 640px) { grid-template-columns: 1fr; }
    }
    .eq__main { display: flex; flex-direction: column; gap: .25rem; min-width: 0; }
    .eq__title { font-weight: var(--fw-semibold); color: var(--ink); text-decoration: none; &:hover { color: var(--brand); text-decoration: underline; } }
    .eq__meta { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .6rem; font-size: var(--fs-xs); color: var(--muted); }
    .eq__chip { padding: .1rem .45rem; border-radius: 999px; background: var(--surface); border: 1px solid var(--line); color: var(--body); font-weight: var(--fw-medium); }
    .eq__state { display: flex; flex-direction: column; align-items: flex-end; gap: .3rem; @media (max-width: 640px) { align-items: flex-start; } }
    .eq__time {
      display: inline-flex; align-items: center; gap: .3rem; font-size: var(--fs-sm); font-weight: var(--fw-semibold); color: var(--ink);
      &.is-soon { color: #b45309; }
    }
    .eq__tries { display: inline-flex; align-items: center; gap: .25rem; }
    .eq__try { width: .55rem; height: .55rem; border-radius: 50%; background: var(--surface-2); border: 1px solid var(--line); &.is-on { background: var(--success); border-color: var(--success); } }
    .eq__count { margin-left: .3rem; font-size: var(--fs-xs); color: var(--muted); }
    .eq__gone { margin: .75rem 0 0; font-size: var(--fs-sm); color: var(--body); padding: .55rem .75rem; background: var(--surface); border-radius: var(--radius); }
  `],
})
export class EarlyQuestionsCardComponent implements OnInit {
  private api = inject(ExerciseService);
  readonly levels = LEVEL_LABELS;
  readonly data = signal<EarlyQuestions | null>(null);
  /** The clock the countdowns use; ticks every minute. */
  readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    // Quietly hidden if it can't load: the rest of the page doesn't depend on it.
    this.api.myEarly().subscribe({ next: r => this.data.set(r.data ?? null), error: () => this.data.set(null) });
  }

  timeLeft(at: string): string { return timeLeftLabel(at, this.now()); }
  isSoon(at: string): boolean { return Date.parse(at) - this.now() < SOON_MS; }
  tries(n: number): number[] { return Array.from({ length: n }, (_, i) => i); }
}
