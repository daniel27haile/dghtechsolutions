You're ready for the Advanced level when you can tick every item below.

- Every Medium question shows as passed.
- You passed most of them without opening the solution. If you needed the solution for one, wait a day, press **Reset** and solve it again from a blank editor.
- Before writing a join, you decide from the wording whether rows without a match must be kept, and you choose `JOIN` or `LEFT JOIN` accordingly.
- You can explain why `COUNT(*)` reports 1 for an empty department after a LEFT JOIN, and what to write instead.
- You can say, without looking, which clause filters rows and which filters groups, and in what order `WHERE`, `GROUP BY`, `HAVING` and `ORDER BY` run.
- You can find "rows with no match" two ways: with `NOT EXISTS` and with a LEFT JOIN plus `IS NULL`.
- You can join `employees` to itself to show each employee's manager.

Self-test: write a query that lists every department (including empty ones) with its number of employees and its total payroll, showing 0 rather than NULL for empty departments, sorted by payroll from highest to lowest. Then keep only departments with at least three employees. If you can write both without the notes, you're ready for Advanced.
