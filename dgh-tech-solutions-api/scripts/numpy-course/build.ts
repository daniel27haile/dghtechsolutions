/**
 * Builds one NumPy question: slug, learner-facing instructions, starter and solution files, tests.
 * NumPy questions are Python exercises (runtime 'python'); the browser loads NumPy on the first
 * `import numpy`. Code is written with the `py` tag (String.raw), so "\n" reaches Python unchanged.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise as Exercise } from '../react-course/types';
import { py } from '../python-course/build';

export { py };

/**
 * Helpers every test can use (they run in the learner's module namespace, after main.py):
 *  _eq(got, want, what)        plain equality with an "expected … got …" message
 *  _arr(got, want, what)       got is a NumPy array with want's shape and values (floats compared with a tolerance)
 *  _close(got, want, what)     a number within 1e-6 of want
 *  _has('name')                main.py defines name
 *  _no_loops('fn')             fn has no for / while loop and no comprehension: "let NumPy do the work"
 *  _unchanged(fn, a, *args)    calling fn(a, ...) leaves the array a as it was
 */
const PRELUDE = py`import ast as _ast, numpy as _np
def _source():
    with open('main.py') as _f:
        return _f.read()
def _has(name):
    assert name in globals(), 'main.py should define ' + name
def _eq(got, want, what=''):
    assert got == want, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _close(got, want, what=''):
    assert got is not None and abs(float(got) - float(want)) < 1e-6, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _arr(got, want, what=''):
    _w = _np.asarray(want)
    _p = (what + ': ') if what else ''
    assert isinstance(got, _np.ndarray), _p + 'expected a NumPy array, got ' + type(got).__name__
    assert got.shape == _w.shape, _p + 'expected shape ' + str(_w.shape) + ', got ' + str(got.shape)
    if _w.dtype.kind in 'fc' or got.dtype.kind in 'fc':
        _ok = _np.allclose(got.astype(float), _w.astype(float), equal_nan=True)
    else:
        _ok = _np.array_equal(got, _w)
    assert _ok, _p + 'expected ' + _np.array2string(_w, separator=', ') + ', got ' + _np.array2string(got, separator=', ')
def _no_loops(name):
    _has(name)
    for _n in _ast.walk(_ast.parse(_source())):
        if isinstance(_n, _ast.FunctionDef) and _n.name == name:
            for _m in _ast.walk(_n):
                assert not isinstance(_m, (_ast.For, _ast.While, _ast.ListComp, _ast.GeneratorExp, _ast.DictComp, _ast.SetComp)), \
                    name + ' uses a loop or comprehension: use NumPy operations on the whole array instead.'
            return
    raise AssertionError('main.py should define a function called ' + name)
def _unchanged(fn, a, *args):
    _before = a.copy()
    fn(a, *args)
    assert _np.array_equal(a, _before, equal_nan=True), fn.__name__ + ' changed the array it was given: work on a copy instead.'
`;

/** One test: the shared helpers, then the test's own code. */
export const test = (name: string, code: string): ExerciseTest => ({ name, code: PRELUDE + '\n' + code.trim() + '\n' });

const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };

export interface NpSpec {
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
  tests: ExerciseTest[];
  hints: string[];
}

export function question(level: LevelKey, s: NpSpec): Exercise {
  const instructions = [
    `**Question:** ${s.question}`,
    '',
    ...s.details.map(d => `- ${d}`),
    ...(s.example ? ['', '```python', s.example.trim(), '```'] : []),
    '',
    'Write your code in **main.py**. NumPy is already available: `import numpy as np` loads it (the first time takes a few seconds).',
    'Use **Run** to see what your code prints, then **Run tests** to check your work.',
  ].join('\n').trim();

  const files = (code: string): ExerciseFile[] => [{ name: 'main.py', content: code.trim() + '\n' }];

  return {
    slug: `np-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    estimatedMinutes: s.minutes ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 20),
    tags: ['numpy-course', s.topic],
    instructions,
    starterFiles: files(s.starter),
    solutionFiles: files(s.solution),
    tests: s.tests,
    hints: s.hints,
  };
}
