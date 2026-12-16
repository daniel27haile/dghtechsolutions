/** pandas Medium level, questions 1–15: groupby, cleaning, types, dates, joins, reshaping and window-free group math. */
import { py, question, test } from './build';
import type { PdSpec } from './build';

const q = (s: PdSpec) => question('Intermediate', s);

/** A small order table used by several questions. */
const ORDERS = py`_pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'product': ['tea', 'coffee', 'coffee', 'tea', 'tea', 'tea'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})`;

export const medium = [
  q({
    n: 1, title: 'Totals per group', slug: 'groupby-sum', topic: 'groupby',
    summary: 'Split a table into groups and add up each one with groupby.',
    question: 'Write a function that returns the total sales of each region, biggest first.',
    details: [
      'Write `revenue_by_region(df)` that returns a Series: the index is the region, the value the sum of `amount`',
      'Sorted from the biggest total to the smallest',
      'No loops: `groupby` does the splitting for you',
    ],
    example: py`print(revenue_by_region(df).to_dict())   # {'South': 45.0, 'North': 40.0, 'East': 40.0}`,
    starter: py`import pandas as pd


def revenue_by_region(df):
    return df['amount'].sum()


df = pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})
print(revenue_by_region(df))`,
    solution: py`import pandas as pd


def revenue_by_region(df):
    return df.groupby('region')['amount'].sum().sort_values(ascending=False)


df = pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})
print(revenue_by_region(df))`,
    tests: [
      test('Totals per region', py`_has('revenue_by_region')
_r = revenue_by_region(${ORDERS})
assert isinstance(_r, _pd.Series), 'revenue_by_region(df) should return a Series (region → total), got ' + type(_r).__name__
_eq(_r.to_dict(), {'South': 45.0, 'North': 40.0, 'East': 40.0}, 'totals')`),
      test('Biggest first', py`_d = _pd.DataFrame({'region': ['a', 'b', 'c', 'b'], 'amount': [1.0, 5.0, 9.0, 6.0]})
_series(revenue_by_region(_d), _pd.Series([11.0, 9.0, 1.0], index=['b', 'c', 'a']), 'revenue_by_region')`),
      test('No loops', py`_no_loops('revenue_by_region')`),
    ],
    hints: ['`df.groupby("region")["amount"].sum()` adds up the amounts of each region.', 'The result is a Series, so `.sort_values(ascending=False)` sorts it.'],
  }),
  q({
    n: 2, title: 'Several numbers per group', slug: 'groupby-agg', topic: 'groupby',
    summary: 'Compute a count, a total and an average for each group in one step with named aggregation.',
    question: 'Write a function that returns order statistics for each region.',
    details: [
      'Write `region_stats(df)` that returns a DataFrame with one row per region, sorted by region A to Z',
      'Columns, in this order: `region`, `orders` (number of orders), `total` (sum of `amount`) and `average` (mean `amount`, rounded to 2 decimals)',
      '`region` is a normal column, not the index: use `as_index=False` or `reset_index()`',
    ],
    example: py`df.groupby('region', as_index=False).agg(
    orders=('amount', 'count'),
    total=('amount', 'sum'),
)`,
    starter: py`import pandas as pd


def region_stats(df):
    return df.groupby('region')['amount'].sum()


df = pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})
display(region_stats(df))`,
    solution: py`import pandas as pd


def region_stats(df):
    stats = df.groupby('region', as_index=False).agg(
        orders=('amount', 'count'),
        total=('amount', 'sum'),
        average=('amount', 'mean'),
    )
    stats['average'] = stats['average'].round(2)
    return stats.sort_values('region').reset_index(drop=True)


df = pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})
display(region_stats(df))`,
    tests: [
      test('Count, total and average per region', py`_has('region_stats')
_df(region_stats(${ORDERS}), {'region': ['East', 'North', 'South'], 'orders': [1, 3, 2], 'total': [40.0, 40.0, 45.0], 'average': [40.0, 13.33, 22.5]}, 'region_stats(df)')`),
      test('One region', py`_df(region_stats(_pd.DataFrame({'region': ['X', 'X'], 'amount': [1.0, 2.0]})), {'region': ['X'], 'orders': [2], 'total': [3.0], 'average': [1.5]}, 'region_stats')`),
    ],
    hints: ['Named aggregation: `agg(new_name=("column", "function"))`.', 'Round a column with `.round(2)`.'],
  }),
  q({
    n: 3, title: 'Fill or drop missing values', slug: 'fill-missing', topic: 'missing values',
    summary: 'Decide per column what a missing value means: drop the row, or fill in a sensible default.',
    question: 'Write a function that cleans an order table with gaps in it.',
    details: [
      'Write `clean_orders(df)` that returns a new DataFrame where:',
      'rows with no `customer` are dropped (an order without a customer can\'t be shipped)',
      'a missing `qty` becomes `1`, and `qty` holds whole numbers (`int`)',
      'a missing `discount` becomes `0.0`',
      'rows are numbered from 0 again, and `df` itself is not changed',
    ],
    starter: py`import numpy as np
import pandas as pd


def clean_orders(df):
    return df.dropna()


df = pd.DataFrame({
    'customer': ['Abel', None, 'Sara', 'Hana'],
    'qty': [2, 1, np.nan, 3],
    'discount': [0.1, np.nan, np.nan, 0.0],
})
display(clean_orders(df))`,
    solution: py`import numpy as np
import pandas as pd


def clean_orders(df):
    out = df.dropna(subset=['customer'])
    out = out.fillna({'qty': 1, 'discount': 0.0})
    out['qty'] = out['qty'].astype(int)
    return out.reset_index(drop=True)


df = pd.DataFrame({
    'customer': ['Abel', None, 'Sara', 'Hana'],
    'qty': [2, 1, np.nan, 3],
    'discount': [0.1, np.nan, np.nan, 0.0],
})
display(clean_orders(df))`,
    tests: [
      test('Drops, fills and renumbers', py`_has('clean_orders')
_d = _pd.DataFrame({'customer': ['Abel', None, 'Sara', 'Hana'], 'qty': [2, 1, _np.nan, 3], 'discount': [0.1, _np.nan, _np.nan, 0.0]})
_df(clean_orders(_d), {'customer': ['Abel', 'Sara', 'Hana'], 'qty': [2, 1, 3], 'discount': [0.1, 0.0, 0.0]}, 'clean_orders(df)', index=True)`),
      test('qty is whole numbers', py`_d = _pd.DataFrame({'customer': ['A'], 'qty': [_np.nan], 'discount': [0.5]})
assert _pd.api.types.is_integer_dtype(clean_orders(_d)['qty']), 'qty should be int after filling, got ' + str(clean_orders(_d)['qty'].dtype)`),
      test('Leaves the original unchanged', py`_unchanged(clean_orders, _pd.DataFrame({'customer': ['A', None], 'qty': [_np.nan, 1.0], 'discount': [_np.nan, 0.0]}))`),
    ],
    hints: ['`dropna(subset=["customer"])` drops a row only when that column is missing.', '`fillna({"qty": 1, "discount": 0.0})` fills each column with its own value.', 'A column with NaN in it is float; after filling, `.astype(int)` makes it whole numbers.'],
  }),
  q({
    n: 4, title: 'Remove duplicates', slug: 'remove-duplicates', topic: 'cleaning',
    summary: 'Drop repeated rows, and keep only the latest record for each customer.',
    question: 'Write a function that keeps one row per email: the most recently updated one.',
    details: [
      'Write `latest_per_email(df)` that returns one row per `email`, the one with the latest `updated` date',
      'Emails are matched ignoring case and spaces: `" Abel@x.com"` and `"abel@x.com"` are the same person, and the result shows the cleaned (lower-case, stripped) email',
      'Sort the result by `email` A to Z and number rows from 0',
    ],
    starter: py`import pandas as pd


def latest_per_email(df):
    return df.drop_duplicates()


df = pd.DataFrame({
    'email': ['abel@x.com', ' Abel@X.com', 'hana@x.com'],
    'plan': ['free', 'pro', 'free'],
    'updated': pd.to_datetime(['2026-01-05', '2026-03-01', '2026-02-10']),
})
display(latest_per_email(df))`,
    solution: py`import pandas as pd


def latest_per_email(df):
    out = df.assign(email=df['email'].str.strip().str.lower())
    out = out.sort_values('updated').drop_duplicates('email', keep='last')
    return out.sort_values('email').reset_index(drop=True)


df = pd.DataFrame({
    'email': ['abel@x.com', ' Abel@X.com', 'hana@x.com'],
    'plan': ['free', 'pro', 'free'],
    'updated': pd.to_datetime(['2026-01-05', '2026-03-01', '2026-02-10']),
})
display(latest_per_email(df))`,
    tests: [
      test('One row per email, the latest', py`_has('latest_per_email')
_d = _pd.DataFrame({'email': ['abel@x.com', ' Abel@X.com', 'hana@x.com', 'HANA@x.com', 'sara@x.com'],
    'plan': ['free', 'pro', 'team', 'free', 'pro'],
    'updated': _pd.to_datetime(['2026-01-05', '2026-03-01', '2026-04-10', '2026-02-10', '2026-01-01'])})
_df(latest_per_email(_d), {'email': ['abel@x.com', 'hana@x.com', 'sara@x.com'], 'plan': ['pro', 'team', 'pro'],
    'updated': _pd.to_datetime(['2026-03-01', '2026-04-10', '2026-01-01'])}, 'latest_per_email(df)', index=True)`),
      test('Leaves the original unchanged', py`_unchanged(latest_per_email, _pd.DataFrame({'email': [' A@x.com'], 'plan': ['free'], 'updated': _pd.to_datetime(['2026-01-01'])}))`),
    ],
    hints: ['Clean the email first, so both spellings become the same value.', 'Sort by `updated`, then `drop_duplicates("email", keep="last")` keeps the latest of each.'],
  }),
  q({
    n: 5, title: 'Text to numbers', slug: 'text-to-numbers', topic: 'types',
    summary: 'Turn prices typed as text, like "$1,299.00", into numbers, and mark the bad ones as missing.',
    question: 'Write a function that converts a price column from text to numbers.',
    details: [
      'Write `parse_prices(s)` that takes a Series of text prices and returns a Series of floats',
      'Remove `$`, `,` and spaces before converting: `"$1,299.00"` → `1299.0`',
      'Anything that still isn\'t a number (like `"call us"`) becomes `NaN`: use `pd.to_numeric(..., errors="coerce")`',
      'Always return floats, even when every price is a whole number (`.astype(float)`)',
    ],
    example: py`print(parse_prices(pd.Series(['$1,299.00', ' 45 ', 'call us'])).tolist())   # [1299.0, 45.0, nan]`,
    starter: py`import pandas as pd


def parse_prices(s):
    return s.astype(float)


prices = pd.Series(['$1,299.00', ' 45 ', 'call us', '$0.99'])
print(parse_prices(prices))`,
    solution: py`import pandas as pd


def parse_prices(s):
    cleaned = s.str.replace(r'[$,\s]', '', regex=True)
    return pd.to_numeric(cleaned, errors='coerce').astype(float)


prices = pd.Series(['$1,299.00', ' 45 ', 'call us', '$0.99'])
print(parse_prices(prices))`,
    tests: [
      test('Converts prices, bad ones become NaN', py`_has('parse_prices')
_series(parse_prices(_pd.Series(['$1,299.00', ' 45 ', 'call us', '$0.99', '12,000'])), _pd.Series([1299.0, 45.0, _np.nan, 0.99, 12000.0]), 'parse_prices')`),
      test('Returns numbers', py`assert _pd.api.types.is_float_dtype(parse_prices(_pd.Series(['1', '2']))), 'parse_prices should return floats'`),
    ],
    hints: ['`s.str.replace(r"[$,\\s]", "", regex=True)` removes every $, comma and space.', '`pd.to_numeric(s, errors="coerce")` turns what it can\'t read into NaN instead of failing.'],
  }),
  q({
    n: 6, title: 'Work with dates', slug: 'date-parts', topic: 'dates',
    summary: 'Parse a date column and pull out the year, month and day of the week with .dt.',
    question: 'Write a function that adds date parts to a table of sales.',
    details: [
      'Write `add_date_parts(df)` that returns a new DataFrame where `date` (text like `"2026-03-14"`) holds real dates',
      'Add the columns `year`, `month` (1–12) and `weekday` (the day name, e.g. `"Saturday"`), in that order, after the existing columns',
      'No loops: use `pd.to_datetime` and the `.dt` accessor',
    ],
    starter: py`import pandas as pd


def add_date_parts(df):
    out = df.copy()
    return out


df = pd.DataFrame({'date': ['2026-03-14', '2026-12-31'], 'amount': [12.5, 40.0]})
display(add_date_parts(df))`,
    solution: py`import pandas as pd


def add_date_parts(df):
    out = df.copy()
    out['date'] = pd.to_datetime(out['date'])
    out['year'] = out['date'].dt.year
    out['month'] = out['date'].dt.month
    out['weekday'] = out['date'].dt.day_name()
    return out


df = pd.DataFrame({'date': ['2026-03-14', '2026-12-31'], 'amount': [12.5, 40.0]})
display(add_date_parts(df))`,
    tests: [
      test('Adds year, month and weekday', py`_has('add_date_parts')
_r = add_date_parts(_pd.DataFrame({'date': ['2026-03-14', '2026-12-31', '2027-01-01'], 'amount': [12.5, 40.0, 3.0]}))
_df(_r.drop(columns='date'), {'amount': [12.5, 40.0, 3.0], 'year': [2026, 2026, 2027], 'month': [3, 12, 1], 'weekday': ['Saturday', 'Thursday', 'Friday']}, 'add_date_parts(df)')`),
      test('date holds real dates', py`_r = add_date_parts(_pd.DataFrame({'date': ['2026-03-14'], 'amount': [1.0]}))
assert _pd.api.types.is_datetime64_any_dtype(_r['date']), 'date should be converted with pd.to_datetime, got ' + str(_r['date'].dtype)`),
      test('No loops', py`_no_loops('add_date_parts')`),
    ],
    hints: ['`pd.to_datetime(column)` parses text into dates.', 'Then `column.dt.year`, `.dt.month` and `.dt.day_name()`.'],
  }),
  q({
    n: 7, title: 'Join two tables', slug: 'merge-tables', topic: 'joining',
    summary: 'Combine orders with customer details using merge, keeping orders that have no match.',
    question: 'Write a function that adds the customer name to every order.',
    details: [
      'Write `orders_with_names(orders, customers)` that joins the two tables on `customer_id`',
      'Keep **every order**, even when its customer is missing from `customers` (a left join); their `name` becomes `"Unknown"`',
      'Result columns: `order_id`, `customer_id`, `amount`, `name`, in the order of `orders`',
    ],
    starter: py`import pandas as pd


def orders_with_names(orders, customers):
    return orders.merge(customers, on='customer_id')


orders = pd.DataFrame({'order_id': [1, 2, 3], 'customer_id': [10, 11, 99], 'amount': [5.0, 8.0, 2.5]})
customers = pd.DataFrame({'customer_id': [10, 11], 'name': ['Abel', 'Hana']})
display(orders_with_names(orders, customers))`,
    solution: py`import pandas as pd


def orders_with_names(orders, customers):
    joined = orders.merge(customers[['customer_id', 'name']], on='customer_id', how='left')
    joined['name'] = joined['name'].fillna('Unknown')
    return joined


orders = pd.DataFrame({'order_id': [1, 2, 3], 'customer_id': [10, 11, 99], 'amount': [5.0, 8.0, 2.5]})
customers = pd.DataFrame({'customer_id': [10, 11], 'name': ['Abel', 'Hana']})
display(orders_with_names(orders, customers))`,
    tests: [
      test('Every order keeps its row', py`_has('orders_with_names')
_o = _pd.DataFrame({'order_id': [1, 2, 3, 4], 'customer_id': [10, 11, 99, 10], 'amount': [5.0, 8.0, 2.5, 1.0]})
_c = _pd.DataFrame({'customer_id': [11, 10, 12], 'name': ['Hana', 'Abel', 'Sara'], 'city': ['Adama', 'Bole', 'Hawassa']})
_df(orders_with_names(_o, _c), {'order_id': [1, 2, 3, 4], 'customer_id': [10, 11, 99, 10], 'amount': [5.0, 8.0, 2.5, 1.0], 'name': ['Abel', 'Hana', 'Unknown', 'Abel']}, 'orders_with_names')`),
    ],
    hints: ['`orders.merge(customers, on="customer_id", how="left")` keeps every order.', 'Select only the columns you need from `customers` before merging, so `city` doesn\'t come along.'],
  }),
  q({
    n: 8, title: 'Stack tables', slug: 'concat-tables', topic: 'joining', minutes: 10,
    summary: 'Put monthly tables with the same columns under each other with concat.',
    question: 'Write a function that combines a list of monthly sales tables into one.',
    details: [
      'Write `combine_months(tables)` where `tables` is a dictionary like `{"Jan": df1, "Feb": df2}`',
      'Return one DataFrame with a `month` column first, then the original columns, months in the order given',
      'Number the rows from 0',
    ],
    example: py`combined = combine_months({'Jan': jan, 'Feb': feb})
print(combined['month'].tolist())   # ['Jan', 'Jan', 'Feb']`,
    starter: py`import pandas as pd


def combine_months(tables):
    return pd.concat(tables.values())


jan = pd.DataFrame({'product': ['tea', 'coffee'], 'amount': [10.0, 20.0]})
feb = pd.DataFrame({'product': ['tea'], 'amount': [15.0]})
display(combine_months({'Jan': jan, 'Feb': feb}))`,
    solution: py`import pandas as pd


def combine_months(tables):
    parts = [table.assign(month=month) for month, table in tables.items()]
    combined = pd.concat(parts, ignore_index=True)
    return combined[['month'] + [c for c in combined.columns if c != 'month']]


jan = pd.DataFrame({'product': ['tea', 'coffee'], 'amount': [10.0, 20.0]})
feb = pd.DataFrame({'product': ['tea'], 'amount': [15.0]})
display(combine_months({'Jan': jan, 'Feb': feb}))`,
    tests: [
      test('Month column first, rows in order', py`_has('combine_months')
_j = _pd.DataFrame({'product': ['tea', 'coffee'], 'amount': [10.0, 20.0]})
_f = _pd.DataFrame({'product': ['tea'], 'amount': [15.0]})
_m = _pd.DataFrame({'product': ['bread', 'tea'], 'amount': [3.0, 7.0]})
_df(combine_months({'Jan': _j, 'Feb': _f, 'Mar': _m}), {'month': ['Jan', 'Jan', 'Feb', 'Mar', 'Mar'], 'product': ['tea', 'coffee', 'tea', 'bread', 'tea'], 'amount': [10.0, 20.0, 15.0, 3.0, 7.0]}, 'combine_months', index=True)`),
    ],
    hints: ['`df.assign(month="Jan")` adds the same value to every row.', '`pd.concat(list_of_tables, ignore_index=True)` stacks them and renumbers rows.'],
  }),
  q({
    n: 9, title: 'Pivot table', slug: 'pivot-table', topic: 'reshaping',
    summary: 'Turn a long list of sales into a grid of regions by products.',
    question: 'Write a function that builds a sales grid: one row per region, one column per product.',
    details: [
      'Write `sales_grid(df)` that returns a DataFrame whose index is `region` (A to Z) and whose columns are the products (A to Z)',
      'Each cell is the total `amount` for that region and product; a combination with no sales shows `0`',
      'Use `pivot_table` with `aggfunc="sum"` and `fill_value=0`',
    ],
    starter: py`import pandas as pd


def sales_grid(df):
    return df


df = pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'product': ['tea', 'coffee', 'coffee', 'tea', 'tea', 'tea'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})
display(sales_grid(df))`,
    solution: py`import pandas as pd


def sales_grid(df):
    return df.pivot_table(index='region', columns='product', values='amount', aggfunc='sum', fill_value=0)


df = pd.DataFrame({
    'region': ['North', 'South', 'North', 'East', 'South', 'North'],
    'product': ['tea', 'coffee', 'coffee', 'tea', 'tea', 'tea'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0],
})
display(sales_grid(df))`,
    tests: [
      test('Regions by products', py`_has('sales_grid')
_df(sales_grid(${ORDERS}), _pd.DataFrame({'coffee': [0.0, 15.0, 35.0], 'tea': [40.0, 25.0, 10.0]}, index=['East', 'North', 'South']), 'sales_grid(df)', index=True)`),
    ],
    hints: ['`df.pivot_table(index="region", columns="product", values="amount", aggfunc="sum", fill_value=0)`.', 'pivot_table sorts the rows and columns for you.'],
  }),
  q({
    n: 10, title: 'Wide to long', slug: 'melt', topic: 'reshaping',
    summary: 'Turn one column per term into one row per term with melt: the shape most tools expect.',
    question: 'Write a function that turns a wide grade sheet into a long one.',
    details: [
      'The input has a `student` column and one column per term: `term1`, `term2`, `term3`…',
      'Write `to_long(df)` that returns the columns `student`, `term` and `score`: one row per student and term',
      'Sort by `student` A to Z, then by `term`, and number rows from 0',
    ],
    example: py`wide:  student  term1  term2        long:  student   term  score
       Abel        70     75               Abel   term1     70
                                           Abel   term2     75`,
    starter: py`import pandas as pd


def to_long(df):
    return df


wide = pd.DataFrame({'student': ['Hana', 'Abel'], 'term1': [60, 70], 'term2': [65, 75]})
display(to_long(wide))`,
    solution: py`import pandas as pd


def to_long(df):
    long = df.melt(id_vars='student', var_name='term', value_name='score')
    return long.sort_values(['student', 'term']).reset_index(drop=True)


wide = pd.DataFrame({'student': ['Hana', 'Abel'], 'term1': [60, 70], 'term2': [65, 75]})
display(to_long(wide))`,
    tests: [
      test('One row per student and term', py`_has('to_long')
_w = _pd.DataFrame({'student': ['Hana', 'Abel'], 'term1': [60, 70], 'term2': [65, 75], 'term3': [80, 72]})
_df(to_long(_w), {'student': ['Abel', 'Abel', 'Abel', 'Hana', 'Hana', 'Hana'], 'term': ['term1', 'term2', 'term3', 'term1', 'term2', 'term3'], 'score': [70, 75, 72, 60, 65, 80]}, 'to_long(df)', index=True)`),
    ],
    hints: ['`df.melt(id_vars="student", var_name="term", value_name="score")`.', 'melt lists all of term1 first, then term2: sort afterwards.'],
  }),
  q({
    n: 11, title: 'Bins and labels', slug: 'cut-bins', topic: 'new columns',
    summary: 'Group numbers into ranges, like scores into letter grades, with pd.cut.',
    question: 'Write a function that gives every student a letter grade.',
    details: [
      'Write `add_grades(df)` that returns a new DataFrame with a `grade` column after the others',
      'Scores from 0 up to (not including) 50 get `F`, 50–64 `C`, 65–79 `B`, and 80–100 `A`',
      'No loops or `if` per row: use `pd.cut` with `bins` and `labels` (`right=False` makes each bin include its left edge)',
    ],
    example: py`print(add_grades(df)['grade'].tolist())   # ['B', 'F', 'A', 'C', 'A']`,
    starter: py`import pandas as pd


def add_grades(df):
    return df.assign(grade='?')


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'], 'score': [72, 45, 88, 50, 91]})
display(add_grades(df))`,
    solution: py`import pandas as pd


def add_grades(df):
    grade = pd.cut(df['score'], bins=[0, 50, 65, 80, 101], labels=['F', 'C', 'B', 'A'], right=False)
    return df.assign(grade=grade)


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'], 'score': [72, 45, 88, 50, 91]})
display(add_grades(df))`,
    tests: [
      test('Grades for the class', py`_has('add_grades')
_d = _pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'], 'score': [72, 45, 88, 50, 91]})
_eq(add_grades(_d)['grade'].astype(str).tolist(), ['B', 'F', 'A', 'C', 'A'], 'grades')`),
      test('Edges: 0, 49, 64, 65, 79, 80 and 100', py`_d = _pd.DataFrame({'score': [0, 49, 64, 65, 79, 80, 100]})
_eq(add_grades(_d)['grade'].astype(str).tolist(), ['F', 'F', 'C', 'B', 'B', 'A', 'A'], 'grades at the edges')`),
      test('Leaves the original unchanged', py`_unchanged(add_grades, _pd.DataFrame({'score': [10, 90]}))`),
      test('No loops', py`_no_loops('add_grades')`),
    ],
    hints: ['`pd.cut(scores, bins=[0, 50, 65, 80, 101], labels=["F", "C", "B", "A"], right=False)`.', 'With `right=False`, the bin [50, 65) includes 50 but not 65. The last edge is 101 so that 100 is included.'],
  }),
  q({
    n: 12, title: 'Map codes to names', slug: 'map-codes', topic: 'new columns', minutes: 10,
    summary: 'Replace short codes with readable names using a dictionary and .map.',
    question: 'Write a function that turns status codes into readable labels.',
    details: [
      'Write `label_status(df)` that returns a new DataFrame with a `status_label` column',
      'Codes: `"P"` → `"Paid"`, `"S"` → `"Shipped"`, `"R"` → `"Refunded"`; any other code (or a missing one) → `"Other"`',
      'Also add a column `is_open` that is `True` for Paid orders only',
      'No loops: use `.map(dictionary)`, then fill the gaps',
    ],
    starter: py`import pandas as pd

LABELS = {'P': 'Paid', 'S': 'Shipped', 'R': 'Refunded'}


def label_status(df):
    return df


df = pd.DataFrame({'order_id': [1, 2, 3, 4], 'status': ['P', 'S', 'X', 'R']})
display(label_status(df))`,
    solution: py`import pandas as pd

LABELS = {'P': 'Paid', 'S': 'Shipped', 'R': 'Refunded'}


def label_status(df):
    label = df['status'].map(LABELS).fillna('Other')
    return df.assign(status_label=label, is_open=label == 'Paid')


df = pd.DataFrame({'order_id': [1, 2, 3, 4], 'status': ['P', 'S', 'X', 'R']})
display(label_status(df))`,
    tests: [
      test('Labels and open flag', py`_has('label_status')
_d = _pd.DataFrame({'order_id': [1, 2, 3, 4, 5], 'status': ['P', 'S', 'X', 'R', None]})
_df(label_status(_d), {'order_id': [1, 2, 3, 4, 5], 'status': ['P', 'S', 'X', 'R', None], 'status_label': ['Paid', 'Shipped', 'Other', 'Refunded', 'Other'], 'is_open': [True, False, False, False, False]}, 'label_status(df)')`),
      test('Leaves the original unchanged', py`_unchanged(label_status, _pd.DataFrame({'order_id': [1], 'status': ['P']}))`),
      test('No loops', py`_no_loops('label_status')`),
    ],
    hints: ['`df["status"].map(LABELS)` looks each code up; unknown codes become NaN.', '`.fillna("Other")` fills them. A comparison like `label == "Paid"` gives a True/False column.'],
  }),
  q({
    n: 13, title: 'Top in each group', slug: 'top-per-group', topic: 'groupby',
    summary: 'Find the best few rows of every group: sort once, then take the head of each group.',
    question: 'Write a function that returns the top n products by sales in each category.',
    details: [
      'Write `top_per_category(df, n)` that keeps the `n` products with the highest `sales` in each `category`',
      'Sort the result by `category` A to Z, then `sales` highest first; number rows from 0',
      'No loops over the categories: sort, then `groupby(...).head(n)`',
    ],
    starter: py`import pandas as pd


def top_per_category(df, n):
    return df.sort_values('sales', ascending=False).head(n)


df = pd.DataFrame({
    'category': ['drinks', 'drinks', 'food', 'drinks', 'food', 'food'],
    'product': ['tea', 'coffee', 'bread', 'juice', 'cake', 'soup'],
    'sales': [120, 300, 80, 90, 150, 60],
})
display(top_per_category(df, 2))`,
    solution: py`import pandas as pd


def top_per_category(df, n):
    ordered = df.sort_values(['category', 'sales'], ascending=[True, False])
    return ordered.groupby('category').head(n).reset_index(drop=True)


df = pd.DataFrame({
    'category': ['drinks', 'drinks', 'food', 'drinks', 'food', 'food'],
    'product': ['tea', 'coffee', 'bread', 'juice', 'cake', 'soup'],
    'sales': [120, 300, 80, 90, 150, 60],
})
display(top_per_category(df, 2))`,
    tests: [
      test('Top 2 per category', py`_has('top_per_category')
_d = _pd.DataFrame({'category': ['drinks', 'drinks', 'food', 'drinks', 'food', 'food', 'home'],
    'product': ['tea', 'coffee', 'bread', 'juice', 'cake', 'soup', 'lamp'], 'sales': [120, 300, 80, 90, 150, 60, 40]})
_df(top_per_category(_d, 2), {'category': ['drinks', 'drinks', 'food', 'food', 'home'], 'product': ['coffee', 'tea', 'cake', 'bread', 'lamp'], 'sales': [300, 120, 150, 80, 40]}, 'top_per_category(df, 2)', index=True)`),
      test('Top 1 per category', py`_d = _pd.DataFrame({'category': ['a', 'b', 'a'], 'product': ['x', 'y', 'z'], 'sales': [1, 2, 3]})
_eq(top_per_category(_d, 1)['product'].tolist(), ['z', 'y'], 'top_per_category(df, 1)')`),
      test('No loops', py`_no_loops('top_per_category')`),
    ],
    hints: ['Sort by both columns first: `sort_values(["category", "sales"], ascending=[True, False])`.', '`groupby("category").head(n)` keeps the first n rows of each group, in the current order.'],
  }),
  q({
    n: 14, title: 'Share of the group', slug: 'groupby-transform', topic: 'groupby',
    summary: 'Compare each row with its group total using transform, which keeps one value per row.',
    question: 'Write a function that adds each sale\'s share of its region\'s total.',
    details: [
      'Write `add_share(df)` that returns a new DataFrame with two extra columns:',
      '`region_total`: the total `amount` of the row\'s region, repeated on every row of that region',
      '`share`: `amount / region_total`, rounded to 3 decimals',
      'Rows keep their original order. Use `groupby(...)["amount"].transform("sum")`',
    ],
    starter: py`import pandas as pd


def add_share(df):
    totals = df.groupby('region')['amount'].sum()
    return df.assign(region_total=totals)


df = pd.DataFrame({'region': ['North', 'South', 'North'], 'amount': [20.0, 35.0, 60.0]})
display(add_share(df))`,
    solution: py`import pandas as pd


def add_share(df):
    totals = df.groupby('region')['amount'].transform('sum')
    return df.assign(region_total=totals, share=(df['amount'] / totals).round(3))


df = pd.DataFrame({'region': ['North', 'South', 'North'], 'amount': [20.0, 35.0, 60.0]})
display(add_share(df))`,
    tests: [
      test('Totals and shares per row', py`_has('add_share')
_r = add_share(${ORDERS})
_df(_r, {'region': ['North', 'South', 'North', 'East', 'South', 'North'], 'product': ['tea', 'coffee', 'coffee', 'tea', 'tea', 'tea'],
    'amount': [20.0, 35.0, 15.0, 40.0, 10.0, 5.0], 'region_total': [40.0, 45.0, 40.0, 40.0, 45.0, 40.0], 'share': [0.5, 0.778, 0.375, 1.0, 0.222, 0.125]}, 'add_share(df)', index=True)`),
      test('Leaves the original unchanged', py`_unchanged(add_share, _pd.DataFrame({'region': ['a', 'a'], 'amount': [1.0, 3.0]}))`),
    ],
    hints: ['`groupby().sum()` gives one row per group; `groupby().transform("sum")` gives one value per original row.', 'Divide two columns of the same length directly: `df["amount"] / totals`.'],
  }),
  q({
    n: 15, title: 'Running totals and changes', slug: 'cumsum-diff', topic: 'time series',
    summary: 'Add a running total and the change from the previous day with cumsum and diff.',
    question: 'Write a function that adds a running total and a day-to-day change to daily sales.',
    details: [
      'Write `with_running_total(df)` that sorts the rows by `date` (oldest first) and returns a new DataFrame with:',
      '`running_total`: the sum of `amount` up to and including that day',
      '`change`: `amount` minus the previous day\'s amount (the first day has no previous day, so it is `NaN`)',
      'Number rows from 0',
    ],
    starter: py`import pandas as pd


def with_running_total(df):
    return df


df = pd.DataFrame({'date': pd.to_datetime(['2026-03-02', '2026-03-01', '2026-03-03']), 'amount': [30.0, 10.0, 25.0]})
display(with_running_total(df))`,
    solution: py`import pandas as pd


def with_running_total(df):
    out = df.sort_values('date').reset_index(drop=True)
    out['running_total'] = out['amount'].cumsum()
    out['change'] = out['amount'].diff()
    return out


df = pd.DataFrame({'date': pd.to_datetime(['2026-03-02', '2026-03-01', '2026-03-03']), 'amount': [30.0, 10.0, 25.0]})
display(with_running_total(df))`,
    tests: [
      test('Sorted, running total and change', py`_has('with_running_total')
_d = _pd.DataFrame({'date': _pd.to_datetime(['2026-03-02', '2026-03-01', '2026-03-04', '2026-03-03']), 'amount': [30.0, 10.0, 5.0, 25.0]})
_df(with_running_total(_d), {'date': _pd.to_datetime(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04']), 'amount': [10.0, 30.0, 25.0, 5.0],
    'running_total': [10.0, 40.0, 65.0, 70.0], 'change': [_np.nan, 20.0, -5.0, -20.0]}, 'with_running_total(df)', index=True)`),
      test('Leaves the original unchanged', py`_unchanged(with_running_total, _pd.DataFrame({'date': _pd.to_datetime(['2026-01-02', '2026-01-01']), 'amount': [1.0, 2.0]}))`),
    ],
    hints: ['Sort first: running totals only make sense in date order.', '`.cumsum()` adds up as it goes; `.diff()` subtracts the previous value.'],
  }),
];
