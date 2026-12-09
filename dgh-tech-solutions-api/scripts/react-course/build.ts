/**
 * Builds one React question: slug, learner-facing instructions, starter and solution files.
 * Every question is TypeScript: App.tsx plus a shared styles.css.
 */
import type { ExerciseTest, LevelKey, ReactExercise } from './types';

export const STYLES = `body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 1.5rem; color: #0f172a; line-height: 1.5; }
h1, h2, h3 { margin: 0 0 .5rem; line-height: 1.25; }
p { margin: 0 0 .5rem; }
button { font: inherit; padding: .4rem .9rem; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; }
button:hover { border-color: #64748b; }
input, select, textarea { font: inherit; padding: .4rem .6rem; border: 1px solid #cbd5e1; border-radius: 6px; }
ul, ol { padding-left: 1.25rem; }
.card { max-width: 320px; padding: 1rem 1.25rem; border: 1px solid #e2e8f0; border-radius: 10px; box-shadow: 0 1px 3px rgba(15, 23, 42, .08); }
.badge { display: inline-block; padding: .1rem .55rem; border-radius: 999px; color: #fff; font-size: .8rem; font-weight: 600; }
.error { color: #b91c1c; }
.light { background: #fff; color: #0f172a; min-height: 160px; padding: 1rem; }
.dark { background: #0f172a; color: #f8fafc; min-height: 160px; padding: 1rem; }
`;

/**
 * Template tag for code in questions and tests: backslashes stay exactly as written (like String.raw),
 * and \${ gives a literal ${ (use it for template literals and "$" before an expression in JSX).
 */
export const js = (strings: TemplateStringsArray, ...values: unknown[]) => String.raw(strings, ...values).replace(/\\\$\{/g, '${');

export interface QuestionSpec {
  n: number;
  title: string;
  slug: string;
  topic: string;
  summary: string;
  /** The question, one sentence. */
  question: string;
  /** What exactly to build: shown as a list under the question. */
  details: string[];
  /** Components (other than App) the tests import from App: they must be exported. */
  exports?: string[];
  /** Replaces the default "Export X as well as App" sentence. */
  exportsNote?: string;
  minutes?: number;
  /** Other files of the question, shown as extra tabs. `solution` defaults to `starter` (files given to the learner as-is). */
  files?: { name: string; starter: string; solution?: string }[];
  /** Replaces the default "Write your code in App.tsx…" sentence (for questions with several files). */
  fileNote?: string;
  /** Leave out styles.css (for questions that need every file slot: an exercise has at most 6 files). */
  noStyles?: boolean;
  starter: string;
  solution: string;
  tests: ExerciseTest[];
  hints: string[];
}

export const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };
const DEFAULT_MINUTES: Record<LevelKey, number> = { Beginner: 10, Intermediate: 20, Advanced: 30 };

export function question(level: LevelKey, s: QuestionSpec): ReactExercise {
  const file = 'App.tsx';
  const extra = s.files ?? [];
  const styles = s.noStyles ? [] : [{ name: 'styles.css', content: STYLES }];
  const exportsLine = s.exportsNote ?? (s.exports?.length
    ? `Export ${s.exports.map(e => `\`${e}\``).join(' and ')} as well as \`App\` (for example \`export function ${s.exports[0]}(...)\`), and describe ${s.exports.length > 1 ? 'their' : 'its'} props with a \`type\`: the tests also try ${s.exports.length > 1 ? 'them' : 'it'} with their own props.`
    : '');
  const instructions = [
    `**Question:** ${s.question}`,
    '',
    ...s.details.map(d => `- ${d}`),
    '',
    s.fileNote ?? `Write your code in **${file}**. Keep \`export default function App()\`: the preview shows it.${exportsLine ? ' ' + exportsLine : ''}`,
    'Use **Run** to see the preview, then **Run tests** to check your work.',
  ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();

  return {
    slug: `react-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    estimatedMinutes: s.minutes ?? DEFAULT_MINUTES[level],
    tags: ['react-course', s.topic, 'typescript'],
    instructions,
    starterFiles: [{ name: file, content: s.starter.trim() + '\n' }, ...extra.map(f => ({ name: f.name, content: f.starter.trim() + '\n' })), ...styles],
    solutionFiles: [{ name: file, content: s.solution.trim() + '\n' }, ...extra.map(f => ({ name: f.name, content: (f.solution ?? f.starter).trim() + '\n' })), ...styles],
    tests: s.tests,
    hints: s.hints,
  };
}
