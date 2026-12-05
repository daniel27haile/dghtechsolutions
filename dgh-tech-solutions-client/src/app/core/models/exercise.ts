export type ExerciseRuntime = 'javascript' | 'typescript' | 'python' | 'web' | 'react' | 'sql';
export type ExerciseStatus = 'IN_PROGRESS' | 'PASSED';

export interface ExerciseFile { name: string; content: string; }
export interface ExerciseTest { name: string; code: string; }
export interface ExerciseCourseRef { _id: string; title: string; slug: string; }

export interface ExerciseSummary {
  _id: string;
  title: string;
  slug: string;
  summary: string;
  runtime: ExerciseRuntime;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedMinutes: number;
  tags: string[];
  access: 'free' | 'enrolled';
  course: ExerciseCourseRef | null;
  /** The signed-in learner's status, or null when not started / signed out. */
  status: ExerciseStatus | null;
}

export interface ExerciseProgress {
  files: ExerciseFile[];
  status: ExerciseStatus;
  attempts: number;
  lastResult: { passed: number; total: number } | null;
  passedAt: string | null;
  updatedAt: string;
}

export interface ExerciseDetail extends Omit<ExerciseSummary, 'status'> {
  /** True when the exercise belongs to a course the learner isn't enrolled in (files/tests omitted). */
  locked: boolean;
  instructions?: string;
  starterFiles?: ExerciseFile[];
  tests?: ExerciseTest[];
  hints?: string[];
  hasSolution?: boolean;
  /** SQL exercises: creates the tables and sample data before each run. */
  setupSql?: string;
  solutionUnlockAttempts?: number;
  progress?: ExerciseProgress | null;
}

export interface ExerciseRef {
  slug: string;
  title: string;
  runtime: ExerciseRuntime;
  level: ExerciseSummary['level'];
  estimatedMinutes: number;
}

/** GET /api/exercises/me/summary — the signed-in learner's practice overview. */
export interface PracticeSummary {
  totals: { available: number; passed: number; inProgress: number };
  byRuntime: { runtime: ExerciseRuntime; total: number; passed: number }[];
  continue: (ExerciseRef & { lastResult: { passed: number; total: number } | null; updatedAt: string }) | null;
  suggested: ExerciseRef | null;
  /** Last 7 days, oldest first, ending with the learner's today. */
  week: { day: string; checks: number; passes: number }[];
  activeDays: number;
}

/** A learner's saved playground (GET /api/playgrounds/:id). The list omits files and notes. */
export interface Playground {
  _id: string;
  title: string;
  runtime: ExerciseRuntime;
  files?: ExerciseFile[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/** Full exercise as an admin edits it (GET /api/exercises/admin/:id). */
export interface AdminExercise {
  _id?: string;
  title: string;
  slug: string;
  summary: string;
  instructions: string;
  runtime: ExerciseRuntime;
  level: ExerciseSummary['level'];
  estimatedMinutes: number;
  tags: string[];
  starterFiles: ExerciseFile[];
  solutionFiles: ExerciseFile[];
  tests: ExerciseTest[];
  hints: string[];
  setupSql: string;
  access: 'free' | 'enrolled';
  courseId: string | null;
  isPublished: boolean;
  sortOrder: number;
  updatedAt?: string;
}

/** Row in the admin exercise list (GET /api/exercises/admin). */
export interface AdminExerciseRow {
  _id: string;
  title: string;
  slug: string;
  runtime: ExerciseRuntime;
  level: ExerciseSummary['level'];
  access: 'free' | 'enrolled';
  courseId: string | null;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
  stats: { learners: number; passed: number };
}

export const RUNTIME_LABELS: Record<ExerciseRuntime, string> = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  web: 'HTML & CSS',
  react: 'React',
  sql: 'PostgreSQL',
};
