/**
 * The "System Design: Beginner to Advanced" exercise folder: details, its three levels
 * (Easy 20, Medium 27, Advanced 35 questions) and their notes.
 *
 * Every question is runtime "design": a diagram (design.json) checked by the in-browser analysis,
 * plus an ungraded write-up (answer.md). See build.ts. Verify with
 * .claude/tools/verify-design-course.cjs (every solution passes, every starter fails).
 *
 * The question bank started from a list the owner supplied (ChatGPT, Dec 10 2026) and was reworked:
 * the Easy "foundations" questions became the Easy notes, and every question became a scenario with
 * requirements the analysis can check. See docs/product-decisions.md.
 */
import fs from 'fs';
import path from 'path';
import { easyQuestions } from './easy';
import { mediumQuestions } from './medium';
import { advancedQuestions } from './advanced';
import type { DesignExercise } from './build';
import type { LevelContent } from '../react-course/types';

export const FOLDER_SLUG = 'system-design-beginner-to-advanced';

export const FOLDER_FIELDS = {
  title: 'System Design: Beginner to Advanced',
  slug: FOLDER_SLUG,
  runtime: 'design' as const,
  summary: 'Learn system design step by step: read the notes for each level, then draw designs in your browser and test them against real requirements, from your first client–server–database to multi-region systems that survive failures.',
  sortOrder: 40,
};

export const QUESTIONS: DesignExercise[] = [...easyQuestions, ...mediumQuestions, ...advancedQuestions];

export const exerciseSortOrder = (index: number) => (index + 1) * 10;

const NOTES_DIR = [path.join(__dirname, 'notes'), path.resolve(__dirname, '../../../scripts/design-course/notes')].find(d => fs.existsSync(d))
  ?? path.join(__dirname, 'notes');
const notes = (file: string) => fs.readFileSync(path.join(NOTES_DIR, file), 'utf8').trim();

export const LEVELS: LevelContent[] = [
  {
    level: 'Beginner',
    intro: 'The building blocks: requirements, latency and throughput, APIs, clients, servers and databases, scaling out, indexes, caches, queues and availability, then 15 small systems to design.',
    notes: [
      { title: 'Overview, requirements, APIs and scaling', content: notes('easy-1-foundations.md') },
      { title: 'Data, caching, queues and the numbers', content: notes('easy-2-building-blocks.md') },
    ],
    checklist: notes('easy-checklist.md'),
    doneMessage: "You've finished the Easy level. You can turn a vague idea into requirements, draw a design that meets them, and explain why each block is there. That's the habit every bigger design builds on. Enjoy it, then step up to Medium.",
  },
  {
    level: 'Intermediate',
    intro: 'Designing for growth and failure: caching strategies, pagination, rate limits, concurrent updates, large uploads, queues and workflows, feeds and chat, replicas and stale reads, timeouts, retries and circuit breakers, monitoring and capacity.',
    notes: [
      { title: 'Overview, data, performance and APIs', content: notes('medium-1-growth.md') },
      { title: 'Queues, workflows and reliability', content: notes('medium-2-async-reliability.md') },
    ],
    checklist: notes('medium-checklist.md'),
    doneMessage: "You've finished the Medium level. Queues, idempotency, caching strategies and failure handling are what separate a design that works in a demo from one that works on a busy Monday. One level to go.",
  },
  {
    level: 'Advanced',
    intro: 'Distributed systems in production: partitioning and hot keys, sharding, multi-region data, consistency under partitions, conflicts, ordering and exactly-once effects, sagas, backlogs, SLOs, failover, disaster recovery, observability, security and cost.',
    notes: [
      { title: 'Overview, partitioning, replication and consistency', content: notes('advanced-1-distributed-data.md') },
      { title: 'Events, reliability, security and operations', content: notes('advanced-2-events-operations.md') },
    ],
    checklist: notes('advanced-checklist.md'),
    doneMessage: "You've finished the Advanced level and the whole path: 82 designs, from connecting a client to a database to multi-region systems, sagas, data residency and the classic interview systems (file sync, video streaming, ride-hailing, a web crawler). You can now reason about the trade-offs senior engineers make every day. Well done.",
  },
];
