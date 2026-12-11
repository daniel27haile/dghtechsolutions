/**
 * The "TypeScript: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy → Medium → Advanced, 25 questions each) and their notes.
 *
 * Every question is a script question (runtime "typescript": main.ts, plus prices.ts for the
 * modules question), compiled in strict mode in the browser. Each one ends with a
 * "No type errors" test (see build.ts).
 */
import fs from 'fs';
import path from 'path';
import { easyQuestions } from './easy';
import { mediumQuestions } from './medium';
import { advancedPart1 } from './advanced-1';
import { advancedPart2 } from './advanced-2';
import type { TsExercise } from './build';
import type { LevelContent } from '../react-course/types';

export const FOLDER_SLUG = 'typescript-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'TypeScript: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'typescript' as const,
  summary: 'Learn TypeScript step by step: read the notes for each level, then write strict, type-checked code in your browser, from your first typed function to generics, mapped and conditional types, and fully typed tools.',
  sortOrder: 17,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: TsExercise[] = [...easyQuestions, ...mediumQuestions, ...advancedPart1, ...advancedPart2];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/ts-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first TypeScript: type annotations and inference, typed functions, arrays and strings, object types and interfaces, tuples, and unions of literal types.',
    notes: [
      { title: 'Overview, annotations and typed functions', content: notes('easy-1-basics.md') },
      { title: 'Arrays, object types, tuples and unions', content: notes('easy-2-collections.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can type variables, functions, arrays, objects, tuples and unions, and let the compiler catch mistakes before your code runs. That's the habit everything else builds on. Take a moment to enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Reusable, precise code: generics and constraints, keyof and utility types, discriminated unions with exhaustive checks, classes, async functions, overloads and modules.',
    notes: [
      { title: 'Overview, generics, keyof and utility types', content: notes('medium-1-generics-utility.md') },
      { title: 'Narrowing, classes, async code and modules', content: notes('medium-2-narrowing-classes-async.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Generics, utility types and discriminated unions are what make TypeScript code both flexible and safe, and you can now use all three. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Programming with types: Result types, conditional, mapped, recursive and template literal types, then fully typed tools such as an event emitter, a pipeline, a cache, an API client, a state machine and a plugin registry.',
    notes: [
      { title: 'Overview, conditional, mapped and recursive types', content: notes('advanced-1-type-level.md') },
      { title: 'Typed tools and patterns', content: notes('advanced-2-patterns.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole folder: 75 questions, from your first type annotation to a plugin registry whose types grow with every plugin. You can now write the kind of TypeScript that libraries and large codebases are built on. Well done.",
  },
];
