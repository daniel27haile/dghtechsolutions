## Detailed lesson notes: sorting, changing and creating

This note continues from the previous one.

### Sorting with ORDER BY

Without `ORDER BY`, a database returns rows in whatever order is convenient for it, and that order can change. If order matters, ask for it:

```sql
SELECT first_name, last_name, hire_date
FROM employees
ORDER BY hire_date;
```

- `ASC` (ascending: smallest, earliest or A first) is the default.
- `DESC` reverses it: `ORDER BY salary DESC` puts the highest salary first.
- You can sort by several columns. The second breaks ties in the first: `ORDER BY department_id, last_name`.
- `ORDER BY` comes after `WHERE`.

### Keeping the first rows: LIMIT

`LIMIT n` keeps only the first `n` rows of the result. It only makes sense together with `ORDER BY`, because "first" depends on the order:

```sql
-- The three lowest salaries
SELECT first_name, last_name, salary
FROM employees
ORDER BY salary
LIMIT 3;
```

The clauses always go in this order: `SELECT`, `FROM`, `WHERE`, `ORDER BY`, `LIMIT`.

### Removing duplicates: DISTINCT

`SELECT DISTINCT` returns each different value (or combination of values) once:

```sql
SELECT DISTINCT manager_id
FROM employees;
```

Many employees share a manager, but each `manager_id` appears once in the result. `DISTINCT` treats all NULLs as one value, so if some rows have a NULL, you get one NULL row. With several columns, `DISTINCT` removes rows where **every** listed column matches.

### Changing data: INSERT, UPDATE and DELETE

So far every statement only read data. These three change it. On a real database they are permanent, so always work on a practice copy first. Here the database is rebuilt on every run, so experiment freely.

**INSERT** adds new rows. List the columns, then the values in the same order:

```sql
INSERT INTO departments (department_id, department_name, location)
VALUES (8, 'Legal', 'Boston');
```

Text and dates are in single quotes; numbers aren't. Columns you leave out get their default (usually NULL). The database rejects the row if it breaks a rule, such as a duplicate primary key or a missing required value.

**UPDATE** changes values in existing rows. `SET` says what to change, and `WHERE` says which rows:

```sql
UPDATE employees
SET salary = salary + 1000
WHERE employee_id = 12;
```

`salary = salary + 1000` means "the new salary is the old salary plus 1,000", calculated separately for each matching row. You can change several columns at once: `SET salary = 90000, department_id = 2`.

**DELETE** removes rows:

```sql
DELETE FROM employees
WHERE employee_id = 22;
```

**The most important rule: an UPDATE or DELETE without WHERE affects every row in the table.** `DELETE FROM employees;` empties the table. Before you change data, run a `SELECT` with the same `WHERE` to see exactly which rows will be affected:

```sql
SELECT * FROM employees WHERE employee_id = 22;  -- check first
DELETE FROM employees WHERE employee_id = 22;    -- then change
```

Foreign keys can block a delete: you can't delete an employee who is still listed as someone's manager or who has project assignments, because other rows point at them. The database refuses with an error rather than leaving broken links.

### A first look at transactions

A **transaction** groups statements so that they all take effect together, or not at all:

```sql
BEGIN;
UPDATE employees SET salary = salary * 1.10 WHERE department_id = 4;
SELECT employee_id, salary FROM employees WHERE department_id = 4;  -- review
ROLLBACK;  -- undo everything since BEGIN (or COMMIT; to keep it)
```

Between `BEGIN` and `COMMIT` your changes aren't final, and `ROLLBACK` throws them away. On a real database, this is the safe way to try out a change and review it before keeping it. The Advanced level covers transactions in depth.

```figure sql-transaction
```

### Creating a table: CREATE TABLE

`CREATE TABLE` defines a new table: its name, its columns, each column's data type, and any rules (constraints):

```sql
CREATE TABLE offices (
  office_id   INTEGER PRIMARY KEY,
  office_name TEXT NOT NULL,
  city        TEXT
);
```

- `INTEGER` holds whole numbers. `TEXT` holds text of any length (`VARCHAR(n)` is text with a maximum length). `NUMERIC(10, 2)` holds exact decimals, which is right for money. `DATE` holds a calendar date.
- `PRIMARY KEY` makes the column the row's identifier: every value must be present and unique.
- `NOT NULL` makes a column **required**: the database rejects a row without a value for it.
- A column without `NOT NULL`, like `city`, is optional.
- A table name must be unique in the database; creating a table that already exists is an error.

## Worked examples

Each example uses the practice database. Try them in any question's editor, then change them and predict what will happen before you run them.

**Example 1: the newest employees in one department.**

```sql
SELECT first_name, last_name, hire_date
FROM employees
WHERE department_id = 3
ORDER BY hire_date DESC
LIMIT 2;
```

`WHERE` keeps only department 3, `ORDER BY hire_date DESC` puts the most recent hire first, and `LIMIT 2` keeps the top two. The clauses run in a logical order: pick the table, filter, sort, then cut off.

**Example 2: a pattern plus a range.**

```sql
SELECT first_name, last_name, salary
FROM employees
WHERE last_name LIKE 'S%'
  AND salary BETWEEN 50000 AND 100000;
```

Both conditions must hold: the last name starts with S, and the salary is from 50,000 to 100,000 inclusive. Splitting conditions across lines doesn't change the meaning; it just makes them easier to read.

**Example 3: finding missing values.**

```sql
SELECT first_name, last_name
FROM employees
WHERE manager_id IS NULL;
```

This lists employees with no manager. Writing `manager_id = NULL` instead would return nothing at all, with no error, which makes it an easy mistake to miss.

**Example 4: renaming a calculated column.**

```sql
SELECT first_name, last_name, salary / 12 AS monthly_salary
FROM employees
ORDER BY monthly_salary DESC;
```

`salary / 12` is calculated for each row, and `AS monthly_salary` names the result. `ORDER BY` can use the alias.

**Example 5: a careful change.**

```sql
SELECT employee_id, first_name, salary FROM employees WHERE employee_id = 10;
UPDATE employees SET salary = salary + 2500 WHERE employee_id = 10;
SELECT employee_id, first_name, salary FROM employees WHERE employee_id = 10;
```

Look first, change, then look again to confirm. In the editor, you'll see the result of each statement that returns rows.

## Common mistakes

- **Quoting numbers or writing thousands separators.** `salary > '80,000'` is an error, and `salary > 80,000` is a different error. Write `salary > 80000`.
- **Double quotes around text.** `WHERE last_name = "Shah"` makes PostgreSQL look for a *column* named Shah. Text values use single quotes: `'Shah'`.
- **Testing NULL with `=`.** `= NULL` and `<> NULL` never match anything. Use `IS NULL` and `IS NOT NULL`.
- **Mixing AND and OR without parentheses.** `AND` binds first, so `a OR b AND c` means `a OR (b AND c)`. When in doubt, add parentheses.
- **Using `LIMIT` without `ORDER BY`.** You get *some* rows, not the *first* ones by any measure you chose.
- **Forgetting `%` in a LIKE pattern.** `LIKE 'A'` matches only the exact text "A". Use `LIKE 'A%'` for "starts with A".
- **Assuming LIKE ignores case.** `LIKE 'a%'` doesn't match "Amara". Use the right case or `ILIKE`.
- **Off-by-one dates.** "On or after" is `>=`; "after" is `>`. `BETWEEN` includes both ends.
- **UPDATE or DELETE without WHERE.** It changes every row. Run the matching `SELECT` first.
- **Clauses in the wrong order.** It's always `SELECT … FROM … WHERE … ORDER BY … LIMIT`.
- **Forgetting the semicolon between statements.** Two statements without a `;` between them are read as one broken statement.

## What you should be able to do afterward

When you finish the Easy level, you should be able to:

- Return chosen columns, or every column, from a table
- Rename an output column with `AS`
- Filter rows by numbers, text and dates, using comparison operators, `BETWEEN`, `IN` and `LIKE`
- Combine two or more conditions correctly with `AND` and `OR`
- Find rows where a value is missing, using `IS NULL`
- Sort results in either direction and return the top N rows
- List the distinct values in a column
- Insert, update and delete specific rows, checking the affected rows first
- Create a table with a primary key and a required column
