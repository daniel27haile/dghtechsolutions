## Level overview

pandas is the library people use to work with tables in Python: loading a spreadsheet or CSV, cleaning it, filtering it, summarizing it. Analysts, data scientists and engineers use it every day, and Matplotlib and scikit-learn read its tables directly. In this level you learn the two building blocks, the **Series** and the **DataFrame**, and the everyday moves: selecting, filtering, adding columns, sorting, summarizing and reading files.

You need basic Python first (functions, lists, dictionaries). The NumPy path helps, because a pandas column is a NumPy array with labels, but it is not required.

### How the questions work

Each question has a **main.py** file that starts with `import pandas as pd`. The first time you run it, the browser downloads pandas (a few seconds), then keeps a copy, so later runs are quick.

- **Run** runs `main.py`. `print(df)` prints a table as text; `display(df)` shows it as a proper table.
- **Run tests** calls your function with its own tables and compares the result.
- Some questions say **don't change the table you were given**. The tests check that: build your result on a copy.
- Some questions say **no loops**. Working on whole columns at once is the main pandas skill, and it is much faster than going row by row.

## What you will learn

- Series and DataFrames: what they are and how to make them
- Reading a table: `shape`, `columns`, `dtypes`, `head()`
- Selecting columns, and rows by label (`.loc`) or position (`.iloc`)
- Filtering rows with conditions, combined with `&` and `|`
- Adding columns without changing the original
- Sorting, top-n, counting and summary numbers
- Cleaning text columns with `.str`
- Reading CSV files and finding missing values

## Series and DataFrame

A **Series** is one column of values with a label for each value. The labels are called the **index**.

```python
import pandas as pd

visitors = pd.Series([120, 95, 143], index=['Mon', 'Tue', 'Wed'], name='visitors')
visitors['Tue']      # 95
visitors.mean()      # 119.33...
```

A **DataFrame** is a table: several Series that share the same index. The easiest way to make one is a dictionary of columns:

```python
people = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara'],
    'age': [23, 31, 27],
    'city': ['Addis Ababa', 'Adama', 'Hawassa'],
})
```

If you don't give an index, pandas numbers the rows 0, 1, 2…

## Looking at a table

```python
people.shape      # (3, 3): rows, columns
people.columns    # Index(['name', 'age', 'city'])
people.dtypes     # the type of each column
people.head(2)    # the first 2 rows
people.describe() # count, mean, min, max… of every number column
```

Text columns have the type `str` in pandas 3. Numbers are `int64` or `float64`. If a column of numbers shows up as `str`, the values were read as text and need converting (Medium level).

## Selecting columns

```python
people['age']              # one column: a Series
people[['name', 'age']]    # a list of columns: a DataFrame
```

The double brackets are a list inside the selection. That is what makes the result a table instead of a single column.

## Selecting rows: .loc and .iloc

- `.loc` uses **labels**: index values and column names.
- `.iloc` uses **positions**: 0 for the first row, -1 for the last.

```python
by_name = people.set_index('name')
by_name.loc['Hana', 'age']      # 31
people.iloc[0]                  # the first row
people['name'].iloc[-1]         # 'Sara'
```

After filtering or sorting, the index labels are no longer 0, 1, 2…, so `.loc[0]` and `.iloc[0]` can point at different rows. Use `.iloc` when you mean "the first one".

## Filtering rows

A comparison on a column gives a Series of True/False values, one per row (a **mask**). Putting the mask in brackets keeps the rows where it is True:

```python
adults = people[people['age'] >= 25]
```

Combine conditions with `&` (and), `|` (or) and `~` (not), and put **each condition in brackets**:

```python
people[(people['city'] == 'Adama') & (people['age'] > 30)]
people[people['city'].isin(['Adama', 'Hawassa'])]
```

Python's `and`/`or` don't work here: they expect one True or False, not a whole column.

## Adding a column without changing the original

```python
orders.assign(total=orders['price'] * orders['qty'])   # a new table; orders is unchanged
```

Writing `orders['total'] = ...` inside a function changes the table the caller gave you, which surprises them. Either use `assign`, or start with `out = orders.copy()`.

pandas 3 uses **Copy-on-Write**: a filtered or selected table behaves like a separate copy, so changing it never changes the original by accident. But changing the table object you were handed still changes it.

## Sorting and top-n

```python
people.sort_values('age')                                       # youngest first
people.sort_values(['city', 'age'], ascending=[True, False])    # city A–Z, oldest first within each city
people.sort_values('age', ascending=False).head(2)              # the 2 oldest
```

Sorting keeps the old index labels. Add `.reset_index(drop=True)` to number the rows 0, 1, 2… again.

## Summaries and counting

```python
s = df['score']
s.mean(), s.median(), s.min(), s.max(), s.sum(), s.count()
df['city'].value_counts()                  # how many rows per city, most common first
df['city'].value_counts(normalize=True)    # the same as fractions
df['city'].nunique()                       # how many different cities
```

These return NumPy numbers. Wrap them in `float(...)` or `int(...)` when you need plain Python numbers.

## Cleaning text with .str

Every text method has a column version under `.str`, applied to all values at once:

```python
df['name'].str.strip().str.title()          # '  abel tesfaye ' → 'Abel Tesfaye'
df['email'].str.lower()
df['email'].str.split('@').str[1]           # the part after @
df['name'].str.contains('ab', case=False)   # a mask
```

Column names have `.str` too: `df.columns.str.lower()`.

## Reading CSV files

```python
sales = pd.read_csv('data.csv')
sales = pd.read_csv('data.csv', usecols=['date', 'amount'], parse_dates=['date'])
```

- `usecols` reads only some columns (in the file's order).
- `parse_dates` turns text like `2026-03-01` into real dates, so you can subtract them and group by month.
- `sales.to_csv('out.csv', index=False)` writes a table back out.

## Missing values

pandas marks missing values as `NaN` (numbers), `None`/`NaN` (text) or `NaT` (dates). `isna()` finds all of them:

```python
df.isna().sum()        # missing values per column
df.dropna()            # drop every row with a missing value
df['age'].isna()       # a mask: True where age is missing
```

Deciding *what to do* about missing values (drop, fill, or keep) is a Medium-level topic.

## Common mistakes

- `df['a', 'b']` instead of `df[['a', 'b']]` for two columns.
- `and` / `or` instead of `&` / `|`, or forgetting the brackets around each condition.
- Changing the table you were given. Use `assign` or `copy()`.
- Expecting `.loc[0]` to be the first row after a sort or filter.
- Forgetting that `sort_values` returns a new table: `df.sort_values('a')` on its own line does nothing to `df`.
