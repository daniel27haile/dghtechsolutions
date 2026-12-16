import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { EarlyUnlockItem, EarlyUnlockState, ExerciseSearchHit, LEVEL_LABELS, MAX_EARLY_UNLOCKS, PRACTISE_ATTEMPTS } from '../../../../core/models/exercise';

/** Words the search ignores (the API drops the same ones), so they aren't highlighted either. */
const FILLER = new Set(['a', 'an', 'the', 'design', 'designing', 'build', 'building', 'how', 'to', 'for', 'of', 'and', 'with',
  'system', 'systems', 'service', 'services', 'question', 'questions', 'interview']);

/** A piece of a title or summary; `hit` pieces match a searched word. */
export interface TextPart { text: string; hit: boolean; }

/** The words to highlight for a query: its meaningful words, or all of them if every word is filler. */
export function searchTerms(q: string): string[] {
  const all = q.trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const meaningful = all.filter(w => !FILLER.has(w.toLowerCase()));
  return meaningful.length ? meaningful : all;
}

/** Splits `text` into plain and matching parts (case-insensitive; longest words first). */
export function highlightParts(text: string, terms: string[]): TextPart[] {
  const words = [...new Set(terms.map(w => w.toLowerCase()))].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!text || !words.length) return [{ text, hit: false }];
  const re = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(re).filter(Boolean).map(p => ({ text: p, hit: words.includes(p.toLowerCase()) }));
}

/**
 * Search box for hands-on questions. Finds locked questions too, so a learner preparing
 * for an interview can open one early (up to MAX_EARLY_UNLOCKS per path at a time).
 * Only the chosen question opens; the rest of the path keeps its order.
 */
@Component({
  selector: 'app-question-search',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './question-search.component.html',
  styleUrl: './question-search.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionSearchComponent {
  private api = inject(ExerciseService);
  private router = inject(Router);
  readonly userAuth = inject(UserAuthService);

  /** Limit the search to one path. */
  readonly folderId = input<string | undefined>(undefined);
  readonly placeholder = input('Search questions, e.g. "URL shortener"');

  readonly levelLabels = LEVEL_LABELS;
  readonly maxEarly = MAX_EARLY_UNLOCKS;
  readonly practiseAttempts = PRACTISE_ATTEMPTS;
  readonly query = signal('');
  readonly hits = signal<ExerciseSearchHit[] | null>(null);
  /** The words of the query the current results were found for (highlighted in them). */
  private readonly terms = signal<string[]>([]);
  readonly searching = signal(false);
  readonly failed = signal(false);
  /** Slug being unlocked, to disable its button. */
  readonly unlocking = signal<string | null>(null);
  /** Shown under a hit when its unlock was refused, with the early questions still to practise. */
  readonly refused = signal<{ slug: string; message: string; open: EarlyUnlockItem[]; windowEndsAt: string | null } | null>(null);

  private readonly input$ = new Subject<string>();

  constructor() {
    this.input$.pipe(
      map(q => q.trim().replace(/\s+/g, ' ')),
      debounceTime(250),
      distinctUntilChanged(),
      tap(q => { this.refused.set(null); this.failed.set(false); if (q.length < 2) { this.hits.set(null); this.searching.set(false); } }),
      switchMap(q => q.length < 2 ? of(null) : (this.searching.set(true), this.api.search(q, this.folderId()).pipe(
        map(r => r.data ?? []),
        tap(() => this.terms.set(searchTerms(q))),
        catchError(() => { this.failed.set(true); return of([] as ExerciseSearchHit[]); }),
      ))),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(list => {
      this.searching.set(false);
      if (list) this.hits.set(list);
    });
  }

  onInput(value: string): void {
    this.query.set(value);
    this.input$.next(value);
  }

  clear(): void { this.onInput(''); }

  /** A title or summary split into parts, with the searched words marked. */
  parts(text: string): TextPart[] { return highlightParts(text, this.terms()); }

  /** Why a locked hit can't be opened early right now, in a few words. */
  limitHint(s: EarlyUnlockState | null | undefined): string {
    if (s?.windowEndsAt) return `${this.maxEarly} of ${this.maxEarly} used · more from ${this.when(s.windowEndsAt)}`;
    return `All ${this.maxEarly} early unlocks used`;
  }

  /** A short local date and time, e.g. "Sat 14:05". */
  when(iso: string): string {
    return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  }

  /** The early-unlock state shown under the results (from the first locked hit in a path). */
  unlockInfo(list: ExerciseSearchHit[]): EarlyUnlockState | null {
    return list.find(h => h.locked && h.earlyUnlock)?.earlyUnlock ?? null;
  }

  anyLocked(list: ExerciseSearchHit[]): boolean { return list.some(h => h.locked); }

  signInParams(): Record<string, string> { return { returnUrl: this.router.url }; }

  status(h: ExerciseSearchHit): string {
    if (h.status === 'PASSED') return 'Passed';
    if (h.locked) return 'Locked';
    if (h.status === 'IN_PROGRESS') return 'In progress';
    return 'Open';
  }

  unlock(h: ExerciseSearchHit): void {
    if (this.unlocking()) return;
    this.unlocking.set(h.slug);
    this.refused.set(null);
    this.api.unlock(h.slug).subscribe({
      next: () => { this.unlocking.set(null); this.router.navigate(['/hands-on', h.slug]); },
      error: err => {
        this.unlocking.set(null);
        const body = err?.error ?? {};
        this.refused.set({
          slug: h.slug,
          message: body.message || 'This question could not be opened. Try again.',
          open: body.code === 'UNLOCK_LIMIT' ? (body.open ?? []) : [],
          windowEndsAt: body.code === 'UNLOCK_LIMIT' ? (body.windowEndsAt ?? null) : null,
        });
      },
    });
  }
}
