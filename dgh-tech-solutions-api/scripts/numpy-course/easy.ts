/** NumPy Easy level, questions 1–15: creating arrays, shape, element-wise math, indexing, masks and summaries. */
import { py, question, test } from './build';
import type { NpSpec } from './build';

const q = (s: NpSpec) => question('Beginner', s);

export const easy = [
  q({
    n: 1, title: 'Your first array', slug: 'first-array', topic: 'creating arrays', minutes: 5,
    summary: 'Turn a Python list into a NumPy array and see how it prints.',
    question: 'Write a function that returns the numbers 1 to 5 as a NumPy array.',
    details: [
      'Write `make_array()` that returns `np.array([1, 2, 3, 4, 5])`',
      'Return an **array**, not a list: `type(make_array())` should be `numpy.ndarray`',
    ],
    example: py`print(make_array())   # [1 2 3 4 5]`,
    starter: py`import numpy as np


def make_array():
    # Return the numbers 1 to 5 as a NumPy array
    return [1, 2, 3, 4, 5]


print(make_array())`,
    solution: py`import numpy as np


def make_array():
    return np.array([1, 2, 3, 4, 5])


print(make_array())`,
    tests: [
      test('Returns a NumPy array', py`_has('make_array')
assert isinstance(make_array(), _np.ndarray), 'make_array() should return a NumPy array (np.array([...])), not a ' + type(make_array()).__name__`),
      test('Holds the numbers 1 to 5', py`_arr(make_array(), [1, 2, 3, 4, 5], 'make_array()')`),
    ],
    hints: ['`np.array([1, 2, 3])` turns a list into an array.', 'Arrays print without commas: `[1 2 3 4 5]`. That is how you can tell them apart from lists.'],
  }),
  q({
    n: 2, title: 'Zeros and ones', slug: 'zeros-and-ones', topic: 'creating arrays', minutes: 5,
    summary: 'Create arrays filled with zeros and ones without typing every value.',
    question: 'Write a function that returns an array of zeros and an array of ones, both of length n.',
    details: [
      'Write `zeros_and_ones(n)` that returns a tuple `(zeros, ones)`',
      'Use `np.zeros` and `np.ones`; both give decimal numbers (floats) by default',
    ],
    example: py`z, o = zeros_and_ones(3)
print(z)   # [0. 0. 0.]
print(o)   # [1. 1. 1.]`,
    starter: py`import numpy as np


def zeros_and_ones(n):
    # Return (an array of n zeros, an array of n ones)
    return None, None


z, o = zeros_and_ones(3)
print(z, o)`,
    solution: py`import numpy as np


def zeros_and_ones(n):
    return np.zeros(n), np.ones(n)


z, o = zeros_and_ones(3)
print(z, o)`,
    tests: [
      test('Three zeros and three ones', py`_has('zeros_and_ones')
_z, _o = zeros_and_ones(3)
_arr(_z, [0.0, 0.0, 0.0], 'zeros')
_arr(_o, [1.0, 1.0, 1.0], 'ones')`),
      test('Works for other lengths, including 0', py`_z, _o = zeros_and_ones(6)
_arr(_z, _np.zeros(6), 'zeros_and_ones(6) zeros')
_arr(_o, _np.ones(6), 'zeros_and_ones(6) ones')
_z, _o = zeros_and_ones(0)
_eq(_z.size + _o.size, 0, 'zeros_and_ones(0) sizes')`),
    ],
    hints: ['`np.zeros(4)` is `[0. 0. 0. 0.]`.', 'Return both with `return a, b`: Python packs them into a tuple.'],
  }),
  q({
    n: 3, title: 'Even numbers with arange', slug: 'even-numbers-arange', topic: 'creating arrays', minutes: 5,
    summary: 'Use np.arange, the array version of range(), with a step.',
    question: 'Write a function that returns the even numbers from 0 up to (but not including) n.',
    details: [
      'Write `evens(n)` using `np.arange(start, stop, step)`',
      '`evens(10)` is `[0 2 4 6 8]`; `evens(0)` is an empty array',
      'No loops: one call to `np.arange` does it',
    ],
    example: py`print(evens(10))   # [0 2 4 6 8]`,
    starter: py`import numpy as np


def evens(n):
    # The even numbers 0, 2, 4, ... below n
    pass


print(evens(10))`,
    solution: py`import numpy as np


def evens(n):
    return np.arange(0, n, 2)


print(evens(10))`,
    tests: [
      test('evens(10)', py`_arr(evens(10), [0, 2, 4, 6, 8], 'evens(10)')`),
      test('Odd limits and empty results', py`_arr(evens(7), [0, 2, 4, 6], 'evens(7)')
_arr(evens(0), _np.arange(0), 'evens(0)')`),
      test('No loops', py`_no_loops('evens')`),
    ],
    hints: ['`np.arange(0, 10, 3)` gives `[0 3 6 9]`: start, stop (not included), step.'],
  }),
  q({
    n: 4, title: 'Evenly spaced points', slug: 'evenly-spaced-points', topic: 'creating arrays', minutes: 5,
    summary: 'Use np.linspace to split a range into points the same distance apart.',
    question: 'Write a function that returns `count` evenly spaced numbers from `start` to `stop`, including both ends.',
    details: [
      'Write `points(start, stop, count)` using `np.linspace`',
      '`points(0, 1, 5)` is `[0. 0.25 0.5 0.75 1.]`',
    ],
    example: py`print(points(0, 1, 5))   # [0.   0.25 0.5  0.75 1.  ]`,
    starter: py`import numpy as np


def points(start, stop, count):
    # count numbers from start to stop, the same distance apart
    pass


print(points(0, 1, 5))`,
    solution: py`import numpy as np


def points(start, stop, count):
    return np.linspace(start, stop, count)


print(points(0, 1, 5))`,
    tests: [
      test('Five points from 0 to 1', py`_arr(points(0, 1, 5), [0, 0.25, 0.5, 0.75, 1], 'points(0, 1, 5)')`),
      test('Includes both ends', py`_p = points(10, 20, 3)
_arr(_p, [10, 15, 20], 'points(10, 20, 3)')
_arr(points(5, -5, 2), [5, -5], 'points(5, -5, 2)')`),
    ],
    hints: ['`np.linspace(a, b, n)` includes `b`; `np.arange` does not. That is the main difference.'],
  }),
  q({
    n: 5, title: 'Shape, dimensions and size', slug: 'shape-dimensions-size', topic: 'array attributes', minutes: 5,
    summary: 'Read an array\'s ndim, shape and size: the first things to check about any data.',
    question: 'Write a function that describes an array with its number of dimensions, its shape and its number of values.',
    details: [
      'Write `describe(a)` that returns a tuple `(ndim, shape, size)`',
      'Use the attributes `a.ndim`, `a.shape` and `a.size` (no brackets: they are not functions)',
    ],
    example: py`m = np.array([[1, 2, 3], [4, 5, 6]])
print(describe(m))   # (2, (2, 3), 6)`,
    starter: py`import numpy as np


def describe(a):
    # Return (number of dimensions, shape, number of values)
    return 0, (), 0


m = np.array([[1, 2, 3], [4, 5, 6]])
print(describe(m))`,
    solution: py`import numpy as np


def describe(a):
    return a.ndim, a.shape, a.size


m = np.array([[1, 2, 3], [4, 5, 6]])
print(describe(m))`,
    tests: [
      test('A 2 × 3 table', py`_eq(describe(_np.array([[1, 2, 3], [4, 5, 6]])), (2, (2, 3), 6), 'describe(2 x 3)')`),
      test('A flat array and a 3-D block', py`_eq(describe(_np.arange(7)), (1, (7,), 7), 'describe(arange(7))')
_eq(describe(_np.zeros((2, 3, 4))), (3, (2, 3, 4), 24), 'describe(zeros((2, 3, 4)))')`),
    ],
    hints: ['A shape is a tuple: one number per dimension. A flat array of 7 values has shape `(7,)`.'],
  }),
  q({
    n: 6, title: 'Celsius to Fahrenheit, all at once', slug: 'celsius-to-fahrenheit', topic: 'vectorized math',
    summary: 'Do math on a whole array in one line, with no loop: NumPy\'s main idea.',
    question: 'Write a function that converts an array of Celsius temperatures to Fahrenheit.',
    details: [
      'Write `to_fahrenheit(celsius)`: Fahrenheit = Celsius × 9 / 5 + 32',
      'Do it for the whole array at once, with **no loop**: `celsius * 9 / 5 + 32` works on every value',
    ],
    example: py`print(to_fahrenheit(np.array([0, 100, -40])))   # [ 32. 212. -40.]`,
    starter: py`import numpy as np


def to_fahrenheit(celsius):
    result = []
    for c in celsius:
        result.append(c * 9 / 5 + 32)
    return result


print(to_fahrenheit(np.array([0, 100, -40])))`,
    solution: py`import numpy as np


def to_fahrenheit(celsius):
    return celsius * 9 / 5 + 32


print(to_fahrenheit(np.array([0, 100, -40])))`,
    tests: [
      test('Freezing, boiling and -40', py`_arr(to_fahrenheit(_np.array([0, 100, -40])), [32, 212, -40], 'to_fahrenheit([0, 100, -40])')`),
      test('Decimals', py`_arr(to_fahrenheit(_np.array([36.6, 21.5])), [97.88, 70.7], 'to_fahrenheit([36.6, 21.5])')`),
      test('No loops', py`_no_loops('to_fahrenheit')`),
    ],
    hints: ['Arithmetic between an array and a number applies to every value: `np.array([1, 2]) * 10` is `[10 20]`.', 'Return the expression directly; NumPy gives back a new array.'],
  }),
  q({
    n: 7, title: 'First, last and the middle', slug: 'first-last-middle', topic: 'indexing',
    summary: 'Index and slice arrays the same way as lists, including negative positions.',
    question: 'Write a function that returns the first value, the last value and everything in between.',
    details: [
      'Write `first_last_middle(a)` that returns a tuple `(first, last, middle)`',
      '`middle` is an array of every value except the first and the last',
      'Use indexing (`a[0]`, `a[-1]`) and slicing (`a[1:-1]`)',
    ],
    example: py`print(first_last_middle(np.array([5, 8, 2, 9])))   # (5, 9, array([8, 2]))`,
    starter: py`import numpy as np


def first_last_middle(a):
    # Return (first value, last value, array of the values in between)
    pass


print(first_last_middle(np.array([5, 8, 2, 9])))`,
    solution: py`import numpy as np


def first_last_middle(a):
    return a[0], a[-1], a[1:-1]


print(first_last_middle(np.array([5, 8, 2, 9])))`,
    tests: [
      test('Four values', py`_f, _l, _m = first_last_middle(_np.array([5, 8, 2, 9]))
_eq(_f, 5, 'first')
_eq(_l, 9, 'last')
_arr(_m, [8, 2], 'middle')`),
      test('Two values: the middle is empty', py`_f, _l, _m = first_last_middle(_np.array([1, 2]))
_eq((_f, _l), (1, 2), 'first and last')
_eq(_m.size, 0, 'middle size')`),
    ],
    hints: ['`a[-1]` is the last value.', '`a[1:-1]` starts at position 1 and stops before the last position.'],
  }),
  q({
    n: 8, title: 'Reverse an array', slug: 'reverse-array', topic: 'slicing', minutes: 5,
    summary: 'Use a slice with a negative step to read an array backwards.',
    question: 'Write a function that returns the values of an array in reverse order.',
    details: ['Write `reverse(a)` using a slice with step `-1`', 'Don\'t use a loop or `np.flip`: the point is to learn the slice'],
    example: py`print(reverse(np.array([1, 2, 3])))   # [3 2 1]`,
    starter: py`import numpy as np


def reverse(a):
    # The same values, last first
    return a


print(reverse(np.array([1, 2, 3])))`,
    solution: py`import numpy as np


def reverse(a):
    return a[::-1]


print(reverse(np.array([1, 2, 3])))`,
    tests: [
      test('Reverses the values', py`_arr(reverse(_np.array([1, 2, 3])), [3, 2, 1], 'reverse([1, 2, 3])')
_arr(reverse(_np.array([7.5])), [7.5], 'reverse([7.5])')`),
      test('Uses a slice, no loop', py`_no_loops('reverse')
assert 'flip' not in _source(), 'Use a slice with step -1 instead of np.flip.'`),
    ],
    hints: ['A slice has three parts: `start:stop:step`. Leave start and stop empty and use step `-1`.'],
  }),
  q({
    n: 9, title: 'Keep the positive values', slug: 'keep-positive-values', topic: 'boolean masks',
    summary: 'Filter an array with a condition: a boolean mask.',
    question: 'Write a function that returns only the values greater than zero.',
    details: [
      'Write `positives(a)`',
      '`a > 0` gives an array of `True`/`False`; `a[a > 0]` keeps the values where it is `True`',
      'No loops',
    ],
    example: py`print(positives(np.array([3, -1, 0, 7, -5])))   # [3 7]`,
    starter: py`import numpy as np


def positives(a):
    # Only the values above zero, in their original order
    pass


print(positives(np.array([3, -1, 0, 7, -5])))`,
    solution: py`import numpy as np


def positives(a):
    return a[a > 0]


print(positives(np.array([3, -1, 0, 7, -5])))`,
    tests: [
      test('Keeps 3 and 7', py`_arr(positives(_np.array([3, -1, 0, 7, -5])), [3, 7], 'positives([3, -1, 0, 7, -5])')`),
      test('Zero is not positive; nothing left gives an empty array', py`_eq(positives(_np.array([0, -2])).size, 0, 'positives([0, -2]) size')
_arr(positives(_np.array([0.5, -0.5])), [0.5], 'positives([0.5, -0.5])')`),
      test('No loops', py`_no_loops('positives')`),
    ],
    hints: ['Print `a > 0` to see the mask.', 'Put the mask inside square brackets: `a[mask]`.'],
  }),
  q({
    n: 10, title: 'Count values above a limit', slug: 'count-above-limit', topic: 'boolean masks', minutes: 5,
    summary: 'Count matches by adding up a mask: True counts as 1.',
    question: 'Write a function that counts how many values are greater than a limit.',
    details: [
      'Write `count_above(a, limit)` that returns a whole number',
      'Hint: `(a > limit).sum()` adds the `True` values, and each `True` counts as 1',
    ],
    example: py`print(count_above(np.array([12, 40, 7, 55]), 10))   # 3`,
    starter: py`import numpy as np


def count_above(a, limit):
    # How many values are greater than limit?
    return 0


print(count_above(np.array([12, 40, 7, 55]), 10))`,
    solution: py`import numpy as np


def count_above(a, limit):
    return int((a > limit).sum())


print(count_above(np.array([12, 40, 7, 55]), 10))`,
    tests: [
      test('Three values above 10', py`_eq(int(count_above(_np.array([12, 40, 7, 55]), 10)), 3, 'count_above([12, 40, 7, 55], 10)')`),
      test('Equal is not above', py`_eq(int(count_above(_np.array([5, 5, 6]), 5)), 1, 'count_above([5, 5, 6], 5)')
_eq(int(count_above(_np.array([1, 2]), 9)), 0, 'count_above([1, 2], 9)')`),
      test('No loops', py`_no_loops('count_above')`),
    ],
    hints: ['`np.array([True, False, True]).sum()` is `2`.'],
  }),
  q({
    n: 11, title: 'Summary statistics', slug: 'summary-statistics', topic: 'aggregation',
    summary: 'Describe data with sum, mean, min and max in one line each.',
    question: 'Write a function that returns the total, average, smallest and largest value of an array.',
    details: [
      'Write `stats(a)` that returns a tuple `(total, mean, smallest, largest)`',
      'Use the array methods `a.sum()`, `a.mean()`, `a.min()` and `a.max()`',
    ],
    example: py`print(stats(np.array([4, 8, 6])))   # (18, 6.0, 4, 8)`,
    starter: py`import numpy as np


def stats(a):
    # Return (total, mean, smallest, largest)
    return 0, 0, 0, 0


print(stats(np.array([4, 8, 6])))`,
    solution: py`import numpy as np


def stats(a):
    return a.sum(), a.mean(), a.min(), a.max()


print(stats(np.array([4, 8, 6])))`,
    tests: [
      test('Three values', py`_t, _m, _lo, _hi = stats(_np.array([4, 8, 6]))
_close(_t, 18, 'total')
_close(_m, 6, 'mean')
_close(_lo, 4, 'smallest')
_close(_hi, 8, 'largest')`),
      test('Negative and decimal values', py`_t, _m, _lo, _hi = stats(_np.array([-2.5, 10, 0.5]))
_close(_t, 8, 'total')
_close(_m, 8 / 3, 'mean')
_close(_lo, -2.5, 'smallest')
_close(_hi, 10, 'largest')`),
      test('No loops', py`_no_loops('stats')`),
    ],
    hints: ['Each of these is a method on the array: `a.mean()`.'],
  }),
  q({
    n: 12, title: 'Reshape into a grid', slug: 'reshape-into-grid', topic: 'reshaping',
    summary: 'Turn a flat run of numbers into rows and columns with reshape.',
    question: 'Write a function that returns the numbers 0, 1, 2, … arranged in a grid with the given number of rows and columns.',
    details: [
      'Write `grid(rows, cols)` using `np.arange` and `.reshape(rows, cols)`',
      'Numbers fill the first row, then the second, and so on',
    ],
    example: py`print(grid(2, 3))
# [[0 1 2]
#  [3 4 5]]`,
    starter: py`import numpy as np


def grid(rows, cols):
    # 0, 1, 2, ... arranged as rows x cols
    pass


print(grid(2, 3))`,
    solution: py`import numpy as np


def grid(rows, cols):
    return np.arange(rows * cols).reshape(rows, cols)


print(grid(2, 3))`,
    tests: [
      test('2 rows, 3 columns', py`_arr(grid(2, 3), [[0, 1, 2], [3, 4, 5]], 'grid(2, 3)')`),
      test('One column and one row', py`_arr(grid(3, 1), [[0], [1], [2]], 'grid(3, 1)')
_arr(grid(1, 4), [[0, 1, 2, 3]], 'grid(1, 4)')`),
    ],
    hints: ['A grid of `rows × cols` needs `rows * cols` numbers.', '`.reshape` keeps the values and changes only the shape.'],
  }),
  q({
    n: 13, title: 'A row and a column', slug: 'row-and-column', topic: 'indexing',
    summary: 'Pick a whole row or a whole column out of a 2-D array.',
    question: 'Write a function that returns row `i` and column `j` of a 2-D array.',
    details: [
      'Write `row_and_column(m, i, j)` that returns a tuple `(row, column)`',
      '`m[i]` is row `i`; `m[:, j]` is column `j` (`:` means "every row")',
    ],
    example: py`m = np.array([[1, 2, 3], [4, 5, 6]])
print(row_and_column(m, 1, 0))   # (array([4, 5, 6]), array([1, 4]))`,
    starter: py`import numpy as np


def row_and_column(m, i, j):
    # Return (row i, column j)
    pass


m = np.array([[1, 2, 3], [4, 5, 6]])
print(row_and_column(m, 1, 0))`,
    solution: py`import numpy as np


def row_and_column(m, i, j):
    return m[i], m[:, j]


m = np.array([[1, 2, 3], [4, 5, 6]])
print(row_and_column(m, 1, 0))`,
    tests: [
      test('Row 1 and column 0', py`_r, _c = row_and_column(_np.array([[1, 2, 3], [4, 5, 6]]), 1, 0)
_arr(_r, [4, 5, 6], 'row 1')
_arr(_c, [1, 4], 'column 0')`),
      test('A 3 × 3 grid', py`_m = _np.arange(9).reshape(3, 3)
_r, _c = row_and_column(_m, 0, 2)
_arr(_r, [0, 1, 2], 'row 0')
_arr(_c, [2, 5, 8], 'column 2')`),
    ],
    hints: ['Inside `[ ]` the first position picks rows and the second picks columns: `m[row, column]`.'],
  }),
  q({
    n: 14, title: 'Replace negative values', slug: 'replace-negative-values', topic: 'boolean masks',
    summary: 'Change values that match a condition, without touching the original array.',
    question: 'Write a function that returns a copy of an array with every negative value replaced by 0.',
    details: [
      'Write `clip_negatives(a)`',
      'Don\'t change the array you were given: make a copy with `a.copy()` first, or use `np.where`',
      'No loops',
    ],
    example: py`print(clip_negatives(np.array([3, -2, 5, -7])))   # [3 0 5 0]`,
    starter: py`import numpy as np


def clip_negatives(a):
    # A copy of a with negatives replaced by 0
    a[a < 0] = 0
    return a


print(clip_negatives(np.array([3, -2, 5, -7])))`,
    solution: py`import numpy as np


def clip_negatives(a):
    result = a.copy()
    result[result < 0] = 0
    return result


print(clip_negatives(np.array([3, -2, 5, -7])))`,
    tests: [
      test('Negatives become 0', py`_arr(clip_negatives(_np.array([3, -2, 5, -7])), [3, 0, 5, 0], 'clip_negatives([3, -2, 5, -7])')
_arr(clip_negatives(_np.array([-0.5, 0.5])), [0, 0.5], 'clip_negatives([-0.5, 0.5])')`),
      test('The original array is not changed', py`_unchanged(clip_negatives, _np.array([1, -1, -3]))`),
      test('No loops', py`_no_loops('clip_negatives')`),
    ],
    hints: ['`a[a < 0] = 0` changes `a` itself. Do the same on `a.copy()`.', 'Or: `np.where(a < 0, 0, a)` builds a new array.'],
  }),
  q({
    n: 15, title: 'Round to whole numbers', slug: 'round-to-whole-numbers', topic: 'data types',
    summary: 'Round decimal values and change the array\'s type to whole numbers with astype.',
    question: 'Write a function that rounds an array of decimals to the nearest whole numbers and returns them as integers.',
    details: [
      'Write `round_to_int(a)`: round with `np.round`, then convert with `.astype(int)`',
      'Note: `.astype(int)` alone **cuts off** the decimals (2.9 becomes 2); round first',
      'NumPy rounds halves to the nearest even number: `np.round(2.5)` is `2.0`',
    ],
    example: py`print(round_to_int(np.array([1.2, 2.9, -0.6])))   # [ 1  3 -1]`,
    starter: py`import numpy as np


def round_to_int(a):
    # Round to the nearest whole number, as integers
    return a.astype(int)


print(round_to_int(np.array([1.2, 2.9, -0.6])))`,
    solution: py`import numpy as np


def round_to_int(a):
    return np.round(a).astype(int)


print(round_to_int(np.array([1.2, 2.9, -0.6])))`,
    tests: [
      test('Rounds, not cuts off', py`_r = round_to_int(_np.array([1.2, 2.9, -0.6]))
_arr(_r, [1, 3, -1], 'round_to_int([1.2, 2.9, -0.6])')`),
      test('Returns integers', py`_r = round_to_int(_np.array([4.4, 7.7]))
assert _r.dtype.kind == 'i', 'The result should hold integers (dtype int), got ' + str(_r.dtype)`),
    ],
    hints: ['Print `a.dtype` to see an array\'s type: `float64` or `int64`.'],
  }),
];
