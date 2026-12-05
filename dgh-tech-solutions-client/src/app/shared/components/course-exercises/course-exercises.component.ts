import { ChangeDetectionStrategy, Component, OnChanges, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExerciseService } from '../../../core/services/exercise.service';
import { ExerciseSummary, RUNTIME_LABELS } from '../../../core/models/exercise';
import { LangIconComponent } from '../lang-icon/lang-icon.component';

/**
 * A course's hands-on coding exercises. Renders nothing when the course has none.
 * - variant "detail" (course page): lists them as part of what enrollment includes.
 * - variant "learn" (course player): links straight in, with the learner's status.
 */
@Component({
  selector: 'app-course-exercises',
  standalone: true,
  imports: [RouterLink, LangIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      @if (variant() === 'learn') {
        <!-- Course player sidebar: compact rows that match the lesson list -->
        <div class="cxn" role="group" aria-labelledby="cxn-title">
          <p class="cxn__title" id="cxn-title"><span>Practice</span>Hands-on exercises</p>
          <ul>
            @for (e of items(); track e._id) {
              <li>
                <a class="cxn__row" [routerLink]="['/hands-on', e.slug]">
                  <app-lang-icon [runtime]="e.runtime" size="sm" />
                  <span class="cxn__name">{{ e.title }}</span>
                  @if (e.status === 'PASSED') {
                    <span class="cxn__done" title="Passed"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span class="sr-only">Passed</span></span>
                  } @else if (e.status === 'IN_PROGRESS') {
                    <span class="cxn__wip" title="In progress"><span class="sr-only">In progress</span></span>
                  }
                </a>
              </li>
            }
          </ul>
        </div>
      } @else {
        <section class="cx" aria-labelledby="cx-title">
          <h2 id="cx-title">Hands-on exercises</h2>
          <p class="cx__sub">{{ items().length }} coding {{ items().length === 1 ? 'exercise' : 'exercises' }} that run in your browser, with instant tests.</p>
          <ul class="cx__list">
            @for (e of items(); track e._id) {
              <li>
                <a class="cx__row" [routerLink]="['/hands-on', e.slug]">
                  <app-lang-icon [runtime]="e.runtime" size="lg" />
                  <span class="cx__main">
                    <strong>{{ e.title }}</strong>
                    <span>{{ labels[e.runtime] }} · {{ e.level }} · About {{ e.estimatedMinutes }} min</span>
                  </span>
                  @if (e.status === 'PASSED') { <span class="badge badge--success">Passed</span> }
                  @else if (e.status === 'IN_PROGRESS') { <span class="badge badge--primary">In progress</span> }
                  @else if (e.access === 'enrolled') {
                    <span class="cx__lock">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
                      With enrollment
                    </span>
                  } @else { <span class="cx__free">Free</span> }
                  <svg class="cx__go" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
                </a>
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  styles: [`
    :host { display: block; }
    /* Course page: matches the page's sections (.cd-sec) */
    .cx { padding: 2.5rem 0; border-bottom: 1px solid var(--line); scroll-margin-top: 140px; h2 { margin: 0 0 .3rem; } }
    .cx__sub { margin: 0 0 1rem; color: var(--muted); font-size: var(--fs-md); }
    .cx__list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line); border-radius: var(--radius-md); overflow: hidden; background: #fff; }
    .cx__list li + li { border-top: 1px solid var(--line); }
    .cx__row {
      display: flex; align-items: center; gap: .85rem; padding: .8rem 1rem; color: inherit; transition: background var(--transition);
      &:hover { background: var(--surface); strong { color: var(--brand); } }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    }
    .cx__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .1rem;
      strong { color: var(--ink); font-size: var(--fs-base); transition: color var(--transition); }
      span { font-size: var(--fs-sm); color: var(--muted); } }
    .cx__lock { display: inline-flex; align-items: center; gap: .3rem; font-size: var(--fs-xs); font-weight: 600; color: var(--muted); white-space: nowrap;
      @media (max-width: 480px) { font-size: 0; gap: 0; } }
    .cx__free { font-size: var(--fs-xs); font-weight: 600; color: var(--self); }
    .cx__go { color: var(--subtle); flex-shrink: 0; }

    /* Course player sidebar: same rhythm as the lesson list (.lx-mod / .lx-les) */
    .cxn { margin: 1.5rem 0 1.25rem; padding-top: 1.25rem; border-top: 1px solid var(--line); ul { list-style: none; margin: 0; padding: 0; } }
    .cxn__title { margin: 0 0 .4rem; padding: 0 .5rem; font-size: .875rem; font-weight: 600; color: var(--ink); line-height: 1.35;
      span { display: block; font-size: .7rem; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin-bottom: .1rem; } }
    .cxn__row {
      display: flex; align-items: center; gap: .6rem; padding: .55rem .5rem; border-radius: var(--radius-sm);
      font-size: .875rem; color: var(--body);
      &:hover { background: var(--surface); color: var(--ink); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    }
    .cxn__name { flex: 1; min-width: 0; line-height: 1.35; }
    .cxn__done { width: 18px; height: 18px; flex-shrink: 0; border-radius: 50%; background: var(--self); color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .cxn__wip { width: 9px; height: 9px; margin: 0 4px; flex-shrink: 0; border-radius: 50%; background: var(--brand); }
  `],
})
export class CourseExercisesComponent implements OnChanges {
  readonly courseId = input.required<string>();
  readonly variant = input<'detail' | 'learn'>('detail');

  private api = inject(ExerciseService);
  readonly labels = RUNTIME_LABELS;
  readonly items = signal<ExerciseSummary[]>([]);

  ngOnChanges(): void {
    const id = this.courseId();
    if (!id) { this.items.set([]); return; }
    this.api.list({ course: id }).subscribe({
      next: res => this.items.set(res.data ?? []),
      error: () => this.items.set([]),
    });
  }
}
