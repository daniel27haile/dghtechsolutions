/** Matplotlib Medium level, questions 1–15: reusable plot functions, subplot grids, grouped and stacked bars, twin axes, scales, dates, uncertainty, heatmaps, colormaps, box plots and consistent colors. */
import { py, question, test } from './build';
import type { MplSpec } from './build';

const q = (s: MplSpec) => question('Intermediate', s);

export const medium = [
  q({
    n: 1, title: 'A reusable plot function', slug: 'plot-on-ax', topic: 'subplots',
    summary: 'Write plotting functions that draw on an Axes you pass in, and share the y axis between charts.',
    question: 'Write a helper that draws a trend on any Axes, then use it for two charts that share a y axis.',
    details: [
      '`draw_trend(ax, x, y, title)` draws `y` against `x` as a line with circle markers on the given `ax`, sets its title, and returns `ax`. It must not create a new Figure',
      '`compare(x, a, b)` makes two side-by-side charts that **share the y axis** (`sharey=True`), draws `a` on the left titled `Store A` and `b` on the right titled `Store B` with `draw_trend`, and returns the Figure',
      'With a shared y axis, both charts use the same scale, so the bigger store looks bigger',
    ],
    starter: py`import matplotlib.pyplot as plt


def draw_trend(ax, x, y, title):
    fig, ax = plt.subplots()
    ax.plot(x, y)
    return ax


def compare(x, a, b):
    fig, (left, right) = plt.subplots(1, 2)
    draw_trend(left, x, a, 'Store A')
    draw_trend(right, x, b, 'Store B')
    return fig


compare([1, 2, 3, 4], [10, 14, 12, 18], [40, 38, 45, 50])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def draw_trend(ax, x, y, title):
    ax.plot(x, y, marker='o')
    ax.set_title(title)
    return ax


def compare(x, a, b):
    fig, (left, right) = plt.subplots(1, 2, sharey=True, figsize=(10, 4))
    draw_trend(left, x, a, 'Store A')
    draw_trend(right, x, b, 'Store B')
    return fig


compare([1, 2, 3, 4], [10, 14, 12, 18], [40, 38, 45, 50])
plt.show()`,
    tests: [
      test('draw_trend draws on the Axes it is given', py`_has('draw_trend')
_f, _a = _plt.subplots()
_before = len(_plt.get_fignums())
_r = draw_trend(_a, [1, 2, 3], [4, 5, 6], 'T')
assert _r is _a, 'draw_trend should return the ax it was given'
_eq(len(_plt.get_fignums()), _before, 'number of open figures (draw_trend must not create a figure)')
_nums(_a.get_lines()[0].get_ydata(), [4, 5, 6], 'line'); _eq(_a.get_lines()[0].get_marker(), 'o', 'marker'); _eq(_a.get_title(), 'T', 'title')`),
      test('compare shares the y axis', py`_has('compare')
_l, _r = _axes(_fig(compare([1, 2], [10, 14], [40, 38]), 'compare'), 2)
assert _l.get_shared_y_axes().joined(_l, _r), 'the two charts should share the y axis: plt.subplots(1, 2, sharey=True)'
_eq((_l.get_title(), _r.get_title()), ('Store A', 'Store B'), 'titles')
_nums(_r.get_lines()[0].get_ydata(), [40, 38], 'right line')`),
    ],
    hints: ['A function that takes `ax` can draw on any chart: one on its own, or one cell of a grid.', '`plt.subplots(1, 2, sharey=True)` links the y axes of the two charts.'],
  }),
  q({
    n: 2, title: 'Small multiples', slug: 'small-multiples', topic: 'subplots',
    summary: 'One small chart per group in a grid, instead of one crowded chart.',
    question: 'Write a function that draws one chart per region in a 2 × 2 grid.',
    details: [
      'The DataFrame has `region`, `month` and `sales` columns. Write `by_region(df)` that makes a 2 × 2 grid (`plt.subplots(2, 2, sharex=True, sharey=True)`)',
      'Draw each region (in A–Z order) in the next cell, left to right then top to bottom, titled with the region name',
      'If there are fewer than 4 regions, remove the empty cells with `fig.delaxes(ax)`. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import pandas as pd


def by_region(df):
    fig, ax = plt.subplots()
    for region, part in df.groupby('region'):
        ax.plot(part['month'], part['sales'], label=region)
    ax.legend()
    return fig


df = pd.DataFrame({
    'region': ['East'] * 3 + ['North'] * 3 + ['South'] * 3,
    'month': [1, 2, 3] * 3,
    'sales': [5, 7, 6, 10, 12, 15, 8, 6, 9],
})
by_region(df)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import pandas as pd


def by_region(df):
    fig, axes = plt.subplots(2, 2, sharex=True, sharey=True, figsize=(8, 6))
    cells = axes.ravel()
    regions = sorted(df['region'].unique())
    for ax, region in zip(cells, regions):
        part = df[df['region'] == region]
        ax.plot(part['month'], part['sales'])
        ax.set_title(region)
    for ax in cells[len(regions):]:
        fig.delaxes(ax)
    return fig


df = pd.DataFrame({
    'region': ['East'] * 3 + ['North'] * 3 + ['South'] * 3,
    'month': [1, 2, 3] * 3,
    'sales': [5, 7, 6, 10, 12, 15, 8, 6, 9],
})
by_region(df)
plt.show()`,
    tests: [
      test('Three regions: three charts, A to Z', py`_has('by_region')
import pandas as _pd
_d = _pd.DataFrame({'region': ['South'] * 2 + ['East'] * 2 + ['North'] * 2, 'month': [1, 2] * 3, 'sales': [8, 6, 5, 7, 10, 12]})
_a = _axes(_fig(by_region(_d), 'by_region'), 3)
_a = sorted(_a, key=lambda a: (-round(a.get_position().y0, 3), a.get_position().x0))
_eq([a.get_title() for a in _a], ['East', 'North', 'South'], 'titles, left to right then top to bottom')
_nums(_a[2].get_lines()[0].get_ydata(), [8, 6], 'South line')`),
      test('Shared axes', py`import pandas as _pd
_d = _pd.DataFrame({'region': list('abcd'), 'month': [1] * 4, 'sales': [1, 2, 3, 4]})
_a = _axes(_fig(by_region(_d)), 4)
assert _a[0].get_shared_y_axes().joined(_a[0], _a[3]) and _a[0].get_shared_x_axes().joined(_a[0], _a[3]), 'all charts should share x and y: sharex=True, sharey=True'`),
    ],
    hints: ['`axes.ravel()` turns the 2 × 2 array of Axes into a flat list in reading order.', '`zip(cells, regions)` pairs each cell with a region and stops at the shorter one.'],
  }),
  q({
    n: 3, title: 'Grouped bars', slug: 'grouped-bars', topic: 'bar charts',
    summary: 'Place two series of bars side by side for each category by shifting their x positions.',
    question: 'Write a function that compares two years per quarter with grouped bars.',
    details: [
      'Write `grouped(quarters, y2025, y2026)` that draws, for quarter `i`, a 2025 bar centered at `i - 0.2` and a 2026 bar at `i + 0.2`, both `0.4` wide',
      'Label the series `2025` and `2026`, show a legend, and put the quarter names as tick labels at `0, 1, 2…`',
      'No loops: use a NumPy array of positions. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import numpy as np


def grouped(quarters, y2025, y2026):
    fig, ax = plt.subplots()
    ax.bar(quarters, y2025, label='2025')
    ax.bar(quarters, y2026, label='2026')
    ax.legend()
    return fig


grouped(['Q1', 'Q2', 'Q3', 'Q4'], [20, 34, 30, 35], [25, 32, 34, 40])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import numpy as np


def grouped(quarters, y2025, y2026):
    x = np.arange(len(quarters))
    fig, ax = plt.subplots()
    ax.bar(x - 0.2, y2025, width=0.4, label='2025')
    ax.bar(x + 0.2, y2026, width=0.4, label='2026')
    ax.set_xticks(x, quarters)
    ax.legend()
    return fig


grouped(['Q1', 'Q2', 'Q3', 'Q4'], [20, 34, 30, 35], [25, 32, 34, 40])
plt.show()`,
    tests: [
      test('Bars side by side', py`_has('grouped')
_a = _ax(_fig(grouped(['Q1', 'Q2', 'Q3'], [20, 34, 30], [25, 32, 34]), 'grouped'))
_b = _bars(_a)
_eq(len(_b), 6, 'number of bars')
_nums([p.get_x() + p.get_width() / 2 for p in _b], [-0.2, 0.8, 1.8, 0.2, 1.2, 2.2], 'bar centers (2025 bars, then 2026)')
_nums([p.get_width() for p in _b], [0.4] * 6, 'bar widths')
_nums([p.get_height() for p in _b], [20, 34, 30, 25, 32, 34], 'bar heights')`),
      test('Quarter names and legend', py`_a = _ax(_fig(grouped(['Q1', 'Q2'], [1, 2], [3, 4])))
_nums(_a.get_xticks(), [0, 1], 'tick positions'); _eq(_ticks(_a, 'x'), ['Q1', 'Q2'], 'tick labels')
_eq(_legend(_a), ['2025', '2026'], 'legend')`),
      test('No loops', py`_no_loops('grouped')`),
    ],
    hints: ['`x = np.arange(len(quarters))` gives 0, 1, 2…; `x - 0.2` shifts every position at once.', '`ax.set_xticks(x, quarters)` puts the names under the group centers.'],
  }),
  q({
    n: 4, title: 'Stacked bars', slug: 'stacked-bars', topic: 'bar charts',
    summary: 'Stack parts on top of each other with the bottom argument to show a total and its parts.',
    question: 'Write a function that stacks online and in-store sales for each month.',
    details: [
      'Write `stacked(months, online, store)` that draws `online` bars, then `store` bars **on top of them** (`bottom=online`)',
      'Label them `Online` and `In store`, show a legend, and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def stacked(months, online, store):
    fig, ax = plt.subplots()
    ax.bar(months, online, label='Online')
    ax.bar(months, store, label='In store')
    ax.legend()
    return fig


stacked(['Jan', 'Feb', 'Mar'], [30, 45, 50], [70, 60, 65])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def stacked(months, online, store):
    fig, ax = plt.subplots()
    ax.bar(months, online, label='Online')
    ax.bar(months, store, bottom=online, label='In store')
    ax.legend()
    return fig


stacked(['Jan', 'Feb', 'Mar'], [30, 45, 50], [70, 60, 65])
plt.show()`,
    tests: [
      test('In-store bars sit on top of online bars', py`_has('stacked')
_a = _ax(_fig(stacked(['Jan', 'Feb', 'Mar'], [30, 45, 50], [70, 60, 65]), 'stacked'))
_b = _bars(_a)
_eq(len(_b), 6, 'number of bars')
_nums([p.get_y() for p in _b[3:]], [30, 45, 50], 'where the In store bars start')
_nums([p.get_y() + p.get_height() for p in _b[3:]], [100, 105, 115], 'top of each stack (the total)')`),
      test('Legend', py`_eq(_legend(_ax(_fig(stacked(['Jan'], [1], [2])))), ['Online', 'In store'], 'legend')`),
    ],
    hints: ['`bottom=` tells each bar where to start.', 'For a third layer, the bottom is the sum of the first two: `np.add(online, store)`.'],
  }),
  q({
    n: 5, title: 'Two y axes', slug: 'twin-axes', topic: 'axes',
    summary: 'Show two measures with different units on one chart with twinx(), and label both axes.',
    question: 'Write a function that shows revenue as bars and profit margin as a line on a second axis.',
    details: [
      'Write `revenue_and_margin(months, revenue, margin)` that draws `revenue` as bars on `ax`, y label `Revenue ($)`',
      'Make a second y axis on the right with `ax2 = ax.twinx()`, draw `margin` there as a line with circle markers in color `#d62728`, y label `Margin (%)`',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def revenue_and_margin(months, revenue, margin):
    fig, ax = plt.subplots()
    ax.bar(months, revenue)
    ax.plot(months, margin, marker='o')
    return fig


revenue_and_margin(['Jan', 'Feb', 'Mar', 'Apr'], [12000, 15000, 14000, 18000], [18, 22, 15, 25])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def revenue_and_margin(months, revenue, margin):
    fig, ax = plt.subplots()
    ax.bar(months, revenue)
    ax.set_ylabel('Revenue ($)')
    ax2 = ax.twinx()
    ax2.plot(months, margin, marker='o', color='#d62728')
    ax2.set_ylabel('Margin (%)')
    return fig


revenue_and_margin(['Jan', 'Feb', 'Mar', 'Apr'], [12000, 15000, 14000, 18000], [18, 22, 15, 25])
plt.show()`,
    tests: [
      test('Bars on the left axis, line on the right', py`_has('revenue_and_margin')
_f = _fig(revenue_and_margin(['Jan', 'Feb'], [12000, 15000], [18, 22]), 'revenue_and_margin')
_a = _axes(_f, 2)
_left = [a for a in _a if _bars(a)]; _right = [a for a in _a if a.get_lines()]
assert _left and _right and _left[0] is not _right[0], 'draw the bars on ax and the line on ax.twinx()'
assert _left[0].get_shared_x_axes().joined(_left[0], _right[0]), 'the second axis should come from ax.twinx()'
_eq(_left[0].get_ylabel(), 'Revenue ($)', 'left y label'); _eq(_right[0].get_ylabel(), 'Margin (%)', 'right y label')
_l = _right[0].get_lines()[0]
_nums(_l.get_ydata(), [18, 22], 'margin line'); _eq(_hex(_l.get_color()), '#d62728', 'line color'); _eq(_l.get_marker(), 'o', 'marker')`),
    ],
    hints: ['`ax2 = ax.twinx()` makes a new Axes that shares the x axis, with its own y axis on the right.', 'Color the line and its axis label alike, so readers know which axis goes with it.'],
  }),
  q({
    n: 6, title: 'Log scale', slug: 'log-scale', topic: 'axes', minutes: 10,
    summary: 'Use a logarithmic y axis when values grow by multiplying, so early and late values are both readable.',
    question: 'Write a function that shows user growth on a log scale next to the same data on a normal scale.',
    details: [
      'Write `growth(days, users)` with two side-by-side charts: left titled `Linear`, right titled `Log scale`',
      'Both draw `users` against `days`; the right one uses `ax.set_yscale("log")`',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def growth(days, users):
    fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4))
    left.plot(days, users)
    right.plot(days, users)
    return fig


growth(list(range(1, 11)), [10, 20, 40, 80, 160, 320, 640, 1280, 2560, 5120])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def growth(days, users):
    fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4))
    left.plot(days, users)
    left.set_title('Linear')
    right.plot(days, users)
    right.set_yscale('log')
    right.set_title('Log scale')
    return fig


growth(list(range(1, 11)), [10, 20, 40, 80, 160, 320, 640, 1280, 2560, 5120])
plt.show()`,
    tests: [
      test('Linear left, log right', py`_has('growth')
_l, _r = _axes(_fig(growth([1, 2, 3], [10, 100, 1000]), 'growth'), 2)
_eq((_l.get_title(), _r.get_title()), ('Linear', 'Log scale'), 'titles')
_eq((_l.get_yscale(), _r.get_yscale()), ('linear', 'log'), 'y scales')
_nums(_r.get_lines()[0].get_ydata(), [10, 100, 1000], 'right line')`),
    ],
    hints: ['`ax.set_yscale("log")`.', 'On a log scale, equal steps mean "times 10", so steady growth like doubling every day draws a straight line.'],
  }),
  q({
    n: 7, title: 'Dates on the x axis', slug: 'date-axis', topic: 'dates',
    summary: 'Plot a time series with real dates and format the tick labels with a DateFormatter.',
    question: 'Write a function that plots daily sign-ups with month labels like "Jan 2026".',
    details: [
      'Write `plot_signups(df)` for a DataFrame with a `date` column (real dates) and a `signups` column',
      'Draw `signups` against `date` as a line, and format the x tick labels as short month and year: `mdates.DateFormatter("%b %Y")`',
      'Put a major tick at the start of every month: `mdates.MonthLocator()`. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import matplotlib.dates as mdates
import pandas as pd


def plot_signups(df):
    fig, ax = plt.subplots(figsize=(8, 4))
    ax.plot(df['date'], df['signups'])
    return fig


df = pd.DataFrame({'date': pd.date_range('2026-01-01', '2026-04-30'), 'signups': range(120)})
plot_signups(df)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import matplotlib.dates as mdates
import pandas as pd


def plot_signups(df):
    fig, ax = plt.subplots(figsize=(8, 4))
    ax.plot(df['date'], df['signups'])
    ax.xaxis.set_major_locator(mdates.MonthLocator())
    ax.xaxis.set_major_formatter(mdates.DateFormatter('%b %Y'))
    return fig


df = pd.DataFrame({'date': pd.date_range('2026-01-01', '2026-04-30'), 'signups': range(120)})
plot_signups(df)
plt.show()`,
    tests: [
      test('One tick per month, labeled "Jan 2026"', py`_has('plot_signups')
import pandas as _pd
_d = _pd.DataFrame({'date': _pd.date_range('2026-01-01', '2026-03-31'), 'signups': range(90)})
_a = _ax(_fig(plot_signups(_d), 'plot_signups'))
_eq(_ticks(_a, 'x')[:3], ['Jan 2026', 'Feb 2026', 'Mar 2026'], 'first x tick labels')`),
      test('Draws every day', py`import pandas as _pd
_d = _pd.DataFrame({'date': _pd.date_range('2026-05-01', periods=10), 'signups': range(10)})
_eq(len(_ax(_fig(plot_signups(_d))).get_lines()[0].get_ydata()), 10, 'number of points')`),
    ],
    hints: ['A locator decides where the ticks go; a formatter decides what they say.', '`"%b %Y"` means short month name and 4-digit year. `"%d %b"` would give "05 Jan".'],
  }),
  q({
    n: 8, title: 'Error bars', slug: 'error-bars', topic: 'uncertainty',
    summary: 'Show the uncertainty of each average with error bars.',
    question: 'Write a function that plots average delivery times with their spread.',
    details: [
      'Write `plot_delivery(cities, mean, spread)` that draws the means as points with error bars of `±spread` using `ax.errorbar`',
      'Use circle markers, no connecting line (`linestyle="none"`), and small caps on the bars (`capsize=4`)',
      'Label the y axis `Delivery time (min)` and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_delivery(cities, mean, spread):
    fig, ax = plt.subplots()
    ax.plot(cities, mean, 'o')
    return fig


plot_delivery(['Addis Ababa', 'Adama', 'Hawassa'], [32, 25, 28], [6, 3, 5])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_delivery(cities, mean, spread):
    fig, ax = plt.subplots()
    ax.errorbar(cities, mean, yerr=spread, marker='o', linestyle='none', capsize=4)
    ax.set_ylabel('Delivery time (min)')
    return fig


plot_delivery(['Addis Ababa', 'Adama', 'Hawassa'], [32, 25, 28], [6, 3, 5])
plt.show()`,
    tests: [
      test('Points with error bars of ± spread', py`_has('plot_delivery')
from matplotlib.container import ErrorbarContainer as _EC
_a = _ax(_fig(plot_delivery(['A', 'B', 'C'], [32, 25, 28], [6, 3, 5]), 'plot_delivery'))
_c = [c for c in _a.containers if isinstance(c, _EC)]
assert _c, 'draw with ax.errorbar(..., yerr=spread)'
_line, _caps, _bars_ = _c[0].lines
_nums(_line.get_ydata(), [32, 25, 28], 'means')
_seg = _bars_[0].get_segments()
_nums([s[0][1] for s in _seg], [26, 22, 23], 'bottom of each error bar')
_nums([s[1][1] for s in _seg], [38, 28, 33], 'top of each error bar')
_eq(_line.get_linestyle(), 'None', 'line style (no connecting line)')
assert len(_caps) == 2, 'add caps to the error bars: capsize=4'`),
      test('y label', py`_eq(_ax(_fig(plot_delivery(['A'], [1], [0.5]))).get_ylabel(), 'Delivery time (min)', 'y label')`),
    ],
    hints: ['`ax.errorbar(x, y, yerr=spread, marker="o", linestyle="none", capsize=4)`.', 'Say in the caption what the bars mean: a standard deviation, a range or a confidence interval.'],
  }),
  q({
    n: 9, title: 'A shaded range', slug: 'fill-between', topic: 'uncertainty',
    summary: 'Shade the area between a low and a high forecast with fill_between.',
    question: 'Write a function that draws a forecast line with a shaded range around it.',
    details: [
      'Write `plot_forecast(x, mid, low, high)` that draws `mid` as a line labeled `Forecast`',
      'Shade between `low` and `high` with `ax.fill_between`, `alpha=0.2`, labeled `Likely range`',
      'Show a legend and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_forecast(x, mid, low, high):
    fig, ax = plt.subplots()
    ax.plot(x, mid, label='Forecast')
    ax.plot(x, low)
    ax.plot(x, high)
    ax.legend()
    return fig


plot_forecast([1, 2, 3, 4, 5], [100, 110, 120, 130, 140], [95, 100, 105, 110, 115], [105, 120, 135, 150, 165])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_forecast(x, mid, low, high):
    fig, ax = plt.subplots()
    ax.fill_between(x, low, high, alpha=0.2, label='Likely range')
    ax.plot(x, mid, label='Forecast')
    ax.legend()
    return fig


plot_forecast([1, 2, 3, 4, 5], [100, 110, 120, 130, 140], [95, 100, 105, 110, 115], [105, 120, 135, 150, 165])
plt.show()`,
    tests: [
      test('One line and one shaded range', py`_has('plot_forecast')
_a = _ax(_fig(plot_forecast([1, 2, 3], [100, 110, 120], [95, 100, 105], [105, 120, 135]), 'plot_forecast'))
_eq(len(_a.get_lines()), 1, 'number of lines (shade the range instead of drawing low and high as lines)')
_nums(_a.get_lines()[0].get_ydata(), [100, 110, 120], 'forecast line')
_p = [c for c in _a.collections if 'PolyCollection' in type(c).__name__]
assert _p, 'shade the range with ax.fill_between(x, low, high)'
_v = _p[0].get_paths()[0].vertices
_close(_v[:, 1].min(), 95, 'bottom of the shaded range'); _close(_v[:, 1].max(), 135, 'top of the shaded range')
_close(_p[0].get_alpha(), 0.2, 'alpha')`),
      test('Legend', py`_a = _ax(_fig(plot_forecast([1, 2], [1, 2], [0, 1], [2, 3])))
_eq(sorted(_legend(_a)), ['Forecast', 'Likely range'], 'legend entries')`),
    ],
    hints: ['`ax.fill_between(x, low, high, alpha=0.2)` fills the area between two curves.', 'A shaded range shows uncertainty without adding two more lines for the eye to follow.'],
  }),
  q({
    n: 10, title: 'Heatmap with a colorbar', slug: 'heatmap', topic: 'heatmaps',
    summary: 'Show a table of numbers as colors with imshow, label the rows and columns, and add a colorbar.',
    question: 'Write a function that draws website visits by weekday and hour as a heatmap.',
    details: [
      'Write `heatmap(values, rows, cols)` where `values` is a 2-D list: one row per weekday, one column per hour',
      'Draw it with `ax.imshow(values, cmap="Blues")`, put `cols` as x tick labels and `rows` as y tick labels at positions `0, 1, 2…`',
      'Add a colorbar labeled `Visits`: `fig.colorbar(image, ax=ax, label="Visits")`. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def heatmap(values, rows, cols):
    fig, ax = plt.subplots()
    ax.imshow(values)
    return fig


heatmap([[5, 12, 30], [8, 15, 26], [2, 9, 12]], ['Mon', 'Tue', 'Wed'], ['9:00', '12:00', '18:00'])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def heatmap(values, rows, cols):
    fig, ax = plt.subplots()
    image = ax.imshow(values, cmap='Blues')
    ax.set_xticks(range(len(cols)), cols)
    ax.set_yticks(range(len(rows)), rows)
    fig.colorbar(image, ax=ax, label='Visits')
    return fig


heatmap([[5, 12, 30], [8, 15, 26], [2, 9, 12]], ['Mon', 'Tue', 'Wed'], ['9:00', '12:00', '18:00'])
plt.show()`,
    tests: [
      test('The values as a Blues image', py`_has('heatmap')
_a = _ax(_fig(heatmap([[5, 12], [8, 15]], ['Mon', 'Tue'], ['9:00', '12:00']), 'heatmap'))
assert _a.images, 'draw the values with ax.imshow'
_nums(_a.images[0].get_array(), [[5, 12], [8, 15]], 'image values')
_eq(_a.images[0].get_cmap().name, 'Blues', 'colormap')`),
      test('Row and column labels', py`_a = _ax(_fig(heatmap([[1, 2, 3], [4, 5, 6]], ['Mon', 'Tue'], ['9', '12', '18'])))
_eq(_ticks(_a, 'x'), ['9', '12', '18'], 'x tick labels'); _eq(_ticks(_a, 'y'), ['Mon', 'Tue'], 'y tick labels')`),
      test('A colorbar labeled Visits', py`_f = _fig(heatmap([[1, 2], [3, 4]], ['a', 'b'], ['c', 'd']))
_cb = [a for a in _f.axes if hasattr(a, '_colorbar')]
assert _cb, 'add a colorbar: fig.colorbar(image, ax=ax, label="Visits")'
_eq(_cb[0].get_ylabel(), 'Visits', 'colorbar label')`),
    ],
    hints: ['`imshow` returns the image; pass it to `fig.colorbar`.', '`ax.set_xticks(positions, labels)` sets both at once.'],
  }),
  q({
    n: 11, title: 'Values on the bars', slug: 'bar-labels', topic: 'bar charts', minutes: 10,
    summary: 'Write each bar\'s value on it with bar_label, so readers don\'t have to guess from the axis.',
    question: 'Write a function that draws bars with their values written above them.',
    details: [
      'Write `labeled_bars(names, values)` that draws the bars and labels each one with its value, formatted with a thousands separator: `ax.bar_label(bars, fmt="{:,.0f}")`',
      'Then hide the y axis ticks and labels (`ax.set_yticks([])`), because the labels already give the numbers',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def labeled_bars(names, values):
    fig, ax = plt.subplots()
    ax.bar(names, values)
    return fig


labeled_bars(['North', 'South', 'East'], [12500, 9800, 15250])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def labeled_bars(names, values):
    fig, ax = plt.subplots()
    bars = ax.bar(names, values)
    ax.bar_label(bars, fmt='{:,.0f}')
    ax.set_yticks([])
    return fig


labeled_bars(['North', 'South', 'East'], [12500, 9800, 15250])
plt.show()`,
    tests: [
      test('Each bar shows its value', py`_has('labeled_bars')
_a = _ax(_fig(labeled_bars(['N', 'S', 'E'], [12500, 9800, 15250]), 'labeled_bars'))
_eq([t.get_text() for t in _a.texts], ['12,500', '9,800', '15,250'], 'bar labels')`),
      test('No y ticks', py`_eq(list(_ax(_fig(labeled_bars(['a'], [1]))).get_yticks()), [], 'y ticks')`),
    ],
    hints: ['`ax.bar` returns the bars; `ax.bar_label(bars, fmt=...)` writes on them.', '`"{:,.0f}"` is a Python format: a comma every three digits and no decimals.'],
  }),
  q({
    n: 12, title: 'Color by a third value', slug: 'colormap-scatter', topic: 'scatter plots',
    summary: 'Color scatter points by a third number with a colormap and explain the colors with a colorbar.',
    question: 'Write a function that plots houses by size and price, colored by age.',
    details: [
      'Write `plot_houses(size, price, age)` that draws a scatter of `price` against `size`, colored by `age` with the `viridis` colormap (`c=age, cmap="viridis"`)',
      'Add a colorbar labeled `Age (years)`, and label the axes `Size (m²)` and `Price ($)`',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_houses(size, price, age):
    fig, ax = plt.subplots()
    ax.scatter(size, price)
    return fig


plot_houses([60, 80, 120, 150, 95], [90, 120, 210, 260, 130], [30, 12, 5, 2, 20])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_houses(size, price, age):
    fig, ax = plt.subplots()
    points = ax.scatter(size, price, c=age, cmap='viridis')
    fig.colorbar(points, ax=ax, label='Age (years)')
    ax.set_xlabel('Size (m²)')
    ax.set_ylabel('Price ($)')
    return fig


plot_houses([60, 80, 120, 150, 95], [90, 120, 210, 260, 130], [30, 12, 5, 2, 20])
plt.show()`,
    tests: [
      test('Points colored by age with viridis', py`_has('plot_houses')
_a = _ax(_fig(plot_houses([60, 80, 120], [90, 120, 210], [30, 12, 5]), 'plot_houses'))
_s = _a.collections[0]
_nums(_s.get_offsets(), [[60, 90], [80, 120], [120, 210]], 'points')
assert _s.get_array() is not None, 'color the points by age: c=age'
_nums(_s.get_array(), [30, 12, 5], 'color values'); _eq(_s.get_cmap().name, 'viridis', 'colormap')`),
      test('Colorbar and axis labels', py`_f = _fig(plot_houses([1, 2], [3, 4], [5, 6]))
_cb = [a for a in _f.axes if hasattr(a, '_colorbar')]
assert _cb, 'add a colorbar for the ages'
_eq(_cb[0].get_ylabel(), 'Age (years)', 'colorbar label')
_a = _ax(_f); _eq((_a.get_xlabel(), _a.get_ylabel()), ('Size (m²)', 'Price ($)'), 'axis labels')`),
    ],
    hints: ['`ax.scatter(x, y, c=values, cmap="viridis")` returns the points; pass them to `fig.colorbar`.', 'viridis reads well in grayscale and for color-blind readers, unlike a rainbow colormap.'],
  }),
  q({
    n: 13, title: 'Box plots', slug: 'box-plots', topic: 'distributions',
    summary: 'Compare the spread of several groups with box plots: median, quartiles and outliers at a glance.',
    question: 'Write a function that compares delivery times of three couriers with box plots.',
    details: [
      'Write `compare_couriers(times)` where `times` is a dictionary: courier name → list of delivery times',
      'Draw one box per courier, in the dictionary\'s order, with `ax.boxplot(list_of_lists, tick_labels=names)`',
      'Label the y axis `Minutes` and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def compare_couriers(times):
    fig, ax = plt.subplots()
    for name, values in times.items():
        ax.plot(values, label=name)
    ax.legend()
    return fig


compare_couriers({'Fast': [20, 22, 25, 24, 30, 21], 'Cheap': [35, 40, 38, 60, 42, 37], 'Local': [28, 26, 31, 29, 27, 33]})
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def compare_couriers(times):
    fig, ax = plt.subplots()
    ax.boxplot(list(times.values()), tick_labels=list(times.keys()))
    ax.set_ylabel('Minutes')
    return fig


compare_couriers({'Fast': [20, 22, 25, 24, 30, 21], 'Cheap': [35, 40, 38, 60, 42, 37], 'Local': [28, 26, 31, 29, 27, 33]})
plt.show()`,
    tests: [
      test('One box per courier with the right medians', py`_has('compare_couriers')
_a = _ax(_fig(compare_couriers({'Fast': [20, 22, 25, 24, 30], 'Cheap': [35, 40, 38, 60, 42], 'Local': [28, 26, 31, 29, 27]}), 'compare_couriers'))
_eq(_ticks(_a, 'x'), ['Fast', 'Cheap', 'Local'], 'box labels')
_med = [l for l in _a.get_lines() if l.get_color() == 'C1' or _hex(l.get_color()) == '#ff7f0e']
_eq(len(_med), 3, 'number of median lines (one box per courier, drawn with ax.boxplot)')
_nums([l.get_ydata()[0] for l in _med], [24, 40, 28], 'medians')`),
      test('y label', py`_eq(_ax(_fig(compare_couriers({'a': [1, 2, 3]}))).get_ylabel(), 'Minutes', 'y label')`),
    ],
    hints: ['`ax.boxplot(list(times.values()), tick_labels=list(times.keys()))`.', 'The box covers the middle half of the values, the line inside is the median, and points beyond the whiskers are outliers.'],
  }),
  q({
    n: 14, title: 'From raw data to a chart', slug: 'groupby-to-chart', topic: 'pandas',
    summary: 'Summarize raw rows with pandas first, then chart the summary.',
    question: 'Write a function that charts total revenue per month from a list of orders.',
    details: [
      'The DataFrame has one row per order: `date` (real dates) and `amount`',
      'Write `monthly_revenue_chart(orders)` that adds up `amount` per calendar month (label each month like `2026-01`), oldest first, and draws the totals as bars',
      'Title: `Revenue per month`. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import pandas as pd


def monthly_revenue_chart(orders):
    fig, ax = plt.subplots()
    ax.bar(orders['date'], orders['amount'])
    return fig


orders = pd.DataFrame({
    'date': pd.to_datetime(['2026-01-05', '2026-01-20', '2026-02-03', '2026-03-15', '2026-03-28']),
    'amount': [120.0, 80.0, 150.0, 60.0, 90.0],
})
monthly_revenue_chart(orders)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import pandas as pd


def monthly_revenue_chart(orders):
    month = orders['date'].dt.strftime('%Y-%m')
    totals = orders.groupby(month)['amount'].sum().sort_index()
    fig, ax = plt.subplots()
    ax.bar(totals.index, totals.values)
    ax.set_title('Revenue per month')
    return fig


orders = pd.DataFrame({
    'date': pd.to_datetime(['2026-01-05', '2026-01-20', '2026-02-03', '2026-03-15', '2026-03-28']),
    'amount': [120.0, 80.0, 150.0, 60.0, 90.0],
})
monthly_revenue_chart(orders)
plt.show()`,
    tests: [
      test('One bar per month with the total', py`_has('monthly_revenue_chart')
import pandas as _pd
_o = _pd.DataFrame({'date': _pd.to_datetime(['2026-03-15', '2026-01-05', '2026-01-20', '2026-02-03', '2026-03-28']), 'amount': [60.0, 120.0, 80.0, 150.0, 90.0]})
_a = _ax(_fig(monthly_revenue_chart(_o), 'monthly_revenue_chart'))
_eq(_ticks(_a, 'x'), ['2026-01', '2026-02', '2026-03'], 'month labels')
_nums([p.get_height() for p in _bars(_a)], [200, 150, 150], 'monthly totals')
_eq(_a.get_title(), 'Revenue per month', 'title')`),
    ],
    hints: ['`orders["date"].dt.strftime("%Y-%m")` gives a month label per row; group by it.', 'Charts are easier when you summarize first: plot 3 totals, not 5 orders.'],
  }),
  q({
    n: 15, title: 'The same color for the same thing', slug: 'consistent-colors', topic: 'style',
    summary: 'Give each category a fixed color, so it looks the same on every chart of a report.',
    question: 'Write a function that colors bars by category from a fixed palette.',
    details: [
      '`COLORS` maps each category to a color. Write `category_bars(names, values, categories)` that draws one bar per name, colored with `COLORS[category]` for its category',
      'Add a legend with one entry per category, in the order of `COLORS`: make one empty `ax.bar([], [], color=…, label=…)` per category, or use `matplotlib.patches.Patch`',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt

COLORS = {'Drinks': '#1b5bd9', 'Food': '#e8710a', 'Home': '#188038'}


def category_bars(names, values, categories):
    fig, ax = plt.subplots()
    ax.bar(names, values)
    return fig


category_bars(['Tea', 'Bread', 'Lamp', 'Coffee'], [30, 45, 12, 50], ['Drinks', 'Food', 'Home', 'Drinks'])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
from matplotlib.patches import Patch

COLORS = {'Drinks': '#1b5bd9', 'Food': '#e8710a', 'Home': '#188038'}


def category_bars(names, values, categories):
    fig, ax = plt.subplots()
    ax.bar(names, values, color=[COLORS[c] for c in categories])
    ax.legend(handles=[Patch(color=color, label=name) for name, color in COLORS.items()])
    return fig


category_bars(['Tea', 'Bread', 'Lamp', 'Coffee'], [30, 45, 12, 50], ['Drinks', 'Food', 'Home', 'Drinks'])
plt.show()`,
    tests: [
      test('Bars take their category color', py`_has('category_bars')
_a = _ax(_fig(category_bars(['Tea', 'Bread', 'Lamp', 'Coffee'], [30, 45, 12, 50], ['Drinks', 'Food', 'Home', 'Drinks']), 'category_bars'))
_b = [p for p in _bars(_a) if p.get_height() > 0]
_eq([_hex(p.get_facecolor()) for p in _b], ['#1b5bd9', '#e8710a', '#188038', '#1b5bd9'], 'bar colors')`),
      test('One legend entry per category', py`_a = _ax(_fig(category_bars(['Tea'], [30], ['Drinks'])))
_eq(_legend(_a), ['Drinks', 'Food', 'Home'], 'legend')`),
    ],
    hints: ['`ax.bar(names, values, color=[...])` accepts one color per bar.', 'A legend can be built from `Patch(color=..., label=...)` handles, independent of what was drawn.'],
  }),
];
