/** pandas Advanced level, questions 1–10: windows, resampling, ranking, as-of joins, sessions, outliers, one-hot tags, cohorts and a capstone report. */
import { py, question, test } from './build';
import type { PdSpec } from './build';

const q = (s: PdSpec) => question('Advanced', s);

export const advanced = [
  q({
    n: 1, title: 'Moving average per store', slug: 'rolling-per-group', topic: 'time series',
    summary: 'Smooth daily sales with a rolling mean, computed separately for each store.',
    question: 'Write a function that adds a moving average of sales for each store.',
    details: [
      'Write `add_rolling(df, window)` that sorts by `store`, then `date`, and adds a column `rolling`: the mean of the last `window` days of `sales` **for that store**',
      'The first `window - 1` days of each store have no full window, so they are `NaN`',
      'A store\'s average must never include another store\'s days. Number rows from 0',
    ],
    example: py`df.groupby('store')['sales'].transform(lambda s: s.rolling(3).mean())`,
    starter: py`import pandas as pd


def add_rolling(df, window):
    out = df.sort_values(['store', 'date']).reset_index(drop=True)
    out['rolling'] = out['sales'].rolling(window).mean()
    return out


df = pd.DataFrame({
    'store': ['A', 'A', 'A', 'B', 'B', 'B'],
    'date': pd.to_datetime(['2026-03-01', '2026-03-02', '2026-03-03'] * 2),
    'sales': [10.0, 20.0, 30.0, 5.0, 15.0, 25.0],
})
display(add_rolling(df, 2))`,
    solution: py`import pandas as pd


def add_rolling(df, window):
    out = df.sort_values(['store', 'date']).reset_index(drop=True)
    out['rolling'] = out.groupby('store')['sales'].transform(lambda s: s.rolling(window).mean())
    return out


df = pd.DataFrame({
    'store': ['A', 'A', 'A', 'B', 'B', 'B'],
    'date': pd.to_datetime(['2026-03-01', '2026-03-02', '2026-03-03'] * 2),
    'sales': [10.0, 20.0, 30.0, 5.0, 15.0, 25.0],
})
display(add_rolling(df, 2))`,
    tests: [
      test('Window of 2, per store', py`_has('add_rolling')
_d = _pd.DataFrame({'store': ['B', 'A', 'A', 'B', 'A', 'A', 'B'],
    'date': _pd.to_datetime(['2026-03-01', '2026-03-03', '2026-03-01', '2026-03-02', '2026-03-02', '2026-03-04', '2026-03-03']),
    'sales': [5.0, 30.0, 10.0, 15.0, 20.0, 40.0, 25.0]})
_r = add_rolling(_d, 2)
_eq(_r['store'].tolist(), ['A'] * 4 + ['B'] * 3, 'store order')
_series(_r['rolling'], [_np.nan, 15.0, 25.0, 35.0, _np.nan, 10.0, 20.0], 'rolling', index=False)`),
      test('Window of 3', py`_d = _pd.DataFrame({'store': ['A'] * 4, 'date': _pd.date_range('2026-01-01', periods=4), 'sales': [3.0, 6.0, 9.0, 12.0]})
_series(add_rolling(_d, 3)['rolling'], [_np.nan, _np.nan, 6.0, 9.0], 'rolling', index=False)`),
    ],
    hints: ['A plain `.rolling(window)` on the whole column would mix the end of store A with the start of store B.', '`groupby("store")["sales"].transform(lambda s: s.rolling(window).mean())` rolls inside each store and keeps one value per row.'],
  }),
  q({
    n: 2, title: 'Monthly totals', slug: 'resample-monthly', topic: 'time series',
    summary: 'Turn daily records into monthly totals with resample, including months with no sales.',
    question: 'Write a function that returns total sales per calendar month.',
    details: [
      'Write `monthly_totals(df)` that returns a Series: the index is the **first day** of each month, the value the total `amount`',
      'Months between the first and last sale with no sales at all show `0`',
      'Use `set_index("date")` and `resample("MS")` (MS = month start; pandas 3 uses "ME" for month end)',
    ],
    example: py`print(monthly_totals(df))
# 2026-01-01    30.0
# 2026-02-01     0.0
# 2026-03-01     5.0`,
    starter: py`import pandas as pd


def monthly_totals(df):
    return df.groupby(df['date'].dt.month)['amount'].sum()


df = pd.DataFrame({'date': pd.to_datetime(['2026-01-05', '2026-01-20', '2026-03-02']), 'amount': [10.0, 20.0, 5.0]})
print(monthly_totals(df))`,
    solution: py`import pandas as pd


def monthly_totals(df):
    return df.set_index('date')['amount'].resample('MS').sum()


df = pd.DataFrame({'date': pd.to_datetime(['2026-01-05', '2026-01-20', '2026-03-02']), 'amount': [10.0, 20.0, 5.0]})
print(monthly_totals(df))`,
    tests: [
      test('Totals per month, empty months as 0', py`_has('monthly_totals')
_d = _pd.DataFrame({'date': _pd.to_datetime(['2026-03-02', '2026-01-05', '2026-01-20', '2026-04-30']), 'amount': [5.0, 10.0, 20.0, 1.5]})
_series(monthly_totals(_d), _pd.Series([30.0, 0.0, 5.0, 1.5], index=_pd.to_datetime(['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'])), 'monthly_totals(df)')`),
      test('Crosses a year', py`_d = _pd.DataFrame({'date': _pd.to_datetime(['2025-12-31', '2026-01-01']), 'amount': [1.0, 2.0]})
_series(monthly_totals(_d), _pd.Series([1.0, 2.0], index=_pd.to_datetime(['2025-12-01', '2026-01-01'])), 'monthly_totals(df)')`),
    ],
    hints: ['Grouping by `dt.month` mixes up years and skips empty months.', '`resample` needs dates in the index: `df.set_index("date")["amount"].resample("MS").sum()`.'],
  }),
  q({
    n: 3, title: 'Year-over-year growth', slug: 'yearly-growth', topic: 'time series', minutes: 15,
    summary: 'Total sales per year and the percentage change from the year before.',
    question: 'Write a function that reports yearly sales and growth.',
    details: [
      'Write `yearly_growth(df)` that returns a DataFrame with the columns `year`, `total` and `growth_pct`, one row per year, oldest first',
      '`growth_pct` is the change from the previous year in percent, rounded to 1 decimal; the first year has none (`NaN`)',
      'The years in the data are consecutive. Use `pct_change()`',
    ],
    example: py`#    year  total  growth_pct
# 0  2024  100.0         NaN
# 1  2025  150.0        50.0`,
    starter: py`import pandas as pd


def yearly_growth(df):
    totals = df.groupby(df['date'].dt.year)['amount'].sum()
    return totals


df = pd.DataFrame({'date': pd.to_datetime(['2024-05-01', '2025-02-01', '2025-09-01']), 'amount': [100.0, 90.0, 60.0]})
display(yearly_growth(df))`,
    solution: py`import pandas as pd


def yearly_growth(df):
    totals = df.groupby(df['date'].dt.year)['amount'].sum()
    out = totals.rename_axis('year').reset_index(name='total')
    out['growth_pct'] = (out['total'].pct_change() * 100).round(1)
    return out


df = pd.DataFrame({'date': pd.to_datetime(['2024-05-01', '2025-02-01', '2025-09-01']), 'amount': [100.0, 90.0, 60.0]})
display(yearly_growth(df))`,
    tests: [
      test('Totals and growth per year', py`_has('yearly_growth')
_d = _pd.DataFrame({'date': _pd.to_datetime(['2025-02-01', '2024-05-01', '2025-09-01', '2026-01-10', '2026-06-30']), 'amount': [90.0, 100.0, 60.0, 100.0, 20.0]})
_df(yearly_growth(_d), {'year': [2024, 2025, 2026], 'total': [100.0, 150.0, 120.0], 'growth_pct': [_np.nan, 50.0, -20.0]}, 'yearly_growth(df)')`),
      test('Rounds to 1 decimal', py`_d = _pd.DataFrame({'date': _pd.to_datetime(['2024-01-01', '2025-01-01']), 'amount': [3.0, 4.0]})
_close(yearly_growth(_d)['growth_pct'].iloc[1], 33.3, 'growth from 3 to 4')`),
    ],
    hints: ['Group by `df["date"].dt.year`, then turn the result into a table with `reset_index(name="total")`.', '`pct_change()` gives (this − previous) / previous: multiply by 100 for percent.'],
  }),
  q({
    n: 4, title: 'Rank inside each group', slug: 'rank-in-group', topic: 'groupby', minutes: 15,
    summary: 'Rank salaries within each department, giving equal salaries the same rank.',
    question: 'Write a function that ranks employees by salary inside their department.',
    details: [
      'Write `rank_in_department(df)` that adds a `rank` column: 1 for the highest salary **in that department**',
      'Equal salaries share a rank and the next rank follows without a gap (1, 2, 2, 3): a "dense" rank. `rank` holds whole numbers',
      'Sort by `department` A to Z, then `rank`, then `name` A to Z, and number rows from 0',
    ],
    starter: py`import pandas as pd


def rank_in_department(df):
    out = df.copy()
    out['rank'] = out['salary'].rank(ascending=False)
    return out


df = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas'],
    'department': ['IT', 'IT', 'HR', 'IT'],
    'salary': [5000, 7000, 4000, 5000],
})
display(rank_in_department(df))`,
    solution: py`import pandas as pd


def rank_in_department(df):
    out = df.copy()
    out['rank'] = out.groupby('department')['salary'].rank(method='dense', ascending=False).astype(int)
    return out.sort_values(['department', 'rank', 'name']).reset_index(drop=True)


df = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas'],
    'department': ['IT', 'IT', 'HR', 'IT'],
    'salary': [5000, 7000, 4000, 5000],
})
display(rank_in_department(df))`,
    tests: [
      test('Dense rank per department', py`_has('rank_in_department')
_d = _pd.DataFrame({'name': ['Yonas', 'Hana', 'Sara', 'Abel', 'Liya', 'Dawit'], 'department': ['IT', 'IT', 'HR', 'IT', 'HR', 'IT'], 'salary': [5000, 7000, 4000, 5000, 4500, 3000]})
_df(rank_in_department(_d), {'name': ['Liya', 'Sara', 'Hana', 'Abel', 'Yonas', 'Dawit'], 'department': ['HR', 'HR', 'IT', 'IT', 'IT', 'IT'], 'salary': [4500, 4000, 7000, 5000, 5000, 3000], 'rank': [1, 2, 1, 2, 2, 3]}, 'rank_in_department(df)', index=True)`),
      test('rank is whole numbers', py`_r = rank_in_department(_pd.DataFrame({'name': ['a'], 'department': ['x'], 'salary': [1]}))
assert _pd.api.types.is_integer_dtype(_r['rank']), 'rank should be int, got ' + str(_r['rank'].dtype)`),
    ],
    hints: ['`groupby("department")["salary"].rank(...)` ranks within each department.', '`method="dense"` gives 1, 2, 2, 3; `ascending=False` makes the highest salary 1. rank returns floats: `.astype(int)`.'],
  }),
  q({
    n: 5, title: 'Price at the time of a trade', slug: 'merge-asof', topic: 'joining', minutes: 15,
    summary: 'Match each trade with the latest price quoted before it, using merge_asof.',
    question: 'Write a function that finds the price in force when each trade happened.',
    details: [
      'Write `price_at_trade(trades, quotes)`. `trades` has `time`, `symbol` and `qty`; `quotes` has `time`, `symbol` and `price`',
      'For each trade, take the most recent quote **of the same symbol** at or before the trade\'s time',
      'Trades with no earlier quote get `NaN`. Return the trade columns plus `price`, in time order, numbered from 0',
    ],
    starter: py`import pandas as pd


def price_at_trade(trades, quotes):
    return trades.merge(quotes, on=['time', 'symbol'], how='left')


t = pd.to_datetime
trades = pd.DataFrame({'time': t(['09:00:03', '09:00:07']), 'symbol': ['ABC', 'ABC'], 'qty': [100, 50]})
quotes = pd.DataFrame({'time': t(['09:00:01', '09:00:05']), 'symbol': ['ABC', 'ABC'], 'price': [10.0, 10.5]})
display(price_at_trade(trades, quotes))`,
    solution: py`import pandas as pd


def price_at_trade(trades, quotes):
    return pd.merge_asof(trades.sort_values('time'), quotes.sort_values('time'), on='time', by='symbol')


t = pd.to_datetime
trades = pd.DataFrame({'time': t(['09:00:03', '09:00:07']), 'symbol': ['ABC', 'ABC'], 'qty': [100, 50]})
quotes = pd.DataFrame({'time': t(['09:00:01', '09:00:05']), 'symbol': ['ABC', 'ABC'], 'price': [10.0, 10.5]})
display(price_at_trade(trades, quotes))`,
    tests: [
      test('Latest earlier quote of the same symbol', py`_has('price_at_trade')
_t = lambda xs: _pd.to_datetime(['2026-05-04 ' + x for x in xs])
_tr = _pd.DataFrame({'time': _t(['09:00:07', '09:00:03', '09:00:05', '09:00:00']), 'symbol': ['ABC', 'ABC', 'XYZ', 'ABC'], 'qty': [50, 100, 10, 5]})
_qu = _pd.DataFrame({'time': _t(['09:00:01', '09:00:05', '09:00:02', '09:00:06']), 'symbol': ['ABC', 'ABC', 'XYZ', 'XYZ'], 'price': [10.0, 10.5, 99.0, 98.0]})
_df(price_at_trade(_tr, _qu), {'time': _t(['09:00:00', '09:00:03', '09:00:05', '09:00:07']), 'symbol': ['ABC', 'ABC', 'XYZ', 'ABC'], 'qty': [5, 100, 10, 50], 'price': [_np.nan, 10.0, 99.0, 10.5]}, 'price_at_trade', index=True)`),
      test('A quote at the same moment counts', py`_t = _pd.to_datetime
_r = price_at_trade(_pd.DataFrame({'time': _t(['2026-01-01 10:00']), 'symbol': ['A'], 'qty': [1]}), _pd.DataFrame({'time': _t(['2026-01-01 10:00']), 'symbol': ['A'], 'price': [7.0]}))
_close(_r['price'].iloc[0], 7.0, 'price')`),
    ],
    hints: ['An exact merge only matches when the times are identical, which they almost never are.', '`pd.merge_asof(left, right, on="time", by="symbol")` finds the nearest earlier row. Both tables must be sorted by `time` first.'],
  }),
  q({
    n: 6, title: 'Split visits into sessions', slug: 'sessionize', topic: 'time series', minutes: 20,
    summary: 'Number each user\'s visits by session: a new session starts after 30 minutes of quiet.',
    question: 'Write a function that groups page views into sessions.',
    details: [
      'Write `add_sessions(df, gap_minutes=30)` for a table with `user` and `time` columns',
      'Sort by `user`, then `time`. Each user\'s first view starts session `1`; a view **more than** `gap_minutes` after the user\'s previous view starts the next session (2, 3…)',
      'Add the column `session` (whole numbers) and number rows from 0',
      'No loops: `diff()` per user, compare with a `pd.Timedelta`, then `cumsum()` per user',
    ],
    starter: py`import pandas as pd


def add_sessions(df, gap_minutes=30):
    out = df.sort_values(['user', 'time']).reset_index(drop=True)
    out['session'] = 1
    return out


t = pd.to_datetime
views = pd.DataFrame({'user': ['a', 'a', 'a'], 'time': t(['2026-05-04 09:00', '2026-05-04 09:10', '2026-05-04 11:00'])})
display(add_sessions(views))`,
    solution: py`import pandas as pd


def add_sessions(df, gap_minutes=30):
    out = df.sort_values(['user', 'time']).reset_index(drop=True)
    gap = out.groupby('user')['time'].diff()
    starts = gap.isna() | (gap > pd.Timedelta(minutes=gap_minutes))
    out['session'] = starts.astype(int).groupby(out['user']).cumsum()
    return out


t = pd.to_datetime
views = pd.DataFrame({'user': ['a', 'a', 'a'], 'time': t(['2026-05-04 09:00', '2026-05-04 09:10', '2026-05-04 11:00'])})
display(add_sessions(views))`,
    tests: [
      test('Sessions per user', py`_has('add_sessions')
_t = lambda xs: _pd.to_datetime(['2026-05-04 ' + x for x in xs])
_d = _pd.DataFrame({'user': ['b', 'a', 'a', 'b', 'a', 'a', 'b'], 'time': _t(['09:00', '09:00', '09:10', '09:20', '11:00', '11:30', '10:00'])})
_r = add_sessions(_d)
_eq(_r['user'].tolist(), ['a', 'a', 'a', 'a', 'b', 'b', 'b'], 'user order')
_eq(_r['session'].tolist(), [1, 1, 2, 2, 1, 1, 2], 'sessions')`),
      test('Exactly 30 minutes is the same session', py`_d = _pd.DataFrame({'user': ['a', 'a'], 'time': _pd.to_datetime(['2026-01-01 09:00', '2026-01-01 09:30'])})
_eq(add_sessions(_d)['session'].tolist(), [1, 1], 'sessions')`),
      test('Another gap length', py`_d = _pd.DataFrame({'user': ['a'] * 3, 'time': _pd.to_datetime(['2026-01-01 09:00', '2026-01-01 09:06', '2026-01-01 09:10'])})
_eq(add_sessions(_d, 5)['session'].tolist(), [1, 2, 2], 'add_sessions(df, 5)')`),
      test('No loops', py`_no_loops('add_sessions')`),
    ],
    hints: ['`groupby("user")["time"].diff()` is the time since the same user\'s previous view; it is NaT for their first view.', 'Mark where a session starts (True/False), then a running count of starts per user is the session number: `starts.astype(int).groupby(out["user"]).cumsum()`.'],
  }),
  q({
    n: 7, title: 'Outliers per category', slug: 'iqr-outliers', topic: 'cleaning', minutes: 15,
    summary: 'Flag unusual prices with the 1.5 × IQR rule, measured inside each category.',
    question: 'Write a function that flags prices that are unusual for their category.',
    details: [
      'Write `flag_outliers(df)` that adds a column `outlier` (True/False) to a table with `category` and `price`',
      'For each category, find Q1 and Q3 (the 25th and 75th percentiles of its prices) and IQR = Q3 − Q1',
      'A price is an outlier when it is below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR **of its own category**',
      'Rows keep their order; `df` is not changed',
    ],
    starter: py`import pandas as pd


def flag_outliers(df):
    return df.assign(outlier=False)


df = pd.DataFrame({'category': ['a'] * 5 + ['b'] * 4, 'price': [10, 11, 12, 13, 100, 1, 2, 3, 4]})
display(flag_outliers(df))`,
    solution: py`import pandas as pd


def flag_outliers(df):
    prices = df.groupby('category')['price']
    q1 = prices.transform(lambda s: s.quantile(0.25))
    q3 = prices.transform(lambda s: s.quantile(0.75))
    iqr = q3 - q1
    outlier = (df['price'] < q1 - 1.5 * iqr) | (df['price'] > q3 + 1.5 * iqr)
    return df.assign(outlier=outlier)


df = pd.DataFrame({'category': ['a'] * 5 + ['b'] * 4, 'price': [10, 11, 12, 13, 100, 1, 2, 3, 4]})
display(flag_outliers(df))`,
    tests: [
      test('Flags per category', py`_has('flag_outliers')
_d = _pd.DataFrame({'category': ['a', 'c', 'a', 'b', 'a', 'c', 'a', 'b', 'a', 'b', 'c', 'b', 'c'],
    'price': [10, 1000, 11, 1, 12, 1010, 13, 2, 100, 3, 1020, 4, 1030]})
_eq(flag_outliers(_d)['outlier'].tolist(), [False] * 8 + [True] + [False] * 4, 'outlier flags')`),
      test('Low outliers too', py`_d = _pd.DataFrame({'category': ['x'] * 5, 'price': [50, 51, 52, 53, 1]})
_eq(flag_outliers(_d)['outlier'].tolist(), [False, False, False, False, True], 'outlier flags')`),
      test('Leaves the original unchanged', py`_unchanged(flag_outliers, _pd.DataFrame({'category': ['a', 'a'], 'price': [1, 2]}))`),
    ],
    hints: ['Compare each price with its own category\'s numbers: `groupby("category")["price"].transform(...)` gives them one per row.', '`s.quantile(0.25)` is Q1 of a Series.'],
  }),
  q({
    n: 8, title: 'Tags to columns', slug: 'tags-one-hot', topic: 'reshaping', minutes: 15,
    summary: 'Split comma-separated tags into rows with explode, then into 0/1 columns with crosstab.',
    question: 'Write a function that turns a tags column into one 0/1 column per tag.',
    details: [
      'The input has `post_id` and `tags`, e.g. `"python, Data,python"`',
      'Write `tag_matrix(df)` that returns a DataFrame indexed by `post_id`, with one column per tag (lower case, spaces trimmed, A to Z)',
      'A cell is `1` if the post has that tag and `0` if not; a tag listed twice in one post still counts as `1`',
      'This 0/1 layout is called one-hot encoding, and it is how most machine-learning models want categories',
    ],
    starter: py`import pandas as pd


def tag_matrix(df):
    return df


posts = pd.DataFrame({'post_id': [1, 2], 'tags': ['python, Data,python', 'sql']})
display(tag_matrix(posts))`,
    solution: py`import pandas as pd


def tag_matrix(df):
    tags = df.assign(tag=df['tags'].str.split(',')).explode('tag', ignore_index=True)
    tags['tag'] = tags['tag'].str.strip().str.lower()
    return pd.crosstab(tags['post_id'], tags['tag']).clip(upper=1)


posts = pd.DataFrame({'post_id': [1, 2], 'tags': ['python, Data,python', 'sql']})
display(tag_matrix(posts))`,
    tests: [
      test('One column per tag', py`_has('tag_matrix')
_p = _pd.DataFrame({'post_id': [3, 1, 2], 'tags': ['SQL', 'python, Data,python', 'data ,sql, pandas']})
_df(tag_matrix(_p), _pd.DataFrame({'data': [1, 1, 0], 'pandas': [0, 1, 0], 'python': [1, 0, 0], 'sql': [0, 1, 1]}, index=[1, 2, 3]), 'tag_matrix(posts)', index=True)`),
    ],
    hints: ['`.str.split(",")` gives a list per row; `.explode("tag", ignore_index=True)` turns each list item into its own row with a fresh index (without it, rows from one post share an index label, which crosstab refuses).', '`pd.crosstab(rows, columns)` counts each pair; `.clip(upper=1)` turns 2s into 1s.'],
  }),
  q({
    n: 9, title: 'Customer retention by cohort', slug: 'retention-cohorts', topic: 'analysis', minutes: 25,
    summary: 'Build the classic cohort table: of the customers who started in a month, how many came back 1, 2, 3 months later.',
    question: 'Write a function that builds a monthly retention table.',
    details: [
      'The input has `customer` and `date` (one row per purchase)',
      'A customer\'s **cohort** is the month of their first purchase, written `"YYYY-MM"`',
      'For each purchase, its **month number** is how many calendar months after the cohort month it happened (0 for the first month)',
      'Write `retention(df)` that returns a DataFrame indexed by cohort (oldest first), with columns `0, 1, 2…` (whole numbers): each cell is the number of **different** customers of that cohort who bought in that month number, or `0`',
    ],
    example: py`#          0  1  2  3
# 2026-01  2  1  1  1
# 2026-02  2  1  0  0`,
    starter: py`import pandas as pd


def retention(df):
    first = df.groupby('customer')['date'].transform('min')
    return df


purchases = pd.DataFrame({
    'customer': ['c1', 'c1', 'c2', 'c3'],
    'date': pd.to_datetime(['2026-01-05', '2026-02-03', '2026-01-15', '2026-02-01']),
})
display(retention(purchases))`,
    solution: py`import pandas as pd


def retention(df):
    first = df.groupby('customer')['date'].transform('min')
    months = df['date'].dt.year * 12 + df['date'].dt.month
    first_months = first.dt.year * 12 + first.dt.month
    table = df.assign(cohort=first.dt.strftime('%Y-%m'), month_number=months - first_months)
    return table.groupby(['cohort', 'month_number'])['customer'].nunique().unstack(fill_value=0)


purchases = pd.DataFrame({
    'customer': ['c1', 'c1', 'c2', 'c3'],
    'date': pd.to_datetime(['2026-01-05', '2026-02-03', '2026-01-15', '2026-02-01']),
})
display(retention(purchases))`,
    tests: [
      test('Cohort table', py`_has('retention')
_d = _pd.DataFrame({'customer': ['c1', 'c2', 'c1', 'c3', 'c1', 'c4', 'c2', 'c3', 'c1'],
    'date': _pd.to_datetime(['2026-01-20', '2026-01-15', '2026-01-05', '2026-02-01', '2026-02-03', '2026-02-20', '2026-03-10', '2026-03-05', '2026-04-01'])})
_df(retention(_d), _pd.DataFrame({0: [2, 2], 1: [1, 1], 2: [1, 0], 3: [1, 0]}, index=['2026-01', '2026-02']), 'retention(df)', index=True)`),
      test('Counts customers, not purchases', py`_d = _pd.DataFrame({'customer': ['c1'] * 4, 'date': _pd.to_datetime(['2026-01-01', '2026-01-02', '2026-02-01', '2026-02-02'])})
_df(retention(_d), _pd.DataFrame({0: [1], 1: [1]}, index=['2026-01']), 'retention(df)', index=True)`),
      test('Month numbers cross a year', py`_d = _pd.DataFrame({'customer': ['c1', 'c1'], 'date': _pd.to_datetime(['2025-12-31', '2026-01-01'])})
_df(retention(_d), _pd.DataFrame({0: [1], 1: [1]}, index=['2025-12']), 'retention(df)', index=True)`),
    ],
    hints: ['`groupby("customer")["date"].transform("min")` gives each row its customer\'s first date.', 'Count months as `year * 12 + month`, so December to January is 1 month.', '`groupby([cohort, month_number])["customer"].nunique().unstack(fill_value=0)` builds the table.'],
  }),
  q({
    n: 10, title: 'Capstone: a monthly report from raw data', slug: 'capstone-report', topic: 'analysis', minutes: 30,
    summary: 'Clean a messy export and turn it into a monthly report by category, start to finish.',
    question: 'Write a function that turns a raw sales export into a monthly report.',
    details: [
      'The raw columns are `"Order ID"`, `"Order Date"`, `"Category"` and `"Amount"`, all as text. Write `monthly_report(raw)` that:',
      'tidies the column names (`order_id`, `order_date`, `category`, `amount`) and keeps the first row of each repeated `order_id`',
      'parses `amount` (`"$1,200.00"` → 1200.0) and `order_date`; rows whose amount or date can\'t be read are dropped',
      'cleans `category` (trimmed, title case: `" drinks"` → `"Drinks"`)',
      'returns one row per month (`"YYYY-MM"`, the index, oldest first) with one column per category (A to Z, total amount, `0` when none), then `total` (the month\'s total) and `top_category` (the category with the highest total that month)',
      '`raw` itself is not changed',
    ],
    example: py`#          Drinks    Food   total top_category
# 2026-01    12.0     4.5    16.5       Drinks
# 2026-02     0.0  1200.0  1200.0         Food`,
    starter: py`import pandas as pd


def monthly_report(raw):
    df = raw.copy()
    # 1. tidy the column names
    # 2. drop repeated order ids
    # 3. parse amount and order_date, drop rows that can't be read
    # 4. clean category
    # 5. pivot by month and category, add total and top_category
    return df


raw = pd.DataFrame({
    'Order ID': ['1', '2', '2', '3'],
    'Order Date': ['2026-01-05', '2026-01-09', '2026-01-09', '2026-02-14'],
    'Category': [' drinks', 'FOOD', 'FOOD', 'food '],
    'Amount': ['$10.00', '$4.50', '$4.50', '$1,200.00'],
})
display(monthly_report(raw))`,
    solution: py`import pandas as pd


def monthly_report(raw):
    df = raw.copy()
    df.columns = df.columns.str.strip().str.lower().str.replace(' ', '_')
    df = df.drop_duplicates('order_id')
    df['amount'] = pd.to_numeric(df['amount'].str.replace(r'[$,\s]', '', regex=True), errors='coerce')
    df['order_date'] = pd.to_datetime(df['order_date'], errors='coerce')
    df = df.dropna(subset=['amount', 'order_date'])
    df['category'] = df['category'].str.strip().str.title()
    df['month'] = df['order_date'].dt.strftime('%Y-%m')

    report = df.pivot_table(index='month', columns='category', values='amount', aggfunc='sum', fill_value=0)
    categories = list(report.columns)
    report['total'] = report[categories].sum(axis=1)
    report['top_category'] = report[categories].idxmax(axis=1)
    return report


raw = pd.DataFrame({
    'Order ID': ['1', '2', '2', '3'],
    'Order Date': ['2026-01-05', '2026-01-09', '2026-01-09', '2026-02-14'],
    'Category': [' drinks', 'FOOD', 'FOOD', 'food '],
    'Amount': ['$10.00', '$4.50', '$4.50', '$1,200.00'],
})
display(monthly_report(raw))`,
    tests: [
      test('The full report', py`_has('monthly_report')
_raw = _pd.DataFrame({'Order ID': ['1', '2', '2', '3', '4', '5', '6', '7'],
    'Order Date': ['2026-01-05', '2026-01-09', '2026-01-09', '2026-01-30', 'not a date', '2026-02-14', '2026-02-20', '2026-03-01'],
    'Category': [' drinks', 'FOOD', 'FOOD', 'Drinks', 'food', 'food ', 'drinks', 'Home'],
    'Amount': ['$10.00', '$4.50', '$4.50', '2', '$3', '$1,200.00', 'oops', '$7.25']})
_df(monthly_report(_raw), _pd.DataFrame({'Drinks': [12.0, 0.0, 0.0], 'Food': [4.5, 1200.0, 0.0], 'Home': [0.0, 0.0, 7.25],
    'total': [16.5, 1200.0, 7.25], 'top_category': ['Drinks', 'Food', 'Home']}, index=['2026-01', '2026-02', '2026-03']), 'monthly_report(raw)', index=True)`),
      test('Leaves the raw table unchanged', py`_unchanged(monthly_report, _pd.DataFrame({'Order ID': ['1'], 'Order Date': ['2026-01-05'], 'Category': [' drinks'], 'Amount': ['$1.00']}))`),
    ],
    hints: ['Build it step by step and `display(df)` after each step to see what changed.', '`pd.to_numeric(..., errors="coerce")` and `pd.to_datetime(..., errors="coerce")` turn unreadable values into NaN/NaT, then one `dropna(subset=[...])` removes them.', 'After the pivot, `report[categories].idxmax(axis=1)` gives the name of the largest column in each row.'],
  }),
];
