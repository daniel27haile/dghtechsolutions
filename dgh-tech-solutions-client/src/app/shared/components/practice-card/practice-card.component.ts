import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExerciseService } from '../../../core/services/exercise.service';
import { PracticeSummary, RUNTIME_LABELS } from '../../../core/models/exercise';
import { localDay } from '../../../core/utils/dates';
import { LangIconComponent } from '../lang-icon/lang-icon.component';

/**
 * "Hands-on practice" card for signed-in learners: where to pick up, progress by
 * language and the last 7 days of practice. Hidden when no exercises exist.
 */
@Component({
  selector: 'app-practice-card',
  standalone: true,
  imports: [RouterLink, LangIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <section class="pc pc--loading" aria-busy="true" aria-label="Hands-on practice"><span class="sr-only">Loading your practice…</span></section>
    } @else if (error()) {
      <section class="pc pc--note" aria-label="Hands-on practice">
        <p>Your practice summary couldn't load.</p>
        <button type="button" class="btn btn--secondary btn--sm" (click)="load()">Try again</button>
      </section>
    } @else if (summary()) {
      @let s = summary()!;
      @if (s.totals.available > 0) {
        <section class="pc" aria-labelledby="pc-title">
          <header class="pc__head">
            <h2 id="pc-title">Hands-on practice</h2>
            <span class="pc__links">
              <a routerLink="/hands-on/playground" class="pc__all">Playground</a>
              <a routerLink="/hands-on" class="pc__all">All exercises</a>
            </span>
          </header>

          @if (isNew()) {
            <div class="pc__start">
              <p>Write real code in your browser and check it instantly. Each exercise takes about 10–20 minutes.</p>
              <a [routerLink]="s.suggested ? ['/hands-on', s.suggested.slug] : ['/hands-on']" class="btn btn--primary btn--sm">Try your first exercise</a>
            </div>
          } @else {
            <div class="pc__grid">
              <!-- Next step -->
              <div class="pc__next">
                @if (s.continue; as c) {
                  <p class="pc__label">Pick up where you left off</p>
                  <a class="pc__title" [routerLink]="['/hands-on', c.slug]">{{ c.title }}</a>
                  <p class="pc__meta">
                    <app-lang-icon [runtime]="c.runtime" size="sm" /> {{ labels[c.runtime] }}
                    @if (c.lastResult; as r) { · {{ r.passed }} of {{ r.total }} tests passed last time } @else { · Tests not run yet }
                  </p>
                  <a [routerLink]="['/hands-on', c.slug]" class="btn btn--primary btn--sm">Continue</a>
                  @if (s.suggested; as n) {
                    <p class="pc__then">Up next: <a [routerLink]="['/hands-on', n.slug]">{{ n.title }}</a></p>
                  }
                } @else if (s.suggested) {
                  @let n = s.suggested;
                  <p class="pc__label">Up next</p>
                  <a class="pc__title" [routerLink]="['/hands-on', n.slug]">{{ n.title }}</a>
                  <p class="pc__meta"><app-lang-icon [runtime]="n.runtime" size="sm" /> {{ labels[n.runtime] }} · {{ n.level }} · About {{ n.estimatedMinutes }} min</p>
                  <a [routerLink]="['/hands-on', n.slug]" class="btn btn--primary btn--sm">Start</a>
                } @else {
                  <p class="pc__label">All caught up</p>
                  <p class="pc__done">You've passed every exercise available to you. New ones are added regularly.</p>
                }
              </div>

              <!-- Progress + week -->
              <div class="pc__stats">
                <p class="pc__total"><strong>{{ s.totals.passed }}</strong> of {{ s.totals.available }} exercises passed</p>
                <ul class="pc__langs">
                  @for (r of s.byRuntime; track r.runtime) {
                    <li>
                      <span class="pc__lang"><app-lang-icon [runtime]="r.runtime" size="sm" />{{ labels[r.runtime] }}</span>
                      <span class="pc__bar" role="progressbar" [attr.aria-label]="labels[r.runtime] + ' exercises passed'"
                            aria-valuemin="0" [attr.aria-valuemax]="r.total" [attr.aria-valuenow]="r.passed">
                        <span [style.width.%]="r.total ? (r.passed / r.total) * 100 : 0" [class.is-full]="r.passed === r.total"></span>
                      </span>
                      <span class="pc__count">{{ r.passed }}/{{ r.total }}</span>
                    </li>
                  }
                </ul>

                <div class="pc__week">
                  <p class="pc__label">Last 7 days</p>
                  <ol class="pc__days">
                    @for (d of days(); track d.day) {
                      <li [class.is-on]="d.checks > 0" [class.is-today]="d.isToday" [attr.aria-label]="d.label">
                        <span class="pc__dot" aria-hidden="true"></span>
                        <span class="pc__dow" aria-hidden="true">{{ d.letter }}</span>
                      </li>
                    }
                  </ol>
                  <p class="pc__weeknote">
                    @if (s.activeDays === 0) { No practice in the last 7 days. A few minutes counts. }
                    @else if (s.activeDays === 1) { You practised on 1 of the last 7 days. }
                    @else { You practised on {{ s.activeDays }} of the last 7 days. }
                  </p>
                </div>
              </div>
            </div>
          }
        </section>
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .pc {
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      padding: 1.1rem 1.25rem 1.25rem; margin-bottom: 2rem;
      @media (max-width: 560px) { padding: 1rem; }
    }
    .pc--loading { min-height: 168px; background: var(--surface); border-color: var(--surface-2); }
    .pc--note { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .pc--note p { margin: 0; color: var(--muted); font-size: var(--fs-md); }
    .pc__head {
      display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin-bottom: .9rem;
      h2 { margin: 0; font-size: var(--fs-lg); }
    }
    .pc__links { display: flex; gap: 1rem; flex-wrap: wrap; justify-content: flex-end; }
    .pc__all { font-size: var(--fs-md); font-weight: var(--fw-semibold); color: var(--brand); white-space: nowrap; &:hover { text-decoration: underline; } }
    .pc__start {
      display: flex; align-items: center; justify-content: space-between; gap: .75rem 1.5rem; flex-wrap: wrap;
      p { margin: 0; color: var(--body); font-size: var(--fs-md); max-width: 52ch; line-height: var(--lh-body); }
    }
    .pc__grid {
      display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.5rem 2.5rem;
      @media (max-width: 760px) { grid-template-columns: minmax(0, 1fr); }
    }
    .pc__label { margin: 0 0 .3rem; font-size: var(--fs-sm); font-weight: var(--fw-semibold); color: var(--muted); }
    .pc__title { display: inline-block; font-size: var(--fs-lg); font-weight: var(--fw-semibold); color: var(--ink); line-height: var(--lh-snug); &:hover { color: var(--brand); } }
    .pc__meta { margin: .25rem 0 .85rem; font-size: var(--fs-md); color: var(--muted); app-lang-icon { vertical-align: -3px; margin-right: .1rem; } }
    .pc__then { margin: .9rem 0 0; font-size: var(--fs-md); color: var(--muted); a { color: var(--brand); font-weight: var(--fw-semibold); &:hover { text-decoration: underline; } } }
    .pc__done { margin: 0; font-size: var(--fs-md); color: var(--body); line-height: var(--lh-body); }
    .pc__total { margin: 0 0 .6rem; font-size: var(--fs-md); color: var(--body); strong { font-size: var(--fs-lg); color: var(--ink); } }
    .pc__langs {
      list-style: none; margin: 0 0 1.1rem; padding: 0; display: grid; gap: .4rem;
      li { display: grid; grid-template-columns: 124px minmax(0, 1fr) 36px; align-items: center; gap: .6rem; font-size: var(--fs-sm); }
    }
    .pc__lang { display: inline-flex; align-items: center; gap: .45rem; color: var(--body); white-space: nowrap; }
    .pc__count { text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
    .pc__bar {
      height: 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden;
      span { display: block; height: 100%; background: var(--brand); border-radius: 3px; &.is-full { background: var(--success); } }
    }
    .pc__days {
      list-style: none; margin: 0; padding: 0; display: flex; gap: .45rem;
      li { display: flex; flex-direction: column; align-items: center; gap: .3rem; }
    }
    .pc__dot { width: 22px; height: 22px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--line); }
    .pc__days li.is-on .pc__dot { background: var(--success); border-color: var(--success); }
    .pc__days li.is-today .pc__dot { box-shadow: 0 0 0 2px #fff, 0 0 0 3.5px var(--ink-2); }
    .pc__dow { font-size: var(--fs-xs); color: var(--muted); }
    .pc__days li.is-today .pc__dow { color: var(--ink); font-weight: var(--fw-semibold); }
    .pc__weeknote { margin: .6rem 0 0; font-size: var(--fs-sm); color: var(--body); }
  `],
})
export class PracticeCardComponent implements OnInit {
  private api = inject(ExerciseService);
  readonly labels = RUNTIME_LABELS;
  readonly summary = signal<PracticeSummary | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);

  /** Never practised: show a single "try your first exercise" prompt instead of empty stats. */
  readonly isNew = computed(() => {
    const s = this.summary();
    return !!s && s.totals.passed === 0 && s.totals.inProgress === 0 && s.activeDays === 0;
  });

  readonly days = computed(() => {
    const today = localDay();
    return (this.summary()?.week ?? []).map(d => {
      const date = new Date(`${d.day}T12:00:00`);
      const name = date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
      const what = d.checks ? `${d.checks} ${d.checks === 1 ? 'test run' : 'test runs'}${d.passes ? `, ${d.passes} passed` : ''}` : 'no practice';
      return {
        day: d.day,
        letter: date.toLocaleDateString('en-US', { weekday: 'narrow' }),
        isToday: d.day === today,
        checks: d.checks,
        label: `${d.day === today ? 'Today, ' : ''}${name}: ${what}`,
      };
    });
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api.mySummary().subscribe({
      next: res => { this.summary.set(res.data ?? null); this.loading.set(false); },
      error: () => { this.error.set(true); this.loading.set(false); },
    });
  }
}
