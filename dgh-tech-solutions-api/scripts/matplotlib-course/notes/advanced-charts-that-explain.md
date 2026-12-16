## Level overview

At this level the question is no longer "how do I draw this?" but "what should the reader see first?". The questions are the charts analysts use to make a point: smoothing noise, highlighting one series, Pareto and waterfall charts, a distribution against a model, a fitted line, an accessible design and a one-page report.

## What you will learn

- Context in gray, message in color
- Direct labels instead of legends
- Figure-level titles and labels, and constrained layout
- Dashboards with `subplot_mosaic`
- Pareto, waterfall and fitted-line charts
- Comparing data with a normal distribution
- Designing for color-blind readers and for print
- Building a report from raw data

## Gray for context, color for the message

The eye goes to color and to thick lines first. Use that on purpose:

```python
ax.plot(days, raw, color='#9aa0a6', linewidth=1, label='Daily')
ax.plot(days, raw_series.rolling(7).mean(), linewidth=2.5, label='7-day average')
```

To highlight one series among many, draw the others in light gray first and the important one last, in color, so it sits on top.

## Direct labels

A legend makes the reader look back and forth. Writing the name at the end of the line is faster to read:

```python
ax.text(x[-1], y[-1], ' Ethiopia', color='#1b5bd9', va='center')
```

## Figure-level labels and layout

```python
fig, axes = plt.subplots(2, 3, sharex=True, sharey=True, layout='constrained')
fig.suptitle('Monthly sales by store')
fig.supxlabel('Month')
fig.supylabel('Sales ($)')
```

`layout='constrained'` spaces charts, titles and colorbars so nothing overlaps. Use it on every multi-chart figure.

## Dashboards with subplot_mosaic

```python
fig, axd = plt.subplot_mosaic([['trend', 'trend'],
                               ['top', 'share']], layout='constrained')
axd['trend'].plot(...)
```

Repeating a name across cells makes one bigger chart, and you refer to charts by name rather than by position. Put the most important chart top left or across the top: that is where people look first.

## Charts that make a point

- **Pareto**: bars sorted largest first, plus the cumulative percentage on a second axis. It shows that a few causes make up most of the total ("fix login and billing and 80% of tickets go away").
- **Waterfall**: floating bars that start where the running total was. It explains how you got from one number to another (revenue to profit).
- **Fitted line**: `m, b = np.polyfit(x, y, 1)` gives the best straight line. Put its equation in the legend and remember that a trend is not a cause.
- **Distribution against a model**: a `density=True` histogram with the normal curve on top shows at a glance whether the data is bell-shaped, skewed or has two peaks.

## Accessible charts

- About 1 in 12 men and 1 in 200 women have some color blindness. Red and green are the classic problem pair.
- Use a palette designed for it, such as Okabe–Ito (`#0072B2`, `#E69F00`, `#009E73`, `#CC79A7`…), and don't let color be the only difference: add markers, dash styles or direct labels.
- Text at least 10–11 points, a title that states the point, and units on every axis.
- Check by saving the chart in grayscale or printing it: can you still tell the series apart?

## A report from raw data

The workflow for any report chart:

1. Ask what each chart should answer.
2. Summarize with pandas: `resample`, `groupby`, `nlargest`.
3. Lay out the figure: `subplot_mosaic` with constrained layout.
4. Draw each summary on its named chart.
5. Title everything, label values where exact numbers matter, and remove clutter.
6. Save with `dpi=150` and `bbox_inches='tight'`.

## Common mistakes

- Everything in bright colors, so nothing stands out.
- A legend with eight entries next to a chart where direct labels would fit.
- Manual spacing with `plt.subplots_adjust` instead of `layout='constrained'`.
- A waterfall whose bars don't start at the running total.
- A fitted line drawn beyond the data, which suggests a prediction nobody checked.
