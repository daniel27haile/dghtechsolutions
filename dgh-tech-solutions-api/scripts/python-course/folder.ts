/**
 * The "Python: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy → Medium → Advanced, 50 questions each) and their notes.
 */
import fs from 'fs';
import path from 'path';
import { easyPart1 } from './easy-1';
import { easyPart2 } from './easy-2';
import { mediumPart1 } from './medium-1';
import { mediumPart2 } from './medium-2';
import { advancedPart1 } from './advanced-1';
import { advancedPart2 } from './advanced-2';
import type { LevelContent, ReactExercise as Exercise } from '../react-course/types';

export const FOLDER_SLUG = 'python-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'Python: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'python' as const,
  summary: 'Learn Python step by step: read the notes for each level, then write real Python in your browser, from your first function to algorithms, classes, async code and larger programs.',
  sortOrder: 30,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: Exercise[] = [...easyPart1, ...easyPart2, ...mediumPart1, ...mediumPart2, ...advancedPart1, ...advancedPart2];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/python-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first Python: variables, functions, decisions and loops, strings, lists and dictionaries, simple classes, and small programs that ask the user questions.',
    notes: [
      { title: 'Overview, functions, decisions and loops', content: notes('easy-1-basics.md') },
      { title: 'Lists, dictionaries, classes and input', content: notes('easy-2-collections.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can now write functions, loop through text and lists, count with dictionaries and build small interactive programs, and that is the foundation of everything else in Python. Take a moment to enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Writing code that works well: fast algorithms with dictionaries, recursion, searching and sorting, classes and inheritance, closures, decorators and your first async code.',
    notes: [
      { title: 'Overview, speed, recursion and algorithms', content: notes('medium-1-data-algorithms.md') },
      { title: 'Classes, closures, decorators and async', content: notes('medium-2-classes-async.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Fast algorithms, well-designed classes and async code are what separate scripts from software. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Building the tools other code relies on: async coordination, caches, data with cycles, event systems, state stores and larger features designed to be testable.',
    notes: [
      { title: 'Overview, higher-order functions and async tools', content: notes('advanced-1-functions-async.md') },
      { title: 'Patterns, state and async services', content: notes('advanced-2-patterns.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole folder: 150 questions, from your first function to a chat client. You can now write the kind of Python used in real products. Well done.",
  },
];
