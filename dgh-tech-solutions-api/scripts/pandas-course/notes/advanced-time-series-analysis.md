## Level overview

The Advanced level is about analysis that people pay for: moving averages, monthly and yearly trends, rankings, joining events by time, user sessions, outliers, one-hot encoding and customer retention. Each question is a real task from analytics or data-engineering work, done in a few lines of column operations. The last question puts everything together: from a raw export to a finished report.

## What you will learn

- Rolling windows, per group
- Resampling to months, and year-over-year growth
- Ranking inside groups
- As-of joins: the latest value at the time of an event
- Splitting events into sessions
- Outliers with the IQR rule, per group
- One-hot encoding with `explode` and `crosstab`
- Cohort retention tables
- Writing a whole pipeline as one clean function

## Rolling windows

```python
s.rolling(7).mean()                  # the mean of the last 7 rows; NaN until 7 rows exist
s.rolling(7, min_periods=1).mean()   # use whatever rows exist so far
```

A rolling window over a whole column runs straight from one group into the next. For one window per store, roll inside each group:

```python
df.groupby('store')['sales'].transform(lambda s: s.rolling(7).mean())
```

Sort by group and date first, since windows follow row order.

## Resampling

`resample` groups by time periods. It needs the dates in the index:

```python
daily.set_index('date')['amount'].resample('MS').sum()   # per month, labeled by the 1st
daily.set_index('date')['amount'].resample('W').sum()    # per week (ending Sunday)
```

Unlike grouping by `dt.month`, resampling keeps years apart and includes empty periods (as 0 for `sum`). In pandas 3, month frequencies are `'MS'` (month start) and `'ME'` (month end); the old `'M'` no longer works.

## Growth

```python
totals = df.groupby(df['date'].dt.year)['amount'].sum()
totals.pct_change() * 100        # % change from the previous year
```

`pct_change` compares with the **previous row**, so the rows must be in order with no missing periods.

## Ranking

```python
df.groupby('department')['salary'].rank(method='dense', ascending=False)
```

- `method='dense'`: 1, 2, 2, 3. Ties share a rank, no gaps.
- `method='min'`: 1, 2, 2, 4. Like a sports table.
- `method='first'`: 1, 2, 3, 4. Ties broken by row order.

`rank` returns floats; `astype(int)` when you need whole numbers.

## As-of joins

Prices, exchange rates and sensor readings change over time. To know the value **in force** when each event happened, a normal merge doesn't help, because the times almost never match exactly. `merge_asof` takes the latest row at or before each time:

```python
pd.merge_asof(trades.sort_values('time'), quotes.sort_values('time'), on='time', by='symbol')
```

Both tables must be sorted by the `on` column. `by` matches only rows with the same symbol. `direction='forward'` or `'nearest'` changes which side it looks at.

## Sessions

A session is a run of activity with no long pause. Mark where each session starts, then a running count of starts is the session number:

```python
gap = df.groupby('user')['time'].diff()                     # NaT for each user's first event
starts = gap.isna() | (gap > pd.Timedelta(minutes=30))
df['session'] = starts.astype(int).groupby(df['user']).cumsum()
```

The same "mark the starts, then cumsum" trick finds streaks, shifts and runs of anything.

## Outliers: the IQR rule

Q1 and Q3 are the 25th and 75th percentiles, and IQR = Q3 − Q1. Values below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR are outliers. The rule ignores the extreme values themselves, so one huge number can't hide itself (unlike rules based on the mean and standard deviation).

Measure inside each group with `transform`, since a normal laptop price is an outlier for a pen:

```python
prices = df.groupby('category')['price']
q1 = prices.transform(lambda s: s.quantile(0.25))
```

## One-hot encoding

```python
tags = df.assign(tag=df['tags'].str.split(',')).explode('tag', ignore_index=True)
pd.crosstab(tags['post_id'], tags['tag'].str.strip())
```

`explode` turns each list item into its own row. `crosstab` counts each pair into a grid. `pd.get_dummies(df['color'])` does the same for a column with one value per row. scikit-learn models want categories in this 0/1 form.

## Cohort retention

A cohort is a group of customers who started in the same month. A retention table shows, for each cohort, how many customers came back 0, 1, 2… months later. It's one of the most-used charts in product analytics.

The steps: each customer's first date (`transform('min')`), a month number for every purchase (`year * 12 + month` minus the first month's), then `groupby([cohort, month_number])['customer'].nunique().unstack(fill_value=0)`.

## Writing a pipeline

For a longer job, write the steps in the order you'd explain them, and look at the table after each one with `display(df)`. Method chaining keeps a pipeline readable once it works:

```python
report = (
    raw.rename(columns=str.lower)
       .drop_duplicates('order_id')
       .assign(amount=lambda d: pd.to_numeric(d['amount'], errors='coerce'))
       .dropna(subset=['amount'])
       .groupby('category', as_index=False)['amount'].sum()
)
```

`lambda d:` inside `assign` refers to the table **at that step** of the chain, not the original.

## Common mistakes

- Rolling, diff or cumsum on unsorted data, or across group boundaries.
- Grouping by `dt.month`, which mixes January 2025 with January 2026. Group by year and month, or resample.
- `merge_asof` on unsorted tables (it raises an error) or a plain merge on times.
- `explode` without `ignore_index=True` before `crosstab` or `pivot`, which leaves repeated index labels.
- A final report whose numbers don't add up. Check a total by hand on a small sample.
