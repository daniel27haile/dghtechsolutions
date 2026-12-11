## Level overview

The Medium level moves from "make it work" to "make it work well". You'll solve classic data problems (duplicates, anagrams, merging, searching), write your own sorting algorithms, build classes that work together, and take your first steps with closures, decorators and asynchronous code.

The questions work the same way as before: write your code in **main.py**, use **Run** to try it and **Run tests** to check it. Some tests now also check **speed**, so a solution that's correct but very slow on large inputs won't pass. These notes show the ideas that make code fast.

## What you will learn

- Using dictionaries to remember what you've seen, so one pass is enough
- Two pointers, and working with sorted data
- Nested data: flattening lists and comparing or copying structures with recursion
- Stacks, queues, binary search, selection sort and merge sort
- Classes with inheritance, and objects that protect their own data
- Closures and decorators: functions that make or wrap other functions
- `async` / `await`: waiting for slow work without freezing the program
- Small programs built from several functions: menus, forms, filters and pages

## Thinking about speed

A loop inside a loop over the same list does `n × n` steps. For 10 items that's 100; for 100,000 items it's ten billion, which is far too slow. Most Medium questions have a one-pass answer.

The usual trick is to **remember what you've seen** in a dictionary, because checking `key in my_dict` is instant no matter how big the dictionary is (checking `x in my_list` is not: it looks through the whole list).

```python
def two_sum(numbers, target):
    seen = {}                       # value -> index where we saw it
    for i, n in enumerate(numbers):
        if target - n in seen:
            return [seen[target - n], i]
        seen[n] = i
    return None
```

The same idea finds duplicates, the first repeated value, or the first unique character: one loop to count, or one loop that checks "have I seen this before?".

```figure big-o
```

## Two pointers

When data is sorted, two positions that move toward each other (or side by side) avoid nested loops. Merging two sorted lists is the classic example:

```python
def merge_sorted(a, b):
    i = j = 0
    result = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            result.append(a[i]); i += 1
        else:
            result.append(b[j]); j += 1
    return result + a[i:] + b[j:]
```

```figure two-pointers
```

## Recursion and nested data

A function that calls itself is **recursive**. It needs a simple case that stops, and a step that makes the problem smaller. It's the natural way to handle data nested to any depth:

```python
def deep_flatten(items):
    result = []
    for item in items:
        if isinstance(item, list):
            result.extend(deep_flatten(item))   # handle the inner list the same way
        else:
            result.append(item)
    return result

deep_flatten([1, [2, [3, [4]]]])   # [1, 2, 3, 4]
```

The same shape copies nested data (`deep_copy`) and compares it (`deep_equal`): check the type, then handle lists and dictionaries by recursing into their items.

**Shallow vs deep:** a shallow copy makes a new outer list but shares the inner lists, so changing an inner list changes both copies. A deep copy copies every level. `a is b` asks "is this the very same object?", while `a == b` asks "do they hold equal values?".

```figure recursion-stack
```

## Searching and sorting

**Binary search** finds a value in a *sorted* list by halving the range each step. A million items take about 20 steps:

```python
def binary_search(items, target):
    low, high = 0, len(items) - 1
    while low <= high:
        mid = (low + high) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1
```

**Selection sort** repeatedly finds the smallest remaining item and moves it to the front: simple, but `n × n` steps. **Merge sort** splits the list in half, sorts each half recursively, then merges them with the two-pointer merge above, which is much faster on big lists.

A sort is **stable** if equal items keep their original order. Merge sort is stable when the merge takes from the left half on ties (`<=`).

```figure binary-search
```

## Stacks and queues

A **stack** is last in, first out: `append` to push, `pop()` to take the newest. It's perfect for matching brackets: push each opener, and each closer must match the top of the stack.

A **queue** is first in, first out. Taking from the front of a list with `pop(0)` is slow because every other item moves along. Use `collections.deque`, which is fast at both ends:

```python
from collections import deque

queue = deque()
queue.append("a")
queue.append("b")
queue.popleft()    # 'a'
```

```figure stack-queue
```
