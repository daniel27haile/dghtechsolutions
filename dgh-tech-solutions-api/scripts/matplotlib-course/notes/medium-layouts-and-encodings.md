## Level overview

This level is about charts with more going on: grids of charts, bars side by side or stacked, two y axes, log scales, dates, uncertainty, heatmaps, colormaps and box plots. The skill underneath all of them is choosing **how** to show a number: position, length, color or shape. Some choices are much easier to read than others.

## What you will learn

- Reusable plot functions that draw on any Axes
- Grids of charts (small multiples) with shared axes
- Grouped and stacked bars
- A second y axis with `twinx()`
- Log scales
- Date axes with locators and formatters
- Error bars and shaded ranges
- Heatmaps, colormaps and colorbars
- Box plots
- Summarizing with pandas before charting
- Keeping colors consistent across charts

## Functions that take an Axes

The most useful habit in Matplotlib: write drawing functions that receive an `ax` instead of creating their own figure.

```python
def draw_trend(ax, x, y, title):
    ax.plot(x, y, marker='o')
    ax.set_title(title)
    return ax

fig, (a, b) = plt.subplots(1, 2, sharey=True)
draw_trend(a, x, store_a, 'Store A')
draw_trend(b, x, store_b, 'Store B')
```

The same function now works for one chart, a grid cell or a dashboard panel.

## Small multiples

One crowded chart with eight lines is hard to read. Eight small charts with the same axes are easy:

```python
fig, axes = plt.subplots(2, 2, sharex=True, sharey=True)
for ax, region in zip(axes.ravel(), regions):
    ...
fig.delaxes(axes.ravel()[-1])    # remove an unused cell
```

`sharey=True` matters: without it each chart picks its own scale, and the small region looks as big as the large one.

## Grouped and stacked bars

```python
x = np.arange(len(groups))
ax.bar(x - 0.2, a, width=0.4, label='2025')
ax.bar(x + 0.2, b, width=0.4, label='2026')
ax.set_xticks(x, groups)

ax.bar(months, online, label='Online')
ax.bar(months, store, bottom=online, label='In store')   # stacked
```

Grouped bars compare the parts. Stacked bars show the total and are good for the bottom part, but parts higher up are hard to compare because they don't start from the same line.

## Two y axes

```python
ax2 = ax.twinx()
ax2.plot(months, margin, color='#d62728')
ax2.set_ylabel('Margin (%)')
```

Use a second axis only for different units. Readers can be misled by where two scales happen to cross, so label both axes clearly and color each axis label like its data.

## Scales

```python
ax.set_yscale('log')
```

On a log scale each step is "times 10", so growth by a constant percentage is a straight line, and small and large values are both readable.

## Dates

```python
import matplotlib.dates as mdates
ax.xaxis.set_major_locator(mdates.MonthLocator())          # where the ticks go
ax.xaxis.set_major_formatter(mdates.DateFormatter('%b %Y'))  # what they say
```

Matplotlib understands pandas and Python dates directly. Locators and formatters exist for every axis: `MultipleLocator`, `PercentFormatter`, `FuncFormatter` and more, in `matplotlib.ticker`.

## Showing uncertainty

```python
ax.errorbar(x, mean, yerr=spread, marker='o', linestyle='none', capsize=4)
ax.fill_between(x, low, high, alpha=0.2)
```

Always say what the bars or band mean (a standard deviation, a range, a 95% interval).

## Heatmaps and colormaps

```python
image = ax.imshow(table, cmap='Blues')
fig.colorbar(image, ax=ax, label='Visits')

points = ax.scatter(x, y, c=values, cmap='viridis')
fig.colorbar(points, ax=ax, label='Age (years)')
```

- **Sequential** colormaps (`Blues`, `viridis`) are for values from low to high.
- **Diverging** ones (`RdBu`) are for values above and below a middle point, like change from last year.
- Avoid rainbow colormaps (`jet`): they create edges that aren't in the data and fail in grayscale.

## Box plots

```python
ax.boxplot([a, b, c], tick_labels=['A', 'B', 'C'])
```

The box covers the middle half of the values; the line is the median; points beyond the whiskers are outliers. Box plots compare many groups in little space, but hide the shape of each distribution (two peaks look like one box).

## Summarize first

Charts of raw rows are slow and noisy. Summarize with pandas, then draw the summary:

```python
monthly = orders.groupby(orders['date'].dt.strftime('%Y-%m'))['amount'].sum()
ax.bar(monthly.index, monthly.values)
```

## Consistent colors

When "Drinks" is blue on one chart, it should be blue on every chart. Keep a dictionary of colors and use it everywhere:

```python
COLORS = {'Drinks': '#1b5bd9', 'Food': '#e8710a'}
ax.bar(names, values, color=[COLORS[c] for c in categories])
```

## Common mistakes

- Small multiples without shared axes.
- Two y axes for the same unit, or with unlabeled scales.
- A rainbow colormap, or a sequential colormap for data with a meaningful middle.
- A colorbar without a label.
- Stacked bars with many layers: only the bottom one can be compared.
