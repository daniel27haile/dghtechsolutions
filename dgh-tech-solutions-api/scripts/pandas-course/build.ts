/**
 * Builds one pandas question: slug, learner-facing instructions, starter and solution files, tests.
 * pandas questions are Python exercises (runtime 'python'); the browser loads pandas (and NumPy)
 * on the first `import pandas`. Code is written with the `py` tag (String.raw), so "\n" reaches
 * Python unchanged. The browser runs pandas 3: Copy-on-Write, the `str` dtype for text, 'ME'/'MS'.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise as Exercise } from '../react-course/types';
import { py } from '../python-course/build';

export { py };

/**
 * Helpers every test can use (they run in the learner's module namespace, after main.py):
 *  _eq(got, want, what)            plain equality with an "expected … got …" message
 *  _close(got, want, what)         a number within 1e-6 of want
 *  _has('name')                    main.py defines name
 *  _frame(dict_or_df)              builds an expected DataFrame
 *  _df(got, want, what, index)     got is a DataFrame with want's columns (in order) and values; the
 *                                  index is compared only when index=True (otherwise both are reset)
 *  _series(got, want, what, index) got is a Series with want's values (and index, by default)
 *  _no_loops('fn')                 fn has no for / while loop, comprehension, iterrows or itertuples
 *  _unchanged(fn, df, *args)       calling fn(df, ...) leaves the DataFrame df as it was
 */
const PRELUDE = py`import ast as _ast, numpy as _np, pandas as _pd
def _source():
    with open('main.py') as _f:
        return _f.read()
def _has(name):
    assert name in globals(), 'main.py should define ' + name
def _eq(got, want, what=''):
    assert got == want, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _close(got, want, what=''):
    assert got is not None and abs(float(got) - float(want)) < 1e-6, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _frame(want):
    return want if isinstance(want, _pd.DataFrame) else _pd.DataFrame(want)
def _plain(d):
    d = d.copy()
    for _c in d.columns:
        if isinstance(d[_c].dtype, _pd.CategoricalDtype):
            d[_c] = d[_c].astype(object)
    return d
def _show(d):
    return d.to_string(max_rows=20)
def _df(got, want, what='', index=False):
    _p = (what + ': ') if what else ''
    _w = _frame(want)
    assert isinstance(got, _pd.DataFrame), _p + 'expected a DataFrame, got ' + type(got).__name__
    assert list(got.columns) == list(_w.columns), _p + 'expected columns ' + repr(list(_w.columns)) + ', got ' + repr(list(got.columns))
    assert len(got) == len(_w), _p + 'expected ' + str(len(_w)) + ' rows, got ' + str(len(got)) + '\nGot:\n' + _show(got)
    _g, _ww = _plain(got), _plain(_w)
    if not index:
        _g, _ww = _g.reset_index(drop=True), _ww.reset_index(drop=True)
    try:
        _pd.testing.assert_frame_equal(_g, _ww, check_dtype=False, check_exact=False, rtol=1e-6, check_names=False,
                                       check_index_type=False, check_column_type=False, check_freq=False)
    except AssertionError:
        raise AssertionError(_p + 'the values are not right.\nExpected:\n' + _show(_ww) + '\nGot:\n' + _show(_g)) from None
def _series(got, want, what='', index=True):
    _p = (what + ': ') if what else ''
    _w = want if isinstance(want, _pd.Series) else _pd.Series(want)
    assert isinstance(got, _pd.Series), _p + 'expected a Series, got ' + type(got).__name__
    assert len(got) == len(_w), _p + 'expected ' + str(len(_w)) + ' values, got ' + str(len(got)) + '\nGot:\n' + got.to_string()
    _g = got.astype(object) if isinstance(got.dtype, _pd.CategoricalDtype) else got
    if not index:
        _g, _w = _g.reset_index(drop=True), _w.reset_index(drop=True)
    try:
        _pd.testing.assert_series_equal(_g, _w, check_dtype=False, check_exact=False, rtol=1e-6, check_names=False,
                                        check_index_type=False, check_freq=False, check_categorical=False)
    except AssertionError:
        raise AssertionError(_p + 'the values are not right.\nExpected:\n' + _w.to_string() + '\nGot:\n' + _g.to_string()) from None
def _no_loops(name):
    _has(name)
    for _n in _ast.walk(_ast.parse(_source())):
        if isinstance(_n, _ast.FunctionDef) and _n.name == name:
            for _m in _ast.walk(_n):
                assert not isinstance(_m, (_ast.For, _ast.While, _ast.ListComp, _ast.GeneratorExp, _ast.DictComp, _ast.SetComp)), \
                    name + ' uses a loop or comprehension: use pandas operations on whole columns instead.'
                assert not (isinstance(_m, _ast.Attribute) and _m.attr in ('iterrows', 'itertuples')), \
                    name + ' walks the rows one by one (' + _m.attr + '): use pandas operations on whole columns instead.'
            return
    raise AssertionError('main.py should define a function called ' + name)
def _unchanged(fn, d, *args):
    _before = d.copy()
    fn(d, *args)
    assert list(d.columns) == list(_before.columns) and d.equals(_before), \
        fn.__name__ + ' changed the DataFrame it was given: build the result on a copy (df.copy() or df.assign(...)) instead.'
`;

/** One test: the shared helpers, then the test's own code. */
export const test = (name: string, code: string): ExerciseTest => ({ name, code: PRELUDE + '\n' + code.trim() + '\n' });

const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };

export interface PdSpec {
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
  /** Extra files given to the learner as they are (e.g. a sample data.csv), the same in starter and solution. */
  data?: ExerciseFile[];
  tests: ExerciseTest[];
  hints: string[];
}

export function question(level: LevelKey, s: PdSpec): Exercise {
  const instructions = [
    `**Question:** ${s.question}`,
    '',
    ...s.details.map(d => `- ${d}`),
    ...(s.example ? ['', '```python', s.example.trim(), '```'] : []),
    '',
    'Write your code in **main.py**. `import pandas as pd` loads pandas (the first time takes a few seconds). `display(df)` shows a DataFrame as a table.',
    'Use **Run** to see what your code prints, then **Run tests** to check your work.',
  ].join('\n').trim();

  const files = (code: string): ExerciseFile[] => [
    { name: 'main.py', content: code.trim() + '\n' },
    ...(s.data ?? []).map(f => ({ name: f.name, content: f.content.trim() + '\n' })),
  ];

  return {
    slug: `pd-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    estimatedMinutes: s.minutes ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 20),
    tags: ['pandas-course', s.topic],
    instructions,
    starterFiles: files(s.starter),
    solutionFiles: files(s.solution),
    tests: s.tests,
    hints: s.hints,
  };
}
