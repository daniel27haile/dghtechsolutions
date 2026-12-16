/** NumPy Advanced level, questions 1–10: vectorized algorithms on real-world shaped data. */
import { py, question, test } from './build';
import type { NpSpec } from './build';

const q = (s: NpSpec) => question('Advanced', s);

export const advanced = [
  q({
    n: 1, title: 'Moving average', slug: 'moving-average', topic: 'windows',
    summary: 'Smooth a noisy series by averaging each window of w values, without a loop.',
    question: 'Write a function that returns the average of every window of `w` consecutive values.',
    details: [
      'Write `moving_average(a, w)`; the result has `len(a) - w + 1` values',
      'One way: a running total with `np.cumsum`, then subtract the total from `w` positions earlier',
      'Another: `np.convolve(a, np.ones(w) / w, mode="valid")`',
      'No loops',
    ],
    example: py`print(moving_average(np.array([1, 2, 3, 4, 5]), 3))   # [2. 3. 4.]`,
    starter: py`import numpy as np


def moving_average(a, w):
    # Average of each window of w consecutive values
    return np.array([a[i:i + w].mean() for i in range(len(a) - w + 1)])


print(moving_average(np.array([1, 2, 3, 4, 5]), 3))`,
    solution: py`import numpy as np


def moving_average(a, w):
    totals = np.cumsum(np.insert(a.astype(float), 0, 0.0))
    return (totals[w:] - totals[:-w]) / w


print(moving_average(np.array([1, 2, 3, 4, 5]), 3))`,
    tests: [
      test('Windows of 3', py`_arr(moving_average(_np.array([1, 2, 3, 4, 5]), 3), [2, 3, 4], 'moving_average(..., 3)')`),
      test('Window of 1 and the whole array', py`_a = _np.array([4.0, 8.0, 6.0, 2.0])
_arr(moving_average(_a, 1), _a, 'w = 1')
_arr(moving_average(_a, 4), [5.0], 'w = 4')
_arr(moving_average(_np.array([10, 20, 0, 50]), 2), [15, 10, 25], 'w = 2')`),
      test('No loops', py`_no_loops('moving_average')`),
    ],
    hints: ['With `c = cumsum([0, a0, a1, ...])`, the sum of a window is `c[i + w] - c[i]`.'],
  }),
  q({
    n: 2, title: 'Distance between every pair', slug: 'pairwise-distances', topic: 'broadcasting',
    summary: 'Use broadcasting across a new axis to build a full distance table in one expression.',
    question: 'Given n points (one per row, any number of columns), return the n × n table of distances between every pair.',
    details: [
      'Write `pairwise(points)`; entry `[i, j]` is the distance from point `i` to point `j`',
      '`points[:, None, :] - points[None, :, :]` has shape `(n, n, d)`: every difference at once',
      'Square, add over the last axis, square-root. No loops',
    ],
    example: py`pts = np.array([[0, 0], [3, 4], [6, 8]])
print(pairwise(pts))
# [[ 0.  5. 10.]
#  [ 5.  0.  5.]
#  [10.  5.  0.]]`,
    starter: py`import numpy as np


def pairwise(points):
    # n x n table of distances between every pair of rows
    n = len(points)
    return np.zeros((n, n))


pts = np.array([[0, 0], [3, 4], [6, 8]])
print(pairwise(pts))`,
    solution: py`import numpy as np


def pairwise(points):
    diff = points[:, None, :] - points[None, :, :]
    return np.sqrt((diff ** 2).sum(axis=-1))


pts = np.array([[0, 0], [3, 4], [6, 8]])
print(pairwise(pts))`,
    tests: [
      test('Three points on a line', py`_arr(pairwise(_np.array([[0, 0], [3, 4], [6, 8]])), [[0, 5, 10], [5, 0, 5], [10, 5, 0]], 'pairwise')`),
      test('Three dimensions', py`_p = _np.array([[1, 2, 2], [0, 0, 0]])
_arr(pairwise(_p), [[0, 3], [3, 0]], 'pairwise in 3-D')`),
      test('No loops', py`_no_loops('pairwise')`),
    ],
    hints: ['`None` in an index adds an axis of length 1, which broadcasting then stretches.', 'Check the shape of each step with `print(x.shape)`.'],
  }),
  q({
    n: 3, title: 'One-hot encoding', slug: 'one-hot-encoding', topic: 'fancy indexing',
    summary: 'Turn class numbers into rows of 0s with a single 1: how labels are fed to models.',
    question: 'Write a function that turns an array of class numbers into a one-hot table.',
    details: [
      'Write `one_hot(labels, n_classes)`: one row per label, one column per class',
      'Row `i` is all zeros except a `1` in column `labels[i]`',
      'Start from `np.zeros((len(labels), n_classes))` and set the ones with `m[np.arange(len(labels)), labels] = 1`',
      'No loops',
    ],
    example: py`print(one_hot(np.array([0, 2, 1]), 3))
# [[1. 0. 0.]
#  [0. 0. 1.]
#  [0. 1. 0.]]`,
    starter: py`import numpy as np


def one_hot(labels, n_classes):
    # One row per label with a 1 in that label's column
    return np.zeros((len(labels), n_classes))


print(one_hot(np.array([0, 2, 1]), 3))`,
    solution: py`import numpy as np


def one_hot(labels, n_classes):
    m = np.zeros((len(labels), n_classes))
    m[np.arange(len(labels)), labels] = 1
    return m


print(one_hot(np.array([0, 2, 1]), 3))`,
    tests: [
      test('Three labels, three classes', py`_arr(one_hot(_np.array([0, 2, 1]), 3), [[1, 0, 0], [0, 0, 1], [0, 1, 0]], 'one_hot')`),
      test('Repeated labels and unused classes', py`_arr(one_hot(_np.array([1, 1]), 4), [[0, 1, 0, 0], [0, 1, 0, 0]], 'one_hot([1, 1], 4)')`),
      test('No loops', py`_no_loops('one_hot')`),
    ],
    hints: ['Indexing with two arrays picks pairs: `m[[0, 1], [2, 0]]` means `m[0, 2]` and `m[1, 0]`.'],
  }),
  q({
    n: 4, title: 'Fit a straight line', slug: 'fit-straight-line', topic: 'linear algebra',
    summary: 'Find the best-fitting line through points with least squares.',
    question: 'Given x and y values, return the slope and intercept of the straight line that fits them best (least squares).',
    details: [
      'Write `fit_line(x, y)` that returns `(slope, intercept)` as numbers',
      'Use `np.polyfit(x, y, 1)`, or build `A = np.column_stack([x, np.ones(len(x))])` and solve with `np.linalg.lstsq(A, y, rcond=None)`',
      'This is linear regression, the simplest machine-learning model',
    ],
    example: py`x = np.array([0, 1, 2, 3])
y = np.array([1, 3, 5, 7])
print(fit_line(x, y))   # (2.0, 1.0)`,
    starter: py`import numpy as np


def fit_line(x, y):
    # (slope, intercept) of the best straight line through the points
    return 0.0, 0.0


x = np.array([0, 1, 2, 3])
y = np.array([1, 3, 5, 7])
print(fit_line(x, y))`,
    solution: py`import numpy as np


def fit_line(x, y):
    A = np.column_stack([x, np.ones(len(x))])
    (slope, intercept), *_ = np.linalg.lstsq(A, y, rcond=None)
    return float(slope), float(intercept)


x = np.array([0, 1, 2, 3])
y = np.array([1, 3, 5, 7])
print(fit_line(x, y))`,
    tests: [
      test('Points exactly on y = 2x + 1', py`_s, _i = fit_line(_np.array([0, 1, 2, 3]), _np.array([1, 3, 5, 7]))
_close(_s, 2, 'slope')
_close(_i, 1, 'intercept')`),
      test('Noisy points', py`_x = _np.array([1.0, 2.0, 3.0, 4.0, 5.0])
_y = _np.array([2.2, 2.8, 4.1, 4.9, 6.0])
_s, _i = fit_line(_x, _y)
_close(_s, 0.97, 'slope')
_close(_i, 1.09, 'intercept')`),
    ],
    hints: ['`np.polyfit(x, y, 1)` returns `[slope, intercept]`.'],
  }),
  q({
    n: 5, title: 'An image is an array', slug: 'image-is-an-array', topic: 'images',
    summary: 'Treat a picture as a height × width × 3 array: make it gray and mirror it.',
    question: 'A color image is an array of shape (height, width, 3) holding red, green and blue. Convert it to grayscale, and mirror it left to right.',
    details: [
      'Write `to_gray(img)` that returns a (height, width) array: `0.299 × red + 0.587 × green + 0.114 × blue`',
      'Tip: `img @ np.array([0.299, 0.587, 0.114])` does the weighted sum for every pixel',
      'Write `mirror(img)` that flips the columns (left becomes right), keeping the shape',
      'No loops',
    ],
    example: py`img = np.zeros((2, 2, 3))
img[0, 0] = [255, 255, 255]   # one white pixel, top left
print(to_gray(img))           # [[255. 0.] [0. 0.]]
print(mirror(img)[0, 1])      # [255. 255. 255.]  (now top right)`,
    starter: py`import numpy as np


def to_gray(img):
    return img.mean(axis=2)


def mirror(img):
    return img[::-1]


img = np.zeros((2, 2, 3))
img[0, 0] = [255, 255, 255]
print(to_gray(img))
print(mirror(img)[0, 1])`,
    solution: py`import numpy as np


def to_gray(img):
    return img @ np.array([0.299, 0.587, 0.114])


def mirror(img):
    return img[:, ::-1]


img = np.zeros((2, 2, 3))
img[0, 0] = [255, 255, 255]
print(to_gray(img))
print(mirror(img)[0, 1])`,
    tests: [
      test('Grayscale uses the weights', py`_img = _np.zeros((1, 3, 3))
_img[0, 0] = [255, 0, 0]
_img[0, 1] = [0, 255, 0]
_img[0, 2] = [0, 0, 255]
_arr(to_gray(_img), [[76.245, 149.685, 29.07]], 'to_gray of red, green, blue')`),
      test('Mirror flips left and right only', py`_img = _np.arange(12).reshape(2, 2, 3)
_m = mirror(_img)
_eq(_m.shape, (2, 2, 3), 'shape')
_arr(_m[0, 0], _img[0, 1], 'top-left after mirroring')
_arr(_m[1, 1], _img[1, 0], 'bottom-right after mirroring')`),
      test('No loops', py`_no_loops('to_gray')
_no_loops('mirror')`),
    ],
    hints: ['Axis 0 is rows (up/down), axis 1 is columns (left/right), axis 2 is the color.', '`img[:, ::-1]` reverses the second axis.'],
  }),
  q({
    n: 6, title: 'Bucket values into ranges', slug: 'bucket-values', topic: 'histograms',
    summary: 'Count how many values fall into each range with np.histogram.',
    question: 'Given ages and the edges of age groups, count how many ages fall in each group.',
    details: [
      'Write `bucket_counts(values, edges)` that returns one count per group as an array',
      'Groups are `[edges[0], edges[1])`, `[edges[1], edges[2])`, …; the last group also includes its right edge',
      '`counts, _ = np.histogram(values, bins=edges)` does exactly this',
    ],
    example: py`ages = np.array([5, 17, 18, 30, 64, 65, 80])
print(bucket_counts(ages, [0, 18, 65, 120]))   # [2 3 2]`,
    starter: py`import numpy as np


def bucket_counts(values, edges):
    # How many values fall in each range between edges
    return np.zeros(len(edges) - 1, dtype=int)


ages = np.array([5, 17, 18, 30, 64, 65, 80])
print(bucket_counts(ages, [0, 18, 65, 120]))`,
    solution: py`import numpy as np


def bucket_counts(values, edges):
    counts, _ = np.histogram(values, bins=edges)
    return counts


ages = np.array([5, 17, 18, 30, 64, 65, 80])
print(bucket_counts(ages, [0, 18, 65, 120]))`,
    tests: [
      test('Children, adults, seniors', py`_arr(bucket_counts(_np.array([5, 17, 18, 30, 64, 65, 80]), [0, 18, 65, 120]), [2, 3, 2], 'bucket_counts')`),
      test('Edges: left included, last right edge included', py`_arr(bucket_counts(_np.array([0, 10, 20]), [0, 10, 20]), [1, 2], 'bucket_counts([0, 10, 20], [0, 10, 20])')`),
    ],
    hints: ['`np.histogram` returns two things: the counts and the edges.'],
  }),
  q({
    n: 7, title: 'Average per group', slug: 'average-per-group', topic: 'grouping',
    summary: 'Group values by a label and average each group with np.unique and np.bincount.',
    question: 'Given a department name for each employee and their salaries, return the average salary of each department.',
    details: [
      'Write `group_means(groups, values)` that returns `{group: mean}` with plain Python numbers',
      '`names, idx = np.unique(groups, return_inverse=True)` numbers each group `0, 1, 2, …`',
      '`np.bincount(idx, weights=values)` adds the values per group; `np.bincount(idx)` counts them',
      'Use NumPy for the math; a loop only to build the dictionary at the end is fine',
    ],
    example: py`groups = np.array(['IT', 'HR', 'IT', 'HR', 'IT'])
values = np.array([100, 60, 80, 40, 90])
print(group_means(groups, values))   # {'HR': 50.0, 'IT': 90.0}`,
    starter: py`import numpy as np


def group_means(groups, values):
    # {group: average value}
    return {}


groups = np.array(['IT', 'HR', 'IT', 'HR', 'IT'])
values = np.array([100, 60, 80, 40, 90])
print(group_means(groups, values))`,
    solution: py`import numpy as np


def group_means(groups, values):
    names, idx = np.unique(groups, return_inverse=True)
    means = np.bincount(idx, weights=values) / np.bincount(idx)
    return {str(n): float(m) for n, m in zip(names, means)}


groups = np.array(['IT', 'HR', 'IT', 'HR', 'IT'])
values = np.array([100, 60, 80, 40, 90])
print(group_means(groups, values))`,
    tests: [
      test('Two departments', py`_eq(group_means(_np.array(['IT', 'HR', 'IT', 'HR', 'IT']), _np.array([100, 60, 80, 40, 90])), {'HR': 50.0, 'IT': 90.0}, 'group_means')`),
      test('One group per value', py`_r = group_means(_np.array(['a', 'b', 'c']), _np.array([1.5, 2.0, 3.0]))
_eq(_r, {'a': 1.5, 'b': 2.0, 'c': 3.0}, 'group_means')`),
      test('Uses NumPy grouping', py`assert 'bincount' in _source() or 'add.at' in _source(), 'Use np.unique(..., return_inverse=True) with np.bincount to do the grouping in NumPy.'`),
    ],
    hints: ['Sums divided by counts give means: `np.bincount(idx, weights=values) / np.bincount(idx)`.'],
  }),
  q({
    n: 8, title: 'Where will customers be?', slug: 'markov-steps', topic: 'linear algebra',
    summary: 'Model movement between states with a transition matrix and matrix powers.',
    question: 'Customers move between three plans each month. Given the transition matrix and today\'s share on each plan, return the shares after n months.',
    details: [
      'Write `after_months(P, start, n)`: `P[i, j]` is the chance a customer on plan `i` moves to plan `j` in a month (each row adds up to 1)',
      'One month later the shares are `start @ P`; after n months, `start @ np.linalg.matrix_power(P, n)`',
      'No loops',
    ],
    example: py`P = np.array([[0.9, 0.1], [0.5, 0.5]])
print(after_months(P, np.array([1.0, 0.0]), 1))   # [0.9 0.1]`,
    starter: py`import numpy as np


def after_months(P, start, n):
    # Shares on each plan after n months
    return start @ P


P = np.array([[0.9, 0.1], [0.5, 0.5]])
print(after_months(P, np.array([1.0, 0.0]), 1))`,
    solution: py`import numpy as np


def after_months(P, start, n):
    return start @ np.linalg.matrix_power(P, n)


P = np.array([[0.9, 0.1], [0.5, 0.5]])
print(after_months(P, np.array([1.0, 0.0]), 1))`,
    tests: [
      test('One and two months', py`_P = _np.array([[0.9, 0.1], [0.5, 0.5]])
_arr(after_months(_P, _np.array([1.0, 0.0]), 1), [0.9, 0.1], '1 month')
_arr(after_months(_P, _np.array([1.0, 0.0]), 2), [0.86, 0.14], '2 months')`),
      test('Zero months and a long time', py`_P = _np.array([[0.8, 0.2, 0.0], [0.1, 0.8, 0.1], [0.0, 0.3, 0.7]])
_s = _np.array([0.2, 0.3, 0.5])
_arr(after_months(_P, _s, 0), _s, '0 months')
_r = after_months(_P, _s, 200)
_arr(_r @ _P, _r, 'after 200 months the shares no longer change')
_close(_r.sum(), 1, 'shares add up to 1')`),
      test('No loops', py`_no_loops('after_months')`),
    ],
    hints: ['`np.linalg.matrix_power(P, 0)` is the identity matrix, so 0 months returns `start`.'],
  }),
  q({
    n: 9, title: 'Find the outliers', slug: 'find-outliers', topic: 'statistics',
    summary: 'Flag unusual values with the interquartile-range rule using percentiles.',
    question: 'Write a function that returns the positions of outliers: values far below the first quartile or far above the third.',
    details: [
      'Write `outlier_positions(a)` that returns an array of positions (indexes)',
      '`q1, q3 = np.percentile(a, [25, 75])`, `iqr = q3 - q1`',
      'A value is an outlier when it is below `q1 - 1.5 * iqr` or above `q3 + 1.5 * iqr`',
      'Use `np.nonzero(mask)[0]` (or `np.where(mask)[0]`) to turn a mask into positions. No loops',
    ],
    example: py`print(outlier_positions(np.array([10, 12, 11, 13, 95, 12, -40])))   # [4 6]`,
    starter: py`import numpy as np


def outlier_positions(a):
    # Positions of values outside q1 - 1.5*iqr ... q3 + 1.5*iqr
    return np.array([], dtype=int)


print(outlier_positions(np.array([10, 12, 11, 13, 95, 12, -40])))`,
    solution: py`import numpy as np


def outlier_positions(a):
    q1, q3 = np.percentile(a, [25, 75])
    iqr = q3 - q1
    mask = (a < q1 - 1.5 * iqr) | (a > q3 + 1.5 * iqr)
    return np.nonzero(mask)[0]


print(outlier_positions(np.array([10, 12, 11, 13, 95, 12, -40])))`,
    tests: [
      test('One high and one low outlier', py`_arr(outlier_positions(_np.array([10, 12, 11, 13, 95, 12, -40])), [4, 6], 'outlier_positions')`),
      test('No outliers', py`_eq(outlier_positions(_np.array([1, 2, 3, 4, 5])).size, 0, 'outliers in 1..5')`),
      test('No loops', py`_no_loops('outlier_positions')`),
    ],
    hints: ['Combine masks with `|` (or) and `&` (and), with brackets around each comparison.'],
  }),
  q({
    n: 10, title: 'Game of Life in one step', slug: 'game-of-life-step', topic: 'simulation', minutes: 30,
    summary: 'Count every cell\'s neighbors at once with np.roll and apply the rules to the whole board.',
    question: 'Write one step of Conway\'s Game of Life for a board of 0s (dead) and 1s (alive) whose edges wrap around.',
    details: [
      'Write `life_step(board)` that returns the next board (same shape, 0s and 1s)',
      'A live cell with 2 or 3 live neighbors stays alive; a dead cell with exactly 3 becomes alive; every other cell is dead',
      'Neighbors are the 8 surrounding cells. Edges wrap: the left edge touches the right edge, the top touches the bottom',
      'Count neighbors for the whole board at once: add `np.roll(board, (dy, dx), axis=(0, 1))` for the 8 shifts. No `for` loops over cells',
    ],
    example: py`blinker = np.array([[0, 0, 0, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 0, 0, 0]])
print(life_step(blinker)[2])   # [0 1 1 1 0]  (the line turns sideways)`,
    starter: py`import numpy as np


def life_step(board):
    # The next generation, with edges wrapping around
    return board.copy()


blinker = np.array([[0, 0, 0, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 0, 0, 0]])
print(life_step(blinker))`,
    solution: py`import numpy as np

SHIFTS = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy, dx) != (0, 0)]


def life_step(board):
    neighbors = sum(np.roll(board, shift, axis=(0, 1)) for shift in SHIFTS)
    alive = (board == 1) & ((neighbors == 2) | (neighbors == 3))
    born = (board == 0) & (neighbors == 3)
    return (alive | born).astype(int)


blinker = np.array([[0, 0, 0, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 1, 0, 0],
                    [0, 0, 0, 0, 0]])
print(life_step(blinker))`,
    tests: [
      test('A blinker turns sideways and back', py`_b = _np.zeros((5, 5), dtype=int)
_b[1:4, 2] = 1
_n = life_step(_b)
_w = _np.zeros((5, 5), dtype=int)
_w[2, 1:4] = 1
_arr(_n, _w, 'after one step')
_arr(life_step(_n), _b, 'after two steps')`),
      test('A block stays the same; a lonely cell dies', py`_b = _np.zeros((4, 4), dtype=int)
_b[1:3, 1:3] = 1
_arr(life_step(_b), _b, 'block')
_c = _np.zeros((3, 3), dtype=int)
_c[1, 1] = 1
_arr(life_step(_c), _np.zeros((3, 3), dtype=int), 'single cell')`),
      test('Edges wrap around', py`_b = _np.zeros((5, 5), dtype=int)
_b[0, 0] = _b[0, 4] = _b[4, 0] = 1
_r = life_step(_b)
assert _r[4, 4] == 1, 'the corner cell (4, 4) has 3 live neighbors across the edges and should be born'`),
    ],
    hints: ['`np.roll(board, 1, axis=0)` moves every row down by one, wrapping the last row to the top.', 'Adding the 8 rolled boards gives each cell\'s neighbor count.'],
  }),
];
