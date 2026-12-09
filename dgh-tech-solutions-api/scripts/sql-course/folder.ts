/**
 * The "SQL: Beginner to Advanced" exercise folder: its details, its three levels
 * (Easy → Medium → Advanced) and their questions: 20 per level.
 */
import fs from 'fs';
import path from 'path';
import { phase1 } from './phase1';
import { mediumPart } from './medium';
import { advancedPart } from './advanced';
import type { LevelContent, PracticePart } from './types';

export const FOLDER_SLUG = 'sql-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'SQL: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'sql' as const,
  summary: 'Learn PostgreSQL step by step: read the notes for each level, then solve the questions in your browser, from your first SELECT to advanced reports.',
  sortOrder: 10,
};

export const PARTS: PracticePart[] = [phase1, mediumPart, advancedPart];

/** sortOrder inside a level: question-bank phase, then question (phase 1 · Q3 → 1030). */
export const exerciseSortOrder = (phase: number, q: number) => (phase * 100 + q) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/sql-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first SQL: read, filter and sort data in one table, change rows safely, and create a table.',
    notes: [
      { title: 'Overview and reading data', content: notes('easy-1-reading-data.md') },
      { title: 'Sorting, changing data and creating tables', content: notes('easy-2-sorting-changing-creating.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can now read, filter, sort and change data with confidence, and that is the core of everyday SQL. Take a moment to enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Answer questions across several tables: joins, grouping with HAVING, subqueries, UNION and dates.',
    notes: [
      { title: 'Overview and joining tables', content: notes('medium-1-joins.md') },
      { title: 'Grouping, subqueries and sets', content: notes('medium-2-grouping-subqueries.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Combining tables and writing subqueries is what separates casual SQL users from confident ones. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Window functions, ranking, running totals, CTEs, CASE and FILTER, medians, date arithmetic, indexes and query plans.',
    notes: [
      { title: 'Overview and window functions', content: notes('advanced-1-window-functions.md') },
      { title: 'CTEs, CASE, dates, indexes and query plans', content: notes('advanced-2-ctes-case-dates-plans.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole folder. You can now write the kind of SQL used in real reporting and analysis work. Well done.",
  },
];
