## Level overview

Welcome to the Easy level. By the end of it you will write small, working JavaScript: functions that calculate answers, loop over text and arrays, work with objects, and react to clicks and form input on a web page.

You don't need any JavaScript experience. Everything a question needs is explained in these notes first.

### How the questions work

There are two kinds of question:

- **Script questions** have one file, **main.js**. **Run** shows what `console.log` prints; **Run tests** calls your functions with different values and compares the answers.
- **Page questions** (the last few in each level) have **index.html**, **styles.css** and **script.js**. **Run** shows the page in the Preview so you can click around. Your script is added to the page for you, so don't add a `<script>` tag. The tests call your setup function on fresh copies of the markup, so find elements *inside the element you're given* (`root.querySelector(...)`), not with `document`.

### Do it yourself

Many questions ask you to write the core logic yourself instead of using a shortcut such as `sort()`, `reverse()`, `reduce()`, `Math.max()` or `includes()`. When a question says so, the tests switch that method off and tell you if you used it. Once you can write the loop yourself, the built-in becomes a choice instead of a mystery.

## What you will learn

- Values, variables (`let`, `const`) and operators
- Functions, parameters and `return`
- Decisions with `if` / `else` and the ternary operator
- Loops: `for`, `for...of`, `while`
- Strings, character by character
- Arrays: reading, looping and building new ones
- Objects, methods and `this`
- Default and rest parameters, errors
- Handling clicks and form input on a page

## Variables and values

```js
const name = 'Ada';     // a string; const can't be reassigned
let count = 0;          // let can change
count = count + 1;
const price = 4.5;      // numbers are all one type
const isMember = true;  // a boolean
```

Use `const` by default and `let` when the value must change. Template literals put values inside text: `` `${name} has ${count} item(s)` ``.

Arithmetic: `+ - * /`, `%` (remainder) and `**` (power). `7 % 2` is `1`, so a number is even when `n % 2 === 0`. Watch out: `-3 % 2` is `-1`, not `1`.

Always compare with `===` and `!==`. They don't convert types, so `'5' === 5` is `false`.

```figure references
```

## Functions

```js
function add(a, b) {
  return a + b;
}

const square = n => n * n;   // an arrow function

console.log(add(2, 3));      // 5
```

`return` hands the answer back to the caller; `console.log` only shows it. The tests check what your function **returns**.

To reject bad input, throw an error: `throw new Error('Width must not be negative')`.

## Decisions

```js
function grade(score) {
  if (score >= 90) {
    return 'A';
  } else if (score >= 80) {
    return 'B';
  }
  return 'C';
}

const label = n % 2 === 0 ? 'even' : 'odd';   // the ternary operator
```

Combine conditions with `&&` (and), `||` (or) and `!` (not). A leap year, for example, is `(y % 4 === 0 && y % 100 !== 0) || y % 400 === 0`.

## Loops

```js
for (let i = 1; i <= 5; i++) {
  console.log(i);              // 1 2 3 4 5
}

for (const letter of 'hey') {
  console.log(letter);         // h e y
}

let n = 10;
while (n > 0) {
  n = n - 3;
}
```

Many answers follow the same shape: start a result, loop, update it, return it.

```js
function total(numbers) {
  let sum = 0;
  for (const n of numbers) {
    sum += n;
  }
  return sum;
}
```

## Strings

A string is a sequence of characters. `text.length` is its length and `text[0]` is its first character. Strings can't be changed in place, so build a new one instead:

```js
function reverseString(text) {
  let result = '';
  for (const ch of text) {
    result = ch + result;      // put each character in front
  }
  return result;
}
```

Useful methods: `toUpperCase()`, `toLowerCase()`, `slice(start, end)`, `split(' ')`. `for...of` walks a string by real characters, so an emoji counts as one, while `text.length` counts it as two.

## Common mistakes

- Using `=` (assignment) where you meant `===` (comparison).
- Forgetting `return`, so the function gives back `undefined`.
- Reading `array[array.length]`: the last index is `length - 1`.
- Starting a "largest so far" variable at `0`, which is wrong when every number is negative. Start from the first item.
