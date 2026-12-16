import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ShareMenuComponent } from '../../../../shared/components/share-menu/share-menu.component';
import { NgTemplateOutlet } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { SeoService } from '../../../../core/services/seo.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';
import { ExerciseFolderDetail, ExerciseLevel, ExerciseSummary, FolderLevelDetail, MAX_EARLY_UNLOCKS, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LevelState, currentLevel, levelFromKey, levelState, levelStates, nextQuestion } from '../runtime/folders';
import { renderInstructions } from '../runtime/instructions';
import { QUESTIONS_PER_PAGE, pageCount, pageItems, pageOf } from '../runtime/pagination';
import { groupSections, splitNoteSections } from '../runtime/note-sections';

type LevelTab = 'notes' | 'questions' | 'checklist';

/**
 * A folder's step-by-step path: /hands-on/path/:slug shows the three levels
 * (Easy → Medium → Advanced); /hands-on/path/:slug/:level shows one level's notes,
 * questions and "before you move on" checklist. Levels are recommended in order,
 * never locked.
 */
import { QuestionSearchComponent } from '../question-search/question-search.component';

@Component({
  selector: 'app-hands-on-path',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet, LangIconComponent, QuestionSearchComponent, ShareMenuComponent],
  templateUrl: './path.component.html',
  styleUrl: './path.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathComponent {
  private api = inject(ExerciseService);
  private route = inject(ActivatedRoute);
  private title = inject(Title);
  private seo = inject(SeoService);
  private router = inject(Router);
  private toast = inject(ToastService);
  readonly userAuth = inject(UserAuthService);
  readonly labels = RUNTIME_LABELS;

  readonly folder = signal<ExerciseFolderDetail | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly error = signal(false);
  /** The open level, or null on the folder overview. */
  readonly levelValue = signal<ExerciseLevel | null>(null);
  readonly tab = signal<LevelTab>('notes');
  private slug = '';

  readonly states = computed<LevelState[]>(() => (this.folder() ? levelStates(this.folder()!) : []));
  readonly current = computed(() => (this.folder() ? currentLevel(this.folder()!) : null));
  readonly totals = computed(() => this.states().reduce((t, s) => ({ total: t.total + s.total, passed: t.passed + s.passed }), { total: 0, passed: 0 }));

  readonly level = computed<FolderLevelDetail | null>(() => this.folder()?.levels.find(l => l.level === this.levelValue()) ?? null);
  readonly levelInfo = computed(() => (this.level() ? levelState(this.level()!) : null));
  readonly levelNext = computed(() => (this.level() ? nextQuestion(this.level()!) : null));
  /** The level after the open one (null after Advanced). */
  readonly following = computed<LevelState | null>(() => {
    const i = this.states().findIndex(s => s.level === this.levelValue());
    return i >= 0 ? this.states()[i + 1] ?? null : null;
  });
  /** Name of the level before the open one ("Easy" on Medium). */
  readonly previousLabel = computed(() => {
    const i = this.states().findIndex(s => s.level === this.levelValue());
    return i > 0 ? this.states()[i - 1].label : '';
  });
  /** The level's notes split at their "## " headings: the notes tab shows one section at a time. */
  readonly sections = computed(() => splitNoteSections(this.level()?.notes ?? [])
    .map(sec => ({ ...sec, html: renderInstructions(sec.body, { headings: true }) })));
  readonly sectionGroups = computed(() => groupSections(this.sections()));
  /** The open section, and the sections already opened (both remembered per level in localStorage). */
  readonly section = signal(0);
  readonly seen = signal<ReadonlySet<number>>(new Set());
  /** The contents list on phones and tablets (always shown on wide screens). */
  readonly contentsOpen = signal(false);
  /** The open page of the level's question list (from 1). */
  readonly page = signal(1);
  readonly pages = computed(() => pageCount(this.level()?.exercises.length ?? 0));
  readonly pageButtons = computed(() => pageItems(this.pages(), this.page()));
  /** Index of the first question on the open page. */
  readonly pageStart = computed(() => (this.page() - 1) * QUESTIONS_PER_PAGE);
  readonly pageQuestions = computed(() => (this.level()?.exercises ?? []).slice(this.pageStart(), this.pageStart() + QUESTIONS_PER_PAGE));
  /** The page holding the next question to solve, so the list opens where the learner is. */
  readonly nextPage = computed(() => pageOf((this.level()?.exercises ?? []).findIndex(e => e.slug === this.levelNext()?.slug)));
  readonly checklistHtml = computed(() => renderInstructions(this.level()?.checklist, { headings: true }));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(p => {
      const slug = p.get('slug') ?? '';
      const levelParam = p.get('level');
      const level = levelParam ? levelFromKey(levelParam) : null;
      this.levelValue.set(level);
      this.notFound.set(!!levelParam && !level);
      if (levelParam && !level) this.seo.markNotFound();
      if (slug !== this.slug || !this.folder()) { this.slug = slug; this.load(); }
      else this.afterChange();
      if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api.folder(this.slug).subscribe({
      next: res => { this.folder.set(res.data ?? null); this.loading.set(false); this.afterChange(); },
      error: err => {
        this.loading.set(false);
        if (err?.status === 404) { this.notFound.set(true); this.seo.markNotFound(); } else this.error.set(true);
      },
    });
  }

  /** Default tab: notes until the learner has started the level, then the questions. */
  private afterChange(): void {
    const f = this.folder();
    if (!f) return;
    const info = this.levelInfo();
    this.page.set(this.nextPage());
    this.restoreReading();
    this.contentsOpen.set(false);
    this.tab.set(info && (info.state === 'new' || info.state === 'empty') && this.level()!.notes.length ? 'notes' : 'questions');
    this.title.setTitle(`${info ? info.label + ' · ' : ''}${f.title} | Hands-on | DGH Tech Solutions`);
    this.seo.setDescription(this.level()?.intro ? `${f.title}, ${info?.label ?? ''} level: ${this.level()!.intro}` : f.summary);
  }

  /** Show another page of questions and bring the top of the list into view. */
  goToPage(p: number, list?: HTMLElement): void {
    const page = Math.min(Math.max(1, p), this.pages());
    if (page === this.page()) return;
    this.page.set(page);
    if (list && typeof window !== 'undefined' && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
  }

  /** True when every question on page `p` is passed. */
  pageDone(p: number): boolean {
    const items = (this.level()?.exercises ?? []).slice((p - 1) * QUESTIONS_PER_PAGE, p * QUESTIONS_PER_PAGE);
    return items.length > 0 && items.every(e => e.status === 'PASSED');
  }

  /** Open note section `i`, remember it, and bring the top of the reader into view. */
  goToSection(i: number, reader?: HTMLElement): void {
    const last = this.sections().length - 1;
    const next = Math.min(Math.max(0, i), Math.max(0, last));
    this.contentsOpen.set(false);
    if (next === this.section() && this.seen().has(next)) return;
    this.section.set(next);
    this.seen.set(new Set([...this.seen(), next]));
    this.saveReading();
    if (!reader || typeof window === 'undefined') return;
    if (reader.getBoundingClientRect().top < 0) reader.scrollIntoView({ block: 'start' });
    // Move focus to the new heading so screen readers announce the section.
    setTimeout(() => reader.querySelector<HTMLElement>('.pt-reader__title')?.focus({ preventScroll: true }));
  }

  private readingKey(): string { return `dgh_notes_${this.slug}_${this.levelValue() ?? ''}`; }

  private restoreReading(): void {
    let at = 0;
    let seen: number[] = [];
    try {
      const saved = JSON.parse(localStorage.getItem(this.readingKey()) ?? 'null');
      if (saved && Number.isInteger(saved.at)) at = saved.at;
      if (saved && Array.isArray(saved.seen)) seen = saved.seen.filter((n: unknown) => Number.isInteger(n));
    } catch { /* no storage, or a bad value: start at the beginning */ }
    const count = this.sections().length;
    at = at >= 0 && at < count ? at : 0;
    this.section.set(at);
    this.seen.set(new Set(count ? [...seen.filter(n => n < count), at] : []));
  }

  private saveReading(): void {
    try {
      localStorage.setItem(this.readingKey(), JSON.stringify({ at: this.section(), seen: [...this.seen()] }));
    } catch { /* storage full or blocked: reading position just isn't remembered */ }
  }

  percent(passed: number, total: number): number { return total ? Math.round((passed / total) * 100) : 0; }

  /** Button text for a level card on the overview. */
  levelCta(s: LevelState): string {
    if (s.state === 'empty') return 'Coming soon';
    if (s.state === 'locked') return 'Locked';
    if (s.state === 'done') return `Review ${s.label}`;
    return s.state === 'started' ? `Continue ${s.label}` : `Start ${s.label}`;
  }

  /** A locked level's questions the learner opened early (open now, any time). */
  openEarly(lv: { exercises: ExerciseSummary[] }): ExerciseSummary[] {
    return lv.exercises.filter(e => !e.locked);
  }

  /** Questions the learner can still open early in this path (signed in); 3 every 24 hours. */
  readonly canUnlock = computed(() => (this.folder()?.earlyUnlock?.left ?? MAX_EARLY_UNLOCKS) > 0);

  /** One line about early unlocks for the level page. */
  unlockNote(): string {
    if (!this.userAuth.isLoggedIn()) return 'Sign in to open a question early.';
    const s = this.folder()?.earlyUnlock;
    const left = s?.left ?? MAX_EARLY_UNLOCKS;
    if (left > 0) return `You can open ${left} more ${left === 1 ? 'question' : 'questions'} early in the next 24 hours: use "Unlock early" on any locked question.`;
    const when = s?.windowEndsAt ? new Date(s.windowEndsAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;
    return `You've used your ${MAX_EARLY_UNLOCKS} early unlocks for now.${when ? ` You can open more from ${when}.` : ''}`;
  }

  /** Whether a locked level's question list is expanded, per level (opens by itself when it has early questions). */
  private readonly listOpen = signal<Readonly<Record<string, boolean>>>({});
  isListOpen(key: string, lv: { exercises: ExerciseSummary[] }): boolean {
    return this.listOpen()[key] ?? this.openEarly(lv).length > 0;
  }
  toggleList(key: string, lv: { exercises: ExerciseSummary[] }, ev: Event): void {
    ev.preventDefault();
    const open = !this.isListOpen(key, lv);
    this.listOpen.update(m => ({ ...m, [key]: open }));
  }

  hasLockedQuestions(lv: { exercises: ExerciseSummary[] }): boolean { return lv.exercises.some(e => e.locked); }

  /** Slug of the question being opened early, to disable its button. */
  readonly unlocking = signal<string | null>(null);

  /**
   * Opens a locked question early (one of the learner's 3 requests per 24 hours, the same as from
   * search) and goes to it. A refusal (no requests left) is explained in a toast.
   */
  unlockEarly(e: ExerciseSummary): void {
    if (this.unlocking() || !e.slug) return;
    this.unlocking.set(e.slug);
    this.api.unlock(e.slug).subscribe({
      next: () => { this.unlocking.set(null); this.router.navigate(['/hands-on', e.slug]); },
      error: err => {
        this.unlocking.set(null);
        // Running out of requests isn't an error: say so calmly, and refresh what's left.
        this.toast.show(err?.error?.message || 'This question could not be opened. Try again.', err?.status === 409 ? 'info' : 'error', 7000);
        if (err?.status === 409) this.load();
      },
    });
  }
}
