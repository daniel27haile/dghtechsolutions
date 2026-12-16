## Level overview

Matplotlib is the charting library of Python. pandas, seaborn and most data tools draw with it, so learning it once pays off everywhere. In this level you learn the two objects every chart is made of, the **Figure** and the **Axes**, and the everyday chart types: line, bar, scatter and histogram, with titles, labels, legends and a clean style.

You need basic Python first. The NumPy and pandas paths help, but aren't required.

### How the questions work

Each question has a **main.py** file. **Run** draws your chart under the code (the first run loads Matplotlib, which takes a few seconds; later runs are quick).

- Most questions ask for a function that builds a chart and **returns the Figure**. The tests call it with their own data and read what was drawn: the points of each line, the height of each bar, the labels, the colors.
- `plt.show()` at the end of main.py draws every open chart. Charts you create but don't show are drawn at the end anyway.

## What you will learn

- Figure and Axes, and why to use `fig, ax = plt.subplots()`
- Line, bar, horizontal bar, scatter and histogram charts
- Titles, axis labels, legends and annotations
- Line styles, markers and colors
- Axis limits and ticks
- Two charts in one figure
- Plotting a pandas DataFrame
- Saving a chart to a file
- A clean style with less clutter

## Figure and Axes

A **Figure** is the whole picture. An **Axes** is one chart inside it, with its own x axis, y axis, title and data. One Figure can hold several Axes.

```python
import matplotlib.pyplot as plt

fig, ax = plt.subplots()          # one Figure with one Axes
ax.plot([1, 2, 3], [4, 6, 5])     # draw on the Axes
ax.set_title('My first chart')
plt.show()
```

You'll also see code that calls `plt.plot(...)` directly. It draws on "the current Axes", which gets confusing once there are several charts. Calling methods on `ax` always says exactly which chart you mean, so this path uses it throughout.

## The main chart types

```python
ax.plot(x, y)             # line: values that follow each other, like time
ax.bar(names, values)     # bars: compare amounts across categories
ax.barh(names, values)    # horizontal bars: long names, rankings
ax.scatter(x, y)          # points: the relationship between two measures
ax.hist(values, bins=10)  # histogram: how values are spread out
```

Pick the chart from the question you are answering. A trend over time is a line. A comparison between categories is a bar chart, and bars start at zero, so never cut a bar chart's axis. "Do these two things move together?" is a scatter. "What do the values look like?" is a histogram.

## Labels, titles and legends

```python
ax.set_title('Daily temperature')
ax.set_xlabel('Day')
ax.set_ylabel('Temperature (°C)')    # put units in the label
ax.plot(x, a, label='This year')
ax.plot(x, b, label='Last year')
ax.legend()                          # collects the labels
```

## Style: color, line and markers

```python
ax.plot(x, y, color='#d62728', linestyle='--', linewidth=2, marker='o')
ax.scatter(x, y, alpha=0.6)          # partly see-through points
ax.hist(values, edgecolor='white')
```

Colors can be names (`'red'`), hex codes (`'#d62728'`) or the default cycle (`'C0'`, `'C1'`…).

## Limits and ticks

```python
ax.set_ylim(0, 100)
ax.set_yticks([0, 25, 50, 75, 100])
ax.set_xticks(positions, labels)     # positions and their text at once
```

## Annotations and reference lines

```python
ax.annotate('Peak: 42', xy=(3, 42), xytext=(3, 47), arrowprops=dict(arrowstyle='->'))
ax.axhline(100, linestyle='--', label='Target')   # across the whole width
ax.axvline(x, color='gray')                       # a vertical line
```

One annotation that points at what matters often does more than a paragraph of text.

## Several charts in one figure

```python
fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4))
left.plot(x, y)
right.bar(names, values)
```

`figsize` is in inches, width first.

## pandas draws with Matplotlib

```python
fig, ax = plt.subplots()
df.plot(x='week', ax=ax)     # one line per column, legend from the column names
ax.set_ylabel('Visitors')
```

Passing `ax=` lets you keep styling the same chart afterwards.

## Saving

```python
fig.savefig('chart.png', dpi=150, bbox_inches='tight')
```

Pixels = inches × dpi. `bbox_inches='tight'` trims empty margins. Use PNG for screens and documents, and SVG or PDF when the chart must stay sharp at any size.

## A clean style

Most default clutter can go:

```python
ax.spines['top'].set_visible(False)
ax.spines['right'].set_visible(False)
ax.grid(axis='y', alpha=0.3)
ax.set_axisbelow(True)
```

Put it in a function and call it on every chart you make.

## Common mistakes

- Returning `ax` when the question asks for the Figure.
- Calling `plt.subplots()` inside a function that was given an `ax`, which creates a second, empty chart.
- Forgetting `ax.legend()` after giving lines a `label`.
- A bar chart whose y axis doesn't start at zero, which makes small differences look huge.
- Axis labels without units.
