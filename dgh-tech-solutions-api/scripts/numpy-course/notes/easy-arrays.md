## Level overview

NumPy is the library almost all data work in Python is built on: pandas, Matplotlib, scikit-learn and most machine-learning tools store their numbers in NumPy arrays. In this level you learn to create arrays, read their shape, do math on a whole array at once, pick values out of them and summarize them.

You need basic Python first: variables, functions with `return`, lists and `if`. If those are new, start with the Python path.

### How the questions work

Each question has a **main.py** file. The first line is usually `import numpy as np`; the first time you run it, the browser downloads NumPy (a few seconds), then keeps a copy, so later runs are instant.

- **Run** runs `main.py` and shows what it prints.
- **Run tests** calls your function with different arrays and compares the answers.
- Many questions say **no loops**. The tests check it. Doing math on a whole array at once is the main skill NumPy teaches, and it is often 10 to 100 times faster than a Python loop.

## What you will learn

- Creating arrays: `np.array`, `np.zeros`, `np.ones`, `np.arange`, `np.linspace`
- Reading an array: `ndim`, `shape`, `size`, `dtype`
- Math on whole arrays without loops (vectorized code)
- Indexing and slicing, in one and two dimensions
- Boolean masks: filtering and counting with conditions
- Summaries: `sum`, `mean`, `min`, `max`
- Reshaping and changing types

## Creating arrays

An array is a grid of values that all have the same type. Make one from a list:

```python
import numpy as np

a = np.array([1, 2, 3, 4])
print(a)          # [1 2 3 4]   (no commas: that's how arrays print)
print(type(a))    # <class 'numpy.ndarray'>
```

Common ways to make arrays without typing every value:

```python
np.zeros(3)              # [0. 0. 0.]
np.ones(2)               # [1. 1.]
np.arange(0, 10, 2)      # [0 2 4 6 8]       like range(): stop not included
np.linspace(0, 1, 5)     # [0. 0.25 0.5 0.75 1.]   stop included
```

## Shape, size and type

```python
m = np.array([[1, 2, 3],
              [4, 5, 6]])
m.ndim     # 2        number of dimensions
m.shape    # (2, 3)   2 rows, 3 columns
m.size     # 6        number of values
m.dtype    # int64    the type of every value
```

A flat array of 5 values has shape `(5,)`. The comma matters: it is a tuple with one number.

`a.astype(int)` converts to whole numbers by **cutting off** decimals (2.9 becomes 2). To round, use `np.round(a).astype(int)`. NumPy rounds halves to the nearest even number: `np.round(2.5)` is `2.0`.

## Math on the whole array

Arithmetic with a number applies to every value. No loop needed:

```python
prices = np.array([10.0, 20.0, 30.0])
prices * 1.2         # [12. 24. 36.]
prices - 5           # [ 5. 15. 25.]
```

Arithmetic between two arrays of the same shape works position by position:

```python
np.array([1, 2, 3]) + np.array([10, 20, 30])    # [11 22 33]
```

Compare this with a Python loop:

```python
# Python list: a loop
result = []
for p in prices:
    result.append(p * 1.2)

# NumPy: one expression, and much faster on big data
result = prices * 1.2
```

Functions like `np.sqrt`, `np.abs`, `np.round` also work on every value at once.

## Indexing and slicing

One dimension works like a list:

```python
a = np.array([5, 8, 2, 9, 4])
a[0]       # 5      first
a[-1]      # 4      last
a[1:4]     # [8 2 9]   positions 1, 2, 3
a[::-1]    # [4 9 2 8 5]   reversed (step -1)
```

Two dimensions take `[row, column]`. A `:` means "all":

```python
m = np.array([[1, 2, 3],
              [4, 5, 6]])
m[1, 2]    # 6          row 1, column 2
m[0]       # [1 2 3]    row 0
m[:, 1]    # [2 5]      column 1, every row
```

## Boolean masks

A comparison gives an array of `True` / `False`, one per value. Use it inside `[ ]` to keep the matching values:

```python
a = np.array([3, -1, 0, 7, -5])
a > 0          # [ True False False  True False]
a[a > 0]       # [3 7]
(a > 0).sum()  # 2     True counts as 1
```

Change the matching values by assigning to them. This changes the array itself, so work on a copy when a function must not modify its input:

```python
b = a.copy()
b[b < 0] = 0      # [3 0 0 7 0]   a is unchanged
np.where(a < 0, 0, a)   # the same, as a new array in one step
```

## Summaries

```python
a = np.array([4, 8, 6])
a.sum()    # 18
a.mean()   # 6.0
a.min()    # 4
a.max()    # 8
```

## Reshaping

`reshape` keeps the values and changes the shape. The number of values must match:

```python
np.arange(6).reshape(2, 3)
# [[0 1 2]
#  [3 4 5]]
```

## Common mistakes

- Returning a list instead of an array. `np.array(...)` turns a list into an array.
- Writing `a.shape()`: `shape`, `size`, `ndim` and `dtype` are attributes, without brackets.
- Changing the array you were given. `a[a < 0] = 0` modifies `a`; use `a.copy()` first.
- Writing a `for` loop out of habit. Ask: can this be one expression on the whole array?
