import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Course } from '../../../core/models';
import { CourseService, effectivePrice, formatUsd } from '../../../core/services/course.service';
import { ADMIN_COURSE_STYLES } from './admin-courses.styles';

@Component({
  selector: 'app-admin-courses',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="ac">
      <div class="ac__head">
        <div>
          <h1>Courses</h1>
          <p>{{ courses().length }} {{ courses().length === 1 ? 'course' : 'courses' }} · self-paced and live online classes</p>
        </div>
        <div class="ac__actions">
          <a routerLink="/admin/enrollments" class="btn btn--secondary btn--sm">View enrollments</a>
          <a routerLink="/admin/courses/new" class="btn btn--primary btn--sm">+ New course</a>
        </div>
      </div>

      @if (error()) { <div class="alert alert--error">{{ error() }}</div> }

      @if (loading()) {
        <div class="ac__loading"><span class="spinner"></span></div>
      } @else if (courses().length === 0) {
        <div class="empty-state">
          <p class="empty-state__title">No courses yet</p>
          <p class="empty-state__text">Create a course and choose whether it's self-paced, live, or both.</p>
          <a routerLink="/admin/courses/new" class="btn btn--primary">Create your first course</a>
        </div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Formats</th>
                <th>Price</th>
                <th>Next live class</th>
                <th>Enrolled</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (c of courses(); track c._id) {
                <tr>
                  <td>
                    <div class="ac__title">{{ c.title }}</div>
                    <div class="ac__sub">{{ c.category }} · {{ c.level }}@if (c.isFeatured) { · Featured }</div>
                  </td>
                  <td>
                    <div class="ac__fmts">
                      @if (c.selfPaced.enabled) { <span class="fmt fmt--self">Self-paced</span> }
                      @if (c.live.enabled) { <span class="fmt fmt--live">Live</span> }
                      @if (!c.selfPaced.enabled && !c.live.enabled) { <span class="muted">None</span> }
                    </div>
                  </td>
                  <td class="num">
                    @if (c.selfPaced.enabled) { <div>SP: {{ priceText(c.selfPaced) }}</div> }
                    @if (c.live.enabled) { <div>Live: {{ priceText(c.live) }}</div> }
                  </td>
                  <td>
                    @if (nextCohort(c); as n) {
                      {{ n.startDate | date:'MMM d' }}
                      <div class="ac__sub">{{ n.seatsTotal ? (n.seatsTaken ?? 0) + '/' + n.seatsTotal + ' seats' : 'Unlimited' }}</div>
                    } @else if (c.live.enabled) { <span class="muted">None scheduled</span> } @else { <span class="muted">—</span> }
                  </td>
                  <td class="num">
                    <a class="link" routerLink="/admin/enrollments" [queryParams]="{ courseId: c._id }">
                      {{ (c.enrollmentCounts?.selfPaced ?? 0) + (c.enrollmentCounts?.live ?? 0) }}
                    </a>
                  </td>
                  <td>
                    <button type="button" class="badge" [class.badge--success]="c.isPublished" [class.badge--muted]="!c.isPublished"
                            (click)="togglePublish(c)" [title]="c.isPublished ? 'Click to unpublish' : 'Click to publish'">
                      {{ c.isPublished ? 'Published' : 'Draft' }}
                    </button>
                  </td>
                  <td>
                    <div class="ac__row-actions">
                      @if (c.isPublished) { <a class="btn btn--ghost btn--sm" [href]="'/courses/' + c.slug" target="_blank" rel="noopener">View</a> }
                      <a class="btn btn--secondary btn--sm" [routerLink]="['/admin/courses/edit', c._id]">Edit</a>
                      <button type="button" class="btn btn--ghost btn--sm" (click)="remove(c)">Delete</button>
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
  styles: [ADMIN_COURSE_STYLES],
})
export class AdminCoursesComponent implements OnInit {
  private svc = inject(CourseService);
  courses = signal<Course[]>([]);
  loading = signal(true);
  error = signal('');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.svc.adminList().subscribe({
      next: r => { this.courses.set(r.data ?? []); this.loading.set(false); },
      error: () => { this.error.set('Could not load courses.'); this.loading.set(false); },
    });
  }

  priceText(f: { price: number; salePrice: number | null }): string {
    const p = effectivePrice(f);
    return p === 0 ? 'Free' : formatUsd(p);
  }

  nextCohort(c: Course) {
    const now = Date.now();
    return [...(c.live?.cohorts ?? [])]
      .filter(x => x.status !== 'CLOSED' && new Date(x.startDate).getTime() > now)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null;
  }

  togglePublish(c: Course): void {
    this.svc.adminUpdate(c._id, { isPublished: !c.isPublished }).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(e?.error?.message || 'Could not update the course.'),
    });
  }

  remove(c: Course): void {
    if (!confirm(`Delete "${c.title}"? This cannot be undone.`)) return;
    this.svc.adminDelete(c._id).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(e?.error?.message || 'Could not delete the course.'),
    });
  }
}
