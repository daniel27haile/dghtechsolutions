## Level overview

In this level you work with tables of data: rows of records and columns of measurements. You learn to summarize along rows or columns, combine arrays of different shapes (broadcasting), sort and count, handle missing values and generate repeatable random numbers. These are the steps of almost every data-cleaning and feature-preparation job.

## What you will learn

- The `axis` argument: summarizing rows or columns
- Broadcasting: combining a table with a row or a single value
- Scaling data: standardizing and min-max scaling
- `argmax` / `argmin`, sorting and top-k
- Counting with `np.unique` and choosing values with `np.where`
- Stacking arrays, running totals and differences
- Matrix multiplication with `@`
- Missing values (`np.nan`) and seeded random numbers

## Axes

A 2-D array has two axes: **axis 0** goes down the rows, **axis 1** goes across the columns. A summary along an axis removes that axis:

```python
sales = np.array([[10, 20, 30],    # shop A, three months
                  [ 5,  5,  5]])   # shop B

sales.sum(axis=1)   # [60 15]       one total per row (shop)
sales.sum(axis=0)   # [15 25 35]    one total per column (month)
sales.mean(axis=0)  # [ 7.5 12.5 17.5]
```

A quick check: the result's length equals the number of rows for `axis=1`, and the number of columns for `axis=0`.

## Broadcasting

NumPy can combine arrays of different shapes when the shapes line up from the right. A shape `(rows, cols)` table and a shape `(cols,)` row: the row is used for every line.

```python
scores = np.array([[70, 95],
                   [50, 88]])
bonus  = np.array([5, 10])        # one value per column
scores + bonus
# [[ 75 105]
#  [ 55  98]]
```

This is how you standardize columns in one line: subtract each column's mean and divide by its standard deviation.

```python
z = (m - m.mean(axis=0)) / m.std(axis=0)
```

The rule: compare shapes from the last dimension backwards; two sizes fit if they are equal or one of them is 1. `(3, 2)` with `(2,)` fits; `(3, 2)` with `(3,)` does not (use `col[:, None]` to turn a column of 3 into shape `(3, 1)`).

## Finding positions

`np.argmax` and `np.argmin` return the **position** of the largest or smallest value, which you can use to look something up:

```python
names = ['Abel', 'Sara']
avg = np.array([75.0, 87.5])
names[np.argmax(avg)]   # 'Sara'
```

## Sorting and counting

```python
a = np.array([4, 9, 1, 7])
np.sort(a)            # [1 4 7 9]       a sorted copy
np.sort(a)[::-1][:2]  # [9 7]           the two largest
a.sort()              # sorts a itself: avoid in functions that shouldn't change their input

values, counts = np.unique(np.array([3, 1, 3]), return_counts=True)
# values [1 3], counts [1 2]
```

## Choosing values with where

`np.where(condition, if_true, if_false)` builds a new array, choosing for each position:

```python
np.where(scores >= 50, 'pass', 'fail')
```

## Joining arrays

```python
np.vstack([m, row])          # add a row at the bottom
np.column_stack([m, col])    # add a column on the right
np.concatenate([a, b])       # join flat arrays end to end
```

## Running totals and differences

```python
np.cumsum([50, -20, 10])   # [50 30 40]   balance after each step
np.diff([100, 110, 99])    # [ 10 -11]    each value minus the one before
```

`np.diff` returns one value fewer. For percentage change, divide by every "before" value: `np.diff(p) / p[:-1] * 100`.

## Matrix multiplication

`*` multiplies matching positions. `@` multiplies rows by columns and adds the products:

```python
quantities = np.array([[1, 2], [0, 3]])   # two orders, two items
prices = np.array([2.5, 4.0])
quantities @ prices    # [10.5 12. ]   total of each order
```

## Missing values

Missing numbers are stored as `np.nan` ("not a number"). Any math with `nan` gives `nan`, and `nan == nan` is `False`, so test for it with `np.isnan`:

```python
a = np.array([4.0, np.nan, 8.0])
a.mean()          # nan
np.nanmean(a)     # 6.0     ignores the gaps (also np.nansum, np.nanmax…)
np.isnan(a)       # [False  True False]
```

## Random numbers you can repeat

Use a generator with a **seed**. The same seed always gives the same numbers, so results can be checked and repeated:

```python
rng = np.random.default_rng(42)
rng.integers(1, 7, size=5)    # five dice rolls, 1 to 6 (7 not included)
rng.random(3)                 # three decimals from 0 to 1
rng.normal(0, 1, size=4)      # four values from a normal distribution
```

## Common mistakes

- Mixing up axes. Print the result's shape to check.
- Dividing by zero when every value is the same (`max - min == 0`). Check first.
- Comparing with `== np.nan`. It is always `False`; use `np.isnan`.
- Using `np.random.seed` and the old global functions. Prefer `np.random.default_rng(seed)`.
