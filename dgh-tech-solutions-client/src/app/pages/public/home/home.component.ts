import { Component, OnInit, computed, signal, inject } from '@angular/core';
import { DatePipe, UpperCasePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { SiteContentService } from '../../../core/services/site-content.service';
import { ResourceService } from '../../../core/services/resource.service';
import { CourseService, formatUsd, effectivePrice } from '../../../core/services/course.service';
import { Course, CourseCategory, McqQuestion, Resource, SiteContentSection, UpcomingCohort } from '../../../core/models';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { ResourceCardComponent } from '../resources/resource-card/resource-card.component';
import { CtaSectionComponent } from '../../../shared/components/cta-section/cta-section.component';
import { CourseCardComponent } from '../../../shared/components/course-card/course-card.component';
import { ExerciseService } from '../../../core/services/exercise.service';
import { ExerciseSummary } from '../../../core/models/exercise';
import { CodeShowcaseComponent } from './code-showcase/code-showcase.component';

const ICONS: Record<string, string> = {
  globe:      '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  cpu:        '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
  cloud:      '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
  search:     '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  calendar:   '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  card:       '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  play:       '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5 3.5-5 3.5z"/>',
};

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, DatePipe, UpperCasePipe, CtaSectionComponent, CourseCardComponent, ResourceCardComponent, CodeShowcaseComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit {
  private san         = inject(DomSanitizer);
  private resourceSvc = inject(ResourceService);
  private courseSvc   = inject(CourseService);
  private exerciseSvc = inject(ExerciseService);
  private router      = inject(Router);
  userAuth            = inject(UserAuthService);

  // ── CMS content ───────────────────────────────────────────────────────────
  hero            = signal<SiteContentSection | null>(null);
  cta             = signal<SiteContentSection | null>(null);
  servicesPreview = signal<SiteContentSection | null>(null);
  projectsPreview = signal<SiteContentSection | null>(null);

  // ── Courses ───────────────────────────────────────────────────────────────
  courses       = signal<Course[]>([]);
  coursesLoaded = signal(false);
  categories    = signal<CourseCategory[]>([]);
  cohorts       = signal<UpcomingCohort[]>([]);
  courseTab     = signal<'all' | 'live' | 'self'>('all');

  featuredCourses = computed(() => {
    const all = this.courses();
    const tab = this.courseTab();
    const list = tab === 'live' ? all.filter(c => c.live.enabled) : tab === 'self' ? all.filter(c => c.selfPaced.enabled) : all;
    return [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, 6);
  });
  liveCount = computed(() => this.courses().filter(c => c.live.enabled).length);
  selfCount = computed(() => this.courses().filter(c => c.selfPaced.enabled).length);
  heroCourses = computed(() => {
    const f = this.courses().filter(c => c.isFeatured);
    return (f.length >= 2 ? f : this.courses()).slice(0, 2);
  });
  nextCohort = computed(() => this.cohorts()[0] ?? null);
  /** Up to three popular topics, shown as quick links under the hero search. */
  topics = computed(() => this.categories().slice(0, 3));
  selfPacedPicks = computed(() => this.courses().filter(c => c.selfPaced.enabled).slice(0, 3));
  spPrice(c: Course): string { const p = effectivePrice(c.selfPaced); return p === 0 ? 'Free' : formatUsd(p); }
  lowestSelfPrice = computed(() => {
    const ps = this.courses().filter(c => c.selfPaced.enabled).map(c => effectivePrice(c.selfPaced));
    return ps.length ? Math.min(...ps) : null;
  });

  // ── Hands-on coding ───────────────────────────────────────────────────────
  /** Published exercises: the count for the facts line and the showcase links. */
  exercises = signal<ExerciseSummary[]>([]);

  // ── Study materials ───────────────────────────────────────────────────────
  private allMaterials = signal<Resource[]>([]);
  /** Featured first, then best rated, then newest: up to four for the home page. */
  materials = computed(() => [...this.allMaterials()]
    .sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured)
      || (b.averageRating ?? 0) - (a.averageRating ?? 0)
      || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
    .slice(0, 4));

  // ── Hero: one real practice question from a quiz ──────────────────────────
  demo = signal<{ resource: Resource; question: McqQuestion } | null>(null);
  heroImageFailed = signal(false);

  /** The hero's right side shows: the admin's banner image, else a practice question, else what's starting soon. */
  hasHeroSide = computed(() =>
    (!!this.hero()?.imageUrl && !this.heroImageFailed()) || !!this.demo() || this.cohorts().length > 0 || this.selfPacedPicks().length > 0);
  demoPick = signal<'A' | 'B' | 'C' | 'D' | null>(null);
  readonly demoKeys = ['A', 'B', 'C', 'D'] as const;

  /**
   * Numbers from the catalog itself (never invented). The CMS can still override them;
   * a stat whose live value is zero is left out.
   */
  stats = computed<{ label: string; value: string }[]>(() => {
    const m = this.hero()?.metadata as { stats?: { label: string; value: string }[] } | undefined;
    if (m?.stats?.length) return m.stats;
    const mats = this.allMaterials();
    const items = mats.filter(r => r.type === 'MULTIPLE_CHOICE' || r.type === 'SHORT_ANSWER').reduce((n, r) => n + (r.lessonCount ?? 0), 0);
    const free = mats.filter(r => !r.isPaid).length;
    return [
      { label: this.courses().length === 1 ? 'Course' : 'Courses', value: String(this.courses().length) },
      { label: this.exercises().length === 1 ? 'Coding exercise' : 'Coding exercises', value: String(this.exercises().length) },
      { label: 'Study materials', value: String(mats.length) },
      { label: 'Questions & flashcards', value: String(items) },
      { label: free === 1 ? 'Free material' : 'Free materials', value: String(free) },
    ].filter(x => x.value !== '0');
  });

  readonly services = [
    {
      icon: 'globe',
      title: 'Websites & web applications',
      desc: 'Production-ready sites and full-stack platforms with admin dashboards, payments and integrations.',
    },
    {
      icon: 'cpu',
      title: 'AI assistant integration',
      desc: 'Custom assistants grounded in your content that answer questions and capture leads around the clock.',
    },
    {
      icon: 'cloud',
      title: 'Cloud & DevOps consulting',
      desc: 'AWS architecture, containerisation and CI/CD pipelines that keep releases fast and reliable.',
    },
  ];

  readonly projectExamples = [
    { type: 'Web application',   title: 'Transportation booking platform',   tags: ['Node.js', 'React', 'MongoDB', 'Stripe'] },
    { type: 'Web application',   title: 'Photography portfolio & booking',   tags: ['Angular', 'Node.js', 'Stripe'] },
    { type: 'Learning platform', title: 'Learning resources marketplace',    tags: ['Angular', 'Node.js', 'MongoDB'] },
    { type: 'AI integration',    title: 'AI assistant for a business site',  tags: ['Claude API', 'Node.js'] },
  ];

  readonly faqs = [
    { q: 'What is the difference between live and self-paced courses?',
      a: 'Self-paced courses give you on-demand lessons you can start immediately and complete on your own schedule. Live online classes run on fixed dates with an instructor, a small cohort and recorded sessions.' },
    { q: 'Do I need an account to enroll?',
      a: 'Yes. A free account links your enrollment and course access to you. You can create one during enrollment without leaving the page.' },
    { q: 'How do payments work?',
      a: 'Payments are processed securely by Stripe. Free courses are activated immediately without payment details.' },
    { q: 'What is hands-on coding?',
      a: 'Coding exercises that run right in your browser, in JavaScript, TypeScript, Python, HTML & CSS, React and PostgreSQL, plus system design questions you answer by drawing a diagram. Write your solution, press Run tests and see instantly what passed, with hints and a reference solution if you get stuck. The playground lets you practise your own questions with no tests at all.' },
    { q: 'Do I need to install anything to practise coding?',
      a: 'No. Everything runs in your browser, on any recent computer. Your code is saved in the browser as you type; sign in for free to keep it in your account and track your progress across devices.' },
    { q: 'What are the study materials?',
      a: 'Practice quizzes that explain every answer, flashcard sets and PDF study guides for interviews and certifications. Free ones open right away; paid ones include a free preview so you can try before buying.' },
    { q: 'What is the workspace?',
      a: 'A free area in your account that keeps your courses, library progress, study plan, tasks and job applications together, with reminders for interviews and follow-ups.' },
    { q: 'Can my company train a team with DGH?',
      a: 'Yes. Contact us about private live classes for your team or a custom curriculum alongside our development services.' },
  ];
  openFaq = signal<number | null>(null);

  usd = formatUsd;

  icon(name: string, size = 20): SafeHtml {
    return this.san.bypassSecurityTrustHtml(
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`
    );
  }

  constructor(private contentSvc: SiteContentService) {}

  ngOnInit(): void {
    const fallback = of({ data: undefined } as { data: SiteContentSection | undefined });
    forkJoin({
      hero:     this.contentSvc.getByKey('home.hero').pipe(catchError(() => fallback)),
      cta:      this.contentSvc.getByKey('home.contactCta').pipe(catchError(() => fallback)),
      services: this.contentSvc.getByKey('home.servicesPreview').pipe(catchError(() => fallback)),
      projects: this.contentSvc.getByKey('home.projectsPreview').pipe(catchError(() => fallback)),
    }).subscribe(r => {
      this.hero.set(r.hero.data ?? null);
      this.cta.set(r.cta.data ?? null);
      this.servicesPreview.set(r.services.data ?? null);
      this.projectsPreview.set(r.projects.data ?? null);
    });

    this.courseSvc.list().subscribe({
      next: r => { this.courses.set(r.data ?? []); this.coursesLoaded.set(true); },
      error: () => this.coursesLoaded.set(true),
    });
    this.courseSvc.categories().subscribe({ next: r => this.categories.set(r.data ?? []), error: () => {} });
    this.courseSvc.upcomingCohorts(4).subscribe({ next: r => this.cohorts.set(r.data ?? []), error: () => {} });

    this.exerciseSvc.list().subscribe({ next: r => this.exercises.set(r.data ?? []), error: () => {} });

    this.resourceSvc.getPublished()
      .pipe(catchError(() => of({ success: false, data: [] as Resource[] })))
      .subscribe(res => { this.allMaterials.set(res.data ?? []); this.loadDemo(res.data ?? []); });
  }

  /**
   * Shows the first question of a quiz in the hero: free quizzes first, then featured. Tries a few,
   * because a quiz's stored question count can lag behind (older records) or it may have none yet.
   */
  private loadDemo(materials: Resource[]): void {
    const quizzes = materials
      .filter(r => r.type === 'MULTIPLE_CHOICE' && r._id)
      .sort((a, b) => Number(!!a.isPaid) - Number(!!b.isPaid)
        || Number(!!b.isFeatured) - Number(!!a.isFeatured)
        || (b.lessonCount ?? 0) - (a.lessonCount ?? 0))
      .slice(0, 3);
    const tryNext = (i: number): void => {
      const pick = quizzes[i];
      if (!pick) return;
      this.resourceSvc.getQuestions(pick._id!).pipe(catchError(() => of(null))).subscribe(res => {
        const q = res?.data?.find(x => x.question && x.choices?.A && x.correctAnswer);
        if (q) this.demo.set({ resource: { ...pick, lessonCount: pick.lessonCount || (res?.isPreview ? 0 : res?.data?.length) }, question: q });
        else tryNext(i + 1);
      });
    };
    tryNext(0);
  }

  openMaterial(r: Resource): void { this.router.navigate(['/resources', r._id], { state: { resource: r } }); }

  /** Stat value; the course count is filled from live data when the CMS has no value. */
  statValue(s: { label: string; value: string }): string {
    if (!s.value && /course/i.test(s.label)) return String(this.courses().length || '—');
    return s.value;
  }

  search(q: string): void {
    const term = q.trim();
    this.router.navigate(['/resources'], { queryParams: term ? { q: term } : {} });
  }

  toggleFaq(i: number): void { this.openFaq.set(this.openFaq() === i ? null : i); }

  seatsLabel(c: UpcomingCohort): string {
    if (c.seatsLeft == null) return 'Open enrollment';
    if (c.seatsLeft === 0) return 'Full';
    return c.seatsLeft <= 5 ? `Only ${c.seatsLeft} seats left` : `${c.seatsLeft} seats left`;
  }

  cohortPrice(c: UpcomingCohort): string {
    const p = effectivePrice({ price: c.course.price, salePrice: c.course.salePrice });
    return p === 0 ? 'Free' : formatUsd(p);
  }

  discTypePill(type: string): string {
    return ({ PDF: 'PDF guide', MULTIPLE_CHOICE: 'Quiz', SHORT_ANSWER: 'Flashcards', BUNDLE: 'Bundle' } as Record<string, string>)[type] ?? type;
  }
}
