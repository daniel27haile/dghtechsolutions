## Lists

A list holds several values in order:

```python
numbers = [4, 8, 15]
print(numbers[0])        # 4
numbers.append(16)       # [4, 8, 15, 16]
```

To find something in a list yourself, loop and keep track of the best answer so far:

```python
def largest(numbers):
    best = numbers[0]
    for n in numbers[1:]:
        if n > best:
            best = n
    return best
```

To build a new list, start with an empty one and `append`:

```python
def only_evens(numbers):
    result = []
    for n in numbers:
        if n % 2 == 0:
            result.append(n)
    return result
```

Building a new list leaves the original unchanged, which is usually what a question asks for. `enumerate(items)` gives you the position and the item together: `for i, item in enumerate(items):`.

## Dictionaries

A dictionary stores values by **key**:

```python
ages = {"Ana": 31, "Ben": 25}
print(ages["Ana"])         # 31
ages["Cy"] = 40            # add or change a value
print("Ben" in ages)       # True: the key exists
print(ages.get("Di", 0))   # 0: a default when the key is missing

for name, age in ages.items():
    print(name, age)
```

Use `.keys()`, `.values()` and `.items()` to loop over a dictionary. A very common job is **counting**:

```python
counts = {}
for word in ["a", "b", "a"]:
    counts[word] = counts.get(word, 0) + 1
# {'a': 2, 'b': 1}
```

## More about functions

A parameter can have a **default value**, used when the caller leaves it out:

```python
def order_coffee(size="medium"):
    return f"One {size} coffee"

order_coffee()          # One medium coffee
order_coffee("large")   # One large coffee
```

`*args` collects any number of arguments into a tuple:

```python
def add_all(*numbers):
    total = 0
    for n in numbers:
        total += n
    return total

add_all(1, 2, 3)   # 6
```

## Classes

A class bundles data and the functions (methods) that work on it. `__init__` runs when you create an object; `self` is the object itself:

```python
class Book:
    def __init__(self, title, author):
        self.title = title
        self.author = author

    def describe(self):
        return f"{self.title} by {self.author}"

book = Book("Dune", "Frank Herbert")
print(book.describe())
```

## Programs that ask questions

`input(prompt)` shows the prompt and returns what the user typed, always as a string. Use `int(...)` to turn it into a number.

```python
def main():
    name = input("Your name: ")
    print(f"Hello, {name}!")

main()
```

In this editor, the lines of **input.txt** are what the user "types": the first `input()` call gets the first line, the second call the second line, and so on. The output shows each prompt followed by the answer, as it would look in a terminal.

A menu program usually loops until the user chooses to quit:

```python
def main():
    while True:
        choice = input("Choose (add/quit): ")
        if choice == "quit":
            print("Goodbye")
            break
        print("You chose", choice)
```

`break` leaves the loop. When a question asks for a `main()` function, the tests call it with their own input lines and check what it prints.
