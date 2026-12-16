import { Component, ElementRef, OnInit, computed, signal, inject, viewChildren } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { SiteContentService } from '../../../core/services/site-content.service';
import { ResourceService } from '../../../core/services/resource.service';
import { CourseService, formatUsd, effectivePrice, startingPrice } from '../../../core/services/course.service';
import { Course, Resource, SiteContentSection, UpcomingCohort } from '../../../core/models';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { ExerciseService } from '../../../core/services/exercise.service';
import { ExerciseFolderSummary, ExerciseSummary } from '../../../core/models/exercise';
import { ProductWindowComponent } from './product-window/product-window.component';
import { LangIconComponent } from '../../../shared/components/lang-icon/lang-icon.component';
import { DemoQuestion, pickDemoQuestions } from '../../../core/utils/demo-questions';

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
  imports: [RouterLink, DatePipe, ProductWindowComponent, LangIconComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit {
  private san         = inject(DomSanitizer);
  private resourceSvc = inject(ResourceService);
  private courseSvc   = inject(CourseService);
  private exerciseSvc = inject(ExerciseService);
  userAuth            = inject(UserAuthService);

  // ── CMS content ───────────────────────────────────────────────────────────
  hero            = signal<SiteContentSection | null>(null);
  cta             = signal<SiteContentSection | null>(null);
  servicesPreview = signal<SiteContentSection | null>(null);
  projectsPreview = signal<SiteContentSection | null>(null);

  // ── Courses ───────────────────────────────────────────────────────────────
  courses       = signal<Course[]>([]);
  coursesLoaded = signal(false);
  cohorts       = signal<UpcomingCohort[]>([]);

  /** Featured first, up to six, shown as rows. */
  featuredCourses = computed(() => [...this.courses()].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, 6));
  nextCohort = computed(() => this.cohorts()[0] ?? null);
  /** "Free", or the lowest price across the course's formats ("From $49" when the formats differ). */
  coursePrice(c: Course): string {
    const p = startingPrice(c);
    if (p === null) return '';
    if (p === 0) return 'Free';
    const both = c.live.enabled && c.selfPaced.enabled && effectivePrice(c.live) !== effectivePrice(c.selfPaced);
    return (both ? 'From ' : '') + formatUsd(p);
  }

  // ── Hands-on coding ───────────────────────────────────────────────────────
  /** Published exercises: for the question count. */
  exercises = signal<ExerciseSummary[]>([]);
  /** Published step-by-step paths, in the admin's order. */
  folders = signal<ExerciseFolderSummary[]>([]);
  /** Until these arrive, the hero facts and the paths section hold their space (no jump when they load). */
  exercisesLoaded = signal(false);
  foldersLoaded = signal(false);
  readonly pathPlaceholders = [1, 2, 3, 4, 5, 6, 7, 8];
  /** "SQL: Beginner to Advanced" → "SQL". */
  pathName(title: string): string { return title.split(':')[0].trim() || title; }

  // ── Study materials ───────────────────────────────────────────────────────
  private allMaterials = signal<Resource[]>([]);
  /** Featured first, then best rated, then newest: up to four for the home page. */
  materials = computed(() => [...this.allMaterials()]
    .sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured)
      || (b.averageRating ?? 0) - (a.averageRating ?? 0)
      || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
    .slice(0, 5));

  // ── Interview practice: up to three real practice questions, picked at random per visit ─
  demoSet = signal<DemoQuestion[]>([]);
  demoAt = signal(0);
  demo = computed(() => this.demoSet()[this.demoAt()] ?? null);
  /** Another sample question is waiting after this one. */
  demoHasMore = computed(() => this.demoAt() < this.demoSet().length - 1);
  private demoQuestionEls = viewChildren<ElementRef<HTMLElement>>('demoQuestion');
  heroImageFailed = signal(false);
  demoPick = signal<'A' | 'B' | 'C' | 'D' | null>(null);
  readonly demoKeys = ['A', 'B', 'C', 'D'] as const;

  /** Shows the next sample question and moves focus to it, so keyboard and screen reader users follow along. */
  nextDemo(): void {
    if (!this.demoHasMore()) return;
    this.demoAt.update(i => i + 1);
    this.demoPick.set(null);
    setTimeout(() => this.demoQuestionEls()[this.demoAt()]?.nativeElement.focus());
  }

  /** Question count rounded down to a friendly number: 784 → "780+". Exact below 100. */
  private questionCount = computed(() => {
    const n = this.exercises().length;
    return n >= 100 ? `${Math.floor(n / 10) * 10}+` : String(n);
  });

  /** The hero's supporting line, with the live question count when it has loaded. */
  heroLead = computed(() => {
    const n = this.exercises().length;
    return `${n ? this.questionCount() + ' questions' : 'Questions'} in JavaScript, TypeScript, Python (with NumPy, pandas and Matplotlib), SQL, React, HTML & CSS and system design. `
      + 'Write your answer in the browser, run real tests and see exactly what passed. Free to start, with courses when you want a teacher.';
  });

  /**
   * Facts under the hero, all from live data (never invented). The CMS can override them with
   * metadata.stats; a fact whose value is missing is left out.
   */
  facts = computed<{ label: string; value: string }[]>(() => {
    const m = this.hero()?.metadata as { stats?: { label: string; value: string }[] } | undefined;
    if (m?.stats?.length) return m.stats;
    // While loading, a fact with no value yet keeps its place (shown as a placeholder); after loading it is left out.
    const loading = !this.exercisesLoaded() || !this.foldersLoaded();
    return [
      { label: 'Coding questions', value: this.exercises().length ? this.questionCount() : '' },
      { label: 'Step-by-step paths', value: this.folders().length ? String(this.folders().length) : '' },
      { label: 'To start', value: 'Free' },
    ].filter(f => f.value || loading);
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
      desc: 'AWS architecture, containerization and CI/CD pipelines that keep releases fast and reliable.',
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
      a: 'Coding exercises that run right in your browser, in JavaScript, TypeScript, Python (including NumPy, pandas and Matplotlib), HTML & CSS, React and PostgreSQL, plus system design and AI system design questions you answer by drawing a diagram that is checked for load, latency, availability and cost. Step-by-step paths take you from easy to advanced one question at a time. Write your solution, press Run tests and see instantly what passed, with hints and a reference solution if you get stuck. The playground lets you practice your own questions with no tests at all.' },
    { q: 'Do I need to install anything to practice coding?',
      a: 'No. Everything runs in your browser, on any recent computer. Your code is saved in the browser as you type; sign in for free to keep it in your account and track your progress across devices.' },
    { q: 'What are the study materials?',
      a: 'Practice quizzes that explain every answer, flashcard sets and PDF study guides for interviews and certifications. Free ones open right away; paid ones include a free preview so you can try before buying.' },
    { q: 'What is the workspace?',
      a: 'A free area in your account that keeps your courses, library progress, study plan, tasks and job applications together, with reminders for interviews and follow-ups.' },
    { q: 'Will you send me emails?',
      a: 'Only if you ask. Tick "Email me about new courses and live classes" when you sign up, or turn it on later in Profile and settings. Every announcement has an unsubscribe link.' },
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
    this.courseSvc.upcomingCohorts(4).subscribe({ next: r => this.cohorts.set(r.data ?? []), error: () => {} });

    this.exerciseSvc.list().subscribe({ next: r => this.exercises.set(r.data ?? []), error: () => this.exercisesLoaded.set(true), complete: () => this.exercisesLoaded.set(true) });
    this.exerciseSvc.folders().subscribe({
      next: r => this.folders.set(r.data ?? []),
      error: () => this.foldersLoaded.set(true),
      complete: () => this.foldersLoaded.set(true),
    });

    this.resourceSvc.getPublished()
      .pipe(catchError(() => of({ success: false, data: [] as Resource[] })))
      .subscribe(res => { this.allMaterials.set(res.data ?? []); this.loadDemo(res.data ?? []); });
  }

  /**
   * Fills the hero with up to three sample questions, drawn at random from up to three quizzes
   * (free first, then featured, then the largest). For a paid quiz the API only returns its free
   * preview questions, so nothing paid is shown. Nothing is stored: a new visit gets a new draw.
   */
  private loadDemo(materials: Resource[]): void {
    const quizzes = materials
      .filter(r => r.type === 'MULTIPLE_CHOICE' && r._id)
      .sort((a, b) => Number(!!a.isPaid) - Number(!!b.isPaid)
        || Number(!!b.isFeatured) - Number(!!a.isFeatured)
        || (b.lessonCount ?? 0) - (a.lessonCount ?? 0))
      .slice(0, 3);
    if (!quizzes.length) return;
    forkJoin(quizzes.map(quiz => this.resourceSvc.getQuestions(quiz._id!).pipe(catchError(() => of(null)))))
      .subscribe(results => {
        const sets = quizzes.map((quiz, i) => {
          const res = results[i];
          return {
            resource: { ...quiz, lessonCount: quiz.lessonCount || (res?.isPreview ? 0 : res?.data?.length) },
            questions: res?.data,
          };
        });
        this.demoSet.set(pickDemoQuestions(sets));
        this.demoAt.set(0);
      });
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

  /** Free, or the price paid at checkout (sale price when there is one). */
  materialPrice(r: Resource): string {
    if (!r.isPaid) return 'Free';
    const p = r.pricing?.salePrice ?? r.price ?? 0;
    return formatUsd(p);
  }

  discTypePill(type: string): string {
    return ({ PDF: 'PDF guide', MULTIPLE_CHOICE: 'Quiz', SHORT_ANSWER: 'Flashcards', BUNDLE: 'Bundle' } as Record<string, string>)[type] ?? type;
  }
}
