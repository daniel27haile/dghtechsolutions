/**
 * The "AI System Design: Beginner to Advanced" exercise folder. Same canvas, checks engine and
 * question format as the System Design path (scripts/design-course/build.ts), plus the AI blocks
 * (client hands-on/runtime/design/catalog.ts). Plan and decisions: docs/ai-system-design-plan.md.
 *
 * Status: complete. 42 questions (Easy 12, Medium 14, Advanced 16), each with a model answer in
 * answers/, and notes and a checklist for every level.
 */
import fs from 'fs';
import path from 'path';
import { easyQuestions } from './easy';
import { mediumQuestions } from './medium';
import { advancedQuestions } from './advanced';
import type { DesignExercise } from '../design-course/build';
import type { LevelContent } from '../react-course/types';

export const FOLDER_SLUG = 'ai-system-design-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'AI System Design: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'design' as const,
  summary: 'Design systems that use AI models: keep keys safe, stream answers, stay under rate limits and budgets, then build retrieval, agents and evaluation, up to assistants for millions of users. Draw each design in your browser and test it against real requirements, including cost.',
  sortOrder: 45,
};

export const QUESTIONS: DesignExercise[] = [...easyQuestions, ...mediumQuestions, ...advancedQuestions];

export const exerciseSortOrder = (index: number) => (index + 1) * 10;

const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/ai-design-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'Using a model safely: what changes when a design calls an AI model, tokens, time to the first token and streaming, cost per day, rate limits, and keeping API keys and user data safe.',
    notes: [
      { title: 'Overview, tokens, latency and cost', content: notes('easy-1-foundations.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can put a model behind your own server, keep its key safe, and work out what it costs and how long users wait. Every AI design builds on that. Next: retrieval, agents and evaluation.",
  },
  {
    level: 'Intermediate',
    intro: 'Retrieval, agents and evaluation: answering from your own documents (RAG), keeping them up to date, semantic caching, fallback models, agents with tools, hybrid search, memory, evaluation and serving your own models.',
    notes: [
      { title: 'Retrieval, agents, evaluation and serving', content: notes('medium-1-retrieval.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. You can ground answers in your own data, keep the index current, survive a provider outage, keep agents within limits, and release changes safely. Next: AI systems at scale.",
  },
  {
    level: 'Advanced',
    intro: 'AI systems at scale: assistants for millions of users, permission-aware retrieval, real-time scoring, safe model rollouts, agent platforms, voice, image generation, multi-region inference and company-wide gateways.',
    notes: [
      { title: 'AI systems at scale', content: notes('advanced-1-scale.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole AI System Design path: 42 designs, from putting a model safely behind your server to assistants for millions of users, real-time scoring, agents, voice and retrieval over billions of documents. You can reason about the quality, latency and cost trade-offs that AI systems are judged on. Well done.",
  },
];
