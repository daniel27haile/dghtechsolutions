import type { ExerciseTest } from './tests';

export type LevelKey = 'Beginner' | 'Intermediate' | 'Advanced';

export interface CourseExercise {
  slug: string;
  title: string;
  summary: string;
  level: LevelKey;
  estimatedMinutes: number;
  tags: string[];
  instructions: string;
  setupSql: string;
  starterFiles: { name: string; content: string }[];
  solutionFiles: { name: string; content: string }[];
  tests: ExerciseTest[];
  hints: string[];
}

/** One block of the question bank (a "phase"), all in one level. */
export interface PracticePart {
  /** Question-bank phase, 1–5: orders the questions inside a level. */
  phase: number;
  level: LevelKey;
  exercises: CourseExercise[];
}

/** A folder level's learner-facing content (matches ExerciseFolder.levels). */
export interface LevelContent {
  level: LevelKey;
  intro: string;
  notes: { title: string; content: string }[];
  checklist: string;
  doneMessage: string;
}
