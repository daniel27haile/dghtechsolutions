## Level overview

The Advanced level uses NumPy the way data scientists and ML engineers do: whole algorithms written as array expressions. You build moving averages, distance tables, one-hot encodings, a linear regression, image transforms, group-by summaries, a Markov model, an outlier detector and a cellular automaton, each without looping over individual values.

## What you will learn

- Sliding windows with `cumsum` and `convolve`
- Broadcasting across a new axis with `None`
- Fancy indexing: picking positions with arrays of indexes
- Least squares with `np.linalg.lstsq` and `np.polyfit`
- Images as 3-D arrays
- Histograms, percentiles and grouping with `bincount`
- Matrix powers for repeated steps
- Shifting a whole grid with `np.roll`

## Thinking in arrays

The habit to build: before writing a loop, describe the answer as an operation on whole arrays. Three questions help:

1. **What shape is the answer?** One value per row? An n × n table?
2. **Which shapes do I have?** Print `x.shape` at every step.
3. **Can broadcasting or a cumulative operation build it?** Often yes.

## Sliding windows

A running total makes every window's sum one subtraction:

```python
a = np.array([1, 2, 3, 4, 5])
c = np.cumsum(np.insert(a, 0, 0))   # [ 0  1  3  6 10 15]
w = 3
(c[w:] - c[:-w]) / w                # [2. 3. 4.]   average of each window of 3
```

`np.convolve(a, np.ones(w) / w, mode='valid')` gives the same result.

## New axes for pairwise work

`None` in an index adds an axis of length 1. With two different new axes, broadcasting makes every pair:

```python
p = np.array([[0, 0], [3, 4], [6, 8]])   # shape (3, 2)
diff = p[:, None, :] - p[None, :, :]     # shape (3, 3, 2): every difference
dist = np.sqrt((diff ** 2).sum(axis=-1)) # shape (3, 3)
```

Memory grows with n², so this suits hundreds or thousands of points, not millions.

## Fancy indexing

Index with arrays to pick or set many positions at once. Two index arrays pick pairs:

```python
labels = np.array([0, 2, 1])
m = np.zeros((3, 3))
m[np.arange(3), labels] = 1     # one-hot: row i gets a 1 in column labels[i]
```

## Least squares

To fit `y ≈ slope * x + intercept`, put a column of ones next to x and let NumPy solve it:

```python
A = np.column_stack([x, np.ones(len(x))])
(slope, intercept), *_ = np.linalg.lstsq(A, y, rcond=None)
```

`np.polyfit(x, y, 1)` does the same for a straight line. This is linear regression: the same idea scikit-learn's `LinearRegression` uses.

## Images

A color image is an array of shape `(height, width, 3)`: red, green and blue for every pixel.

```python
img[0, 0]                         # the top-left pixel: [r g b]
img[:, ::-1]                      # mirror left to right
img[::-1]                         # flip upside down
img @ np.array([0.299, 0.587, 0.114])   # grayscale: weighted sum of the colors
```

## Percentiles, histograms and groups

```python
q1, q3 = np.percentile(a, [25, 75])
counts, edges = np.histogram(ages, bins=[0, 18, 65, 120])

names, idx = np.unique(groups, return_inverse=True)   # idx numbers each group 0, 1, 2…
np.bincount(idx, weights=values) / np.bincount(idx)   # mean per group
```

Turn a mask into positions with `np.nonzero(mask)[0]`. Combine masks with `&` and `|`, with brackets around each comparison: `(a < low) | (a > high)`.

## Repeated steps as matrix powers

If one step is "multiply by P", then n steps is "multiply by P to the power n":

```python
shares_next = shares @ P
shares_n = shares @ np.linalg.matrix_power(P, n)
```

## Shifting a whole grid

`np.roll` shifts an array and wraps values around the edge. Adding the 8 shifted copies of a grid gives every cell's neighbor count at once:

```python
neighbors = sum(np.roll(board, (dy, dx), axis=(0, 1))
                 for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy, dx) != (0, 0))
```

That loop runs 8 times regardless of the board's size; the work on cells is all NumPy.

## Common mistakes

- Losing track of shapes. Print them; write the expected shape in a comment.
- Using `and` / `or` with arrays. Use `&` / `|` and brackets.
- Building an n × n table for huge n. Check the memory: n² values.
- Forgetting that `np.histogram`'s last bin includes its right edge, and the others don't.
