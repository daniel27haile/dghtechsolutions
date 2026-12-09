/** Python Easy level, questions 26–50: lists, dictionaries, functions, classes and small programs. */
import { py, question, test } from './build';
import type { PySpec } from './build';

const q = (s: PySpec) => question('Beginner', s);

export const easyPart2 = [
  q({
    n: 26, title: 'Second-largest number', slug: 'second-largest', topic: 'lists',
    summary: 'Track the two biggest values in one pass.',
    question: 'Write a function that returns the second-largest number in a list.',
    details: ['Write `second_largest(numbers)`', 'Use distinct values: in `[5, 5, 3]` the second largest is 3', 'Return `None` if there aren\'t two different values', 'No sorting and no `max()`'],
    example: py`print(second_largest([4, 9, 7, 9]))   # 7`,
    starter: py`def second_largest(numbers):
    return None


print(second_largest([4, 9, 7, 9]))`,
    solution: py`def second_largest(numbers):
    first = None
    second = None
    for n in numbers:
        if first is None or n > first:
            if first is not None:
                second = first
            first = n
        elif n != first and (second is None or n > second):
            second = n
    return second


print(second_largest([4, 9, 7, 9]))`,
    tests: [
      test('Finds the second largest', py`_eq(second_largest([4, 9, 7, 9]), 7, 'second_largest([4, 9, 7, 9])')
_eq(second_largest([1, 2]), 1, 'second_largest([1, 2])')
_eq(second_largest([10, 3, 8, 1]), 8, 'second_largest([10, 3, 8, 1])')`),
      test('Ignores repeats of the largest', py`_eq(second_largest([5, 5, 3]), 3, 'second_largest([5, 5, 3])')
_eq(second_largest([-1, -5, -1]), -5, 'second_largest([-1, -5, -1])')`),
      test('Returns None without two different values', py`_eq(second_largest([7]), None, 'second_largest([7])')
_eq(second_largest([2, 2]), None, 'second_largest([2, 2])')
_eq(second_largest([]), None, 'second_largest([])')`),
      test('Doesn\'t sort or use max()', py`_not_using('sorted', 'sort', 'max')`),
    ],
    hints: ['Keep two variables: the largest so far and the second largest so far.', 'When you find a new largest, the old largest becomes the second largest.', 'Skip numbers equal to the largest.'],
  }),
  q({
    n: 27, title: 'Swap first and last', slug: 'swap-first-last', topic: 'lists', minutes: 5,
    summary: 'Index from both ends of a list.',
    question: 'Write a function that swaps the first and last elements of a list.',
    details: ['Write `swap_first_last(items)` that returns a **new** list with the first and last items swapped', 'The original list stays unchanged', 'Lists with fewer than two items come back as a copy'],
    example: py`print(swap_first_last([1, 2, 3, 4]))   # [4, 2, 3, 1]`,
    starter: py`def swap_first_last(items):
    return items


print(swap_first_last([1, 2, 3, 4]))`,
    solution: py`def swap_first_last(items):
    result = items[:]
    if len(result) >= 2:
        result[0], result[-1] = result[-1], result[0]
    return result


print(swap_first_last([1, 2, 3, 4]))`,
    tests: [
      test('Swaps the ends', py`_eq(swap_first_last([1, 2, 3, 4]), [4, 2, 3, 1], 'swap_first_last([1, 2, 3, 4])')
_eq(swap_first_last(['a', 'b']), ['b', 'a'], 'swap_first_last(["a", "b"])')`),
      test('Short lists', py`_eq(swap_first_last([7]), [7], 'swap_first_last([7])')
_eq(swap_first_last([]), [], 'swap_first_last([])')`),
      test('Leaves the original unchanged', py`orig = [1, 2, 3]
r = swap_first_last(orig)
_eq(orig, [1, 2, 3], 'the original list')
assert r is not orig, 'return a new list'`),
    ],
    hints: ['`items[-1]` is the last item.', 'Copy first (`items[:]`), then swap in one line: `a[0], a[-1] = a[-1], a[0]`.'],
  }),
  q({
    n: 28, title: 'Numbers from 1 to n', slug: 'numbers-to-n', topic: 'lists', minutes: 5,
    summary: 'Use range() to build a list.',
    question: 'Write a function that creates a list of numbers from 1 to n.',
    details: ['Write `numbers_up_to(n)`', 'Include both 1 and n', 'Return `[]` when n is less than 1'],
    example: py`print(numbers_up_to(5))   # [1, 2, 3, 4, 5]`,
    starter: py`def numbers_up_to(n):
    return []


print(numbers_up_to(5))`,
    solution: py`def numbers_up_to(n):
    return list(range(1, n + 1))


print(numbers_up_to(5))`,
    tests: [
      test('Counts from 1 to n', py`_eq(numbers_up_to(5), [1, 2, 3, 4, 5], 'numbers_up_to(5)')
_eq(numbers_up_to(1), [1], 'numbers_up_to(1)')`),
      test('Zero or negative n gives an empty list', py`_eq(numbers_up_to(0), [], 'numbers_up_to(0)')
_eq(numbers_up_to(-3), [], 'numbers_up_to(-3)')`),
    ],
    hints: ['`range(1, n + 1)` stops **before** its second number, so add 1.', 'Wrap it in `list(...)` to get a list.'],
  }),
  q({
    n: 29, title: 'Dictionary keys', slug: 'dict-keys', topic: 'dictionaries', minutes: 5,
    summary: 'Loop over a dictionary to get its keys.',
    question: 'Write a function that returns the keys of a dictionary as a list.',
    details: ['Write `get_keys(d)` that returns a list of the keys, in the dictionary\'s order'],
    example: py`print(get_keys({"name": "Ana", "age": 30}))   # ['name', 'age']`,
    starter: py`def get_keys(d):
    return []


print(get_keys({"name": "Ana", "age": 30}))`,
    solution: py`def get_keys(d):
    keys = []
    for key in d:
        keys.append(key)
    return keys


print(get_keys({"name": "Ana", "age": 30}))`,
    tests: [
      test('Returns the keys in order', py`_eq(get_keys({'name': 'Ana', 'age': 30}), ['name', 'age'], 'get_keys(...)')`),
      test('Returns a list', py`r = get_keys({'x': 1})
assert isinstance(r, list), 'return a list, got ' + type(r).__name__
_eq(get_keys({}), [], 'get_keys({})')`),
    ],
    hints: ['A `for` loop over a dictionary gives you its keys.', '`list(d)` and `list(d.keys())` also work.'],
  }),
  q({
    n: 30, title: 'Count the entries', slug: 'count-entries', topic: 'dictionaries', minutes: 5,
    summary: 'Count a dictionary\'s key-value pairs with a loop.',
    question: 'Write a function that counts how many entries a dictionary has.',
    details: ['Write `count_entries(d)`', 'Count with a loop, without `len()`'],
    example: py`print(count_entries({"a": 1, "b": 2, "c": 3}))   # 3`,
    starter: py`def count_entries(d):
    return 0


print(count_entries({"a": 1, "b": 2, "c": 3}))`,
    solution: py`def count_entries(d):
    count = 0
    for _ in d:
        count += 1
    return count


print(count_entries({"a": 1, "b": 2, "c": 3}))`,
    tests: [
      test('Counts entries', py`_eq(count_entries({'a': 1, 'b': 2, 'c': 3}), 3, 'count_entries(...)')
_eq(count_entries({}), 0, 'count_entries({})')`),
      test('Counts without len()', py`_not_using('len')`),
    ],
    hints: ['Looping over a dictionary visits each key once.'],
  }),
  q({
    n: 31, title: 'Does the key exist?', slug: 'has-key', topic: 'dictionaries', minutes: 5,
    summary: 'Check for a key before you read it.',
    question: 'Write a function that checks whether a dictionary has a given key.',
    details: ['Write `has_key(d, key)` that returns `True` or `False`', 'A key whose value is `None` or `0` still exists'],
    example: py`print(has_key({"name": "Ana"}, "name"))   # True`,
    starter: py`def has_key(d, key):
    return False


print(has_key({"name": "Ana"}, "name"))`,
    solution: py`def has_key(d, key):
    return key in d


print(has_key({"name": "Ana"}, "name"))`,
    tests: [
      test('Finds existing keys', py`_eq(has_key({'name': 'Ana'}, 'name'), True, 'has_key({"name": "Ana"}, "name")')`),
      test('Missing keys', py`_eq(has_key({'name': 'Ana'}, 'age'), False, 'has_key({"name": "Ana"}, "age")')
_eq(has_key({}, 'x'), False, 'has_key({}, "x")')`),
      test('Keys with "empty" values still exist', py`_eq(has_key({'score': 0}, 'score'), True, 'has_key({"score": 0}, "score")')
_eq(has_key({'note': None}, 'note'), True, 'has_key({"note": None}, "note")')`),
    ],
    hints: ['`key in d` checks the keys of a dictionary.', '`d.get(key)` returns `None` for a missing key **and** for a key whose value is `None`, so it can\'t tell them apart.'],
  }),
  q({
    n: 32, title: 'Copy a dictionary', slug: 'copy-dict', topic: 'dictionaries', minutes: 5,
    summary: 'Make a new dictionary with the same pairs.',
    question: 'Write a function that copies a dictionary without changing the original.',
    details: ['Write `copy_dict(d)` that returns a new dictionary with the same keys and values', 'Changing the copy must not change the original'],
    example: py`original = {"a": 1}
copy = copy_dict(original)
copy["b"] = 2
print(original)   # {'a': 1}`,
    starter: py`def copy_dict(d):
    return d


original = {"a": 1}
copy = copy_dict(original)
copy["b"] = 2
print(original)`,
    solution: py`def copy_dict(d):
    result = {}
    for key, value in d.items():
        result[key] = value
    return result


original = {"a": 1}
copy = copy_dict(original)
copy["b"] = 2
print(original)`,
    tests: [
      test('Has the same pairs', py`_eq(copy_dict({'a': 1, 'b': 2}), {'a': 1, 'b': 2}, 'copy_dict(...)')
_eq(copy_dict({}), {}, 'copy_dict({})')`),
      test('Is a new dictionary', py`orig = {'a': 1}
c = copy_dict(orig)
assert c is not orig, 'copy_dict returned the same dictionary, not a copy'
c['b'] = 2
_eq(orig, {'a': 1}, 'the original after changing the copy')`),
    ],
    hints: ['`for key, value in d.items():` gives you each pair.', '`dict(d)` and `d.copy()` also make a copy.'],
  }),
  q({
    n: 33, title: 'Merge two dictionaries', slug: 'merge-dicts', topic: 'dictionaries', minutes: 5,
    summary: 'Combine dictionaries where the second one wins.',
    question: 'Write a function that combines two dictionaries, with values from the second dictionary taking precedence.',
    details: ['Write `merge_dicts(first, second)` that returns a new dictionary', 'When both have a key, use the value from `second`', 'Neither input changes'],
    example: py`print(merge_dicts({"a": 1, "b": 2}, {"b": 3, "c": 4}))
# {'a': 1, 'b': 3, 'c': 4}`,
    starter: py`def merge_dicts(first, second):
    return {}


print(merge_dicts({"a": 1, "b": 2}, {"b": 3, "c": 4}))`,
    solution: py`def merge_dicts(first, second):
    merged = {}
    for key, value in first.items():
        merged[key] = value
    for key, value in second.items():
        merged[key] = value
    return merged


print(merge_dicts({"a": 1, "b": 2}, {"b": 3, "c": 4}))`,
    tests: [
      test('Second dictionary wins', py`_eq(merge_dicts({'a': 1, 'b': 2}, {'b': 3, 'c': 4}), {'a': 1, 'b': 3, 'c': 4}, 'merge_dicts(...)')`),
      test('Empty dictionaries', py`_eq(merge_dicts({}, {'x': 1}), {'x': 1}, 'merge_dicts({}, {"x": 1})')
_eq(merge_dicts({'x': 1}, {}), {'x': 1}, 'merge_dicts({"x": 1}, {})')`),
      test('Leaves both inputs unchanged', py`a = {'a': 1}
b = {'a': 2}
merge_dicts(a, b)
_eq(a, {'a': 1}, 'first')
_eq(b, {'a': 2}, 'second')`),
    ],
    hints: ['Copy everything from `first` into a new dictionary, then copy everything from `second`: later assignments replace earlier ones.', 'Python also has `{**first, **second}` and `first | second`.'],
  }),
  q({
    n: 34, title: 'Key-value pairs as text', slug: 'pairs-as-text', topic: 'dictionaries', minutes: 5,
    summary: 'Turn each pair of a dictionary into a formatted string.',
    question: 'Write a function that converts a dictionary\'s key-value pairs into strings such as "name: Daniel".',
    details: ['Write `describe_pairs(d)` that returns a list of strings `"key: value"`', 'Keep the dictionary\'s order'],
    example: py`print(describe_pairs({"name": "Daniel", "age": 30}))
# ['name: Daniel', 'age: 30']`,
    starter: py`def describe_pairs(d):
    return []


print(describe_pairs({"name": "Daniel", "age": 30}))`,
    solution: py`def describe_pairs(d):
    return [f"{key}: {value}" for key, value in d.items()]


print(describe_pairs({"name": "Daniel", "age": 30}))`,
    tests: [
      test('Formats each pair', py`_eq(describe_pairs({'name': 'Daniel', 'age': 30}), ['name: Daniel', 'age: 30'], 'describe_pairs(...)')`),
      test('Empty dictionary', py`_eq(describe_pairs({}), [], 'describe_pairs({})')`),
    ],
    hints: ['An f-string fills in values: `f"{key}: {value}"`.'],
  }),
  q({
    n: 35, title: 'Pick one value from each', slug: 'pluck-values', topic: 'dictionaries', minutes: 5,
    summary: 'Pull one field out of a list of records.',
    question: 'Write a function that converts a list of dictionaries into a list containing one selected value from each dictionary.',
    details: ['Write `pluck(records, key)`', 'Use `None` for a dictionary that doesn\'t have the key'],
    example: py`people = [{"name": "Ana", "age": 31}, {"name": "Ben", "age": 25}]
print(pluck(people, "name"))   # ['Ana', 'Ben']`,
    starter: py`def pluck(records, key):
    return []


people = [{"name": "Ana", "age": 31}, {"name": "Ben", "age": 25}]
print(pluck(people, "name"))`,
    solution: py`def pluck(records, key):
    return [record.get(key) for record in records]


people = [{"name": "Ana", "age": 31}, {"name": "Ben", "age": 25}]
print(pluck(people, "name"))`,
    tests: [
      test('Selects a value from each', py`people = [{'name': 'Ana', 'age': 31}, {'name': 'Ben', 'age': 25}]
_eq(pluck(people, 'name'), ['Ana', 'Ben'], 'pluck(people, "name")')
_eq(pluck(people, 'age'), [31, 25], 'pluck(people, "age")')`),
      test('Missing keys give None', py`_eq(pluck([{'a': 1}, {}], 'a'), [1, None], 'pluck([{"a": 1}, {}], "a")')
_eq(pluck([], 'a'), [], 'pluck([], "a")')`),
    ],
    hints: ['`record.get(key)` returns `None` instead of failing when the key is missing.'],
  }),
  q({
    n: 36, title: 'Greeting', slug: 'greeting', topic: 'functions', minutes: 5,
    summary: 'Build text from a parameter with an f-string.',
    question: 'Write a function that returns a greeting using a person\'s name.',
    details: ['Write `greet(name)` that returns `"Hello, <name>!"`', 'Remove spaces around the name first: `greet("  Ana ")` → `"Hello, Ana!"`'],
    example: py`print(greet("Ana"))   # Hello, Ana!`,
    starter: py`def greet(name):
    return ""


print(greet("Ana"))`,
    solution: py`def greet(name):
    return f"Hello, {name.strip()}!"


print(greet("Ana"))`,
    tests: [
      test('Greets by name', py`_eq(greet('Ana'), 'Hello, Ana!', 'greet("Ana")')
_eq(greet('Daniel'), 'Hello, Daniel!', 'greet("Daniel")')`),
      test('Removes extra spaces', py`_eq(greet('  Ana '), 'Hello, Ana!', 'greet("  Ana ")')`),
    ],
    hints: ['`f"Hello, {name}!"` puts the name inside the text.', '`name.strip()` removes spaces at both ends.'],
  }),
  q({
    n: 37, title: 'Default parameter', slug: 'default-parameter', topic: 'functions', minutes: 5,
    summary: 'Give a parameter a value to use when the caller leaves it out.',
    question: 'Write a function that uses a default parameter when no argument is provided.',
    details: ['Write `order_coffee(size="medium")` that returns `"One <size> coffee, please."`', '`order_coffee()` uses the default; `order_coffee("large")` uses the argument'],
    example: py`print(order_coffee())          # One medium coffee, please.
print(order_coffee("large"))   # One large coffee, please.`,
    starter: py`def order_coffee(size):
    return f"One {size} coffee, please."


print(order_coffee("large"))`,
    solution: py`def order_coffee(size="medium"):
    return f"One {size} coffee, please."


print(order_coffee())
print(order_coffee("large"))`,
    tests: [
      test('Uses the default with no argument', py`_eq(order_coffee(), 'One medium coffee, please.', 'order_coffee()')`),
      test('Uses the argument when given', py`_eq(order_coffee('large'), 'One large coffee, please.', 'order_coffee("large")')
_eq(order_coffee(size='small'), 'One small coffee, please.', 'order_coffee(size="small")')`),
    ],
    hints: ['Write the default in the definition: `def order_coffee(size="medium"):`.'],
  }),
  q({
    n: 38, title: 'Any number of arguments', slug: 'any-number-of-arguments', topic: 'functions', minutes: 5,
    summary: 'Accept as many arguments as the caller passes with *args.',
    question: 'Write a function that accepts any number of numeric arguments and returns their sum.',
    details: ['Write `add_all(*numbers)`', 'With no arguments it returns 0', 'Add them with a loop, without `sum()`'],
    example: py`print(add_all(1, 2, 3))   # 6
print(add_all())          # 0`,
    starter: py`def add_all(numbers):
    return 0


print(add_all([1, 2, 3]))`,
    solution: py`def add_all(*numbers):
    total = 0
    for n in numbers:
        total += n
    return total


print(add_all(1, 2, 3))`,
    tests: [
      test('Adds any number of arguments', py`_eq(add_all(1, 2, 3), 6, 'add_all(1, 2, 3)')
_eq(add_all(10), 10, 'add_all(10)')
_eq(add_all(1, 2, 3, 4, 5), 15, 'add_all(1, 2, 3, 4, 5)')`),
      test('No arguments gives 0', py`_eq(add_all(), 0, 'add_all()')`),
      test('Adds without sum()', py`_not_using('sum')`),
    ],
    hints: ['`*numbers` collects all the arguments into a tuple you can loop over.'],
  }),
  q({
    n: 39, title: 'Book class', slug: 'book-class', topic: 'classes',
    summary: 'Your first class: store data in attributes and describe it with a method.',
    question: 'Create a Book class with a method that returns a sentence describing the book.',
    details: ['`Book(title, author, year)` stores the three values as attributes `title`, `author` and `year`', '`describe()` returns `"<title> by <author>, published in <year>."`'],
    example: py`book = Book("Dune", "Frank Herbert", 1965)
print(book.describe())   # Dune by Frank Herbert, published in 1965.`,
    starter: py`class Book:
    def __init__(self, title, author, year):
        pass

    def describe(self):
        return ""


book = Book("Dune", "Frank Herbert", 1965)
print(book.describe())`,
    solution: py`class Book:
    def __init__(self, title, author, year):
        self.title = title
        self.author = author
        self.year = year

    def describe(self):
        return f"{self.title} by {self.author}, published in {self.year}."


book = Book("Dune", "Frank Herbert", 1965)
print(book.describe())`,
    tests: [
      test('Stores the attributes', py`b = Book('Dune', 'Frank Herbert', 1965)
_eq((b.title, b.author, b.year), ('Dune', 'Frank Herbert', 1965), '(title, author, year)')`),
      test('describe() returns the sentence', py`_eq(Book('Dune', 'Frank Herbert', 1965).describe(), 'Dune by Frank Herbert, published in 1965.', 'describe()')
_eq(Book('Emma', 'Jane Austen', 1815).describe(), 'Emma by Jane Austen, published in 1815.', 'describe()')`),
    ],
    hints: ['Inside `__init__`, save each value on the object: `self.title = title`.', 'Methods read them back through `self`: `self.title`.'],
  }),
  q({
    n: 40, title: 'Counter class', slug: 'counter-class', topic: 'classes',
    summary: 'A class whose methods change its state.',
    question: 'Create a Counter class with methods to increment, decrement, and read its value.',
    details: ['`Counter()` starts at 0; `Counter(5)` starts at 5', '`increment()` adds 1 and `decrement()` subtracts 1', '`get()` returns the current value'],
    example: py`c = Counter()
c.increment()
c.increment()
c.decrement()
print(c.get())   # 1`,
    starter: py`class Counter:
    def __init__(self, start=0):
        pass

    def increment(self):
        pass

    def decrement(self):
        pass

    def get(self):
        return 0


c = Counter()
c.increment()
print(c.get())`,
    solution: py`class Counter:
    def __init__(self, start=0):
        self.value = start

    def increment(self):
        self.value += 1

    def decrement(self):
        self.value -= 1

    def get(self):
        return self.value


c = Counter()
c.increment()
print(c.get())`,
    tests: [
      test('Counts up and down', py`c = Counter()
c.increment(); c.increment(); c.decrement()
_eq(c.get(), 1, 'after +1 +1 -1')`),
      test('Can start at another number', py`c = Counter(5)
c.decrement()
_eq(c.get(), 4, 'Counter(5) after -1')`),
      test('Each counter has its own value', py`a, b = Counter(), Counter()
a.increment()
_eq(b.get(), 0, 'a second counter')`),
    ],
    hints: ['Store the number on the object in `__init__`: `self.value = start`.', 'Each method changes or returns `self.value`.'],
  }),
  q({
    n: 41, title: 'Safely read a nested value', slug: 'safe-nested-get', topic: 'dictionaries',
    summary: 'Walk down a path of keys and stop gracefully when one is missing.',
    question: 'Write a function that safely reads a nested dictionary value and returns a fallback value if it is missing.',
    details: ['Write `safe_get(data, keys, default=None)`, where `keys` is a list of keys to follow', 'Return `default` if any key is missing or a value on the way isn\'t a dictionary'],
    example: py`user = {"profile": {"address": {"city": "Denver"}}}
print(safe_get(user, ["profile", "address", "city"]))        # Denver
print(safe_get(user, ["profile", "phone"], "unknown"))       # unknown`,
    starter: py`def safe_get(data, keys, default=None):
    return data


user = {"profile": {"address": {"city": "Denver"}}}
print(safe_get(user, ["profile", "address", "city"]))`,
    solution: py`def safe_get(data, keys, default=None):
    current = data
    for key in keys:
        if not isinstance(current, dict) or key not in current:
            return default
        current = current[key]
    return current


user = {"profile": {"address": {"city": "Denver"}}}
print(safe_get(user, ["profile", "address", "city"]))`,
    tests: [
      test('Reads a nested value', py`user = {'profile': {'address': {'city': 'Denver'}}}
_eq(safe_get(user, ['profile', 'address', 'city']), 'Denver', 'city')
_eq(safe_get(user, ['profile']), {'address': {'city': 'Denver'}}, 'profile')`),
      test('Returns the fallback for a missing key', py`user = {'profile': {'address': {'city': 'Denver'}}}
_eq(safe_get(user, ['profile', 'phone'], 'unknown'), 'unknown', 'missing key')
_eq(safe_get(user, ['nope', 'x']), None, 'missing first key, no fallback')`),
      test('Stops when a value isn\'t a dictionary', py`_eq(safe_get({'a': 5}, ['a', 'b'], 'none'), 'none', 'a is 5, not a dictionary')`),
      test('A stored None or 0 is returned, not the fallback', py`_eq(safe_get({'a': {'b': 0}}, ['a', 'b'], 'x'), 0, 'value 0')`),
    ],
    hints: ['Keep a `current` value and step into it once per key.', 'Before each step, check `isinstance(current, dict)` and `key in current`.'],
  }),
  q({
    n: 42, title: 'Seconds to minutes', slug: 'seconds-to-minutes', topic: 'numbers', minutes: 5,
    summary: 'Use // and % to split a number into whole units and the rest.',
    question: 'Write a function that converts a number of seconds into minutes and remaining seconds.',
    details: ['Write `split_seconds(total)` that returns a tuple `(minutes, seconds)`'],
    example: py`print(split_seconds(135))   # (2, 15)`,
    starter: py`def split_seconds(total):
    return (0, 0)


print(split_seconds(135))`,
    solution: py`def split_seconds(total):
    return (total // 60, total % 60)


print(split_seconds(135))`,
    tests: [
      test('Splits seconds', py`_eq(split_seconds(135), (2, 15), 'split_seconds(135)')
_eq(split_seconds(60), (1, 0), 'split_seconds(60)')`),
      test('Less than a minute and zero', py`_eq(split_seconds(59), (0, 59), 'split_seconds(59)')
_eq(split_seconds(0), (0, 0), 'split_seconds(0)')`),
    ],
    hints: ['`total // 60` is the number of whole minutes; `total % 60` is what\'s left over.', '`divmod(total, 60)` does both at once.'],
  }),
  q({
    n: 43, title: 'Format minutes as hours', slug: 'format-minutes', topic: 'strings', minutes: 5,
    summary: 'Combine // and % with an f-string.',
    question: 'Write a function that formats a number of minutes as hours and remaining minutes.',
    details: ['Write `format_minutes(total)` that returns text like `"2h 5m"`', 'Under an hour, still show the hours: `"0h 45m"`'],
    example: py`print(format_minutes(125))   # 2h 5m`,
    starter: py`def format_minutes(total):
    return ""


print(format_minutes(125))`,
    solution: py`def format_minutes(total):
    hours, minutes = divmod(total, 60)
    return f"{hours}h {minutes}m"


print(format_minutes(125))`,
    tests: [
      test('Formats hours and minutes', py`_eq(format_minutes(125), '2h 5m', 'format_minutes(125)')
_eq(format_minutes(60), '1h 0m', 'format_minutes(60)')`),
      test('Less than an hour', py`_eq(format_minutes(45), '0h 45m', 'format_minutes(45)')
_eq(format_minutes(0), '0h 0m', 'format_minutes(0)')`),
    ],
    hints: ['Work out hours with `// 60` and minutes with `% 60`, then build the text with an f-string.'],
  }),
  q({
    n: 44, title: 'Letter grade', slug: 'letter-grade', topic: 'conditions',
    summary: 'Pick a result from ranges with if / elif.',
    question: 'Write a function that converts a score from 0 to 100 into a letter grade.',
    details: ['Write `letter_grade(score)`: 90 and above is `"A"`, 80–89 `"B"`, 70–79 `"C"`, 60–69 `"D"`, below 60 `"F"`', 'Raise a `ValueError` for a score below 0 or above 100'],
    example: py`print(letter_grade(85))   # B`,
    starter: py`def letter_grade(score):
    return "F"


print(letter_grade(85))`,
    solution: py`def letter_grade(score):
    if score < 0 or score > 100:
        raise ValueError("Score must be between 0 and 100")
    if score >= 90:
        return "A"
    elif score >= 80:
        return "B"
    elif score >= 70:
        return "C"
    elif score >= 60:
        return "D"
    return "F"


print(letter_grade(85))`,
    tests: [
      test('Each grade', py`for score, want in ((95, 'A'), (85, 'B'), (75, 'C'), (65, 'D'), (30, 'F')):
    _eq(letter_grade(score), want, 'letter_grade(' + str(score) + ')')`),
      test('Boundaries', py`for score, want in ((90, 'A'), (89, 'B'), (80, 'B'), (60, 'D'), (59, 'F'), (100, 'A'), (0, 'F')):
    _eq(letter_grade(score), want, 'letter_grade(' + str(score) + ')')`),
      test('Rejects scores out of range', py`for bad in (-1, 101):
    try:
        letter_grade(bad)
    except ValueError:
        continue
    raise AssertionError('letter_grade(' + str(bad) + ') should raise ValueError')`),
    ],
    hints: ['Check from the top down: once `score >= 90` is false, `score >= 80` means 80–89.'],
  }),
  q({
    n: 45, title: 'Leap year', slug: 'leap-year', topic: 'conditions', minutes: 5,
    summary: 'Combine conditions with and / or.',
    question: 'Write a function that returns True if a year is a leap year.',
    details: ['Write `is_leap_year(year)`', 'A year is a leap year if it divides by 4, except years that divide by 100, which are leap years only if they also divide by 400'],
    example: py`print(is_leap_year(2024))   # True
print(is_leap_year(1900))   # False`,
    starter: py`def is_leap_year(year):
    return year % 4 == 0


print(is_leap_year(2024))`,
    solution: py`def is_leap_year(year):
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)


print(is_leap_year(2024))`,
    tests: [
      test('Every fourth year', py`_eq(is_leap_year(2024), True, '2024')
_eq(is_leap_year(2023), False, '2023')`),
      test('Century years', py`_eq(is_leap_year(1900), False, '1900')
_eq(is_leap_year(2100), False, '2100')`),
      test('Years that divide by 400', py`_eq(is_leap_year(2000), True, '2000')
_eq(is_leap_year(1600), True, '1600')`),
    ],
    hints: ['Divisible means the remainder is 0: `year % 4 == 0`.', 'Write the rule as one expression with `and` and `or`, using brackets.'],
  }),
  q({
    n: 46, title: 'Total cost', slug: 'total-cost', topic: 'lists', minutes: 5,
    summary: 'Add up prices and round the result to cents.',
    question: 'Write a function that calculates the total cost of items from a list of prices.',
    details: ['Write `total_cost(prices)`', 'Round the result to 2 decimal places', 'Add them with a loop, without `sum()`'],
    example: py`print(total_cost([2.5, 3.99, 10]))   # 16.49`,
    starter: py`def total_cost(prices):
    return 0


print(total_cost([2.5, 3.99, 10]))`,
    solution: py`def total_cost(prices):
    total = 0
    for price in prices:
        total += price
    return round(total, 2)


print(total_cost([2.5, 3.99, 10]))`,
    tests: [
      test('Adds the prices', py`_eq(total_cost([2.5, 3.99, 10]), 16.49, 'total_cost([2.5, 3.99, 10])')`),
      test('Rounds to cents', py`_eq(total_cost([0.1, 0.2]), 0.3, 'total_cost([0.1, 0.2])')
_eq(total_cost([]), 0, 'total_cost([])')`),
      test('Adds without sum()', py`_not_using('sum')`),
    ],
    hints: ['`0.1 + 0.2` is `0.30000000000000004` in Python, so round at the end: `round(total, 2)`.'],
  }),
  q({
    n: 47, title: 'Double every number', slug: 'double-numbers', topic: 'lists', minutes: 5,
    summary: 'Transform every item of a list.',
    question: 'Write a function that returns a new list with every number doubled.',
    details: ['Write `doubled(numbers)`', 'Return a new list; the original stays unchanged'],
    example: py`print(doubled([1, 2, 3]))   # [2, 4, 6]`,
    starter: py`def doubled(numbers):
    return numbers


print(doubled([1, 2, 3]))`,
    solution: py`def doubled(numbers):
    return [n * 2 for n in numbers]


print(doubled([1, 2, 3]))`,
    tests: [
      test('Doubles each number', py`_eq(doubled([1, 2, 3]), [2, 4, 6], 'doubled([1, 2, 3])')
_eq(doubled([-1.5, 0]), [-3.0, 0], 'doubled([-1.5, 0])')
_eq(doubled([]), [], 'doubled([])')`),
      test('Leaves the original unchanged', py`orig = [1, 2]
doubled(orig)
_eq(orig, [1, 2], 'the original list')`),
    ],
    hints: ['`[n * 2 for n in numbers]` builds the new list.'],
  }),
  q({
    n: 48, title: 'Change the message', slug: 'message-menu', topic: 'programs',
    summary: 'A small command-line menu: read a choice in a loop and react to it.',
    question: 'Write a small command-line program that changes a displayed message when the user selects an option.',
    details: [
      'Write `main()`. It first prints `Message: Hello`',
      'Then it keeps asking `input("Choose 1, 2 or q: ")`:',
      '`1` changes the message to `Good morning` and `2` to `Good night`; after each change it prints `Message: <message>`',
      '`q` prints `Bye!` and ends the program; anything else prints `Unknown option`',
    ],
    input: `1
x
2
q`,
    starter: py`def main():
    message = "Hello"
    print("Message: " + message)
    # Ask for a choice in a loop until the user types q


main()`,
    solution: py`def main():
    message = "Hello"
    print("Message: " + message)
    while True:
        choice = input("Choose 1, 2 or q: ")
        if choice == "1":
            message = "Good morning"
        elif choice == "2":
            message = "Good night"
        elif choice == "q":
            print("Bye!")
            break
        else:
            print("Unknown option")
            continue
        print("Message: " + message)


main()`,
    tests: [
      test('Shows the starting message, then quits on q', py`out = _run_main('q')
assert 'Message: Hello' in out, 'start by printing "Message: Hello". The program printed:\n' + out
assert 'Bye!' in out, 'print "Bye!" when the user types q'`),
      test('Options 1 and 2 change the message', py`out = _run_main('1', '2', 'q')
assert 'Message: Good morning' in out, 'option 1 should print "Message: Good morning". The program printed:\n' + out
assert 'Message: Good night' in out, 'option 2 should print "Message: Good night"'
assert out.index('Good morning') < out.index('Good night'), 'the messages should appear in the order chosen'`),
      test('Unknown options', py`out = _run_main('7', 'q')
assert 'Unknown option' in out, 'print "Unknown option" for anything other than 1, 2 or q'`),
    ],
    hints: ['`while True:` repeats until you `break`.', 'Read the choice inside the loop: `choice = input("Choose 1, 2 or q: ")`.'],
  }),
  q({
    n: 49, title: 'Show what was entered', slug: 'echo-input', topic: 'programs', minutes: 5,
    summary: 'Read a value with input() and print it back.',
    question: 'Write a program that asks the user to enter a value and displays it when they submit the input.',
    details: [
      'Write `main()` that asks `input("Enter a value: ")`',
      'It prints `You entered: <value>`, with spaces at the ends removed',
      'If nothing was entered (or only spaces), it prints `You didn\'t enter anything.`',
    ],
    input: `  Python  `,
    starter: py`def main():
    value = input("Enter a value: ")


main()`,
    solution: py`def main():
    value = input("Enter a value: ").strip()
    if value:
        print("You entered: " + value)
    else:
        print("You didn't enter anything.")


main()`,
    tests: [
      test('Shows the value', py`out = _run_main('hello')
assert 'You entered: hello' in out, 'print "You entered: hello". The program printed:\n' + out`),
      test('Removes spaces at the ends', py`out = _run_main('  Python  ')
assert 'You entered: Python\n' in out, 'print "You entered: Python" without the extra spaces. The program printed:\n' + out`),
      test('Handles an empty answer', py`out = _run_main('   ')
assert "You didn't enter anything." in out, 'an empty answer should print "You didn\'t enter anything.". The program printed:\n' + out`),
    ],
    hints: ['`input(...)` returns the typed text as a string.', 'An empty string counts as False in an `if`.'],
  }),
  q({
    n: 50, title: 'To-do list program', slug: 'todo-program', topic: 'programs', minutes: 15,
    summary: 'A command-line to-do list: a loop, a menu and a list that grows.',
    question: 'Write a command-line to-do program that adds a new item when the user selects the add option.',
    details: [
      'Write `main()` that keeps asking `input("Command (add, list, quit): ")`',
      '`add` asks `input("Task: ")`, adds the task to a list and prints `Added: <task>` (an empty task prints `Task can\'t be empty` instead)',
      '`list` prints each task as `1. <task>`, `2. <task>`, … or `No tasks yet.` when the list is empty',
      '`quit` prints `Bye!` and ends; anything else prints `Unknown command`',
    ],
    input: `list
add
Buy milk
add
Walk the dog
list
quit`,
    starter: py`def main():
    tasks = []
    # Ask for commands in a loop until the user types quit


main()`,
    solution: py`def main():
    tasks = []
    while True:
        command = input("Command (add, list, quit): ").strip().lower()
        if command == "add":
            task = input("Task: ").strip()
            if task:
                tasks.append(task)
                print("Added: " + task)
            else:
                print("Task can't be empty")
        elif command == "list":
            if not tasks:
                print("No tasks yet.")
            for i, task in enumerate(tasks, start=1):
                print(f"{i}. {task}")
        elif command == "quit":
            print("Bye!")
            break
        else:
            print("Unknown command")


main()`,
    tests: [
      test('Adds a task', py`out = _run_main('add', 'Buy milk', 'quit')
assert 'Added: Buy milk' in out, 'print "Added: Buy milk" after adding it. The program printed:\n' + out
assert 'Bye!' in out, 'print "Bye!" on quit'`),
      test('Lists tasks with numbers', py`out = _run_main('add', 'Buy milk', 'add', 'Walk the dog', 'list', 'quit')
assert '1. Buy milk' in out and '2. Walk the dog' in out, 'list should print "1. Buy milk" and "2. Walk the dog". The program printed:\n' + out`),
      test('An empty list and an empty task', py`out = _run_main('list', 'add', '', 'quit')
assert 'No tasks yet.' in out, 'list with no tasks should print "No tasks yet."'
assert "Task can't be empty" in out, 'an empty task should print "Task can\'t be empty"'`),
      test('Unknown commands', py`out = _run_main('dance', 'quit')
assert 'Unknown command' in out, 'print "Unknown command" for anything else'`),
    ],
    hints: ['Keep the tasks in a list created before the loop, so it survives between commands.', '`enumerate(tasks, start=1)` numbers them from 1.'],
  }),
];
