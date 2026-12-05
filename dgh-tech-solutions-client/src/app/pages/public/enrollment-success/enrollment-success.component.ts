import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Course, Enrollment } from '../../../core/models';
import { CourseService, formatUsd } from '../../../core/services/course.service';
import { MyLearningService } from '../../../core/services/my-learning.service';

@Component({
  selector: 'app-enrollment-success',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <section class="ok">
      <div class="ok__card">
        @if (loading()) {
          <span class="spinner"></span>
          <p class="ok__muted">Confirming your enrollment…</p>
        } @else if (error()) {
          <h1>We couldn't confirm your enrollment</h1>
          <p class="ok__muted">{{ error() }}</p>
          <div class="ok__actions">
            <a routerLink="/workspace/courses" class="btn btn--primary">Check My Courses</a>
            <a routerLink="/contact" class="btn btn--secondary">Contact support</a>
          </div>
        } @else if (enrollment()) {
          @let e = enrollment()!;
          @if (e.status === 'ACTIVE') {
            <div class="ok__icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
            </div>
            <h1>You're enrolled</h1>
            <p class="ok__muted">
              @if (e.format === 'LIVE') {
                Your seat in <strong>{{ course()?.title }}</strong> is confirmed. We'll email joining details before the first session.
              } @else {
                You now have access to <strong>{{ course()?.title }}</strong>. Start whenever you're ready.
              }
            </p>
            <dl class="ok__rows">
              <div><dt>Format</dt><dd>{{ e.format === 'LIVE' ? 'Live online classes' : 'Self-paced' }}</dd></div>
              @if (e.format === 'LIVE' && e.cohortStartDate) {
                <div><dt>Class</dt><dd>{{ e.cohortLabel }}</dd></div>
                <div><dt>First session</dt><dd>{{ e.cohortStartDate | date:'EEEE, MMM d, y' }}</dd></div>
              }
              <div><dt>Amount paid</dt><dd>{{ e.amount > 0 ? usd(e.amount) : 'Free' }}</dd></div>
            </dl>
            <div class="ok__actions">
              <a [routerLink]="['/learn', e.courseSlug]" class="btn btn--primary">{{ e.format === 'LIVE' ? 'View class details' : 'Start learning' }}</a>
              <a routerLink="/workspace/courses" class="btn btn--secondary">My Courses</a>
            </div>
          } @else {
            <h1>Payment is processing</h1>
            <p class="ok__muted">Your payment hasn't been confirmed yet. This usually takes a few seconds — refresh this page, or check My Courses shortly.</p>
            <div class="ok__actions">
              <button type="button" class="btn btn--primary" (click)="load()">Refresh status</button>
              <a routerLink="/workspace/courses" class="btn btn--secondary">My Courses</a>
            </div>
          }
        }
      </div>
    </section>
  `,
  styles: [`
    .ok { background: var(--surface); padding: 4rem 1rem 6rem; min-height: 70vh; }
    .ok__card {
      max-width: 560px; margin: 0 auto; text-align: center;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-lg);
      padding: 2.5rem 2rem; display: flex; flex-direction: column; align-items: center; gap: 1rem;
      @media (max-width: 560px) { padding: 2rem 1.25rem; }
    }
    h1 { font-size: 1.75rem; margin: 0; }
    .ok__icon { width: 56px; height: 56px; border-radius: 50%; background: var(--self-bg); color: var(--self); display: flex; align-items: center; justify-content: center; }
    .ok__muted { margin: 0; color: var(--muted); max-width: 44ch; strong { color: var(--ink); } }
    .ok__rows {
      width: 100%; margin: .5rem 0; padding: 1rem 1.25rem; border-radius: var(--radius); background: var(--surface);
      display: flex; flex-direction: column; gap: .55rem; text-align: left;
      div { display: flex; justify-content: space-between; gap: 1rem; font-size: .9rem; }
      dt { color: var(--muted); } dd { margin: 0; font-weight: 600; color: var(--ink); text-align: right; }
    }
    .ok__actions { display: flex; gap: .75rem; flex-wrap: wrap; justify-content: center; margin-top: .5rem; }
  `],
})
export class EnrollmentSuccessComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private svc = inject(CourseService);
  private learning = inject(MyLearningService);

  loading = signal(true);
  error = signal('');
  enrollment = signal<Enrollment | null>(null);
  course = signal<Partial<Course> | null>(null);
  usd = formatUsd;

  ngOnInit(): void { this.load(); }

  load(): void {
    const qp = this.route.snapshot.queryParamMap;
    const sessionId = qp.get('session_id');
    const enrollmentId = qp.get('enrollment');
    const req = sessionId ? this.svc.verifySession(sessionId) : enrollmentId ? this.svc.myEnrollment(enrollmentId) : null;
    if (!req) { this.loading.set(false); this.error.set('No enrollment reference was provided.'); return; }
    this.loading.set(true);
    this.error.set('');
    req.subscribe({
      next: r => { this.enrollment.set(r.data!.enrollment); this.course.set(r.data!.course); this.loading.set(false); this.learning.refresh(); },
      error: () => { this.loading.set(false); this.error.set('If you were charged, your enrollment will appear in My Courses within a few minutes.'); },
    });
  }
}
