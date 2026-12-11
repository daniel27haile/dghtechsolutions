/**
 * Builds one TypeScript question: slug, learner-facing instructions, starter and solution files, tests.
 *
 * The browser compiles main.ts in strict mode, runs it in a Web Worker and inlines each test after
 * the learner's code, so tests call the learner's functions directly (the same as JavaScript).
 * TypeScript is about types, so every question also gets a last test that passes only when the
 * editor reports no type errors (the runner hands them to the tests as `__typeErrors`).
 *
 * Questions about types themselves add `checks`: lines appended to main.ts (starter and solution)
 * under "Type checks: leave these lines as they are". They use Expect<Equal<A, B>> and
 * `// @ts-expect-error`, so they show red underlines until the learner's types are right.
 *
 * Code is written with the `js` tag from the JavaScript course: backslashes reach the learner
 * unchanged, and the escaped backtick (\`) and \${ are turned back into ` and ${.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise } from '../react-course/types';
import { LEVEL_PREFIX, js, test } from '../js-course/build';

export { js, test };

export interface TsExercise extends ReactExercise { runtime: 'typescript' }

export interface TsSpec {
  n: number;
  title: string;
  slug: string;
  topic: string;
  summary: string;
  /** The question, one sentence. */
  question: string;
  /** What exactly to write: shown as a list under the question. */
  details: string[];
  /** A short usage example shown as a code block. */
  example?: string;
  minutes?: number;
  starter: string;
  solution: string;
  /** Type checks appended to main.ts in the starter and the solution. */
  checks?: string;
  /** More files, for questions that split code into modules. main.ts always comes first. */
  files?: { name: string; starter: string; solution: string }[];
  tests: ExerciseTest[];
  hints: string[];
}

const minutesFor = (level: LevelKey, m?: number) => m ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 25);

const CHECK_HELPERS: Record<string, string> = {
  Expect: 'type Expect<T extends true> = T;',
  Equal: 'type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;',
  Flat: 'type Flat<T> = { [K in keyof T]: T[K] };',
};

/** The block appended to main.ts: a heading, the helpers the checks use, then the checks. */
function checksBlock(checks: string): string {
  const helpers = Object.keys(CHECK_HELPERS).filter(h => new RegExp(`\\b${h}<`).test(checks)).map(h => CHECK_HELPERS[h]);
  return [
    '// ── Type checks: leave these lines as they are ─────────────────',
    '// Red underlines here mean your types don\'t match the question yet.',
    ...helpers,
    '',
    checks.trim(),
  ].join('\n');
}

/** The last test of every question: the editor reports no type errors (strict mode). */
const typeTest = (hasChecks: boolean): ExerciseTest => test(
  hasChecks ? 'Your types pass the type checks (no type errors)' : 'No type errors',
  js`const errors = typeof __typeErrors === 'undefined' ? [] : __typeErrors;
assert(errors.length === 0, (errors.length === 1 ? 'Fix this type error: ' : 'Fix these ' + errors.length + ' type errors: ')
  + errors.slice(0, 3).join('  ·  ') + (errors.length > 3 ? '  · …' : ''));`,
);

export function question(level: LevelKey, s: TsSpec): TsExercise {
  const main = (code: string) => code.trim() + '\n' + (s.checks ? '\n' + checksBlock(s.checks) + '\n' : '');
  const files = (pick: 'starter' | 'solution'): ExerciseFile[] => [
    { name: 'main.ts', content: main(s[pick]) },
    ...(s.files ?? []).map(f => ({ name: f.name, content: f[pick].trim() + '\n' })),
  ];
  const where = s.files?.length
    ? `Write your code in **main.ts** and ${s.files.map(f => `**${f.name}**`).join(', ')}.`
    : 'Write your code in **main.ts**.';
  return {
    slug: `ts-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    runtime: 'typescript',
    estimatedMinutes: minutesFor(level, s.minutes),
    tags: ['typescript-course', s.topic],
    instructions: [
      `**Question:** ${s.question}`,
      '',
      ...s.details.map(d => `- ${d}`),
      ...(s.example ? ['', '```ts', s.example.trim(), '```'] : []),
      '',
      where,
      'Use **Run** to see what `console.log` prints, then **Run tests**. The tests also need your code to have **no type errors** (no red underlines).',
      ...(s.checks ? ['The **type checks** at the bottom of main.ts describe the types the question asks for. Leave them as they are: their red underlines go away when your types are right.'] : []),
    ].join('\n').trim(),
    starterFiles: files('starter'),
    solutionFiles: files('solution'),
    tests: [...s.tests, typeTest(!!s.checks)],
    hints: s.hints,
  };
}
