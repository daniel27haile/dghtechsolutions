import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';
import { ExerciseFolderDetail, ExerciseLevel, FolderLevelDetail, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LevelState, currentLevel, levelFromKey, levelState, levelStates, nextQuestion } from '../runtime/folders';
import { renderInstructions } from '../runtime/instructions';
import { QUESTIONS_PER_PAGE, pageCount, pageItems, pageOf } from '../runtime/pagination';

type LevelTab = 'notes' | 'questions' | 'checklist';

/**
 * A folder's step-by-step path: /hands-on/path/:slug shows the three levels
 * (Easy → Medium → Advanced); /hands-on/path/:slug/:level shows one level's notes,
 * questions and "before you move on" checklist. Levels are recommended in order,
 * never locked.
 */
@Component({
  selector: 'app-hands-on-path',
  standalone: true,
  imports: [RouterLink, LangIconComponent],
  templateUrl: './path.component.html',
  styleUrl: './path.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathComponent {
  private api = inject(ExerciseService);
  private route = inject(ActivatedRoute);
  private title = inject(Title);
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
  readonly notesHtml = computed(() => (this.level()?.notes ?? []).map(n => ({ title: n.title, html: renderInstructions(n.content, { headings: true }) })));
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
        if (err?.status === 404) this.notFound.set(true); else this.error.set(true);
      },
    });
  }

  /** Default tab: notes until the learner has started the level, then the questions. */
  private afterChange(): void {
    const f = this.folder();
    if (!f) return;
    const info = this.levelInfo();
    this.page.set(this.nextPage());
    this.tab.set(info && (info.state === 'new' || info.state === 'empty') && this.level()!.notes.length ? 'notes' : 'questions');
    this.title.setTitle(`${info ? info.label + ' · ' : ''}${f.title} | Hands-on | DGH Tech Solutions`);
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

  percent(passed: number, total: number): number { return total ? Math.round((passed / total) * 100) : 0; }

  /** Button text for a level card on the overview. */
  levelCta(s: LevelState): string {
    if (s.state === 'empty') return 'Coming soon';
    if (s.state === 'locked') return 'Locked';
    if (s.state === 'done') return `Review ${s.label}`;
    return s.state === 'started' ? `Continue ${s.label}` : `Start ${s.label}`;
  }
}
