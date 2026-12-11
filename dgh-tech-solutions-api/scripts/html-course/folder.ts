/**
 * The "HTML & CSS: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy → Medium → Advanced, 25 questions each) and their notes.
 *
 * Every question is a page question (runtime "web": index.html + styles.css in the sandboxed
 * preview). Tests check real layout at set screen widths (see build.ts).
 */
import fs from 'fs';
import path from 'path';
import { easyPart1 } from './easy-1';
import { easyPart2 } from './easy-2';
import { mediumPart1 } from './medium-1';
import { mediumPart2 } from './medium-2';
import { advancedPart1 } from './advanced-1';
import { advancedPart2 } from './advanced-2';
import type { HtmlExercise } from './build';
import type { LevelContent } from '../react-course/types';

export const FOLDER_SLUG = 'html-css-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'HTML & CSS: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'web' as const,
  summary: 'Build real pages in your browser: semantic, accessible HTML and modern CSS, from your first page skeleton to flexbox, grid, container queries, dark mode and production-ready components.',
  sortOrder: 12,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: HtmlExercise[] = [...easyPart1, ...easyPart2, ...mediumPart1, ...mediumPart2, ...advancedPart1, ...advancedPart2];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/html-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first pages: the page skeleton, headings and text, links, images, lists, tables, landmarks and forms, then CSS foundations: selectors, colour and contrast, type, the box model, units, display, centring, the cascade and focus styles.',
    notes: [
      { title: 'Overview and HTML that means something', content: notes('easy-1-html.md') },
      { title: 'CSS foundations', content: notes('easy-2-css.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can write a page that browsers, screen readers and search engines understand, and style it with CSS you can reason about. Most sites in production still miss some of these basics, and you don't. Take a moment to enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Layout and real interface patterns: flexbox, grid, mobile-first media queries, positioning and stacking, powerful selectors, custom properties, motion, accessible errors and skip links, responsive images and CSS math.',
    notes: [
      { title: 'Overview, flexbox, grid and positioning', content: notes('medium-1-layout.md') },
      { title: 'Selectors, custom properties, motion and accessible patterns', content: notes('medium-2-patterns.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Flexbox, grid and responsive design are now tools you choose between, not guesses, and your components work for keyboard and screen-reader users too. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Modern CSS and production HTML: grid areas, subgrid, container queries, fluid type, :has(), cascade layers, nesting, logical properties, dark mode, reduced motion, print, native components and a capstone landing page.',
    notes: [
      { title: 'Overview, modern layout, the modern cascade and themes', content: notes('advanced-1-modern-css.md') },
      { title: 'Native components and production patterns', content: notes('advanced-2-components.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole folder: 75 questions, from your first page skeleton to a landing page that respects every user setting. You now write HTML and CSS the way senior front-end developers do: semantic, accessible, responsive and modern. Well done.",
  },
];
