You're ready for the Advanced level when you can tick every item below.

- Every Medium question shows as passed.
- You passed most of them without opening the solution. If you needed the solution for one, wait a day, press **Reset** and solve it again from a blank editor.
- You can explain why checking `x in a_dict` is fast and `x in a_list` is slow, and use that to solve "two sum" in one pass.
- You can write binary search and merge sort from memory.
- You can explain the difference between a shallow and a deep copy, and between `is` and `==`.
- You can write a recursive function for nested data, with a clear stopping case.
- You can write a class with a property and validation, and a subclass that uses `super()`.
- You can write a decorator with `functools.wraps`, and explain what a closure remembers.
- You can explain what `await` does, and the difference between awaiting tasks one after another and running them with `asyncio.gather`.

Self-test: write a `Library` class that stores books by ISBN in a dictionary, with `add`, `remove` (raising `KeyError` for unknown books), `search(text)` that matches titles ignoring case, and `checkout(isbn)` that fails if the book is already out. Then add a `main()` menu that drives it from **input.txt**. If you can write it without checking the notes, you're ready to move on.
