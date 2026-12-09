/**
 * Builds one Python question: slug, learner-facing instructions, starter and solution files, tests.
 * Code is written with the `py` tag (String.raw), so backslashes such as "\n" reach Python unchanged.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise as Exercise } from '../react-course/types';

/** Raw template tag: keeps Python escapes like "\n" exactly as written. */
export const py = (strings: TemplateStringsArray, ...values: unknown[]) => String.raw({ raw: strings.raw }, ...values);

/**
 * Helpers every test can use (they run in the learner's module namespace, after main.py):
 *  _eq(got, want, what)       assert equality with an "expected … got …" message
 *  _not_using('max', 'sort')  fail if main.py calls max(...) or .sort(...): "build it yourself" rules
 *  _run_main('1', 'q')        call main() with those lines typed at its input() prompts; returns what it printed
 *  _has('name')               fail with a clear message if main.py doesn't define name
 */
const PRELUDE = py`import ast as _ast, io as _io, contextlib as _ctx, builtins as _bi
def _source():
    with open('main.py') as _f:
        return _f.read()
def _calls(name):
    for _n in _ast.walk(_ast.parse(_source())):
        if isinstance(_n, _ast.Call):
            _fn = _n.func
            if (isinstance(_fn, _ast.Name) and _fn.id == name) or (isinstance(_fn, _ast.Attribute) and _fn.attr == name):
                return True
    return False
def _not_using(*names):
    _used = [n for n in names if _calls(n)]
    assert not _used, 'Write this without ' + ', '.join(n + '()' for n in _used) + ': the question asks you to build it yourself.'
def _eq(got, want, what=''):
    assert got == want, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _has(name):
    assert name in globals(), 'main.py should define ' + name
def _run_main(*lines, fn='main'):
    _has(fn)
    _feed = list(lines)
    def _fake(prompt=''):
        if not _feed:
            raise EOFError('the program asked for more input than the test typed. Does it stop when the user chooses to quit?')
        _v = _feed.pop(0)
        print(str(prompt) + _v)
        return _v
    _out = _io.StringIO()
    _old = _bi.input
    _bi.input = _fake
    try:
        with _ctx.redirect_stdout(_out):
            globals()[fn]()
    finally:
        _bi.input = _old
    return _out.getvalue()
`;

/** One test: the shared helpers, then the test's own code. */
export const test = (name: string, code: string): ExerciseTest => ({ name, code: PRELUDE + '\n' + code.trim() + '\n' });

export const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };

export interface PySpec {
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
  /** input.txt: the lines input() reads when the learner presses Run (command-line questions). */
  input?: string;
  tests: ExerciseTest[];
  hints: string[];
}

export function question(level: LevelKey, s: PySpec): Exercise {
  const usesInput = s.input !== undefined;
  const instructions = [
    `**Question:** ${s.question}`,
    '',
    ...s.details.map(d => `- ${d}`),
    ...(s.example ? ['', '```python', s.example.trim(), '```'] : []),
    '',
    usesInput
      ? 'Write your code in **main.py**. There is no keyboard in the browser, so **input.txt** plays the user: each `input()` reads its next line. Change the lines to try other answers.'
      : 'Write your code in **main.py**.',
    'Use **Run** to see what your code prints, then **Run tests** to check your work.',
  ].join('\n').trim();

  const files = (code: string): ExerciseFile[] => [
    { name: 'main.py', content: code.trim() + '\n' },
    // Blank lines are answers too (an empty field, a blank line to quit), so input.txt is kept exactly as written.
    ...(usesInput ? [{ name: 'input.txt', content: s.input! + '\n' }] : []),
  ];

  return {
    slug: `py-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    estimatedMinutes: s.minutes ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 25),
    tags: ['python-course', s.topic],
    instructions,
    starterFiles: files(s.starter),
    solutionFiles: files(s.solution),
    tests: s.tests,
    hints: s.hints,
  };
}
