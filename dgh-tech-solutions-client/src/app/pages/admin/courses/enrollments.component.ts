import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Course, Enrollment } from '../../../core/models';
import { CourseService, formatUsd } from '../../../core/services/course.service';
import { ADMIN_COURSE_STYLES } from './admin-courses.styles';

@Component({
  selector: 'app-admin-enrollments',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="ac">
      <div class="ac__head">
        <div>
          <h1>Enrollments</h1>
          <p>{{ rows().length }} shown · {{ activeCount() }} active · {{ revenue() }} collected</p>
        </div>
        <div class="ac__actions">
          <button type="button" class="btn btn--secondary btn--sm" (click)="exportCsv()" [disabled]="!rows().length">Export CSV</button>
          <a routerLink="/admin/courses" class="btn btn--secondary btn--sm">Courses</a>
        </div>
      </div>

      <div class="ac__filters">
        <select class="form-control" [(ngModel)]="courseId" (ngModelChange)="load()" aria-label="Course">
          <option value="">All courses</option>
          @for (c of courses(); track c._id) { <option [value]="c._id">{{ c.title }}</option> }
        </select>
        <select class="form-control" [(ngModel)]="format" (ngModelChange)="load()" aria-label="Format">
          <option value="">All formats</option>
          <option value="SELF_PACED">Self-paced</option>
          <option value="LIVE">Live</option>
        </select>
        <select class="form-control" [(ngModel)]="status" (ngModelChange)="load()" aria-label="Status">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING">Pending payment</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      @if (error()) { <div class="alert alert--error">{{ error() }}</div> }

      @if (loading()) {
        <div class="ac__loading"><span class="spinner"></span></div>
      } @else if (rows().length === 0) {
        <div class="empty-state"><p class="empty-state__title">No enrollments match these filters</p></div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Learner</th><th>Course</th><th>Format</th><th>Progress</th><th>Amount</th><th>Date</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              @for (e of rows(); track e._id) {
                <tr>
                  <td><div class="ac__title">{{ e.userName || '—' }}</div><div class="ac__sub">{{ e.userEmail }}</div></td>
                  <td>{{ e.courseTitle }}</td>
                  <td>
                    <span class="fmt" [class.fmt--live]="e.format === 'LIVE'" [class.fmt--self]="e.format === 'SELF_PACED'">{{ e.format === 'LIVE' ? 'Live' : 'Self-paced' }}</span>
                    @if (e.cohortLabel) { <div class="ac__sub">{{ e.cohortLabel }}@if (e.cohortStartDate) { · {{ e.cohortStartDate | date:'MMM d' }}}</div> }
                  </td>
                  <td>
                    @if (e.status === 'ACTIVE' || e.progressPercent) {
                      <div class="ac__title">{{ e.progressPercent === 100 ? 'Completed' : (e.progressPercent || 0) + '%' }}</div>
                      <div class="ac__sub">
                        @if (e.totalLessons != null) { {{ e.completedLessons || 0 }}/{{ e.totalLessons }} lessons }
                        @if (e.lastAccessedAt) { · active {{ e.lastAccessedAt | date:'MMM d' }} } @else if (e.status === 'ACTIVE') { · not started }
                      </div>
                    } @else { <span class="ac__sub">—</span> }
                  </td>
                  <td class="num">{{ e.amount ? usd(e.amount) : 'Free' }}</td>
                  <td>{{ (e.activatedAt || e.createdAt) | date:'MMM d, y' }}</td>
                  <td>
                    <span class="badge"
                      [class.badge--success]="e.status === 'ACTIVE'"
                      [class.badge--warning]="e.status === 'PENDING'"
                      [class.badge--muted]="e.status === 'CANCELLED'"
                      [class.badge--danger]="e.status === 'REFUNDED'">{{ statusLabel(e.status) }}</span>
                  </td>
                  <td>
                    <div class="ac__row-actions">
                      @if (e.status !== 'ACTIVE') { <button type="button" class="btn btn--ghost btn--sm" (click)="setStatus(e, 'ACTIVE')">Activate</button> }
                      @if (e.status === 'ACTIVE') { <button type="button" class="btn btn--ghost btn--sm" (click)="setStatus(e, 'CANCELLED')">Cancel</button> }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="ac__sub" style="margin-top:.75rem">Refunds are issued in Stripe; refunded payments are marked here automatically by the webhook.</p>
      }
    </div>
  `,
  styles: [ADMIN_COURSE_STYLES],
})
export class AdminEnrollmentsComponent implements OnInit {
  private svc = inject(CourseService);
  private route = inject(ActivatedRoute);

  courses = signal<Course[]>([]);
  rows = signal<Enrollment[]>([]);
  loading = signal(true);
  error = signal('');

  courseId = '';
  format = '';
  status = '';
  usd = formatUsd;

  activeCount = computed(() => this.rows().filter(r => r.status === 'ACTIVE').length);
  revenue = computed(() => formatUsd(this.rows().filter(r => r.status === 'ACTIVE').reduce((s, r) => s + (r.amount || 0), 0)));

  ngOnInit(): void {
    this.courseId = this.route.snapshot.queryParamMap.get('courseId') ?? '';
    this.svc.adminList().subscribe(r => this.courses.set(r.data ?? []));
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.svc.adminEnrollments({ courseId: this.courseId, format: this.format, status: this.status }).subscribe({
      next: r => { this.rows.set(r.data ?? []); this.error.set(''); this.loading.set(false); },
      error: () => { this.error.set('Could not load enrollments.'); this.loading.set(false); },
    });
  }

  statusLabel(s: string): string {
    return ({ ACTIVE: 'Active', PENDING: 'Pending payment', CANCELLED: 'Cancelled', REFUNDED: 'Refunded' } as Record<string, string>)[s] ?? s;
  }

  setStatus(e: Enrollment, status: 'ACTIVE' | 'CANCELLED'): void {
    const verb = status === 'ACTIVE' ? 'Activate' : 'Cancel';
    if (!confirm(`${verb} enrollment for ${e.userEmail}?`)) return;
    this.svc.adminSetEnrollmentStatus(e._id, status).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(err?.error?.message || 'Could not update the enrollment.'),
    });
  }

  exportCsv(): void {
    const head = ['Name', 'Email', 'Course', 'Format', 'Class', 'Class start', 'Amount', 'Status', 'Date', 'Progress %', 'Lessons done', 'Last active'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = this.rows().map(e => [
      e.userName, e.userEmail, e.courseTitle, e.format === 'LIVE' ? 'Live' : 'Self-paced', e.cohortLabel,
      e.cohortStartDate ? e.cohortStartDate.slice(0, 10) : '', e.amount, e.status, (e.activatedAt || e.createdAt || '').slice(0, 10),
      e.progressPercent ?? 0, e.totalLessons != null ? `${e.completedLessons ?? 0}/${e.totalLessons}` : '', (e.lastAccessedAt || '').slice(0, 10),
    ].map(esc).join(','));
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `enrollments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
