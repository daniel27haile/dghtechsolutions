import { Component, OnInit, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Enrollment } from '../../../../core/models';
import { MyLearningService } from '../../../../core/services/my-learning.service';
import { CourseCoverComponent } from '../../../../shared/components/course-cover/course-cover.component';
import { PracticeCardComponent } from '../../../../shared/components/practice-card/practice-card.component';

@Component({
  selector: 'app-workspace-courses',
  standalone: true,
  imports: [RouterLink, DatePipe, CourseCoverComponent, PracticeCardComponent],
  template: `
    <div class="wc">
      <header class="wc__head">
        <div>
          <h1>My Courses</h1>
          <p>Your live classes and self-paced courses in one place.</p>
        </div>
        <a routerLink="/resources" class="btn btn--secondary btn--sm">Browse courses</a>
      </header>

      <app-practice-card />

      @if (loading()) {
        <div class="wc__loading"><span class="spinner"></span></div>
      } @else if (error() && rows().length === 0) {
        <div class="wc__empty" role="alert">
          <h2>Your courses couldn't load</h2>
          <p>Check your connection and try again.</p>
          <button type="button" class="btn btn--secondary" (click)="retry()">Try again</button>
        </div>
      } @else if (rows().length === 0) {
        <div class="wc__empty">
          <h2>You haven't enrolled in a course yet</h2>
          <p>Explore self-paced courses you can start today, or join an upcoming live class.</p>
          <div class="wc__empty-actions">
            <a routerLink="/resources" [queryParams]="{ format: 'self-paced' }" class="btn btn--primary">Self-paced courses</a>
            <a routerLink="/resources" [queryParams]="{ format: 'live' }" class="btn btn--secondary">Live classes</a>
          </div>
        </div>
      } @else {
        @if (live().length) {
          <section class="wc__group">
            <h2><span class="fmt fmt--live">Live classes</span></h2>
            <div class="wc__list">
              @for (e of live(); track e._id) {
                <article class="row">
                  <app-course-cover class="row__cover" [src]="e.course?.thumbnailUrl || ''" [alt]="e.courseTitle" [title]="e.courseTitle" [category]="e.course?.category || ''" [compact]="true" />
                  <div class="row__main">
                    <h3><a [routerLink]="['/learn', e.courseSlug]">{{ e.courseTitle }}</a></h3>
                    <p class="row__meta">
                      {{ e.cohort?.label || e.cohortLabel }}
                      @if (e.cohort?.schedule) { · {{ e.cohort?.schedule }} {{ e.cohort?.timezone }} }
                    </p>
                    @if (startsIn(e); as s) { <p class="row__when" [class.is-soon]="s.soon">{{ s.text }}</p> }
                  </div>
                  <div class="row__side">
                    @if (e.cohort?.startDate || e.cohortStartDate) {
                      <div class="row__date">
                        <span>{{ (e.cohort?.startDate || e.cohortStartDate) | date:'MMM' }}</span>
                        <strong>{{ (e.cohort?.startDate || e.cohortStartDate) | date:'d' }}</strong>
                      </div>
                    }
                    <a [routerLink]="['/learn', e.courseSlug]" class="btn btn--secondary btn--sm">Class details</a>
                  </div>
                </article>
              }
            </div>
            <p class="wc__note">The joining link for each class appears on its class details page before the first session.</p>
          </section>
        }

        @if (selfPaced().length) {
          <section class="wc__group">
            <h2><span class="fmt fmt--self">Self-paced</span></h2>
            <div class="wc__list">
              @for (e of selfPaced(); track e._id) {
                <article class="row">
                  <app-course-cover class="row__cover" [src]="e.course?.thumbnailUrl || ''" [alt]="e.courseTitle" [title]="e.courseTitle" [category]="e.course?.category || ''" [compact]="true" />
                  <div class="row__main">
                    <h3><a [routerLink]="['/learn', e.courseSlug]">{{ e.courseTitle }}</a></h3>
                    <p class="row__meta">
                      @if (e.lastAccessedAt) { Last studied {{ e.lastAccessedAt | date:'MMM d' }} } @else { Enrolled {{ e.activatedAt | date:'MMM d, y' }} }
                      @if (e.course?.selfPaced?.durationHours) { · {{ e.course?.selfPaced?.durationHours }} hours }
                    </p>
                    <div class="row__progress" [attr.data-status]="e.progressPercent === 100 ? 'done' : e.progressPercent ? 'going' : 'new'"
                         role="progressbar" [attr.aria-valuenow]="e.progressPercent || 0" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="e.courseTitle + ' progress'">
                      <span class="row__bar"><span [style.width.%]="e.progressPercent || 0"></span></span>
                      <span>{{ e.progressPercent === 100 ? 'Completed' : e.progressPercent ? e.progressPercent + '% complete' : 'Not started' }}</span>
                    </div>
                  </div>
                  <div class="row__side">
                    <a [routerLink]="['/learn', e.courseSlug]" class="btn btn--primary btn--sm">
                      {{ e.progressPercent === 100 ? 'Review' : e.progressPercent ? 'Continue' : 'Start' }}
                    </a>
                  </div>
                </article>
              }
            </div>
          </section>
        }
      }
    </div>
  `,
  styles: [`
    .wc { padding: 1.25rem 1.75rem 3rem; }   /* same frame as My Library */
    @media (max-width: 640px) { .wc { padding: 1.25rem 1rem 2rem; } }
    .wc__head {
      display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; margin-bottom: 1.75rem; flex-wrap: wrap;
      h1 { font-family: var(--font-display); font-size: var(--fs-3xl); font-weight: var(--fw-bold); color: var(--ink); margin: 0 0 .25rem; }
      p { margin: 0; color: var(--muted); font-size: var(--fs-base); }
    }
    .wc__loading { padding: 3rem; text-align: center; }
    .wc__empty {
      text-align: center; padding: 3rem 1.5rem; background: #fff;
      border: 1px dashed var(--line-2); border-radius: var(--radius-md);
      h2 { font-size: var(--fs-lg); margin: 0 0 .5rem; }
      p { margin: 0 auto 1.25rem; color: var(--muted); max-width: 44ch; }
    }
    .wc__empty-actions { display: flex; gap: .75rem; justify-content: center; flex-wrap: wrap; }
    .wc__group { margin-bottom: 2rem; h2 { margin: 0 0 .75rem; font-size: var(--fs-lg); } }
    .wc__list { display: flex; flex-direction: column; gap: .75rem; }
    .wc__note { margin: .75rem 0 0; font-size: var(--fs-md); color: var(--muted); }
    .row {
      display: grid; grid-template-columns: 120px minmax(0, 1fr) auto; gap: 1.1rem; align-items: center;
      padding: .9rem; background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      @media (max-width: 560px) { grid-template-columns: 84px minmax(0, 1fr); .row__side { grid-column: 1 / -1; } .row__side .btn { width: 100%; } }
    }
    .row__cover { border-radius: var(--radius-sm); }
    .row__side { display: flex; align-items: center; gap: .75rem; }
    .row__progress { display: flex; align-items: center; gap: .6rem; margin-top: .5rem; font-size: var(--fs-sm); font-weight: 500; color: var(--body); }
    .row__progress[data-status='new']  { color: var(--muted); }
    .row__progress[data-status='done'] { color: var(--success); font-weight: 600; .row__bar span { background: var(--success); } }
    .row__bar { width: 180px; max-width: 50%; height: 5px; border-radius: 3px; background: var(--surface-2); overflow: hidden; span { display: block; height: 100%; background: var(--brand); } }
    .row__main h3 { font-size: var(--fs-lg); margin: 0 0 .25rem; a:hover { color: var(--brand); } }
    .row__meta { margin: 0; font-size: var(--fs-md); color: var(--muted); }
    .row__when { margin: .35rem 0 0; font-size: var(--fs-md); font-weight: 600; color: var(--body); &.is-soon { color: var(--live); } }
    .row__date {
      width: 56px; height: 56px; border-radius: var(--radius); background: var(--live-bg); color: var(--live);
      display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1;
      span { font-size: var(--fs-xs); font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
      strong { font-family: var(--font-display); font-size: var(--fs-xl); margin-top: .15rem; }
      @media (max-width: 560px) { display: none; }
    }
  `],
})
export class WorkspaceCoursesComponent implements OnInit {
  private learning = inject(MyLearningService);
  rows = this.learning.enrollments;
  loading = computed(() => !this.learning.loaded());
  error = this.learning.error;

  live = computed(() => this.rows().filter(e => e.format === 'LIVE')
    .sort((a, b) => (a.cohort?.startDate ?? a.cohortStartDate ?? '').localeCompare(b.cohort?.startDate ?? b.cohortStartDate ?? '')));
  selfPaced = computed(() => this.rows().filter(e => e.format === 'SELF_PACED'));

  ngOnInit(): void {
    this.learning.refresh(); // always show fresh progress when visiting My Courses
  }

  retry(): void {
    this.learning.loaded.set(false);
    this.learning.refresh();
  }

  startsIn(e: Enrollment): { text: string; soon: boolean } | null {
    const start = e.cohort?.startDate ?? e.cohortStartDate;
    if (!start) return null;
    const ms = new Date(start).getTime() - Date.now();
    const end = e.cohort?.endDate ? new Date(e.cohort.endDate).getTime() : null;
    if (ms <= 0) return end && end < Date.now() ? { text: 'Completed', soon: false } : { text: 'In progress', soon: false };
    const days = Math.ceil(ms / 86_400_000);
    return { text: days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`, soon: days <= 7 };
  }
}
