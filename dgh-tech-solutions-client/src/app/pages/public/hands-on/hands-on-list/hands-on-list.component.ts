import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { PlaygroundService } from '../../../../core/services/playground.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';
import { ExerciseRuntime, ExerciseSummary, Playground, RUNTIME_LABELS } from '../../../../core/models/exercise';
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
  imports: [RouterLink, DatePipe, LangIconComponent],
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
  readonly passed = computed(() => this.all().filter(e => e.status === 'PASSED').length);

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
  }

  setRuntime(value: ExerciseRuntime | ''): void {
    this.router.navigate([], { queryParams: { runtime: value || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Button label for a track: Start, Continue or Review. */
  ctaLabel(t: Track): string { return t.state === 'new' ? 'Start' : t.state === 'done' ? 'Review' : 'Continue'; }

  /** Percent of a track passed (for the progress bar). */
  percent(t: Track): number { return t.total ? Math.round((t.passed / t.total) * 100) : 0; }
}
