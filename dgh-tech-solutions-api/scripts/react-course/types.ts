export type LevelKey = 'Beginner' | 'Intermediate' | 'Advanced';

export interface ExerciseTest { name: string; code: string; }
export interface ExerciseFile { name: string; content: string; }

export interface ReactExercise {
  slug: string;
  title: string;
  summary: string;
  level: LevelKey;
  estimatedMinutes: number;
  tags: string[];
  instructions: string;
  starterFiles: ExerciseFile[];
  solutionFiles: ExerciseFile[];
  tests: ExerciseTest[];
  hints: string[];
}

/** A folder level's learner-facing content (matches ExerciseFolder.levels). */
export interface LevelContent {
  level: LevelKey;
  intro: string;
  notes: { title: string; content: string }[];
  checklist: string;
  doneMessage: string;
}
