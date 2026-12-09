/** Python Easy level, questions 1–25: functions, numbers, strings and lists. */
import { py, question, test } from './build';
import type { PySpec } from './build';

const q = (s: PySpec) => question('Beginner', s);

export const easyPart1 = [
  q({
    n: 1, title: 'Add two numbers', slug: 'add-two-numbers', topic: 'functions', minutes: 5,
    summary: 'Write your first function: take two numbers and return their sum.',
    question: 'Write a function that returns the sum of two numbers.',
    details: ['Write `add(a, b)` that returns `a + b`', 'It should work for whole numbers, negative numbers and decimals', '**Return** the result; don\'t print it'],
    example: py`print(add(2, 3))     # 5
print(add(-4, 10))   # 6`,
    starter: py`def add(a, b):
    # Return the sum of a and b
    pass


print(add(2, 3))`,
    solution: py`def add(a, b):
    return a + b


print(add(2, 3))`,
    tests: [
      test('add(2, 3) returns 5', py`_eq(add(2, 3), 5, 'add(2, 3)')`),
      test('Works with negative numbers and zero', py`_eq(add(-4, 10), 6, 'add(-4, 10)')
_eq(add(0, 0), 0, 'add(0, 0)')`),
      test('Works with decimals', py`assert abs(add(1.5, 2.25) - 3.75) < 1e-9, 'add(1.5, 2.25) should be 3.75, got ' + repr(add(1.5, 2.25))`),
    ],
    hints: ['`return a + b` sends the result back to whoever called the function.', '`print` only shows a value; the tests need the function to `return` it.'],
  }),
  q({
    n: 2, title: 'Even or odd', slug: 'even-or-odd', topic: 'conditions', minutes: 5,
    summary: 'Use the remainder operator to tell even numbers from odd ones.',
    question: 'Write a function that checks whether a number is even or odd.',
    details: ['Write `even_or_odd(n)` that returns the text `"even"` or `"odd"`', 'Zero is even; negative numbers work too (`-3` is odd)'],
    example: py`print(even_or_odd(4))   # even
print(even_or_odd(7))   # odd`,
    starter: py`def even_or_odd(n):
    # Return "even" or "odd"
    return ""


print(even_or_odd(4))`,
    solution: py`def even_or_odd(n):
    if n % 2 == 0:
        return "even"
    return "odd"


print(even_or_odd(4))`,
    tests: [
      test('Even numbers', py`for n in (4, 0, 100):
    _eq(even_or_odd(n), 'even', 'even_or_odd(' + str(n) + ')')`),
      test('Odd numbers', py`for n in (7, 1, 99):
    _eq(even_or_odd(n), 'odd', 'even_or_odd(' + str(n) + ')')`),
      test('Negative numbers', py`_eq(even_or_odd(-3), 'odd', 'even_or_odd(-3)')
_eq(even_or_odd(-8), 'even', 'even_or_odd(-8)')`),
    ],
    hints: ['`n % 2` is the remainder after dividing by 2: 0 for even numbers, 1 for odd ones.'],
  }),
  q({
    n: 3, title: 'Largest of three', slug: 'largest-of-three', topic: 'conditions',
    summary: 'Compare three numbers with if / elif / else and return the biggest.',
    question: 'Write a function that returns the largest of three numbers.',
    details: ['Write `largest_of_three(a, b, c)`', 'Use comparisons, not `max()`', 'If two numbers tie for largest, return that value'],
    example: py`print(largest_of_three(3, 9, 4))   # 9`,
    starter: py`def largest_of_three(a, b, c):
    # Compare the numbers without using max()
    return a


print(largest_of_three(3, 9, 4))`,
    solution: py`def largest_of_three(a, b, c):
    if a >= b and a >= c:
        return a
    elif b >= c:
        return b
    else:
        return c


print(largest_of_three(3, 9, 4))`,
    tests: [
      test('Finds the largest wherever it is', py`_eq(largest_of_three(9, 3, 4), 9, 'largest_of_three(9, 3, 4)')
_eq(largest_of_three(3, 9, 4), 9, 'largest_of_three(3, 9, 4)')
_eq(largest_of_three(3, 4, 9), 9, 'largest_of_three(3, 4, 9)')`),
      test('Handles ties and negative numbers', py`_eq(largest_of_three(5, 5, 2), 5, 'largest_of_three(5, 5, 2)')
_eq(largest_of_three(-7, -2, -9), -2, 'largest_of_three(-7, -2, -9)')`),
      test('Doesn\'t use max()', py`_not_using('max')`),
    ],
    hints: ['Check whether `a` is at least as big as both others: `a >= b and a >= c`.', 'If it isn\'t, the answer is whichever of `b` and `c` is bigger.'],
  }),
  q({
    n: 4, title: 'Celsius to Fahrenheit', slug: 'celsius-to-fahrenheit', topic: 'numbers', minutes: 5,
    summary: 'Turn a formula into a function.',
    question: 'Write a function that converts a temperature from Celsius to Fahrenheit.',
    details: ['Write `celsius_to_fahrenheit(c)`', 'The formula is **F = C × 9 / 5 + 32**'],
    example: py`print(celsius_to_fahrenheit(100))   # 212.0`,
    starter: py`def celsius_to_fahrenheit(c):
    # F = C * 9 / 5 + 32
    return 0


print(celsius_to_fahrenheit(100))`,
    solution: py`def celsius_to_fahrenheit(c):
    return c * 9 / 5 + 32


print(celsius_to_fahrenheit(100))`,
    tests: [
      test('Boiling and freezing points', py`_eq(celsius_to_fahrenheit(100), 212, 'celsius_to_fahrenheit(100)')
_eq(celsius_to_fahrenheit(0), 32, 'celsius_to_fahrenheit(0)')`),
      test('Below zero and decimals', py`_eq(celsius_to_fahrenheit(-40), -40, 'celsius_to_fahrenheit(-40)')
assert abs(celsius_to_fahrenheit(37.5) - 99.5) < 1e-9, 'celsius_to_fahrenheit(37.5) should be 99.5'`),
    ],
    hints: ['Python follows normal maths order: `c * 9 / 5 + 32` multiplies and divides before adding.'],
  }),
  q({
    n: 5, title: 'Area of a rectangle', slug: 'rectangle-area', topic: 'numbers', minutes: 5,
    summary: 'A function with two parameters and one calculation.',
    question: 'Write a function that calculates the area of a rectangle.',
    details: ['Write `rectangle_area(width, height)` that returns width × height', 'If either side is negative, raise a `ValueError` (a rectangle can\'t have a negative side)'],
    example: py`print(rectangle_area(4, 5))   # 20`,
    starter: py`def rectangle_area(width, height):
    return 0


print(rectangle_area(4, 5))`,
    solution: py`def rectangle_area(width, height):
    if width < 0 or height < 0:
        raise ValueError("Sides can't be negative")
    return width * height


print(rectangle_area(4, 5))`,
    tests: [
      test('Multiplies width by height', py`_eq(rectangle_area(4, 5), 20, 'rectangle_area(4, 5)')
_eq(rectangle_area(2.5, 2), 5.0, 'rectangle_area(2.5, 2)')
_eq(rectangle_area(0, 7), 0, 'rectangle_area(0, 7)')`),
      test('Raises ValueError for a negative side', py`for args in ((-1, 5), (3, -2)):
    try:
        rectangle_area(*args)
    except ValueError:
        continue
    raise AssertionError('rectangle_area' + repr(args) + ' should raise ValueError')`),
    ],
    hints: ['`raise ValueError("message")` stops the function and reports the problem to the caller.'],
  }),
  q({
    n: 6, title: 'Factorial', slug: 'factorial', topic: 'loops',
    summary: 'Multiply 1 × 2 × … × n with a loop.',
    question: 'Write a function that returns the factorial of a non-negative integer.',
    details: ['Write `factorial(n)`: the product 1 × 2 × 3 × … × n', '`factorial(0)` is 1', 'Raise a `ValueError` for a negative number', 'Write the loop yourself (no `math.factorial`)'],
    example: py`print(factorial(5))   # 120`,
    starter: py`def factorial(n):
    result = 1
    # Multiply result by every number from 1 to n
    return result


print(factorial(5))`,
    solution: py`def factorial(n):
    if n < 0:
        raise ValueError("n must not be negative")
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result


print(factorial(5))`,
    tests: [
      test('Small numbers', py`for n, want in ((0, 1), (1, 1), (5, 120), (6, 720)):
    _eq(factorial(n), want, 'factorial(' + str(n) + ')')`),
      test('A bigger number', py`_eq(factorial(20), 2432902008176640000, 'factorial(20)')`),
      test('Raises ValueError for a negative number', py`try:
    factorial(-1)
except ValueError:
    pass
else:
    raise AssertionError('factorial(-1) should raise ValueError')`),
      test('Doesn\'t use math.factorial', py`assert 'math.factorial' not in _source() and 'from math import' not in _source(), 'Write the loop yourself instead of math.factorial'`),
    ],
    hints: ['`range(2, n + 1)` gives 2, 3, …, n.', 'Start with `result = 1` and multiply: `result *= i`.'],
  }),
  q({
    n: 7, title: 'Fibonacci numbers', slug: 'fibonacci', topic: 'loops',
    summary: 'Build a list where each number is the sum of the two before it.',
    question: 'Write a function that returns the first n numbers in the Fibonacci sequence.',
    details: ['Write `fibonacci(n)` that returns a **list**', 'The sequence starts 0, 1, and each next number is the sum of the previous two: 0, 1, 1, 2, 3, 5, 8, …', '`fibonacci(0)` is `[]` and `fibonacci(1)` is `[0]`'],
    example: py`print(fibonacci(7))   # [0, 1, 1, 2, 3, 5, 8]`,
    starter: py`def fibonacci(n):
    numbers = []
    return numbers


print(fibonacci(7))`,
    solution: py`def fibonacci(n):
    numbers = []
    a, b = 0, 1
    for _ in range(n):
        numbers.append(a)
        a, b = b, a + b
    return numbers


print(fibonacci(7))`,
    tests: [
      test('fibonacci(7)', py`_eq(fibonacci(7), [0, 1, 1, 2, 3, 5, 8], 'fibonacci(7)')`),
      test('Short lists', py`_eq(fibonacci(0), [], 'fibonacci(0)')
_eq(fibonacci(1), [0], 'fibonacci(1)')
_eq(fibonacci(2), [0, 1], 'fibonacci(2)')`),
      test('A longer list', py`r = fibonacci(15)
_eq(len(r), 15, 'len(fibonacci(15))')
_eq(r[-1], 377, 'the 15th number')`),
    ],
    hints: ['Keep the last two numbers in two variables, `a` and `b`.', '`a, b = b, a + b` moves both forward in one step.'],
  }),
  q({
    n: 8, title: 'Is it prime?', slug: 'is-prime', topic: 'loops',
    summary: 'Check for divisors with a loop and stop early when you find one.',
    question: 'Write a function that checks whether a number is prime.',
    details: ['Write `is_prime(n)` that returns `True` or `False`', 'A prime is a whole number above 1 whose only divisors are 1 and itself', '0, 1 and negative numbers are not prime'],
    example: py`print(is_prime(7))    # True
print(is_prime(12))   # False`,
    starter: py`def is_prime(n):
    return False


print(is_prime(7))`,
    solution: py`def is_prime(n):
    if n < 2:
        return False
    i = 2
    while i * i <= n:
        if n % i == 0:
            return False
        i += 1
    return True


print(is_prime(7))`,
    tests: [
      test('Primes', py`for n in (2, 3, 5, 7, 13, 97):
    _eq(is_prime(n), True, 'is_prime(' + str(n) + ')')`),
      test('Not primes', py`for n in (4, 9, 12, 15, 100, 49):
    _eq(is_prime(n), False, 'is_prime(' + str(n) + ')')`),
      test('0, 1 and negative numbers', py`for n in (0, 1, -7):
    _eq(is_prime(n), False, 'is_prime(' + str(n) + ')')`),
      test('Fast enough for a big prime', py`_eq(is_prime(1000003), True, 'is_prime(1000003)')`),
    ],
    hints: ['Try dividing by 2, 3, 4, …: if `n % i == 0`, `n` isn\'t prime.', 'You only need to try divisors up to the square root of `n` (`i * i <= n`).'],
  }),
  q({
    n: 9, title: 'Reverse a string', slug: 'reverse-string', topic: 'strings',
    summary: 'Build a string backwards, one character at a time.',
    question: 'Write a function that reverses a string without using reversed().',
    details: ['Write `reverse_string(text)`', 'Build the result yourself with a loop: no `reversed()` and no `[::-1]` slice'],
    example: py`print(reverse_string("hello"))   # olleh`,
    starter: py`def reverse_string(text):
    result = ""
    return result


print(reverse_string("hello"))`,
    solution: py`def reverse_string(text):
    result = ""
    for ch in text:
        result = ch + result
    return result


print(reverse_string("hello"))`,
    tests: [
      test('Reverses words', py`_eq(reverse_string('hello'), 'olleh', 'reverse_string("hello")')
_eq(reverse_string('Python 3'), '3 nohtyP', 'reverse_string("Python 3")')`),
      test('Empty and single-character strings', py`_eq(reverse_string(''), '', 'reverse_string("")')
_eq(reverse_string('a'), 'a', 'reverse_string("a")')`),
      test('Builds it without reversed() or [::-1]', py`_not_using('reversed')
for n in _ast.walk(_ast.parse(_source())):
    if isinstance(n, _ast.Slice) and n.step is not None:
        raise AssertionError('Build the string with a loop instead of a [::-1] slice')`),
    ],
    hints: ['Loop over the characters and put each one in **front** of what you have so far: `result = ch + result`.'],
  }),
  q({
    n: 10, title: 'Count the characters', slug: 'count-characters', topic: 'strings', minutes: 5,
    summary: 'Count with a loop instead of len().',
    question: 'Write a function that counts the characters in a string.',
    details: ['Write `count_characters(text)` that returns how many characters `text` has', 'Spaces and punctuation count too', 'Count them with a loop, without `len()`'],
    example: py`print(count_characters("hi there"))   # 8`,
    starter: py`def count_characters(text):
    count = 0
    return count


print(count_characters("hi there"))`,
    solution: py`def count_characters(text):
    count = 0
    for _ in text:
        count += 1
    return count


print(count_characters("hi there"))`,
    tests: [
      test('Counts every character', py`_eq(count_characters('hi there'), 8, 'count_characters("hi there")')
_eq(count_characters('a, b!'), 5, 'count_characters("a, b!")')`),
      test('Empty string', py`_eq(count_characters(''), 0, 'count_characters("")')`),
      test('Counts without len()', py`_not_using('len')`),
    ],
    hints: ['`for _ in text:` runs once per character; add 1 each time.'],
  }),
  q({
    n: 11, title: 'Count the vowels', slug: 'count-vowels', topic: 'strings',
    summary: 'Loop over a string and count the letters that match.',
    question: 'Write a function that counts the vowels in a string.',
    details: ['Write `count_vowels(text)`', 'The vowels are a, e, i, o and u, in upper or lower case'],
    example: py`print(count_vowels("Programming is fun"))   # 5`,
    starter: py`def count_vowels(text):
    return 0


print(count_vowels("Programming is fun"))`,
    solution: py`def count_vowels(text):
    count = 0
    for ch in text.lower():
        if ch in "aeiou":
            count += 1
    return count


print(count_vowels("Programming is fun"))`,
    tests: [
      test('Counts vowels', py`_eq(count_vowels('Programming is fun'), 5, 'count_vowels("Programming is fun")')`),
      test('Upper-case vowels count too', py`_eq(count_vowels('AEIOU aeiou'), 10, 'count_vowels("AEIOU aeiou")')`),
      test('No vowels', py`_eq(count_vowels('rhythm'), 0, 'count_vowels("rhythm")')
_eq(count_vowels(''), 0, 'count_vowels("")')`),
    ],
    hints: ['`ch in "aeiou"` is True when `ch` is one of those letters.', 'Use `text.lower()` so capital vowels match too.'],
  }),
  q({
    n: 12, title: 'Palindrome check', slug: 'palindrome', topic: 'strings',
    summary: 'Compare characters from both ends of a string.',
    question: 'Write a function that checks whether a string is a palindrome.',
    details: ['Write `is_palindrome(text)` that returns `True` or `False`', 'A palindrome reads the same forwards and backwards', 'Ignore upper/lower case and spaces: `"Never odd or even"` is a palindrome'],
    example: py`print(is_palindrome("racecar"))   # True
print(is_palindrome("python"))    # False`,
    starter: py`def is_palindrome(text):
    return False


print(is_palindrome("racecar"))`,
    solution: py`def is_palindrome(text):
    letters = text.lower().replace(" ", "")
    left, right = 0, len(letters) - 1
    while left < right:
        if letters[left] != letters[right]:
            return False
        left += 1
        right -= 1
    return True


print(is_palindrome("racecar"))`,
    tests: [
      test('Palindromes', py`for t in ('racecar', 'level', 'a', ''):
    _eq(is_palindrome(t), True, 'is_palindrome(' + repr(t) + ')')`),
      test('Not palindromes', py`for t in ('python', 'ab'):
    _eq(is_palindrome(t), False, 'is_palindrome(' + repr(t) + ')')`),
      test('Ignores case and spaces', py`_eq(is_palindrome('Never odd or even'), True, 'is_palindrome("Never odd or even")')
_eq(is_palindrome('Taco cat'), True, 'is_palindrome("Taco cat")')`),
    ],
    hints: ['First clean the text: `text.lower().replace(" ", "")`.', 'Compare the first and last characters, then move both ends inwards.'],
  }),
  q({
    n: 13, title: 'Capitalize the first letter', slug: 'capitalize-first', topic: 'strings', minutes: 5,
    summary: 'Change one character and keep the rest as it is.',
    question: 'Write a function that capitalizes the first letter of a string.',
    details: ['Write `capitalize_first(text)`', 'Only the first character changes: `"hello World"` → `"Hello World"` (the rest stays exactly as it was)', 'An empty string returns `""`'],
    example: py`print(capitalize_first("python rocks"))   # Python rocks`,
    starter: py`def capitalize_first(text):
    return text


print(capitalize_first("python rocks"))`,
    solution: py`def capitalize_first(text):
    if text == "":
        return ""
    return text[0].upper() + text[1:]


print(capitalize_first("python rocks"))`,
    tests: [
      test('Capitalizes the first letter', py`_eq(capitalize_first('python rocks'), 'Python rocks', 'capitalize_first("python rocks")')`),
      test('Leaves the rest unchanged', py`_eq(capitalize_first('hello World'), 'Hello World', 'capitalize_first("hello World")')
_eq(capitalize_first('iPhone'), 'IPhone', 'capitalize_first("iPhone")')`),
      test('Empty string and non-letters', py`_eq(capitalize_first(''), '', 'capitalize_first("")')
_eq(capitalize_first('42 apples'), '42 apples', 'capitalize_first("42 apples")')`),
    ],
    hints: ['`text[0]` is the first character and `text[1:]` is everything after it.', '`.capitalize()` lowers the rest of the string, so it doesn\'t fit here.'],
  }),
  q({
    n: 14, title: 'Title case', slug: 'title-case', topic: 'strings',
    summary: 'Split a sentence into words, change each word, and put them back together.',
    question: 'Write a function that converts a sentence to title case.',
    details: ['Write `title_case(sentence)`', 'Each word starts with a capital letter and the rest of the word is lower case', 'Words are separated by single spaces', 'Do it yourself, without `.title()`'],
    example: py`print(title_case("the qUICK brown fox"))   # The Quick Brown Fox`,
    starter: py`def title_case(sentence):
    return sentence


print(title_case("the qUICK brown fox"))`,
    solution: py`def title_case(sentence):
    words = []
    for word in sentence.split(" "):
        if word:
            word = word[0].upper() + word[1:].lower()
        words.append(word)
    return " ".join(words)


print(title_case("the qUICK brown fox"))`,
    tests: [
      test('Capitalizes every word', py`_eq(title_case('the qUICK brown fox'), 'The Quick Brown Fox', 'title_case("the qUICK brown fox")')`),
      test('One word and an empty string', py`_eq(title_case('PYTHON'), 'Python', 'title_case("PYTHON")')
_eq(title_case(''), '', 'title_case("")')`),
      test('Doesn\'t use .title()', py`_not_using('title')`),
    ],
    hints: ['`sentence.split(" ")` gives a list of words; `" ".join(words)` puts them back together.', 'For each word: `word[0].upper() + word[1:].lower()`.'],
  }),
  q({
    n: 15, title: 'Trim spaces', slug: 'trim-spaces', topic: 'strings',
    summary: 'Find where the real text starts and ends, then slice.',
    question: 'Write a function that removes spaces from the beginning and end of a string without using strip().',
    details: ['Write `trim(text)`', 'Remove spaces, tabs (`\\t`) and newlines (`\\n`) at both ends; keep the ones in the middle', 'No `strip()`, `lstrip()` or `rstrip()`'],
    example: py`print("[" + trim("   hello world  ") + "]")   # [hello world]`,
    starter: py`def trim(text):
    return text


print("[" + trim("   hello world  ") + "]")`,
    solution: py`def trim(text):
    blank = " \t\n"
    start = 0
    end = len(text)
    while start < end and text[start] in blank:
        start += 1
    while end > start and text[end - 1] in blank:
        end -= 1
    return text[start:end]


print("[" + trim("   hello world  ") + "]")`,
    tests: [
      test('Removes spaces at both ends', py`_eq(trim('   hello world  '), 'hello world', 'trim("   hello world  ")')`),
      test('Tabs and newlines too', py`_eq(trim('\t\n  hi \n'), 'hi', 'trim("\\t\\n  hi \\n")')`),
      test('Nothing to remove, or nothing but spaces', py`_eq(trim('ok'), 'ok', 'trim("ok")')
_eq(trim('    '), '', 'trim("    ")')
_eq(trim(''), '', 'trim("")')`),
      test('Doesn\'t use strip()', py`_not_using('strip', 'lstrip', 'rstrip')`),
    ],
    hints: ['Move a `start` index forward while it points at a space, and an `end` index backward the same way.', 'Then return the slice `text[start:end]`.'],
  }),
  q({
    n: 16, title: 'Largest number in a list', slug: 'largest-in-list', topic: 'lists',
    summary: 'Keep track of the biggest value seen so far.',
    question: 'Write a function that finds the largest number in a list without using max().',
    details: ['Write `largest(numbers)`', 'Return `None` for an empty list', 'No `max()` or sorting'],
    example: py`print(largest([3, 17, 8]))   # 17`,
    starter: py`def largest(numbers):
    return None


print(largest([3, 17, 8]))`,
    solution: py`def largest(numbers):
    if not numbers:
        return None
    biggest = numbers[0]
    for n in numbers[1:]:
        if n > biggest:
            biggest = n
    return biggest


print(largest([3, 17, 8]))`,
    tests: [
      test('Finds the largest number', py`_eq(largest([3, 17, 8]), 17, 'largest([3, 17, 8])')
_eq(largest([42]), 42, 'largest([42])')`),
      test('All negative numbers', py`_eq(largest([-5, -2, -9]), -2, 'largest([-5, -2, -9])')`),
      test('Empty list returns None', py`_eq(largest([]), None, 'largest([])')`),
      test('Doesn\'t use max() or sorting', py`_not_using('max', 'sorted', 'sort')`),
    ],
    hints: ['Start with the first number as the biggest so far (not 0: the numbers might all be negative).', 'Loop over the rest and replace it whenever you find a bigger one.'],
  }),
  q({
    n: 17, title: 'Smallest number in a list', slug: 'smallest-in-list', topic: 'lists', minutes: 5,
    summary: 'The same idea as the largest, the other way round.',
    question: 'Write a function that finds the smallest number in a list without using min().',
    details: ['Write `smallest(numbers)`', 'Return `None` for an empty list', 'No `min()` or sorting'],
    example: py`print(smallest([3, 17, 8]))   # 3`,
    starter: py`def smallest(numbers):
    return None


print(smallest([3, 17, 8]))`,
    solution: py`def smallest(numbers):
    if not numbers:
        return None
    lowest = numbers[0]
    for n in numbers:
        if n < lowest:
            lowest = n
    return lowest


print(smallest([3, 17, 8]))`,
    tests: [
      test('Finds the smallest number', py`_eq(smallest([3, 17, 8]), 3, 'smallest([3, 17, 8])')
_eq(smallest([8, 17, 3]), 3, 'smallest([8, 17, 3])')`),
      test('Positive and negative numbers', py`_eq(smallest([4, -1, 0]), -1, 'smallest([4, -1, 0])')
_eq(smallest([2.5, 1.5]), 1.5, 'smallest([2.5, 1.5])')`),
      test('Empty list returns None', py`_eq(smallest([]), None, 'smallest([])')`),
      test('Doesn\'t use min() or sorting', py`_not_using('min', 'sorted', 'sort')`),
    ],
    hints: ['Start with `numbers[0]` and keep the lower value each time you compare.'],
  }),
  q({
    n: 18, title: 'Sum of a list', slug: 'sum-of-list', topic: 'lists', minutes: 5,
    summary: 'Add numbers up with a running total.',
    question: 'Write a function that calculates the sum of the numbers in a list without using sum().',
    details: ['Write `total(numbers)`', 'An empty list totals 0', 'No `sum()`'],
    example: py`print(total([4, 5, 6]))   # 15`,
    starter: py`def total(numbers):
    return 0


print(total([4, 5, 6]))`,
    solution: py`def total(numbers):
    running = 0
    for n in numbers:
        running += n
    return running


print(total([4, 5, 6]))`,
    tests: [
      test('Adds the numbers', py`_eq(total([4, 5, 6]), 15, 'total([4, 5, 6])')
_eq(total([10, -3]), 7, 'total([10, -3])')`),
      test('Empty list', py`_eq(total([]), 0, 'total([])')`),
      test('Doesn\'t use sum()', py`_not_using('sum')`),
    ],
    hints: ['Start a variable at 0 and add each number to it.'],
  }),
  q({
    n: 19, title: 'Count a value', slug: 'count-value', topic: 'lists', minutes: 5,
    summary: 'Count how often something appears in a list.',
    question: 'Write a function that counts how many times a given value appears in a list.',
    details: ['Write `count_value(items, value)`', 'No `.count()`'],
    example: py`print(count_value(["a", "b", "a", "c", "a"], "a"))   # 3`,
    starter: py`def count_value(items, value):
    return 0


print(count_value(["a", "b", "a", "c", "a"], "a"))`,
    solution: py`def count_value(items, value):
    count = 0
    for item in items:
        if item == value:
            count += 1
    return count


print(count_value(["a", "b", "a", "c", "a"], "a"))`,
    tests: [
      test('Counts matches', py`_eq(count_value(['a', 'b', 'a', 'c', 'a'], 'a'), 3, 'count_value([...], "a")')
_eq(count_value([1, 2, 2, 3], 2), 2, 'count_value([1, 2, 2, 3], 2)')`),
      test('No matches', py`_eq(count_value([1, 2, 3], 9), 0, 'count_value([1, 2, 3], 9)')
_eq(count_value([], 'x'), 0, 'count_value([], "x")')`),
      test('Doesn\'t use .count()', py`_not_using('count')`),
    ],
    hints: ['Compare each item with `value` and add 1 when they\'re equal.'],
  }),
  q({
    n: 20, title: 'Only the even numbers', slug: 'only-evens', topic: 'lists', minutes: 5,
    summary: 'Build a new list from the items that pass a test.',
    question: 'Write a function that returns a new list containing only the even numbers.',
    details: ['Write `only_evens(numbers)`', 'Keep the original order', 'Return a **new** list; don\'t change the one you were given'],
    example: py`print(only_evens([1, 2, 3, 4, 6]))   # [2, 4, 6]`,
    starter: py`def only_evens(numbers):
    return numbers


print(only_evens([1, 2, 3, 4, 6]))`,
    solution: py`def only_evens(numbers):
    evens = []
    for n in numbers:
        if n % 2 == 0:
            evens.append(n)
    return evens


print(only_evens([1, 2, 3, 4, 6]))`,
    tests: [
      test('Keeps the even numbers in order', py`_eq(only_evens([1, 2, 3, 4, 6]), [2, 4, 6], 'only_evens([1, 2, 3, 4, 6])')
_eq(only_evens([0, -2, 5]), [0, -2], 'only_evens([0, -2, 5])')`),
      test('No even numbers', py`_eq(only_evens([1, 3]), [], 'only_evens([1, 3])')`),
      test('Leaves the original list unchanged', py`orig = [1, 2, 3]
only_evens(orig)
_eq(orig, [1, 2, 3], 'the original list')`),
    ],
    hints: ['Start with an empty list and `.append()` each even number.', 'A list comprehension also works: `[n for n in numbers if n % 2 == 0]`.'],
  }),
  q({
    n: 21, title: 'Only the positive numbers', slug: 'only-positives', topic: 'lists', minutes: 5,
    summary: 'Filter a list with a list comprehension.',
    question: 'Write a function that returns a new list containing only the positive numbers.',
    details: ['Write `only_positives(numbers)`', 'Positive means above zero: 0 is left out', 'Return a new list in the original order'],
    example: py`print(only_positives([-2, 5, 0, 3]))   # [5, 3]`,
    starter: py`def only_positives(numbers):
    return []


print(only_positives([-2, 5, 0, 3]))`,
    solution: py`def only_positives(numbers):
    return [n for n in numbers if n > 0]


print(only_positives([-2, 5, 0, 3]))`,
    tests: [
      test('Keeps positive numbers', py`_eq(only_positives([-2, 5, 0, 3]), [5, 3], 'only_positives([-2, 5, 0, 3])')
_eq(only_positives([0.5, -0.5]), [0.5], 'only_positives([0.5, -0.5])')`),
      test('Zero is not positive', py`_eq(only_positives([0, 0]), [], 'only_positives([0, 0])')`),
      test('Leaves the original list unchanged', py`orig = [-1, 1]
only_positives(orig)
_eq(orig, [-1, 1], 'the original list')`),
    ],
    hints: ['`[n for n in numbers if n > 0]` builds the list in one line.'],
  }),
  q({
    n: 22, title: 'Copy a list', slug: 'copy-list', topic: 'lists', minutes: 5,
    summary: 'See why `b = a` doesn\'t copy a list, and make a real copy.',
    question: 'Write a function that copies a list without modifying the original.',
    details: ['Write `copy_list(items)` that returns a new list with the same items', 'Changing the copy must not change the original'],
    example: py`original = [1, 2, 3]
copy = copy_list(original)
copy.append(4)
print(original)   # [1, 2, 3]`,
    starter: py`def copy_list(items):
    return items  # this is the same list, not a copy


original = [1, 2, 3]
copy = copy_list(original)
copy.append(4)
print(original)`,
    solution: py`def copy_list(items):
    result = []
    for item in items:
        result.append(item)
    return result


original = [1, 2, 3]
copy = copy_list(original)
copy.append(4)
print(original)`,
    tests: [
      test('Has the same items', py`_eq(copy_list([1, 2, 3]), [1, 2, 3], 'copy_list([1, 2, 3])')
_eq(copy_list([]), [], 'copy_list([])')`),
      test('Is a new list', py`orig = ['a', 'b']
c = copy_list(orig)
assert c is not orig, 'copy_list returned the same list, not a copy'
c.append('c')
_eq(orig, ['a', 'b'], 'the original after changing the copy')`),
    ],
    hints: ['`b = a` gives the same list a second name; it doesn\'t copy it.', 'Build a new list with a loop, or use `items[:]` or `list(items)`.'],
  }),
  q({
    n: 23, title: 'Words into a sentence', slug: 'words-to-sentence', topic: 'strings', minutes: 5,
    summary: 'Glue strings together with spaces between them.',
    question: 'Write a function that combines a list of strings into one sentence without using join().',
    details: ['Write `make_sentence(words)`', 'Put one space between words, with no space at the start or end', 'An empty list returns `""`', 'No `join()`'],
    example: py`print(make_sentence(["Python", "is", "fun"]))   # Python is fun`,
    starter: py`def make_sentence(words):
    return ""


print(make_sentence(["Python", "is", "fun"]))`,
    solution: py`def make_sentence(words):
    sentence = ""
    for i, word in enumerate(words):
        if i > 0:
            sentence += " "
        sentence += word
    return sentence


print(make_sentence(["Python", "is", "fun"]))`,
    tests: [
      test('Joins words with spaces', py`_eq(make_sentence(['Python', 'is', 'fun']), 'Python is fun', 'make_sentence(["Python", "is", "fun"])')`),
      test('One word and no words', py`_eq(make_sentence(['Hi']), 'Hi', 'make_sentence(["Hi"])')
_eq(make_sentence([]), '', 'make_sentence([])')`),
      test('Doesn\'t use join()', py`_not_using('join')`),
    ],
    hints: ['Add a space **before** every word except the first.', '`enumerate(words)` gives you each word with its position.'],
  }),
  q({
    n: 24, title: 'Find the index', slug: 'find-index', topic: 'lists', minutes: 5,
    summary: 'Walk through a list with positions and stop at the first match.',
    question: 'Write a function that finds the index of a target value without using index().',
    details: ['Write `find_index(items, target)` that returns the position of the first match', 'Return `-1` if the target isn\'t in the list', 'No `.index()`'],
    example: py`print(find_index(["red", "green", "blue"], "blue"))   # 2`,
    starter: py`def find_index(items, target):
    return -1


print(find_index(["red", "green", "blue"], "blue"))`,
    solution: py`def find_index(items, target):
    for i, item in enumerate(items):
        if item == target:
            return i
    return -1


print(find_index(["red", "green", "blue"], "blue"))`,
    tests: [
      test('Finds the position', py`_eq(find_index(['red', 'green', 'blue'], 'blue'), 2, 'find_index([...], "blue")')
_eq(find_index([5, 6], 5), 0, 'find_index([5, 6], 5)')`),
      test('Returns the first match', py`_eq(find_index([1, 2, 1], 1), 0, 'find_index([1, 2, 1], 1)')`),
      test('Returns -1 when missing', py`_eq(find_index([1, 2], 9), -1, 'find_index([1, 2], 9)')
_eq(find_index([], 'x'), -1, 'find_index([], "x")')`),
      test('Doesn\'t use .index()', py`_not_using('index')`),
    ],
    hints: ['`for i, item in enumerate(items):` gives you each position and item.', 'Return as soon as you find it; after the loop, return -1.'],
  }),
  q({
    n: 25, title: 'Does the list contain it?', slug: 'list-contains', topic: 'lists', minutes: 5,
    summary: 'Write by hand what Python\'s `in` does for you.',
    question: 'Write a function that checks whether a list contains a given value without using in.',
    details: ['Write `contains(items, value)` that returns `True` or `False`', 'Don\'t use the `in` / `not in` operators to test membership (a `for … in` loop is fine)'],
    example: py`print(contains([3, 6, 9], 6))   # True`,
    starter: py`def contains(items, value):
    return False


print(contains([3, 6, 9], 6))`,
    solution: py`def contains(items, value):
    for item in items:
        if item == value:
            return True
    return False


print(contains([3, 6, 9], 6))`,
    tests: [
      test('Finds a value', py`_eq(contains([3, 6, 9], 6), True, 'contains([3, 6, 9], 6)')
_eq(contains(['a'], 'a'), True, 'contains(["a"], "a")')`),
      test('Missing values', py`_eq(contains([3, 6, 9], 7), False, 'contains([3, 6, 9], 7)')
_eq(contains([], 1), False, 'contains([], 1)')`),
      test('Doesn\'t use the in operator', py`for n in _ast.walk(_ast.parse(_source())):
    if isinstance(n, _ast.Compare) and any(isinstance(op, (_ast.In, _ast.NotIn)) for op in n.ops):
        raise AssertionError('Compare the items one by one instead of using "in"')`),
    ],
    hints: ['Loop over the items and compare each one with `==`.', 'Return `True` as soon as one matches, and `False` after the loop.'],
  }),
];
