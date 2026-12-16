/**
 * Runners execute learner code away from the app:
 * - JavaScript / TypeScript: a dedicated Web Worker (no DOM, no localStorage, so no
 *   access to the signed-in session) that is terminated on timeout.
 * - Python: Pyodide in a module Web Worker, kept warm between runs, replaced on timeout.
 * - HTML / React: a sandboxed iframe (opaque origin) — see PreviewSession.
 */
import { ExerciseFile, ExerciseTest } from '../../../../core/models/exercise';
import { LogLine, LogTable, SHARED_HELPERS, TestResult, VENDOR, absoluteUrl } from './program';
import PY_PACKAGES from './py-packages.json';
export type { LogLine };

export interface RunOutcome {
  /** Results in test order (null for a plain Run). */
  tests: TestResult[] | null;
  /** Error that stopped the learner's code (syntax error, uncaught exception, timeout…). */
  error: string | null;
  timedOut: boolean;
  durationMs: number;
  /** SQL runs only: one entry per statement in the learner's SQL. */
  sql?: SqlOutput;
}

/** One statement's result, ready to display (values already formatted as text; null = SQL NULL). */
/** `numeric[i]`: column i has a number type (int, numeric, float…), so the results table right-aligns it. */
export interface SqlStatement { columns: string[]; rows: (string | null)[][]; rowCount: number; affectedRows: number; numeric?: boolean[]; }
export interface SqlOutput { statements: SqlStatement[]; maxRows: number; }

type Msg = { t: 'log'; level: LogLine['level']; text: string } | { t: 'test'; i: number; ok: boolean; message: string }
  | { t: 'done' } | { t: 'error'; text: string } | { t: 'ready' } | { t: 'fatal'; text: string }
  | { t: 'table'; table: LogTable } | { t: 'figure'; png: string; alt: string }
  | { t: 'loading'; libs: string[] } | { t: 'prepared'; error?: string; missing?: string[] }
  | { t: 'result'; tests: { ok: boolean; message: string }[] | null; error: string | null; fatal?: boolean; statements?: SqlStatement[]; setupError?: string | null };

/** Turn per-index results into an ordered list; tests that never reported are failures. */
export function collectResults(tests: ExerciseTest[], got: Map<number, { ok: boolean; message: string }>, why: string): TestResult[] {
  return tests.map((t, i) => {
    const r = got.get(i);
    return { name: t.name, ok: !!r?.ok, message: r ? r.message : why };
  });
}

// ── JavaScript / TypeScript ──────────────────────────────────────────────────
const JS_WORKER_SOURCE = `
var __send = function (m) { postMessage(m); };
${SHARED_HELPERS}
self.addEventListener('error', function (e) { __send({ t: 'log', level: 'error', text: e.message || 'Error' }); e.preventDefault(); });
self.addEventListener('unhandledrejection', function (e) { __send({ t: 'log', level: 'error', text: 'Unhandled promise rejection: ' + __errText(e.reason) }); e.preventDefault(); });
self.onmessage = async function (e) {
  var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  var fn;
  try { fn = new AsyncFunction('exports', 'module', 'require', e.data.code); }
  catch (err) { __send({ t: 'error', text: __errText(err) }); return; }
  try {
    var module = { exports: {} };
    await fn(module.exports, module, function (id) { throw new Error('require("' + id + '") is not available in exercises'); });
    __send({ t: 'done' });
  } catch (err) {
    __send({ t: 'error', text: __errText(err) });
  }
};
`;

let jsWorkerUrl: string | null = null;

/**
 * Run a program built by buildScriptProgram(). Timers still pending when the
 * program finishes get a short grace period so setTimeout() output still shows.
 */
export function runJavaScript(
  code: string,
  tests: ExerciseTest[] | null,
  opts: { timeoutMs?: number; graceMs?: number; onLog: (l: LogLine) => void },
): Promise<RunOutcome> {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const graceMs = opts.graceMs ?? 600;
  jsWorkerUrl ??= URL.createObjectURL(new Blob([JS_WORKER_SOURCE], { type: 'text/javascript' }));
  const worker = new Worker(jsWorkerUrl);
  const started = performance.now();
  const got = new Map<number, { ok: boolean; message: string }>();

  return new Promise<RunOutcome>(resolve => {
    let finished = false;
    let error: string | null = null;
    const finish = (timedOut: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(hard);
      worker.terminate();
      if (timedOut) error = `Your code ran for more than ${timeoutMs / 1000} seconds and was stopped. Check for an infinite loop.`;
      resolve({
        tests: tests ? collectResults(tests, got, error ? 'Not run: your code stopped with an error.' : 'Not run.') : null,
        error, timedOut, durationMs: Math.round(performance.now() - started),
      });
    };
    const hard = setTimeout(() => finish(true), timeoutMs);
    worker.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.t === 'log') opts.onLog({ level: m.level, text: m.text });
      else if (m.t === 'test') got.set(m.i, { ok: m.ok, message: m.message });
      else if (m.t === 'error') { error = m.text; finish(false); }
      else if (m.t === 'done') setTimeout(() => finish(false), graceMs);
    };
    worker.onerror = e => { e.preventDefault(); error = e.message || 'Worker error'; finish(false); };
    worker.postMessage({ code });
  });
}

// ── Python (Pyodide) ─────────────────────────────────────────────────────────
export const PY_HARNESS = String.raw`
import sys, os, traceback, json, ast, asyncio, builtins
_p = __dgh_payload  # already a Python dict (pyodide.toPy)
_dir = '/home/pyodide/exercise'
os.makedirs(_dir, exist_ok=True)
for _name in os.listdir(_dir):
    os.remove(os.path.join(_dir, _name))
_typed = None
for _f in _p['files']:
    with open(os.path.join(_dir, _f['name']), 'w') as _fh:
        _fh.write(_f['content'])
    if _f['name'] == 'input.txt':
        _typed = _f['content'].splitlines()
if _dir not in sys.path:
    sys.path.insert(0, _dir)
os.chdir(_dir)
# Forget modules imported from earlier runs so edits to helper files take effect.
for _m in [k for k, v in list(sys.modules.items()) if getattr(v, '__file__', '') and str(v.__file__).startswith(_dir)]:
    del sys.modules[_m]

# Data libraries. display(df) shows a pandas table (or a NumPy array grid) and plt.show() a chart in the console. Charts
# are drawn with matplotlib's Agg backend (no screen in a worker) and sent to the page as PNG.
# Tests run quietly (no tables or charts); shown figures stay inspectable in _ns['__figures__'].
import _dgh_out
_quiet = False
_figures = []
_MAX_FIGURES = 12
def _is_frame(o):
    return type(o).__module__.split('.')[0] == 'pandas' and type(o).__name__ in ('DataFrame', 'Series')
def _fmt_float(v):
    # Floats keep a decimal point (3.0, not 3), as NumPy and pandas print them; very big or small ones use e-notation.
    import numpy as _np
    f = float(v)
    if f != 0 and _np.isfinite(f) and (abs(f) >= 1e16 or abs(f) < 1e-4):
        return format(f, '.6g')
    return _np.format_float_positional(f, precision=6, trim='0')
def _is_array(o):
    # 1-D and 2-D NumPy arrays show as a grid; 0-D and 3-D or more print as text.
    return type(o).__module__ == 'numpy' and type(o).__name__ == 'ndarray' and o.ndim in (1, 2) and o.size > 0
def _array_table(a):
    import numpy as _np
    def _cell(v):
        if isinstance(v, (float, _np.floating)):
            if _np.isnan(v):
                return None
            return _fmt_float(v)
        if isinstance(v, (bool, _np.bool_)):
            return str(bool(v))
        return str(v)
    _num = a.dtype.kind in 'iufc'
    if a.ndim == 1:
        _n = min(len(a), 100)
        _cols = [str(j) for j in range(_n)]
        _rows = [[_cell(v) for v in a[:_n]]]
        _numeric = [_num] * _n
        _index = False
    else:
        _r, _c = min(a.shape[0], 200), min(a.shape[1], 50)
        _cols = [''] + [str(j) for j in range(_c)]
        _rows = [[str(i)] + [_cell(v) for v in a[i, :_c]] for i in range(_r)]
        _numeric = [False] + [_num] * _c
        _index = True
    return {'columns': _cols, 'rows': _rows, 'rowCount': int(a.shape[0]) if a.ndim == 2 else 1, 'index': _index,
            'nullText': 'nan', 'kind': 'ndarray', 'dtype': str(a.dtype), 'numeric': _numeric,
            'shape': [int(d) for d in a.shape], 'headerIsIndex': True}
def _table_of(obj):
    import pandas as _pd, numpy as _np
    _kind, _dtype = type(obj).__name__, None
    if isinstance(obj, _pd.Series):
        _dtype = str(obj.dtype)
        obj = obj.to_frame(name=obj.name if obj.name is not None else 'value')
    def _num(dt):
        return bool(_pd.api.types.is_numeric_dtype(dt) and not _pd.api.types.is_bool_dtype(dt))
    def _cell(v):
        try:
            if _pd.isna(v):
                return None
        except (TypeError, ValueError):
            pass
        if isinstance(v, (float, _np.floating)):
            return _fmt_float(v)
        return str(v)
    _head = obj.head(200)
    _cols = ['' if obj.index.name is None else str(obj.index.name)] + [str(c) for c in obj.columns]
    _rows = [[str(i)] + [_cell(v) for v in row] for i, row in zip(_head.index, _head.itertuples(index=False, name=None))]
    _numeric = [False] + [_num(obj.dtypes.iloc[j]) for j in range(obj.shape[1])]
    return {'columns': _cols, 'rows': _rows, 'rowCount': int(len(obj)), 'index': True, 'nullText': 'NaN',
            'kind': _kind, 'dtype': _dtype, 'numeric': _numeric}
def _render(fig):
    import io as _io2, base64 as _b64
    if len(_figures) >= _MAX_FIGURES:
        if len(_figures) == _MAX_FIGURES:
            print('(Only the first %d charts are shown.)' % _MAX_FIGURES)
        _figures.append(fig)
        return
    _buf = _io2.BytesIO()
    fig.savefig(_buf, format='png', dpi=100, bbox_inches='tight')
    _titles = [a.get_title() for a in fig.get_axes() if a.get_title()]
    _alt = ('Chart: ' + '; '.join(_titles)) if _titles else 'Chart drawn by your code'
    sys.stdout.flush()
    sys.stderr.flush()
    _dgh_out.figure(_b64.b64encode(_buf.getvalue()).decode('ascii'), _alt)
    _figures.append(fig)
def _show(*args, **kwargs):
    # Like a script's plt.show(): draws every open figure, then closes them, so the next plot starts fresh.
    if _quiet:
        return
    _plt = sys.modules['matplotlib.pyplot']
    for _n in _plt.get_fignums():
        _render(_plt.figure(_n))
    _plt.close('all')
def display(*objs):
    for _o in objs:
        if _is_frame(_o):
            if not _quiet:
                sys.stdout.flush()
                _dgh_out.table(json.dumps(_table_of(_o)))
        elif _is_array(_o):
            if not _quiet:
                sys.stdout.flush()
                _dgh_out.table(json.dumps(_array_table(_o)))
        elif type(_o).__module__.split('.')[0] == 'matplotlib' and hasattr(_o, 'savefig'):
            if not _quiet:
                _render(_o)
        else:
            print(_o if isinstance(_o, str) else repr(_o))
builtins.display = display
# print(df) or print(array) on its own shows the same table as display(): easier to read than the text layout.
# Anything else (several values, sep=, file=...) prints as usual.
_real_print = getattr(builtins, '_dgh_real_print', builtins.print)
builtins._dgh_real_print = _real_print
def _print(*args, **kwargs):
    if len(args) == 1 and not kwargs and not _quiet and (_is_frame(args[0]) or _is_array(args[0])):
        display(args[0])
    else:
        _real_print(*args, **kwargs)
builtins.print = _print
_plt = sys.modules.get('matplotlib.pyplot')
if _plt is not None:
    _plt.close('all')
    _real_show = getattr(_plt, '_dgh_real_show', _plt.show)
    _plt._dgh_real_show = _real_show
    _plt.show = _show

# input(): there is no keyboard in the browser. With an input.txt file, each call reads its next line
# and shows it after the prompt, as a terminal would.
_no_input_msg = "input() has nothing to read here. Put the lines the user would type in input.txt (one per input() call), or set the value in your code."
def _typed_input(prompt=''):
    if not _typed:
        raise EOFError("input.txt has no more lines: add one line for each input() your program asks for." if _typed is not None else _no_input_msg)
    _line = _typed.pop(0)
    sys.stdout.write(str(prompt) + _line + '\n')
    return _line
_real_input = getattr(builtins, '_dgh_real_input', builtins.input)
builtins._dgh_real_input = _real_input
builtins.input = _typed_input

# asyncio.run() needs to block, which a browser can't do: explain, and point to top-level await.
_real_asyncio_run = getattr(asyncio, '_dgh_real_run', asyncio.run)
asyncio._dgh_real_run = _real_asyncio_run
def _asyncio_run(main, *args, **kwargs):
    if asyncio.iscoroutine(main):
        main.close()
    raise RuntimeError("asyncio.run() can't run in the browser. Write 'await main()' at the top level of your file instead: it does the same thing here.")
asyncio.run = _asyncio_run

_AWAIT = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT

async def _run_code(source, filename, ns):
    # Like exec(), but top-level 'await' works too.
    _r = eval(compile(source, filename, 'exec', flags=_AWAIT), ns)
    if asyncio.iscoroutine(_r):
        await _r

def _is_user_frame(tb):
    name = tb.tb_frame.f_code.co_filename
    return name.startswith(_dir) or name == _p['entry']

def _user_traceback(e):
    # Drop the harness frames so the learner only sees their own code.
    tb = e.__traceback__
    while tb is not None and not _is_user_frame(tb):
        tb = tb.tb_next
    return ''.join(traceback.format_exception(type(e), e, tb))

_ns = {'__name__': '__main__', '__file__': os.path.join(_dir, _p['entry']), '__figures__': _figures}
_error = None
try:
    with open(_ns['__file__']) as _fh:
        await _run_code(_fh.read(), _p['entry'], _ns)
except SystemExit:
    pass
except BaseException as _e:
    _error = _user_traceback(_e).replace(_dir + '/', '')

# Charts the code drew but never showed are shown now, as a notebook would.
if _error is None and 'matplotlib.pyplot' in sys.modules:
    _show()
_quiet = True

# Tests run with the real input() and print() restored, so they can replace input() with their own typed answers.
builtins.input = _real_input
builtins.print = _real_print
_results = []
if _p['check']:
    for _i, _t in enumerate(_p['tests']):
        if _error is not None:
            _results.append({'ok': False, 'message': 'Not run: your code stopped with an error.'})
            continue
        try:
            await _run_code(_t['code'], '<test %d>' % (_i + 1), _ns)
            _results.append({'ok': True, 'message': ''})
        except AssertionError as _e:
            _results.append({'ok': False, 'message': str(_e) or 'Assertion failed'})
        except BaseException as _e:
            _results.append({'ok': False, 'message': '%s: %s' % (type(_e).__name__, _e)})
        finally:
            builtins.input = _real_input
asyncio.run = _real_asyncio_run
if 'matplotlib.pyplot' in sys.modules:
    sys.modules['matplotlib.pyplot'].close('all')
sys.stdout.flush()
sys.stderr.flush()
json.dumps({'tests': _results if _p['check'] else None, 'error': _error})
`;

function pythonWorkerSource(pyodideUrl: string): string {
  return `
import { loadPyodide } from ${JSON.stringify(pyodideUrl)};
let py = null;
const ready = loadPyodide().then(p => {
  py = p;
  py.setStdout({ batched: s => postMessage({ t: 'log', level: 'log', text: s }) });
  py.setStderr({ batched: s => postMessage({ t: 'log', level: 'error', text: s }) });
  py.setStdin({ stdin: () => undefined });
  py.registerJsModule('_dgh_out', {
    table: json => postMessage({ t: 'table', table: JSON.parse(json) }),
    figure: (png, alt) => postMessage({ t: 'figure', png, alt }),
  });
  postMessage({ t: 'ready' });
}).catch(e => postMessage({ t: 'fatal', text: String(e && e.message || e) }));

// Libraries the site serves (py-packages.json) and what they depend on: the only ones a learner may import.
let offered = null;
const warmed = new Set();
function offeredSet(names) {
  if (offered) return offered;
  const lock = py.lockfile.packages;
  offered = new Set();
  const visit = n => { n = n.toLowerCase(); if (offered.has(n) || !lock[n]) return; offered.add(n); (lock[n].depends || []).forEach(visit); };
  names.forEach(visit);
  return offered;
}
// Loads the libraries the code imports, before the run's time limit starts: the first load downloads
// them (then the browser caches them) and the first import of matplotlib or scikit-learn takes seconds.
async function prepare(code, names, labels) {
  let imports;
  try { imports = py.pyodide_py.code.find_imports(code).toJs(); } catch { return {}; } // a syntax error: the run reports it
  const lock = py.lockfile.packages;
  const owner = new Map();
  for (const [name, p] of Object.entries(lock)) for (const i of p.imports || []) owner.set(i, name);
  const tops = [...new Set(imports.map(n => n.split('.')[0]))].filter(t => owner.has(t) && !warmed.has(t));
  if (!tops.length) return {};
  const allowed = offeredSet(names);
  const refused = tops.filter(t => !allowed.has(owner.get(t)));
  if (refused.length) {
    return { error: 'ModuleNotFoundError: ' + refused.map(t => "'" + t + "'").join(', ') + ' is not available here. Libraries you can import: ' + labels + ', plus the Python standard library.' };
  }
  postMessage({ t: 'loading', libs: tops });
  // loadPackage doesn't throw when a file can't be fetched or installed (for example a dev server
  // answering with index.html): it reports through errorCallback. Check what actually installed.
  const failures = [];
  const wanted = [...new Set(tops.map(t => owner.get(t)))];
  await py.loadPackage(wanted, { messageCallback: () => {}, errorCallback: m => failures.push(m) });
  const missing = tops.filter(t => !py.loadedPackages[owner.get(t)]);
  if (missing.length) {
    console.error('[python] could not install ' + missing.map(t => owner.get(t)).join(', ') + '. '
      + 'Running the site locally? Run "npm run pyodide:packages", then restart the dev server.\\n' + failures.join('\\n'));
    return { missing };
  }
  const warm = tops.map(t => t === 'matplotlib'
    ? "import matplotlib\\nmatplotlib.use('Agg')\\nimport matplotlib.pyplot\\nimport warnings\\nwarnings.filterwarnings('ignore', message='The [xy] parameter as float was deprecated')"
    : 'import ' + t).join('\\n');
  await py.runPythonAsync(warm);
  tops.forEach(t => warmed.add(t));
  return {};
}

self.onmessage = async (e) => {
  await ready;
  if (!py) return;
  if (e.data.t === 'prepare') {
    let out;
    try { out = await prepare(e.data.code, e.data.packages, e.data.labels); }
    catch (err) { out = { error: 'A Python library could not be loaded: ' + String(err && err.message || err) + '. Check your connection and run again.' }; }
    postMessage({ t: 'prepared', ...out });
    return;
  }
  const { harness, payload } = e.data;
  const pyPayload = py.toPy(payload);
  try {
    py.globals.set('__dgh_payload', pyPayload);
    const out = await py.runPythonAsync(harness);
    postMessage({ t: 'result', ...JSON.parse(out) });
  } catch (err) {
    if (err && err.pyodide_fatal_error) {
      // Python itself crashed (usually endless recursion inside a comparison or repr). It can't run again,
      // so report it and let the page start a fresh worker for the next run.
      postMessage({ t: 'result', tests: null, fatal: true, error: 'Python crashed while running your code, most often because of recursion that never ends (for example comparing or printing a list that contains itself). Python restarts on your next run.' });
      self.close();
      return;
    }
    postMessage({ t: 'result', tests: null, error: String(err && err.message || err) });
  } finally {
    try { pyPayload.destroy(); py.globals.delete('__dgh_payload'); } catch { /* Python already crashed */ }
  }
};
`;
}

/** One Pyodide worker per page. Starting Python takes a few seconds, so the page warms it up early. */
export class PythonRunner {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private listener: ((m: Msg) => void) | null = null;
  private url: string | null = null;

  /** Start (or reuse) the worker; resolves once Python is loaded. */
  warmUp(): Promise<void> {
    if (this.ready) return this.ready;
    this.url ??= URL.createObjectURL(new Blob([pythonWorkerSource(absoluteUrl(VENDOR.pyodide))], { type: 'text/javascript' }));
    const worker = new Worker(this.url, { type: 'module' });
    this.worker = worker;
    this.ready = new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<Msg>) => {
        if (e.data.t === 'ready') resolve();
        else if (e.data.t === 'fatal') reject(new Error(e.data.text));
        else this.listener?.(e.data);
      };
      worker.onerror = e => { e.preventDefault(); reject(new Error(e.message || 'Python could not start.')); };
    });
    this.ready.catch(() => this.dispose());
    return this.ready;
  }

  async run(
    files: ExerciseFile[],
    tests: ExerciseTest[] | null,
    opts: { timeoutMs?: number; onLog: (l: LogLine) => void },
  ): Promise<RunOutcome> {
    const timeoutMs = opts.timeoutMs ?? 10_000;
    await this.warmUp();
    const started = performance.now();
    const entry = files.find(f => f.name === 'main.py')?.name ?? files[0]?.name ?? 'main.py';
    const code = [...files.filter(f => f.name.endsWith('.py')).map(f => f.content), ...(tests ?? []).map(t => t.code)].join('\n');
    const prepared = await this.prepare(code, opts.onLog);
    if (prepared.error) {
      return {
        tests: tests ? collectResults(tests, new Map(), 'Not run: your code stopped with an error.') : null,
        error: prepared.error, timedOut: false, durationMs: Math.round(performance.now() - started),
      };
    }
    const worker = this.worker!;

    return new Promise<RunOutcome>(resolve => {
      const hard = setTimeout(() => {
        this.listener = null;
        this.dispose(); // the only way to stop running Python; the next run starts a fresh worker
        resolve({
          tests: tests ? collectResults(tests, new Map(), 'Not run: your code was stopped.') : null,
          error: `Your code ran for more than ${timeoutMs / 1000} seconds and was stopped. Check for an infinite loop.`,
          timedOut: true, durationMs: Math.round(performance.now() - started),
        });
      }, timeoutMs);
      this.listener = m => {
        if (m.t === 'log') opts.onLog({ level: m.level, text: m.text });
        else if (m.t === 'table') opts.onLog({ level: 'log', text: '', table: m.table });
        else if (m.t === 'figure') opts.onLog({ level: 'log', text: '', image: `data:image/png;base64,${m.png}`, alt: m.alt });
        else if (m.t === 'result') {
          clearTimeout(hard);
          this.listener = null;
          if (m.fatal) this.dispose(); // the worker closed itself; the next run starts a fresh one
          resolve({
            tests: tests && m.tests ? tests.map((t, i) => ({ name: t.name, ok: !!m.tests![i]?.ok, message: m.tests![i]?.message ?? 'Not run.' })) : null,
            error: m.error, timedOut: false, durationMs: Math.round(performance.now() - started),
          });
        }
      };
      // No nulls in the payload: Pyodide turns JS null into JsNull, not None.
      worker.postMessage({ harness: PY_HARNESS, payload: { files, entry, check: !!tests, tests: (tests ?? []).map(t => ({ code: t.code })) } });
    });
  }

  /**
   * Loads the data libraries the code imports (NumPy, pandas…) before the run's time limit starts.
   * The first load downloads them, so it gets a much longer limit of its own.
   */
  private prepare(code: string, onLog: (l: LogLine) => void): Promise<{ error?: string }> {
    const worker = this.worker!;
    return new Promise(resolve => {
      const hard = setTimeout(() => {
        this.listener = null;
        this.dispose();
        resolve({ error: 'Loading the Python libraries took too long. Check your connection and run again.' });
      }, PY_LOAD_TIMEOUT_MS);
      this.listener = m => {
        if (m.t === 'loading') {
          onLog({ level: 'info', text: `Loading ${m.libs.map(libraryLabel).join(', ')}… the first time takes a few seconds, then your browser keeps a copy.`, transient: true });
        } else if (m.t === 'prepared') {
          clearTimeout(hard);
          this.listener = null;
          // The worker couldn't install a library (its file didn't arrive): say which, without a traceback.
          resolve({ error: m.missing?.length
            ? `${m.missing.map(libraryLabel).join(', ')} couldn't be downloaded. Reload the page and run again.`
            : m.error });
        }
      };
      worker.postMessage({ t: 'prepare', code, packages: PY_PACKAGES.packages, labels: PY_LIBRARY_LIST });
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
  }

  destroy(): void {
    this.dispose();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}

const PY_LOAD_TIMEOUT_MS = 120_000;
const LIBRARY_LABELS: Record<string, string> = {
  numpy: 'NumPy', pandas: 'pandas', matplotlib: 'Matplotlib', sklearn: 'scikit-learn', 'scikit-learn': 'scikit-learn', scipy: 'SciPy',
};
/** How a library is written in messages: import name or package name to its usual spelling. */
export const libraryLabel = (name: string) => LIBRARY_LABELS[name] ?? name;
/** "NumPy, pandas, Matplotlib and scikit-learn" */
export const PY_LIBRARY_LIST = ((names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(''))(
  PY_PACKAGES.packages.map(libraryLabel),
);

// ── PostgreSQL (PGlite) ──────────────────────────────────────────────────────
export const SQL_MAX_ROWS = 200;

function sqlWorkerSource(pgliteUrl: string): string {
  return `
import { PGlite } from ${JSON.stringify(pgliteUrl)};
var __send = function (m) { postMessage(m); };
${SHARED_HELPERS}
const fresh = () => { const db = new PGlite(); return db.waitReady.then(() => db); };
// A fresh database for every run; the next one starts while the learner reads the results.
let next = fresh();
next.then(() => postMessage({ t: 'ready' }), e => postMessage({ t: 'fatal', text: String(e && e.message || e) }));
const DATE = 1082, NUMERIC = 1700;
const pad = n => String(n).padStart(2, '0');
const isoDate = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
function display(v, type) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return type === DATE ? isoDate(v) : v.toISOString().replace('T', ' ').replace(/\\.000Z$/, 'Z');
  if (v instanceof Uint8Array) return '\\\\x' + Array.from(v, b => b.toString(16).padStart(2, '0')).join('');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
// Values for checks: numbers as numbers (count, sum, numeric), dates as 'YYYY-MM-DD'.
function plain(v, type) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') return Number(v);
  if (v instanceof Date) return type === DATE ? isoDate(v) : v.toISOString();
  if (type === NUMERIC && typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))) return Number(v);
  return v;
}
const lineOf = (sql, pos) => pos ? sql.slice(0, Math.min(Number(pos) - 1, sql.length)).split('\\n').length : null;
const errMsg = e => e && e.message ? e.message : String(e);
const toObjects = r => r.rows.map(row => Object.fromEntries(r.fields.map((f, i) => [f.name, plain(row[i], f.dataTypeID)])));

self.onmessage = async (e) => {
  const { setup, setupLabel, sql, tests, check, maxRows } = e.data;
  let db;
  try { db = await next; } catch (err) { postMessage({ t: 'result', tests: null, error: 'PostgreSQL could not start: ' + errMsg(err) }); return; }
  next = fresh();
  next.catch(() => {});
  const out = { t: 'result', statements: [], setupError: null, error: null, tests: null };
  let results = [];
  try {
    if (setup && setup.trim()) {
      try { await db.exec(setup, { rowMode: 'array' }); }
      catch (err) {
        const ln = lineOf(setup, err.position);
        out.setupError = errMsg(err) + (ln ? ' (' + setupLabel + ', line ' + ln + ')' : ' (' + setupLabel + ')');
      }
    }
    if (!out.setupError && sql.trim()) {
      try { results = await db.exec(sql, { rowMode: 'array' }); }
      catch (err) {
        const ln = lineOf(sql, err.position);
        out.error = (ln ? 'Line ' + ln + ': ' : '') + errMsg(err) + (err.hint ? '\\nHint: ' + err.hint : '');
      }
    }
    let prev = 0;
    out.statements = results.map(r => {
      const columns = r.fields.map(f => f.name);
      // PGlite's affectedRows is a running total across the statements of one exec.
      const total = r.affectedRows || 0;
      const affected = Math.max(0, total - prev);
      prev = Math.max(prev, total);
      return {
        columns,
        rows: r.rows.slice(0, maxRows).map(row => row.map((v, i) => display(v, r.fields[i].dataTypeID))),
        rowCount: r.rows.length,
        affectedRows: columns.length ? 0 : affected,
        // int2, int4, int8, oid, float4, float8, numeric, money
        numeric: r.fields.map(f => [21, 23, 20, 26, 700, 701, 1700, 790].includes(f.dataTypeID)),
      };
    });
    if (check) {
      out.tests = [];
      const withRows = results.filter(r => r.fields.length);
      const rows = withRows.length ? toObjects(withRows[withRows.length - 1]) : [];
      const all = results.map(toObjects);
      const query = async q => { const r = await db.query(q, [], { rowMode: 'array' }); return toObjects(r); };
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      for (const t of tests) {
        if (out.setupError || out.error) {
          out.tests.push({ ok: false, message: out.setupError ? 'Not run: the database setup failed.' : 'Not run: your SQL has an error.' });
          continue;
        }
        try {
          const fn = new AsyncFunction('rows', 'results', 'query', 'assert', 'assertEqual', 'tick', t.code);
          await fn(rows, all, query, assert, assertEqual, tick);
          out.tests.push({ ok: true, message: '' });
        } catch (err) {
          out.tests.push({ ok: false, message: errMsg(err) });
        }
      }
    }
  } finally {
    try { await db.close(); } catch (_) {}
  }
  if (out.setupError && !out.error) out.error = 'Database setup failed: ' + out.setupError;
  postMessage(out);
};
`;
}

/** One PostgreSQL worker per page (kept warm, replaced on timeout), like PythonRunner. */
export class SqlRunner {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private listener: ((m: Msg) => void) | null = null;
  private url: string | null = null;

  warmUp(): Promise<void> {
    if (this.ready) return this.ready;
    this.url ??= URL.createObjectURL(new Blob([sqlWorkerSource(absoluteUrl(VENDOR.pglite))], { type: 'text/javascript' }));
    const worker = new Worker(this.url, { type: 'module' });
    this.worker = worker;
    this.ready = new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<Msg>) => {
        if (e.data.t === 'ready') resolve();
        else if (e.data.t === 'fatal') reject(new Error(e.data.text));
        else this.listener?.(e.data);
      };
      worker.onerror = e => { e.preventDefault(); reject(new Error(e.message || 'PostgreSQL could not start.')); };
    });
    this.ready.catch(() => this.dispose());
    return this.ready;
  }

  /** Run `setup` (tables + data), then `sql`; with tests, check the result. */
  async run(
    setup: string,
    setupLabel: string,
    sql: string,
    tests: ExerciseTest[] | null,
    opts: { timeoutMs?: number; onLog: (l: LogLine) => void },
  ): Promise<RunOutcome> {
    const timeoutMs = opts.timeoutMs ?? 10_000;
    await this.warmUp();
    const worker = this.worker!;
    const started = performance.now();
    return new Promise<RunOutcome>(resolve => {
      const hard = setTimeout(() => {
        this.listener = null;
        this.dispose();
        resolve({
          tests: tests ? collectResults(tests, new Map(), 'Not run: your query was stopped.') : null,
          error: `Your SQL ran for more than ${timeoutMs / 1000} seconds and was stopped. Check for a query that never finishes, such as a recursive CTE without an end.`,
          timedOut: true, durationMs: Math.round(performance.now() - started),
          sql: { statements: [], maxRows: SQL_MAX_ROWS },
        });
      }, timeoutMs);
      this.listener = m => {
        if (m.t === 'log') opts.onLog({ level: m.level, text: m.text });
        else if (m.t === 'result') {
          clearTimeout(hard);
          this.listener = null;
          if (m.fatal) this.dispose(); // the worker closed itself; the next run starts a fresh one
          resolve({
            tests: tests ? tests.map((t, i) => ({ name: t.name, ok: !!m.tests?.[i]?.ok, message: m.tests?.[i]?.message ?? 'Not run.' })) : null,
            error: m.error,
            timedOut: false,
            durationMs: Math.round(performance.now() - started),
            sql: { statements: m.statements ?? [], maxRows: SQL_MAX_ROWS },
          });
        }
      };
      worker.postMessage({ setup, setupLabel, sql, check: !!tests, tests: (tests ?? []).map(t => ({ code: t.code })), maxRows: SQL_MAX_ROWS });
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
  }

  destroy(): void {
    this.dispose();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}

// ── HTML / React preview ─────────────────────────────────────────────────────
/**
 * Listens for messages from one preview iframe run. The page renders the iframe
 * with sandbox="allow-scripts ..." (no allow-same-origin) and srcdoc = document;
 * only messages from that iframe's window carrying this run's nonce are accepted.
 */
export class PreviewSession {
  readonly nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
  private got = new Map<number, { ok: boolean; message: string }>();
  private resolveDone!: () => void;
  private done = new Promise<void>(r => (this.resolveDone = r));
  private started = performance.now();
  private handler = (e: MessageEvent) => {
    const m = e.data as Msg & { nonce?: string };
    if (!m || m.nonce !== this.nonce || e.source !== this.frame()) return;
    if (m.t === 'log') this.onLog({ level: m.level, text: String(m.text) });
    else if (m.t === 'test') this.got.set(m.i, { ok: !!m.ok, message: String(m.message ?? '') });
    else if (m.t === 'done') this.resolveDone();
  };

  constructor(private frame: () => Window | null, private onLog: (l: LogLine) => void) {
    window.addEventListener('message', this.handler);
  }

  /** Wait for the page's tests (or just its load) to finish. */
  async wait(tests: ExerciseTest[] | null, timeoutMs = 5000): Promise<RunOutcome> {
    let timedOut = false;
    await Promise.race([this.done, new Promise<void>(r => setTimeout(() => { timedOut = true; r(); }, timeoutMs))]);
    this.close();
    return {
      tests: tests ? collectResults(tests, this.got, 'Not run: the page did not finish loading.') : null,
      error: timedOut && tests?.length ? 'The preview did not finish loading in time.' : null,
      timedOut, durationMs: Math.round(performance.now() - this.started),
    };
  }

  close(): void { window.removeEventListener('message', this.handler); }
}
