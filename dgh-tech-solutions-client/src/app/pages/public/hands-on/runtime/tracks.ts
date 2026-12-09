import { ExerciseRuntime, ExerciseSummary } from '../../../../core/models/exercise';

/** Language order used everywhere on the hands-on pages. */
export const TRACK_ORDER: ExerciseRuntime[] = ['javascript', 'typescript', 'python', 'web', 'react', 'sql'];

/**
 * A language track: that language's exercises in catalog order (the API sorts by the
 * admin's sort order), with the learner's progress and where to continue.
 */
export interface Track {
  runtime: ExerciseRuntime;
  items: ExerciseSummary[];
  total: number;
  passed: number;
  inProgress: number;
  minutes: number;
  levels: string;
  /** The exercise to open from "Start / Continue": the first one not passed yet, else the first. */
  next: ExerciseSummary;
  state: 'new' | 'started' | 'done';
}

const LEVEL_ORDER = ['Beginner', 'Intermediate', 'Advanced'] as const;
const LEVEL_NAMES: Record<string, string> = { Beginner: 'Easy', Intermediate: 'Medium', Advanced: 'Advanced' };

/** Exercises that belong to a folder are reached through the folder, not the language track. */
const standalone = (list: ExerciseSummary[]) => list.filter(e => !e.folder);

export function buildTracks(list: ExerciseSummary[]): Track[] {
  return TRACK_ORDER
    .map(runtime => {
      const items = standalone(list).filter(e => e.runtime === runtime);
      if (!items.length) return null;
      const passed = items.filter(e => e.status === 'PASSED').length;
      const inProgress = items.filter(e => e.status === 'IN_PROGRESS').length;
      const levels = LEVEL_ORDER.filter(l => items.some(e => e.level === l)).map(l => LEVEL_NAMES[l]);
      return {
        runtime,
        items,
        total: items.length,
        passed,
        inProgress,
        minutes: items.reduce((n, e) => n + (e.estimatedMinutes || 0), 0),
        levels: levels.length > 1 ? `${levels[0]} to ${levels[levels.length - 1]}` : levels[0] ?? '',
        next: items.find(e => e.status !== 'PASSED') ?? items[0],
        state: passed === items.length ? 'done' : passed || inProgress ? 'started' : 'new',
      } satisfies Track;
    })
    .filter((t): t is Track => t !== null);
}

/** Where an exercise sits in its language track (for "Exercise 2 of 5" and prev/next). */
export function trackPosition(list: ExerciseSummary[], slug: string): { index: number; total: number; prev: ExerciseSummary | null; next: ExerciseSummary | null } | null {
  const current = standalone(list).find(e => e.slug === slug);
  if (!current) return null;
  const items = standalone(list).filter(e => e.runtime === current.runtime);
  const index = items.findIndex(e => e.slug === slug);
  return { index, total: items.length, prev: items[index - 1] ?? null, next: items[index + 1] ?? null };
}

export function formatMinutes(min: number): string {
  if (min < 60) return `about ${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return `about ${h} h${m ? ` ${m} min` : ''}`;
}
