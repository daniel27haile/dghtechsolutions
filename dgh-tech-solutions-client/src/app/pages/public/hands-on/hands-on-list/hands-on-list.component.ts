import { PlaygroundMenuComponent } from '../playground-menu/playground-menu.component';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { PlaygroundService } from '../../../../core/services/playground.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';
import { QuestionSearchComponent } from '../question-search/question-search.component';
import { ExerciseFolderSummary, ExerciseRuntime, ExerciseSummary, LEVEL_LABELS, LEVELS, Playground, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { Track, buildTracks, formatMinutes } from '../runtime/tracks';

const FILTERS: { value: ExerciseRuntime | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'web', label: 'HTML & CSS' },
  { value: 'react', label: 'React' },
  { value: 'sql', label: 'PostgreSQL' },
];

@Component({
  selector: 'app-hands-on-list',
  standalone: true,
  imports: [PlaygroundMenuComponent, RouterLink, NgTemplateOutlet, LangIconComponent, QuestionSearchComponent],
  templateUrl: './hands-on-list.component.html',
  styleUrl: './hands-on-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HandsOnListComponent {
  private api = inject(ExerciseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly userAuth = inject(UserAuthService);

  readonly filters = FILTERS;
  readonly labels = RUNTIME_LABELS;
  readonly all = signal<ExerciseSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly runtime = signal<ExerciseRuntime | ''>('');
  readonly playgrounds = signal<Playground[]>([]);
  private playgroundApi = inject(PlaygroundService);

  /** One track per language that has exercises. */
  readonly tracks = computed(() => buildTracks(this.all()));
  /** The open track (?runtime=…), or null on the overview. */
  readonly track = computed<Track | null>(() => this.tracks().find(t => t.runtime === this.runtime()) ?? null);
  readonly minutes = formatMinutes;
  /** Questions outside any path (paths count their own). */
  private readonly loose = computed(() => this.all().filter(e => !e.folder));
  readonly passed = computed(() =>
    this.folders().reduce((n, f) => n + f.passed, 0) + this.loose().filter(e => e.status === 'PASSED').length);
  readonly total = computed(() => this.folders().reduce((n, f) => n + f.total, 0) + this.loose().length);
  readonly levelLabels = LEVEL_LABELS;
  /** Published folders: step-by-step Easy → Medium → Advanced paths. */
  readonly folders = signal<ExerciseFolderSummary[]>([]);
  readonly foldersLoaded = signal(false);
  /**
   * The overview only needs the paths (a small response), so it shows them without waiting
   * for the full question list; that list is for language tracks and questions outside a path.
   */
  readonly waiting = computed(() => this.runtime()
    ? this.loading()
    : !this.foldersLoaded() || (this.loading() && !this.folders().length));
  readonly failed = computed(() => this.error() && (!!this.runtime() || (this.foldersLoaded() && !this.folders().length)));
  /** Languages for "Choose a language": those with a step-by-step path are reached through the path card instead. */
  readonly languageTracks = computed(() => this.tracks().filter(t => !this.folders().some(f => f.runtime === t.runtime)));
  /** Folders for the open language track. */
  readonly trackFolders = computed(() => this.folders().filter(f => f.runtime === this.runtime()));

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(q => {
      const r = q.get('runtime') ?? '';
      this.runtime.set(FILTERS.some(f => f.value === r) ? (r as ExerciseRuntime | '') : '');
    });
    this.load();
    if (this.userAuth.isLoggedIn()) {
      this.playgroundApi.list().subscribe({ next: res => this.playgrounds.set(res.data ?? []), error: () => { /* optional section */ } });
    }
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api.list().subscribe({
      next: res => { this.all.set(res.data ?? []); this.loading.set(false); },
      error: () => { this.error.set(true); this.loading.set(false); },
    });
    this.api.folders().subscribe({
      next: res => { this.folders.set(res.data ?? []); this.foldersLoaded.set(true); },
      error: () => this.foldersLoaded.set(true), // paths are optional
    });
  }

  /** The level a folder card points to and its button label: Start Easy, Continue Medium, Review. */
  folderCta(f: ExerciseFolderSummary): { key: string; level: string | null; label: string } {
    const levels = f.levels.filter(l => l.total > 0);
    const open = levels.find(l => l.passed < l.total);
    const key = (lv: string) => LEVELS.find(x => x.value === lv)!.key;
    if (!open) return { key: levels.length ? key(levels[0].level) : 'easy', level: null, label: levels.length ? 'Review' : 'Open' };
    const name = LEVEL_LABELS[open.level];
    return { key: key(open.level), level: open.level, label: open.passed || open.started ? `Continue ${name}` : `Start ${name}` };
  }

  levelName(level: string): string { return LEVEL_LABELS[level as keyof typeof LEVEL_LABELS] ?? level; }

  /** Levels that have questions (empty levels show as "Coming soon"). */
  activeLevels(f: ExerciseFolderSummary): number { return f.levels.filter(l => l.total > 0).length; }

  // ── "What's inside" level preview on path cards ──────────────────────────
  // Mouse: hover shows it, click keeps it open. Touch and keyboard: tap/focus shows it,
  // tap/Enter again closes it. Escape, blur and clicking elsewhere close it.
  readonly preview = signal<{ folder: string; level: string; pinned: boolean; below: boolean } | null>(null);

  /** Opens above the tiles when there's room under the sticky header, otherwise below. */
  private opensBelow(e?: Event): boolean {
    const el = e?.currentTarget as Element | null;
    if (!el?.getBoundingClientRect) return false;
    return el.getBoundingClientRect().top < 440;
  }
  private hideTimer: ReturnType<typeof setTimeout> | undefined;

  private isOpen(f: ExerciseFolderSummary, level: string): boolean {
    const p = this.preview();
    return !!p && p.folder === f._id && p.level === level;
  }

  previewOpen(f: ExerciseFolderSummary, level: string, pinned = false, e?: Event): void {
    clearTimeout(this.hideTimer);
    const p = this.preview();
    if (p && p.folder === f._id && p.level === level) {
      if (pinned && !p.pinned) this.preview.set({ ...p, pinned: true });
      return;
    }
    this.preview.set({ folder: f._id, level, pinned, below: this.opensBelow(e) });
  }

  previewHover(f: ExerciseFolderSummary, level: string, e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    const p = this.preview();
    if (p?.pinned && !(p.folder === f._id && p.level === level)) return; // a pinned preview stays put
    this.previewOpen(f, level, false, e);
  }

  previewToggle(f: ExerciseFolderSummary, level: string, e?: Event): void {
    const p = this.preview();
    if (this.isOpen(f, level) && p!.pinned) this.previewClose();
    else this.previewOpen(f, level, true, e);
  }

  previewLeave(): void {
    if (this.preview()?.pinned) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.preview.set(null), 150);
  }

  /** True when the last press landed inside a card's level row or its preview. */
  private pressInside = false;

  /** Pressing outside closes the preview (iOS never focuses buttons, so blur alone isn't enough). */
  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(e: PointerEvent): void {
    this.pressInside = !!(e.target as Element | null)?.closest?.('.pc__levels');
    if (!this.pressInside && this.preview()) this.previewClose();
  }

  /** Focus moving to another level tile reopens it straight away, so this waits a tick. */
  previewBlur(): void {
    if (this.pressInside) { this.pressInside = false; return; } // a click inside the preview keeps it open
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.preview.set(null), 0);
  }

  previewClose(): void {
    clearTimeout(this.hideTimer);
    this.preview.set(null);
  }

  folderPercent(f: ExerciseFolderSummary): number { return f.total ? Math.round((f.passed / f.total) * 100) : 0; }

  setRuntime(value: ExerciseRuntime | ''): void {
    this.router.navigate([], { queryParams: { runtime: value || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Button label for a track: Start, Continue or Review. */
  ctaLabel(t: Track): string { return t.state === 'new' ? 'Start' : t.state === 'done' ? 'Review' : 'Continue'; }

  /** Percent of a track passed (for the progress bar). */
  percent(t: Track): number { return t.total ? Math.round((t.passed / t.total) * 100) : 0; }
}
