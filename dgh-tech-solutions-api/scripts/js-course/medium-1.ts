/** JavaScript Medium level, questions 1–25: arrays, strings, objects, recursion and algorithms. */
import { js, question, test } from './build';
import type { JsSpec } from './build';

const q = (s: JsSpec) => question('Intermediate', s);

export const mediumPart1 = [
  q({
    n: 1, title: 'Remove duplicates', slug: 'remove-duplicates', topic: 'arrays',
    summary: 'Keep the first copy of each value, in order, without a Set.',
    question: 'Write a function that removes duplicate values from an array without using Set.',
    details: ['Write `removeDuplicates(items)` that returns a new array', 'Keep the **first** time each value appears, in the original order', 'No `Set`; use an object or a `Map` to remember what you\'ve seen'],
    example: js`console.log(removeDuplicates([3, 1, 3, 2, 1]));  // [3, 1, 2]`,
    starter: js`function removeDuplicates(items) {
  // Remember the values you have seen
  return items;
}

console.log(removeDuplicates([3, 1, 3, 2, 1]));`,
    solution: js`function removeDuplicates(items) {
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

console.log(removeDuplicates([3, 1, 3, 2, 1]));`,
    tests: [
      test('Keeps the first copy of each value', js`_fn(typeof removeDuplicates, 'removeDuplicates');
_forbid(['Set'], () => {
  _eq(removeDuplicates([3, 1, 3, 2, 1]), [3, 1, 2], 'removeDuplicates([3, 1, 3, 2, 1])');
  _eq(removeDuplicates(['b', 'a', 'b']), ['b', 'a'], 'removeDuplicates(["b", "a", "b"])');
  _eq(removeDuplicates([]), [], 'removeDuplicates([])');
});`),
      test('1 and "1" are different values', js`_forbid(['Set'], () => _eq(removeDuplicates([1, '1', 1]), [1, '1'], 'removeDuplicates([1, "1", 1])'));`),
      test('Fast on a long array', js`const big = [];
for (let i = 0; i < 100000; i++) big.push(i % 50000);
const t = performance.now();
const out = _forbid(['Set'], () => removeDuplicates(big));
_eq(out.length, 50000, 'unique values in a 100,000-item array');
assert(performance.now() - t < 500, 'Too slow: checking each item against the result array is O(n²). Remember seen values in a Map or object.');`),
    ],
    hints: ['A `Map` answers "have I seen this?" instantly with `seen.has(item)`.', 'An object works for strings, but its keys are always text, so `1` and `"1"` would clash: a `Map` keeps them apart.'],
  }),
  q({
    n: 2, title: 'Intersection of two arrays', slug: 'array-intersection', topic: 'arrays',
    summary: 'Find the values two arrays share.',
    question: 'Write a function that returns the intersection of two arrays.',
    details: ['Write `intersection(a, b)`: the values that appear in both arrays', 'Keep the order of `a`, and list each value once'],
    example: js`console.log(intersection([1, 2, 3, 4], [4, 2, 9]));  // [2, 4]`,
    starter: js`function intersection(a, b) {
  // Values in both arrays, in a's order, once each
  return [];
}

console.log(intersection([1, 2, 3, 4], [4, 2, 9]));`,
    solution: js`function intersection(a, b) {
  const inB = new Set(b);
  const added = new Set();
  const result = [];
  for (const value of a) {
    if (inB.has(value) && !added.has(value)) {
      added.add(value);
      result.push(value);
    }
  }
  return result;
}

console.log(intersection([1, 2, 3, 4], [4, 2, 9]));`,
    tests: [
      test('Shared values in the order of a', js`_fn(typeof intersection, 'intersection');
_eq(intersection([1, 2, 3, 4], [4, 2, 9]), [2, 4], 'intersection([1, 2, 3, 4], [4, 2, 9])');
_eq(intersection(['x', 'y'], ['z']), [], 'nothing shared');`),
      test('Each value once', js`_eq(intersection([2, 2, 1, 2], [2, 1, 1]), [2, 1], 'intersection([2, 2, 1, 2], [2, 1, 1])');
_eq(intersection([], [1]), [], 'intersection([], [1])');`),
    ],
    hints: ['Put `b` in a `Set` so each "is it in b?" check is instant.', 'A second Set remembers what you already added to the result.'],
  }),
  q({
    n: 3, title: 'Difference of two arrays', slug: 'array-difference', topic: 'arrays', minutes: 10,
    summary: 'Keep the items of one array that the other doesn\'t have.',
    question: 'Write a function that returns the difference between two arrays.',
    details: ['Write `difference(a, b)`: the items of `a` that are not in `b`', 'Keep the order of `a`; repeated values stay repeated'],
    example: js`console.log(difference([1, 2, 2, 3], [2]));  // [1, 3]`,
    starter: js`function difference(a, b) {
  // Items of a that are not in b
  return a;
}

console.log(difference([1, 2, 2, 3], [2]));`,
    solution: js`function difference(a, b) {
  const inB = new Set(b);
  return a.filter(value => !inB.has(value));
}

console.log(difference([1, 2, 2, 3], [2]));`,
    tests: [
      test('Removes values that are in b', js`_fn(typeof difference, 'difference');
_eq(difference([1, 2, 2, 3], [2]), [1, 3], 'difference([1, 2, 2, 3], [2])');
_eq(difference(['a', 'b'], []), ['a', 'b'], 'difference(["a", "b"], [])');`),
      test('Repeats stay repeated', js`_eq(difference([5, 1, 5, 7], [7]), [5, 1, 5], 'difference([5, 1, 5, 7], [7])');
_eq(difference([1, 2], [1, 2, 3]), [], 'everything removed');`),
    ],
    hints: ['`a.filter(value => !inB.has(value))` keeps the items you want.'],
  }),
  q({
    n: 4, title: 'Group records by a property', slug: 'group-by', topic: 'objects',
    summary: 'Build an object of arrays, one per group.',
    question: 'Write a function that groups an array of objects by a selected property.',
    details: [
      'Write `groupBy(records, key)` that returns an object: each value of `key` → the array of records with that value',
      'Keep the records\' order inside each group',
      'Records that don\'t have the property are left out',
      'Build it yourself (no `Object.groupBy`)',
    ],
    example: js`const people = [{ name: 'Ada', team: 'red' }, { name: 'Bo', team: 'blue' }, { name: 'Cy', team: 'red' }];
console.log(groupBy(people, 'team'));
// { red: [Ada, Cy], blue: [Bo] }  (the full objects)`,
    starter: js`function groupBy(records, key) {
  // { value: [records…], … }
  return {};
}

console.log(groupBy([{ name: 'Ada', team: 'red' }, { name: 'Bo', team: 'blue' }], 'team'));`,
    solution: js`function groupBy(records, key) {
  const groups = {};
  for (const record of records) {
    if (!(key in record)) {
      continue;
    }
    const value = record[key];
    if (!groups[value]) {
      groups[value] = [];
    }
    groups[value].push(record);
  }
  return groups;
}

console.log(groupBy([{ name: 'Ada', team: 'red' }, { name: 'Bo', team: 'blue' }], 'team'));`,
    tests: [
      test('Groups records by the property', js`_fn(typeof groupBy, 'groupBy');
const ada = { name: 'Ada', team: 'red' }, bo = { name: 'Bo', team: 'blue' }, cy = { name: 'Cy', team: 'red' };
_forbid(['groupBy'], () => _eq(groupBy([ada, bo, cy], 'team'), { red: [ada, cy], blue: [bo] }, 'groupBy(people, "team")'));`),
      test('The groups hold the original records', js`const ada = { name: 'Ada', team: 'red' };
const out = _forbid(['groupBy'], () => groupBy([ada], 'team'));
assert(out.red && out.red[0] === ada, 'Put the records themselves in the groups, not copies');`),
      test('Records without the property are left out', js`const a = { n: 1, size: 'S' }, b = { n: 2 };
_forbid(['groupBy'], () => {
  _eq(groupBy([a, b], 'size'), { S: [a] }, 'groupBy with a missing property');
  _eq(groupBy([], 'size'), {}, 'groupBy([], "size")');
});`),
    ],
    hints: ['Create the group\'s array the first time you see a value, then `push` into it.', '`key in record` tells you whether the record has the property.'],
  }),
  q({
    n: 5, title: 'Word frequencies', slug: 'word-frequencies', topic: 'strings',
    summary: 'Count words in a sentence, ignoring case and punctuation.',
    question: 'Write a function that counts how many times each word appears in a sentence.',
    details: ['Write `wordFrequencies(sentence)` that returns an object of word → count', 'Ignore case, and ignore the punctuation `. , ! ? ; :`', 'Words are separated by one or more spaces'],
    example: js`console.log(wordFrequencies('The cat and the hat.'));
// { the: 2, cat: 1, and: 1, hat: 1 }`,
    starter: js`function wordFrequencies(sentence) {
  // Lower-case, remove punctuation, split into words, count
  return {};
}

console.log(wordFrequencies('The cat and the hat.'));`,
    solution: js`function wordFrequencies(sentence) {
  const counts = {};
  const words = sentence.toLowerCase().replace(/[.,!?;:]/g, '').split(' ');
  for (const word of words) {
    if (word === '') {
      continue;
    }
    counts[word] = (counts[word] ?? 0) + 1;
  }
  return counts;
}

console.log(wordFrequencies('The cat and the hat.'));`,
    tests: [
      test('Counts each word', js`_fn(typeof wordFrequencies, 'wordFrequencies');
_eq(wordFrequencies('the cat and the hat'), { the: 2, cat: 1, and: 1, hat: 1 }, 'wordFrequencies("the cat and the hat")');`),
      test('Ignores case and punctuation', js`_eq(wordFrequencies('Go, go, GO!'), { go: 3 }, 'wordFrequencies("Go, go, GO!")');
_eq(wordFrequencies('Yes? Yes; no: no.'), { yes: 2, no: 2 }, 'wordFrequencies("Yes? Yes; no: no.")');`),
      test('Extra spaces and empty text', js`_eq(wordFrequencies('  big   big  day '), { big: 2, day: 1 }, 'extra spaces');
_eq(wordFrequencies(''), {}, 'wordFrequencies("")');`),
    ],
    hints: ['`text.replace(/[.,!?;:]/g, \'\')` removes those punctuation marks.', 'Skip empty strings left over from repeated spaces (or split with `/\\s+/` after trimming).'],
  }),
  q({
    n: 6, title: 'First unique character', slug: 'first-unique-char', topic: 'strings',
    summary: 'Count first, then find: two passes over a string.',
    question: 'Write a function that returns the first character in a string that appears only once.',
    details: ['Write `firstUnique(text)`', 'Upper and lower case are different characters', 'Return `null` if every character repeats'],
    example: js`console.log(firstUnique('swiss'));  // "w"`,
    starter: js`function firstUnique(text) {
  // Count each character, then find the first with a count of 1
  return null;
}

console.log(firstUnique('swiss'));`,
    solution: js`function firstUnique(text) {
  const counts = new Map();
  for (const char of text) {
    counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  for (const char of text) {
    if (counts.get(char) === 1) {
      return char;
    }
  }
  return null;
}

console.log(firstUnique('swiss'));`,
    tests: [
      test('Finds the first character that appears once', js`_fn(typeof firstUnique, 'firstUnique');
_eq(firstUnique('swiss'), 'w', 'firstUnique("swiss")');
_eq(firstUnique('aabbcdd'), 'c', 'firstUnique("aabbcdd")');
_eq(firstUnique('z'), 'z', 'firstUnique("z")');`),
      test('Case matters', js`_eq(firstUnique('aA'), 'a', 'firstUnique("aA")');
_eq(firstUnique('aAbBa'), 'A', 'firstUnique("aAbBa")');`),
      test('No unique character returns null', js`_eq(firstUnique('aabb'), null, 'firstUnique("aabb")');
_eq(firstUnique(''), null, 'firstUnique("")');`),
    ],
    hints: ['First loop: count every character in a `Map`. Second loop: return the first one whose count is 1.'],
  }),
  q({
    n: 7, title: 'Anagrams', slug: 'anagrams', topic: 'strings', minutes: 10,
    summary: 'Compare letter counts of two strings.',
    question: 'Write a function that checks whether two strings are anagrams.',
    details: ['Write `areAnagrams(a, b)` that returns `true` or `false`', 'Anagrams use exactly the same letters the same number of times', 'Ignore case and spaces: `"Dormitory"` and `"Dirty room"` are anagrams'],
    example: js`console.log(areAnagrams('listen', 'silent'));  // true`,
    starter: js`function areAnagrams(a, b) {
  // Same letters, same counts (ignore case and spaces)
  return false;
}

console.log(areAnagrams('listen', 'silent'));`,
    solution: js`function letterCounts(text) {
  const counts = new Map();
  for (const char of text.toLowerCase()) {
    if (char !== ' ') {
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }
  }
  return counts;
}

function areAnagrams(a, b) {
  const ca = letterCounts(a);
  const cb = letterCounts(b);
  if (ca.size !== cb.size) {
    return false;
  }
  for (const [char, count] of ca) {
    if (cb.get(char) !== count) {
      return false;
    }
  }
  return true;
}

console.log(areAnagrams('listen', 'silent'));`,
    tests: [
      test('Anagrams', js`_fn(typeof areAnagrams, 'areAnagrams');
_eq(areAnagrams('listen', 'silent'), true, 'areAnagrams("listen", "silent")');
_eq(areAnagrams('Dormitory', 'Dirty room'), true, 'areAnagrams("Dormitory", "Dirty room")');`),
      test('Not anagrams', js`_eq(areAnagrams('apple', 'pale'), false, 'areAnagrams("apple", "pale")');
_eq(areAnagrams('aab', 'abb'), false, 'same letters, different counts');
_eq(areAnagrams('abc', 'abcd'), false, 'different lengths');`),
    ],
    hints: ['Count the letters of each string, then compare the two counts.', 'Sorting the letters of both strings and comparing also works.'],
  }),
  q({
    n: 8, title: 'Longest word', slug: 'longest-word', topic: 'strings', minutes: 10,
    summary: 'Clean a sentence and compare word lengths.',
    question: 'Write a function that finds the longest word in a sentence.',
    details: ['Write `longestWord(sentence)`', 'Ignore the punctuation `. , ! ? ; :`', 'If two words tie, return the first; an empty sentence returns `""`'],
    example: js`console.log(longestWord('I love programming!'));  // "programming"`,
    starter: js`function longestWord(sentence) {
  // Remove punctuation, split, keep the longest
  return '';
}

console.log(longestWord('I love programming!'));`,
    solution: js`function longestWord(sentence) {
  let longest = '';
  for (const word of sentence.replace(/[.,!?;:]/g, '').split(' ')) {
    if (word.length > longest.length) {
      longest = word;
    }
  }
  return longest;
}

console.log(longestWord('I love programming!'));`,
    tests: [
      test('Finds the longest word', js`_fn(typeof longestWord, 'longestWord');
_eq(longestWord('I love programming!'), 'programming', 'longestWord("I love programming!")');
_eq(longestWord('Hello, wonderful world.'), 'wonderful', 'punctuation is ignored');`),
      test('Ties go to the first word', js`_eq(longestWord('cat dog'), 'cat', 'longestWord("cat dog")');
_eq(longestWord('big small medium'), 'medium', 'longestWord("big small medium")');`),
      test('Empty sentence', js`_eq(longestWord(''), '', 'longestWord("")');`),
    ],
    hints: ['Use `>` (not `>=`) so a later word of the same length doesn\'t replace the first.'],
  }),
  q({
    n: 9, title: 'Compress a string', slug: 'compress-string', topic: 'strings',
    summary: 'Run-length encoding: count each run of repeated characters.',
    question: 'Write a function that compresses repeated characters, such as "aaabbc" into "a3b2c1".',
    details: ['Write `compress(text)`', 'Each run of the same character becomes the character followed by its count', 'Runs are counted separately: `"aabaa"` → `"a2b1a2"`; an empty string returns `""`'],
    example: js`console.log(compress('aaabbc'));  // "a3b2c1"`,
    starter: js`function compress(text) {
  // Character followed by the length of its run
  return text;
}

console.log(compress('aaabbc'));`,
    solution: js`function compress(text) {
  let result = '';
  let i = 0;
  while (i < text.length) {
    let run = 1;
    while (text[i + run] === text[i]) {
      run++;
    }
    result += text[i] + run;
    i += run;
  }
  return result;
}

console.log(compress('aaabbc'));`,
    tests: [
      test('Compresses runs', js`_fn(typeof compress, 'compress');
_eq(compress('aaabbc'), 'a3b2c1', 'compress("aaabbc")');
_eq(compress('abc'), 'a1b1c1', 'compress("abc")');`),
      test('Runs are counted separately', js`_eq(compress('aabaa'), 'a2b1a2', 'compress("aabaa")');
_eq(compress('zzzzzzzzzzzz'), 'z12', 'twelve z\'s');`),
      test('Empty text', js`_eq(compress(''), '', 'compress("")');`),
    ],
    hints: ['From each position, count how far the same character continues.', 'Then jump ahead by the length of the run.'],
  }),
  q({
    n: 10, title: 'Expand a compressed string', slug: 'expand-string', topic: 'strings',
    summary: 'Read a character, then read its (possibly multi-digit) count.',
    question: 'Write a function that expands a compressed string, such as "a3b2c1" into "aaabbc".',
    details: ['Write `expand(text)`: each character is followed by its count', 'Counts can have several digits: `"x12"` is twelve x\'s'],
    example: js`console.log(expand('a3b2c1'));  // "aaabbc"`,
    starter: js`function expand(text) {
  // Read a character, then all the digits after it
  return text;
}

console.log(expand('a3b2c1'));`,
    solution: js`function expand(text) {
  let result = '';
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    i++;
    let digits = '';
    while (i < text.length && text[i] >= '0' && text[i] <= '9') {
      digits += text[i];
      i++;
    }
    result += char.repeat(Number(digits));
  }
  return result;
}

console.log(expand('a3b2c1'));`,
    tests: [
      test('Expands each run', js`_fn(typeof expand, 'expand');
_eq(expand('a3b2c1'), 'aaabbc', 'expand("a3b2c1")');
_eq(expand('a2b1a2'), 'aabaa', 'expand("a2b1a2")');`),
      test('Counts with several digits', js`_eq(expand('x12'), 'xxxxxxxxxxxx', 'expand("x12")');
_eq(expand('a10b1'), 'aaaaaaaaaab', 'expand("a10b1")');`),
      test('Empty text', js`_eq(expand(''), '', 'expand("")');`),
    ],
    hints: ['After the character, keep reading while the next character is a digit.', '`char.repeat(n)` builds the run.'],
  }),
  q({
    n: 11, title: 'Rotate an array', slug: 'rotate-array', topic: 'arrays', minutes: 10,
    summary: 'Move the last items to the front, wrapping around.',
    question: 'Write a function that rotates an array to the right by k positions.',
    details: ['Write `rotateRight(items, k)` that returns a new array', 'Rotating by 1 moves the last item to the front', '`k` can be larger than the array (it wraps around); an empty array returns `[]`'],
    example: js`console.log(rotateRight([1, 2, 3, 4, 5], 2));  // [4, 5, 1, 2, 3]`,
    starter: js`function rotateRight(items, k) {
  // Move the last k items to the front
  return items;
}

console.log(rotateRight([1, 2, 3, 4, 5], 2));`,
    solution: js`function rotateRight(items, k) {
  if (items.length === 0) {
    return [];
  }
  const shift = k % items.length;
  return [...items.slice(items.length - shift), ...items.slice(0, items.length - shift)];
}

console.log(rotateRight([1, 2, 3, 4, 5], 2));`,
    tests: [
      test('Rotates to the right', js`_fn(typeof rotateRight, 'rotateRight');
_eq(rotateRight([1, 2, 3, 4, 5], 2), [4, 5, 1, 2, 3], 'rotateRight([1, 2, 3, 4, 5], 2)');
_eq(rotateRight(['a', 'b', 'c'], 1), ['c', 'a', 'b'], 'rotateRight(["a", "b", "c"], 1)');
_eq(rotateRight([1, 2, 3], 0), [1, 2, 3], 'k = 0');`),
      test('k larger than the array wraps around', js`_eq(rotateRight([1, 2, 3], 4), [3, 1, 2], 'rotateRight([1, 2, 3], 4)');
_eq(rotateRight([1, 2, 3], 3), [1, 2, 3], 'rotateRight([1, 2, 3], 3)');
_eq(rotateRight([1, 2, 3], 7), [3, 1, 2], 'rotateRight([1, 2, 3], 7)');`),
      test('Empty array, and the original stays unchanged', js`_eq(rotateRight([], 5), [], 'rotateRight([], 5)');
const input = [1, 2, 3];
rotateRight(input, 1);
_eq(input, [1, 2, 3], 'the array you were given');`),
    ],
    hints: ['Rotating by the array\'s length changes nothing, so use `k % items.length`.', 'The result is the last `shift` items followed by the rest: two `slice` calls.'],
  }),
  q({
    n: 12, title: 'Move zeroes to the end', slug: 'move-zeroes', topic: 'arrays', minutes: 10,
    summary: 'Keep the order of everything except the zeroes.',
    question: 'Write a function that moves all zeroes in an array to the end while preserving the order of other values.',
    details: ['Write `moveZeroes(numbers)` that returns a new array', 'Non-zero numbers keep their order; all zeroes go to the end'],
    example: js`console.log(moveZeroes([0, 1, 0, 3, 12]));  // [1, 3, 12, 0, 0]`,
    starter: js`function moveZeroes(numbers) {
  // Non-zero numbers first (in order), then the zeroes
  return numbers;
}

console.log(moveZeroes([0, 1, 0, 3, 12]));`,
    solution: js`function moveZeroes(numbers) {
  const result = [];
  let zeroes = 0;
  for (const n of numbers) {
    if (n === 0) {
      zeroes++;
    } else {
      result.push(n);
    }
  }
  for (let i = 0; i < zeroes; i++) {
    result.push(0);
  }
  return result;
}

console.log(moveZeroes([0, 1, 0, 3, 12]));`,
    tests: [
      test('Moves zeroes, keeps order', js`_fn(typeof moveZeroes, 'moveZeroes');
_eq(moveZeroes([0, 1, 0, 3, 12]), [1, 3, 12, 0, 0], 'moveZeroes([0, 1, 0, 3, 12])');
_eq(moveZeroes([4, -2, 0, 7]), [4, -2, 7, 0], 'moveZeroes([4, -2, 0, 7])');`),
      test('All zeroes, no zeroes, empty', js`_eq(moveZeroes([0, 0]), [0, 0], 'moveZeroes([0, 0])');
_eq(moveZeroes([1, 2]), [1, 2], 'moveZeroes([1, 2])');
_eq(moveZeroes([]), [], 'moveZeroes([])');`),
      test('The original stays unchanged', js`const input = [0, 1];
moveZeroes(input);
_eq(input, [0, 1], 'the array you were given');`),
    ],
    hints: ['Collect the non-zero numbers, count the zeroes, then add that many zeroes at the end.'],
  }),
  q({
    n: 13, title: 'Merge two sorted arrays', slug: 'merge-sorted', topic: 'algorithms',
    summary: 'Walk two sorted arrays side by side.',
    question: 'Write a function that merges two sorted arrays into one sorted array without using sort().',
    details: ['Write `mergeSorted(a, b)`: both inputs are sorted from small to large', 'Return one sorted array with every item from both', 'No `sort()`'],
    example: js`console.log(mergeSorted([1, 4, 9], [2, 3, 10]));  // [1, 2, 3, 4, 9, 10]`,
    starter: js`function mergeSorted(a, b) {
  // Two pointers: always take the smaller front item
  return [];
}

console.log(mergeSorted([1, 4, 9], [2, 3, 10]));`,
    solution: js`function mergeSorted(a, b) {
  const result = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) {
      result.push(a[i++]);
    } else {
      result.push(b[j++]);
    }
  }
  while (i < a.length) result.push(a[i++]);
  while (j < b.length) result.push(b[j++]);
  return result;
}

console.log(mergeSorted([1, 4, 9], [2, 3, 10]));`,
    tests: [
      test('Merges in order', js`_fn(typeof mergeSorted, 'mergeSorted');
_forbid(['sort', 'toSorted'], () => {
  _eq(mergeSorted([1, 4, 9], [2, 3, 10]), [1, 2, 3, 4, 9, 10], 'mergeSorted([1, 4, 9], [2, 3, 10])');
  _eq(mergeSorted([1, 2], [1, 2]), [1, 1, 2, 2], 'duplicates');
});`),
      test('One side empty or running out first', js`_forbid(['sort', 'toSorted'], () => {
  _eq(mergeSorted([], [1, 2]), [1, 2], 'mergeSorted([], [1, 2])');
  _eq(mergeSorted([5, 6, 7], [1]), [1, 5, 6, 7], 'mergeSorted([5, 6, 7], [1])');
  _eq(mergeSorted([], []), [], 'mergeSorted([], [])');
});`),
    ],
    hints: ['Keep an index into each array and push the smaller of the two front items.', 'When one array runs out, add everything left in the other.'],
  }),
  q({
    n: 14, title: 'Two numbers that add up', slug: 'two-sum', topic: 'algorithms',
    summary: 'Find a pair with a target sum in one pass using a Map.',
    question: 'Write a function that finds two numbers in an array whose sum equals a target.',
    details: [
      'Write `twoSum(numbers, target)` that returns the **positions** `[i, j]` of two different items that add up to `target`, with `i < j`',
      'Return `null` if no pair exists',
      'Aim for one pass with a `Map` (it must handle 50,000 numbers quickly)',
    ],
    example: js`console.log(twoSum([2, 7, 11, 15], 9));  // [0, 1]`,
    starter: js`function twoSum(numbers, target) {
  // For each number, have you already seen target - number?
  return null;
}

console.log(twoSum([2, 7, 11, 15], 9));`,
    solution: js`function twoSum(numbers, target) {
  const seen = new Map();
  for (let j = 0; j < numbers.length; j++) {
    const need = target - numbers[j];
    if (seen.has(need)) {
      return [seen.get(need), j];
    }
    if (!seen.has(numbers[j])) {
      seen.set(numbers[j], j);
    }
  }
  return null;
}

console.log(twoSum([2, 7, 11, 15], 9));`,
    tests: [
      test('Finds the pair', js`_fn(typeof twoSum, 'twoSum');
_eq(twoSum([2, 7, 11, 15], 9), [0, 1], 'twoSum([2, 7, 11, 15], 9)');
_eq(twoSum([3, 2, 4], 6), [1, 2], 'twoSum([3, 2, 4], 6)');
_eq(twoSum([3, 3], 6), [0, 1], 'twoSum([3, 3], 6)');`),
      test('A number can\'t pair with itself', js`_eq(twoSum([3, 5], 6), null, 'twoSum([3, 5], 6)');
_eq(twoSum([], 1), null, 'twoSum([], 1)');`),
      test('Fast on 50,000 numbers', js`const big = [];
for (let i = 0; i < 50000; i++) big.push(i * 2);
const t = performance.now();
_eq(twoSum(big, 99997 * 2 - 1), null, 'no pair (all numbers are even, target is odd)');
_eq(twoSum(big, 49998 * 2 + 49999 * 2), [49998, 49999], 'the last two numbers');
assert(performance.now() - t < 500, 'Too slow: two nested loops are O(n²). Store each number\'s position in a Map and look up target - number.');`),
    ],
    hints: ['For each number, the partner you need is `target - number`.', 'A `Map` from value → position answers "have I seen it?" instantly.'],
  }),
  q({
    n: 15, title: 'All pairs with a sum', slug: 'pairs-with-sum', topic: 'algorithms',
    summary: 'Find every distinct pair of values that adds up to a target.',
    question: 'Write a function that returns all pairs of numbers in an array that add up to a target.',
    details: [
      'Write `pairsWithSum(numbers, target)` that returns an array of pairs `[a, b]` with `a <= b`',
      'Each pair of values appears once, even if the numbers repeat',
      'Order the pairs from smallest `a` to largest; a number can pair with itself only if it appears twice',
    ],
    example: js`console.log(pairsWithSum([1, 5, 3, 3, 4, 2], 6));  // [[1, 5], [2, 4], [3, 3]]`,
    starter: js`function pairsWithSum(numbers, target) {
  // Distinct [a, b] pairs with a <= b, sorted by a
  return [];
}

console.log(pairsWithSum([1, 5, 3, 3, 4, 2], 6));`,
    solution: js`function pairsWithSum(numbers, target) {
  const counts = new Map();
  for (const n of numbers) {
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  const pairs = [];
  for (const a of counts.keys()) {
    const b = target - a;
    if (a < b && counts.has(b)) {
      pairs.push([a, b]);
    } else if (a === b && counts.get(a) >= 2) {
      pairs.push([a, a]);
    }
  }
  return pairs.sort((x, y) => x[0] - y[0]);
}

console.log(pairsWithSum([1, 5, 3, 3, 4, 2], 6));`,
    tests: [
      test('Finds every pair once', js`_fn(typeof pairsWithSum, 'pairsWithSum');
_eq(pairsWithSum([1, 5, 3, 3, 4, 2], 6), [[1, 5], [2, 4], [3, 3]], 'pairsWithSum([1, 5, 3, 3, 4, 2], 6)');
_eq(pairsWithSum([2, 4, 2, 4], 6), [[2, 4]], 'repeated values still give one pair');`),
      test('Self-pairs need two copies', js`_eq(pairsWithSum([3, 1], 6), [], 'pairsWithSum([3, 1], 6)');
_eq(pairsWithSum([-1, 7, 0, 6], 6), [[-1, 7], [0, 6]], 'negative numbers');
_eq(pairsWithSum([], 6), [], 'pairsWithSum([], 6)');`),
    ],
    hints: ['Count the values first; then for each distinct value `a`, check whether `target - a` exists.', 'Only add the pair when `a < b` (or `a === b` with two copies), so each pair appears once.'],
  }),
  q({
    n: 16, title: 'Missing number', slug: 'missing-number', topic: 'algorithms', minutes: 10,
    summary: 'Use the sum formula to find the gap.',
    question: 'Write a function that finds the missing number in an array containing unique values from 1 to n.',
    details: ['Write `missingNumber(numbers)`: the array has every number from 1 to n except one, in any order', 'So n is `numbers.length + 1`'],
    example: js`console.log(missingNumber([3, 1, 5, 2]));  // 4`,
    starter: js`function missingNumber(numbers) {
  // Which number from 1 to n is missing?
}

console.log(missingNumber([3, 1, 5, 2]));`,
    solution: js`function missingNumber(numbers) {
  const n = numbers.length + 1;
  let sum = 0;
  for (const x of numbers) {
    sum += x;
  }
  return (n * (n + 1)) / 2 - sum;
}

console.log(missingNumber([3, 1, 5, 2]));`,
    tests: [
      test('Finds the missing number', js`_fn(typeof missingNumber, 'missingNumber');
_eq(missingNumber([3, 1, 5, 2]), 4, 'missingNumber([3, 1, 5, 2])');
_eq(missingNumber([2, 3]), 1, 'missingNumber([2, 3])');
_eq(missingNumber([1, 2, 3]), 4, 'missingNumber([1, 2, 3])');`),
      test('A single number and an empty array', js`_eq(missingNumber([1]), 2, 'missingNumber([1])');
_eq(missingNumber([]), 1, 'missingNumber([])');`),
    ],
    hints: ['1 + 2 + … + n equals `n * (n + 1) / 2`.', 'Subtract the actual sum from the expected sum.'],
  }),
  q({
    n: 17, title: 'First repeated value', slug: 'first-repeated', topic: 'arrays', minutes: 10,
    summary: 'Stop at the first value you have already seen.',
    question: 'Write a function that finds the first repeated value in an array.',
    details: ['Write `firstRepeated(items)`: return the first item that appears for the second time as you read from left to right', 'Return `null` if nothing repeats'],
    example: js`console.log(firstRepeated([2, 5, 1, 5, 2]));  // 5`,
    starter: js`function firstRepeated(items) {
  // The first value seen for a second time
  return null;
}

console.log(firstRepeated([2, 5, 1, 5, 2]));`,
    solution: js`function firstRepeated(items) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item)) {
      return item;
    }
    seen.add(item);
  }
  return null;
}

console.log(firstRepeated([2, 5, 1, 5, 2]));`,
    tests: [
      test('Finds the first value seen twice', js`_fn(typeof firstRepeated, 'firstRepeated');
_eq(firstRepeated([2, 5, 1, 5, 2]), 5, 'firstRepeated([2, 5, 1, 5, 2]) (5 repeats before 2 does)');
_eq(firstRepeated(['a', 'b', 'a']), 'a', 'firstRepeated(["a", "b", "a"])');`),
      test('Nothing repeats', js`_eq(firstRepeated([1, 2, 3]), null, 'firstRepeated([1, 2, 3])');
_eq(firstRepeated([]), null, 'firstRepeated([])');`),
    ],
    hints: ['A `Set` remembers what you\'ve seen; return the first item that is already in it.'],
  }),
  q({
    n: 18, title: 'Longest consecutive sequence', slug: 'longest-consecutive', topic: 'algorithms',
    summary: 'Find the longest run of consecutive numbers in an unsorted array.',
    question: 'Write a function that finds the longest sequence of consecutive numbers in an unsorted array.',
    details: ['Write `longestConsecutive(numbers)` that returns the **length** of the longest run of consecutive whole numbers', 'The numbers can be in any order and can repeat', 'An empty array returns 0'],
    example: js`console.log(longestConsecutive([100, 4, 200, 1, 3, 2]));  // 4  (1, 2, 3, 4)`,
    starter: js`function longestConsecutive(numbers) {
  // Length of the longest run like 1, 2, 3, 4
  return 0;
}

console.log(longestConsecutive([100, 4, 200, 1, 3, 2]));`,
    solution: js`function longestConsecutive(numbers) {
  const values = new Set(numbers);
  let best = 0;
  for (const n of values) {
    if (values.has(n - 1)) {
      continue;
    }
    let length = 1;
    while (values.has(n + length)) {
      length++;
    }
    best = Math.max(best, length);
  }
  return best;
}

console.log(longestConsecutive([100, 4, 200, 1, 3, 2]));`,
    tests: [
      test('Finds the longest run', js`_fn(typeof longestConsecutive, 'longestConsecutive');
_eq(longestConsecutive([100, 4, 200, 1, 3, 2]), 4, 'longestConsecutive([100, 4, 200, 1, 3, 2])');
_eq(longestConsecutive([0, -1, 5, 6, 7, 8, -2]), 4, 'negative numbers');`),
      test('Repeats and empty arrays', js`_eq(longestConsecutive([1, 2, 2, 3]), 3, 'longestConsecutive([1, 2, 2, 3])');
_eq(longestConsecutive([9]), 1, 'longestConsecutive([9])');
_eq(longestConsecutive([]), 0, 'longestConsecutive([])');`),
      test('Fast on a large array', js`const big = [];
for (let i = 0; i < 100000; i++) big.push((i * 7919) % 100000);
const t = performance.now();
_eq(longestConsecutive(big), 100000, 'all numbers from 0 to 99,999 shuffled');
assert(performance.now() - t < 1000, 'Too slow: use a Set and only start counting from numbers that begin a run');`),
    ],
    hints: ['Put the numbers in a `Set`.', 'A number starts a run only if `n - 1` is not in the set; count upwards from those starts only.'],
  }),
  q({
    n: 19, title: 'Flatten one level', slug: 'flatten-once', topic: 'arrays', minutes: 10,
    summary: 'Spread nested arrays one level up.',
    question: 'Write a function that flattens an array nested to one level without using flat().',
    details: ['Write `flattenOnce(items)`: items that are arrays are replaced by their contents; other items stay as they are', 'Only one level: `[[1, [2]]]` becomes `[1, [2]]`', 'No `flat()` or `flatMap()`'],
    example: js`console.log(flattenOnce([1, [2, 3], [4]]));  // [1, 2, 3, 4]`,
    starter: js`function flattenOnce(items) {
  // Replace inner arrays with their contents (one level)
  return items;
}

console.log(flattenOnce([1, [2, 3], [4]]));`,
    solution: js`function flattenOnce(items) {
  const result = [];
  for (const item of items) {
    if (Array.isArray(item)) {
      result.push(...item);
    } else {
      result.push(item);
    }
  }
  return result;
}

console.log(flattenOnce([1, [2, 3], [4]]));`,
    tests: [
      test('Flattens one level', js`_fn(typeof flattenOnce, 'flattenOnce');
_forbid(['flat', 'flatMap'], () => {
  _eq(flattenOnce([1, [2, 3], [4]]), [1, 2, 3, 4], 'flattenOnce([1, [2, 3], [4]])');
  _eq(flattenOnce([[], ['a'], 'b']), ['a', 'b'], 'flattenOnce([[], ["a"], "b"])');
});`),
      test('Only one level', js`_forbid(['flat', 'flatMap'], () => _eq(flattenOnce([[1, [2]], 3]), [1, [2], 3], 'flattenOnce([[1, [2]], 3])'));`),
    ],
    hints: ['`Array.isArray(item)` tells arrays apart from other values.', '`result.push(...item)` adds every element of an inner array.'],
  }),
  q({
    n: 20, title: 'Deep flatten', slug: 'deep-flatten', topic: 'recursion',
    summary: 'Flatten arrays nested to any depth with recursion.',
    question: 'Write a function that deeply flattens a nested array.',
    details: ['Write `deepFlatten(items)` that returns a flat array of every non-array value, in order', 'Arrays can be nested to any depth, and can be empty', 'No `flat()`'],
    example: js`console.log(deepFlatten([1, [2, [3, [4]]], 5]));  // [1, 2, 3, 4, 5]`,
    starter: js`function deepFlatten(items) {
  // Recursion: flatten inner arrays the same way
  return items;
}

console.log(deepFlatten([1, [2, [3, [4]]], 5]));`,
    solution: js`function deepFlatten(items) {
  const result = [];
  for (const item of items) {
    if (Array.isArray(item)) {
      result.push(...deepFlatten(item));
    } else {
      result.push(item);
    }
  }
  return result;
}

console.log(deepFlatten([1, [2, [3, [4]]], 5]));`,
    tests: [
      test('Flattens any depth', js`_fn(typeof deepFlatten, 'deepFlatten');
_forbid(['flat', 'flatMap'], () => {
  _eq(deepFlatten([1, [2, [3, [4]]], 5]), [1, 2, 3, 4, 5], 'deepFlatten([1, [2, [3, [4]]], 5])');
  _eq(deepFlatten([[['a']], 'b', [[], ['c']]]), ['a', 'b', 'c'], 'deepFlatten([[["a"]], "b", [[], ["c"]]])');
});`),
      test('Empty and flat input', js`_forbid(['flat', 'flatMap'], () => {
  _eq(deepFlatten([]), [], 'deepFlatten([])');
  _eq(deepFlatten([[[]]]), [], 'deepFlatten([[[]]])');
  _eq(deepFlatten([1, 2]), [1, 2], 'deepFlatten([1, 2])');
});`),
    ],
    hints: ['When an item is an array, call `deepFlatten` on it and add its results.', 'The recursion stops by itself when there are no more inner arrays.'],
  }),
  q({
    n: 21, title: 'Shallow equality', slug: 'shallow-equal', topic: 'objects', minutes: 10,
    summary: 'Compare two objects key by key, one level deep.',
    question: 'Write a function that compares two objects for shallow equality.',
    details: [
      'Write `shallowEqual(a, b)` that returns `true` when both objects have the same keys and each value is `===` equal',
      'Nested objects are compared by reference: `{ x: {} }` and `{ x: {} }` are **not** shallowly equal',
    ],
    example: js`console.log(shallowEqual({ a: 1, b: 2 }, { b: 2, a: 1 }));  // true`,
    starter: js`function shallowEqual(a, b) {
  // Same keys, and a[key] === b[key] for each
  return a === b;
}

console.log(shallowEqual({ a: 1, b: 2 }, { b: 2, a: 1 }));`,
    solution: js`function shallowEqual(a, b) {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  for (const key of keysA) {
    if (!Object.hasOwn(b, key) || a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

console.log(shallowEqual({ a: 1, b: 2 }, { b: 2, a: 1 }));`,
    tests: [
      test('Equal objects', js`_fn(typeof shallowEqual, 'shallowEqual');
_eq(shallowEqual({ a: 1, b: 2 }, { b: 2, a: 1 }), true, 'same keys in a different order');
const shared = { deep: true };
_eq(shallowEqual({ x: shared }, { x: shared }), true, 'the same nested object');
_eq(shallowEqual({}, {}), true, 'two empty objects');`),
      test('Different objects', js`_eq(shallowEqual({ a: 1 }, { a: 2 }), false, 'different values');
_eq(shallowEqual({ a: 1 }, { a: 1, b: 2 }), false, 'an extra key');
_eq(shallowEqual({ a: undefined }, { b: undefined }), false, 'different keys, both undefined');
_eq(shallowEqual({ x: {} }, { x: {} }), false, 'two different nested objects');
_eq(shallowEqual({ n: 1 }, { n: '1' }), false, '1 and "1"');`),
    ],
    hints: ['Compare the number of keys first.', 'Then every key of `a` must exist in `b` with the same value (`===`).'],
  }),
  q({
    n: 22, title: 'Deep equality', slug: 'deep-equal', topic: 'recursion',
    summary: 'Compare nested objects and arrays with recursion.',
    question: 'Write a function that compares two values for deep equality, including nested objects and arrays.',
    details: [
      'Write `deepEqual(a, b)`',
      'Primitives are equal when `===` (and `NaN` equals `NaN`)',
      'Arrays are equal when they have the same length and equal items in the same order; objects when they have the same keys with equal values',
      'An array is never equal to an object',
    ],
    example: js`console.log(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));  // true`,
    starter: js`function deepEqual(a, b) {
  // Compare recursively
  return a === b;
}

console.log(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));`,
    solution: js`function deepEqual(a, b) {
  if (Object.is(a, b)) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every(key => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
}

console.log(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));`,
    tests: [
      test('Nested values that are equal', js`_fn(typeof deepEqual, 'deepEqual');
_eq(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }), true, 'nested objects and arrays');
_eq(deepEqual([[1, 2], [3]], [[1, 2], [3]]), true, 'nested arrays');
_eq(deepEqual(NaN, NaN), true, 'NaN');
_eq(deepEqual('x', 'x'), true, 'strings');`),
      test('Values that differ', js`_eq(deepEqual({ a: [1, 2] }, { a: [2, 1] }), false, 'array order matters');
_eq(deepEqual({ a: { b: 1 } }, { a: { b: 1, c: 2 } }), false, 'an extra nested key');
_eq(deepEqual([], {}), false, 'an array and an object');
_eq(deepEqual(null, {}), false, 'null and an object');
_eq(deepEqual(1, '1'), false, '1 and "1"');`),
    ],
    hints: ['Handle the simple cases first: identical values, then anything that isn\'t an object.', 'For objects and arrays, compare keys, then call `deepEqual` on each pair of values.'],
  }),
  q({
    n: 23, title: 'Deep copy', slug: 'deep-copy', topic: 'recursion',
    summary: 'Copy nested objects and arrays so nothing is shared.',
    question: 'Write a function that creates a deep copy of an object without using JSON.stringify() and JSON.parse().',
    details: [
      'Write `deepCopy(value)` for objects and arrays nested in any combination, plus `Date` objects',
      'Every object, array and date in the result is new; numbers, strings, booleans and `null` are copied as they are',
      'No `JSON.stringify()`/`JSON.parse()` and no `structuredClone()`',
    ],
    example: js`const original = { user: { tags: ['a'] } };
const copy = deepCopy(original);
copy.user.tags.push('b');
console.log(original.user.tags);  // ["a"]`,
    starter: js`function deepCopy(value) {
  // Copy objects and arrays recursively
  return value;
}

const original = { user: { tags: ['a'] } };
const copy = deepCopy(original);
copy.user.tags.push('b');
console.log(original.user.tags);`,
    solution: js`function deepCopy(value) {
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (Array.isArray(value)) {
    return value.map(item => deepCopy(item));
  }
  if (value !== null && typeof value === 'object') {
    const copy = {};
    for (const key of Object.keys(value)) {
      copy[key] = deepCopy(value[key]);
    }
    return copy;
  }
  return value;
}

const original = { user: { tags: ['a'] } };
const copy = deepCopy(original);
copy.user.tags.push('b');
console.log(original.user.tags);`,
    tests: [
      test('The copy has the same contents', js`_fn(typeof deepCopy, 'deepCopy');
const original = { name: 'Ada', tags: ['a', 'b'], meta: { score: 3, ok: true, none: null } };
_forbid(['stringify', 'parse', 'structuredClone'], () => _eq(deepCopy(original), original, 'deepCopy(original)'));
_eq(deepCopy(5), 5, 'deepCopy(5)');
_eq(deepCopy(null), null, 'deepCopy(null)');`),
      test('Nothing nested is shared', js`const original = { user: { tags: ['a'] }, list: [[1], { x: 1 }] };
const copy = _forbid(['stringify', 'parse', 'structuredClone'], () => deepCopy(original));
assert(copy !== original && copy.user !== original.user && copy.user.tags !== original.user.tags, 'Nested objects and arrays must be new, not shared');
copy.user.tags.push('b');
copy.list[0].push(2);
copy.list[1].x = 99;
_eq(original, { user: { tags: ['a'] }, list: [[1], { x: 1 }] }, 'the original after changing the copy');`),
      test('Dates are copied as dates', js`const when = new Date('2024-01-02T03:04:05Z');
const copy = _forbid(['stringify', 'parse', 'structuredClone'], () => deepCopy({ when }));
assert(copy.when instanceof Date, 'A Date should stay a Date');
assert(copy.when !== when, 'The Date should be a new object');
_eq(copy.when.getTime(), when.getTime(), 'the copied date\'s time');`),
    ],
    hints: ['Check the kind of value first: Date, array, plain object, or something else.', 'For arrays and objects, build a new container and `deepCopy` each item into it.'],
  }),
  q({
    n: 24, title: 'Index records by id', slug: 'index-by-id', topic: 'objects', minutes: 10,
    summary: 'Turn an array into an object for instant lookups.',
    question: 'Write a function that converts an array of objects into an object keyed by each item\'s id.',
    details: ['Write `indexById(items)`: each item\'s `id` → the item', 'If two items share an id, throw an error that mentions the id'],
    example: js`const byId = indexById([{ id: 'a1', name: 'Ada' }, { id: 'b2', name: 'Bo' }]);
console.log(byId.b2.name);  // "Bo"`,
    starter: js`function indexById(items) {
  // { id: item, … }
  return {};
}

console.log(indexById([{ id: 'a1', name: 'Ada' }]));`,
    solution: js`function indexById(items) {
  const byId = {};
  for (const item of items) {
    if (Object.hasOwn(byId, item.id)) {
      throw new Error(\`Duplicate id: \${item.id}\`);
    }
    byId[item.id] = item;
  }
  return byId;
}

console.log(indexById([{ id: 'a1', name: 'Ada' }]));`,
    tests: [
      test('Keys each item by its id', js`_fn(typeof indexById, 'indexById');
const ada = { id: 'a1', name: 'Ada' }, bo = { id: 'b2', name: 'Bo' };
const out = indexById([ada, bo]);
_eq(out, { a1: ada, b2: bo }, 'indexById([ada, bo])');
assert(out.a1 === ada, 'Store the items themselves');
_eq(indexById([]), {}, 'indexById([])');`),
      test('A duplicate id throws', js`const err = _throws(() => indexById([{ id: 7 }, { id: 8 }, { id: 7 }]), 'Two items with id 7');
assert(String(err.message).includes('7'), 'The error message should mention the duplicate id (7)');`),
    ],
    hints: ['Before storing an item, check whether its id is already a key.'],
  }),
  q({
    n: 25, title: 'Sort records by a property', slug: 'sort-by', topic: 'algorithms',
    summary: 'Write a stable sort yourself.',
    question: 'Write a function that sorts an array of objects by a selected property without using sort().',
    details: [
      'Write `sortBy(records, key)` that returns a new array sorted from smallest to largest value of `key` (numbers or strings)',
      'Records with equal values keep their original order (a **stable** sort)',
      'No `sort()` or `toSorted()`; the original array stays unchanged',
    ],
    example: js`const people = [{ name: 'Cy', age: 30 }, { name: 'Ada', age: 25 }];
console.log(sortBy(people, 'age').map(p => p.name));  // ["Ada", "Cy"]`,
    starter: js`function sortBy(records, key) {
  // Insertion sort is a good fit: simple and stable
  return records;
}

console.log(sortBy([{ name: 'Cy', age: 30 }, { name: 'Ada', age: 25 }], 'age'));`,
    solution: js`function sortBy(records, key) {
  const result = [...records];
  for (let i = 1; i < result.length; i++) {
    const current = result[i];
    let j = i - 1;
    while (j >= 0 && result[j][key] > current[key]) {
      result[j + 1] = result[j];
      j--;
    }
    result[j + 1] = current;
  }
  return result;
}

console.log(sortBy([{ name: 'Cy', age: 30 }, { name: 'Ada', age: 25 }], 'age'));`,
    tests: [
      test('Sorts by numbers and by strings', js`_fn(typeof sortBy, 'sortBy');
const people = [{ name: 'Cy', age: 30 }, { name: 'Ada', age: 25 }, { name: 'Bo', age: 41 }];
_forbid(['sort', 'toSorted'], () => {
  _eq(sortBy(people, 'age').map(p => p.name), ['Ada', 'Cy', 'Bo'], 'sortBy(people, "age")');
  _eq(sortBy(people, 'name').map(p => p.name), ['Ada', 'Bo', 'Cy'], 'sortBy(people, "name")');
});`),
      test('Equal values keep their order (stable)', js`const rows = [{ id: 1, g: 2 }, { id: 2, g: 1 }, { id: 3, g: 2 }, { id: 4, g: 1 }];
_forbid(['sort', 'toSorted'], () => _eq(sortBy(rows, 'g').map(r => r.id), [2, 4, 1, 3], 'sortBy(rows, "g")'));`),
      test('Returns a new array', js`const rows = [{ v: 2 }, { v: 1 }];
const out = _forbid(['sort', 'toSorted'], () => sortBy(rows, 'v'));
_eq(rows.map(r => r.v), [2, 1], 'the original order');
assert(out !== rows, 'Return a new array');
_eq(_forbid(['sort', 'toSorted'], () => sortBy([], 'v')), [], 'sortBy([], "v")');`),
    ],
    hints: ['Insertion sort: take each item and move it left past every item with a **bigger** value.', 'Stop at equal values (use `>`, not `>=`) so equal items keep their order.'],
  }),
];
