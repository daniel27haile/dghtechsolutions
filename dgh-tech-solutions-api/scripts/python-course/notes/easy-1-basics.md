## Level overview

Welcome to the Easy level. By the end of it you will write small, working Python programs: functions that calculate answers, work with text and lists, store data in dictionaries, define simple classes, and talk to the user with `input()` and `print()`.

You don't need any Python experience. Everything a question needs is explained in these notes first.

### How the questions work

Python runs right here in your browser. Each question has an editor with a file called **main.py**:

- **Run** runs `main.py` and shows what it prints. Use it to try things out with `print(...)`.
- **Run tests** checks your work. Most questions ask you to write a **function** with a given name; the tests call it with different values and compare the answers.
- The first run of a session takes a few seconds while Python loads. After that, runs are fast.

Some questions are small programs that ask the user for input. Those also have an **input.txt** file: each line is what the user would type, one line per `input()` call. Change it to try different answers.

### Do it yourself

Many questions ask you to write the core logic yourself instead of calling a shortcut like `sorted()`, `reversed()`, `sum()`, `max()` or `len()`. When a question says so, the tests check for it. The point is practice: once you can write a loop that finds the largest number, using `max()` later is a choice, not a mystery.

## What you will learn

- Values and variables: numbers, text (strings), `True`/`False`
- Writing functions with `def`, parameters and `return`
- Making decisions with `if` / `elif` / `else`
- Repeating work with `for` and `while` loops
- Working with strings character by character
- Lists: reading, looping, building new lists
- Dictionaries: storing values by key
- Default arguments, `*args`, simple classes, and handling errors
- Small programs that use `input()` and `print()`

## Variables and values

A variable is a name for a value. You create one with `=`:

```python
name = "Ana"        # a string (text)
age = 31            # an int (whole number)
price = 4.5         # a float (decimal number)
is_member = True    # a bool (True or False)
```

`print()` shows values. An **f-string** puts values inside text:

```python
print(f"{name} is {age} years old")   # Ana is 31 years old
```

Arithmetic: `+ - * /`, plus `//` (whole-number division), `%` (remainder) and `**` (power). `7 // 2` is `3`, `7 % 2` is `1`. A number is even when `n % 2 == 0`.

```figure references
```

## Functions

A function is a named piece of code. Parameters are its inputs; `return` gives back its answer:

```python
def add(a, b):
    return a + b

print(add(2, 3))   # 5
```

`return` and `print` are different. `print` shows something on the screen; `return` hands a value back to the code that called the function. The tests check what your function **returns**, so make sure it returns its answer.

Indentation matters in Python: the body of a function (and of `if`, `for`, `while`) is indented by four spaces.

## Decisions

```python
def describe(n):
    if n > 0:
        return "positive"
    elif n < 0:
        return "negative"
    else:
        return "zero"
```

Comparisons: `==` (equal), `!=`, `<`, `<=`, `>`, `>=`. Combine them with `and`, `or`, `not`.

## Errors on purpose

When a function gets a value it can't handle, it can **raise** an error:

```python
def rectangle_area(width, height):
    if width < 0 or height < 0:
        raise ValueError("Sides can't be negative")
    return width * height
```

Code that calls it can catch the error with `try` / `except`:

```python
try:
    rectangle_area(-1, 2)
except ValueError as error:
    print("Problem:", error)
```

## Loops

A `for` loop goes through each item of something:

```python
for letter in "cat":
    print(letter)        # c, then a, then t

for i in range(1, 4):
    print(i)             # 1, 2, 3  (range stops before the end number)
```

A `while` loop repeats as long as a condition is true:

```python
n = 5
while n > 0:
    print(n)
    n = n - 1
```

A common pattern is the **accumulator**: start with a value and update it inside the loop.

```python
def factorial(n):
    result = 1
    for i in range(2, n + 1):
        result = result * i
    return result
```

## Strings

A string is a sequence of characters. You can loop over it, read one character by position (starting at 0), and build a new string with `+`:

```python
word = "hello"
print(word[0])           # h
backwards = ""
for ch in word:
    backwards = ch + backwards
print(backwards)         # olleh
```

Strings can't be changed in place; you always build a new one. Useful methods: `.upper()`, `.lower()`, `.split()`, and `ch.isalpha()`, `ch.isdigit()`, `ch == " "`.
