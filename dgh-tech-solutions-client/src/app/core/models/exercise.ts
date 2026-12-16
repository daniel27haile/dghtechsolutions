export type ExerciseRuntime = 'javascript' | 'typescript' | 'python' | 'web' | 'react' | 'sql' | 'design';

/**
 * Which exercises a folder can hold: its own language, and for a JavaScript folder also
 * "web" (HTML page + script) exercises for DOM questions. Mirrors the API's folderAcceptsRuntime.
 */
export function folderAcceptsRuntime(folderRuntime: ExerciseRuntime, exerciseRuntime: ExerciseRuntime): boolean {
  return folderRuntime === exerciseRuntime || (folderRuntime === 'javascript' && exerciseRuntime === 'web');
}
export type ExerciseStatus = 'IN_PROGRESS' | 'PASSED';

export interface ExerciseFile { name: string; content: string; }
export interface ExerciseTest { name: string; code: string; }
export interface ExerciseCourseRef { _id: string; title: string; slug: string; }
export interface ExerciseFolderRef { _id: string; title: string; slug: string; }
export type ExerciseLevel = 'Beginner' | 'Intermediate' | 'Advanced';

/** Levels in learning order, with the names learners see (stored values stay Beginner/Intermediate/Advanced). */
export const LEVELS: { value: ExerciseLevel; label: string; key: string }[] = [
  { value: 'Beginner', label: 'Easy', key: 'easy' },
  { value: 'Intermediate', label: 'Medium', key: 'medium' },
  { value: 'Advanced', label: 'Advanced', key: 'advanced' },
];
export const LEVEL_LABELS: Record<ExerciseLevel, string> = { Beginner: 'Easy', Intermediate: 'Medium', Advanced: 'Advanced' };

export interface ExerciseSummary {
  _id: string;
  title: string;
  slug: string;
  summary: string;
  runtime: ExerciseRuntime;
  level: ExerciseLevel;
  estimatedMinutes: number;
  tags: string[];
  access: 'free' | 'enrolled';
  course: ExerciseCourseRef | null;
  /** The folder (Easy → Medium → Advanced path) this exercise belongs to, if any. */
  folder?: ExerciseFolderRef | null;
  /** The signed-in learner's status, or null when not started / signed out. */
  status: ExerciseStatus | null;
  /**
   * Folder questions open one at a time. A locked question comes with an empty
   * title, slug and summary: learners see only that it is there.
   */
  locked?: boolean;
  /** Open ahead of the learner's place in its path because it was opened early from search. */
  unlockedEarly?: boolean;
}

export interface ExerciseProgress {
  files: ExerciseFile[];
  status: ExerciseStatus;
  attempts: number;
  lastResult: { passed: number; total: number } | null;
  passedAt: string | null;
  /** Opened ahead of its turn from search. */
  unlockedEarly?: boolean;
  /** Opened early and not practised yet: it locks again at this time (ISO) unless practised. */
  practiseBy?: string | null;
  updatedAt: string;
}

/** Early-unlock requests per path per 24 hours (mirrors the API's MAX_EARLY_UNLOCKS). */
export const MAX_EARLY_UNLOCKS = 3;
/** Questions at the start of each path's Easy level open without signing in (API: FREE_PREVIEW). */
export const FREE_PREVIEW = 3;
/** Tries (or a pass) an early-opened question needs within 24 hours to stay open (the API's PRACTISE_ATTEMPTS). */
export const PRACTISE_ATTEMPTS = 3;

/** A question opened early that still needs practice; it locks again at `expiresAt` unless practised. */
export interface EarlyUnlockItem { slug: string; title: string; attempts: number; practised: boolean; expiresAt: string; }

/** The learner's early-unlock state in one path. */
export interface EarlyUnlockState {
  left: number;
  /** 'window_full': all requests of the current 24 hours are used. */
  reason: 'window_full' | null;
  /** When the current 24-hour window ends (ISO). */
  windowEndsAt: string | null;
  toPractise: EarlyUnlockItem[];
}

/** A search hit. Locked questions are included (title and summary only) so they can be opened early. */
export interface ExerciseSearchHit extends ExerciseSummary {
  locked: boolean;
  /** Early unlocks still available in this question's path; null outside a path. */
  earlyUnlocksLeft: number | null;
  /** The signed-in learner's early-unlock state in this question's path. */
  earlyUnlock?: EarlyUnlockState | null;
}

/** A question opened early, for the "Practise before they lock" card. */
export interface EarlyQuestion {
  slug: string; title: string; level: ExerciseLevel; runtime: ExerciseRuntime;
  folder: ExerciseFolderRef | null;
  attempts: number;
  /** Open questions: when they lock again unless practised (ISO). Locked-again ones: when they locked. */
  at: string;
}

/** GET /api/exercises/me/early */
export interface EarlyQuestions { open: EarlyQuestion[]; lockedAgain: EarlyQuestion[]; practiseAttempts: number; }

export interface UnlockResult { slug: string; unlocked: boolean; alreadyOpen: boolean; earlyUnlocksLeft?: number; earlyUnlock?: EarlyUnlockState; }

export interface ExerciseDetail extends Omit<ExerciseSummary, 'status'> {
  /** True when the learner can't open it yet (files/tests omitted); `lockReason` says why. */
  locked: boolean;
  /** 'enrol': part of a course the learner isn't enrolled in. 'order': an earlier question in its path isn't passed yet. */
  lockReason?: 'enrol' | 'order';
  /** For 'order': the question to pass first. */
  blockedBy?: { slug: string; title: string; level: ExerciseLevel } | null;
  /** Opened through a share link: it is otherwise still locked for this visitor. */
  shared?: boolean;
  /** Put in a share link (?share=…) to open this question for whoever follows it. */
  shareToken?: string;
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

/** One question a learner is practising inside a playground: its own notes and code. */
export interface PlaygroundQuestion {
  _id: string;
  title: string;
  notes: string;
  files: ExerciseFile[];
  done: boolean;
}

/**
 * A learner's saved playground. GET /api/playgrounds/:id includes `questions`;
 * the list (GET /api/playgrounds) has only the counts.
 */
export interface Playground {
  _id: string;
  title: string;
  runtime: ExerciseRuntime;
  questions?: PlaygroundQuestion[];
  questionCount?: number;
  doneCount?: number;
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
  folderId: string | null;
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
  folderId?: string | null;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
  stats: { learners: number; passed: number };
}

// ── Exercise folders: one language's questions in Easy → Medium → Advanced levels ──
export interface FolderNote { title: string; content: string; }

/** GET /api/exercises/folders: a published folder with the learner's progress per level. */
export interface ExerciseFolderSummary {
  _id: string;
  title: string;
  slug: string;
  runtime: ExerciseRuntime;
  icon?: FolderIcon | '';
  summary: string;
  levels: {
    level: ExerciseLevel; intro: string; total: number; passed: number; started: number; locked?: boolean;
    /** Main topics from the level's notes, for the "What's inside" preview on the path card. */
    highlights?: string[];
    /** Topics beyond those in `highlights`. */
    moreTopics?: number;
    /** Number of notes in the level. */
    notes?: number;
  }[];
  total: number;
  passed: number;
}

export interface FolderLevelDetail {
  level: ExerciseLevel;
  intro: string;
  notes: FolderNote[];
  checklist: string;
  doneMessage: string;
  /** True until the learner passes every earlier question in the folder. */
  locked?: boolean;
  exercises: ExerciseSummary[];
}

/** GET /api/exercises/folders/:slug */
export interface ExerciseFolderDetail {
  _id: string;
  title: string;
  slug: string;
  runtime: ExerciseRuntime;
  icon?: FolderIcon | '';
  summary: string;
  levels: FolderLevelDetail[];
  /** Signed in: the learner's early-unlock state in this path. */
  earlyUnlock?: EarlyUnlockState | null;
}

export interface AdminFolderLevel { level: ExerciseLevel; intro: string; notes: FolderNote[]; checklist: string; doneMessage: string; }

/** Folder as an admin edits it (GET /api/exercises/admin/folders/:id). */
export interface AdminExerciseFolder {
  _id?: string;
  title: string;
  slug: string;
  runtime: ExerciseRuntime;
  icon?: FolderIcon | '';
  summary: string;
  levels: AdminFolderLevel[];
  isPublished: boolean;
  sortOrder: number;
  updatedAt?: string;
  exercises?: (Pick<AdminExerciseRow, '_id' | 'title' | 'slug' | 'runtime' | 'level' | 'isPublished' | 'sortOrder' | 'updatedAt' | 'stats'>)[];
}

/** Row in the admin folder list (GET /api/exercises/admin/folders). */
export interface AdminFolderRow {
  _id: string;
  title: string;
  slug: string;
  runtime: ExerciseRuntime;
  icon?: FolderIcon | '';
  summary: string;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
  counts: { level: ExerciseLevel; total: number; published: number }[];
}

/** Library logos a path can show in place of its language logo (mirrors FOLDER_ICONS on the API). */
export const FOLDER_ICONS = ['numpy', 'pandas', 'matplotlib', 'scikit-learn'] as const;
export type FolderIcon = typeof FOLDER_ICONS[number];
export const FOLDER_ICON_LABELS: Record<FolderIcon, string> = { numpy: 'NumPy', pandas: 'pandas', matplotlib: 'Matplotlib', 'scikit-learn': 'scikit-learn' };

export const RUNTIME_LABELS: Record<ExerciseRuntime, string> = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  web: 'HTML & CSS',
  react: 'React',
  sql: 'PostgreSQL',
  design: 'System Design',
};
