/**
 * Builds one Matplotlib question: slug, learner-facing instructions, starter and solution files, tests.
 * Matplotlib questions are Python exercises (runtime 'python'); the browser loads Matplotlib on the
 * first import. Each question's functions build a chart and return its Figure, so the tests can read
 * what was drawn (lines, bars, labels, colors) instead of comparing pictures.
 */
import type { ExerciseFile, ExerciseTest, LevelKey, ReactExercise as Exercise } from '../react-course/types';
import { py } from '../python-course/build';

export { py };

/**
 * Helpers every test can use (they run in the learner's module namespace, after main.py):
 *  _eq(got, want, what) / _close(got, want, what)   equality, and a number within 1e-6
 *  _has('name')                    main.py defines name
 *  _fig(got, what)                 got is a Figure (drawn once, so tick labels exist); returns it
 *  _axes(fig, n=None)              the figure's charts (colorbars left out); checks there are n
 *  _ax(fig)                        the figure's only chart
 *  _nums(got, want, what)          two lists of numbers match (NaN counts as equal)
 *  _xy(line)                       (x, y) of a line as float arrays
 *  _hex(color)                     any Matplotlib color as '#rrggbb'
 *  _ticks(ax, 'x')                 the tick label texts that are shown
 *  _bars(ax)                       the bar rectangles drawn with bar()/barh(), in drawing order
 *  _legend(ax)                     the legend's texts ([] when there is no legend)
 *  _no_loops('fn')                 fn has no for / while loop or comprehension
 */
const PRELUDE = py`import ast as _ast, numpy as _np
import matplotlib.pyplot as _plt
import matplotlib.colors as _mc
from matplotlib.figure import Figure as _Figure
from matplotlib.axes import Axes as _Axes
from matplotlib.container import BarContainer as _BarContainer
_plt.close('all')
def _source():
    with open('main.py') as _f:
        return _f.read()
def _has(name):
    assert name in globals(), 'main.py should define ' + name
def _eq(got, want, what=''):
    assert got == want, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _close(got, want, what=''):
    assert got is not None and abs(float(got) - float(want)) < 1e-6, (what + ': ' if what else '') + 'expected ' + repr(want) + ', got ' + repr(got)
def _fig(got, what='the function'):
    if isinstance(got, _Axes):
        raise AssertionError(what + ' returned an Axes: return the Figure instead (fig, ax = plt.subplots() ... return fig).')
    assert isinstance(got, _Figure), what + ' should return a Matplotlib Figure (fig), got ' + type(got).__name__
    got.canvas.draw()
    return got
def _axes(fig, n=None):
    _a = [a for a in fig.axes if not hasattr(a, '_colorbar')]
    if n is not None:
        assert len(_a) == n, 'expected ' + str(n) + ' chart(s) (Axes) in the figure, got ' + str(len(_a))
    return _a
def _ax(fig):
    return _axes(fig, 1)[0]
def _nums(got, want, what=''):
    _g = _np.asarray(got, dtype=float).ravel()
    _w = _np.asarray(want, dtype=float).ravel()
    _p = (what + ': ') if what else ''
    assert _g.shape == _w.shape, _p + 'expected ' + str(len(_w)) + ' values, got ' + str(len(_g)) + ' ' + str(_np.round(_g, 3).tolist())
    assert _np.allclose(_g, _w, equal_nan=True, atol=1e-6), _p + 'expected ' + str(_np.round(_w, 3).tolist()) + ', got ' + str(_np.round(_g, 3).tolist())
def _xy(line):
    return _np.asarray(line.get_xdata(), dtype=float), _np.asarray(line.get_ydata(), dtype=float)
def _hex(c):
    return _mc.to_hex(c, keep_alpha=False)
def _ticks(ax, axis='x'):
    return [t.get_text() for t in getattr(ax, 'get_' + axis + 'ticklabels')() if t.get_text()]
def _bars(ax):
    return [p for c in ax.containers if isinstance(c, _BarContainer) for p in c]
def _legend(ax):
    _l = ax.get_legend()
    return [t.get_text() for t in _l.get_texts()] if _l is not None else []
def _no_loops(name):
    _has(name)
    for _n in _ast.walk(_ast.parse(_source())):
        if isinstance(_n, _ast.FunctionDef) and _n.name == name:
            for _m in _ast.walk(_n):
                assert not isinstance(_m, (_ast.For, _ast.While, _ast.ListComp, _ast.GeneratorExp, _ast.DictComp, _ast.SetComp)), \
                    name + ' uses a loop or comprehension: pass whole lists or arrays to Matplotlib instead.'
            return
    raise AssertionError('main.py should define a function called ' + name)
`;

/** One test: the shared helpers, then the test's own code. */
export const test = (name: string, code: string): ExerciseTest => ({ name, code: PRELUDE + '\n' + code.trim() + '\n' });

const LEVEL_PREFIX: Record<LevelKey, string> = { Beginner: 'e', Intermediate: 'm', Advanced: 'a' };

export interface MplSpec {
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

export function question(level: LevelKey, s: MplSpec): Exercise {
  const instructions = [
    `**Question:** ${s.question}`,
    '',
    ...s.details.map(d => `- ${d}`),
    ...(s.example ? ['', '```python', s.example.trim(), '```'] : []),
    '',
    'Write your code in **main.py**. **Run** shows your chart below the code (the first run loads Matplotlib, which takes a few seconds).',
    'The tests read your chart: they call your function and check what it drew, so return the Figure as asked.',
  ].join('\n').trim();

  const files = (code: string): ExerciseFile[] => [{ name: 'main.py', content: code.trim() + '\n' }];

  return {
    slug: `mpl-${LEVEL_PREFIX[level]}-${String(s.n).padStart(2, '0')}-${s.slug}`,
    title: s.title,
    summary: s.summary,
    level,
    estimatedMinutes: s.minutes ?? (level === 'Beginner' ? 10 : level === 'Intermediate' ? 15 : 20),
    tags: ['matplotlib-course', s.topic],
    instructions,
    starterFiles: files(s.starter),
    solutionFiles: files(s.solution),
    tests: s.tests,
    hints: s.hints,
  };
}
