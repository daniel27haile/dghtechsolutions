/** Python Medium level, questions 1–25: list and string algorithms, nested data. */
import { py, question, test } from './build';
import type { PySpec } from './build';

const q = (s: PySpec) => question('Intermediate', s);

export const mediumPart1 = [
  q({
    n: 1, title: 'Remove duplicates', slug: 'remove-duplicates', topic: 'lists',
    summary: 'Keep the first copy of each value, in order, without a set.',
    question: 'Write a function that removes duplicate values from a list without using set.',
    details: ['Write `remove_duplicates(items)` that returns a new list', 'Keep the **first** time each value appears, in the original order', 'No `set()` (and no `dict.fromkeys` shortcut)'],
    example: py`print(remove_duplicates([3, 1, 3, 2, 1]))   # [3, 1, 2]`,
    starter: py`def remove_duplicates(items):
    return items


print(remove_duplicates([3, 1, 3, 2, 1]))`,
    solution: py`def remove_duplicates(items):
    seen = {}
    result = []
    for item in items:
        if item not in seen:
            seen[item] = True
            result.append(item)
    return result


print(remove_duplicates([3, 1, 3, 2, 1]))`,
    tests: [
      test('Keeps the first of each value, in order', py`_eq(remove_duplicates([3, 1, 3, 2, 1]), [3, 1, 2], 'remove_duplicates([3, 1, 3, 2, 1])')
_eq(remove_duplicates(['b', 'a', 'b']), ['b', 'a'], 'remove_duplicates(["b", "a", "b"])')`),
      test('Nothing to remove', py`_eq(remove_duplicates([1, 2, 3]), [1, 2, 3], 'no duplicates')
_eq(remove_duplicates([]), [], 'empty list')`),
      test('Leaves the original unchanged', py`orig = [1, 1]
remove_duplicates(orig)
_eq(orig, [1, 1], 'the original list')`),
      test('Doesn\'t use set() or dict.fromkeys', py`_not_using('set', 'fromkeys')
for n in _ast.walk(_ast.parse(_source())):
    if isinstance(n, (_ast.Set, _ast.SetComp)):
        raise AssertionError('Write this without a set')`),
    ],
    hints: ['Remember which values you\'ve already kept, for example in a dictionary.', 'Checking `item in seen_dict` is fast; checking `item in result_list` works too but is slower for long lists.'],
  }),
  q({
    n: 2, title: 'Intersection of two lists', slug: 'list-intersection', topic: 'lists',
    summary: 'Find the values two lists share.',
    question: 'Write a function that returns the intersection of two lists.',
    details: ['Write `intersection(a, b)`: the values that appear in both lists', 'Keep the order of `a`, and list each value once'],
    example: py`print(intersection([1, 2, 3, 2, 4], [2, 4, 6]))   # [2, 4]`,
    starter: py`def intersection(a, b):
    return []


print(intersection([1, 2, 3, 2, 4], [2, 4, 6]))`,
    solution: py`def intersection(a, b):
    in_b = set(b)
    result = []
    for item in a:
        if item in in_b and item not in result:
            result.append(item)
    return result


print(intersection([1, 2, 3, 2, 4], [2, 4, 6]))`,
    tests: [
      test('Shared values in a\'s order', py`_eq(intersection([1, 2, 3, 2, 4], [2, 4, 6]), [2, 4], 'intersection([1, 2, 3, 2, 4], [2, 4, 6])')
_eq(intersection(['c', 'a', 'b'], ['a', 'c']), ['c', 'a'], 'intersection(["c", "a", "b"], ["a", "c"])')`),
      test('Nothing in common', py`_eq(intersection([1, 2], [3]), [], 'no shared values')
_eq(intersection([], [1]), [], 'empty list')`),
    ],
    hints: ['Loop over `a` and keep items that are in `b`.', 'Skip an item you\'ve already added so each value appears once.'],
  }),
  q({
    n: 3, title: 'Difference of two lists', slug: 'list-difference', topic: 'lists', minutes: 10,
    summary: 'Keep the values of one list that the other doesn\'t have.',
    question: 'Write a function that returns the difference between two lists.',
    details: ['Write `difference(a, b)`: the items of `a` that are not in `b`', 'Keep the order of `a`; repeated values stay repeated'],
    example: py`print(difference([1, 2, 3, 2, 5], [2, 4]))   # [1, 3, 5]`,
    starter: py`def difference(a, b):
    return a


print(difference([1, 2, 3, 2, 5], [2, 4]))`,
    solution: py`def difference(a, b):
    in_b = set(b)
    return [item for item in a if item not in in_b]


print(difference([1, 2, 3, 2, 5], [2, 4]))`,
    tests: [
      test('Removes values that are in b', py`_eq(difference([1, 2, 3, 2, 5], [2, 4]), [1, 3, 5], 'difference([1, 2, 3, 2, 5], [2, 4])')`),
      test('Keeps repeats and order', py`_eq(difference(['x', 'y', 'x'], ['z']), ['x', 'y', 'x'], 'difference(["x", "y", "x"], ["z"])')
_eq(difference([1, 2], [1, 2]), [], 'everything removed')`),
    ],
    hints: ['A list comprehension with `if item not in b` does it.', 'Turning `b` into a set first makes each check fast.'],
  }),
  q({
    n: 4, title: 'Group records by a key', slug: 'group-by', topic: 'dictionaries',
    summary: 'Build a dictionary of lists from a list of records.',
    question: 'Write a function that groups a list of dictionaries by a selected key.',
    details: ['Write `group_by(records, key)` that returns a dictionary: each value of `key` → the list of records with that value', 'Keep the records\' order inside each group, and the groups in the order first seen', 'Records without the key go in the group `None`'],
    example: py`people = [
    {"name": "Ana", "city": "Denver"},
    {"name": "Ben", "city": "Austin"},
    {"name": "Cy", "city": "Denver"},
]
print(group_by(people, "city"))
# {'Denver': [{'name': 'Ana', ...}, {'name': 'Cy', ...}], 'Austin': [{'name': 'Ben', ...}]}`,
    starter: py`def group_by(records, key):
    return {}


people = [{"name": "Ana", "city": "Denver"}, {"name": "Ben", "city": "Austin"}, {"name": "Cy", "city": "Denver"}]
print(group_by(people, "city"))`,
    solution: py`def group_by(records, key):
    groups = {}
    for record in records:
        groups.setdefault(record.get(key), []).append(record)
    return groups


people = [{"name": "Ana", "city": "Denver"}, {"name": "Ben", "city": "Austin"}, {"name": "Cy", "city": "Denver"}]
print(group_by(people, "city"))`,
    tests: [
      test('Groups by the key', py`ana, ben, cy = {'name': 'Ana', 'city': 'Denver'}, {'name': 'Ben', 'city': 'Austin'}, {'name': 'Cy', 'city': 'Denver'}
r = group_by([ana, ben, cy], 'city')
_eq(r, {'Denver': [ana, cy], 'Austin': [ben]}, 'group_by(people, "city")')
_eq(list(r), ['Denver', 'Austin'], 'group order')`),
      test('Records without the key go under None', py`_eq(group_by([{'a': 1}, {'b': 2}], 'a'), {1: [{'a': 1}], None: [{'b': 2}]}, 'missing key')
_eq(group_by([], 'a'), {}, 'no records')`),
    ],
    hints: ['`groups.setdefault(k, [])` returns the list for `k`, creating an empty one the first time.', '`record.get(key)` gives `None` when the key is missing.'],
  }),
  q({
    n: 5, title: 'Word frequencies', slug: 'word-frequencies', topic: 'dictionaries',
    summary: 'Count words, ignoring case and punctuation.',
    question: 'Write a function that counts how many times each word appears in a sentence.',
    details: ['Write `word_frequencies(sentence)` that returns a dictionary of word → count', 'Ignore case, and ignore the punctuation `. , ! ? ; :`', 'Words appear in the dictionary in the order first seen'],
    example: py`print(word_frequencies("The cat saw the other cat."))
# {'the': 2, 'cat': 2, 'saw': 1, 'other': 1}`,
    starter: py`def word_frequencies(sentence):
    return {}


print(word_frequencies("The cat saw the other cat."))`,
    solution: py`def word_frequencies(sentence):
    for mark in ".,!?;:":
        sentence = sentence.replace(mark, " ")
    counts = {}
    for word in sentence.lower().split():
        counts[word] = counts.get(word, 0) + 1
    return counts


print(word_frequencies("The cat saw the other cat."))`,
    tests: [
      test('Counts words ignoring case', py`_eq(word_frequencies('The cat saw the other cat.'), {'the': 2, 'cat': 2, 'saw': 1, 'other': 1}, 'word_frequencies(...)')`),
      test('Ignores punctuation', py`_eq(word_frequencies('Hi! Hi, hi? Bye.'), {'hi': 3, 'bye': 1}, 'word_frequencies("Hi! Hi, hi? Bye.")')`),
      test('Empty sentence', py`_eq(word_frequencies(''), {}, 'word_frequencies("")')`),
    ],
    hints: ['Replace each punctuation mark with a space, then `lower()` and `split()`.', '`counts.get(word, 0) + 1` adds one, starting from 0.'],
  }),
  q({
    n: 6, title: 'First unique character', slug: 'first-unique-char', topic: 'strings',
    summary: 'Count first, then find: a two-pass pattern.',
    question: 'Write a function that returns the first character in a string that appears only once.',
    details: ['Write `first_unique(text)`', 'Upper and lower case are different characters', 'Return `None` if every character repeats'],
    example: py`print(first_unique("swiss"))   # w`,
    starter: py`def first_unique(text):
    return None


print(first_unique("swiss"))`,
    solution: py`def first_unique(text):
    counts = {}
    for ch in text:
        counts[ch] = counts.get(ch, 0) + 1
    for ch in text:
        if counts[ch] == 1:
            return ch
    return None


print(first_unique("swiss"))`,
    tests: [
      test('Finds the first unique character', py`_eq(first_unique('swiss'), 'w', 'first_unique("swiss")')
_eq(first_unique('aabcb'), 'c', 'first_unique("aabcb")')`),
      test('Case matters', py`_eq(first_unique('aA'), 'a', 'first_unique("aA")')`),
      test('No unique character', py`_eq(first_unique('aabb'), None, 'first_unique("aabb")')
_eq(first_unique(''), None, 'first_unique("")')`),
    ],
    hints: ['First count every character in a dictionary.', 'Then loop over the text again and return the first character whose count is 1.'],
  }),
  q({
    n: 7, title: 'Anagrams', slug: 'anagrams', topic: 'strings', minutes: 10,
    summary: 'Compare two strings by their letter counts.',
    question: 'Write a function that checks whether two strings are anagrams.',
    details: ['Write `are_anagrams(a, b)` that returns `True` or `False`', 'Anagrams use exactly the same letters the same number of times', 'Ignore case and spaces: `"Dormitory"` and `"Dirty room"` are anagrams'],
    example: py`print(are_anagrams("listen", "silent"))   # True`,
    starter: py`def are_anagrams(a, b):
    return False


print(are_anagrams("listen", "silent"))`,
    solution: py`def letter_counts(text):
    counts = {}
    for ch in text.lower():
        if ch != " ":
            counts[ch] = counts.get(ch, 0) + 1
    return counts


def are_anagrams(a, b):
    return letter_counts(a) == letter_counts(b)


print(are_anagrams("listen", "silent"))`,
    tests: [
      test('Anagrams', py`_eq(are_anagrams('listen', 'silent'), True, 'listen / silent')
_eq(are_anagrams('Dormitory', 'Dirty room'), True, 'Dormitory / Dirty room')`),
      test('Not anagrams', py`_eq(are_anagrams('hello', 'world'), False, 'hello / world')
_eq(are_anagrams('aab', 'abb'), False, 'aab / abb (same letters, different counts)')
_eq(are_anagrams('abc', 'abcd'), False, 'abc / abcd')`),
    ],
    hints: ['Count the letters of each string into a dictionary and compare the dictionaries.', '`sorted("listen") == sorted("silent")` is another way.'],
  }),
  q({
    n: 8, title: 'Longest word', slug: 'longest-word', topic: 'strings', minutes: 10,
    summary: 'Track the best candidate while looping over words.',
    question: 'Write a function that finds the longest word in a sentence.',
    details: ['Write `longest_word(sentence)`', 'Ignore the punctuation `. , ! ? ; :`', 'If two words tie, return the first; an empty sentence returns `""`'],
    example: py`print(longest_word("I love programming in Python!"))   # programming`,
    starter: py`def longest_word(sentence):
    return ""


print(longest_word("I love programming in Python!"))`,
    solution: py`def longest_word(sentence):
    for mark in ".,!?;:":
        sentence = sentence.replace(mark, " ")
    best = ""
    for word in sentence.split():
        if len(word) > len(best):
            best = word
    return best


print(longest_word("I love programming in Python!"))`,
    tests: [
      test('Finds the longest word', py`_eq(longest_word('I love programming in Python!'), 'programming', 'longest_word(...)')`),
      test('Punctuation doesn\'t count', py`_eq(longest_word('Go!!!!!!! team'), 'team', 'longest_word("Go!!!!!!! team")')`),
      test('Ties and empty sentences', py`_eq(longest_word('cat dog'), 'cat', 'tie: first word wins')
_eq(longest_word(''), '', 'empty sentence')`),
    ],
    hints: ['Remove punctuation first, then `split()`.', 'Replace the best word only when a word is **strictly** longer, so the first one wins a tie.'],
  }),
  q({
    n: 9, title: 'Compress a string', slug: 'compress-string', topic: 'strings',
    summary: 'Run-length encoding: count runs of the same character.',
    question: 'Write a function that compresses repeated characters, such as "aaabbc" into "a3b2c1".',
    details: ['Write `compress(text)`', 'Each run of the same character becomes the character followed by its count', 'Runs are counted separately: `"aabaa"` → `"a2b1a2"`; an empty string returns `""`'],
    example: py`print(compress("aaabbc"))   # a3b2c1`,
    starter: py`def compress(text):
    return text


print(compress("aaabbc"))`,
    solution: py`def compress(text):
    if not text:
        return ""
    result = ""
    current = text[0]
    count = 1
    for ch in text[1:]:
        if ch == current:
            count += 1
        else:
            result += current + str(count)
            current = ch
            count = 1
    return result + current + str(count)


print(compress("aaabbc"))`,
    tests: [
      test('Compresses runs', py`_eq(compress('aaabbc'), 'a3b2c1', 'compress("aaabbc")')
_eq(compress('abc'), 'a1b1c1', 'compress("abc")')`),
      test('Separate runs of the same letter', py`_eq(compress('aabaa'), 'a2b1a2', 'compress("aabaa")')
_eq(compress('zzzzzzzzzzzz'), 'z12', 'compress("zzzzzzzzzzzz")')`),
      test('Empty string', py`_eq(compress(''), '', 'compress("")')`),
    ],
    hints: ['Keep the current character and how many times you\'ve seen it in a row.', 'When the character changes, write out the run and start counting again. Don\'t forget the last run after the loop.'],
  }),
  q({
    n: 10, title: 'Expand a compressed string', slug: 'expand-string', topic: 'strings',
    summary: 'Undo run-length encoding, including counts with several digits.',
    question: 'Write a function that expands a compressed string, such as "a3b2c1" into "aaabbc".',
    details: ['Write `expand(text)`: each character is followed by its count', 'Counts can have several digits: `"x12"` is twelve x\'s'],
    example: py`print(expand("a3b2c1"))   # aaabbc`,
    starter: py`def expand(text):
    return text


print(expand("a3b2c1"))`,
    solution: py`def expand(text):
    result = ""
    i = 0
    while i < len(text):
        ch = text[i]
        i += 1
        digits = ""
        while i < len(text) and text[i].isdigit():
            digits += text[i]
            i += 1
        result += ch * int(digits)
    return result


print(expand("a3b2c1"))`,
    tests: [
      test('Expands runs', py`_eq(expand('a3b2c1'), 'aaabbc', 'expand("a3b2c1")')
_eq(expand('a2b1a2'), 'aabaa', 'expand("a2b1a2")')`),
      test('Counts with several digits', py`_eq(expand('x12'), 'x' * 12, 'expand("x12")')
_eq(expand('a10b2'), 'a' * 10 + 'bb', 'expand("a10b2")')`),
      test('Empty string', py`_eq(expand(''), '', 'expand("")')`),
    ],
    hints: ['Read one character, then read digits while `text[i].isdigit()`.', '`"a" * 3` is `"aaa"`.'],
  }),
  q({
    n: 11, title: 'Rotate a list', slug: 'rotate-list', topic: 'lists', minutes: 10,
    summary: 'Move items from the end to the front, wrapping k around the length.',
    question: 'Write a function that rotates a list to the right by k positions.',
    details: ['Write `rotate_right(items, k)` that returns a new list', 'Rotating by 1 moves the last item to the front', '`k` can be larger than the list (it wraps around); an empty list returns `[]`'],
    example: py`print(rotate_right([1, 2, 3, 4, 5], 2))   # [4, 5, 1, 2, 3]`,
    starter: py`def rotate_right(items, k):
    return items


print(rotate_right([1, 2, 3, 4, 5], 2))`,
    solution: py`def rotate_right(items, k):
    if not items:
        return []
    k = k % len(items)
    return items[-k:] + items[:-k] if k else items[:]


print(rotate_right([1, 2, 3, 4, 5], 2))`,
    tests: [
      test('Rotates right', py`_eq(rotate_right([1, 2, 3, 4, 5], 2), [4, 5, 1, 2, 3], 'rotate_right([1, 2, 3, 4, 5], 2)')
_eq(rotate_right(['a', 'b', 'c'], 1), ['c', 'a', 'b'], 'rotate_right(["a", "b", "c"], 1)')`),
      test('k of 0, the length, or more', py`_eq(rotate_right([1, 2, 3], 0), [1, 2, 3], 'k = 0')
_eq(rotate_right([1, 2, 3], 3), [1, 2, 3], 'k = len')
_eq(rotate_right([1, 2, 3], 7), [3, 1, 2], 'k = 7')`),
      test('Empty list and the original', py`_eq(rotate_right([], 4), [], 'empty list')
orig = [1, 2, 3]
rotate_right(orig, 1)
_eq(orig, [1, 2, 3], 'the original list')`),
    ],
    hints: ['`k % len(items)` brings any k into range.', 'The last k items go first: `items[-k:] + items[:-k]` (watch out when k is 0).'],
  }),
  q({
    n: 12, title: 'Move zeroes to the end', slug: 'move-zeroes', topic: 'lists', minutes: 10,
    summary: 'Partition a list while keeping the order of the rest.',
    question: 'Write a function that moves all zeroes in a list to the end while preserving the order of other values.',
    details: ['Write `move_zeroes(numbers)` that returns a new list', 'Non-zero numbers keep their order; all zeroes go to the end'],
    example: py`print(move_zeroes([0, 1, 0, 3, 12]))   # [1, 3, 12, 0, 0]`,
    starter: py`def move_zeroes(numbers):
    return numbers


print(move_zeroes([0, 1, 0, 3, 12]))`,
    solution: py`def move_zeroes(numbers):
    others = [n for n in numbers if n != 0]
    return others + [0] * (len(numbers) - len(others))


print(move_zeroes([0, 1, 0, 3, 12]))`,
    tests: [
      test('Moves zeroes, keeps order', py`_eq(move_zeroes([0, 1, 0, 3, 12]), [1, 3, 12, 0, 0], 'move_zeroes([0, 1, 0, 3, 12])')
_eq(move_zeroes([4, 0, -2]), [4, -2, 0], 'move_zeroes([4, 0, -2])')`),
      test('No zeroes, all zeroes, empty', py`_eq(move_zeroes([1, 2]), [1, 2], 'no zeroes')
_eq(move_zeroes([0, 0]), [0, 0], 'all zeroes')
_eq(move_zeroes([]), [], 'empty')`),
    ],
    hints: ['Collect the non-zero numbers, then add as many zeroes as you skipped.'],
  }),
  q({
    n: 13, title: 'Merge two sorted lists', slug: 'merge-sorted', topic: 'algorithms',
    summary: 'Walk two sorted lists with two pointers.',
    question: 'Write a function that merges two sorted lists into one sorted list without using sort() or sorted().',
    details: ['Write `merge_sorted(a, b)`: both inputs are sorted from small to large', 'Return one sorted list with every item from both', 'No `sort()` or `sorted()`'],
    example: py`print(merge_sorted([1, 4, 9], [2, 3, 10]))   # [1, 2, 3, 4, 9, 10]`,
    starter: py`def merge_sorted(a, b):
    return a + b


print(merge_sorted([1, 4, 9], [2, 3, 10]))`,
    solution: py`def merge_sorted(a, b):
    result = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            result.append(a[i])
            i += 1
        else:
            result.append(b[j])
            j += 1
    result.extend(a[i:])
    result.extend(b[j:])
    return result


print(merge_sorted([1, 4, 9], [2, 3, 10]))`,
    tests: [
      test('Merges in order', py`_eq(merge_sorted([1, 4, 9], [2, 3, 10]), [1, 2, 3, 4, 9, 10], 'merge_sorted([1, 4, 9], [2, 3, 10])')
_eq(merge_sorted([1, 1], [1]), [1, 1, 1], 'equal values')`),
      test('One list empty or longer', py`_eq(merge_sorted([], [1, 2]), [1, 2], 'first empty')
_eq(merge_sorted([5, 6, 7], [1]), [1, 5, 6, 7], 'different lengths')`),
      test('Doesn\'t sort', py`_not_using('sort', 'sorted')`),
    ],
    hints: ['Keep an index into each list and take the smaller front item each time.', 'When one list runs out, add the rest of the other.'],
  }),
  q({
    n: 14, title: 'Two numbers that add up', slug: 'two-sum', topic: 'algorithms',
    summary: 'Use a dictionary to find a matching number in one pass.',
    question: 'Write a function that finds two numbers in a list whose sum equals a target.',
    details: ['Write `two_sum(numbers, target)` that returns the **positions** `(i, j)` of two different items that add up to `target`, with `i < j`', 'Return `None` if no pair exists', 'Aim for one pass with a dictionary (it must handle a list of 10,000 numbers quickly)'],
    example: py`print(two_sum([2, 7, 11, 15], 9))   # (0, 1)`,
    starter: py`def two_sum(numbers, target):
    return None


print(two_sum([2, 7, 11, 15], 9))`,
    solution: py`def two_sum(numbers, target):
    seen = {}
    for j, n in enumerate(numbers):
        if target - n in seen:
            return (seen[target - n], j)
        if n not in seen:
            seen[n] = j
    return None


print(two_sum([2, 7, 11, 15], 9))`,
    tests: [
      test('Finds the pair', py`_eq(two_sum([2, 7, 11, 15], 9), (0, 1), 'two_sum([2, 7, 11, 15], 9)')
_eq(two_sum([3, 2, 4], 6), (1, 2), 'two_sum([3, 2, 4], 6)')`),
      test('Uses two different items', py`_eq(two_sum([3, 3], 6), (0, 1), 'two_sum([3, 3], 6)')
_eq(two_sum([3, 5], 6), None, 'two_sum([3, 5], 6): 3 can\'t be used twice')`),
      test('No pair', py`_eq(two_sum([1, 2, 3], 100), None, 'no pair')
_eq(two_sum([], 1), None, 'empty list')`),
      test('Fast on a long list', py`import time as _t
nums = list(range(10000))
_s = _t.perf_counter()
_eq(two_sum(nums, 19997), (9998, 9999), 'two_sum(range(10000), 19997)')
assert _t.perf_counter() - _s < 0.5, 'too slow: use a dictionary of numbers already seen instead of two nested loops'`),
    ],
    hints: ['For each number `n`, the partner you need is `target - n`.', 'Store each number\'s position in a dictionary as you go, and check whether the partner is already there.'],
  }),
  q({
    n: 15, title: 'All pairs with a sum', slug: 'pairs-with-sum', topic: 'algorithms',
    summary: 'Find every distinct pair, without repeats.',
    question: 'Write a function that returns all pairs of numbers in a list that add up to a target.',
    details: ['Write `pairs_with_sum(numbers, target)` that returns a list of tuples `(a, b)` with `a <= b`', 'Each pair of values appears once, even if the numbers repeat', 'Sort the pairs from smallest `a` to largest; a number can pair with itself only if it appears twice'],
    example: py`print(pairs_with_sum([1, 5, 3, 3, 4, 2], 6))   # [(1, 5), (2, 4), (3, 3)]`,
    starter: py`def pairs_with_sum(numbers, target):
    return []


print(pairs_with_sum([1, 5, 3, 3, 4, 2], 6))`,
    solution: py`def pairs_with_sum(numbers, target):
    counts = {}
    for n in numbers:
        counts[n] = counts.get(n, 0) + 1
    pairs = []
    for a in counts:
        b = target - a
        if a < b and b in counts:
            pairs.append((a, b))
        elif a == b and counts[a] >= 2:
            pairs.append((a, a))
    return sorted(pairs)


print(pairs_with_sum([1, 5, 3, 3, 4, 2], 6))`,
    tests: [
      test('Finds every pair', py`_eq(pairs_with_sum([1, 5, 3, 3, 4, 2], 6), [(1, 5), (2, 4), (3, 3)], 'pairs_with_sum([1, 5, 3, 3, 4, 2], 6)')`),
      test('No repeated pairs', py`_eq(pairs_with_sum([1, 1, 5, 5], 6), [(1, 5)], 'pairs_with_sum([1, 1, 5, 5], 6)')`),
      test('A number pairs with itself only if it appears twice', py`_eq(pairs_with_sum([3, 1], 6), [], 'pairs_with_sum([3, 1], 6)')
_eq(pairs_with_sum([], 6), [], 'empty')`),
      test('Negative numbers', py`_eq(pairs_with_sum([-2, 8, 0, 6], 6), [(-2, 8), (0, 6)], 'pairs_with_sum([-2, 8, 0, 6], 6)')`),
    ],
    hints: ['Count how often each number appears first.', 'For each distinct value `a`, its partner is `target - a`; only record the pair when `a <= partner` so it isn\'t added twice.'],
  }),
  q({
    n: 16, title: 'Missing number', slug: 'missing-number', topic: 'algorithms', minutes: 10,
    summary: 'Use the formula for 1 + 2 + … + n to spot what\'s missing.',
    question: 'Write a function that finds the missing number in a list containing unique values from 1 to n.',
    details: ['Write `missing_number(numbers)`: the list has every number from 1 to n except one, in any order', 'So n is `len(numbers) + 1`'],
    example: py`print(missing_number([3, 1, 5, 2]))   # 4`,
    starter: py`def missing_number(numbers):
    return 0


print(missing_number([3, 1, 5, 2]))`,
    solution: py`def missing_number(numbers):
    n = len(numbers) + 1
    expected = n * (n + 1) // 2
    actual = 0
    for x in numbers:
        actual += x
    return expected - actual


print(missing_number([3, 1, 5, 2]))`,
    tests: [
      test('Finds the missing number', py`_eq(missing_number([3, 1, 5, 2]), 4, 'missing_number([3, 1, 5, 2])')
_eq(missing_number([2, 3]), 1, 'missing 1')
_eq(missing_number([1, 2]), 3, 'missing n')`),
      test('Single number and a long list', py`_eq(missing_number([1]), 2, 'missing_number([1])')
big = [x for x in range(1, 10001) if x != 6789]
_eq(missing_number(big), 6789, 'missing from 1..10000')`),
    ],
    hints: ['1 + 2 + … + n equals `n * (n + 1) // 2`.', 'The missing number is that total minus the total of the list.'],
  }),
  q({
    n: 17, title: 'First repeated value', slug: 'first-repeated', topic: 'lists', minutes: 10,
    summary: 'Remember what you\'ve seen and stop at the first repeat.',
    question: 'Write a function that finds the first repeated value in a list.',
    details: ['Write `first_repeated(items)`: return the first item that appears for the second time as you read from left to right', 'Return `None` if nothing repeats'],
    example: py`print(first_repeated([3, 8, 5, 8, 3]))   # 8  (8 repeats before 3 does)`,
    starter: py`def first_repeated(items):
    return None


print(first_repeated([3, 8, 5, 8, 3]))`,
    solution: py`def first_repeated(items):
    seen = set()
    for item in items:
        if item in seen:
            return item
        seen.add(item)
    return None


print(first_repeated([3, 8, 5, 8, 3]))`,
    tests: [
      test('Finds the first repeat', py`_eq(first_repeated([3, 8, 5, 8, 3]), 8, 'first_repeated([3, 8, 5, 8, 3])')
_eq(first_repeated(['a', 'b', 'a']), 'a', 'first_repeated(["a", "b", "a"])')`),
      test('Nothing repeats', py`_eq(first_repeated([1, 2, 3]), None, 'no repeats')
_eq(first_repeated([]), None, 'empty')`),
    ],
    hints: ['Keep a set of items seen so far; the first item already in it is the answer.'],
  }),
  q({
    n: 18, title: 'Longest consecutive sequence', slug: 'longest-consecutive', topic: 'algorithms',
    summary: 'Find runs like 4, 5, 6, 7 hidden in an unsorted list.',
    question: 'Write a function that finds the longest sequence of consecutive numbers in an unsorted list.',
    details: ['Write `longest_consecutive(numbers)` that returns the **length** of the longest run of consecutive whole numbers', 'The numbers can be in any order and can repeat', 'An empty list returns 0'],
    example: py`print(longest_consecutive([100, 4, 200, 1, 3, 2]))   # 4  (1, 2, 3, 4)`,
    starter: py`def longest_consecutive(numbers):
    return 0


print(longest_consecutive([100, 4, 200, 1, 3, 2]))`,
    solution: py`def longest_consecutive(numbers):
    values = set(numbers)
    best = 0
    for n in values:
        if n - 1 not in values:
            length = 1
            while n + length in values:
                length += 1
            best = max(best, length)
    return best


print(longest_consecutive([100, 4, 200, 1, 3, 2]))`,
    tests: [
      test('Finds the longest run', py`_eq(longest_consecutive([100, 4, 200, 1, 3, 2]), 4, 'longest_consecutive([100, 4, 200, 1, 3, 2])')
_eq(longest_consecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1]), 9, 'longest_consecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1])')`),
      test('Repeats and negative numbers', py`_eq(longest_consecutive([1, 2, 2, 3]), 3, 'with a repeat')
_eq(longest_consecutive([-2, -1, 0, 5]), 3, 'negative numbers')`),
      test('Short lists', py`_eq(longest_consecutive([]), 0, 'empty')
_eq(longest_consecutive([7]), 1, 'one number')`),
    ],
    hints: ['Put the numbers in a set so checking "is n + 1 here?" is fast.', 'Only start counting at numbers that begin a run: those where `n - 1` is not in the set.'],
  }),
  q({
    n: 19, title: 'Flatten one level', slug: 'flatten-once', topic: 'lists', minutes: 10,
    summary: 'Unpack lists inside a list by one level.',
    question: 'Write a function that flattens a list nested to one level without using a library helper.',
    details: ['Write `flatten_once(items)`: items that are lists are replaced by their contents; other items stay as they are', 'Only one level: `[[1, [2]]]` becomes `[1, [2]]`', 'No `itertools`'],
    example: py`print(flatten_once([[1, 2], [3], 4]))   # [1, 2, 3, 4]`,
    starter: py`def flatten_once(items):
    return items


print(flatten_once([[1, 2], [3], 4]))`,
    solution: py`def flatten_once(items):
    result = []
    for item in items:
        if isinstance(item, list):
            result.extend(item)
        else:
            result.append(item)
    return result


print(flatten_once([[1, 2], [3], 4]))`,
    tests: [
      test('Flattens one level', py`_eq(flatten_once([[1, 2], [3], 4]), [1, 2, 3, 4], 'flatten_once([[1, 2], [3], 4])')
_eq(flatten_once([[], ['a']]), ['a'], 'flatten_once([[], ["a"]])')`),
      test('Only one level', py`_eq(flatten_once([[1, [2, 3]], 4]), [1, [2, 3], 4], 'flatten_once([[1, [2, 3]], 4])')`),
      test('Doesn\'t use itertools', py`assert 'itertools' not in _source(), 'Write it with a loop instead of itertools'`),
    ],
    hints: ['`isinstance(item, list)` tells you whether an item is a list.', '`result.extend(item)` adds every element of `item`.'],
  }),
  q({
    n: 20, title: 'Deep flatten', slug: 'deep-flatten', topic: 'recursion',
    summary: 'Your first recursive function: flatten lists inside lists inside lists.',
    question: 'Write a function that deeply flattens a nested list.',
    details: ['Write `deep_flatten(items)` that returns a flat list of every non-list value, in order', 'Lists can be nested to any depth, and can be empty'],
    example: py`print(deep_flatten([1, [2, [3, [4]], 5]]))   # [1, 2, 3, 4, 5]`,
    starter: py`def deep_flatten(items):
    return items


print(deep_flatten([1, [2, [3, [4]], 5]]))`,
    solution: py`def deep_flatten(items):
    result = []
    for item in items:
        if isinstance(item, list):
            result.extend(deep_flatten(item))
        else:
            result.append(item)
    return result


print(deep_flatten([1, [2, [3, [4]], 5]]))`,
    tests: [
      test('Flattens every level', py`_eq(deep_flatten([1, [2, [3, [4]], 5]]), [1, 2, 3, 4, 5], 'deep_flatten([1, [2, [3, [4]], 5]])')`),
      test('Empty lists and strings', py`_eq(deep_flatten([[], [[]], 'ab', ['c']]), ['ab', 'c'], 'deep_flatten([[], [[]], "ab", ["c"]])')`),
      test('Very deep nesting', py`deep = [1]
for i in range(50):
    deep = [deep, i]
r = deep_flatten(deep)
_eq(r[:3], [1, 0, 1], 'start of the result')
_eq(len(r), 51, 'length')`),
    ],
    hints: ['When an item is a list, call `deep_flatten` on it and add what comes back.', 'The function calling itself on smaller pieces is called **recursion**.'],
  }),
  q({
    n: 21, title: 'Shallow equality', slug: 'shallow-equal', topic: 'dictionaries',
    summary: 'Compare the top level of two dictionaries, the way UI libraries check for changes.',
    question: 'Write a function that compares two dictionaries for shallow equality.',
    details: [
      'Write `shallow_equal(a, b)`: `True` when both have the same keys and each pair of values passes this check:',
      'lists, dictionaries and sets must be the **same object** (`is`); other values (numbers, strings, …) must be equal (`==`)',
      'So `{"x": [1]}` and `{"x": [1]}` are **not** shallow-equal: they hold two different lists',
    ],
    example: py`items = [1, 2]
print(shallow_equal({"a": 1, "list": items}, {"a": 1, "list": items}))   # True
print(shallow_equal({"list": [1, 2]}, {"list": [1, 2]}))                 # False`,
    starter: py`def shallow_equal(a, b):
    return a == b


items = [1, 2]
print(shallow_equal({"a": 1, "list": items}, {"a": 1, "list": items}))`,
    solution: py`def shallow_equal(a, b):
    if a.keys() != b.keys():
        return False
    for key in a:
        x, y = a[key], b[key]
        if isinstance(x, (list, dict, set)) or isinstance(y, (list, dict, set)):
            if x is not y:
                return False
        elif x != y:
            return False
    return True


items = [1, 2]
print(shallow_equal({"a": 1, "list": items}, {"a": 1, "list": items}))`,
    tests: [
      test('Same keys and values', py`items = [1, 2]
_eq(shallow_equal({'a': 1, 'b': 'x', 'list': items}, {'list': items, 'b': 'x', 'a': 1}), True, 'same values, same list object')
_eq(shallow_equal({}, {}), True, 'two empty dictionaries')`),
      test('Different keys or values', py`_eq(shallow_equal({'a': 1}, {'a': 2}), False, 'different value')
_eq(shallow_equal({'a': 1}, {'a': 1, 'b': 2}), False, 'extra key')
_eq(shallow_equal({'a': 1}, {'b': 1}), False, 'different key')`),
      test('Equal but separate lists and dictionaries are different', py`_eq(shallow_equal({'x': [1]}, {'x': [1]}), False, 'two different lists')
_eq(shallow_equal({'x': {'y': 1}}, {'x': {'y': 1}}), False, 'two different dictionaries')`),
    ],
    hints: ['First compare the keys: `a.keys() == b.keys()`.', 'For containers use `is` (same object); for everything else use `==`.'],
  }),
  q({
    n: 22, title: 'Deep equality', slug: 'deep-equal', topic: 'recursion',
    summary: 'Compare nested dictionaries and lists recursively, with strict types.',
    question: 'Write a function that compares two values for deep equality, including nested dictionaries and lists.',
    details: [
      'Write `deep_equal(a, b)` that compares dictionaries key by key and lists item by item, at any depth',
      'Types must match exactly: `1` and `1.0` are **not** equal, nor are `True` and `1` (plain `==` says they are, so you can\'t just use `a == b`)',
      'Other values (strings, numbers, `None`) are compared with `==` once their types match',
    ],
    example: py`print(deep_equal({"a": [1, {"b": 2}]}, {"a": [1, {"b": 2}]}))   # True
print(deep_equal({"a": 1}, {"a": 1.0}))                          # False`,
    starter: py`def deep_equal(a, b):
    return a == b


print(deep_equal({"a": [1, {"b": 2}]}, {"a": [1, {"b": 2}]}))`,
    solution: py`def deep_equal(a, b):
    if type(a) is not type(b):
        return False
    if isinstance(a, dict):
        if a.keys() != b.keys():
            return False
        return all(deep_equal(a[k], b[k]) for k in a)
    if isinstance(a, list):
        if len(a) != len(b):
            return False
        return all(deep_equal(x, y) for x, y in zip(a, b))
    return a == b


print(deep_equal({"a": [1, {"b": 2}]}, {"a": [1, {"b": 2}]}))`,
    tests: [
      test('Equal nested values', py`_eq(deep_equal({'a': [1, {'b': 2}]}, {'a': [1, {'b': 2}]}), True, 'nested equal')
_eq(deep_equal([], []), True, 'empty lists')
_eq(deep_equal('x', 'x'), True, 'strings')`),
      test('Different nested values', py`_eq(deep_equal({'a': [1, {'b': 2}]}, {'a': [1, {'b': 3}]}), False, 'different deep value')
_eq(deep_equal([1, 2], [2, 1]), False, 'different order')
_eq(deep_equal({'a': 1}, {'a': 1, 'b': None}), False, 'extra key')`),
      test('Types must match', py`_eq(deep_equal(1, 1.0), False, '1 vs 1.0')
_eq(deep_equal({'a': True}, {'a': 1}), False, 'True vs 1')
_eq(deep_equal([1], (1,)), False, 'list vs tuple')`),
    ],
    hints: ['Start with `type(a) is not type(b)`: return False straight away.', 'For dictionaries and lists, call `deep_equal` on each pair of children.'],
  }),
  q({
    n: 23, title: 'Deep copy', slug: 'deep-copy', topic: 'recursion',
    summary: 'Copy nested data so no inner list or dictionary is shared.',
    question: 'Write a function that creates a deep copy of an object without using copy.deepcopy().',
    details: ['Write `deep_copy(value)` for dictionaries, lists, tuples and sets nested in any combination', 'Every container in the result is new; numbers, strings and `None` can be reused', 'No `copy` module'],
    example: py`original = {"tags": ["a", "b"], "meta": {"n": 1}}
clone = deep_copy(original)
clone["tags"].append("c")
print(original["tags"])   # ['a', 'b']`,
    starter: py`def deep_copy(value):
    return value


original = {"tags": ["a", "b"], "meta": {"n": 1}}
clone = deep_copy(original)
clone["tags"].append("c")
print(original["tags"])`,
    solution: py`def deep_copy(value):
    if isinstance(value, dict):
        return {key: deep_copy(item) for key, item in value.items()}
    if isinstance(value, list):
        return [deep_copy(item) for item in value]
    if isinstance(value, tuple):
        return tuple(deep_copy(item) for item in value)
    if isinstance(value, set):
        return {deep_copy(item) for item in value}
    return value


original = {"tags": ["a", "b"], "meta": {"n": 1}}
clone = deep_copy(original)
clone["tags"].append("c")
print(original["tags"])`,
    tests: [
      test('Copies are equal', py`v = {'tags': ['a', 'b'], 'meta': {'n': 1, 'pair': (1, [2])}, 's': {1, 2}}
_eq(deep_copy(v), v, 'deep_copy(value)')`),
      test('Nothing inside is shared', py`v = {'tags': ['a'], 'meta': {'inner': [1]}}
c = deep_copy(v)
assert c is not v and c['tags'] is not v['tags'] and c['meta'] is not v['meta'] and c['meta']['inner'] is not v['meta']['inner'], 'every list and dictionary in the copy must be new'
c['meta']['inner'].append(2)
_eq(v['meta']['inner'], [1], 'the original after changing the copy')`),
      test('Lists inside tuples are copied too', py`v = ([1],)
c = deep_copy(v)
c[0].append(2)
_eq(v, ([1],), 'the original tuple\'s list')`),
      test('Doesn\'t use the copy module', py`_not_using('deepcopy')
assert 'import copy' not in _source() and 'from copy' not in _source(), 'Write it yourself instead of using the copy module'`),
    ],
    hints: ['Check the type of `value` and build a new container of the same type.', 'Call `deep_copy` on every item inside, so nested containers get copied too.'],
  }),
  q({
    n: 24, title: 'Index records by id', slug: 'index-by-id', topic: 'dictionaries', minutes: 10,
    summary: 'Turn a list into a dictionary for fast lookups.',
    question: 'Write a function that converts a list of dictionaries into a dictionary keyed by each item\'s id.',
    details: ['Write `index_by_id(items)`: each item\'s `"id"` → the item', 'If two items share an id, raise a `ValueError` naming the id'],
    example: py`users = [{"id": 7, "name": "Ana"}, {"id": 9, "name": "Ben"}]
print(index_by_id(users)[9]["name"])   # Ben`,
    starter: py`def index_by_id(items):
    return {}


users = [{"id": 7, "name": "Ana"}, {"id": 9, "name": "Ben"}]
print(index_by_id(users))`,
    solution: py`def index_by_id(items):
    result = {}
    for item in items:
        if item["id"] in result:
            raise ValueError(f"Duplicate id: {item['id']}")
        result[item["id"]] = item
    return result


users = [{"id": 7, "name": "Ana"}, {"id": 9, "name": "Ben"}]
print(index_by_id(users))`,
    tests: [
      test('Keys each item by its id', py`ana, ben = {'id': 7, 'name': 'Ana'}, {'id': 9, 'name': 'Ben'}
_eq(index_by_id([ana, ben]), {7: ana, 9: ben}, 'index_by_id(users)')
_eq(index_by_id([]), {}, 'empty list')`),
      test('Rejects duplicate ids', py`try:
    index_by_id([{'id': 1}, {'id': 1}])
except ValueError as e:
    assert '1' in str(e), 'the error should name the duplicate id'
else:
    raise AssertionError('two items with id 1 should raise ValueError')`),
    ],
    hints: ['Loop over the items and store `result[item["id"]] = item`.', 'Check whether the id is already a key before storing it.'],
  }),
  q({
    n: 25, title: 'Sort records by a key', slug: 'sort-by-key', topic: 'algorithms',
    summary: 'Write insertion sort for dictionaries, keeping equal items in order.',
    question: 'Write a function that sorts a list of dictionaries by a selected key without using sort() or sorted().',
    details: ['Write `sort_by_key(records, key)` that returns a new list sorted from smallest to largest value of `key`', 'Records with equal values keep their original order (a **stable** sort)', 'No `sort()` or `sorted()`; the original list stays unchanged'],
    example: py`people = [{"name": "Cy", "age": 40}, {"name": "Ana", "age": 31}, {"name": "Ben", "age": 25}]
print([p["name"] for p in sort_by_key(people, "age")])   # ['Ben', 'Ana', 'Cy']`,
    starter: py`def sort_by_key(records, key):
    return records


people = [{"name": "Cy", "age": 40}, {"name": "Ana", "age": 31}, {"name": "Ben", "age": 25}]
print([p["name"] for p in sort_by_key(people, "age")])`,
    solution: py`def sort_by_key(records, key):
    result = []
    for record in records:
        i = len(result)
        while i > 0 and result[i - 1][key] > record[key]:
            i -= 1
        result.insert(i, record)
    return result


people = [{"name": "Cy", "age": 40}, {"name": "Ana", "age": 31}, {"name": "Ben", "age": 25}]
print([p["name"] for p in sort_by_key(people, "age")])`,
    tests: [
      test('Sorts by the key', py`people = [{'name': 'Cy', 'age': 40}, {'name': 'Ana', 'age': 31}, {'name': 'Ben', 'age': 25}]
_eq([p['name'] for p in sort_by_key(people, 'age')], ['Ben', 'Ana', 'Cy'], 'by age')
_eq([p['name'] for p in sort_by_key(people, 'name')], ['Ana', 'Ben', 'Cy'], 'by name')`),
      test('Keeps equal items in their original order', py`rs = [{'k': 2, 'id': 'a'}, {'k': 1, 'id': 'b'}, {'k': 2, 'id': 'c'}, {'k': 1, 'id': 'd'}]
_eq([r['id'] for r in sort_by_key(rs, 'k')], ['b', 'd', 'a', 'c'], 'stable order')`),
      test('Returns a new list', py`rs = [{'k': 2}, {'k': 1}]
r = sort_by_key(rs, 'k')
_eq([x['k'] for x in rs], [2, 1], 'the original order')
_eq(sort_by_key([], 'k'), [], 'empty list')`),
      test('Doesn\'t use sort() or sorted()', py`_not_using('sort', 'sorted')`),
    ],
    hints: ['Insertion sort: take each record and insert it into a new list at the right position.', 'Move left only while the record before is strictly **bigger**; stopping at equal values keeps the sort stable.'],
  }),
];
