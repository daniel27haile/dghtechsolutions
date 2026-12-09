/**
 * The "React: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy → Medium → Advanced) with their notes, and all 150 questions.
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
import type { LevelContent, ReactExercise } from './types';

export const FOLDER_SLUG = 'react-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'React: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'react' as const,
  summary: 'Learn React step by step: read the notes for each level, then build components in TypeScript in your browser, from your first JSX to data fetching, custom hooks, performance, architecture and testing.',
  sortOrder: 20,
};

/** Every question, in learner order within its level. */
export const QUESTIONS: ReactExercise[] = [
  ...easyPart1, ...easyPart2,
  ...mediumPart1, ...mediumPart2,
  ...advancedPart1, ...advancedPart2, ...advancedPart3,
];

/** sortOrder inside a level: question number × 10, leaving room to insert questions later. */
export const exerciseSortOrder = (index: number) => (index + 1) * 10;

// Notes are Markdown files next to this script. When run from the compiled dist/ copy, read them from the source tree.
const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/react-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Your first React: components and JSX, props and TypeScript, state and events, lists, forms, small UI features and basic hooks.',
    notes: [
      { title: 'Overview, components and props', content: notes('easy-1-components-props.md') },
      { title: 'State, events, lists and forms', content: notes('easy-2-state-lists-forms.md') },
      { title: 'Effects and refs', content: notes('easy-3-hooks.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can now build components that take props, remember state, handle forms and talk to the browser, and that is most of everyday React. Take a moment to enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Small features instead of single components: state shared between components, validated forms, sortable and paginated tables, data from APIs, hash routing, context and your own hooks.',
    notes: [
      { title: 'Overview, state design and forms', content: notes('medium-1-state-forms.md') },
      { title: 'Lists, tables and API data', content: notes('medium-2-lists-data.md') },
      { title: 'Routing, context, custom hooks and memoisation', content: notes('medium-3-routing-context-hooks.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Sharing state, validating forms, loading data safely and writing your own hooks is what makes React apps grow cleanly. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Real product work: performance and rendering, async data that stays correct, reusable hooks, accessible component APIs, app architecture, reliability and testing.',
    notes: [
      { title: 'Overview, rendering and performance', content: notes('advanced-1-performance.md') },
      { title: 'Async data and state management', content: notes('advanced-2-async-state.md') },
      { title: 'Custom hooks, component APIs and architecture', content: notes('advanced-3-hooks-architecture.md') },
      { title: 'Reliability, rendering and testing', content: notes('advanced-4-reliability-testing.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole folder. You can now build, structure, speed up and test the kind of React used in real products. Well done.",
  },
];
