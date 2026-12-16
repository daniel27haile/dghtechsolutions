import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DomSanitizer, Title } from '@angular/platform-browser';
import { SeoService } from '../../../core/services/seo.service';
import { Course, CourseCohort, CourseLesson, EnrollmentFormat } from '../../../core/models';
import { toVideo } from '../../../core/utils/video';
import { CourseService, effectivePrice, formatUsd } from '../../../core/services/course.service';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { CourseExercisesComponent } from '../../../shared/components/course-exercises/course-exercises.component';
import { CourseCoverComponent } from '../../../shared/components/course-cover/course-cover.component';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

@Component({
  selector: 'app-course-detail',
  standalone: true,
  imports: [RouterLink, DatePipe, CourseCoverComponent, CourseExercisesComponent, PluralPipe],
  templateUrl: './course-detail.component.html',
  styleUrls: ['./course-detail.component.scss'],
})
export class CourseDetailComponent implements OnInit {
  private svc = inject(CourseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private title = inject(Title);
  private seo = inject(SeoService);
  userAuth = inject(UserAuthService);

  course = signal<Course | null>(null);
  loading = signal(true);
  notFound = signal(false);

  format = signal<EnrollmentFormat>('SELF_PACED');
  cohortId = signal<string | null>(null);
  openModules = signal<Set<number>>(new Set([0]));

  // ── Free preview lessons (marked by the admin; their video and notes are public) ──
  private san = inject(DomSanitizer);
  previewLesson = signal<CourseLesson | null>(null);
  previewVideo  = computed(() => toVideo(this.previewLesson()?.videoUrl ?? '', this.san));
  canPreview(l: CourseLesson): boolean { return l.isPreview && !!(l.videoUrl || l.content); }
  openPreview(l: CourseLesson): void { this.previewLesson.set(l); }
  @HostListener('document:keydown.escape')
  closePreview(): void { this.previewLesson.set(null); }
  /** From the preview: close it and bring the enrollment card into view. */
  enrollFromPreview(): void {
    this.previewLesson.set(null);
    setTimeout(() => document.querySelector('.cd-side')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  openFaq = signal<number | null>(0);

  usd = formatUsd;

  hasBoth = computed(() => !!this.course()?.selfPaced.enabled && !!this.course()?.live.enabled);

  upcomingCohorts = computed<CourseCohort[]>(() => this.course()?.live.cohorts.filter(c => !c.hasStarted) ?? []);

  selectedFmt = computed(() => {
    const c = this.course();
    if (!c) return null;
    return this.format() === 'LIVE' ? c.live : c.selfPaced;
  });

  price = computed(() => { const f = this.selectedFmt(); return f ? effectivePrice(f) : 0; });
  wasPrice = computed(() => { const f = this.selectedFmt(); return f && f.salePrice != null && f.salePrice < f.price ? f.price : null; });
  savingPct = computed(() => { const w = this.wasPrice(); return w ? Math.round((1 - this.price() / w) * 100) : 0; });

  priceFor(fmt: 'SELF_PACED' | 'LIVE'): number {
    const c = this.course()!;
    return effectivePrice(fmt === 'LIVE' ? c.live : c.selfPaced);
  }

  enrolledIn = computed(() => {
    const mine = this.course()?.myEnrollments ?? [];
    return mine.find(e => e.format === this.format()) ?? null;
  });

  lessonTotal = computed(() => this.course()?.curriculum.reduce((n, m) => n + m.lessons.length, 0) ?? 0);

  canEnroll = computed(() => {
    if (this.enrolledIn()) return false;
    if (this.format() === 'LIVE') {
      const ch = this.upcomingCohorts().find(c => c._id === this.cohortId());
      return !!ch && ch.seatsLeft !== 0;
    }
    return true;
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe(p => this.load(p.get('slug') ?? ''));
  }

  private load(slug: string): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.svc.getBySlug(slug).subscribe({
      next: r => {
        const c = r.data!;
        this.course.set(c);
        const want = this.route.snapshot.queryParamMap.get('format');
        this.format.set(
          want === 'live' && c.live.enabled ? 'LIVE' :
          want === 'self-paced' && c.selfPaced.enabled ? 'SELF_PACED' :
          c.selfPaced.enabled ? 'SELF_PACED' : 'LIVE'
        );
        const firstOpen = c.live.cohorts.find(x => !x.hasStarted && x.seatsLeft !== 0);
        this.cohortId.set(firstOpen?._id ?? null);
        this.title.setTitle(`${c.title} | DGH Tech Solutions`);
        this.seo.setDescription(c.subtitle || c.description.slice(0, 155));
        this.loading.set(false);
      },
      error: () => { this.notFound.set(true); this.loading.set(false); this.seo.markNotFound(); },
    });
  }

  selectFormat(f: EnrollmentFormat): void { this.format.set(f); }
  selectCohort(id: string): void { this.cohortId.set(id); }

  toggleModule(i: number): void {
    const s = new Set(this.openModules());
    s.has(i) ? s.delete(i) : s.add(i);
    this.openModules.set(s);
  }
  expandAll(): void {
    const n = this.course()?.curriculum.length ?? 0;
    this.openModules.set(this.openModules().size === n ? new Set() : new Set([...Array(n).keys()]));
  }
  toggleFaq(i: number): void { this.openFaq.set(this.openFaq() === i ? null : i); }

  enroll(): void {
    const c = this.course();
    if (!c || !this.canEnroll()) return;
    this.router.navigate(['/courses', c.slug, 'enroll'], {
      queryParams: {
        format: this.format() === 'LIVE' ? 'live' : 'self-paced',
        cohort: this.format() === 'LIVE' ? this.cohortId() : null,
      },
    });
  }

  scrollTo(id: string, ev: Event): void {
    ev.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  seatsLabel(c: CourseCohort): string {
    if (c.seatsLeft == null) return 'Open enrollment';
    if (c.seatsLeft === 0) return 'Full';
    if (c.seatsLeft <= 5) return `Only ${c.seatsLeft} seats left`;
    return `${c.seatsLeft} seats left`;
  }

  accessLabel(days: number): string { return days > 0 ? `${days}-day access` : 'Lifetime access'; }

  /** Admin-entered "what's included" lines, minus ones the page already shows automatically. */
  extraIncludes(items: string[] | undefined, ...shown: (string | false | null | undefined)[]): string[] {
    const seen = new Set(shown.filter(Boolean).map(s => String(s).trim().toLowerCase()));
    return (items ?? []).filter(i => {
      const k = i.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  resourceLabel(type: string): string {
    return ({ PDF: 'PDF guide', MULTIPLE_CHOICE: 'practice quiz', SHORT_ANSWER: 'flashcards', BUNDLE: 'resource bundle' } as Record<string, string>)[type] ?? 'resource';
  }
}
