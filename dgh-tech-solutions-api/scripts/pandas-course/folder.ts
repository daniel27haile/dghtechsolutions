/**
 * The "pandas: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy 15 → Medium 15 → Advanced 10 questions) and their notes. pandas questions are Python
 * exercises: the browser loads pandas (and NumPy) the first time a question imports it.
 */
import fs from 'fs';
import path from 'path';
import { easy } from './easy';
import { medium } from './medium';
import { advanced } from './advanced';
import type { LevelContent, ReactExercise as Exercise } from '../react-course/types';

export const FOLDER_SLUG = 'pandas-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'pandas: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'python' as const,
  icon: 'pandas' as const,
  summary: 'Work with tables in Python the way analysts do: select, filter and clean data, group and join tables, then build moving averages, cohorts and full reports, all in your browser.',
  sortOrder: 36,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: Exercise[] = [...easy, ...medium, ...advanced];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/pandas-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first tables: Series and DataFrames, selecting and filtering, new columns, sorting, counting, cleaning text, reading CSV files and finding missing values.',
    notes: [{ title: 'Overview, Series, DataFrames and everyday moves', content: notes('easy-dataframes.md') }],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can load a table, pick out what you need, add columns and summarize it, which covers most day-to-day pandas work. On to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Cleaning and combining: groupby, missing values, duplicates, text to numbers and dates, joins, pivot tables and running totals.',
    notes: [{ title: 'Overview, groupby, cleaning and joining', content: notes('medium-groupby-cleaning.md') }],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Cleaning, grouping and joining are what most data jobs come down to. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Real analysis: moving averages, monthly trends, rankings, as-of joins, sessions, outliers, one-hot encoding, cohort retention and a full report from raw data.',
    notes: [{ title: 'Overview, time series and analysis patterns', content: notes('advanced-time-series-analysis.md') }],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the whole pandas path: 40 questions, from your first Series to a finished monthly report. Next, Matplotlib turns these tables into charts and scikit-learn trains models on them.",
  },
];
