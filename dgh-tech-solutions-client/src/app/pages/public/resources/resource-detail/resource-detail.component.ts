import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed, effect } from '@angular/core';
import { finalize, forkJoin, of, catchError, map } from 'rxjs';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl, Title } from '@angular/platform-browser';
import { SeoService } from '../../../../core/services/seo.service';
import { ResourceService } from '../../../../core/services/resource.service';
import { PaymentService } from '../../../../core/services/payment.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { ReviewService } from '../../../../core/services/review.service';
import { ProgressService } from '../../../../core/services/progress.service';
import { ToastService }    from '../../../../core/services/toast.service';
import { CartService }     from '../../../../core/services/cart.service';
import { Resource, McqQuestion, ShortAnswerCard, Review, CourseProgress } from '../../../../core/models';
import { StarRatingComponent } from '../../../../shared/components/star-rating/star-rating.component';
import { ReviewPopupComponent } from '../../../../shared/components/review-popup/review-popup.component';

type AnswerState = { selected: string | null; revealed: boolean };
type Choice = 'A' | 'B' | 'C' | 'D';

const TYPE_LABEL: Record<string, string> = {
  PDF: 'PDF guide', MULTIPLE_CHOICE: 'Practice quiz', SHORT_ANSWER: 'Flashcards', BUNDLE: 'Bundle',
};

/**
 * PDFs are shown in an iframe, which Angular only accepts as a trusted resource URL.
 * Only https links, this site's own paths and (for local development) localhost are trusted.
 */
export function pdfEmbedUrl(raw: string | undefined, origin: string): string | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw, origin); } catch { return null; }
  const local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');   // local storage during development
  if (u.protocol !== 'https:' && u.origin !== origin && !local) return null;
  u.hash = 'toolbar=0&navpanes=0';
  return u.toString();
}

@Component({
  selector: 'app-resource-detail',
  standalone: true,
  imports: [RouterLink, DatePipe, NgTemplateOutlet, StarRatingComponent, ReviewPopupComponent],
  templateUrl: './resource-detail.component.html',
  styleUrls: ['./resource-detail.component.scss'],
})
export class ResourceDetailComponent implements OnInit, OnDestroy {
  resource       = signal<Resource | null>(null);
  questions      = signal<McqQuestion[]>([]);
  cards          = signal<ShortAnswerCard[]>([]);
  bundleItems    = signal<Resource[]>([]);
  /** The signed PDF link was requested and did not come back (e.g. storage unavailable). */
  pdfFailed      = signal(false);
  /** Free preview of a paid PDF: a short file made of the first pages. */
  pdfPreviewSrc   = signal<SafeResourceUrl | null>(null);
  pdfPreviewPages = signal(0);
  pdfTotalPages   = signal(0);
  pdfPreviewError = signal('');
  private pdfPreviewObjectUrl: string | null = null;
  loading        = signal(true);
  errorMsg       = signal('');
  private seo = inject(SeoService);

  // ── MCQ state ──────────────────────────────────────────────────────────────
  currentQIndex     = signal(0);
  answerStates      = signal<AnswerState[]>([]);

  // ── Flashcard state ────────────────────────────────────────────────────────
  currentCardIndex  = signal(0);
  cardFlipped       = signal(false);

  /** Chosen on the overview before starting; only applies to a fresh start. */
  shuffle = signal(false);

  // ── Session screens ────────────────────────────────────────────────────────
  showPhaseComplete = signal(false);
  /** End-of-session screen: quiz results or "all cards done". */
  finished          = signal(false);

  // ── Access / payment state ─────────────────────────────────────────────────
  requiresPurchase  = signal(false);
  hasAccess         = signal(false);
  checkingOut       = signal(false);
  checkoutError     = signal('');
  savedToLibrary    = signal(false);
  savingToLibrary   = signal(false);
  isPreviewContent  = signal(false);
  addingToCart      = signal(false);

  // ── Review state ──────────────────────────────────────────────────────────
  reviews           = signal<Review[]>([]);
  reviewsLoading    = signal(false);
  avgRating         = signal(0);
  reviewCount       = signal(0);
  showReviewPopup   = signal(false);
  hasReviewed       = signal(false);

  // ── Progress state ─────────────────────────────────────────────────────────
  courseProgress       = signal<CourseProgress | null>(null);
  progressLoaded       = signal(false);
  /**
   *  'off'      → overview (default)
   *  'learning' → quiz / flashcards / PDF reader
   *  'review'   → quiz with answers shown (after completion)
   */
  learningMode         = signal<'off' | 'learning' | 'review'>('off');
  showStartOverConfirm = signal(false);

  // ── Auto-start (navigated from My library with ?learn=1) ────────────────────
  private _autoStart = false;
  autoStartPending = signal(false);

  private readonly REVIEW_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
  private readonly PDF_ENGAGEMENT_MS  = 90_000;
  private _pdfReviewTimer?: ReturnType<typeof setTimeout>;

  private toastSvc  = inject(ToastService);
  private sanitizer = inject(DomSanitizer);
  cartSvc           = inject(CartService);

  // ── Basic computed ─────────────────────────────────────────────────────────
  currentQuestion = computed((): McqQuestion | undefined => this.questions()[this.currentQIndex()]);
  currentCard     = computed((): ShortAnswerCard | undefined => this.cards()[this.currentCardIndex()]);
  currentAnswer   = computed((): AnswerState => this.answerStates()[this.currentQIndex()] ?? { selected: null, revealed: false });
  isCorrect       = computed(() => this.currentAnswer().selected === (this.currentQuestion()?.correctAnswer ?? ''));

  isQuiz  = computed(() => this.resource()?.type === 'MULTIPLE_CHOICE');
  isCards = computed(() => this.resource()?.type === 'SHORT_ANSWER');
  isPdf   = computed(() => this.resource()?.type === 'PDF');
  isBundle = computed(() => this.resource()?.type === 'BUNDLE');

  typeLabel = computed(() => TYPE_LABEL[this.resource()?.type ?? ''] ?? '');
  /** "questions" / "flashcards" — plural noun for the item count. */
  itemNoun  = computed(() => this.isQuiz() ? 'questions' : this.isCards() ? 'flashcards' : this.isPdf() ? 'pages' : 'items');

  /** Price shown on the page (sale price, falling back to the legacy field). */
  price    = computed(() => { const r = this.resource(); return r?.pricing?.salePrice || r?.price || 0; });
  oldPrice = computed(() => { const o = this.resource()?.pricing?.oldPrice ?? 0; return o > this.price() ? o : 0; });
  discount = computed(() => this.oldPrice() ? (this.resource()?.pricing?.discountPercent || Math.round((1 - this.price() / this.oldPrice()) * 100)) : 0);

  pdfSrc = computed((): SafeResourceUrl | null => {
    const url = pdfEmbedUrl(this.resource()?.pdfUrl, typeof window === 'undefined' ? 'https://localhost' : window.location.origin);
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });

  // ── Progress computed ──────────────────────────────────────────────────────
  canTrackProgress = computed(() => {
    const r = this.resource();
    if (!r || !this.userAuth.isLoggedIn()) return false;
    if (r.type === 'BUNDLE') return false;
    return !r.isPaid || this.hasAccess();
  });

  progressPct  = computed(() => this.courseProgress()?.progressPercentage ?? 0);
  hasStarted   = computed(() => { const p = this.courseProgress(); return !!p && p.status !== 'not_started'; });
  isCompleted  = computed(() => this.courseProgress()?.status === 'completed');

  answeredCount = computed(() => this.answerStates().filter(s => s.revealed).length);
  unansweredCount = computed(() => this.questions().length - this.answeredCount());

  /** Live percentage from what is on screen; PDFs use the stored value. */
  localProgressPct = computed(() => {
    const r = this.resource();
    if (!r) return 0;
    if (r.type === 'MULTIPLE_CHOICE') {
      const total = this.questions().length;
      return total ? Math.round((this.answeredCount() / total) * 100) : 0;
    }
    if (r.type === 'SHORT_ANSWER') {
      const total = this.cards().length;
      return total ? Math.round(((this.currentCardIndex() + 1) / total) * 100) : 0;
    }
    return Math.round(Math.min(100, Math.max(0, this.progressPct())));
  });

  /** Never shows less than what is saved, and moves as soon as the learner answers. */
  displayPct = computed(() => Math.min(100, Math.max(this.localProgressPct(), this.progressPct())));

  mcqScore = computed(() => {
    const qs = this.questions();
    return this.answerStates().filter((s, i) => s.revealed && s.selected === (qs[i]?.correctAnswer ?? '')).length;
  });
  incorrectCount = computed(() => this.answeredCount() - this.mcqScore());
  scorePct = computed(() => this.questions().length ? Math.round((this.mcqScore() / this.questions().length) * 100) : 0);

  /** Wrong answers, for the results screen. */
  missed = computed(() => {
    const qs = this.questions();
    return this.answerStates()
      .map((s, i) => ({ s, i, q: qs[i] }))
      .filter(x => x.q && x.s.revealed && x.s.selected !== x.q.correctAnswer)
      .map(x => ({ index: x.i, question: x.q, selected: x.s.selected as Choice | null }));
  });

  firstUnanswered = computed(() => this.answerStates().findIndex(s => !s.revealed));

  /**
   *  'not_started' → Start
   *  'in_progress' → Continue + Start over
   *  'completed'   → Review / Study again + Start over
   *  'no_access'   → Price, cart, buy, free sample
   */
  ctaState = computed<'not_started' | 'in_progress' | 'completed' | 'no_access'>(() => {
    if (this.requiresPurchase() && !this.hasAccess()) return 'no_access';
    if (this.isCompleted()) return 'completed';
    if (this.hasStarted() && this.displayPct() > 0) return 'in_progress';
    return 'not_started';
  });

  /** "Continue — question 3 of 6" style position for the overview button. */
  resumePosition = computed(() => {
    if (this.isQuiz() && this.questions().length) {
      const i = this.firstUnanswered();
      return `question ${(i >= 0 ? i : this.questions().length - 1) + 1} of ${this.questions().length}`;
    }
    if (this.isCards() && this.cards().length) return `card ${this.currentCardIndex() + 1} of ${this.cards().length}`;
    return '';
  });

  /** A PDF material whose file hasn't been added yet: nothing to read or buy. */
  pdfMissing = computed(() => this.isPdf() && !this.resource()?.hasPdf && !this.resource()?.pdfUrl);

  /** A free sample exists for quizzes and flashcards when the server sent preview items. */
  hasSample = computed(() => {
    const r = this.resource();
    if (this.isPdf()) return !!r?.isPaid && !this.hasAccess() && !!r?.hasPdf && (r?.previewPageLimit ?? 0) > 0;
    return this.isPreviewContent() && (this.questions().length > 0 || this.cards().length > 0);
  });
  /** PDFs: preview pages for someone who hasn't bought it. Quizzes/cards: the server sent sample items. */
  private isPdfPreview = computed(() => this.isPdf() && this.ctaState() === 'no_access');
  isPreviewMode = computed(() => (this.isPreviewContent() || this.isPdfPreview()) && this.learningMode() !== 'off');
  sampleCount = computed(() => {
    if (this.isPdf()) return this.pdfPreviewPages() || this.resource()?.previewPageLimit || 0;
    return this.isQuiz() ? this.questions().length : this.cards().length;
  });

  /** The learner reached the last sample item and has seen its answer. */
  sampleEnded = computed(() => {
    if (!this.isPreviewMode()) return false;
    if (this.isQuiz()) return this.isLastQuestion() && this.currentAnswer().revealed;
    return this.isLastCard() && this.cardFlipped();
  });

  /** Position shown in the learning top bar. */
  position = computed(() => {
    if (this.isQuiz() && this.questions().length) return `Question ${this.currentQIndex() + 1} of ${this.questions().length}`;
    if (this.isCards() && this.cards().length) return `Card ${this.currentCardIndex() + 1} of ${this.cards().length}`;
    return '';
  });
  /** Progress bar in the learning top bar. */
  barPct = computed(() => {
    if (this.isPreviewMode()) {
      const n = this.sampleCount();
      const i = this.isQuiz() ? this.currentQIndex() : this.currentCardIndex();
      return n ? Math.round(((i + 1) / n) * 100) : 0;
    }
    return this.displayPct();
  });

  canWriteReview = computed(() =>
    this.userAuth.isLoggedIn() && !this.hasReviewed() && (!this.resource()?.isPaid || this.hasAccess()));

  // ── Phases ─────────────────────────────────────────────────────────────────
  isPhased = computed(() => {
    const lv = this.resource()?.level ?? '';
    return lv === 'Beginner → Intermediate' || lv === 'Intermediate → Advanced';
  });
  phase1QCount    = computed(() => this.questions().filter(q => (q.phase ?? 1) === 1).length);
  phase1CardCount = computed(() => this.cards().filter(c => (c.phase ?? 1) === 1).length);
  activeQPhase    = computed(() => this.isPhased() && this.currentQIndex() >= this.phase1QCount() ? 2 : 1);
  activeCardPhase = computed(() => this.isPhased() && this.currentCardIndex() >= this.phase1CardCount() ? 2 : 1);
  phaseLabel1 = computed(() => {
    const lv = this.resource()?.level ?? '';
    if (lv === 'Beginner → Intermediate') return 'Beginner';
    if (lv === 'Intermediate → Advanced') return 'Intermediate';
    return 'Part 1';
  });
  phaseLabel2 = computed(() => {
    const lv = this.resource()?.level ?? '';
    if (lv === 'Beginner → Intermediate') return 'Intermediate';
    if (lv === 'Intermediate → Advanced') return 'Advanced';
    return 'Part 2';
  });
  /** Phase label for the item on screen (empty when not phased). */
  currentPhaseLabel = computed(() => {
    if (!this.isPhased()) return '';
    const phase = this.isQuiz() ? this.activeQPhase() : this.activeCardPhase();
    return phase === 1 ? this.phaseLabel1() : this.phaseLabel2();
  });

  isLastQuestion  = computed(() => this.currentQIndex() === this.questions().length - 1);
  isFirstQuestion = computed(() => this.currentQIndex() === 0);
  mcqComplete     = computed(() => this.answerStates().length > 0 && this.answerStates().every(s => s.revealed));
  isLastCard  = computed(() => this.currentCardIndex() === this.cards().length - 1);
  isFirstCard = computed(() => this.currentCardIndex() === 0);

  /** Phase break comes after the last phase-1 item when a phase 2 exists. */
  atPhaseBoundary = computed(() => {
    if (!this.isPhased() || this.isPreviewMode()) return false;
    if (this.isQuiz()) return this.currentQIndex() === this.phase1QCount() - 1 && this.questions().length > this.phase1QCount();
    return this.currentCardIndex() === this.phase1CardCount() - 1 && this.cards().length > this.phase1CardCount();
  });

  readonly choices: Choice[] = ['A', 'B', 'C', 'D'];

  constructor(
    private route:       ActivatedRoute,
    private router:      Router,
    private resourceSvc: ResourceService,
    private paymentSvc:  PaymentService,
    public  userAuth:    UserAuthService,
    private reviewSvc:   ReviewService,
    private progressSvc: ProgressService,
  ) {
    // The tab title and search description follow the study material once it loads.
    const title = inject(Title), seo = this.seo;
    effect(() => {
      const r = this.resource();
      if (!r?.title) return;
      title.setTitle(`${r.title} | Study materials | DGH Tech Solutions`);
      if (r.description) seo.setDescription(r.description);
    });
    // Each screen change starts at the top, so a learner who scrolled the overview isn't dropped mid-page.
    effect(() => {
      this.learningMode(); this.finished(); this.showPhaseComplete();
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this._pdfReviewTimer);
    if (this.pdfPreviewObjectUrl) URL.revokeObjectURL(this.pdfPreviewObjectUrl);
  }

  /** Downloads the short preview file once and shows it from memory (the full PDF is never requested). */
  loadPdfPreview(): void {
    if (this.pdfPreviewSrc()) return;
    this.pdfPreviewError.set('');
    this.resourceSvc.getPdfPreview(this.id).subscribe({
      next: (res) => {
        if (!res.body) { this.pdfPreviewError.set('The preview is empty.'); return; }
        this.pdfPreviewPages.set(Number(res.headers.get('X-Preview-Pages')) || this.resource()?.previewPageLimit || 0);
        this.pdfTotalPages.set(Number(res.headers.get('X-Total-Pages')) || 0);
        const blob = new Blob([res.body], { type: 'application/pdf' });
        this.pdfPreviewObjectUrl = URL.createObjectURL(blob);
        this.pdfPreviewSrc.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfPreviewObjectUrl + '#toolbar=0&navpanes=0'));
      },
      error: (e: HttpErrorResponse) => {
        // 409: the reader has full access after all (e.g. bought it in another tab).
        if (e.status === 409) { this.hasAccess.set(true); this.requiresPurchase.set(false); this.fetchPdfLink(this.id); return; }
        this.pdfPreviewError.set('The preview could not be loaded. Please try again in a moment.');
      },
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    this._autoStart = this.route.snapshot.queryParamMap.get('learn') === '1';
    if (this._autoStart) this.autoStartPending.set(true);

    const state = (history.state as { resource?: Resource }).resource;
    if (state?._id === id) {
      this.resource.set(state);
      this.loadContent(id);
    } else {
      this.resourceSvc.getById(id).subscribe({
        next:  (r) => { this.resource.set(r.data ?? null); this.loadContent(id); },
        error: ()  => { this.errorMsg.set('This study material could not be found.'); this.loading.set(false); this.seo.markNotFound(); },
      });
    }
  }

  private get id(): string { return this.route.snapshot.paramMap.get('id')!; }

  private loadContent(id: string): void {
    const r = this.resource();
    if (!r) { this.loading.set(false); return; }

    this.loadReviews(id);
    if (r.averageRating !== undefined) this.avgRating.set(r.averageRating);
    if (r.reviewCount   !== undefined) this.reviewCount.set(r.reviewCount);
    if (r.type === 'BUNDLE') this.loadBundleItems(r);

    if (this.userAuth.isLoggedIn()) {
      this.reviewSvc.getMyReview(id).subscribe({ next: (res) => this.hasReviewed.set(!!res.data), error: () => {} });
    }

    if (r.isPaid && this.userAuth.isLoggedIn()) {
      this.paymentSvc.checkAccess(id).subscribe({
        next: (res) => {
          const access = !!res.data?.hasAccess;
          if (access) this.hasAccess.set(true);
          // Lists never include a paid PDF's location; fetch it now that access is confirmed.
          if (access && r.type === 'PDF' && !r.pdfUrl && r.hasPdf) this.fetchPdfLink(id);
          this.fetchContent(id, r.type);
          if (r.type === 'PDF' && access) this.schedulePdfReviewPrompt(id);
        },
        error: () => this.fetchContent(id, r.type),
      });
    } else {
      if (!r.isPaid && this.userAuth.isLoggedIn()) {
        this.paymentSvc.getMyLibrary().subscribe({
          next: (res) => {
            const savedIds = new Set((res.data?.savedFree ?? []).map(i => i.resource._id!).filter(Boolean));
            this.savedToLibrary.set(savedIds.has(id));
          },
          error: () => {},
        });
      }
      // Lists omit uploaded PDF locations (they are issued as signed links); fetch the detail for one.
      if (!r.isPaid && r.type === 'PDF' && !r.pdfUrl && r.hasPdf) this.fetchPdfLink(id);
      this.fetchContent(id, r.type);
    }
  }

  /** Lists never carry a PDF's location; the detail call returns a signed link for readers with access. */
  private fetchPdfLink(id: string): void {
    this.pdfFailed.set(false);
    this.resourceSvc.getById(id).subscribe({
      next: full => {
        if (full.data) this.resource.set(full.data);
        if (!full.data?.pdfUrl) this.pdfFailed.set(true);
      },
      error: () => this.pdfFailed.set(true),
    });
  }

  retryPdf(): void { this.fetchPdfLink(this.id); }

  /** Bundles store only ids; load each item so the page can name what is included. */
  private loadBundleItems(r: Resource): void {
    const ids = r.includedResourceIds ?? [];
    if (!ids.length) return;
    forkJoin(ids.map(i => this.resourceSvc.getById(i).pipe(map(res => res.data ?? null), catchError(() => of(null)))))
      .subscribe(items => this.bundleItems.set(items.filter((x): x is Resource => !!x)));
  }

  private loadReviews(id: string): void {
    this.reviewsLoading.set(true);
    this.reviewSvc.getReviews(id).subscribe({
      next:  (res) => { this.reviews.set(res.data ?? []); this.reviewsLoading.set(false); },
      error: ()    => { this.reviewsLoading.set(false); },
    });
  }

  private triggerReviewCheck(id: string): void {
    if (!this.userAuth.isLoggedIn() || this.hasReviewed() || this.isReviewDismissedRecently(id)) return;
    this.reviewSvc.getMyReview(id).subscribe({
      next: (res) => {
        if (res.data) this.hasReviewed.set(true);
        else setTimeout(() => this.showReviewPopup.set(true), 1500);
      },
      error: () => {},
    });
  }

  private isReviewDismissedRecently(id: string): boolean {
    const stored = localStorage.getItem(`review-dismissed-${id}`);
    return !!stored && Date.now() - parseInt(stored, 10) < this.REVIEW_COOLDOWN_MS;
  }

  private schedulePdfReviewPrompt(id: string): void {
    clearTimeout(this._pdfReviewTimer);
    this._pdfReviewTimer = setTimeout(() => this.triggerReviewCheck(id), this.PDF_ENGAGEMENT_MS);
  }

  /** After content loads: restore progress, or auto-start when opened from My library. */
  private afterContent(id: string): void {
    this.loading.set(false);
    if (this.canTrackProgress()) { this.loadProgress(id); return; }
    this.autoStartPending.set(false);
    if (this._autoStart) { this._autoStart = false; if (!this.isBundle() && this.ctaState() !== 'no_access') this.startLearning(); }
  }

  private fetchContent(id: string, type: string): void {
    const onError = (err: HttpErrorResponse) => {
      if (err.status === 402) this.requiresPurchase.set(true);
      this.autoStartPending.set(false);
      this.loading.set(false);
    };
    if (type === 'MULTIPLE_CHOICE') {
      this.resourceSvc.getQuestions(id).subscribe({
        next: (res) => {
          const qs = res.data ?? [];
          this.questions.set(qs);
          this.answerStates.set(qs.map(() => ({ selected: null, revealed: false })));
          if (res.isPreview) { this.isPreviewContent.set(true); this.requiresPurchase.set(true); }
          this.afterContent(id);
        },
        error: onError,
      });
    } else if (type === 'SHORT_ANSWER') {
      this.resourceSvc.getCards(id).subscribe({
        next: (res) => {
          this.cards.set(res.data ?? []);
          if (res.isPreview) { this.isPreviewContent.set(true); this.requiresPurchase.set(true); }
          this.afterContent(id);
        },
        error: onError,
      });
    } else {
      if (this.resource()?.isPaid && !this.hasAccess()) this.requiresPurchase.set(true);
      if (type === 'PDF' && !this.resource()?.isPaid) this.schedulePdfReviewPrompt(id);
      this.afterContent(id);
    }
  }

  // ── Progress ───────────────────────────────────────────────────────────────

  private localKey(resourceId: string): string {
    const uid = this.userAuth.currentUser()?._id ?? 'guest';
    return `learningProgress:${uid}:${resourceId}`;
  }

  /** Remembers which choice was picked (the server stores only which questions were answered). */
  private saveLocalProgress(resourceId: string, states: AnswerState[]): void {
    try {
      const qs = this.questions();
      const selectedAnswers: Record<string, string> = {};
      qs.forEach((q, i) => { const s = states[i]; if (s?.revealed && s.selected) selectedAnswers[String(q._id)] = s.selected; });
      const done = states.every(s => s.revealed);
      localStorage.setItem(this.localKey(resourceId), JSON.stringify({
        currentQuestionIndex: this.currentQIndex(),
        answeredQuestions: qs.filter((_, i) => states[i]?.revealed).map(q => String(q._id)),
        selectedAnswers,
        score: states.filter((s, i) => s.revealed && s.selected === (qs[i]?.correctAnswer ?? '')).length,
        progressPercentage: this.localProgressPct(),
        completed: done,
        startedAt: this.courseProgress()?.startedAt ?? new Date().toISOString(),
        completedAt: done ? new Date().toISOString() : undefined,
        lastAccessedAt: new Date().toISOString(),
      }));
    } catch { /* storage full or blocked */ }
  }

  private savedSelections(resourceId: string): { answered: Set<string>; selected: Record<string, string> } {
    try {
      const raw = localStorage.getItem(this.localKey(resourceId));
      if (raw) {
        const p = JSON.parse(raw) as { selectedAnswers?: Record<string, string>; answeredQuestions?: string[] };
        return { answered: new Set(p.answeredQuestions ?? []), selected: p.selectedAnswers ?? {} };
      }
    } catch { /* ignore */ }
    return { answered: new Set(), selected: {} };
  }

  private applyAnswered(answered: Set<string>, selected: Record<string, string>): void {
    const qs = this.questions();
    if (answered.size === 0) return;
    this.answerStates.set(qs.map(q => {
      const qId = String(q._id);
      return answered.has(qId) ? { selected: selected[qId] ?? q.correctAnswer ?? null, revealed: true } : { selected: null, revealed: false };
    }));
    const first = qs.findIndex(q => !answered.has(String(q._id)));
    this.currentQIndex.set(first >= 0 ? first : qs.length - 1);
  }

  private restoreFromLocal(resourceId: string): void {
    const { answered, selected } = this.savedSelections(resourceId);
    this.applyAnswered(answered, selected);
    this.progressLoaded.set(true);
  }

  private loadProgress(id: string): void {
    this.progressSvc.getProgress(id).subscribe({
      next: (res) => {
        const p = res.data ?? null;
        this.courseProgress.set(p);
        this.progressLoaded.set(true);
        if (p && p.progressPercentage > 0) this.restorePosition(p);
        const r = this.resource();
        if (r?.type === 'PDF' && this.hasAccess() && (!p || p.status === 'not_started')) {
          setTimeout(() => this.initPdfProgress(id), 2000);
        }
        this.autoStartPending.set(false);
        if (this._autoStart && r && r.type !== 'BUNDLE') {
          this._autoStart = false;
          const state = this.ctaState();
          if (state === 'completed')        this.reviewAgain();
          else if (state === 'in_progress') this.resumeLearning();
          else if (state === 'not_started') this.startLearning();
        }
      },
      error: () => {
        this.restoreFromLocal(id);
        this.autoStartPending.set(false);
        if (this._autoStart) {
          this._autoStart = false;
          if (!this.isBundle()) this.startLearning();
        }
      },
    });
  }

  private restorePosition(p: CourseProgress): void {
    const r = this.resource();
    if (!r) return;
    if (r.type === 'MULTIPLE_CHOICE') {
      const completed = new Set((p.completedItemIds ?? []).map(String));
      this.applyAnswered(completed, this.savedSelections(this.id).selected);
    } else if (r.type === 'SHORT_ANSWER' && p.currentItemId) {
      const idx = this.cards().findIndex((c) => String(c._id) === String(p.currentItemId));
      if (idx >= 0) this.currentCardIndex.set(idx);
    }
  }

  private syncMcqProgress(id: string, states: AnswerState[]): void {
    if (!this.canTrackProgress()) return;
    const qs = this.questions();
    const completedItemIds = qs.map((q, i) => (states[i]?.revealed ? String(q._id ?? '') : '')).filter(Boolean);
    const currentItemId = qs[this.currentQIndex()]?._id ?? null;
    this.progressSvc.updateProgress(id, { completedItemIds, currentItemId })
      .subscribe({ next: (res) => this.courseProgress.set(res.data ?? null), error: () => {} });
  }

  private syncCardProgress(id: string): void {
    if (!this.canTrackProgress()) return;
    const cs  = this.cards();
    const idx = this.currentCardIndex();
    const completedItemIds = cs.slice(0, idx + 1).map((c) => String(c._id ?? '')).filter(Boolean);
    this.progressSvc.updateProgress(id, { completedItemIds, currentItemId: cs[idx]?._id ?? null })
      .subscribe({ next: (res) => this.courseProgress.set(res.data ?? null), error: () => {} });
  }

  /** Last flashcard → "Finish": records every card as done and shows the finish screen. */
  finishCards(): void {
    this.finished.set(true);
    if (!this.canTrackProgress()) return;
    const cs = this.cards();
    this.progressSvc.updateProgress(this.id, {
      completedItemIds: cs.map((c) => String(c._id ?? '')).filter(Boolean),
      currentItemId: cs[cs.length - 1]?._id ?? null,
    }).subscribe({ next: (res) => this.courseProgress.set(res.data ?? null), error: () => {} });
    this.triggerReviewCheck(this.id);
  }

  private initPdfProgress(id: string): void {
    if (!this.canTrackProgress()) return;
    const existing = this.courseProgress();
    if (existing && existing.status !== 'not_started') return;
    this.progressSvc.updateProgress(id, { currentItemId: 'pdf', progressPercentage: 10, status: 'in_progress' })
      .subscribe({ next: (res) => this.courseProgress.set(res.data ?? null), error: () => {} });
  }

  markPdfComplete(): void {
    this.progressSvc.updateProgress(this.id, { currentItemId: 'pdf', progressPercentage: 100, status: 'completed' })
      .subscribe({
        next: (res) => { this.courseProgress.set(res.data ?? null); this.toastSvc.show('Marked as read.'); },
        error: () => this.toastSvc.show('Could not save. Please try again.', 'error'),
      });
  }

  // ── Starting, resuming, leaving ────────────────────────────────────────────

  startLearning(): void {
    this.showPhaseComplete.set(false);
    this.finished.set(false);

    if (this.shuffle() && !this.isPreviewContent()) {
      const mix = <T extends { phase?: number }>(items: T[]): T[] => {
        const shuffled = (xs: T[]) => xs.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(p => p[1]);
        // Phased material keeps its order of parts and shuffles inside each part.
        return this.isPhased()
          ? [...shuffled(items.filter(x => (x.phase ?? 1) === 1)), ...shuffled(items.filter(x => (x.phase ?? 1) === 2))]
          : shuffled(items);
      };
      if (this.isQuiz())  this.questions.set(mix(this.questions()));
      if (this.isCards()) this.cards.set(mix(this.cards()));
    }
    this.answerStates.set(this.questions().map(() => ({ selected: null, revealed: false })));

    this.learningMode.set('learning');
    this.currentQIndex.set(0);
    this.currentCardIndex.set(0);
    this.cardFlipped.set(false);

    if (!this.canTrackProgress() || this.isPdf()) return;
    const currentItemId = this.isQuiz() ? (this.questions()[0]?._id ?? null) : (this.cards()[0]?._id ?? null);
    this.progressSvc.updateProgress(this.id, { completedItemIds: [], currentItemId, status: 'in_progress' })
      .subscribe({ next: (res) => this.courseProgress.set(res.data ?? null), error: () => {} });
  }

  /** Opens the free sample (paid material, not yet bought). */
  openSample(): void {
    if (this.isPdf()) this.loadPdfPreview();
    this.finished.set(false);
    this.learningMode.set('learning');
    this.currentQIndex.set(0);
    this.currentCardIndex.set(0);
    this.cardFlipped.set(false);
  }

  resumeLearning(): void {
    this.finished.set(false);
    this.learningMode.set('learning');
    const p = this.courseProgress();
    if (p) this.restorePosition(p);
  }

  /** Completed quiz: walk through every question with the answers shown. */
  reviewAgain(): void {
    this.finished.set(false);
    this.showPhaseComplete.set(false);
    this.learningMode.set(this.isQuiz() ? 'review' : 'learning');
    this.currentQIndex.set(0);
    this.currentCardIndex.set(0);
    this.cardFlipped.set(false);
  }

  backToIntro(): void {
    this.learningMode.set('off');
    this.finished.set(false);
    this.showPhaseComplete.set(false);
  }

  confirmStartOver(): void { this.showStartOverConfirm.set(true); }
  cancelStartOver(): void { this.showStartOverConfirm.set(false); }

  /** Clears progress here and on the server; `thenStart` begins a fresh attempt right away. */
  resetProgress(thenStart = false): void {
    this.showStartOverConfirm.set(false);
    this.showPhaseComplete.set(false);
    this.finished.set(false);
    this.currentQIndex.set(0);
    this.currentCardIndex.set(0);
    this.answerStates.set(this.questions().map(() => ({ selected: null, revealed: false })));
    this.cardFlipped.set(false);
    try { localStorage.removeItem(this.localKey(this.id)); } catch { /* ignore */ }

    if (!this.canTrackProgress()) {
      this.courseProgress.set(null);
      if (thenStart) this.startLearning(); else this.learningMode.set('off');
      return;
    }
    this.progressSvc.resetProgress(this.id).subscribe({
      next: (res) => {
        this.courseProgress.set(res.data ?? null);
        if (thenStart) this.startLearning(); else this.learningMode.set('off');
      },
      error: () => this.toastSvc.show('Could not reset your progress. Please try again.', 'error'),
    });
  }

  // ── Text helpers ───────────────────────────────────────────────────────────

  normalizeText(text: string): string { return this.cleanDescription(text); }

  /** Collapses text duplicated by data entry, e.g. "AWS AWS AWS" → "AWS". Other text is untouched. */
  cleanDescription(text: string): string {
    if (!text) return '';
    const t = text.trim();
    const words = t.split(/\s+/);
    if (words.length < 4) return t;
    outer: for (let n = 1; n <= Math.floor(words.length / 2); n++) {
      if (words.length % n !== 0) continue;
      for (let i = n; i < words.length; i++) {
        if (words[i].toLowerCase() !== words[i % n].toLowerCase()) continue outer;
      }
      return words.slice(0, n).join(' ');
    }
    return t;
  }

  typeBadge(type: string): string { return TYPE_LABEL[type] ?? type; }

  /** Count line for a bundle item, e.g. "Practice quiz · 6 questions". */
  itemSummary(r: Resource): string {
    const noun = r.type === 'MULTIPLE_CHOICE' ? 'questions' : r.type === 'SHORT_ANSWER' ? 'flashcards' : '';
    return [this.typeBadge(r.type), r.lessonCount && noun ? `${r.lessonCount} ${noun}` : '', r.duration].filter(Boolean).join(' · ');
  }

  // ── Quiz ───────────────────────────────────────────────────────────────────

  selectAnswer(choice: string): void {
    if (this.learningMode() === 'review') return;
    const current = this.answerStates()[this.currentQIndex()];
    if (!current || current.revealed) return;
    const updated = [...this.answerStates()];
    updated[this.currentQIndex()] = { selected: choice, revealed: true };
    this.answerStates.set(updated);
    if (this.isPreviewMode()) return;
    this.saveLocalProgress(this.id, updated);
    this.syncMcqProgress(this.id, updated);
    if (updated.every(s => s.revealed)) this.triggerReviewCheck(this.id);
  }

  getChoice(label: string): string {
    const q = this.currentQuestion();
    return q ? q.choices[label as Choice] : '';
  }
  choiceText(q: McqQuestion, label: Choice | null): string { return label ? q.choices[label] : ''; }

  prevQuestion(): void { if (this.currentQIndex() > 0) this.currentQIndex.update(i => i - 1); }

  nextQuestion(): void {
    if (this.atPhaseBoundary() && this.learningMode() === 'learning') { this.showPhaseComplete.set(true); return; }
    if (this.currentQIndex() < this.questions().length - 1) this.currentQIndex.update(i => i + 1);
  }

  /** Last question → results screen (score, missed questions). */
  seeResults(): void { this.finished.set(true); }

  /** Completed quiz, from the overview: straight to the results screen. */
  seeResultsFromOverview(): void {
    this.showPhaseComplete.set(false);
    this.learningMode.set('review');
    this.finished.set(true);
  }

  /** Jump to a question from the results screen: answered ones open read-only, skipped ones can be answered. */
  goToQuestion(i: number): void {
    this.finished.set(false);
    this.showPhaseComplete.set(false);
    this.learningMode.set(this.mcqComplete() ? 'review' : 'learning');
    this.currentQIndex.set(Math.max(0, i));
  }

  continueToPhase2(): void {
    this.showPhaseComplete.set(false);
    if (this.isQuiz()) this.currentQIndex.set(this.phase1QCount());
    else { this.currentCardIndex.set(this.phase1CardCount()); this.cardFlipped.set(false); this.syncCardProgress(this.id); }
  }

  // ── Flashcards ─────────────────────────────────────────────────────────────

  flipCard(): void { this.cardFlipped.update(v => !v); }

  prevCard(): void {
    if (this.currentCardIndex() > 0) { this.currentCardIndex.update(i => i - 1); this.cardFlipped.set(false); }
  }

  nextCard(): void {
    if (this.atPhaseBoundary()) { this.showPhaseComplete.set(true); return; }
    if (this.currentCardIndex() < this.cards().length - 1) {
      this.currentCardIndex.update(i => i + 1);
      this.cardFlipped.set(false);
      if (!this.isPreviewMode()) this.syncCardProgress(this.id);
    }
  }

  /** Keyboard: A–D or 1–4 answer, ←/→ move, Enter continues, Space flips a card. */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (this.learningMode() === 'off' || this.finished() || this.showPhaseComplete() || this.showStartOverConfirm() || this.showReviewPopup()) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key;

    if (this.isQuiz()) {
      const idx = 'abcd'.indexOf(k.toLowerCase()) >= 0 ? 'abcd'.indexOf(k.toLowerCase()) : '1234'.indexOf(k);
      if (idx >= 0 && k.length === 1) { this.selectAnswer(this.choices[idx]); e.preventDefault(); return; }
      if (k === 'ArrowLeft') { this.prevQuestion(); e.preventDefault(); return; }
      if (k === 'ArrowRight' || (k === 'Enter' && this.currentAnswer().revealed && !(t?.tagName === 'BUTTON' || t?.tagName === 'A'))) {
        if (this.isLastQuestion()) { if (!this.isPreviewMode() && k === 'Enter') this.seeResults(); }
        else this.nextQuestion();
        e.preventDefault();
      }
    } else if (this.isCards()) {
      if (k === ' ' || (k === 'Enter' && !(t?.tagName === 'BUTTON' || t?.tagName === 'A'))) { this.flipCard(); e.preventDefault(); return; }
      if (k === 'ArrowLeft')  { this.prevCard(); e.preventDefault(); return; }
      if (k === 'ArrowRight') { this.nextCard(); e.preventDefault(); }
    }
  }

  // ── Buying ─────────────────────────────────────────────────────────────────

  startCheckout(): void {
    const r = this.resource();
    if (!r?._id) return;
    if (!this.userAuth.isLoggedIn()) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: `/resources/${r._id}` } });
      return;
    }
    this.checkingOut.set(true);
    this.checkoutError.set('');
    this.paymentSvc.createCheckoutSession(r._id).subscribe({
      next:  (res) => { if (res.data?.url) window.location.href = res.data.url; },
      error: (e: { error?: { message?: string } }) => {
        this.checkoutError.set(e?.error?.message || 'Checkout failed. Please try again.');
        this.checkingOut.set(false);
      },
    });
  }

  /** One handler for both cart buttons: open the cart if it's already there, otherwise add it. */
  handleCartAction(): void {
    const r = this.resource();
    if (!r?._id) return;
    if (this.cartSvc.isInCart(r._id)) this.cartSvc.openDrawer();
    else this.addToCart();
  }

  addToCart(): void {
    const r = this.resource();
    if (!r?._id || this.addingToCart()) return;

    if (!this.userAuth.isLoggedIn()) {
      this.cartSvc.addToGuestCart({
        resourceId: r._id, title: r.title,
        thumbnailUrl: r.thumbnailUrl, price: r.price ?? 0,
        oldPrice: r.pricing?.oldPrice, discountPct: r.pricing?.discountPercent,
      });
      this.toastSvc.show('"' + r.title + '" added to your cart.');
      return;
    }

    this.addingToCart.set(true);
    this.cartSvc.addItem(r._id).pipe(finalize(() => this.addingToCart.set(false))).subscribe({
      next: () => this.toastSvc.show('"' + r.title + '" added to your cart.'),
      error: (e: { error?: { message?: string; errorCode?: string } }) => {
        const code = e?.error?.errorCode;
        if (code === 'RESOURCE_ALREADY_OWNED') { this.hasAccess.set(true); return; }
        if (code === 'RESOURCE_ALREADY_IN_CART') { this.cartSvc.load(); return; }
        this.toastSvc.show('We could not add this to your cart. Please try again.', 'error');
      },
    });
  }

  saveToLibrary(): void {
    const r = this.resource();
    if (!r?._id || r.isPaid) return;
    if (!this.userAuth.isLoggedIn()) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: `/resources/${r._id}` } });
      return;
    }
    this.savingToLibrary.set(true);
    this.paymentSvc.saveResource(r._id).subscribe({
      next: () => { this.savedToLibrary.set(true); this.savingToLibrary.set(false); this.toastSvc.show(`"${r.title}" saved to your library.`); },
      error: (e: { error?: { message?: string } }) => {
        this.savingToLibrary.set(false);
        this.toastSvc.show(e?.error?.message || 'Could not save this item.', 'error');
      },
    });
  }

  unsaveFromLibrary(): void {
    const r = this.resource();
    if (!r?._id) return;
    this.savingToLibrary.set(true);
    this.paymentSvc.unsaveResource(r._id).subscribe({
      next: () => { this.savedToLibrary.set(false); this.savingToLibrary.set(false); this.toastSvc.show(`"${r.title}" removed from your library.`, 'info'); },
      error: (e: { error?: { message?: string } }) => {
        this.savingToLibrary.set(false);
        this.toastSvc.show(e?.error?.message || 'Could not remove this item.', 'error');
      },
    });
  }

  shareResource(): void {
    const r = this.resource();
    if (!r?._id) return;
    const url = `${window.location.origin}/resources/${r._id}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: r.title, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(
        () => this.toastSvc.show('Link copied.'),
        () => this.toastSvc.show('Could not copy the link.', 'error'),
      );
    }
  }

  get loginReturnUrl(): string { return `/resources/${this.id}`; }

  onContextMenu(e: MouseEvent): boolean { e.preventDefault(); return false; }

  // ── Reviews ────────────────────────────────────────────────────────────────

  closeReviewPopup(): void {
    localStorage.setItem(`review-dismissed-${this.id}`, String(Date.now()));
    this.showReviewPopup.set(false);
  }

  onReviewSubmitted(review: Review): void {
    this.showReviewPopup.set(false);
    this.hasReviewed.set(true);
    const id = this.id;
    this.reviews.update(list => [{ ...review, userName: this.userAuth.currentUser()?.name ?? 'You' }, ...list]);
    this.reviewSvc.getReviews(id).subscribe({ next: (res) => this.reviews.set(res.data ?? []), error: () => {} });
    this.reviewSvc.getReviewSummary(id).subscribe({
      next: (res) => { if (res.data) { this.avgRating.set(res.data.averageRating); this.reviewCount.set(res.data.count); } },
      error: () => {},
    });
  }

  formatReviewDate(dateStr?: string): string {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
}
