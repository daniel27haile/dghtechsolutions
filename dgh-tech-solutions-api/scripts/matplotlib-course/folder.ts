/**
 * The "Matplotlib: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy 15 → Medium 15 → Advanced 10 questions) and their notes. Matplotlib questions are Python
 * exercises: the browser loads Matplotlib the first time a question imports it.
 */
import fs from 'fs';
import path from 'path';
import { easy } from './easy';
import { medium } from './medium';
import { advanced } from './advanced';
import type { LevelContent, ReactExercise as Exercise } from '../react-course/types';

export const FOLDER_SLUG = 'matplotlib-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'Matplotlib: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'python' as const,
  icon: 'matplotlib' as const,
  summary: 'Turn data into clear charts with Python: line, bar, scatter and histogram charts, then grids, heatmaps and dashboards, and finally charts that make a point, all drawn in your browser.',
  sortOrder: 37,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: Exercise[] = [...easy, ...medium, ...advanced];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/matplotlib-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first charts: Figure and Axes, line, bar, scatter and histogram charts, labels, legends, annotations, saving and a clean style.',
    notes: [{ title: 'Overview, Figure and Axes, and the main chart types', content: notes('easy-first-charts.md') }],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can pick the right chart, label it properly and keep it clean, which already puts your charts ahead of most. On to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Charts with more going on: reusable plot functions, small multiples, grouped and stacked bars, twin axes, log scales, dates, uncertainty, heatmaps and box plots.',
    notes: [{ title: 'Overview, layouts, scales and color', content: notes('medium-layouts-and-encodings.md') }],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Layouts, scales and colormaps are what turn a quick plot into a chart people can read. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Charts that make a point: smoothing, highlighting, dashboards, Pareto and waterfall charts, distributions, fitted lines, accessible design and a one-page report.',
    notes: [{ title: 'Overview and charts that explain', content: notes('advanced-charts-that-explain.md') }],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the whole Matplotlib path: 40 questions, from your first line to a one-page report. Next, scikit-learn: train models on your data and use these charts to check them.",
  },
];
