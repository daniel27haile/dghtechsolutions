/**
 * The "JavaScript: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy → Medium → Advanced, 50 questions each) and their notes.
 *
 * Most questions run main.js in a Web Worker (runtime "javascript"); the DOM questions are
 * page questions (runtime "web": index.html + styles.css + script.js). A JavaScript folder
 * accepts both (see folderAcceptsRuntime in models/ExerciseFolder.ts).
 */
import fs from 'fs';
import path from 'path';
import { easyPart1 } from './easy-1';
import { easyPart2 } from './easy-2';
import { mediumPart1 } from './medium-1';
import { mediumPart2 } from './medium-2';
import { advancedPart1 } from './advanced-1';
import { advancedPart2 } from './advanced-2';
import { advancedPart3 } from './advanced-3';
import type { JsExercise } from './build';
import type { LevelContent } from '../react-course/types';

export const FOLDER_SLUG = 'javascript-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'JavaScript: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'javascript' as const,
  summary: 'Learn JavaScript step by step: read the notes for each level, then write real code in your browser, from your first function to promises, data structures and complete, accessible UI components.',
  sortOrder: 15,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: JsExercise[] = [
  ...easyPart1, ...easyPart2,
  ...mediumPart1, ...mediumPart2,
  ...advancedPart1, ...advancedPart2, ...advancedPart3,
];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/js-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first JavaScript: variables, functions, decisions and loops, strings, arrays and objects, and your first interactive page with clicks and forms.',
    notes: [
      { title: 'Overview, functions, decisions and loops', content: notes('easy-1-basics.md') },
      { title: 'Arrays, objects and your first page events', content: notes('easy-2-collections.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can write functions, loop through text and arrays, work with objects and make a page respond to clicks and forms. That's the foundation of everything else in JavaScript. Take a moment to enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Writing code that works well: fast algorithms with Map, recursion, searching and sorting, classes and closures, promises and fetch, and interactive components.',
    notes: [
      { title: 'Overview, speed, recursion and algorithms', content: notes('medium-1-data-algorithms.md') },
      { title: 'Classes, closures, async code and components', content: notes('medium-2-classes-async.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Fast algorithms, closures, async code and components that keep their state in one place are what separate scripts from software. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Building the tools other code relies on: your own promises, concurrency limits, caches, data with cycles, event systems, a virtual DOM, stores, and accessible components.',
    notes: [
      { title: 'Overview, built-ins, promises and async tools', content: notes('advanced-1-internals-async.md') },
      { title: 'Patterns, APIs and accessible components', content: notes('advanced-2-patterns-ui.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole folder: 150 questions, from your first function to a real-time chat client. You can now write the kind of JavaScript that runs real products. Well done.",
  },
];
