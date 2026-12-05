import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ExerciseService } from '../../../core/services/exercise.service';
import { CourseService } from '../../../core/services/course.service';
import { AdminExerciseRow, RUNTIME_LABELS } from '../../../core/models/exercise';
import { ADMIN_COURSE_STYLES } from '../courses/admin-courses.styles';
import { LangIconComponent } from '../../../shared/components/lang-icon/lang-icon.component';

@Component({
  selector: 'app-admin-exercises',
  standalone: true,
  imports: [RouterLink, DatePipe, LangIconComponent],
  template: `
    <div class="ac">
      <div class="ac__head">
        <div>
          <h1>Hands-on exercises</h1>
          <p>{{ rows().length }} {{ rows().length === 1 ? 'exercise' : 'exercises' }} · {{ publishedCount() }} published · code runs in the learner's browser</p>
        </div>
        <div class="ac__actions">
          <a href="/hands-on" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">View on site</a>
          <a routerLink="/admin/exercises/new" class="btn btn--primary btn--sm">+ New exercise</a>
        </div>
      </div>

      @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

      @if (loading()) {
        <div class="ac__loading"><span class="spinner"></span></div>
      } @else if (rows().length === 0) {
        <div class="empty-state">
          <p class="empty-state__title">No exercises yet</p>
          <p class="empty-state__text">Create a coding exercise with starter code, tests and hints.</p>
          <a routerLink="/admin/exercises/new" class="btn btn--primary">Create your first exercise</a>
        </div>
      } @else {
        <div class="ac__filters">
          <label class="sr-only" for="ax-lang">Language</label>
          <select id="ax-lang" class="form-control" [value]="runtime()" (change)="runtime.set($any($event.target).value)">
            <option value="">All languages</option>
            @for (r of runtimes; track r) { <option [value]="r">{{ labels[r] }}</option> }
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Exercise</th>
                <th>Access</th>
                <th class="num">Learners</th>
                <th class="num">Passed</th>
                <th>Updated</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (e of visible(); track e._id) {
                <tr>
                  <td>
                    <div class="ax__ex">
                      <app-lang-icon [runtime]="e.runtime" size="lg" />
                      <div>
                        <div class="ac__title">{{ e.title }}</div>
                        <div class="ac__sub">{{ labels[e.runtime] }} · {{ e.level }} · /hands-on/{{ e.slug }}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    @if (e.access === 'free') { <span class="fmt fmt--free">Free</span> }
                    @else { <span class="ac__sub">Course: {{ courseTitle(e.courseId) }}</span> }
                  </td>
                  <td class="num">{{ e.stats.learners }}</td>
                  <td class="num">{{ e.stats.passed }}@if (e.stats.learners) { <span class="ac__sub"> ({{ pct(e) }}%)</span> }</td>
                  <td class="num">{{ e.updatedAt | date:'MMM d' }}</td>
                  <td>
                    <button type="button" class="badge" [class.badge--success]="e.isPublished" [class.badge--muted]="!e.isPublished"
                            (click)="togglePublish(e)" [title]="e.isPublished ? 'Click to unpublish' : 'Click to publish'">
                      {{ e.isPublished ? 'Published' : 'Draft' }}
                    </button>
                  </td>
                  <td>
                    <div class="ac__row-actions">
                      @if (e.isPublished) { <a class="btn btn--ghost btn--sm" [href]="'/hands-on/' + e.slug" target="_blank" rel="noopener">View</a> }
                      <a class="btn btn--secondary btn--sm" [routerLink]="['/admin/exercises/edit', e._id]">Edit</a>
                      <button type="button" class="btn btn--ghost btn--sm" (click)="remove(e)">Delete</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [ADMIN_COURSE_STYLES, `.ax__ex { display: flex; align-items: center; gap: .75rem; }`],
})
export class AdminExercisesComponent implements OnInit {
  private svc = inject(ExerciseService);
  private courses = inject(CourseService);
  readonly labels = RUNTIME_LABELS;
  readonly runtimes = Object.keys(RUNTIME_LABELS) as (keyof typeof RUNTIME_LABELS)[];
  rows = signal<AdminExerciseRow[]>([]);
  courseTitles = signal(new Map<string, string>());
  loading = signal(true);
  error = signal('');
  runtime = signal('');

  visible = computed(() => this.runtime() ? this.rows().filter(r => r.runtime === this.runtime()) : this.rows());
  publishedCount = computed(() => this.rows().filter(r => r.isPublished).length);

  ngOnInit(): void {
    this.load();
    this.courses.adminList().subscribe({
      next: r => this.courseTitles.set(new Map((r.data ?? []).map(c => [c._id, c.title]))),
      error: () => { /* titles are a nicety */ },
    });
  }

  load(): void {
    this.loading.set(true);
    this.svc.adminList().subscribe({
      next: r => { this.rows.set(r.data ?? []); this.loading.set(false); },
      error: () => { this.error.set('Could not load exercises.'); this.loading.set(false); },
    });
  }

  courseTitle(id: string | null): string { return (id && this.courseTitles().get(id)) || 'a course'; }
  pct(e: AdminExerciseRow): number { return Math.round((e.stats.passed / e.stats.learners) * 100); }

  togglePublish(e: AdminExerciseRow): void {
    this.error.set('');
    this.svc.adminUpdate(e._id, { isPublished: !e.isPublished }).subscribe({
      next: () => this.rows.update(list => list.map(r => r._id === e._id ? { ...r, isPublished: !e.isPublished } : r)),
      error: err => this.error.set(err?.error?.message || 'Could not update the exercise.'),
    });
  }

  remove(e: AdminExerciseRow): void {
    const extra = e.stats.learners ? ` ${e.stats.learners} learner${e.stats.learners === 1 ? '' : 's'}' saved work will be deleted too.` : '';
    if (!confirm(`Delete "${e.title}"? This cannot be undone.${extra}`)) return;
    this.svc.adminDelete(e._id).subscribe({
      next: () => this.rows.update(list => list.filter(r => r._id !== e._id)),
      error: err => this.error.set(err?.error?.message || 'Could not delete the exercise.'),
    });
  }
}
