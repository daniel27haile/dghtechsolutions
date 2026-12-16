/** NumPy Medium level, questions 1–15: axes, broadcasting, scaling, sorting, counting, stacking and missing values. */
import { py, question, test } from './build';
import type { NpSpec } from './build';

const q = (s: NpSpec) => question('Intermediate', s);

export const medium = [
  q({
    n: 1, title: 'Row and column totals', slug: 'row-and-column-totals', topic: 'axes',
    summary: 'Add up a table along each axis: axis=1 across a row, axis=0 down a column.',
    question: 'A table holds sales: one row per shop, one column per month. Return each shop\'s total and each month\'s total.',
    details: [
      'Write `totals(sales)` that returns a tuple `(per_shop, per_month)`',
      '`per_shop` adds across each row (`axis=1`); `per_month` adds down each column (`axis=0`)',
      'No loops',
    ],
    example: py`sales = np.array([[10, 20, 30],
                  [5, 5, 5]])
print(totals(sales))   # (array([60, 15]), array([15, 25, 35]))`,
    starter: py`import numpy as np


def totals(sales):
    # Return (total per shop, total per month)
    return sales.sum(), sales.sum()


sales = np.array([[10, 20, 30],
                  [5, 5, 5]])
print(totals(sales))`,
    solution: py`import numpy as np


def totals(sales):
    return sales.sum(axis=1), sales.sum(axis=0)


sales = np.array([[10, 20, 30],
                  [5, 5, 5]])
print(totals(sales))`,
    tests: [
      test('Two shops, three months', py`_s, _m = totals(_np.array([[10, 20, 30], [5, 5, 5]]))
_arr(_s, [60, 15], 'per shop')
_arr(_m, [15, 25, 35], 'per month')`),
      test('Three shops, two months', py`_s, _m = totals(_np.array([[1, 2], [3, 4], [5, 6]]))
_arr(_s, [3, 7, 11], 'per shop')
_arr(_m, [9, 12], 'per month')`),
      test('No loops', py`_no_loops('totals')`),
    ],
    hints: ['`axis=0` runs down the rows (one answer per column); `axis=1` runs across the columns (one answer per row).', 'Check the result\'s length: per shop has one value per row.'],
  }),
  q({
    n: 2, title: 'Add a bonus with broadcasting', slug: 'bonus-broadcasting', topic: 'broadcasting',
    summary: 'Combine a 2-D table with a 1-D row: NumPy stretches the row to every line.',
    question: 'Scores has one row per student and one column per test. Add each test\'s bonus points to every student\'s score for that test.',
    details: [
      'Write `add_bonus(scores, bonus)`, where `bonus` has one value per test (column)',
      '`scores + bonus` works: NumPy repeats `bonus` for every row. This is called **broadcasting**',
      'Scores can\'t go above 100: cap them with `np.minimum(..., 100)`',
      'No loops',
    ],
    example: py`scores = np.array([[70, 95], [50, 88]])
print(add_bonus(scores, np.array([5, 10])))
# [[ 75 100]
#  [ 55  98]]`,
    starter: py`import numpy as np


def add_bonus(scores, bonus):
    # Add bonus[j] to column j of every row, capped at 100
    return scores


scores = np.array([[70, 95], [50, 88]])
print(add_bonus(scores, np.array([5, 10])))`,
    solution: py`import numpy as np


def add_bonus(scores, bonus):
    return np.minimum(scores + bonus, 100)


scores = np.array([[70, 95], [50, 88]])
print(add_bonus(scores, np.array([5, 10])))`,
    tests: [
      test('Adds per test and caps at 100', py`_arr(add_bonus(_np.array([[70, 95], [50, 88]]), _np.array([5, 10])), [[75, 100], [55, 98]], 'add_bonus')`),
      test('Three tests, three students', py`_s = _np.array([[10, 20, 30], [40, 50, 60], [97, 98, 99]])
_arr(add_bonus(_s, _np.array([1, 0, 2])), [[11, 20, 32], [41, 50, 62], [98, 98, 100]], 'add_bonus 3 x 3')`),
      test('No loops', py`_no_loops('add_bonus')`),
    ],
    hints: ['A shape `(2, 2)` table plus a shape `(2,)` row: the row is added to each line.', '`np.minimum(a, 100)` takes the smaller of each value and 100.'],
  }),
  q({
    n: 3, title: 'Standardize each column', slug: 'standardize-columns', topic: 'broadcasting',
    summary: 'Turn each column into z-scores: subtract its mean, divide by its standard deviation.',
    question: 'Write a function that standardizes every column of a table, so each column has mean 0 and standard deviation 1.',
    details: [
      'Write `standardize(m)`: for each column, `(value - column mean) / column standard deviation`',
      'Column means: `m.mean(axis=0)`; column standard deviations: `m.std(axis=0)`',
      'Machine-learning models often need features on the same scale; this is how it\'s done',
      'No loops',
    ],
    example: py`m = np.array([[1.0, 10.0], [3.0, 30.0]])
print(standardize(m))
# [[-1. -1.]
#  [ 1.  1.]]`,
    starter: py`import numpy as np


def standardize(m):
    # (m - column means) / column standard deviations
    return m - m.mean()


m = np.array([[1.0, 10.0], [3.0, 30.0]])
print(standardize(m))`,
    solution: py`import numpy as np


def standardize(m):
    return (m - m.mean(axis=0)) / m.std(axis=0)


m = np.array([[1.0, 10.0], [3.0, 30.0]])
print(standardize(m))`,
    tests: [
      test('Two rows', py`_arr(standardize(_np.array([[1.0, 10.0], [3.0, 30.0]])), [[-1, -1], [1, 1]], 'standardize')`),
      test('Each column ends with mean 0 and standard deviation 1', py`_m = _np.array([[2.0, 100.0, -1.0], [4.0, 300.0, 0.0], [9.0, 200.0, 4.0], [1.0, 0.0, 1.0]])
_z = standardize(_m)
_arr(_z.mean(axis=0), [0, 0, 0], 'column means after')
_arr(_z.std(axis=0), [1, 1, 1], 'column standard deviations after')`),
      test('No loops', py`_no_loops('standardize')`),
    ],
    hints: ['`m.mean(axis=0)` has one value per column, so `m - m.mean(axis=0)` broadcasts it to every row.'],
  }),
  q({
    n: 4, title: 'Scale to 0–1', slug: 'scale-zero-to-one', topic: 'vectorized math',
    summary: 'Min-max scaling: the smallest value becomes 0, the largest 1.',
    question: 'Write a function that rescales an array so its smallest value becomes 0 and its largest becomes 1.',
    details: [
      'Write `scale_0_1(a)`: `(a - min) / (max - min)`',
      'If every value is the same, `max - min` is 0: return an array of zeros of the same length instead of dividing by zero',
      'No loops',
    ],
    example: py`print(scale_0_1(np.array([10, 15, 20])))   # [0.  0.5 1. ]`,
    starter: py`import numpy as np


def scale_0_1(a):
    # (a - min) / (max - min); all zeros when every value is equal
    return (a - a.min()) / (a.max() - a.min())


print(scale_0_1(np.array([10, 15, 20])))`,
    solution: py`import numpy as np


def scale_0_1(a):
    span = a.max() - a.min()
    if span == 0:
        return np.zeros(a.shape)
    return (a - a.min()) / span


print(scale_0_1(np.array([10, 15, 20])))`,
    tests: [
      test('10, 15, 20', py`_arr(scale_0_1(_np.array([10, 15, 20])), [0, 0.5, 1], 'scale_0_1([10, 15, 20])')
_arr(scale_0_1(_np.array([4.0, -4.0, 0.0, 2.0])), [1, 0, 0.5, 0.75], 'scale_0_1([4, -4, 0, 2])')`),
      test('All values equal gives zeros', py`import warnings as _w
with _w.catch_warnings():
    _w.simplefilter('error')
    try:
        _r = scale_0_1(_np.array([7, 7, 7]))
    except RuntimeWarning:
        raise AssertionError('scale_0_1([7, 7, 7]) divided by zero: check for max == min first.')
_arr(_r, [0, 0, 0], 'scale_0_1([7, 7, 7])')`),
      test('No loops', py`_no_loops('scale_0_1')`),
    ],
    hints: ['Work out `span = a.max() - a.min()` first and check it with `if`.'],
  }),
  q({
    n: 5, title: 'Distance from a point', slug: 'distance-from-point', topic: 'broadcasting',
    summary: 'Measure how far each row\'s (x, y) is from one point, for every row at once.',
    question: 'Points has one row per point and columns x and y. Return each point\'s straight-line distance from `origin`.',
    details: [
      'Write `distances(points, origin)` that returns one distance per row',
      'Distance = square root of (dx² + dy²): subtract, square, add across the row (`axis=1`), then `np.sqrt`',
      'No loops',
    ],
    example: py`pts = np.array([[3, 4], [0, 0], [6, 8]])
print(distances(pts, np.array([0, 0])))   # [ 5.  0. 10.]`,
    starter: py`import numpy as np


def distances(points, origin):
    # Straight-line distance from origin for every row
    pass


pts = np.array([[3, 4], [0, 0], [6, 8]])
print(distances(pts, np.array([0, 0])))`,
    solution: py`import numpy as np


def distances(points, origin):
    diff = points - origin
    return np.sqrt((diff ** 2).sum(axis=1))


pts = np.array([[3, 4], [0, 0], [6, 8]])
print(distances(pts, np.array([0, 0])))`,
    tests: [
      test('From (0, 0)', py`_arr(distances(_np.array([[3, 4], [0, 0], [6, 8]]), _np.array([0, 0])), [5, 0, 10], 'distances from (0, 0)')`),
      test('From another point', py`_arr(distances(_np.array([[1, 1], [4, 5]]), _np.array([1, 1])), [0, 5], 'distances from (1, 1)')`),
      test('No loops', py`_no_loops('distances')`),
    ],
    hints: ['`points - origin` subtracts the origin from every row (broadcasting).', 'Then `** 2`, `.sum(axis=1)` and `np.sqrt`.'],
  }),
  q({
    n: 6, title: 'The best student', slug: 'best-student', topic: 'argmax',
    summary: 'Find the position of the largest value with argmax, then use it to look up a name.',
    question: 'Given student names and a table of their test scores, return the name of the student with the highest average.',
    details: [
      'Write `best_student(names, scores)`: `names` is a list, `scores` has one row per student',
      'Average each row (`axis=1`), then `np.argmax` gives the position of the largest average',
      'If two students tie, return the first one (that is what `argmax` does)',
    ],
    example: py`names = ['Abel', 'Sara', 'Lia']
scores = np.array([[70, 80], [90, 85], [60, 95]])
print(best_student(names, scores))   # Sara`,
    starter: py`import numpy as np


def best_student(names, scores):
    # Name of the student with the highest average score
    return names[0]


names = ['Abel', 'Sara', 'Lia']
scores = np.array([[70, 80], [90, 85], [60, 95]])
print(best_student(names, scores))`,
    solution: py`import numpy as np


def best_student(names, scores):
    return names[np.argmax(scores.mean(axis=1))]


names = ['Abel', 'Sara', 'Lia']
scores = np.array([[70, 80], [90, 85], [60, 95]])
print(best_student(names, scores))`,
    tests: [
      test('Sara has the best average', py`_eq(best_student(['Abel', 'Sara', 'Lia'], _np.array([[70, 80], [90, 85], [60, 95]])), 'Sara', 'best_student')`),
      test('The best is last; ties go to the first', py`_eq(best_student(['A', 'B', 'C'], _np.array([[1, 1, 1], [2, 2, 2], [9, 0, 9]])), 'C', 'best_student')
_eq(best_student(['A', 'B'], _np.array([[50, 70], [60, 60]])), 'A', 'tie')`),
    ],
    hints: ['`np.argmax([3, 9, 4])` is `1`: the position, not the value.'],
  }),
  q({
    n: 7, title: 'Top k values', slug: 'top-k-values', topic: 'sorting',
    summary: 'Sort an array and take the k largest values, biggest first.',
    question: 'Write a function that returns the k largest values of an array, largest first.',
    details: [
      'Write `top_k(a, k)`',
      '`np.sort(a)` sorts smallest first; reverse it with `[::-1]` and take the first `k`',
      'Don\'t change the array you were given (`a.sort()` would)',
    ],
    example: py`print(top_k(np.array([4, 9, 1, 7, 3]), 3))   # [9 7 4]`,
    starter: py`import numpy as np


def top_k(a, k):
    # The k largest values, largest first
    a.sort()
    return a[:k]


print(top_k(np.array([4, 9, 1, 7, 3]), 3))`,
    solution: py`import numpy as np


def top_k(a, k):
    return np.sort(a)[::-1][:k]


print(top_k(np.array([4, 9, 1, 7, 3]), 3))`,
    tests: [
      test('Three largest', py`_arr(top_k(_np.array([4, 9, 1, 7, 3]), 3), [9, 7, 4], 'top_k(..., 3)')`),
      test('Duplicates and k equal to the length', py`_arr(top_k(_np.array([5, 5, 2]), 2), [5, 5], 'top_k([5, 5, 2], 2)')
_arr(top_k(_np.array([2, 8]), 2), [8, 2], 'top_k([2, 8], 2)')`),
      test('The original array is not changed', py`_unchanged(top_k, _np.array([3, 1, 2]), 2)`),
    ],
    hints: ['`np.sort(a)` returns a sorted copy; `a.sort()` sorts `a` itself.'],
  }),
  q({
    n: 8, title: 'Count each value', slug: 'count-each-value', topic: 'unique',
    summary: 'Use np.unique with return_counts to count how often each value appears.',
    question: 'Write a function that returns a dictionary of how many times each value appears in an array.',
    details: [
      'Write `value_counts(a)` that returns `{value: count}`',
      '`np.unique(a, return_counts=True)` gives the distinct values and their counts',
      'Use plain Python numbers for keys and counts: convert with `int(...)`',
    ],
    example: py`print(value_counts(np.array([3, 1, 3, 3, 2, 1])))   # {1: 2, 2: 1, 3: 3}`,
    starter: py`import numpy as np


def value_counts(a):
    # {value: how many times it appears}
    return {}


print(value_counts(np.array([3, 1, 3, 3, 2, 1])))`,
    solution: py`import numpy as np


def value_counts(a):
    values, counts = np.unique(a, return_counts=True)
    return {int(v): int(c) for v, c in zip(values, counts)}


print(value_counts(np.array([3, 1, 3, 3, 2, 1])))`,
    tests: [
      test('Counts each value', py`_eq(value_counts(_np.array([3, 1, 3, 3, 2, 1])), {1: 2, 2: 1, 3: 3}, 'value_counts')`),
      test('One value, and negative values', py`_eq(value_counts(_np.array([7, 7])), {7: 2}, 'value_counts([7, 7])')
_eq(value_counts(_np.array([-1, 0, -1])), {-1: 2, 0: 1}, 'value_counts([-1, 0, -1])')`),
      test('Uses np.unique', py`assert 'unique' in _source(), 'Use np.unique(a, return_counts=True).'`),
    ],
    hints: ['`zip(values, counts)` pairs each value with its count.'],
  }),
  q({
    n: 9, title: 'Pass or fail', slug: 'pass-or-fail', topic: 'where',
    summary: 'Choose between two values for every element with np.where.',
    question: 'Write a function that labels every score as "pass" (50 or more) or "fail".',
    details: [
      'Write `labels(scores)` that returns an array of `"pass"` / `"fail"` strings',
      '`np.where(condition, if_true, if_false)` picks a value for each position',
      'No loops',
    ],
    example: py`print(labels(np.array([72, 49, 50])))   # ['pass' 'fail' 'pass']`,
    starter: py`import numpy as np


def labels(scores):
    # "pass" for 50 or more, otherwise "fail"
    return ["fail" for s in scores]


print(labels(np.array([72, 49, 50])))`,
    solution: py`import numpy as np


def labels(scores):
    return np.where(scores >= 50, "pass", "fail")


print(labels(np.array([72, 49, 50])))`,
    tests: [
      test('Labels each score', py`_r = labels(_np.array([72, 49, 50]))
assert isinstance(_r, _np.ndarray), 'labels should return a NumPy array'
_eq(list(_r), ['pass', 'fail', 'pass'], 'labels([72, 49, 50])')`),
      test('All fail, all pass', py`_eq(list(labels(_np.array([0, 10]))), ['fail', 'fail'], 'labels([0, 10])')
_eq(list(labels(_np.array([100]))), ['pass'], 'labels([100])')`),
      test('No loops', py`_no_loops('labels')`),
    ],
    hints: ['`np.where(a > 0, "up", "down")` is the array version of `"up" if x > 0 else "down"`.'],
  }),
  q({
    n: 10, title: 'Add a column', slug: 'add-a-column', topic: 'stacking',
    summary: 'Join arrays side by side or on top of each other.',
    question: 'Write a function that adds a new column to the right of a table, and one that adds a new row at the bottom.',
    details: [
      'Write `add_column(m, col)`: `col` has one value per row; use `np.column_stack` or `np.hstack`',
      'Write `add_row(m, row)`: `row` has one value per column; use `np.vstack`',
      'Both return new arrays',
    ],
    example: py`m = np.array([[1, 2], [3, 4]])
print(add_column(m, np.array([9, 9])))   # [[1 2 9] [3 4 9]]
print(add_row(m, np.array([5, 6])))      # [[1 2] [3 4] [5 6]]`,
    starter: py`import numpy as np


def add_column(m, col):
    pass


def add_row(m, row):
    pass


m = np.array([[1, 2], [3, 4]])
print(add_column(m, np.array([9, 9])))
print(add_row(m, np.array([5, 6])))`,
    solution: py`import numpy as np


def add_column(m, col):
    return np.column_stack([m, col])


def add_row(m, row):
    return np.vstack([m, row])


m = np.array([[1, 2], [3, 4]])
print(add_column(m, np.array([9, 9])))
print(add_row(m, np.array([5, 6])))`,
    tests: [
      test('add_column', py`_arr(add_column(_np.array([[1, 2], [3, 4]]), _np.array([9, 8])), [[1, 2, 9], [3, 4, 8]], 'add_column')
_arr(add_column(_np.array([[1], [2], [3]]), _np.array([0, 0, 0])), [[1, 0], [2, 0], [3, 0]], 'add_column 3 rows')`),
      test('add_row', py`_arr(add_row(_np.array([[1, 2], [3, 4]]), _np.array([5, 6])), [[1, 2], [3, 4], [5, 6]], 'add_row')`),
    ],
    hints: ['`np.vstack([a, b])` stacks vertically; `np.column_stack([m, col])` treats `col` as a column.'],
  }),
  q({
    n: 11, title: 'Running balance', slug: 'running-balance', topic: 'cumulative',
    summary: 'Use cumsum to turn a list of transactions into the balance after each one.',
    question: 'Given a starting balance and an array of deposits (positive) and withdrawals (negative), return the balance after each transaction.',
    details: [
      'Write `running_balance(transactions, start)`',
      '`np.cumsum` gives the running total: `[1, 2, 3]` becomes `[1, 3, 6]`',
      'No loops',
    ],
    example: py`print(running_balance(np.array([50, -20, 10]), 100))   # [150 130 140]`,
    starter: py`import numpy as np


def running_balance(transactions, start):
    # Balance after each transaction
    return start + transactions


print(running_balance(np.array([50, -20, 10]), 100))`,
    solution: py`import numpy as np


def running_balance(transactions, start):
    return start + np.cumsum(transactions)


print(running_balance(np.array([50, -20, 10]), 100))`,
    tests: [
      test('Starting from 100', py`_arr(running_balance(_np.array([50, -20, 10]), 100), [150, 130, 140], 'running_balance')`),
      test('Starting from 0 with decimals', py`_arr(running_balance(_np.array([2.5, 2.5, -10]), 0), [2.5, 5, -5], 'running_balance')`),
      test('No loops', py`_no_loops('running_balance')`),
    ],
    hints: ['Add `start` to the running total; broadcasting adds it to every position.'],
  }),
  q({
    n: 12, title: 'Daily change in percent', slug: 'daily-change-percent', topic: 'differences',
    summary: 'Compare each day with the day before using np.diff and slicing.',
    question: 'Given daily prices, return the change from each day to the next as a percentage.',
    details: [
      'Write `percent_change(prices)`: for each day after the first, `(today - yesterday) / yesterday * 100`',
      '`np.diff(prices)` gives `today - yesterday`; `prices[:-1]` is every "yesterday"',
      'The result has one value fewer than `prices`. No loops',
    ],
    example: py`print(percent_change(np.array([100.0, 110.0, 99.0])))   # [ 10. -10.]`,
    starter: py`import numpy as np


def percent_change(prices):
    # Percent change from each day to the next
    return np.diff(prices)


print(percent_change(np.array([100.0, 110.0, 99.0])))`,
    solution: py`import numpy as np


def percent_change(prices):
    return np.diff(prices) / prices[:-1] * 100


print(percent_change(np.array([100.0, 110.0, 99.0])))`,
    tests: [
      test('Up 10%, then down 10%', py`_arr(percent_change(_np.array([100.0, 110.0, 99.0])), [10, -10], 'percent_change')`),
      test('Doubling and no change', py`_arr(percent_change(_np.array([5.0, 10.0, 10.0, 15.0])), [100, 0, 50], 'percent_change')`),
      test('No loops', py`_no_loops('percent_change')`),
    ],
    hints: ['`np.diff([5, 10, 10])` is `[5, 0]`.', 'Divide by `prices[:-1]`, the same length as the differences.'],
  }),
  q({
    n: 13, title: 'Order totals with matrix multiplication', slug: 'order-totals-matmul', topic: 'linear algebra',
    summary: 'Use the @ operator to price many orders at once.',
    question: 'Each row of `quantities` is an order (how many of each item); `prices` has each item\'s price. Return every order\'s total.',
    details: [
      'Write `order_totals(quantities, prices)`',
      '`quantities @ prices` multiplies each row by the prices and adds them up: a matrix multiplication',
      'No loops',
    ],
    example: py`quantities = np.array([[1, 2, 0], [0, 1, 3]])
prices = np.array([2.5, 4.0, 1.0])
print(order_totals(quantities, prices))   # [10.5  7. ]`,
    starter: py`import numpy as np


def order_totals(quantities, prices):
    # Total cost of each order (row)
    return quantities * prices


quantities = np.array([[1, 2, 0], [0, 1, 3]])
prices = np.array([2.5, 4.0, 1.0])
print(order_totals(quantities, prices))`,
    solution: py`import numpy as np


def order_totals(quantities, prices):
    return quantities @ prices


quantities = np.array([[1, 2, 0], [0, 1, 3]])
prices = np.array([2.5, 4.0, 1.0])
print(order_totals(quantities, prices))`,
    tests: [
      test('Two orders', py`_arr(order_totals(_np.array([[1, 2, 0], [0, 1, 3]]), _np.array([2.5, 4.0, 1.0])), [10.5, 7], 'order_totals')`),
      test('One item type', py`_arr(order_totals(_np.array([[3], [0], [10]]), _np.array([1.5])), [4.5, 0, 15], 'order_totals')`),
      test('No loops', py`_no_loops('order_totals')`),
    ],
    hints: ['`*` multiplies matching positions; `@` multiplies and then adds along the row.'],
  }),
  q({
    n: 14, title: 'Missing values', slug: 'missing-values', topic: 'nan',
    summary: 'Work with NaN (missing) values: average around them and fill them in.',
    question: 'Real data has gaps, stored as `np.nan`. Write a function that averages the values that are present, and one that fills the gaps.',
    details: [
      'Write `mean_ignoring_missing(a)` using `np.nanmean` (a plain `.mean()` gives `nan` if anything is missing)',
      'Write `fill_missing(a, value)` that returns a copy with every `nan` replaced by `value`',
      'Find missing values with `np.isnan(a)`; `a == np.nan` never works, because nan is not equal to anything',
    ],
    example: py`a = np.array([4.0, np.nan, 8.0])
print(mean_ignoring_missing(a))   # 6.0
print(fill_missing(a, 0))         # [4. 0. 8.]`,
    starter: py`import numpy as np


def mean_ignoring_missing(a):
    return a.mean()


def fill_missing(a, value):
    result = a.copy()
    result[result == np.nan] = value
    return result


a = np.array([4.0, np.nan, 8.0])
print(mean_ignoring_missing(a))
print(fill_missing(a, 0))`,
    solution: py`import numpy as np


def mean_ignoring_missing(a):
    return np.nanmean(a)


def fill_missing(a, value):
    result = a.copy()
    result[np.isnan(result)] = value
    return result


a = np.array([4.0, np.nan, 8.0])
print(mean_ignoring_missing(a))
print(fill_missing(a, 0))`,
    tests: [
      test('Mean of the values present', py`_close(mean_ignoring_missing(_np.array([4.0, _np.nan, 8.0])), 6, 'mean_ignoring_missing')
_close(mean_ignoring_missing(_np.array([1.0, 2.0])), 1.5, 'no gaps')`),
      test('Fills every gap', py`_arr(fill_missing(_np.array([4.0, _np.nan, 8.0, _np.nan]), 0), [4, 0, 8, 0], 'fill_missing(..., 0)')
_arr(fill_missing(_np.array([_np.nan]), -1), [-1], 'fill_missing([nan], -1)')`),
      test('The original array is not changed', py`_unchanged(fill_missing, _np.array([1.0, _np.nan]), 0)`),
    ],
    hints: ['`np.isnan(a)` is a mask that is True where a value is missing.'],
  }),
  q({
    n: 15, title: 'Dice rolls you can repeat', slug: 'repeatable-dice-rolls', topic: 'random',
    summary: 'Generate random numbers with a seed, so the same seed always gives the same results.',
    question: 'Write a function that rolls a six-sided die n times, using a seed so the rolls can be repeated.',
    details: [
      'Write `dice_rolls(n, seed)` that returns an array of `n` whole numbers from 1 to 6',
      'Create a generator with `rng = np.random.default_rng(seed)` and use `rng.integers(1, 7, size=n)` (7 is not included)',
      'The same seed must always give the same rolls: that is how experiments are made repeatable',
    ],
    example: py`print(dice_rolls(5, seed=42))   # five numbers from 1 to 6, the same every time`,
    starter: py`import numpy as np


def dice_rolls(n, seed):
    # n rolls of a six-sided die, repeatable with the seed
    return np.random.default_rng().integers(0, 6, size=n)


print(dice_rolls(5, seed=42))`,
    solution: py`import numpy as np


def dice_rolls(n, seed):
    rng = np.random.default_rng(seed)
    return rng.integers(1, 7, size=n)


print(dice_rolls(5, seed=42))`,
    tests: [
      test('n values from 1 to 6', py`_r = dice_rolls(1000, 7)
assert isinstance(_r, _np.ndarray), 'dice_rolls should return a NumPy array'
_eq(_r.shape, (1000,), 'shape')
assert _r.min() >= 1 and _r.max() <= 6, 'rolls should be between 1 and 6, got ' + str(_r.min()) + ' to ' + str(_r.max())
_eq(sorted(set(_r.tolist())), [1, 2, 3, 4, 5, 6], 'faces seen in 1000 rolls')`),
      test('The same seed gives the same rolls', py`_arr(dice_rolls(20, 3), dice_rolls(20, 3), 'dice_rolls(20, 3) twice')
assert not _np.array_equal(dice_rolls(20, 3), dice_rolls(20, 4)), 'different seeds should give different rolls'`),
    ],
    hints: ['`rng.integers(low, high)` includes `low` but not `high`.'],
  }),
];
