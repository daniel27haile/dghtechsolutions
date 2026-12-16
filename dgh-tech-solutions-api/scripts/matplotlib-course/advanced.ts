/** Matplotlib Advanced level, questions 1–10: charts that explain, from smoothing and highlighting to dashboards, Pareto, distributions, fits, waterfalls, accessibility and a full report. */
import { py, question, test } from './build';
import type { MplSpec } from './build';

const q = (s: MplSpec) => question('Advanced', s);

/** Orders used by the capstone tests. */
const ORDERS = py`_pd.DataFrame({
    'date': _pd.to_datetime(['2026-03-02', '2026-03-03', '2026-03-05', '2026-03-09', '2026-03-10', '2026-03-12', '2026-03-16', '2026-03-18']),
    'product': ['Tea', 'Coffee', 'Bread', 'Coffee', 'Cake', 'Tea', 'Juice', 'Coffee'],
    'category': ['Drinks', 'Drinks', 'Food', 'Drinks', 'Food', 'Drinks', 'Drinks', 'Drinks'],
    'amount': [10.0, 25.0, 8.0, 30.0, 12.0, 15.0, 9.0, 20.0],
})`;

export const advanced = [
  q({
    n: 1, title: 'Smooth a noisy series', slug: 'moving-average-chart', topic: 'time series',
    summary: 'Show the raw values faintly and a moving average boldly, so the trend stands out without hiding the data.',
    question: 'Write a function that draws daily values with a moving average on top.',
    details: [
      'Write `plot_smoothed(days, values, window=7)` that draws two lines:',
      'the raw values, thin (`linewidth=1`) and gray `#9aa0a6`, labeled `Daily`',
      'the moving average of the last `window` values, thicker (`linewidth=2.5`), labeled for example `7-day average`. The first `window - 1` days have no full window, so they are missing (NaN)',
      'Show a legend and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import pandas as pd


def plot_smoothed(days, values, window=7):
    fig, ax = plt.subplots(figsize=(9, 4))
    ax.plot(days, values)
    return fig


values = [12, 18, 9, 22, 15, 30, 25, 19, 28, 35, 22, 40, 33, 29, 45]
plot_smoothed(list(range(1, 16)), values)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import pandas as pd


def plot_smoothed(days, values, window=7):
    average = pd.Series(values).rolling(window).mean()
    fig, ax = plt.subplots(figsize=(9, 4))
    ax.plot(days, values, color='#9aa0a6', linewidth=1, label='Daily')
    ax.plot(days, average, linewidth=2.5, label=f'{window}-day average')
    ax.legend()
    return fig


values = [12, 18, 9, 22, 15, 30, 25, 19, 28, 35, 22, 40, 33, 29, 45]
plot_smoothed(list(range(1, 16)), values)
plt.show()`,
    tests: [
      test('Raw line and moving average', py`_has('plot_smoothed')
_a = _ax(_fig(plot_smoothed([1, 2, 3, 4, 5], [2, 4, 6, 8, 10], 3), 'plot_smoothed'))
_eq(len(_a.get_lines()), 2, 'number of lines')
_raw, _avg = _a.get_lines()
_nums(_raw.get_ydata(), [2, 4, 6, 8, 10], 'raw line')
_nums(_avg.get_ydata(), [_np.nan, _np.nan, 4, 6, 8], 'moving average (window 3)')`),
      test('Faint raw line, bold average, legend', py`_a = _ax(_fig(plot_smoothed(list(range(10)), list(range(10)))))
_raw, _avg = _a.get_lines()
_eq(_hex(_raw.get_color()), '#9aa0a6', 'raw line color')
_close(_raw.get_linewidth(), 1, 'raw line width'); _close(_avg.get_linewidth(), 2.5, 'average line width')
_eq(_legend(_a), ['Daily', '7-day average'], 'legend')`),
    ],
    hints: ['`pd.Series(values).rolling(window).mean()` computes the moving average; Matplotlib leaves a gap where it is NaN.', 'Gray for context, color for the message: the reader\'s eye goes to the bold line first.'],
  }),
  q({
    n: 2, title: 'Highlight one line', slug: 'highlight-series', topic: 'storytelling',
    summary: 'Draw every series in gray and one in color, and label it directly instead of using a legend.',
    question: 'Write a function that highlights one country among many on a line chart.',
    details: [
      'The DataFrame has a `year` column and one column per country. Write `highlight(df, focus)`:',
      'every other country: gray `#c0c0c0`, `linewidth=1`',
      'the `focus` country: `#1b5bd9`, `linewidth=2.5`, drawn **after** the gray lines so it is on top',
      'no legend: write the country\'s name with `ax.text` right at its last point, in the same color. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import pandas as pd


def highlight(df, focus):
    fig, ax = plt.subplots()
    df.plot(x='year', ax=ax)
    return fig


df = pd.DataFrame({'year': [2020, 2022, 2024, 2026], 'Ethiopia': [3.1, 4.0, 5.2, 6.1], 'Kenya': [4.5, 4.8, 5.0, 5.3], 'Ghana': [3.8, 4.1, 4.2, 4.6], 'Uganda': [2.9, 3.3, 3.6, 4.0]})
highlight(df, 'Ethiopia')
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import pandas as pd


def highlight(df, focus):
    fig, ax = plt.subplots()
    others = [c for c in df.columns if c not in ('year', focus)]
    for name in others:
        ax.plot(df['year'], df[name], color='#c0c0c0', linewidth=1)
    ax.plot(df['year'], df[focus], color='#1b5bd9', linewidth=2.5)
    ax.text(df['year'].iloc[-1], df[focus].iloc[-1], ' ' + focus, color='#1b5bd9', va='center')
    return fig


df = pd.DataFrame({'year': [2020, 2022, 2024, 2026], 'Ethiopia': [3.1, 4.0, 5.2, 6.1], 'Kenya': [4.5, 4.8, 5.0, 5.3], 'Ghana': [3.8, 4.1, 4.2, 4.6], 'Uganda': [2.9, 3.3, 3.6, 4.0]})
highlight(df, 'Ethiopia')
plt.show()`,
    tests: [
      test('Gray lines, then the focus line in blue', py`_has('highlight')
import pandas as _pd
_d = _pd.DataFrame({'year': [2020, 2024], 'A': [1, 2], 'B': [3, 4], 'C': [5, 6]})
_l = _ax(_fig(highlight(_d, 'B'), 'highlight')).get_lines()
_eq(len(_l), 3, 'number of lines')
_eq([_hex(l.get_color()) for l in _l], ['#c0c0c0', '#c0c0c0', '#1b5bd9'], 'line colors in drawing order (focus last)')
_nums(_l[-1].get_ydata(), [3, 4], 'focus line')
_close(_l[-1].get_linewidth(), 2.5, 'focus line width'); _close(_l[0].get_linewidth(), 1, 'gray line width')`),
      test('A direct label instead of a legend', py`import pandas as _pd
_d = _pd.DataFrame({'year': [2020, 2024], 'A': [1, 2], 'B': [3, 4]})
_a = _ax(_fig(highlight(_d, 'A')))
assert _a.get_legend() is None, 'no legend: label the line directly'
_t = [t for t in _a.texts if t.get_text().strip() == 'A']
assert _t, 'write the focus name with ax.text at its last point'
_nums(_t[0].get_position(), [2024, 2], 'label position (the last point)')
_eq(_hex(_t[0].get_color()), '#1b5bd9', 'label color')`),
    ],
    hints: ['Draw the gray lines first, then the highlighted one, so it sits on top.', '`ax.text(x, y, " Ethiopia", va="center")`: the leading space keeps the text off the line\'s end.'],
  }),
  q({
    n: 3, title: 'Shared labels for a grid', slug: 'figure-labels', topic: 'subplots', minutes: 15,
    summary: 'Label a grid of charts once with suptitle, supxlabel and supylabel, and let constrained layout space it.',
    question: 'Write a function that draws one chart per store in a grid with one title and one pair of axis labels.',
    details: [
      'Write `store_grid(data)` where `data` maps store name → list of 12 monthly sales. Draw a `2 × 3` grid with `layout="constrained"`, `sharex=True`, `sharey=True`, one store per cell (in the dictionary\'s order), titled with the store name',
      'Instead of labeling every chart, label the figure once: `fig.suptitle("Monthly sales by store")`, `fig.supxlabel("Month")`, `fig.supylabel("Sales ($)")`',
      'Remove unused cells. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def store_grid(data):
    fig, axes = plt.subplots(2, 3)
    for ax, (name, sales) in zip(axes.ravel(), data.items()):
        ax.plot(range(1, 13), sales)
        ax.set_title(name)
        ax.set_xlabel('Month')
        ax.set_ylabel('Sales ($)')
    return fig


data = {name: [10 + i * k for i in range(12)] for k, name in enumerate(['Bole', 'Piassa', 'Kazanchis', 'Megenagna', 'CMC'], start=1)}
store_grid(data)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def store_grid(data):
    fig, axes = plt.subplots(2, 3, sharex=True, sharey=True, layout='constrained', figsize=(10, 6))
    cells = axes.ravel()
    for ax, (name, sales) in zip(cells, data.items()):
        ax.plot(range(1, 13), sales)
        ax.set_title(name)
    for ax in cells[len(data):]:
        fig.delaxes(ax)
    fig.suptitle('Monthly sales by store')
    fig.supxlabel('Month')
    fig.supylabel('Sales ($)')
    return fig


data = {name: [10 + i * k for i in range(12)] for k, name in enumerate(['Bole', 'Piassa', 'Kazanchis', 'Megenagna', 'CMC'], start=1)}
store_grid(data)
plt.show()`,
    tests: [
      test('One chart per store, unused cells removed', py`_has('store_grid')
_data = {'A': list(range(12)), 'B': list(range(12, 24)), 'C': [1] * 12, 'D': [2] * 12}
_f = _fig(store_grid(_data), 'store_grid')
_a = _axes(_f, 4)
_eq(sorted(a.get_title() for a in _a), ['A', 'B', 'C', 'D'], 'titles')
assert _a[0].get_shared_y_axes().joined(_a[0], _a[3]), 'share the axes: sharex=True, sharey=True'`),
      test('Labeled once for the whole figure', py`_f = _fig(store_grid({'A': [1] * 12}))
_eq((_f.get_suptitle(), _f.get_supxlabel(), _f.get_supylabel()), ('Monthly sales by store', 'Month', 'Sales ($)'), 'figure title and labels')
assert all(a.get_xlabel() == '' and a.get_ylabel() == '' for a in _axes(_f)), 'remove the per-chart axis labels: the figure labels replace them'
_eq(type(_f.get_layout_engine()).__name__, 'ConstrainedLayoutEngine', 'layout engine (layout="constrained")')`),
    ],
    hints: ['`layout="constrained"` makes room for titles and labels so nothing overlaps.', 'Repeated labels are clutter: with shared axes, one label per figure is enough.'],
  }),
  q({
    n: 4, title: 'A dashboard layout', slug: 'subplot-mosaic', topic: 'subplots', minutes: 15,
    summary: 'Lay out charts of different sizes by name with subplot_mosaic.',
    question: 'Write a function that creates an empty dashboard: one wide chart on top, two below.',
    details: [
      'Write `dashboard_layout()` that returns `(fig, axd)` from `plt.subplot_mosaic` with the layout `[["trend", "trend"], ["top", "share"]]`, `figsize=(10, 7)` and `layout="constrained"`',
      '`trend` spans the whole top row; `top` and `share` split the bottom row',
      'Give each chart a title: `Weekly revenue`, `Top products`, `Revenue by category`',
    ],
    starter: py`import matplotlib.pyplot as plt


def dashboard_layout():
    fig, axes = plt.subplots(2, 2)
    return fig, axes


fig, axd = dashboard_layout()
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def dashboard_layout():
    fig, axd = plt.subplot_mosaic([['trend', 'trend'], ['top', 'share']], figsize=(10, 7), layout='constrained')
    axd['trend'].set_title('Weekly revenue')
    axd['top'].set_title('Top products')
    axd['share'].set_title('Revenue by category')
    return fig, axd


fig, axd = dashboard_layout()
plt.show()`,
    tests: [
      test('Three named charts', py`_has('dashboard_layout')
_r = dashboard_layout()
assert isinstance(_r, tuple) and len(_r) == 2, 'return (fig, axd)'
_f, _d = _r
assert isinstance(_d, dict), 'axd should be the dictionary from plt.subplot_mosaic, got ' + type(_d).__name__
_eq(sorted(_d), ['share', 'top', 'trend'], 'chart names')
_eq({k: a.get_title() for k, a in _d.items()}, {'trend': 'Weekly revenue', 'top': 'Top products', 'share': 'Revenue by category'}, 'titles')`),
      test('trend spans the top row', py`_f, _d = dashboard_layout(); _f.canvas.draw()
_t, _l, _r = (_d[k].get_position() for k in ('trend', 'top', 'share'))
assert _t.y0 > _l.y1 and abs(_l.y0 - _r.y0) < 0.01, 'trend goes on top; top and share side by side below it'
assert _t.width > _l.width + _r.width, 'trend should span the whole width'
_nums(_f.get_size_inches(), [10, 7], 'figure size')`),
    ],
    hints: ['`plt.subplot_mosaic([["trend", "trend"], ["top", "share"]])`: a name repeated across cells makes one bigger chart.', 'The result is a dictionary, so you refer to charts by name: `axd["trend"]`.'],
  }),
  q({
    n: 5, title: 'Pareto chart', slug: 'pareto', topic: 'storytelling',
    summary: 'Sorted bars plus a cumulative percentage line show which few causes make up most of the problem.',
    question: 'Write a function that draws a Pareto chart of support ticket causes.',
    details: [
      'Write `pareto(causes, counts)` that draws the counts as bars, **largest first**',
      'On a second y axis (`ax.twinx()`), draw the cumulative percentage of all tickets as a line with circle markers in `#d62728`: the first point is the share of the biggest cause, the last is 100',
      'The right axis runs from 0 to 105 and shows percent signs: `PercentFormatter(100)`. Return the Figure',
    ],
    example: py`pareto(['Login', 'Billing', 'Bug', 'Other'], [50, 30, 15, 5])
# bars: Login 50, Billing 30, Bug 15, Other 5; line: 50, 80, 95, 100 (%)`,
    starter: py`import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter
import numpy as np


def pareto(causes, counts):
    fig, ax = plt.subplots()
    ax.bar(causes, counts)
    return fig


pareto(['Bug', 'Login', 'Other', 'Billing', 'Shipping'], [15, 50, 5, 30, 12])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter
import numpy as np


def pareto(causes, counts):
    order = np.argsort(counts)[::-1]
    names = [causes[i] for i in order]
    values = np.asarray(counts)[order]
    cumulative = values.cumsum() / values.sum() * 100

    fig, ax = plt.subplots()
    ax.bar(names, values)
    ax2 = ax.twinx()
    ax2.plot(names, cumulative, color='#d62728', marker='o')
    ax2.set_ylim(0, 105)
    ax2.yaxis.set_major_formatter(PercentFormatter(100))
    return fig


pareto(['Bug', 'Login', 'Other', 'Billing', 'Shipping'], [15, 50, 5, 30, 12])
plt.show()`,
    tests: [
      test('Bars sorted largest first', py`_has('pareto')
_f = _fig(pareto(['Bug', 'Login', 'Other', 'Billing'], [15, 50, 5, 30]), 'pareto')
_b = [a for a in _axes(_f) if _bars(a)]
assert _b, 'draw the counts as bars'
_nums([p.get_height() for p in _bars(_b[0])], [50, 30, 15, 5], 'bar heights')
_eq(_ticks(_b[0], 'x'), ['Login', 'Billing', 'Bug', 'Other'], 'causes')`),
      test('Cumulative percentage on a second axis', py`_f = _fig(pareto(['Bug', 'Login', 'Other', 'Billing'], [15, 50, 5, 30]))
_r = [a for a in _axes(_f) if a.get_lines()]
assert len(_axes(_f)) == 2 and _r, 'draw the cumulative line on ax.twinx()'
_l = _r[0].get_lines()[0]
_nums(_l.get_ydata(), [50, 80, 95, 100], 'cumulative %')
_eq(_hex(_l.get_color()), '#d62728', 'line color'); _eq(_l.get_marker(), 'o', 'marker')
_nums(_r[0].get_ylim(), [0, 105], 'right axis limits')
_eq(type(_r[0].yaxis.get_major_formatter()).__name__, 'PercentFormatter', 'right axis formatter')`),
    ],
    hints: ['`np.argsort(counts)[::-1]` gives the positions from largest to smallest.', '`values.cumsum() / values.sum() * 100` is the running share in percent.'],
  }),
  q({
    n: 6, title: 'Histogram with a normal curve', slug: 'hist-normal', topic: 'distributions',
    summary: 'Compare data with a normal distribution: a density histogram with the matching bell curve on top.',
    question: 'Write a function that draws a histogram of measurements and the normal curve with the same mean and spread.',
    details: [
      'Write `hist_with_normal(values)` that draws a histogram with `bins=20`, `density=True` (bar areas add up to 1) and `alpha=0.6`',
      'Compute the mean `mu` and standard deviation `sigma` (`np.std`), and draw the normal curve over 200 points from `min(values)` to `max(values)`: `exp(-(x - mu)² / (2 sigma²)) / (sigma √(2π))`',
      'Label the curve like `Normal (μ=50.2, σ=4.9)` (one decimal), show a legend, and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import numpy as np


def hist_with_normal(values):
    fig, ax = plt.subplots()
    ax.hist(values)
    return fig


rng = np.random.default_rng(1)
hist_with_normal(rng.normal(50, 5, 500))
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import numpy as np


def hist_with_normal(values):
    values = np.asarray(values, dtype=float)
    mu, sigma = values.mean(), values.std()
    x = np.linspace(values.min(), values.max(), 200)
    pdf = np.exp(-(x - mu) ** 2 / (2 * sigma ** 2)) / (sigma * np.sqrt(2 * np.pi))

    fig, ax = plt.subplots()
    ax.hist(values, bins=20, density=True, alpha=0.6)
    ax.plot(x, pdf, label=f'Normal (μ={mu:.1f}, σ={sigma:.1f})')
    ax.legend()
    return fig


rng = np.random.default_rng(1)
hist_with_normal(rng.normal(50, 5, 500))
plt.show()`,
    tests: [
      test('A density histogram of 20 bins', py`_has('hist_with_normal')
_v = _np.random.default_rng(7).normal(10, 2, 300)
_a = _ax(_fig(hist_with_normal(_v), 'hist_with_normal'))
_p = [r for r in _a.patches]
_eq(len(_p), 20, 'number of bins')
_close(round(sum(r.get_height() * r.get_width() for r in _p), 6), 1, 'total bar area (density=True)')
_close(_p[0].get_alpha(), 0.6, 'bar alpha')`),
      test('The matching normal curve', py`_v = _np.random.default_rng(7).normal(10, 2, 300)
_a = _ax(_fig(hist_with_normal(_v)))
assert _a.get_lines(), 'draw the normal curve with ax.plot'
_x, _y = _xy(_a.get_lines()[0])
_eq(len(_x), 200, 'number of curve points')
_close(_x[0], _v.min(), 'curve start'); _close(_x[-1], _v.max(), 'curve end')
_mu, _s = _v.mean(), _v.std()
_nums(_y, _np.exp(-(_x - _mu) ** 2 / (2 * _s ** 2)) / (_s * _np.sqrt(2 * _np.pi)), 'curve heights')
_eq(_legend(_a), ['Normal (μ=%.1f, σ=%.1f)' % (_mu, _s)], 'legend')`),
    ],
    hints: ['With `density=True`, bar heights are densities, on the same scale as the curve.', '`np.linspace(lo, hi, 200)` gives 200 evenly spaced x values for a smooth curve.'],
  }),
  q({
    n: 7, title: 'Scatter with a fitted line', slug: 'regression-line', topic: 'scatter plots',
    summary: 'Fit a straight line with np.polyfit and draw it over the points with its equation in the legend.',
    question: 'Write a function that draws ad spend against sales with a best-fit line.',
    details: [
      'Write `scatter_with_fit(x, y)` that draws the points with `ax.scatter`, labeled `Weeks`',
      'Fit a straight line with `m, b = np.polyfit(x, y, 1)` and draw it from the smallest x to the largest, labeled like `y = 2.00x + 1.50` (two decimals)',
      'Show a legend and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import numpy as np


def scatter_with_fit(x, y):
    fig, ax = plt.subplots()
    ax.scatter(x, y, label='Weeks')
    ax.plot(x, y)
    ax.legend()
    return fig


scatter_with_fit([1, 2, 3, 4, 5, 6], [3.1, 5.4, 7.2, 9.1, 10.8, 13.2])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import numpy as np


def scatter_with_fit(x, y):
    m, b = np.polyfit(x, y, 1)
    ends = np.array([min(x), max(x)])
    fig, ax = plt.subplots()
    ax.scatter(x, y, label='Weeks')
    ax.plot(ends, m * ends + b, label=f'y = {m:.2f}x + {b:.2f}')
    ax.legend()
    return fig


scatter_with_fit([1, 2, 3, 4, 5, 6], [3.1, 5.4, 7.2, 9.1, 10.8, 13.2])
plt.show()`,
    tests: [
      test('The fitted line across the points', py`_has('scatter_with_fit')
_a = _ax(_fig(scatter_with_fit([4, 1, 3, 2], [9, 3, 7, 5]), 'scatter_with_fit'))
assert _a.collections, 'draw the points with ax.scatter'
_l = _a.get_lines()[0]
_x, _y = _xy(_l)
_close(_x.min(), 1, 'line start'); _close(_x.max(), 4, 'line end')
_nums(_y[_np.argsort(_x)][[0, -1]], [3, 9], 'line height at the ends (y = 2x + 1)')`),
      test('Equation in the legend', py`_a = _ax(_fig(scatter_with_fit([1, 2, 3], [2.5, 4.5, 6.5])))
_eq(_legend(_a), ['Weeks', 'y = 2.00x + 0.50'], 'legend')`),
    ],
    hints: ['`np.polyfit(x, y, 1)` returns the slope and intercept of the best straight line.', 'Two points are enough to draw a straight line: the smallest and largest x.'],
  }),
  q({
    n: 8, title: 'Waterfall chart', slug: 'waterfall', topic: 'storytelling',
    summary: 'Show how a total is built from gains and losses with floating bars.',
    question: 'Write a function that draws a profit waterfall from a list of changes.',
    details: [
      'Write `waterfall(labels, changes)`. Each change is a bar that starts where the running total was (`bottom=`) and is `change` tall (negative heights go down)',
      'Gains are green `#188038`, losses red `#d93025`',
      'Finish with a gray `#5f6368` bar labeled `Total`, from 0 to the final total. Return the Figure',
    ],
    example: py`waterfall(['Sales', 'Costs', 'Tax'], [100, -40, -15])
# Sales from 0 to 100, Costs from 100 down to 60, Tax from 60 down to 45, Total from 0 to 45`,
    starter: py`import matplotlib.pyplot as plt
import numpy as np


def waterfall(labels, changes):
    fig, ax = plt.subplots()
    ax.bar(labels, changes)
    return fig


waterfall(['Sales', 'Services', 'Costs', 'Salaries', 'Tax'], [120, 30, -45, -50, -12])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import numpy as np


def waterfall(labels, changes):
    changes = np.asarray(changes, dtype=float)
    starts = np.concatenate([[0], changes.cumsum()[:-1]])
    colors = np.where(changes >= 0, '#188038', '#d93025')
    fig, ax = plt.subplots()
    ax.bar(labels, changes, bottom=starts, color=colors)
    ax.bar(['Total'], [changes.sum()], color='#5f6368')
    return fig


waterfall(['Sales', 'Services', 'Costs', 'Salaries', 'Tax'], [120, 30, -45, -50, -12])
plt.show()`,
    tests: [
      test('Bars float from the running total', py`_has('waterfall')
_a = _ax(_fig(waterfall(['Sales', 'Costs', 'Tax'], [100, -40, -15]), 'waterfall'))
_b = _bars(_a)
_eq(len(_b), 4, 'number of bars (3 changes and a Total)')
_lo = [min(p.get_y(), p.get_y() + p.get_height()) for p in _b]
_hi = [max(p.get_y(), p.get_y() + p.get_height()) for p in _b]
_nums(_lo, [0, 60, 45, 0], 'bottom of each bar'); _nums(_hi, [100, 100, 60, 45], 'top of each bar')
_eq(_ticks(_a, 'x'), ['Sales', 'Costs', 'Tax', 'Total'], 'labels')`),
      test('Green gains, red losses, gray total', py`_b = _bars(_ax(_fig(waterfall(['a', 'b', 'c'], [10, -3, 5]))))
_eq([_hex(p.get_facecolor()) for p in _b], ['#188038', '#d93025', '#188038', '#5f6368'], 'bar colors')`),
    ],
    hints: ['The start of each bar is the running total before it: `np.concatenate([[0], changes.cumsum()[:-1]])`.', '`np.where(changes >= 0, green, red)` picks a color per bar without a loop.'],
  }),
  q({
    n: 9, title: 'An accessible chart', slug: 'accessible-lines', topic: 'style',
    summary: 'Make lines tell apart without color: a color-blind-safe palette plus different markers and dash styles, and readable text.',
    question: 'Write a function that draws several series so everyone can tell them apart, even printed in black and white.',
    details: [
      'Write `accessible_lines(x, series)` where `series` maps a name to a list of values. Draw line `i` with `PALETTE[i]`, `MARKERS[i]` and `STYLES[i]`, labeled with its name',
      'PALETTE is the Okabe–Ito palette, designed for color-blind readers',
      'Make text readable: tick labels size 11 (`ax.tick_params(labelsize=11)`), a title `Weekly signups` at size 14, and a legend. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt

PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7']
MARKERS = ['o', 's', '^', 'D']
STYLES = ['-', '--', ':', '-.']


def accessible_lines(x, series):
    fig, ax = plt.subplots()
    for name, values in series.items():
        ax.plot(x, values, label=name)
    ax.legend()
    return fig


accessible_lines([1, 2, 3, 4], {'Web': [10, 12, 15, 14], 'iOS': [8, 9, 11, 13], 'Android': [12, 11, 13, 16]})
plt.show()`,
    solution: py`import matplotlib.pyplot as plt

PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7']
MARKERS = ['o', 's', '^', 'D']
STYLES = ['-', '--', ':', '-.']


def accessible_lines(x, series):
    fig, ax = plt.subplots()
    for i, (name, values) in enumerate(series.items()):
        ax.plot(x, values, color=PALETTE[i], marker=MARKERS[i], linestyle=STYLES[i], label=name)
    ax.set_title('Weekly signups', fontsize=14)
    ax.tick_params(labelsize=11)
    ax.legend()
    return fig


accessible_lines([1, 2, 3, 4], {'Web': [10, 12, 15, 14], 'iOS': [8, 9, 11, 13], 'Android': [12, 11, 13, 16]})
plt.show()`,
    tests: [
      test('Different color, marker and dash for each line', py`_has('accessible_lines')
_a = _ax(_fig(accessible_lines([1, 2], {'Web': [1, 2], 'iOS': [3, 4], 'Android': [5, 6]}), 'accessible_lines'))
_l = _a.get_lines()
_eq([_hex(l.get_color()) for l in _l], ['#0072b2', '#e69f00', '#009e73'], 'colors')
_eq([l.get_marker() for l in _l], ['o', 's', '^'], 'markers')
_eq([l.get_linestyle() for l in _l], ['-', '--', ':'], 'line styles')
_eq(_legend(_a), ['Web', 'iOS', 'Android'], 'legend')`),
      test('Readable text', py`_a = _ax(_fig(accessible_lines([1, 2], {'Web': [1, 2]})))
_eq(_a.get_title(), 'Weekly signups', 'title')
_close(_a.title.get_fontsize(), 14, 'title size')
_close(_a.get_xticklabels()[0].get_fontsize(), 11, 'tick label size')`),
    ],
    hints: ['`enumerate(series.items())` gives the position `i` with each name and list.', 'About 1 in 12 men has some color blindness: never let color be the only difference.'],
  }),
  q({
    n: 10, title: 'Capstone: a one-page sales report', slug: 'capstone-report', topic: 'dashboards', minutes: 30,
    summary: 'Turn raw orders into a three-chart report: weekly trend, top products and revenue by category.',
    question: 'Write a function that builds a one-page sales report from a table of orders.',
    details: [
      'The DataFrame has one row per order: `date`, `product`, `category` and `amount`. Write `sales_report(orders)` with `plt.subplot_mosaic([["trend", "trend"], ["top", "share"]], figsize=(10, 7), layout="constrained")`:',
      '`trend`: revenue per week as a line with circle markers: `orders.set_index("date")["amount"].resample("W").sum()` (weeks ending on Sunday)',
      '`top`: the 3 products with the most revenue as horizontal bars, **largest on top**, each labeled with its value (`bar_label`)',
      '`share`: revenue per category as vertical bars, largest first',
      'Title the figure `Sales report` with `fig.suptitle`, and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import pandas as pd


def sales_report(orders):
    fig, axd = plt.subplot_mosaic([['trend', 'trend'], ['top', 'share']], figsize=(10, 7), layout='constrained')
    # 1. weekly revenue line on axd['trend']
    # 2. top 3 products, horizontal bars, largest on top, labeled, on axd['top']
    # 3. revenue per category, largest first, on axd['share']
    return fig


orders = pd.DataFrame({
    'date': pd.to_datetime(['2026-03-02', '2026-03-03', '2026-03-05', '2026-03-09', '2026-03-10', '2026-03-12', '2026-03-16', '2026-03-18']),
    'product': ['Tea', 'Coffee', 'Bread', 'Coffee', 'Cake', 'Tea', 'Juice', 'Coffee'],
    'category': ['Drinks', 'Drinks', 'Food', 'Drinks', 'Food', 'Drinks', 'Drinks', 'Drinks'],
    'amount': [10.0, 25.0, 8.0, 30.0, 12.0, 15.0, 9.0, 20.0],
})
sales_report(orders)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import pandas as pd


def sales_report(orders):
    fig, axd = plt.subplot_mosaic([['trend', 'trend'], ['top', 'share']], figsize=(10, 7), layout='constrained')

    weekly = orders.set_index('date')['amount'].resample('W').sum()
    axd['trend'].plot(weekly.index, weekly.values, marker='o')
    axd['trend'].set_title('Weekly revenue')

    top = orders.groupby('product')['amount'].sum().nlargest(3).sort_values()
    bars = axd['top'].barh(top.index, top.values)
    axd['top'].bar_label(bars, fmt='{:,.0f}')
    axd['top'].set_title('Top products')

    share = orders.groupby('category')['amount'].sum().sort_values(ascending=False)
    axd['share'].bar(share.index, share.values)
    axd['share'].set_title('Revenue by category')

    fig.suptitle('Sales report')
    return fig


orders = pd.DataFrame({
    'date': pd.to_datetime(['2026-03-02', '2026-03-03', '2026-03-05', '2026-03-09', '2026-03-10', '2026-03-12', '2026-03-16', '2026-03-18']),
    'product': ['Tea', 'Coffee', 'Bread', 'Coffee', 'Cake', 'Tea', 'Juice', 'Coffee'],
    'category': ['Drinks', 'Drinks', 'Food', 'Drinks', 'Food', 'Drinks', 'Drinks', 'Drinks'],
    'amount': [10.0, 25.0, 8.0, 30.0, 12.0, 15.0, 9.0, 20.0],
})
sales_report(orders)
plt.show()`,
    tests: [
      test('Three charts and a title', py`_has('sales_report')
import pandas as _pd
_f = _fig(sales_report(${ORDERS}), 'sales_report')
_axes(_f, 3)
_eq(_f.get_suptitle(), 'Sales report', 'figure title')`),
      test('Weekly revenue line', py`import pandas as _pd
_f = _fig(sales_report(${ORDERS}))
_t = [a for a in _axes(_f) if a.get_lines()]
assert _t, 'draw the weekly revenue as a line'
_nums(_t[0].get_lines()[0].get_ydata(), [43, 57, 29], 'weekly totals (weeks ending Sun 8, 15 and 22 March)')
_eq(_t[0].get_lines()[0].get_marker(), 'o', 'marker')`),
      test('Top 3 products, largest on top, labeled', py`import pandas as _pd
_f = _fig(sales_report(${ORDERS}))
_h = [a for a in _axes(_f) if 'Coffee' in _ticks(a, 'y')]
assert _h, 'draw the top products with barh'
_b = sorted(_bars(_h[0]), key=lambda p: p.get_y())
_nums([p.get_width() for p in _b], [12, 25, 75], 'bar lengths from bottom to top')
_eq(_ticks(_h[0], 'y')[-1], 'Coffee', 'top bar')
_eq(sorted(t.get_text() for t in _h[0].texts), ['12', '25', '75'], 'bar labels')`),
      test('Revenue by category, largest first', py`import pandas as _pd
_f = _fig(sales_report(${ORDERS}))
_v = [a for a in _axes(_f) if _bars(a) and _ticks(a, 'x') and _ticks(a, 'x')[0] in ('Drinks', 'Food')]
assert _v, 'draw revenue per category as vertical bars'
_eq(_ticks(_v[0], 'x'), ['Drinks', 'Food'], 'categories')
_nums([p.get_height() for p in _bars(_v[0])], [109, 20], 'category totals')`),
    ],
    hints: ['Summarize with pandas first (resample, groupby, nlargest), then draw each summary on its named chart.', '`nlargest(3).sort_values()` gives the top 3 smallest-first, which is what barh needs to put the largest on top.'],
  }),
];
