/** JavaScript Easy level, questions 1–25: functions, numbers, loops, strings and arrays. */
import { js, question, test } from './build';
import type { JsSpec } from './build';

const q = (s: JsSpec) => question('Beginner', s);

export const easyPart1 = [
  q({
    n: 1, title: 'Add two numbers', slug: 'add-two-numbers', topic: 'functions', minutes: 5,
    summary: 'Write your first function: take two numbers and return their sum.',
    question: 'Write a function that returns the sum of two numbers.',
    details: ['Write `add(a, b)` that returns `a + b`', 'It should work for whole numbers, negative numbers and decimals', '**Return** the result; don\'t just `console.log` it'],
    example: js`console.log(add(2, 3));    // 5
console.log(add(-4, 10));  // 6`,
    starter: js`function add(a, b) {
  // Return the sum of a and b
}

console.log(add(2, 3));`,
    solution: js`function add(a, b) {
  return a + b;
}

console.log(add(2, 3));`,
    tests: [
      test('add(2, 3) returns 5', js`_fn(typeof add, 'add');
_eq(add(2, 3), 5, 'add(2, 3)');`),
      test('Works with negative numbers and zero', js`_eq(add(-4, 10), 6, 'add(-4, 10)');
_eq(add(0, 0), 0, 'add(0, 0)');`),
      test('Works with decimals', js`assert(Math.abs(add(1.5, 2.25) - 3.75) < 1e-9, 'add(1.5, 2.25) should be 3.75, got ' + add(1.5, 2.25));`),
    ],
    hints: ['`return a + b;` sends the result back to whoever called the function.', '`console.log` only shows a value; the tests need the function to `return` it.'],
  }),
  q({
    n: 2, title: 'Even or odd', slug: 'even-or-odd', topic: 'conditions', minutes: 5,
    summary: 'Use the remainder operator to tell even numbers from odd ones.',
    question: 'Write a function that checks whether a number is even or odd.',
    details: ['Write `evenOrOdd(n)` that returns the text `"even"` or `"odd"`', 'Zero is even; negative numbers work too (`-3` is odd)'],
    example: js`console.log(evenOrOdd(4));  // "even"
console.log(evenOrOdd(7));  // "odd"`,
    starter: js`function evenOrOdd(n) {
  // Return "even" or "odd"
  return '';
}

console.log(evenOrOdd(4));`,
    solution: js`function evenOrOdd(n) {
  if (n % 2 === 0) {
    return 'even';
  }
  return 'odd';
}

console.log(evenOrOdd(4));`,
    tests: [
      test('Even numbers', js`_fn(typeof evenOrOdd, 'evenOrOdd');
for (const n of [4, 0, 100]) _eq(evenOrOdd(n), 'even', 'evenOrOdd(' + n + ')');`),
      test('Odd numbers', js`for (const n of [7, 1, 99]) _eq(evenOrOdd(n), 'odd', 'evenOrOdd(' + n + ')');`),
      test('Negative numbers', js`_eq(evenOrOdd(-3), 'odd', 'evenOrOdd(-3)');
_eq(evenOrOdd(-8), 'even', 'evenOrOdd(-8)');`),
    ],
    hints: ['`n % 2` is the remainder after dividing by 2: 0 for even numbers.', 'For negative odd numbers, `-3 % 2` is `-1`, not `1`, so test `=== 0` rather than `=== 1`.'],
  }),
  q({
    n: 3, title: 'Largest of three', slug: 'largest-of-three', topic: 'conditions',
    summary: 'Compare three numbers with if / else and return the biggest.',
    question: 'Write a function that returns the largest of three numbers.',
    details: ['Write `largestOfThree(a, b, c)`', 'Use comparisons, not `Math.max()`', 'If two numbers tie for largest, return that value'],
    example: js`console.log(largestOfThree(3, 9, 4));  // 9`,
    starter: js`function largestOfThree(a, b, c) {
  // Compare the numbers without Math.max()
  return a;
}

console.log(largestOfThree(3, 9, 4));`,
    solution: js`function largestOfThree(a, b, c) {
  if (a >= b && a >= c) {
    return a;
  } else if (b >= c) {
    return b;
  }
  return c;
}

console.log(largestOfThree(3, 9, 4));`,
    tests: [
      test('Finds the largest wherever it is', js`_fn(typeof largestOfThree, 'largestOfThree');
_forbid(['max', 'sort'], () => {
  _eq(largestOfThree(9, 3, 4), 9, 'largestOfThree(9, 3, 4)');
  _eq(largestOfThree(3, 9, 4), 9, 'largestOfThree(3, 9, 4)');
  _eq(largestOfThree(3, 4, 9), 9, 'largestOfThree(3, 4, 9)');
});`),
      test('Ties and negative numbers', js`_forbid(['max', 'sort'], () => {
  _eq(largestOfThree(5, 5, 2), 5, 'largestOfThree(5, 5, 2)');
  _eq(largestOfThree(-7, -2, -9), -2, 'largestOfThree(-7, -2, -9)');
});`),
    ],
    hints: ['`a` is the largest if it is at least as big as both others: `a >= b && a >= c`.', 'If it isn\'t, the answer is whichever of `b` and `c` is bigger.'],
  }),
  q({
    n: 4, title: 'Celsius to Fahrenheit', slug: 'celsius-to-fahrenheit', topic: 'numbers', minutes: 5,
    summary: 'Turn a formula into a function.',
    question: 'Write a function that converts a temperature from Celsius to Fahrenheit.',
    details: ['Write `celsiusToFahrenheit(c)`', 'The formula is **F = C × 9 / 5 + 32**'],
    example: js`console.log(celsiusToFahrenheit(100));  // 212`,
    starter: js`function celsiusToFahrenheit(c) {
  // Use F = C × 9 / 5 + 32
}

console.log(celsiusToFahrenheit(100));`,
    solution: js`function celsiusToFahrenheit(c) {
  return c * 9 / 5 + 32;
}

console.log(celsiusToFahrenheit(100));`,
    tests: [
      test('Freezing and boiling points', js`_fn(typeof celsiusToFahrenheit, 'celsiusToFahrenheit');
_eq(celsiusToFahrenheit(0), 32, 'celsiusToFahrenheit(0)');
_eq(celsiusToFahrenheit(100), 212, 'celsiusToFahrenheit(100)');`),
      test('Negative and decimal temperatures', js`_eq(celsiusToFahrenheit(-40), -40, 'celsiusToFahrenheit(-40)');
assert(Math.abs(celsiusToFahrenheit(36.6) - 97.88) < 1e-9, 'celsiusToFahrenheit(36.6) should be about 97.88, got ' + celsiusToFahrenheit(36.6));`),
    ],
    hints: ['Multiplication and division happen before addition, so `c * 9 / 5 + 32` needs no brackets.'],
  }),
  q({
    n: 5, title: 'Area of a rectangle', slug: 'rectangle-area', topic: 'numbers', minutes: 5,
    summary: 'Multiply two sides, and reject impossible input with an error.',
    question: 'Write a function that calculates the area of a rectangle.',
    details: ['Write `rectangleArea(width, height)` that returns width × height', 'If either side is negative, `throw` an error (a rectangle can\'t have a negative side)'],
    example: js`console.log(rectangleArea(3, 4));  // 12
rectangleArea(-1, 4);               // throws an Error`,
    starter: js`function rectangleArea(width, height) {
  // Return width × height; throw an error for a negative side
}

console.log(rectangleArea(3, 4));`,
    solution: js`function rectangleArea(width, height) {
  if (width < 0 || height < 0) {
    throw new Error('Sides cannot be negative');
  }
  return width * height;
}

console.log(rectangleArea(3, 4));`,
    tests: [
      test('Multiplies width by height', js`_fn(typeof rectangleArea, 'rectangleArea');
_eq(rectangleArea(3, 4), 12, 'rectangleArea(3, 4)');
_eq(rectangleArea(2.5, 2), 5, 'rectangleArea(2.5, 2)');
_eq(rectangleArea(0, 7), 0, 'rectangleArea(0, 7)');`),
      test('A negative side throws an error', js`_throws(() => rectangleArea(-1, 4), 'rectangleArea(-1, 4)');
_throws(() => rectangleArea(3, -2), 'rectangleArea(3, -2)');`),
    ],
    hints: ['`throw new Error(\'message\')` stops the function and reports the problem to the caller.', 'Check the input first, then do the calculation.'],
  }),
  q({
    n: 6, title: 'Factorial', slug: 'factorial', topic: 'loops',
    summary: 'Multiply 1 × 2 × … × n with a loop.',
    question: 'Write a function that returns the factorial of a non-negative integer.',
    details: ['Write `factorial(n)`: the product 1 × 2 × 3 × … × n', '`factorial(0)` is 1', 'Throw an error for a negative number'],
    example: js`console.log(factorial(5));  // 120`,
    starter: js`function factorial(n) {
  // Multiply 1 × 2 × … × n
}

console.log(factorial(5));`,
    solution: js`function factorial(n) {
  if (n < 0) {
    throw new Error('factorial is only defined for n >= 0');
  }
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
  }
  return result;
}

console.log(factorial(5));`,
    tests: [
      test('Small numbers', js`_fn(typeof factorial, 'factorial');
_eq(factorial(5), 120, 'factorial(5)');
_eq(factorial(1), 1, 'factorial(1)');
_eq(factorial(10), 3628800, 'factorial(10)');`),
      test('factorial(0) is 1', js`_eq(factorial(0), 1, 'factorial(0)');`),
      test('A negative number throws', js`_throws(() => factorial(-3), 'factorial(-3)');`),
    ],
    hints: ['Start a `result` at 1 (not 0: anything times 0 is 0).', 'Loop from 2 up to n, multiplying `result` by each number.'],
  }),
  q({
    n: 7, title: 'Fibonacci numbers', slug: 'fibonacci', topic: 'loops',
    summary: 'Build a sequence in an array, each number from the two before it.',
    question: 'Write a function that returns the first n numbers in the Fibonacci sequence.',
    details: ['Write `fibonacci(n)` that returns an **array**', 'The sequence starts 0, 1, and each next number is the sum of the previous two: 0, 1, 1, 2, 3, 5, 8, …', '`fibonacci(0)` is `[]` and `fibonacci(1)` is `[0]`'],
    example: js`console.log(fibonacci(7));  // [0, 1, 1, 2, 3, 5, 8]`,
    starter: js`function fibonacci(n) {
  // Return an array with the first n Fibonacci numbers
  return [];
}

console.log(fibonacci(7));`,
    solution: js`function fibonacci(n) {
  const numbers = [];
  let a = 0;
  let b = 1;
  for (let i = 0; i < n; i++) {
    numbers.push(a);
    [a, b] = [b, a + b];
  }
  return numbers;
}

console.log(fibonacci(7));`,
    tests: [
      test('The first seven numbers', js`_fn(typeof fibonacci, 'fibonacci');
_eq(fibonacci(7), [0, 1, 1, 2, 3, 5, 8], 'fibonacci(7)');`),
      test('Short sequences', js`_eq(fibonacci(0), [], 'fibonacci(0)');
_eq(fibonacci(1), [0], 'fibonacci(1)');
_eq(fibonacci(2), [0, 1], 'fibonacci(2)');`),
      test('A longer sequence', js`const f = fibonacci(20);
_eq(f.length, 20, 'fibonacci(20).length');
_eq(f[19], 4181, 'fibonacci(20)[19]');`),
    ],
    hints: ['Keep the last two numbers in variables and push one number per loop.', '`[a, b] = [b, a + b]` moves both forward in one step.'],
  }),
  q({
    n: 8, title: 'Is it prime?', slug: 'is-prime', topic: 'loops',
    summary: 'Test divisors with a loop, and stop early.',
    question: 'Write a function that checks whether a number is prime.',
    details: ['Write `isPrime(n)` that returns `true` or `false`', 'A prime is a whole number above 1 whose only divisors are 1 and itself', '0, 1 and negative numbers are not prime'],
    example: js`console.log(isPrime(7));   // true
console.log(isPrime(9));   // false`,
    starter: js`function isPrime(n) {
  // Return true if n is prime
  return false;
}

console.log(isPrime(7));`,
    solution: js`function isPrime(n) {
  if (n < 2) {
    return false;
  }
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) {
      return false;
    }
  }
  return true;
}

console.log(isPrime(7));`,
    tests: [
      test('Primes', js`_fn(typeof isPrime, 'isPrime');
for (const n of [2, 3, 7, 13, 97]) _eq(isPrime(n), true, 'isPrime(' + n + ')');`),
      test('Numbers that are not prime', js`for (const n of [4, 9, 15, 100, 91]) _eq(isPrime(n), false, 'isPrime(' + n + ')');`),
      test('0, 1 and negatives are not prime', js`for (const n of [0, 1, -7]) _eq(isPrime(n), false, 'isPrime(' + n + ')');`),
      test('A large prime is checked quickly', js`_eq(isPrime(1000003), true, 'isPrime(1000003)');`),
    ],
    hints: ['If any number from 2 up divides n exactly (`n % d === 0`), n is not prime.', 'You only need to try divisors up to the square root of n: stop when `d * d > n`.'],
  }),
  q({
    n: 9, title: 'Reverse a string', slug: 'reverse-string', topic: 'strings',
    summary: 'Build a new string by walking the old one backwards.',
    question: 'Write a function that reverses a string without using reverse().',
    details: ['Write `reverseString(text)`', 'Build the result yourself with a loop: no `reverse()` (or `toReversed()`)'],
    example: js`console.log(reverseString('hello'));  // "olleh"`,
    starter: js`function reverseString(text) {
  // Build the reversed string with a loop
  return text;
}

console.log(reverseString('hello'));`,
    solution: js`function reverseString(text) {
  let result = '';
  for (let i = text.length - 1; i >= 0; i--) {
    result += text[i];
  }
  return result;
}

console.log(reverseString('hello'));`,
    tests: [
      test('Reverses words', js`_fn(typeof reverseString, 'reverseString');
_forbid(['reverse', 'toReversed'], () => {
  _eq(reverseString('hello'), 'olleh', 'reverseString("hello")');
  _eq(reverseString('JavaScript'), 'tpircSavaJ', 'reverseString("JavaScript")');
});`),
      test('Spaces, single letters and empty text', js`_forbid(['reverse', 'toReversed'], () => {
  _eq(reverseString('a b c'), 'c b a', 'reverseString("a b c")');
  _eq(reverseString('x'), 'x', 'reverseString("x")');
  _eq(reverseString(''), '', 'reverseString("")');
});`),
    ],
    hints: ['Start with an empty string and loop from the last index (`text.length - 1`) down to 0.', 'Add each character with `result += text[i]`.'],
  }),
  q({
    n: 10, title: 'Count the characters', slug: 'count-characters', topic: 'strings',
    summary: 'Count characters with a loop, and discover why .length can be wrong.',
    question: 'Write a function that counts the characters in a string.',
    details: [
      'Write `countCharacters(text)` that returns how many characters `text` has; spaces and punctuation count too',
      'Count with a `for…of` loop. An emoji such as 👋 is **one** character, but `"👋".length` is 2, because `.length` counts UTF-16 code units, not characters',
    ],
    example: js`console.log(countCharacters('hi there'));  // 8
console.log(countCharacters('hi 👋'));      // 4  ('hi 👋'.length is 5)`,
    starter: js`function countCharacters(text) {
  // Count the characters with a for…of loop
  return 0;
}

console.log(countCharacters('hi 👋'));`,
    solution: js`function countCharacters(text) {
  let count = 0;
  for (const _char of text) {
    count++;
  }
  return count;
}

console.log(countCharacters('hi 👋'));`,
    tests: [
      test('Counts letters, spaces and punctuation', js`_fn(typeof countCharacters, 'countCharacters');
_eq(countCharacters('hi there'), 8, 'countCharacters("hi there")');
_eq(countCharacters('Wait, what?!'), 12, 'countCharacters("Wait, what?!")');
_eq(countCharacters(''), 0, 'countCharacters("")');`),
      test('An emoji counts as one character', js`_eq(countCharacters('hi 👋'), 4, 'countCharacters("hi 👋")');
_eq(countCharacters('🍕🍕'), 2, 'countCharacters("🍕🍕")');`),
    ],
    hints: ['`for (const char of text)` visits one whole character at a time, emoji included.', 'Add 1 to a counter on every pass.'],
  }),
  q({
    n: 11, title: 'Count the vowels', slug: 'count-vowels', topic: 'strings',
    summary: 'Loop over a string and count the characters that match.',
    question: 'Write a function that counts the vowels in a string.',
    details: ['Write `countVowels(text)`', 'The vowels are a, e, i, o and u, in upper or lower case'],
    example: js`console.log(countVowels('JavaScript'));  // 3`,
    starter: js`function countVowels(text) {
  // Count a, e, i, o and u (any case)
  return 0;
}

console.log(countVowels('JavaScript'));`,
    solution: js`function countVowels(text) {
  let count = 0;
  for (const char of text.toLowerCase()) {
    if ('aeiou'.includes(char)) {
      count++;
    }
  }
  return count;
}

console.log(countVowels('JavaScript'));`,
    tests: [
      test('Lower-case words', js`_fn(typeof countVowels, 'countVowels');
_eq(countVowels('banana'), 3, 'countVowels("banana")');
_eq(countVowels('rhythm'), 0, 'countVowels("rhythm")');`),
      test('Upper case counts too', js`_eq(countVowels('JavaScript'), 3, 'countVowels("JavaScript")');
_eq(countVowels('AEIOU aeiou'), 10, 'countVowels("AEIOU aeiou")');
_eq(countVowels(''), 0, 'countVowels("")');`),
    ],
    hints: ['Lower-case the text first so you only check five letters.', '`\'aeiou\'.includes(char)` is true when `char` is a vowel.'],
  }),
  q({
    n: 12, title: 'Palindrome check', slug: 'palindrome', topic: 'strings',
    summary: 'Compare a cleaned-up string with itself backwards.',
    question: 'Write a function that checks whether a string is a palindrome.',
    details: ['Write `isPalindrome(text)` that returns `true` or `false`', 'A palindrome reads the same forwards and backwards', 'Ignore upper/lower case and spaces: `"Never odd or even"` is a palindrome'],
    example: js`console.log(isPalindrome('racecar'));            // true
console.log(isPalindrome('Never odd or even'));  // true
console.log(isPalindrome('hello'));              // false`,
    starter: js`function isPalindrome(text) {
  // Ignore case and spaces
  return false;
}

console.log(isPalindrome('racecar'));`,
    solution: js`function isPalindrome(text) {
  const clean = text.toLowerCase().replaceAll(' ', '');
  let left = 0;
  let right = clean.length - 1;
  while (left < right) {
    if (clean[left] !== clean[right]) {
      return false;
    }
    left++;
    right--;
  }
  return true;
}

console.log(isPalindrome('racecar'));`,
    tests: [
      test('Simple palindromes', js`_fn(typeof isPalindrome, 'isPalindrome');
_eq(isPalindrome('racecar'), true, 'isPalindrome("racecar")');
_eq(isPalindrome('noon'), true, 'isPalindrome("noon")');
_eq(isPalindrome('hello'), false, 'isPalindrome("hello")');`),
      test('Ignores case and spaces', js`_eq(isPalindrome('Never odd or even'), true, 'isPalindrome("Never odd or even")');
_eq(isPalindrome('Racecar'), true, 'isPalindrome("Racecar")');
_eq(isPalindrome('Not a palindrome'), false, 'isPalindrome("Not a palindrome")');`),
      test('One letter and empty text are palindromes', js`_eq(isPalindrome('a'), true, 'isPalindrome("a")');
_eq(isPalindrome(''), true, 'isPalindrome("")');`),
    ],
    hints: ['Clean the text first: lower case, and remove spaces with `replaceAll(\' \', \'\')`.', 'Compare characters from both ends, moving towards the middle.'],
  }),
  q({
    n: 13, title: 'Capitalize the first letter', slug: 'capitalize-first', topic: 'strings', minutes: 5,
    summary: 'Change only the first character of a string.',
    question: 'Write a function that capitalizes the first letter of a string.',
    details: ['Write `capitalizeFirst(text)`', 'Only the first character changes: `"hello World"` → `"Hello World"` (the rest stays exactly as it was)', 'An empty string returns `""`'],
    example: js`console.log(capitalizeFirst('hello'));  // "Hello"`,
    starter: js`function capitalizeFirst(text) {
  // Upper-case the first character only
  return text;
}

console.log(capitalizeFirst('hello'));`,
    solution: js`function capitalizeFirst(text) {
  if (text === '') {
    return '';
  }
  return text[0].toUpperCase() + text.slice(1);
}

console.log(capitalizeFirst('hello'));`,
    tests: [
      test('Capitalizes the first letter', js`_fn(typeof capitalizeFirst, 'capitalizeFirst');
_eq(capitalizeFirst('hello'), 'Hello', 'capitalizeFirst("hello")');
_eq(capitalizeFirst('javaScript'), 'JavaScript', 'capitalizeFirst("javaScript")');`),
      test('Leaves the rest unchanged', js`_eq(capitalizeFirst('hello World'), 'Hello World', 'capitalizeFirst("hello World")');
_eq(capitalizeFirst('ALREADY'), 'ALREADY', 'capitalizeFirst("ALREADY")');`),
      test('Empty text', js`_eq(capitalizeFirst(''), '', 'capitalizeFirst("")');`),
    ],
    hints: ['`text[0]` is the first character and `text.slice(1)` is everything after it.', 'Check for an empty string first: `\'\'[0]` is `undefined`.'],
  }),
  q({
    n: 14, title: 'Title case', slug: 'title-case', topic: 'strings',
    summary: 'Split a sentence into words, fix each word, and put them back together.',
    question: 'Write a function that converts a sentence to title case.',
    details: ['Write `titleCase(sentence)`', 'Each word starts with a capital letter and the rest of the word is lower case', 'Words are separated by single spaces'],
    example: js`console.log(titleCase('the quick BROWN fox'));  // "The Quick Brown Fox"`,
    starter: js`function titleCase(sentence) {
  // Capitalize each word; the rest of the word in lower case
  return sentence;
}

console.log(titleCase('the quick BROWN fox'));`,
    solution: js`function titleCase(sentence) {
  const words = sentence.split(' ');
  const fixed = [];
  for (const word of words) {
    fixed.push(word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
  }
  return fixed.join(' ');
}

console.log(titleCase('the quick BROWN fox'));`,
    tests: [
      test('Capitalizes every word', js`_fn(typeof titleCase, 'titleCase');
_eq(titleCase('hello world'), 'Hello World', 'titleCase("hello world")');
_eq(titleCase('the quick BROWN fox'), 'The Quick Brown Fox', 'titleCase("the quick BROWN fox")');`),
      test('One word and empty text', js`_eq(titleCase('jAVASCRIPT'), 'Javascript', 'titleCase("jAVASCRIPT")');
_eq(titleCase(''), '', 'titleCase("")');`),
    ],
    hints: ['`sentence.split(\' \')` gives an array of words.', 'Fix each word with `charAt(0).toUpperCase()` + `slice(1).toLowerCase()`, then `join(\' \')`.'],
  }),
  q({
    n: 15, title: 'Trim spaces', slug: 'trim-spaces', topic: 'strings',
    summary: 'Find where the real text starts and ends, then cut.',
    question: 'Write a function that removes spaces from the beginning and end of a string without using trim().',
    details: ['Write `trim(text)`', 'Remove spaces, tabs (`\\t`) and newlines (`\\n`) at both ends; keep the ones in the middle', 'No `trim()`, `trimStart()` or `trimEnd()`'],
    example: js`console.log('[' + trim('   hello world  ') + ']');  // "[hello world]"`,
    starter: js`function trim(text) {
  // Remove whitespace at both ends without trim()
  return text;
}

console.log('[' + trim('   hello world  ') + ']');`,
    solution: js`function isSpace(char) {
  return char === ' ' || char === '\t' || char === '\n';
}

function trim(text) {
  let start = 0;
  let end = text.length;
  while (start < end && isSpace(text[start])) {
    start++;
  }
  while (end > start && isSpace(text[end - 1])) {
    end--;
  }
  return text.slice(start, end);
}

console.log('[' + trim('   hello world  ') + ']');`,
    tests: [
      test('Removes spaces at both ends', js`_fn(typeof trim, 'trim');
_forbid(['trim', 'trimStart', 'trimEnd'], () => {
  _eq(trim('   hello world  '), 'hello world', 'trim("   hello world  ")');
  _eq(trim('no spaces'), 'no spaces', 'trim("no spaces")');
});`),
      test('Tabs and newlines too', js`_forbid(['trim', 'trimStart', 'trimEnd'], () => {
  _eq(trim('\t\n  hi \n'), 'hi', 'trim with tabs and newlines');
  _eq(trim('a  b'), 'a  b', 'spaces in the middle stay');
});`),
      test('Only spaces, and empty text', js`_forbid(['trim', 'trimStart', 'trimEnd'], () => {
  _eq(trim('     '), '', 'trim("     ")');
  _eq(trim(''), '', 'trim("")');
});`),
    ],
    hints: ['Move a `start` index forward while it points at whitespace, and an `end` index backward the same way.', '`text.slice(start, end)` returns the part in between.'],
  }),
  q({
    n: 16, title: 'Largest number in an array', slug: 'largest-in-array', topic: 'arrays',
    summary: 'Keep track of the best value so far while looping.',
    question: 'Write a function that finds the largest number in an array without using Math.max().',
    details: ['Write `largest(numbers)`', 'Return `null` for an empty array', 'No `Math.max()` and no sorting'],
    example: js`console.log(largest([3, 17, 8]));  // 17`,
    starter: js`function largest(numbers) {
  // Loop and remember the biggest so far
}

console.log(largest([3, 17, 8]));`,
    solution: js`function largest(numbers) {
  if (numbers.length === 0) {
    return null;
  }
  let best = numbers[0];
  for (const n of numbers) {
    if (n > best) {
      best = n;
    }
  }
  return best;
}

console.log(largest([3, 17, 8]));`,
    tests: [
      test('Finds the largest number', js`_fn(typeof largest, 'largest');
_forbid(['max', 'sort', 'toSorted'], () => {
  _eq(largest([3, 17, 8]), 17, 'largest([3, 17, 8])');
  _eq(largest([42]), 42, 'largest([42])');
});`),
      test('Negative numbers', js`_forbid(['max', 'sort', 'toSorted'], () => _eq(largest([-5, -2, -9]), -2, 'largest([-5, -2, -9])'));`),
      test('An empty array returns null', js`_forbid(['max', 'sort', 'toSorted'], () => _eq(largest([]), null, 'largest([])'));`),
    ],
    hints: ['Start with the first number as the "best so far", not with 0 (all numbers might be negative).', 'Replace it whenever you meet a bigger number.'],
  }),
  q({
    n: 17, title: 'Smallest number in an array', slug: 'smallest-in-array', topic: 'arrays', minutes: 5,
    summary: 'The same pattern as the largest number, the other way round.',
    question: 'Write a function that finds the smallest number in an array without using Math.min().',
    details: ['Write `smallest(numbers)`', 'Return `null` for an empty array', 'No `Math.min()` and no sorting'],
    example: js`console.log(smallest([3, 17, 8]));  // 3`,
    starter: js`function smallest(numbers) {
  // Loop and remember the smallest so far
}

console.log(smallest([3, 17, 8]));`,
    solution: js`function smallest(numbers) {
  if (numbers.length === 0) {
    return null;
  }
  let best = numbers[0];
  for (const n of numbers) {
    if (n < best) {
      best = n;
    }
  }
  return best;
}

console.log(smallest([3, 17, 8]));`,
    tests: [
      test('Finds the smallest number', js`_fn(typeof smallest, 'smallest');
_forbid(['min', 'sort', 'toSorted'], () => {
  _eq(smallest([3, 17, 8]), 3, 'smallest([3, 17, 8])');
  _eq(smallest([5, 1, 5]), 1, 'smallest([5, 1, 5])');
});`),
      test('Positive numbers only', js`_forbid(['min', 'sort', 'toSorted'], () => _eq(smallest([12, 30, 45]), 12, 'smallest([12, 30, 45])'));`),
      test('An empty array returns null', js`_forbid(['min', 'sort', 'toSorted'], () => _eq(smallest([]), null, 'smallest([])'));`),
    ],
    hints: ['Start from the first number, not 0: in `[12, 30, 45]` nothing is below 0.'],
  }),
  q({
    n: 18, title: 'Sum of an array', slug: 'sum-of-array', topic: 'arrays', minutes: 5,
    summary: 'Add up an array with a plain loop.',
    question: 'Write a function that calculates the sum of the numbers in an array without using reduce().',
    details: ['Write `total(numbers)`', 'An empty array totals 0', 'No `reduce()`'],
    example: js`console.log(total([1, 2, 3, 4]));  // 10`,
    starter: js`function total(numbers) {
  // Add the numbers with a loop
}

console.log(total([1, 2, 3, 4]));`,
    solution: js`function total(numbers) {
  let sum = 0;
  for (const n of numbers) {
    sum += n;
  }
  return sum;
}

console.log(total([1, 2, 3, 4]));`,
    tests: [
      test('Adds the numbers', js`_fn(typeof total, 'total');
_forbid(['reduce', 'reduceRight'], () => {
  _eq(total([1, 2, 3, 4]), 10, 'total([1, 2, 3, 4])');
  _eq(total([-5, 5, 10]), 10, 'total([-5, 5, 10])');
});`),
      test('An empty array totals 0', js`_forbid(['reduce', 'reduceRight'], () => _eq(total([]), 0, 'total([])'));`),
    ],
    hints: ['Start a `sum` at 0 and add each number to it inside a `for…of` loop.'],
  }),
  q({
    n: 19, title: 'Count a value', slug: 'count-value', topic: 'arrays', minutes: 5,
    summary: 'Count how many items match a value.',
    question: 'Write a function that counts how many times a given value appears in an array.',
    details: ['Write `countValue(items, value)`', 'Use strict equality (`===`): the number `1` and the text `"1"` are different values'],
    example: js`console.log(countValue(['a', 'b', 'a'], 'a'));  // 2`,
    starter: js`function countValue(items, value) {
  // Count the items that are === value
  return 0;
}

console.log(countValue(['a', 'b', 'a'], 'a'));`,
    solution: js`function countValue(items, value) {
  let count = 0;
  for (const item of items) {
    if (item === value) {
      count++;
    }
  }
  return count;
}

console.log(countValue(['a', 'b', 'a'], 'a'));`,
    tests: [
      test('Counts matches', js`_fn(typeof countValue, 'countValue');
_eq(countValue(['a', 'b', 'a'], 'a'), 2, 'countValue(["a", "b", "a"], "a")');
_eq(countValue([3, 1, 3, 3], 3), 3, 'countValue([3, 1, 3, 3], 3)');`),
      test('No matches, and strict equality', js`_eq(countValue([1, 2], 9), 0, 'countValue([1, 2], 9)');
_eq(countValue([1, '1', 1], 1), 2, 'countValue([1, "1", 1], 1)');
_eq(countValue([], 'x'), 0, 'countValue([], "x")');`),
    ],
    hints: ['Loop over the items and add 1 to a counter when `item === value`.'],
  }),
  q({
    n: 20, title: 'Only the even numbers', slug: 'only-evens', topic: 'arrays', minutes: 5,
    summary: 'Build a new array with the items that pass a test.',
    question: 'Write a function that returns a new array containing only the even numbers.',
    details: ['Write `onlyEvens(numbers)`', 'Keep the original order', 'Return a **new** array; don\'t change the one you were given'],
    example: js`console.log(onlyEvens([1, 2, 3, 4, 6]));  // [2, 4, 6]`,
    starter: js`function onlyEvens(numbers) {
  // Return a new array with the even numbers
  return numbers;
}

console.log(onlyEvens([1, 2, 3, 4, 6]));`,
    solution: js`function onlyEvens(numbers) {
  const evens = [];
  for (const n of numbers) {
    if (n % 2 === 0) {
      evens.push(n);
    }
  }
  return evens;
}

console.log(onlyEvens([1, 2, 3, 4, 6]));`,
    tests: [
      test('Keeps even numbers in order', js`_fn(typeof onlyEvens, 'onlyEvens');
_eq(onlyEvens([1, 2, 3, 4, 6]), [2, 4, 6], 'onlyEvens([1, 2, 3, 4, 6])');
_eq(onlyEvens([0, -2, -3]), [0, -2], 'onlyEvens([0, -2, -3])');
_eq(onlyEvens([1, 3]), [], 'onlyEvens([1, 3])');`),
      test('The original array is unchanged', js`const input = [1, 2, 3, 4];
const out = onlyEvens(input);
_eq(input, [1, 2, 3, 4], 'the array you were given');
assert(out !== input, 'Return a new array, not the same one');`),
    ],
    hints: ['Start with an empty array and `push` each even number into it.', '`numbers.filter(n => n % 2 === 0)` does the same in one line.'],
  }),
  q({
    n: 21, title: 'Only the positive numbers', slug: 'only-positives', topic: 'arrays', minutes: 5,
    summary: 'Filter an array with a different condition.',
    question: 'Write a function that returns a new array containing only the positive numbers.',
    details: ['Write `onlyPositives(numbers)`', 'Positive means above zero: 0 is left out', 'Return a new array in the original order'],
    example: js`console.log(onlyPositives([-2, 0, 5, 3]));  // [5, 3]`,
    starter: js`function onlyPositives(numbers) {
  // Keep the numbers above zero
  return numbers;
}

console.log(onlyPositives([-2, 0, 5, 3]));`,
    solution: js`function onlyPositives(numbers) {
  return numbers.filter(n => n > 0);
}

console.log(onlyPositives([-2, 0, 5, 3]));`,
    tests: [
      test('Keeps numbers above zero', js`_fn(typeof onlyPositives, 'onlyPositives');
_eq(onlyPositives([-2, 0, 5, 3]), [5, 3], 'onlyPositives([-2, 0, 5, 3])');
_eq(onlyPositives([0.5, -0.5]), [0.5], 'onlyPositives([0.5, -0.5])');
_eq(onlyPositives([-1, 0]), [], 'onlyPositives([-1, 0])');`),
      test('Returns a new array', js`const input = [1, -1];
const out = onlyPositives(input);
_eq(input, [1, -1], 'the array you were given');
assert(out !== input, 'Return a new array, not the same one');`),
    ],
    hints: ['Zero is not positive, so the test is `n > 0`, not `n >= 0`.'],
  }),
  q({
    n: 22, title: 'Copy an array', slug: 'copy-array', topic: 'arrays', minutes: 5,
    summary: 'See why `const b = a` is not a copy, and make a real one.',
    question: 'Write a function that copies an array without modifying the original.',
    details: ['Write `copyArray(items)` that returns a new array with the same items', 'Changing the copy (pushing, replacing an item) must not change the original'],
    example: js`const original = [1, 2, 3];
const copy = copyArray(original);
copy.push(4);
console.log(original);  // [1, 2, 3]`,
    starter: js`function copyArray(items) {
  // Return a new array with the same items
  return items;
}

const original = [1, 2, 3];
const copy = copyArray(original);
copy.push(4);
console.log(original, copy);`,
    solution: js`function copyArray(items) {
  return [...items];
}

const original = [1, 2, 3];
const copy = copyArray(original);
copy.push(4);
console.log(original, copy);`,
    tests: [
      test('The copy has the same items', js`_fn(typeof copyArray, 'copyArray');
_eq(copyArray([1, 2, 3]), [1, 2, 3], 'copyArray([1, 2, 3])');
_eq(copyArray([]), [], 'copyArray([])');`),
      test('Changing the copy leaves the original alone', js`const original = ['a', 'b'];
const copy = copyArray(original);
assert(copy !== original, 'copyArray returned the same array. "const b = a" only copies the reference; make a new array.');
copy.push('c');
copy[0] = 'z';
_eq(original, ['a', 'b'], 'the original after changing the copy');`),
    ],
    hints: ['`const copy = items` gives a second name for the **same** array.', 'The spread syntax `[...items]` (or `items.slice()`) builds a new array.'],
  }),
  q({
    n: 23, title: 'Words into a sentence', slug: 'words-to-sentence', topic: 'strings', minutes: 5,
    summary: 'Join words with spaces using a loop.',
    question: 'Write a function that joins an array of strings into one sentence without using join().',
    details: ['Write `makeSentence(words)`', 'Put one space between words, with no space at the start or end', 'An empty array returns `""`', 'No `join()`'],
    example: js`console.log(makeSentence(['I', 'love', 'JavaScript']));  // "I love JavaScript"`,
    starter: js`function makeSentence(words) {
  // Join the words with single spaces, without join()
  return '';
}

console.log(makeSentence(['I', 'love', 'JavaScript']));`,
    solution: js`function makeSentence(words) {
  let sentence = '';
  for (let i = 0; i < words.length; i++) {
    if (i > 0) {
      sentence += ' ';
    }
    sentence += words[i];
  }
  return sentence;
}

console.log(makeSentence(['I', 'love', 'JavaScript']));`,
    tests: [
      test('Joins words with single spaces', js`_fn(typeof makeSentence, 'makeSentence');
_forbid(['join'], () => {
  _eq(makeSentence(['I', 'love', 'JavaScript']), 'I love JavaScript', 'makeSentence(["I", "love", "JavaScript"])');
  _eq(makeSentence(['one']), 'one', 'makeSentence(["one"])');
});`),
      test('An empty array gives an empty string', js`_forbid(['join'], () => _eq(makeSentence([]), '', 'makeSentence([])'));`),
    ],
    hints: ['Add a space **before** every word except the first (`if (i > 0)`).'],
  }),
  q({
    n: 24, title: 'Find the index', slug: 'find-index', topic: 'arrays', minutes: 5,
    summary: 'Search an array yourself and report the position.',
    question: 'Write a function that finds the index of a target value without using indexOf() or findIndex().',
    details: ['Write `findIndex(items, target)` that returns the position of the first match', 'Return `-1` if the target isn\'t in the array', 'No `indexOf()`, `lastIndexOf()` or `findIndex()` method'],
    example: js`console.log(findIndex(['a', 'b', 'c'], 'c'));  // 2
console.log(findIndex(['a', 'b'], 'z'));       // -1`,
    starter: js`function findIndex(items, target) {
  // Loop with an index; return it at the first match
  return -1;
}

console.log(findIndex(['a', 'b', 'c'], 'c'));`,
    solution: js`function findIndex(items, target) {
  for (let i = 0; i < items.length; i++) {
    if (items[i] === target) {
      return i;
    }
  }
  return -1;
}

console.log(findIndex(['a', 'b', 'c'], 'c'));`,
    tests: [
      test('Finds the position', js`_fn(typeof findIndex, 'findIndex');
_forbid(['indexOf', 'findIndex', 'lastIndexOf'], () => {
  _eq(findIndex(['a', 'b', 'c'], 'c'), 2, 'findIndex(["a", "b", "c"], "c")');
  _eq(findIndex([5, 7, 5], 5), 0, 'the first match wins');
});`),
      test('Missing target returns -1', js`_forbid(['indexOf', 'findIndex', 'lastIndexOf'], () => {
  _eq(findIndex(['a', 'b'], 'z'), -1, 'findIndex(["a", "b"], "z")');
  _eq(findIndex([], 1), -1, 'findIndex([], 1)');
});`),
    ],
    hints: ['Use a classic `for (let i = 0; …)` loop so you have the index.', 'Return as soon as you find a match; return -1 after the loop.'],
  }),
  q({
    n: 25, title: 'Does the array contain it?', slug: 'array-contains', topic: 'arrays', minutes: 5,
    summary: 'Answer yes or no by searching an array.',
    question: 'Write a function that checks whether an array contains a given value without using includes().',
    details: ['Write `contains(items, value)` that returns `true` or `false`', 'No `includes()` (and no `indexOf()` trick)'],
    example: js`console.log(contains([1, 2, 3], 2));  // true`,
    starter: js`function contains(items, value) {
  // Return true if value is in items
  return false;
}

console.log(contains([1, 2, 3], 2));`,
    solution: js`function contains(items, value) {
  for (const item of items) {
    if (item === value) {
      return true;
    }
  }
  return false;
}

console.log(contains([1, 2, 3], 2));`,
    tests: [
      test('Finds values that are there', js`_fn(typeof contains, 'contains');
_forbid(['includes', 'indexOf'], () => {
  _eq(contains([1, 2, 3], 2), true, 'contains([1, 2, 3], 2)');
  _eq(contains(['x', 'y'], 'y'), true, 'contains(["x", "y"], "y")');
});`),
      test('Reports values that are missing', js`_forbid(['includes', 'indexOf'], () => {
  _eq(contains([1, 2, 3], 4), false, 'contains([1, 2, 3], 4)');
  _eq(contains([1, 2], '1'), false, 'contains([1, 2], "1") (a string is not a number)');
  _eq(contains([], 0), false, 'contains([], 0)');
});`),
    ],
    hints: ['Return `true` as soon as an item matches; if the loop finishes, return `false`.'],
  }),
];
