## Level overview

The Medium level is about writing code that works **well**: fast enough for large inputs, correct on edge cases, and organised so it's easy to change. You'll write classic algorithms, data structures, classes and closures, your first async code, and interactive page components.

Some tests now use large inputs (100,000 items) with a time limit. A solution that is correct but loops inside a loop will fail them, and that is on purpose.

## What you will learn

- Fast lookups with `Map` and objects: O(n) instead of O(n²)
- Grouping, counting and comparing collections
- Two-pointer techniques and in-place array changes
- Recursion: flattening, deep equality, deep copies
- Searching and sorting: binary search, selection sort, merge sort
- Stacks, queues and bracket matching
- Classes, private fields and inheritance
- Closures: counters, `once`, `memoize`, `debounce`, `throttle`
- Promises and `async`/`await`; fetching data on a page
- Components: forms with validation, filtering, a to-do list, tabs, pagination

## Speed: avoid loops inside loops

`array.includes(x)` and `indexOf` look at every item. Calling them inside a loop over the same array is O(n²): 100,000 items means about 10 billion steps. A `Map` (or `Set`) lookup is about one step, so the whole job becomes O(n).

```js
function removeDuplicates(items) {
  const seen = new Map();
  const result = [];
  for (const item of items) {
    if (!seen.has(item)) {
      seen.set(item, true);
      result.push(item);
    }
  }
  return result;
}
```

Two-sum is the standard example. Remember each number's index, and ask whether the number you still need has already appeared:

```js
function twoSum(numbers, target) {
  const indexOf = new Map();
  for (let i = 0; i < numbers.length; i++) {
    const need = target - numbers[i];
    if (indexOf.has(need)) return [indexOf.get(need), i];
    indexOf.set(numbers[i], i);
  }
  return null;
}
```

`Map` keeps keys of any type (`1` and `'1'` stay different) and remembers insertion order. Use a plain object when keys are strings and you want to return it as data.

```figure big-o
```

## Counting and grouping

```js
const counts = {};
for (const word of words) {
  counts[word] = (counts[word] ?? 0) + 1;
}
```

Grouping is the same idea with arrays: `(groups[key] ??= []).push(item)`.

## Two pointers

Merging two sorted arrays: keep an index into each and always take the smaller front item. That's O(n + m) with no sorting:

```js
let i = 0, j = 0;
const out = [];
while (i < a.length && j < b.length) {
  out.push(a[i] <= b[j] ? a[i++] : b[j++]);
}
while (i < a.length) out.push(a[i++]);
while (j < b.length) out.push(b[j++]);
```

```figure two-pointers
```

## Recursion

A recursive function calls itself on a smaller piece and has a **base case** that stops it.

```js
function deepFlatten(items) {
  const out = [];
  for (const item of items) {
    if (Array.isArray(item)) out.push(...deepFlatten(item));
    else out.push(item);
  }
  return out;
}
```

Deep equality and deep copies follow the same shape: primitives are the base case; arrays and objects recurse into each value. Check `Array.isArray` before `typeof x === 'object'`, because arrays are objects too, and so is `null`.

```figure recursion-stack
```

## Searching and sorting

**Binary search** works on sorted data: look at the middle, then throw away the half that can't contain the target. A million items take about 20 steps.

```js
let low = 0, high = sorted.length - 1;
while (low <= high) {
  const mid = Math.floor((low + high) / 2);
  if (sorted[mid] === target) return mid;
  if (sorted[mid] < target) low = mid + 1;
  else high = mid - 1;
}
return -1;
```

**Selection sort** is simple but O(n²). **Merge sort** splits the array in half, sorts each half recursively, and merges them with the two-pointer loop above: O(n log n), fast enough for 100,000 numbers.

A sort is **stable** when equal items keep their original order. That matters when you sort by one property after another.

```figure binary-search
```

## Stacks and queues

A stack is last in, first out (`push` / `pop`). It's what you need for matching brackets: push each opener, and each closer must match the top of the stack. A queue is first in, first out. `array.shift()` is slow for large queues because every item moves, so keep a `head` index instead.

```figure stack-queue
```
