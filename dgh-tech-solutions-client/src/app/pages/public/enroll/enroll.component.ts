import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import { Course, CourseCohort, EnrollmentFormat } from '../../../core/models';
import { CourseService, effectivePrice, formatUsd } from '../../../core/services/course.service';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { AuthModalService } from '../../../core/services/auth-modal.service';
import { MyLearningService } from '../../../core/services/my-learning.service';
import { CourseCoverComponent } from '../../../shared/components/course-cover/course-cover.component';

@Component({
  selector: 'app-enroll',
  standalone: true,
  imports: [RouterLink, DatePipe, CourseCoverComponent],
  templateUrl: './enroll.component.html',
  styleUrls: ['./enroll.component.scss'],
})
export class EnrollComponent implements OnInit {
  private svc = inject(CourseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private title = inject(Title);
  userAuth = inject(UserAuthService);
  private authModal = inject(AuthModalService);
  private learning = inject(MyLearningService);

  course = signal<Course | null>(null);
  loading = signal(true);
  notFound = signal(false);

  format = signal<EnrollmentFormat>('SELF_PACED');
  cohortId = signal<string | null>(null);
  agreed = signal(false);
  submitting = signal(false);
  error = signal('');
  alreadyEnrolled = signal(false);
  cancelled = signal(false);

  usd = formatUsd;

  hasBoth = computed(() => !!this.course()?.selfPaced.enabled && !!this.course()?.live.enabled);
  cohorts = computed<CourseCohort[]>(() => this.course()?.live.cohorts.filter(c => !c.hasStarted) ?? []);
  selectedCohort = computed(() => this.cohorts().find(c => c._id === this.cohortId()) ?? null);

  fmt = computed(() => {
    const c = this.course();
    if (!c) return null;
    return this.format() === 'LIVE' ? c.live : c.selfPaced;
  });
  price = computed(() => { const f = this.fmt(); return f ? effectivePrice(f) : 0; });
  listPrice = computed(() => this.fmt()?.price ?? 0);
  discount = computed(() => Math.max(0, this.listPrice() - this.price()));

  step1Done = computed(() => this.format() === 'SELF_PACED' || (!!this.selectedCohort() && this.selectedCohort()!.seatsLeft !== 0));
  step2Done = computed(() => this.userAuth.isLoggedIn());
  canSubmit = computed(() => this.step1Done() && this.step2Done() && this.agreed() && !this.submitting() && !this.alreadyEnrolled());

  constructor() {
    // Re-check enrollment status once the learner signs in on this page.
    effect(() => {
      if (this.userAuth.isLoggedIn()) {
        const slug = untracked(() => this.course()?.slug);
        if (slug) untracked(() => this.refreshEnrollment(slug));
      }
    });
  }

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    const qp = this.route.snapshot.queryParamMap;
    this.cancelled.set(qp.get('cancelled') === '1');

    this.svc.getBySlug(slug).subscribe({
      next: r => {
        const c = r.data!;
        this.course.set(c);
        const want = qp.get('format');
        this.format.set(
          want === 'live' && c.live.enabled ? 'LIVE' :
          want === 'self-paced' && c.selfPaced.enabled ? 'SELF_PACED' :
          c.selfPaced.enabled ? 'SELF_PACED' : 'LIVE'
        );
        const wantCohort = qp.get('cohort');
        const valid = c.live.cohorts.find(x => x._id === wantCohort && !x.hasStarted && x.seatsLeft !== 0);
        const first = c.live.cohorts.find(x => !x.hasStarted && x.seatsLeft !== 0);
        this.cohortId.set(valid?._id ?? first?._id ?? null);
        this.alreadyEnrolled.set(this.isEnrolled(c));
        this.title.setTitle(`Enroll: ${c.title} | DGH Tech Solutions`);
        this.loading.set(false);
      },
      error: () => { this.notFound.set(true); this.loading.set(false); },
    });
  }

  private isEnrolled(c: Course): boolean {
    return (c.myEnrollments ?? []).some(e => e.format === this.format());
  }

  private refreshEnrollment(slug: string): void {
    this.svc.getBySlug(slug).subscribe(r => {
      if (!r.data) return;
      this.course.update(c => c ? { ...c, myEnrollments: r.data!.myEnrollments } : c);
      this.alreadyEnrolled.set(this.isEnrolled(r.data));
    });
  }

  selectFormat(f: EnrollmentFormat): void {
    this.format.set(f);
    this.error.set('');
    const c = this.course();
    if (c) this.alreadyEnrolled.set(this.isEnrolled(c));
  }
  selectCohort(id: string): void { this.cohortId.set(id); this.error.set(''); }

  openAuth(tab: 'signin' | 'signup', ev: Event): void {
    this.authModal.open(null, tab, ev.currentTarget as HTMLElement);
  }

  submit(): void {
    const c = this.course();
    if (!c || !this.canSubmit()) return;
    this.submitting.set(true);
    this.error.set('');
    this.svc.enroll(c._id, this.format(), this.format() === 'LIVE' ? this.cohortId() : null).subscribe({
      next: r => {
        const d = r.data!;
        if (d.checkoutUrl) {
          window.location.href = d.checkoutUrl;
        } else {
          this.learning.refresh();
          this.router.navigate(['/enrollment/success'], { queryParams: { enrollment: d.enrollment._id } });
        }
      },
      error: (e: HttpErrorResponse) => {
        this.submitting.set(false);
        if (e.status === 409 && /already enrolled/i.test(e.error?.message ?? '')) { this.alreadyEnrolled.set(true); return; }
        this.error.set(e.error?.message || 'Something went wrong. Please try again.');
      },
    });
  }

  seatsLabel(c: CourseCohort): string {
    if (c.seatsLeft == null) return 'Open';
    if (c.seatsLeft === 0) return 'Full';
    if (c.seatsLeft <= 5) return `${c.seatsLeft} left`;
    return `${c.seatsLeft} seats`;
  }
}
