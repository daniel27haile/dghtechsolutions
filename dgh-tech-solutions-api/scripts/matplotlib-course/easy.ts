/** Matplotlib Easy level, questions 1–15: figures and axes, line, bar, scatter and histogram charts, labels, legends, limits, saving and a clean style. */
import { py, question, test } from './build';
import type { MplSpec } from './build';

const q = (s: MplSpec) => question('Beginner', s);

export const easy = [
  q({
    n: 1, title: 'Your first line chart', slug: 'first-line-chart', topic: 'line charts', minutes: 5,
    summary: 'Create a Figure and an Axes, draw a line, and return the Figure.',
    question: 'Write a function that draws daily step counts as a line chart.',
    details: [
      'Write `plot_steps(steps)` that draws one line: day numbers `1, 2, 3…` on the x axis and `steps` on the y axis',
      'Start with `fig, ax = plt.subplots()`, draw with `ax.plot(x, y)`, and **return `fig`**',
      'main.py already calls `plt.show()`, which draws the chart under your code',
    ],
    example: py`fig = plot_steps([4200, 6100, 5300])   # days 1, 2, 3
plt.show()`,
    starter: py`import matplotlib.pyplot as plt


def plot_steps(steps):
    fig, ax = plt.subplots()
    # Draw the steps against the day numbers 1, 2, 3...
    return fig


plot_steps([4200, 6100, 5300, 8000, 7200])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_steps(steps):
    fig, ax = plt.subplots()
    days = range(1, len(steps) + 1)
    ax.plot(days, steps)
    return fig


plot_steps([4200, 6100, 5300, 8000, 7200])
plt.show()`,
    tests: [
      test('Returns a Figure with one chart', py`_has('plot_steps')
_ax(_fig(plot_steps([1, 2, 3]), 'plot_steps'))`),
      test('Draws one line of the steps against days 1, 2, 3…', py`_a = _ax(_fig(plot_steps([4200, 6100, 5300, 8000])))
_eq(len(_a.get_lines()), 1, 'number of lines')
_x, _y = _xy(_a.get_lines()[0])
_nums(_x, [1, 2, 3, 4], 'x values (days)')
_nums(_y, [4200, 6100, 5300, 8000], 'y values (steps)')`),
    ],
    hints: ['`range(1, len(steps) + 1)` gives the day numbers.', '`ax.plot(x, y)` draws a line through the points.'],
  }),
  q({
    n: 2, title: 'Title and axis labels', slug: 'title-and-labels', topic: 'labels', minutes: 5,
    summary: 'Every chart needs a title and labeled axes, with units, so a reader knows what it shows.',
    question: 'Write a function that draws temperatures with a title and axis labels.',
    details: [
      'Write `plot_temps(days, temps)` that draws `temps` against `days` as a line',
      'Title: `Daily temperature`; x label: `Day`; y label: `Temperature (°C)`',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_temps(days, temps):
    fig, ax = plt.subplots()
    ax.plot(days, temps)
    return fig


plot_temps(['Mon', 'Tue', 'Wed', 'Thu'], [21, 24, 19, 22])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_temps(days, temps):
    fig, ax = plt.subplots()
    ax.plot(days, temps)
    ax.set_title('Daily temperature')
    ax.set_xlabel('Day')
    ax.set_ylabel('Temperature (°C)')
    return fig


plot_temps(['Mon', 'Tue', 'Wed', 'Thu'], [21, 24, 19, 22])
plt.show()`,
    tests: [
      test('Title and labels', py`_has('plot_temps')
_a = _ax(_fig(plot_temps(['Mon', 'Tue'], [21, 24]), 'plot_temps'))
_eq(_a.get_title(), 'Daily temperature', 'title')
_eq(_a.get_xlabel(), 'Day', 'x label')
_eq(_a.get_ylabel(), 'Temperature (°C)', 'y label')`),
      test('Still draws the temperatures', py`_a = _ax(_fig(plot_temps(['Mon', 'Tue', 'Wed'], [21, 24, 19])))
_nums(_a.get_lines()[0].get_ydata(), [21, 24, 19], 'temperatures')
_eq(_ticks(_a, 'x'), ['Mon', 'Tue', 'Wed'], 'x tick labels')`),
    ],
    hints: ['`ax.set_title(...)`, `ax.set_xlabel(...)` and `ax.set_ylabel(...)`.', 'Text labels on the x axis (like "Mon") work directly: Matplotlib treats them as categories.'],
  }),
  q({
    n: 3, title: 'Line style and markers', slug: 'line-style', topic: 'line charts', minutes: 8,
    summary: 'Change a line\'s color, dash style, width and point markers.',
    question: 'Write a function that draws a dashed red line with a circle on every point.',
    details: [
      'Write `plot_styled(x, y)` that draws one line with:',
      'color `#d62728`, a dashed line (`linestyle="--"`), width `2`, and a circle marker on every point (`marker="o"`)',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_styled(x, y):
    fig, ax = plt.subplots()
    ax.plot(x, y)
    return fig


plot_styled([1, 2, 3, 4], [3, 1, 4, 2])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_styled(x, y):
    fig, ax = plt.subplots()
    ax.plot(x, y, color='#d62728', linestyle='--', linewidth=2, marker='o')
    return fig


plot_styled([1, 2, 3, 4], [3, 1, 4, 2])
plt.show()`,
    tests: [
      test('Dashed red line, width 2, circle markers', py`_has('plot_styled')
_l = _ax(_fig(plot_styled([1, 2, 3], [3, 1, 4]), 'plot_styled')).get_lines()[0]
_eq(_hex(_l.get_color()), '#d62728', 'line color')
_eq(_l.get_linestyle(), '--', 'line style')
_close(_l.get_linewidth(), 2, 'line width')
_eq(_l.get_marker(), 'o', 'marker')`),
      test('Draws the given points', py`_l = _ax(_fig(plot_styled([1, 2, 3], [3, 1, 4]))).get_lines()[0]
_nums(_l.get_ydata(), [3, 1, 4], 'y values')`),
    ],
    hints: ['`ax.plot(x, y, color=..., linestyle="--", linewidth=2, marker="o")`.', 'Short form: `ax.plot(x, y, "o--", color=...)`, but the named arguments are easier to read.'],
  }),
  q({
    n: 4, title: 'Two lines and a legend', slug: 'two-lines-legend', topic: 'legends',
    summary: 'Draw two series on the same chart and name them in a legend.',
    question: 'Write a function that compares this year\'s monthly sales with last year\'s.',
    details: [
      'Write `compare_years(months, this_year, last_year)` that draws two lines on one chart, `this_year` first',
      'Give them the labels `This year` and `Last year`, and show a legend (`ax.legend()`)',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def compare_years(months, this_year, last_year):
    fig, ax = plt.subplots()
    ax.plot(months, this_year)
    return fig


compare_years(['Jan', 'Feb', 'Mar'], [120, 135, 150], [100, 110, 140])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def compare_years(months, this_year, last_year):
    fig, ax = plt.subplots()
    ax.plot(months, this_year, label='This year')
    ax.plot(months, last_year, label='Last year')
    ax.legend()
    return fig


compare_years(['Jan', 'Feb', 'Mar'], [120, 135, 150], [100, 110, 140])
plt.show()`,
    tests: [
      test('Two lines in order', py`_has('compare_years')
_a = _ax(_fig(compare_years(['Jan', 'Feb'], [120, 135], [100, 110]), 'compare_years'))
_eq(len(_a.get_lines()), 2, 'number of lines')
_nums(_a.get_lines()[0].get_ydata(), [120, 135], 'first line (this year)')
_nums(_a.get_lines()[1].get_ydata(), [100, 110], 'second line (last year)')`),
      test('Legend names both lines', py`_a = _ax(_fig(compare_years(['Jan', 'Feb'], [120, 135], [100, 110])))
_eq(_legend(_a), ['This year', 'Last year'], 'legend')`),
    ],
    hints: ['Give each `ax.plot` a `label="..."`.', '`ax.legend()` collects the labels into a legend.'],
  }),
  q({
    n: 5, title: 'Bar chart', slug: 'bar-chart', topic: 'bar charts', minutes: 8,
    summary: 'Compare amounts across categories with a bar chart.',
    question: 'Write a function that draws total sales per product as vertical bars.',
    details: [
      'Write `plot_sales(products, totals)` that draws one bar per product with `ax.bar`',
      'The product names are the x tick labels, in the order given',
      'Label the y axis `Sales ($)` and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_sales(products, totals):
    fig, ax = plt.subplots()
    ax.plot(products, totals)
    return fig


plot_sales(['Coffee', 'Tea', 'Juice'], [340, 210, 125])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_sales(products, totals):
    fig, ax = plt.subplots()
    ax.bar(products, totals)
    ax.set_ylabel('Sales ($)')
    return fig


plot_sales(['Coffee', 'Tea', 'Juice'], [340, 210, 125])
plt.show()`,
    tests: [
      test('One bar per product', py`_has('plot_sales')
_a = _ax(_fig(plot_sales(['Coffee', 'Tea', 'Juice'], [340, 210, 125]), 'plot_sales'))
_b = _bars(_a)
_eq(len(_b), 3, 'number of bars (use ax.bar)')
_nums([p.get_height() for p in _b], [340, 210, 125], 'bar heights')`),
      test('Product names and y label', py`_a = _ax(_fig(plot_sales(['Coffee', 'Tea'], [340, 210])))
_eq(_ticks(_a, 'x'), ['Coffee', 'Tea'], 'x tick labels')
_eq(_a.get_ylabel(), 'Sales ($)', 'y label')`),
    ],
    hints: ['`ax.bar(names, values)` draws one bar per name.', 'Bars start at zero, so their heights can be compared fairly. That is why bar charts should not cut the y axis.'],
  }),
  q({
    n: 6, title: 'Sorted horizontal bars', slug: 'sorted-barh', topic: 'bar charts',
    summary: 'Use horizontal bars for long names, sorted so the biggest is on top.',
    question: 'Write a function that ranks countries by visitors in a horizontal bar chart.',
    details: [
      'Write `plot_ranking(names, values)` that draws horizontal bars with `ax.barh`',
      'Sort by value so the **largest bar is at the top**. `barh` draws the first bar at the bottom, so sort from smallest to largest',
      'Don\'t change the lists you were given. Return the Figure',
    ],
    example: py`plot_ranking(['Kenya', 'Ethiopia', 'Rwanda'], [2.1, 3.4, 1.2])
# top to bottom: Ethiopia, Kenya, Rwanda`,
    starter: py`import matplotlib.pyplot as plt


def plot_ranking(names, values):
    fig, ax = plt.subplots()
    ax.barh(names, values)
    return fig


plot_ranking(['Kenya', 'Ethiopia', 'Rwanda', 'Tanzania'], [2.1, 3.4, 1.2, 1.8])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_ranking(names, values):
    pairs = sorted(zip(values, names))
    fig, ax = plt.subplots()
    ax.barh([name for _, name in pairs], [value for value, _ in pairs])
    return fig


plot_ranking(['Kenya', 'Ethiopia', 'Rwanda', 'Tanzania'], [2.1, 3.4, 1.2, 1.8])
plt.show()`,
    tests: [
      test('Largest at the top', py`_has('plot_ranking')
_a = _ax(_fig(plot_ranking(['Kenya', 'Ethiopia', 'Rwanda', 'Tanzania'], [2.1, 3.4, 1.2, 1.8]), 'plot_ranking'))
_b = sorted(_bars(_a), key=lambda p: p.get_y())
_eq(len(_b), 4, 'number of bars (use ax.barh)')
_nums([p.get_width() for p in _b], [1.2, 1.8, 2.1, 3.4], 'bar lengths from bottom to top')
_eq(_ticks(_a, 'y'), ['Rwanda', 'Tanzania', 'Kenya', 'Ethiopia'], 'names from bottom to top')`),
      test('Leaves the lists unchanged', py`_n, _v = ['b', 'a'], [2, 1]
plot_ranking(_n, _v)
_eq((_n, _v), (['b', 'a'], [2, 1]), 'the lists after the call')`),
    ],
    hints: ['`sorted(zip(values, names))` sorts the pairs by value.', 'Horizontal bars leave room for long names that would overlap under vertical bars.'],
  }),
  q({
    n: 7, title: 'Scatter plot', slug: 'scatter', topic: 'scatter plots', minutes: 8,
    summary: 'Show the relationship between two measurements with a scatter plot.',
    question: 'Write a function that plots study hours against exam scores.',
    details: [
      'Write `plot_study(hours, scores)` that draws one point per student with `ax.scatter`',
      'Make the points partly see-through, `alpha=0.6`, so overlapping points show up darker',
      'Label the axes `Hours studied` and `Score`, and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_study(hours, scores):
    fig, ax = plt.subplots()
    ax.plot(hours, scores)
    return fig


plot_study([1, 2, 2, 3, 5, 6], [52, 58, 61, 66, 80, 85])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_study(hours, scores):
    fig, ax = plt.subplots()
    ax.scatter(hours, scores, alpha=0.6)
    ax.set_xlabel('Hours studied')
    ax.set_ylabel('Score')
    return fig


plot_study([1, 2, 2, 3, 5, 6], [52, 58, 61, 66, 80, 85])
plt.show()`,
    tests: [
      test('One point per student', py`_has('plot_study')
_a = _ax(_fig(plot_study([1, 2, 5], [52, 58, 80]), 'plot_study'))
assert _a.collections, 'draw the points with ax.scatter'
_nums(_a.collections[0].get_offsets(), [[1, 52], [2, 58], [5, 80]], 'points (hours, score)')`),
      test('See-through points and labels', py`_a = _ax(_fig(plot_study([1, 2], [52, 58])))
_close(_a.collections[0].get_alpha(), 0.6, 'alpha')
_eq((_a.get_xlabel(), _a.get_ylabel()), ('Hours studied', 'Score'), 'axis labels')`),
    ],
    hints: ['`ax.scatter(x, y, alpha=0.6)` draws separate points, with no line joining them.', 'Use a line for things that follow each other in order (time); use a scatter when each point is a separate case.'],
  }),
  q({
    n: 8, title: 'Histogram', slug: 'histogram', topic: 'histograms',
    summary: 'Show how values are spread out by counting them in bins.',
    question: 'Write a function that draws a histogram of exam scores in bins of 10.',
    details: [
      'Write `plot_scores(scores)` that draws a histogram with `ax.hist`',
      'Use the bins 0–10, 10–20, … 90–100: `bins=range(0, 101, 10)`',
      'Give the bars a white edge (`edgecolor="white"`) so neighboring bars are easy to tell apart, and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_scores(scores):
    fig, ax = plt.subplots()
    ax.hist(scores)
    return fig


plot_scores([45, 52, 58, 61, 63, 67, 71, 72, 75, 78, 81, 88, 92, 95])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_scores(scores):
    fig, ax = plt.subplots()
    ax.hist(scores, bins=range(0, 101, 10), edgecolor='white')
    return fig


plot_scores([45, 52, 58, 61, 63, 67, 71, 72, 75, 78, 81, 88, 92, 95])
plt.show()`,
    tests: [
      test('Ten bins of 10 with the right counts', py`_has('plot_scores')
_a = _ax(_fig(plot_scores([45, 52, 58, 61, 63, 67, 71, 72, 75, 100, 5]), 'plot_scores'))
_p = sorted(_a.patches, key=lambda r: r.get_x())
_eq(len(_p), 10, 'number of bins')
_nums([r.get_x() for r in _p], range(0, 100, 10), 'bin starts')
_nums([r.get_height() for r in _p], [1, 0, 0, 0, 1, 2, 3, 3, 0, 1], 'counts per bin')`),
      test('White edges', py`_a = _ax(_fig(plot_scores([10, 20, 30])))
_eq(_hex(_a.patches[0].get_edgecolor()), '#ffffff', 'bar edge color')`),
    ],
    hints: ['`ax.hist(values, bins=range(0, 101, 10))` counts the values in each range.', 'The last bin includes its right edge, so a score of 100 lands in 90–100.'],
  }),
  q({
    n: 9, title: 'Axis limits and ticks', slug: 'limits-and-ticks', topic: 'axes', minutes: 8,
    summary: 'Set the range of each axis and choose which ticks to show.',
    question: 'Write a function that draws a progress chart on a fixed 0–100 scale.',
    details: [
      'Write `plot_progress(weeks, percent)` that draws `percent` against `weeks` as a line',
      'The y axis runs from `0` to `100` with ticks every 25 (`0, 25, 50, 75, 100`)',
      'The x axis shows a tick for every week given. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_progress(weeks, percent):
    fig, ax = plt.subplots()
    ax.plot(weeks, percent)
    return fig


plot_progress([1, 2, 3, 4, 5, 6], [10, 22, 35, 41, 58, 63])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_progress(weeks, percent):
    fig, ax = plt.subplots()
    ax.plot(weeks, percent)
    ax.set_ylim(0, 100)
    ax.set_yticks([0, 25, 50, 75, 100])
    ax.set_xticks(weeks)
    return fig


plot_progress([1, 2, 3, 4, 5, 6], [10, 22, 35, 41, 58, 63])
plt.show()`,
    tests: [
      test('y axis from 0 to 100, every 25', py`_has('plot_progress')
_a = _ax(_fig(plot_progress([1, 2, 3], [10, 22, 35]), 'plot_progress'))
_nums(_a.get_ylim(), [0, 100], 'y limits')
_nums(_a.get_yticks(), [0, 25, 50, 75, 100], 'y ticks')`),
      test('A tick for every week', py`_a = _ax(_fig(plot_progress([1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7])))
_nums(_a.get_xticks(), [1, 2, 3, 4, 5, 6, 7], 'x ticks')`),
    ],
    hints: ['`ax.set_ylim(0, 100)` fixes the range; `ax.set_yticks([...])` chooses the ticks.', 'A fixed scale makes charts comparable: 60% looks the same on every one.'],
  }),
  q({
    n: 10, title: 'Save a chart to a file', slug: 'save-figure', topic: 'saving', minutes: 8,
    summary: 'Save a Figure as a PNG at a set size and resolution, ready for a report.',
    question: 'Write a function that saves a chart as a sharp PNG for a report.',
    details: [
      'Write `save_chart(fig, path)` that saves `fig` to `path` with `dpi=150` and `bbox_inches="tight"` (which trims empty margins)',
      'Write `make_chart()` that returns a 6 × 4 inch Figure (`figsize=(6, 4)`) with any line chart on it',
      'In the browser the file is saved in a temporary folder; the tests open it to check it',
    ],
    starter: py`import matplotlib.pyplot as plt


def make_chart():
    fig, ax = plt.subplots()
    ax.plot([1, 2, 3], [2, 4, 3])
    return fig


def save_chart(fig, path):
    pass


save_chart(make_chart(), 'chart.png')`,
    solution: py`import matplotlib.pyplot as plt


def make_chart():
    fig, ax = plt.subplots(figsize=(6, 4))
    ax.plot([1, 2, 3], [2, 4, 3])
    return fig


def save_chart(fig, path):
    fig.savefig(path, dpi=150, bbox_inches='tight')


save_chart(make_chart(), 'chart.png')`,
    tests: [
      test('make_chart is 6 × 4 inches', py`_has('make_chart')
_nums(_fig(make_chart(), 'make_chart').get_size_inches(), [6, 4], 'figure size (inches)')`),
      test('save_chart writes a 150 dpi PNG', py`_has('save_chart')
import os as _os, struct as _st
_f, _a = _plt.subplots(figsize=(6, 4))
_a.plot([1, 2, 3], [2, 4, 3])
save_chart(_f, '_t_chart.png')
assert _os.path.exists('_t_chart.png'), 'save_chart did not create the file'
with open('_t_chart.png', 'rb') as _h:
    _d = _h.read(24)
assert _d[:8] == b'\x89PNG\r\n\x1a\n', 'the file is not a PNG'
_w, _hh = _st.unpack('>II', _d[16:24])
assert 750 <= _w <= 900 and 480 <= _hh <= 600, 'a 6 × 4 inch figure at 150 dpi with tight margins is about 850 × 550 pixels; got ' + str(_w) + ' × ' + str(_hh)`),
    ],
    hints: ['`fig.savefig(path, dpi=150, bbox_inches="tight")`.', 'Size in pixels = inches × dpi, so 6 × 4 inches at 150 dpi is 900 × 600 before trimming.'],
  }),
  q({
    n: 11, title: 'Two charts side by side', slug: 'side-by-side', topic: 'subplots',
    summary: 'Put two Axes in one Figure with plt.subplots(1, 2).',
    question: 'Write a function that shows a line chart and a bar chart next to each other.',
    details: [
      'Write `two_views(months, revenue)` that makes one Figure with two charts side by side: `fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4))`',
      'Left: `revenue` as a line, titled `Trend`. Right: the same numbers as bars, titled `By month`',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def two_views(months, revenue):
    fig, ax = plt.subplots()
    ax.plot(months, revenue)
    return fig


two_views(['Jan', 'Feb', 'Mar', 'Apr'], [12, 15, 11, 18])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def two_views(months, revenue):
    fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4))
    left.plot(months, revenue)
    left.set_title('Trend')
    right.bar(months, revenue)
    right.set_title('By month')
    return fig


two_views(['Jan', 'Feb', 'Mar', 'Apr'], [12, 15, 11, 18])
plt.show()`,
    tests: [
      test('Two charts in one row', py`_has('two_views')
_f = _fig(two_views(['Jan', 'Feb'], [12, 15]), 'two_views')
_l, _r = _axes(_f, 2)
assert _l.get_position().x0 < _r.get_position().x0 and abs(_l.get_position().y0 - _r.get_position().y0) < 1e-6, 'the charts should sit side by side: plt.subplots(1, 2)'`),
      test('A line on the left, bars on the right', py`_l, _r = _axes(_fig(two_views(['Jan', 'Feb', 'Mar'], [12, 15, 11])), 2)
_eq(_l.get_title(), 'Trend', 'left title'); _eq(_r.get_title(), 'By month', 'right title')
_nums(_l.get_lines()[0].get_ydata(), [12, 15, 11], 'left line')
_nums([p.get_height() for p in _bars(_r)], [12, 15, 11], 'right bars')`),
    ],
    hints: ['`plt.subplots(rows, columns)` returns the figure and an array of Axes.', 'Unpack them straight away: `fig, (left, right) = plt.subplots(1, 2)`.'],
  }),
  q({
    n: 12, title: 'Plot a DataFrame', slug: 'plot-dataframe', topic: 'pandas',
    summary: 'Draw every column of a pandas DataFrame with one call, onto your own Axes.',
    question: 'Write a function that plots the weekly visitors of several shops from a DataFrame.',
    details: [
      'The DataFrame has a `week` column and one column per shop',
      'Write `plot_shops(df)` that draws one line per shop with `df.plot(x="week", ax=ax)`, so the legend uses the column names',
      'Label the y axis `Visitors` and return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt
import pandas as pd


def plot_shops(df):
    fig, ax = plt.subplots()
    return fig


df = pd.DataFrame({'week': [1, 2, 3, 4], 'Bole': [120, 135, 128, 150], 'Piassa': [90, 95, 110, 105]})
plot_shops(df)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt
import pandas as pd


def plot_shops(df):
    fig, ax = plt.subplots()
    df.plot(x='week', ax=ax)
    ax.set_ylabel('Visitors')
    return fig


df = pd.DataFrame({'week': [1, 2, 3, 4], 'Bole': [120, 135, 128, 150], 'Piassa': [90, 95, 110, 105]})
plot_shops(df)
plt.show()`,
    tests: [
      test('One line per shop, named in the legend', py`_has('plot_shops')
import pandas as _pd
_d = _pd.DataFrame({'week': [1, 2, 3], 'Bole': [120, 135, 128], 'Piassa': [90, 95, 110], 'Kazanchis': [50, 60, 70]})
_a = _ax(_fig(plot_shops(_d), 'plot_shops'))
_eq(len(_a.get_lines()), 3, 'number of lines')
_eq(_legend(_a), ['Bole', 'Piassa', 'Kazanchis'], 'legend')
_nums(_a.get_lines()[2].get_ydata(), [50, 60, 70], 'Kazanchis line')
_nums(_a.get_lines()[0].get_xdata(), [1, 2, 3], 'x values (weeks)')`),
      test('y label', py`import pandas as _pd
_a = _ax(_fig(plot_shops(_pd.DataFrame({'week': [1, 2], 'A': [1, 2]}))))
_eq(_a.get_ylabel(), 'Visitors', 'y label')`),
    ],
    hints: ['pandas draws with Matplotlib: `df.plot(x="week", ax=ax)` puts the lines on your Axes.', 'Passing `ax=` lets you keep styling the same Axes afterwards.'],
  }),
  q({
    n: 13, title: 'Point out the peak', slug: 'annotate-peak', topic: 'annotations',
    summary: 'Draw attention to one point with an annotation and an arrow.',
    question: 'Write a function that marks the highest value on a line chart.',
    details: [
      'Write `plot_with_peak(x, y)` that draws the line and adds an annotation at the highest point',
      'The annotation text is `Peak: <value>` (for example `Peak: 42`), it points (`xy=`) at the highest point, and the text sits a little above it (`xytext=`) with an arrow (`arrowprops=dict(arrowstyle="->")`)',
      'If the highest value appears twice, mark the first one. Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_with_peak(x, y):
    fig, ax = plt.subplots()
    ax.plot(x, y)
    return fig


plot_with_peak([1, 2, 3, 4, 5], [12, 30, 42, 25, 18])
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_with_peak(x, y):
    fig, ax = plt.subplots()
    ax.plot(x, y)
    i = y.index(max(y))
    ax.annotate(f'Peak: {y[i]}', xy=(x[i], y[i]), xytext=(x[i], y[i] + 5),
                arrowprops=dict(arrowstyle='->'))
    return fig


plot_with_peak([1, 2, 3, 4, 5], [12, 30, 42, 25, 18])
plt.show()`,
    tests: [
      test('Annotates the highest point', py`_has('plot_with_peak')
_a = _ax(_fig(plot_with_peak([1, 2, 3, 4], [12, 30, 42, 25]), 'plot_with_peak'))
_t = [t for t in _a.texts if t.get_text()]
assert _t, 'add an annotation with ax.annotate'
_eq(_t[0].get_text(), 'Peak: 42', 'annotation text')
_nums(_t[0].xy, [3, 42], 'the point the annotation points at')
assert getattr(_t[0], 'arrow_patch', None) is not None, 'the annotation should have an arrow (arrowprops=...)'`),
      test('First of two equal peaks', py`_a = _ax(_fig(plot_with_peak([10, 20, 30], [5, 9, 9])))
_nums([t for t in _a.texts if t.get_text()][0].xy, [20, 9], 'annotated point')`),
    ],
    hints: ['`y.index(max(y))` is the position of the first highest value.', '`ax.annotate(text, xy=point, xytext=text_position, arrowprops=dict(arrowstyle="->"))`.'],
  }),
  q({
    n: 14, title: 'A target line', slug: 'reference-line', topic: 'annotations', minutes: 8,
    summary: 'Add a horizontal reference line, like a target or an average, across the whole chart.',
    question: 'Write a function that shows daily sales against a target line.',
    details: [
      'Write `plot_vs_target(days, sales, target)` that draws the sales as bars',
      'Add a horizontal dashed line at `target` across the whole chart with `ax.axhline`, labeled `Target`, and show a legend',
      'Return the Figure',
    ],
    starter: py`import matplotlib.pyplot as plt


def plot_vs_target(days, sales, target):
    fig, ax = plt.subplots()
    ax.bar(days, sales)
    return fig


plot_vs_target(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], [80, 120, 95, 140, 110], 100)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def plot_vs_target(days, sales, target):
    fig, ax = plt.subplots()
    ax.bar(days, sales)
    ax.axhline(target, linestyle='--', color='black', label='Target')
    ax.legend()
    return fig


plot_vs_target(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], [80, 120, 95, 140, 110], 100)
plt.show()`,
    tests: [
      test('A dashed line at the target', py`_has('plot_vs_target')
_a = _ax(_fig(plot_vs_target(['Mon', 'Tue'], [80, 120], 100), 'plot_vs_target'))
_h = [l for l in _a.get_lines() if len(set(_np.asarray(l.get_ydata(), float))) == 1]
assert _h, 'add a horizontal line with ax.axhline(target)'
_close(_h[0].get_ydata()[0], 100, 'target line height')
_eq(_h[0].get_linestyle(), '--', 'target line style')
_nums(_h[0].get_xdata(), [0, 1], 'axhline spans the whole width (x from 0 to 1 of the chart)')`),
      test('Bars and a Target legend', py`_a = _ax(_fig(plot_vs_target(['Mon', 'Tue', 'Wed'], [80, 120, 95], 90)))
_nums([p.get_height() for p in _bars(_a)], [80, 120, 95], 'bars')
assert 'Target' in _legend(_a), 'the legend should include "Target", got ' + str(_legend(_a))`),
    ],
    hints: ['`ax.axhline(y)` draws across the whole chart, whatever the x values are.', 'There is also `ax.axvline(x)` for a vertical line, like a launch date.'],
  }),
  q({
    n: 15, title: 'A clean style', slug: 'clean-style', topic: 'style',
    summary: 'Remove chart clutter: hide the top and right borders and keep only light horizontal grid lines.',
    question: 'Write a function that styles any Axes in a clean, modern way.',
    details: [
      'Write `clean(ax)` that changes an existing Axes and returns it:',
      'hide the top and right borders (spines)',
      'show grid lines for the y axis only (`ax.grid(axis="y")`), light: `alpha=0.3`',
      'put the grid behind the data (`ax.set_axisbelow(True)`)',
    ],
    starter: py`import matplotlib.pyplot as plt


def clean(ax):
    return ax


fig, ax = plt.subplots()
ax.bar(['A', 'B', 'C'], [3, 7, 5])
clean(ax)
plt.show()`,
    solution: py`import matplotlib.pyplot as plt


def clean(ax):
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.grid(axis='y', alpha=0.3)
    ax.set_axisbelow(True)
    return ax


fig, ax = plt.subplots()
ax.bar(['A', 'B', 'C'], [3, 7, 5])
clean(ax)
plt.show()`,
    tests: [
      test('Top and right borders hidden', py`_has('clean')
_f, _a = _plt.subplots(); _a.plot([1, 2], [1, 2])
clean(_a)
_eq({k: _a.spines[k].get_visible() for k in ('top', 'right', 'bottom', 'left')}, {'top': False, 'right': False, 'bottom': True, 'left': True}, 'visible borders')`),
      test('Light grid on the y axis only, behind the data', py`_f, _a = _plt.subplots(); _a.plot([1, 2], [1, 2])
clean(_a); _f.canvas.draw()
assert all(l.get_visible() for l in _a.get_ygridlines()), 'show y grid lines: ax.grid(axis="y")'
assert not any(l.get_visible() for l in _a.get_xgridlines()), 'only the y axis should have grid lines'
_close(_a.get_ygridlines()[0].get_alpha(), 0.3, 'grid alpha')
assert _a.get_axisbelow() is True, 'put the grid behind the data: ax.set_axisbelow(True)'`),
    ],
    hints: ['`ax.spines["top"].set_visible(False)`.', 'A function that styles an Axes can be reused on every chart you make.'],
  }),
];
