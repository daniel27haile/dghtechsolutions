/**
 * The "NumPy: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy 15 → Medium 15 → Advanced 10 questions) and their notes. NumPy questions are Python
 * exercises: the browser loads NumPy the first time a question imports it.
 */
import fs from 'fs';
import path from 'path';
import { easy } from './easy';
import { medium } from './medium';
import { advanced } from './advanced';
import type { LevelContent, ReactExercise as Exercise } from '../react-course/types';

export const FOLDER_SLUG = 'numpy-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'NumPy: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'python' as const,
  icon: 'numpy' as const,
  summary: 'Learn NumPy, the base of data science in Python: arrays, vectorized math, axes and broadcasting, then real algorithms like moving averages, regression and image processing, all in your browser.',
  sortOrder: 35,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: Exercise[] = [...easy, ...medium, ...advanced];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/numpy-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first arrays: create them, read their shape, do math on every value at once, pick values with indexes and masks, and summarize them.',
    notes: [{ title: 'Overview, arrays and vectorized math', content: notes('easy-arrays.md') }],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can create arrays, slice them, filter them with masks and do math without loops, which is the core of every data library in Python. On to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Working with tables: totals along rows and columns, broadcasting, scaling features, sorting, counting, missing values and repeatable random numbers.',
    notes: [{ title: 'Overview, axes, broadcasting and clean data', content: notes('medium-axes-broadcasting.md') }],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Axes, broadcasting and clean handling of missing data are what data preparation is made of. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Whole algorithms as array expressions: moving averages, distance tables, one-hot encoding, regression, images, grouping, Markov models and the Game of Life.',
    notes: [{ title: 'Overview and vectorized algorithms', content: notes('advanced-vectorized-algorithms.md') }],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the whole NumPy path: 40 questions, from your first array to a vectorized simulation. You're ready for pandas, Matplotlib and scikit-learn, which are all built on what you just learned.",
  },
];
