/** pandas Easy level, questions 1–15: Series and DataFrames, selecting, filtering, new columns, sorting, summaries, text, CSV and missing values. */
import { py, question, test } from './build';
import type { PdSpec } from './build';

const q = (s: PdSpec) => question('Beginner', s);

/** A small class list used by several questions. */
const SCORES = py`_pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
    'city': ['Addis Ababa', 'Adama', 'Addis Ababa', 'Hawassa', 'Adama'],
    'age': [23, 31, 27, 19, 35],
    'score': [72, 45, 88, 50, 91],
})`;

export const easy = [
  q({
    n: 1, title: 'Your first Series', slug: 'first-series', topic: 'series', minutes: 5,
    summary: 'Make a pandas Series: a column of values with a label for each one.',
    question: 'Write a function that returns the daily visitors of a website as a Series labeled by day.',
    details: [
      'Write `make_visitors()` that returns a Series with the values `120, 95, 143`',
      'Its index (the labels) is `"Mon", "Tue", "Wed"`',
      'Give the Series the name `"visitors"`',
    ],
    example: py`s = make_visitors()
print(s['Tue'])   # 95
print(s.name)     # visitors`,
    starter: py`import pandas as pd


def make_visitors():
    # Return a Series of 120, 95, 143 labeled Mon, Tue, Wed, named "visitors"
    return [120, 95, 143]


print(make_visitors())`,
    solution: py`import pandas as pd


def make_visitors():
    return pd.Series([120, 95, 143], index=['Mon', 'Tue', 'Wed'], name='visitors')


print(make_visitors())`,
    tests: [
      test('Returns a Series', py`_has('make_visitors')
assert isinstance(make_visitors(), _pd.Series), 'make_visitors() should return a pd.Series, not a ' + type(make_visitors()).__name__`),
      test('Values are labeled by day', py`_series(make_visitors(), _pd.Series([120, 95, 143], index=['Mon', 'Tue', 'Wed']), 'make_visitors()')`),
      test('Named "visitors"', py`_eq(make_visitors().name, 'visitors', 'make_visitors().name')`),
    ],
    hints: ['`pd.Series(values, index=labels, name="...")` makes a labeled Series.', 'The index is what you look values up by: `s["Tue"]`.'],
  }),
  q({
    n: 2, title: 'Your first DataFrame', slug: 'first-dataframe', topic: 'dataframes', minutes: 5,
    summary: 'Build a table from a dictionary of columns.',
    question: 'Write a function that returns a table of three people with their name, age and city.',
    details: [
      'Write `make_people()` that returns a DataFrame with the columns `name`, `age` and `city`, in that order',
      'Rows: Abel, 23, Addis Ababa; Hana, 31, Adama; Sara, 27, Hawassa',
      'Build it from a dictionary: each key is a column name, each value a list',
    ],
    example: py`people = make_people()
print(people.shape)   # (3, 3)`,
    starter: py`import pandas as pd


def make_people():
    data = {
        'name': ['Abel', 'Hana', 'Sara'],
    }
    return pd.DataFrame(data)


display(make_people())`,
    solution: py`import pandas as pd


def make_people():
    data = {
        'name': ['Abel', 'Hana', 'Sara'],
        'age': [23, 31, 27],
        'city': ['Addis Ababa', 'Adama', 'Hawassa'],
    }
    return pd.DataFrame(data)


display(make_people())`,
    tests: [
      test('Has the columns name, age, city', py`_has('make_people')
_eq(list(make_people().columns), ['name', 'age', 'city'], 'columns')`),
      test('Holds the three people', py`_df(make_people(), {'name': ['Abel', 'Hana', 'Sara'], 'age': [23, 31, 27], 'city': ['Addis Ababa', 'Adama', 'Hawassa']}, 'make_people()')`),
      test('Ages are numbers', py`assert _pd.api.types.is_integer_dtype(make_people()['age']), 'age should hold numbers like 23, not text like "23"'`),
    ],
    hints: ['`pd.DataFrame({"col": [...], "other": [...]})` makes one column per key.', 'Every list must be the same length: one value per row.'],
  }),
  q({
    n: 3, title: 'Know your table', slug: 'know-your-table', topic: 'dataframes', minutes: 5,
    summary: 'Read the number of rows and columns and the column names of any DataFrame.',
    question: 'Write a function that describes the size of a DataFrame.',
    details: [
      'Write `describe_table(df)` that returns a tuple `(rows, columns, names)`',
      '`rows` and `columns` are whole numbers; `names` is a **list** of the column names',
      'Use `df.shape` and `df.columns`',
    ],
    example: py`df = pd.DataFrame({'a': [1, 2], 'b': [3, 4], 'c': [5, 6]})
print(describe_table(df))   # (2, 3, ['a', 'b', 'c'])`,
    starter: py`import pandas as pd


def describe_table(df):
    # Return (number of rows, number of columns, list of column names)
    return 0, 0, []


df = pd.DataFrame({'a': [1, 2], 'b': [3, 4], 'c': [5, 6]})
print(describe_table(df))`,
    solution: py`import pandas as pd


def describe_table(df):
    rows, columns = df.shape
    return rows, columns, list(df.columns)


df = pd.DataFrame({'a': [1, 2], 'b': [3, 4], 'c': [5, 6]})
print(describe_table(df))`,
    tests: [
      test('A 2 × 3 table', py`_has('describe_table')
_eq(describe_table(_pd.DataFrame({'a': [1, 2], 'b': [3, 4], 'c': [5, 6]})), (2, 3, ['a', 'b', 'c']), 'describe_table')`),
      test('The class list', py`_eq(describe_table(${SCORES}), (5, 4, ['name', 'city', 'age', 'score']), 'describe_table')`),
      test('An empty table with one column', py`_eq(describe_table(_pd.DataFrame({'x': []})), (0, 1, ['x']), 'describe_table')`),
    ],
    hints: ['`df.shape` is a tuple `(rows, columns)`.', '`df.columns` is an Index; `list(df.columns)` turns it into a list.'],
  }),
  q({
    n: 4, title: 'Pick columns', slug: 'pick-columns', topic: 'selecting', minutes: 5,
    summary: 'Select one column as a Series and several columns as a smaller DataFrame.',
    question: 'Write two functions: one returns the score column, the other a table of just names and scores.',
    details: [
      '`scores(df)` returns the `score` column as a **Series**: `df["score"]`',
      '`name_and_score(df)` returns a **DataFrame** with only the `name` and `score` columns, in that order',
      'Note the double brackets: a list of names inside `df[...]` gives a DataFrame',
    ],
    starter: py`import pandas as pd


def scores(df):
    return df


def name_and_score(df):
    return df


df = pd.DataFrame({'name': ['Abel', 'Hana'], 'city': ['Adama', 'Hawassa'], 'score': [72, 45]})
print(scores(df))
display(name_and_score(df))`,
    solution: py`import pandas as pd


def scores(df):
    return df['score']


def name_and_score(df):
    return df[['name', 'score']]


df = pd.DataFrame({'name': ['Abel', 'Hana'], 'city': ['Adama', 'Hawassa'], 'score': [72, 45]})
print(scores(df))
display(name_and_score(df))`,
    tests: [
      test('scores returns the score column', py`_has('scores')
_series(scores(${SCORES}), [72, 45, 88, 50, 91], 'scores(df)', index=False)`),
      test('name_and_score returns two columns', py`_has('name_and_score')
_df(name_and_score(${SCORES}), {'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'], 'score': [72, 45, 88, 50, 91]}, 'name_and_score(df)')`),
    ],
    hints: ['One name gives a Series: `df["score"]`.', 'A list of names gives a DataFrame: `df[["name", "score"]]`.'],
  }),
  q({
    n: 5, title: 'Filter rows', slug: 'filter-rows', topic: 'filtering',
    summary: 'Keep only the rows that meet a condition, with a boolean mask.',
    question: 'Write a function that returns the students who passed.',
    details: [
      'Write `passed(df, mark=50)` that returns the rows whose `score` is **at least** `mark`',
      'Keep all columns and the original order',
      'No loops: compare the whole column at once, `df["score"] >= mark`, and use that mask to pick rows',
    ],
    example: py`print(passed(df)['name'].tolist())        # ['Abel', 'Sara', 'Yonas', 'Liya']
print(passed(df, 80)['name'].tolist())    # ['Sara', 'Liya']`,
    starter: py`import pandas as pd


def passed(df, mark=50):
    return df


df = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
    'score': [72, 45, 88, 50, 91],
})
display(passed(df))`,
    solution: py`import pandas as pd


def passed(df, mark=50):
    return df[df['score'] >= mark]


df = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
    'score': [72, 45, 88, 50, 91],
})
display(passed(df))`,
    tests: [
      test('Pass mark 50 (inclusive)', py`_has('passed')
_eq(passed(${SCORES})['name'].tolist(), ['Abel', 'Sara', 'Yonas', 'Liya'], 'passed(df)')`),
      test('Pass mark 80', py`_eq(passed(${SCORES}, 80)['name'].tolist(), ['Sara', 'Liya'], 'passed(df, 80)')`),
      test('Keeps every column', py`_eq(list(passed(${SCORES}).columns), ['name', 'city', 'age', 'score'], 'columns')`),
      test('No loops', py`_no_loops('passed')`),
    ],
    hints: ['`df["score"] >= 50` gives a Series of True/False, one per row.', '`df[mask]` keeps the rows where the mask is True.'],
  }),
  q({
    n: 6, title: 'Two conditions', slug: 'two-conditions', topic: 'filtering',
    summary: 'Combine conditions with & and |, and learn why each one needs brackets.',
    question: 'Write a function that finds people in a city who are older than an age.',
    details: [
      'Write `in_city_over(df, city, age)` that returns the rows where `city` equals `city` **and** `age` is greater than `age`',
      'Combine the two masks with `&` (and). Python\'s `and` does not work on whole columns',
      'Put each condition in brackets: `(df["city"] == city) & (df["age"] > age)`',
    ],
    example: py`print(in_city_over(df, 'Addis Ababa', 25)['name'].tolist())   # ['Sara']`,
    starter: py`import pandas as pd


def in_city_over(df, city, age):
    return df[df['city'] == city]


df = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
    'city': ['Addis Ababa', 'Adama', 'Addis Ababa', 'Hawassa', 'Adama'],
    'age': [23, 31, 27, 19, 35],
})
display(in_city_over(df, 'Addis Ababa', 25))`,
    solution: py`import pandas as pd


def in_city_over(df, city, age):
    return df[(df['city'] == city) & (df['age'] > age)]


df = pd.DataFrame({
    'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
    'city': ['Addis Ababa', 'Adama', 'Addis Ababa', 'Hawassa', 'Adama'],
    'age': [23, 31, 27, 19, 35],
})
display(in_city_over(df, 'Addis Ababa', 25))`,
    tests: [
      test('Addis Ababa, over 25', py`_has('in_city_over')
_eq(in_city_over(${SCORES}, 'Addis Ababa', 25)['name'].tolist(), ['Sara'], 'in_city_over(df, "Addis Ababa", 25)')`),
      test('Adama, over 30', py`_eq(in_city_over(${SCORES}, 'Adama', 30)['name'].tolist(), ['Hana', 'Liya'], 'in_city_over(df, "Adama", 30)')`),
      test('"Over" means strictly greater', py`_eq(in_city_over(${SCORES}, 'Adama', 31)['name'].tolist(), ['Liya'], 'in_city_over(df, "Adama", 31)')`),
      test('No match gives an empty table', py`_eq(len(in_city_over(${SCORES}, 'Hawassa', 40)), 0, 'rows for Hawassa over 40')`),
    ],
    hints: ['`&` means and, `|` means or, `~` means not.', 'Without brackets Python reads `df["city"] == city & df["age"]` in the wrong order and fails.'],
  }),
  q({
    n: 7, title: 'Add a column', slug: 'add-column', topic: 'new columns',
    summary: 'Calculate a new column from existing ones, without changing the table you were given.',
    question: 'Write a function that adds a total column to an order table.',
    details: [
      'Write `add_total(df)` that returns a **new** DataFrame with an extra column `total` = `price * qty`',
      'Do not change `df` itself: the caller may still need it. Start from `df.copy()` or use `df.assign(...)`',
      'The new column goes at the end',
    ],
    example: py`orders = pd.DataFrame({'item': ['pen', 'book'], 'price': [2.5, 12.0], 'qty': [4, 1]})
print(add_total(orders)['total'].tolist())   # [10.0, 12.0]
print(list(orders.columns))                  # ['item', 'price', 'qty']  (unchanged)`,
    starter: py`import pandas as pd


def add_total(df):
    df['total'] = df['price'] * df['qty']
    return df


orders = pd.DataFrame({'item': ['pen', 'book'], 'price': [2.5, 12.0], 'qty': [4, 1]})
display(add_total(orders))
print(list(orders.columns))`,
    solution: py`import pandas as pd


def add_total(df):
    return df.assign(total=df['price'] * df['qty'])


orders = pd.DataFrame({'item': ['pen', 'book'], 'price': [2.5, 12.0], 'qty': [4, 1]})
display(add_total(orders))
print(list(orders.columns))`,
    tests: [
      test('Adds total = price × qty', py`_has('add_total')
_o = _pd.DataFrame({'item': ['pen', 'book', 'bag'], 'price': [2.5, 12.0, 30.0], 'qty': [4, 1, 2]})
_df(add_total(_o), {'item': ['pen', 'book', 'bag'], 'price': [2.5, 12.0, 30.0], 'qty': [4, 1, 2], 'total': [10.0, 12.0, 60.0]}, 'add_total(orders)')`),
      test('Leaves the original table unchanged', py`_unchanged(add_total, _pd.DataFrame({'item': ['pen'], 'price': [2.5], 'qty': [4]}))`),
    ],
    hints: ['`df.assign(total=...)` returns a new DataFrame with the column added.', 'Or: `out = df.copy()`, then `out["total"] = ...`, then `return out`.'],
  }),
  q({
    n: 8, title: 'Sort a table', slug: 'sort-table', topic: 'sorting',
    summary: 'Sort by one column, break ties with another, and take the top rows.',
    question: 'Write a function that returns the top n students, highest score first.',
    details: [
      'Write `top_n(df, n)` that sorts by `score` from highest to lowest; students with the same score are sorted by `name` A to Z',
      'Return only the first `n` rows, numbered 0, 1, 2… again (`reset_index(drop=True)`)',
    ],
    example: py`print(top_n(df, 2)['name'].tolist())   # ['Liya', 'Sara']`,
    starter: py`import pandas as pd


def top_n(df, n):
    return df.sort_values('score').head(n)


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Liya'], 'score': [72, 45, 88, 91]})
display(top_n(df, 2))`,
    solution: py`import pandas as pd


def top_n(df, n):
    ordered = df.sort_values(['score', 'name'], ascending=[False, True])
    return ordered.head(n).reset_index(drop=True)


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Liya'], 'score': [72, 45, 88, 91]})
display(top_n(df, 2))`,
    tests: [
      test('Top 3, highest first', py`_has('top_n')
_eq(top_n(${SCORES}, 3)['name'].tolist(), ['Liya', 'Sara', 'Abel'], 'top_n(df, 3)')`),
      test('Ties sorted by name', py`_d = _pd.DataFrame({'name': ['Zed', 'Amy', 'Ben', 'Cal'], 'score': [80, 80, 95, 60]})
_eq(top_n(_d, 3)['name'].tolist(), ['Ben', 'Amy', 'Zed'], 'top_n with a tie')`),
      test('Index starts again at 0', py`_eq(list(top_n(${SCORES}, 2).index), [0, 1], 'index of top_n(df, 2)')`),
    ],
    hints: ['`sort_values(["score", "name"], ascending=[False, True])` sorts by two columns.', '`head(n)` keeps the first n rows.'],
  }),
  q({
    n: 9, title: 'Label or position', slug: 'loc-and-iloc', topic: 'selecting',
    summary: 'Look up values by label with .loc and by position with .iloc.',
    question: 'Write two lookups on a price list: one by product name, one by row position.',
    details: [
      '`price_of(df, product)` returns the `price` of the row whose `product` is `product`. Set `product` as the index, then use `.loc[product, "price"]`',
      '`nth_product(df, i)` returns the `product` name in row position `i` (0 is the first row, -1 the last). Use `.iloc`',
    ],
    example: py`print(price_of(df, 'coffee'))   # 4.5
print(nth_product(df, -1))       # 'tea'`,
    starter: py`import pandas as pd


def price_of(df, product):
    return None


def nth_product(df, i):
    return None


df = pd.DataFrame({'product': ['bread', 'coffee', 'tea'], 'price': [1.2, 4.5, 2.0]})
print(price_of(df, 'coffee'), nth_product(df, -1))`,
    solution: py`import pandas as pd


def price_of(df, product):
    return df.set_index('product').loc[product, 'price']


def nth_product(df, i):
    return df['product'].iloc[i]


df = pd.DataFrame({'product': ['bread', 'coffee', 'tea'], 'price': [1.2, 4.5, 2.0]})
print(price_of(df, 'coffee'), nth_product(df, -1))`,
    tests: [
      test('price_of finds by name', py`_has('price_of')
_p = _pd.DataFrame({'product': ['bread', 'coffee', 'tea', 'milk'], 'price': [1.2, 4.5, 2.0, 0.9]})
_close(price_of(_p, 'coffee'), 4.5, 'price_of(df, "coffee")')
_close(price_of(_p, 'milk'), 0.9, 'price_of(df, "milk")')`),
      test('nth_product finds by position', py`_has('nth_product')
_p = _pd.DataFrame({'product': ['bread', 'coffee', 'tea', 'milk'], 'price': [1.2, 4.5, 2.0, 0.9]})
_eq(nth_product(_p, 0), 'bread', 'nth_product(df, 0)')
_eq(nth_product(_p, -1), 'milk', 'nth_product(df, -1)')`),
      test('Positions ignore the index labels', py`_p = _pd.DataFrame({'product': ['bread', 'coffee', 'tea'], 'price': [1.2, 4.5, 2.0]}, index=[10, 20, 30])
_eq(nth_product(_p, 1), 'coffee', 'nth_product on a table indexed 10, 20, 30')`),
    ],
    hints: ['`.loc` uses labels (index values and column names); `.iloc` uses positions 0, 1, 2…', '`df["product"].iloc[-1]` is the last product, whatever the index says.'],
  }),
  q({
    n: 10, title: 'Summary numbers', slug: 'summary-numbers', topic: 'summaries',
    summary: 'Get the mean, median, minimum and maximum of a column.',
    question: 'Write a function that summarizes the score column.',
    details: [
      'Write `score_summary(df)` that returns a dictionary with the keys `mean`, `median`, `min` and `max` of the `score` column',
      'Each value is a plain Python number: wrap it in `float(...)`',
    ],
    example: py`print(score_summary(df))   # {'mean': 69.2, 'median': 72.0, 'min': 45.0, 'max': 91.0}`,
    starter: py`import pandas as pd


def score_summary(df):
    s = df['score']
    return {'mean': 0, 'median': 0, 'min': 0, 'max': 0}


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'], 'score': [72, 45, 88, 50, 91]})
print(score_summary(df))
display(df.describe())`,
    solution: py`import pandas as pd


def score_summary(df):
    s = df['score']
    return {'mean': float(s.mean()), 'median': float(s.median()), 'min': float(s.min()), 'max': float(s.max())}


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'], 'score': [72, 45, 88, 50, 91]})
print(score_summary(df))
display(df.describe())`,
    tests: [
      test('Class scores', py`_has('score_summary')
_s = score_summary(${SCORES})
_eq(sorted(_s), ['max', 'mean', 'median', 'min'], 'keys')
_close(_s['mean'], 69.2, 'mean'); _close(_s['median'], 72, 'median'); _close(_s['min'], 45, 'min'); _close(_s['max'], 91, 'max')`),
      test('Even number of scores', py`_s = score_summary(_pd.DataFrame({'score': [10, 20, 30, 100]}))
_close(_s['mean'], 40, 'mean'); _close(_s['median'], 25, 'median')`),
      test('Plain Python numbers', py`_s = score_summary(${SCORES})
assert all(type(v) is float for v in _s.values()), 'wrap each value in float(...): got ' + str({k: type(v).__name__ for k, v in _s.items()})`),
    ],
    hints: ['A Series has `.mean()`, `.median()`, `.min()` and `.max()`.', '`df.describe()` shows all of these for every number column at once: handy for a first look.'],
  }),
  q({
    n: 11, title: 'Count values', slug: 'count-values', topic: 'summaries', minutes: 8,
    summary: 'Count how often each value appears with value_counts.',
    question: 'Write a function that counts students per city, most common city first.',
    details: [
      'Write `city_counts(df)` that returns a Series: the index is the city, the value is how many students live there',
      'Most common city first; cities with the same count sorted A to Z',
      'Also write `city_share(df)` that returns the same, but as fractions of all students (they add up to 1)',
    ],
    example: py`print(city_counts(df).to_dict())   # {'Adama': 2, 'Addis Ababa': 2, 'Hawassa': 1}`,
    starter: py`import pandas as pd


def city_counts(df):
    return df['city']


def city_share(df):
    return df['city']


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
                   'city': ['Addis Ababa', 'Adama', 'Addis Ababa', 'Hawassa', 'Adama']})
print(city_counts(df))`,
    solution: py`import pandas as pd


def city_counts(df):
    counts = df['city'].value_counts()
    return counts.sort_index().sort_values(ascending=False, kind='stable')


def city_share(df):
    return city_counts(df) / len(df)


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Yonas', 'Liya'],
                   'city': ['Addis Ababa', 'Adama', 'Addis Ababa', 'Hawassa', 'Adama']})
print(city_counts(df))`,
    tests: [
      test('Counts per city, ties A to Z', py`_has('city_counts')
_series(city_counts(${SCORES}), _pd.Series([2, 2, 1], index=['Adama', 'Addis Ababa', 'Hawassa']), 'city_counts(df)')`),
      test('Most common first', py`_d = _pd.DataFrame({'city': ['b', 'a', 'c', 'c', 'c', 'a']})
_series(city_counts(_d), _pd.Series([3, 2, 1], index=['c', 'a', 'b']), 'city_counts')`),
      test('city_share gives fractions', py`_has('city_share')
_series(city_share(${SCORES}), _pd.Series([0.4, 0.4, 0.2], index=['Adama', 'Addis Ababa', 'Hawassa']), 'city_share(df)')`),
    ],
    hints: ['`df["city"].value_counts()` counts each value.', 'To sort ties by name: sort by the index first, then by count with a stable sort (`kind="stable"` keeps the earlier order for equal counts).', '`value_counts(normalize=True)` gives fractions directly.'],
  }),
  q({
    n: 12, title: 'Tidy column names', slug: 'tidy-columns', topic: 'cleaning', minutes: 8,
    summary: 'Rename columns to a consistent style and drop the ones you do not need.',
    question: 'Write a function that tidies the columns of an exported spreadsheet.',
    details: [
      'Write `tidy_columns(df)` that returns a new DataFrame whose column names are lower case, with spaces around them removed and inner spaces replaced by `_`',
      'Then drop the column that is now called `notes`, if there is one',
      'Example: `" First Name"` becomes `first_name`',
    ],
    example: py`raw = pd.DataFrame(columns=[' First Name', 'Total Sales ', 'Notes'])
print(list(tidy_columns(raw).columns))   # ['first_name', 'total_sales']`,
    starter: py`import pandas as pd


def tidy_columns(df):
    return df


raw = pd.DataFrame({' First Name': ['Abel'], 'Total Sales ': [120], 'Notes': ['call back']})
display(tidy_columns(raw))`,
    solution: py`import pandas as pd


def tidy_columns(df):
    out = df.copy()
    out.columns = out.columns.str.strip().str.lower().str.replace(' ', '_')
    return out.drop(columns=['notes'], errors='ignore')


raw = pd.DataFrame({' First Name': ['Abel'], 'Total Sales ': [120], 'Notes': ['call back']})
display(tidy_columns(raw))`,
    tests: [
      test('Renames and drops notes', py`_has('tidy_columns')
_r = _pd.DataFrame({' First Name': ['Abel'], 'Total Sales ': [120], 'Notes': ['call back'], 'Unit Price': [3.5]})
_df(tidy_columns(_r), {'first_name': ['Abel'], 'total_sales': [120], 'unit_price': [3.5]}, 'tidy_columns(raw)')`),
      test('Works when there is no notes column', py`_r = _pd.DataFrame({'City': ['Adama'], 'Zip Code': ['1888']})
_eq(list(tidy_columns(_r).columns), ['city', 'zip_code'], 'columns')`),
      test('Leaves the original unchanged', py`_unchanged(tidy_columns, _pd.DataFrame({' First Name': ['Abel'], 'Notes': ['x']}))`),
    ],
    hints: ['`df.columns.str` has the same text methods as a column: `.str.strip()`, `.str.lower()`, `.str.replace(" ", "_")`.', '`df.drop(columns=["notes"], errors="ignore")` drops it only if it exists.'],
  }),
  q({
    n: 13, title: 'Clean a text column', slug: 'clean-text', topic: 'text',
    summary: 'Use the .str methods to clean every value of a text column at once.',
    question: 'Write a function that cleans the name and email columns of a sign-up list.',
    details: [
      'Write `clean_signups(df)` that returns a new DataFrame where:',
      '`name` has spaces at both ends removed and is in title case (`"  abel tesfaye "` → `"Abel Tesfaye"`)',
      '`email` has spaces removed at both ends and is lower case',
      'A new column `domain` holds the part of the email after `@`',
      'No loops: use `.str` methods on the whole column',
    ],
    example: py`print(clean_signups(df).loc[0].tolist())   # ['Abel Tesfaye', 'abel@mail.com', 'mail.com']`,
    starter: py`import pandas as pd


def clean_signups(df):
    out = df.copy()
    return out


df = pd.DataFrame({'name': ['  abel tesfaye ', 'HANA'], 'email': [' Abel@Mail.com', 'hana@dgh.ET ']})
display(clean_signups(df))`,
    solution: py`import pandas as pd


def clean_signups(df):
    out = df.copy()
    out['name'] = out['name'].str.strip().str.title()
    out['email'] = out['email'].str.strip().str.lower()
    out['domain'] = out['email'].str.split('@').str[1]
    return out


df = pd.DataFrame({'name': ['  abel tesfaye ', 'HANA'], 'email': [' Abel@Mail.com', 'hana@dgh.ET ']})
display(clean_signups(df))`,
    tests: [
      test('Names and emails cleaned, domain added', py`_has('clean_signups')
_d = _pd.DataFrame({'name': ['  abel tesfaye ', 'HANA', 'sara  '], 'email': [' Abel@Mail.com', 'hana@dgh.ET ', 'sara@x.org']})
_df(clean_signups(_d), {'name': ['Abel Tesfaye', 'Hana', 'Sara'], 'email': ['abel@mail.com', 'hana@dgh.et', 'sara@x.org'], 'domain': ['mail.com', 'dgh.et', 'x.org']}, 'clean_signups(df)')`),
      test('Leaves the original unchanged', py`_unchanged(clean_signups, _pd.DataFrame({'name': [' abel '], 'email': ['A@B.C']}))`),
      test('No loops', py`_no_loops('clean_signups')`),
    ],
    hints: ['`df["name"].str.strip().str.title()` cleans every name at once.', '`.str.split("@").str[1]` takes the second part of each split.'],
  }),
  q({
    n: 14, title: 'Read a CSV file', slug: 'read-csv', topic: 'files', minutes: 8,
    summary: 'Load a CSV file into a DataFrame, choosing the columns and parsing dates.',
    question: 'Write a function that loads a sales file and returns only the columns you need.',
    details: [
      'Write `load_sales(path)` that reads the CSV file at `path` with `pd.read_csv`',
      'Keep only the columns `date`, `product` and `amount`, in that order',
      'The `date` column must hold real dates, not text: use `parse_dates=["date"]`',
      'This question comes with a sample **data.csv**; the tests also use their own files',
    ],
    example: py`sales = load_sales('data.csv')
print(sales.dtypes['date'])   # datetime64[...]`,
    data: [{ name: 'data.csv', content: `date,product,store,amount,cashier
2026-03-01,coffee,Bole,4.50,Abel
2026-03-01,bread,Piassa,1.20,Hana
2026-03-02,tea,Bole,2.00,Abel
2026-03-03,coffee,Piassa,4.50,Sara` }],
    starter: py`import pandas as pd


def load_sales(path):
    return pd.read_csv(path)


sales = load_sales('data.csv')
display(sales)
print(sales.dtypes)`,
    solution: py`import pandas as pd


def load_sales(path):
    return pd.read_csv(path, usecols=['date', 'product', 'amount'], parse_dates=['date'])[['date', 'product', 'amount']]


sales = load_sales('data.csv')
display(sales)
print(sales.dtypes)`,
    tests: [
      test('Keeps date, product, amount', py`_has('load_sales')
with open('_t1.csv', 'w') as _f:
    _f.write('amount,product,date,note\n3.5,pen,2026-01-05,x\n10,book,2026-01-06,y\n')
_s = load_sales('_t1.csv')
_eq(list(_s.columns), ['date', 'product', 'amount'], 'columns')
_eq(_s['amount'].tolist(), [3.5, 10.0], 'amounts')`),
      test('Dates are real dates', py`with open('_t2.csv', 'w') as _f:
    _f.write('date,product,amount\n2026-02-28,tea,2\n2026-03-01,tea,2\n')
_s = load_sales('_t2.csv')
assert _pd.api.types.is_datetime64_any_dtype(_s['date']), 'date should be parsed as dates (parse_dates=["date"]), got ' + str(_s['date'].dtype)
_eq(int((_s['date'].iloc[1] - _s['date'].iloc[0]).days), 1, 'days between 28 Feb and 1 Mar')`),
    ],
    hints: ['`pd.read_csv(path, usecols=[...], parse_dates=["date"])` reads, selects and parses in one go.', '`usecols` keeps the file\'s column order; select `[["date", "product", "amount"]]` afterwards to set your own.'],
  }),
  q({
    n: 15, title: 'Find missing values', slug: 'find-missing', topic: 'missing values', minutes: 8,
    summary: 'Count the empty cells in each column and drop incomplete rows.',
    question: 'Write two functions: one reports missing values per column, the other keeps only complete rows.',
    details: [
      '`missing_report(df)` returns a Series: the number of missing values in each column, **only for columns that have some**, largest first',
      '`complete_rows(df)` returns only the rows with no missing values, numbered from 0 again',
      'Missing values show as `NaN` (numbers), `None` or `NaT` (dates); `isna()` finds all of them',
    ],
    example: py`print(missing_report(df).to_dict())   # {'phone': 2, 'age': 1}`,
    starter: py`import numpy as np
import pandas as pd


def missing_report(df):
    return df.isna()


def complete_rows(df):
    return df


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara'], 'age': [23, np.nan, 27], 'phone': [None, None, '0911']})
print(missing_report(df))
display(complete_rows(df))`,
    solution: py`import numpy as np
import pandas as pd


def missing_report(df):
    counts = df.isna().sum()
    return counts[counts > 0].sort_values(ascending=False)


def complete_rows(df):
    return df.dropna().reset_index(drop=True)


df = pd.DataFrame({'name': ['Abel', 'Hana', 'Sara'], 'age': [23, np.nan, 27], 'phone': [None, None, '0911']})
print(missing_report(df))
display(complete_rows(df))`,
    tests: [
      test('Counts per column, largest first', py`_has('missing_report')
_d = _pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Liya'], 'age': [23, _np.nan, 27, 30], 'phone': [None, None, '0911', None]})
_series(missing_report(_d), _pd.Series([3, 1], index=['phone', 'age']), 'missing_report(df)')`),
      test('Nothing missing gives an empty Series', py`_eq(len(missing_report(_pd.DataFrame({'a': [1, 2]}))), 0, 'length of missing_report on a full table')`),
      test('complete_rows keeps full rows only', py`_has('complete_rows')
_d = _pd.DataFrame({'name': ['Abel', 'Hana', 'Sara', 'Liya'], 'age': [23, _np.nan, 27, 30], 'phone': ['0910', None, '0911', '0912']})
_df(complete_rows(_d), {'name': ['Abel', 'Sara', 'Liya'], 'age': [23.0, 27.0, 30.0], 'phone': ['0910', '0911', '0912']}, 'complete_rows(df)', index=True)`),
    ],
    hints: ['`df.isna().sum()` counts True values (missing cells) in each column.', '`counts[counts > 0]` filters a Series just like a DataFrame.', '`df.dropna()` drops every row with at least one missing value.'],
  }),
];
