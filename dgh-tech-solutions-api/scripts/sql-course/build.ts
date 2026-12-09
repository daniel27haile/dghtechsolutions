/**
 * Question builder and expected-answer helpers for the Medium and Advanced levels.
 *
 * As in phase1.ts, every expected result is computed here in plain TypeScript from the
 * dataset, never copied from running the solution, so the verification step (each solution
 * must pass its own tests) checks the SQL against an independent answer.
 */
import { ASSIGNMENTS, DEPARTMENTS, EMPLOYEES, PROJECTS, SETUP_SQL, Employee } from './dataset';
import { columnsTest, rowCountTest, rowsTest, ExerciseTest } from './tests';
import type { CourseExercise, LevelKey } from './types';

export type Cell = string | number | null;

export const TABLES = {
  employees: '`employees`: `employee_id`, `first_name`, `last_name`, `email`, `department_id`, `salary`, `hire_date`, `manager_id` (the employee_id of their manager)',
  departments: '`departments`: `department_id`, `department_name`, `location`',
  projects: '`projects`: `project_id`, `project_name`, `department_id`, `start_date`, `budget`',
  employee_projects: '`employee_projects`: `employee_id`, `project_id`, `hours_worked`, `assigned_date` (one row per employee per project)',
} as const;
export type TableName = keyof typeof TABLES;

export interface QuerySpec {
  q: number;
  title: string;
  slug: string;
  topic: string;
  minutes?: number;
  /** The question as the learner asked it, one sentence. */
  question: string;
  /** Clarifications shown under the question (what to include, rounding, names…). */
  details?: string[];
  tables: TableName[];
  /** Columns of the result. Leave out for questions checked only by custom tests. */
  cols?: string[];
  expected?: Cell[][];
  ordered?: boolean;
  countHint?: string;
  rowsHint?: string;
  /** Replaces the column/count/rows tests (EXPLAIN questions). */
  tests?: ExerciseTest[];
  /** Added after the standard tests. */
  extraTests?: ExerciseTest[];
  solution: string;
  hints: string[];
}

const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };
const LEVEL_TAG: Record<LevelKey, string> = { Beginner: 'easy', Intermediate: 'medium', Advanced: 'advanced' };

export function queryExercise(level: LevelKey, s: QuerySpec): CourseExercise {
  const tests = s.tests ?? [
    columnsTest(s.cols!),
    rowCountTest(s.expected!.length, s.countHint!),
    rowsTest(s.cols!, s.expected!, { ordered: s.ordered, hint: s.rowsHint! }),
  ];
  const colsLine = s.cols
    ? `Return these columns: ${s.cols.map(c => '`' + c + '`').join(', ')}. ${s.ordered ? 'The order of the rows matters for this question.' : 'Any row order is fine.'}`
    : '';
  return {
    slug: `sql-${LEVEL_PREFIX[level]}-${String(s.q).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.question,
    level,
    estimatedMinutes: s.minutes ?? (level === 'Advanced' ? 10 : 8),
    tags: ['sql-course', LEVEL_TAG[level], s.topic],
    instructions: [
      `**Question:** ${s.question}`,
      (s.details ?? []).map(d => `- ${d}`).join('\n'),
      colsLine,
      'Tables you need:\n\n' + s.tables.map(t => `- ${TABLES[t]}`).join('\n'),
      'Write your query in **query.sql**, use **Run** to see the result, then **Run tests**.',
    ].filter(Boolean).join('\n\n'),
    setupSql: SETUP_SQL,
    starterFiles: [{ name: 'query.sql', content: '-- Write your query below\n' }],
    solutionFiles: [{ name: 'query.sql', content: s.solution.trim() + '\n' }],
    tests: [...tests, ...(s.extraTests ?? [])],
    hints: s.hints,
  };
}

// ---- expected-answer helpers ----------------------------------------------------------------

export const emps = EMPLOYEES;
export const inDept = emps.filter(e => e.department_id !== null);
export const deptName = (id: number | null) => DEPARTMENTS.find(d => d.department_id === id)?.department_name ?? null;
export const projName = (id: number) => PROJECTS.find(p => p.project_id === id)!.project_name;
export const emp = (id: number) => emps.find(e => e.employee_id === id)!;
export const projectsOf = (e: Employee) => ASSIGNMENTS.filter(a => a.employee_id === e.employee_id);
export const hoursOf = (e: Employee) => projectsOf(e).reduce((n, a) => n + a.hours_worked, 0);
export const projectHours = (projectId: number) => ASSIGNMENTS.filter(a => a.project_id === projectId).reduce((n, a) => n + a.hours_worked, 0);
export const projectStaff = (projectId: number) => ASSIGNMENTS.filter(a => a.project_id === projectId).map(a => emp(a.employee_id));

/** Departments that have employees, each with its employees. */
export const staffedDepts = DEPARTMENTS
  .map(d => ({ ...d, staff: emps.filter(e => e.department_id === d.department_id) }))
  .filter(d => d.staff.length > 0);
export const deptStaff = (id: number | null) => emps.filter(e => e.department_id === id);

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * PostgreSQL's ROUND(numerator / denominator, 2) for whole-number inputs, computed exactly
 * (half away from zero) so floating-point error can't change the last digit.
 */
export function round2(numerator: number, denominator: number): number {
  const scaled = numerator * 100;
  const q = Math.floor(scaled / denominator);
  const r = scaled - q * denominator;
  return (2 * r >= denominator ? q + 1 : q) / 100;
}

export const sortBy = <T>(list: T[], key: (x: T) => number | string, desc = false) =>
  [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * (desc ? -1 : 1));
