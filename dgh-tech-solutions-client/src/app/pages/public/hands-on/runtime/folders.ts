import { ExerciseFolderDetail, ExerciseLevel, ExerciseSummary, FolderLevelDetail, LEVELS } from '../../../../core/models/exercise';

/**
 * Folder progression: a folder's questions are split into Easy → Medium → Advanced and
 * open one at a time. The API decides what is locked (see `locked` on levels and
 * questions); these helpers turn that into what the pages show.
 */

export type LevelStateName = 'empty' | 'locked' | 'new' | 'started' | 'done';

export interface LevelState {
  level: ExerciseLevel;
  label: string;
  /** URL key: easy, medium or advanced. */
  key: string;
  total: number;
  passed: number;
  state: LevelStateName;
}

export const levelLabel = (level: ExerciseLevel) => LEVELS.find(l => l.value === level)?.label ?? level;
export const levelKey = (level: ExerciseLevel) => LEVELS.find(l => l.value === level)?.key ?? 'easy';
export const levelFromKey = (key: string | null | undefined): ExerciseLevel | null =>
  LEVELS.find(l => l.key === String(key ?? '').toLowerCase())?.value ?? null;

/** True when `e` counts as passed, including a pass that just happened (`passedSlug`). */
const isPassed = (e: ExerciseSummary, passedSlug?: string | null) => e.status === 'PASSED' || (!!passedSlug && e.slug === passedSlug);

export function levelState(level: Pick<FolderLevelDetail, 'level' | 'exercises' | 'locked'>, passedSlug?: string | null): LevelState {
  const total = level.exercises.length;
  const passed = level.exercises.filter(e => isPassed(e, passedSlug)).length;
  const started = passed > 0 || level.exercises.some(e => e.status === 'IN_PROGRESS');
  return {
    level: level.level, label: levelLabel(level.level), key: levelKey(level.level), total, passed,
    // A locked level stays locked even when a question in it was opened early (and started or passed).
    state: total === 0 ? 'empty' : level.locked ? 'locked' : passed === total ? 'done' : started ? 'started' : 'new',
  };
}

export function levelStates(folder: ExerciseFolderDetail, passedSlug?: string | null): LevelState[] {
  return LEVELS.map(({ value }) => levelState(folder.levels.find(l => l.level === value) ?? { level: value, exercises: [] }, passedSlug));
}

/** The question to open from "Start / Continue": the first open one not passed yet, else the first open one. */
export function nextQuestion(level: Pick<FolderLevelDetail, 'exercises'>): ExerciseSummary | null {
  const open = level.exercises.filter(e => !e.locked);
  return open.find(e => e.status !== 'PASSED') ?? open[0] ?? null;
}

/** The level a learner should work on now: the first open one with questions that isn't done. */
export function currentLevel(folder: ExerciseFolderDetail): LevelState | null {
  const states = levelStates(folder).filter(s => s.state !== 'empty' && s.state !== 'locked');
  return states.find(s => s.state !== 'done') ?? states[states.length - 1] ?? null;
}

export interface FolderPosition {
  level: FolderLevelDetail;
  label: string;
  key: string;
  index: number;
  total: number;
  prev: ExerciseSummary | null;
  next: ExerciseSummary | null;
  /** Every question in this level is passed (counting `passedSlug`). */
  levelDone: boolean;
  /** Questions in this level not passed yet. */
  remaining: number;
  /** The first not-passed question in this level other than the current one. */
  firstOpen: ExerciseSummary | null;
  /** The level after this one (null after Advanced). `total` 0 means it has no questions yet. */
  nextLevel: LevelState | null;
}

/** Where a question sits in its folder: level, "3 of 20", prev/next in the level, and what comes after. */
export function folderPosition(folder: ExerciseFolderDetail, slug: string, passedSlug?: string | null): FolderPosition | null {
  const order = LEVELS.map(l => l.value);
  for (const level of folder.levels) {
    const index = level.exercises.findIndex(e => e.slug === slug);
    if (index < 0) continue;
    const state = levelState(level, passedSlug);
    const after = order.slice(order.indexOf(level.level) + 1)[0];
    const nextLevelDetail = after ? folder.levels.find(l => l.level === after) ?? { level: after, exercises: [] } : null;
    return {
      level,
      label: state.label,
      key: state.key,
      index,
      total: level.exercises.length,
      prev: level.exercises[index - 1] ?? null,
      next: level.exercises[index + 1] ?? null,
      levelDone: state.state === 'done',
      remaining: state.total - state.passed,
      firstOpen: level.exercises.find(e => !e.locked && e.slug !== slug && !isPassed(e, passedSlug)) ?? null,
      nextLevel: nextLevelDetail ? levelState(nextLevelDetail) : null,
    };
  }
  return null;
}
