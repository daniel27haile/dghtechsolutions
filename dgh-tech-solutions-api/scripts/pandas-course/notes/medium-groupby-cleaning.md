## Level overview

Real data arrives messy and in pieces. This level is about the two jobs that take most of an analyst's time: **cleaning** (missing values, duplicates, text that should be numbers or dates) and **combining and summarizing** (groupby, joins, pivot tables). By the end you can take a raw export and answer "how much did each region sell, per product, per month?".

## What you will learn

- `groupby`: totals, counts and averages per group, several at once
- `transform`: compare each row with its group
- Filling or dropping missing values, column by column
- Removing duplicates and keeping the latest record
- Converting text to numbers and dates
- Date parts with `.dt`
- Joining tables with `merge`, stacking them with `concat`
- Reshaping: `pivot_table` (long to wide) and `melt` (wide to long)
- Bins with `pd.cut`, codes with `.map`
- Running totals and day-to-day changes

## groupby: split, apply, combine

`groupby` splits the table into groups, runs a calculation on each and combines the answers:

```python
df.groupby('region')['amount'].sum()           # a Series: region → total
df.groupby(['region', 'product'])['amount'].sum()
```

**Named aggregation** computes several numbers per group and names the result columns:

```python
df.groupby('region', as_index=False).agg(
    orders=('amount', 'count'),
    total=('amount', 'sum'),
    average=('amount', 'mean'),
)
```

`as_index=False` keeps `region` as a normal column instead of the index. Without it, `reset_index()` does the same afterwards.

## transform: one answer per row

`sum()` on a group gives **one value per group**. `transform('sum')` gives the group's value **on every row of the group**, so you can compare a row with its group:

```python
totals = df.groupby('region')['amount'].transform('sum')
df.assign(share=df['amount'] / totals)
```

`groupby(...).head(n)` keeps the first n rows of each group in the current order, so sort first to get "top n per group".

## Missing values: drop or fill

There is no single right answer: it depends on what a missing value **means** in that column.

```python
df.dropna(subset=['customer'])                 # a row without a customer is useless
df.fillna({'qty': 1, 'discount': 0.0})         # a sensible default per column
df['price'].fillna(df['price'].median())       # fill with a typical value
```

A number column with any `NaN` in it is stored as float. After filling, `astype(int)` makes it whole numbers again.

## Duplicates

```python
df.drop_duplicates()                              # rows identical in every column
df.drop_duplicates('email')                       # one row per email, the first one
df.sort_values('updated').drop_duplicates('email', keep='last')   # the latest per email
```

Clean the key first (`.str.strip().str.lower()`), or `"Abel@x.com"` and `"abel@x.com "` count as two people.

## Text to numbers

Exports often store numbers as text: `"$1,299.00"`. Remove what isn't part of the number, then convert:

```python
clean = s.str.replace(r'[$,\s]', '', regex=True)
pd.to_numeric(clean, errors='coerce')     # unreadable values become NaN instead of failing
```

`errors='coerce'` is the safe choice for messy data: check afterwards how many values became `NaN`.

## Dates

```python
df['date'] = pd.to_datetime(df['date'])     # errors='coerce' turns bad dates into NaT
df['date'].dt.year, df['date'].dt.month, df['date'].dt.day_name()
df['date'].dt.strftime('%Y-%m')             # '2026-03'
(df['end'] - df['start']).dt.days           # the difference in days
```

## Joining tables: merge

`merge` matches rows of two tables on a key, like a SQL join:

```python
orders.merge(customers, on='customer_id', how='left')
```

- `how='inner'` (the default) keeps only rows with a match on both sides.
- `how='left'` keeps every row of the left table; missing matches get `NaN`.
- Select the columns you need from the right table first, so extra columns don't come along.
- If the right table has the key more than once, the left row is repeated once per match. Check the row count before and after a merge.

## Stacking tables: concat

```python
pd.concat([jan, feb, mar], ignore_index=True)
```

The tables need the same columns. Add a column first (`jan.assign(month='Jan')`) if you need to know where each row came from.

## Reshaping: pivot_table and melt

**Long** data has one row per observation (region, product, amount). **Wide** data spreads one variable across columns. Reports are usually wide; analysis tools usually want long.

```python
df.pivot_table(index='region', columns='product', values='amount', aggfunc='sum', fill_value=0)
wide.melt(id_vars='student', var_name='term', value_name='score')
```

## Bins and codes

```python
pd.cut(df['score'], bins=[0, 50, 65, 80, 101], labels=['F', 'C', 'B', 'A'], right=False)
df['status'].map({'P': 'Paid', 'S': 'Shipped'}).fillna('Other')
```

`right=False` makes each bin include its left edge: `[50, 65)` contains 50 but not 65. `pd.cut` returns a **categorical** column: a fixed list of allowed values.

## Running totals and changes

```python
daily = daily.sort_values('date')
daily['amount'].cumsum()        # running total
daily['amount'].diff()          # change from the previous row
daily['amount'].pct_change()    # change as a fraction
daily['amount'].shift(1)        # the previous row's value
```

Always sort by date first: these work on row order, not on the dates themselves.

## Common mistakes

- Grouping and getting the group names as the index when you wanted a column: use `as_index=False` or `reset_index()`.
- Using `groupby().sum()` where you needed `transform('sum')` (or the other way round).
- A merge that silently multiplies rows because the key isn't unique on the right.
- `astype(float)` on text with `$` or `,` in it: clean first, or use `pd.to_numeric(..., errors='coerce')`.
- Chained assignment, like `df[df['a'] > 0]['b'] = 1`. In pandas 3 this never changes `df`. Write `df.loc[df['a'] > 0, 'b'] = 1`.
