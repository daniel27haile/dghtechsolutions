## Level overview

Welcome to the Easy level. By the end of it you will be able to ask a database questions and get exact answers back, and to make small, careful changes to the data.

SQL (Structured Query Language) is the language used to talk to relational databases. Almost every company stores its important data, such as customers, orders, employees and payments, in a relational database, and SQL is how people read and change that data. The same core SQL works in PostgreSQL, MySQL, SQL Server, SQLite and others. These questions use **PostgreSQL**, and every example is valid PostgreSQL.

You don't need any programming experience. Each idea is explained before it is used, and each level builds on the one before it: Easy, then Medium, then Advanced. The Easy level covers the foundations: reading data, filtering it, sorting it, and making simple changes to it.

## What you will learn

- What tables, rows and columns are, and how the practice database is organised
- How to read data with `SELECT` and `FROM`
- How to rename output columns with aliases (`AS`)
- How to filter rows with `WHERE` and comparison operators (`=`, `<>`, `>`, `>=`, `<`, `<=`)
- How to combine conditions with `AND`, `OR` and `NOT`, and how to group them with parentheses
- How to use `BETWEEN`, `IN` and `LIKE` for ranges, lists and text patterns
- What `NULL` means, and why you test it with `IS NULL` instead of `= NULL`
- How to sort with `ORDER BY` and keep only the first rows with `LIMIT`
- How to remove duplicate values with `DISTINCT`
- How to change data with `INSERT`, `UPDATE` and `DELETE`, safely
- How to create a table with `CREATE TABLE`, a primary key and a required column

## Detailed lesson notes: reading data

### Tables, rows and columns

A relational database stores data in **tables**. A table looks like a spreadsheet:

- Each **column** has a name and a data type, such as text, a whole number, a decimal number or a date. Every value in a column has that type.
- Each **row** is one record: one employee, one department, one project.
- A **primary key** is a column (or set of columns) whose value is unique for every row, so it identifies exactly one row. In `employees` the primary key is `employee_id`.
- A **foreign key** is a column that points at the primary key of another table. `employees.department_id` points at `departments.department_id`, which links each employee to a department. The database refuses values that don't match a real department.

```figure sql-table
```

### The practice database

Every question in this folder runs against the same small company database. It is rebuilt from scratch every time you click **Run** or **Run tests**, so you can't break anything permanently: any change you make disappears on the next run.

- `departments` (6 rows): `department_id`, `department_name`, `location`
- `employees` (24 rows): `employee_id`, `first_name`, `last_name`, `email`, `department_id`, `salary`, `hire_date`, `manager_id`
- `projects` (9 rows): `project_id`, `project_name`, `department_id`, `start_date`, `budget`
- `employee_projects` (30 rows): `employee_id`, `project_id`, `hours_worked`, `assigned_date`

A few details you'll rely on:

- `salary` and `budget` are decimal numbers (`NUMERIC`). `hire_date`, `start_date` and `assigned_date` are dates (`DATE`).
- `manager_id` is the `employee_id` of the employee's manager, so it points back into the same table. Employees at the top have no manager.
- Two employees have no department yet (their `department_id` is empty), and one department has no employees. The Medium level uses these on purpose.

The Easy questions use the `employees` table, plus a `departments` table you create yourself. The Medium level brings in the others.

### SELECT and FROM

A query that reads data starts with `SELECT`. It names the columns you want, then `FROM` names the table:

```sql
SELECT first_name, last_name
FROM employees;
```

- Separate column names with commas. The result shows the columns in the order you list them.
- `SELECT *` means "every column": `SELECT * FROM employees;` returns the whole table. It's handy for exploring; in real code, list the columns you need.
- End each statement with a semicolon (`;`). When you write several statements in one file, the semicolon separates them.
- SQL keywords are not case-sensitive: `select` and `SELECT` are the same. Writing keywords in capitals is a common convention that makes queries easier to read.
- Line breaks and indentation don't matter to the database. Put each clause on its own line so queries stay readable as they grow.

### Column aliases with AS

An **alias** gives an output column a different name. It changes only the result, never the table:

```sql
SELECT first_name, salary AS annual_salary
FROM employees;
```

The result's second column is called `annual_salary`. Aliases are useful when a name isn't clear, and essential later when a column is calculated, such as `salary / 12 AS monthly_salary`. Use plain lowercase names with underscores; if an alias contains spaces or capitals it needs double quotes (`AS "Annual Salary"`), which is easy to get wrong.

### Filtering rows with WHERE

`WHERE` keeps only the rows for which a condition is true. It comes after `FROM`:

```sql
SELECT first_name, last_name, salary
FROM employees
WHERE salary > 100000;
```

Comparison operators:

- `=` equal to, and `<>` (or `!=`) not equal to
- `>` greater than, and `>=` greater than or equal to
- `<` less than, and `<=` less than or equal to

How to write values:

- **Numbers** are written plainly, with no quotes and no thousands separators: `100000`, not `'100,000'`.
- **Text** goes in single quotes: `WHERE last_name = 'Shah'`. Text comparisons are case-sensitive, so `'shah'` would not match.
- **Dates** go in single quotes in `YYYY-MM-DD` form: `WHERE hire_date >= '2023-01-01'`. PostgreSQL compares dates by calendar order, so "on or after 1 January 2023" is `>= '2023-01-01'` and "after 1 January 2023" is `> '2023-01-01'`.
- Double quotes are for names (of columns or tables), never for text values.

### Combining conditions: AND, OR, NOT

- `AND`: both conditions must be true.
- `OR`: at least one condition must be true.
- `NOT`: reverses a condition.

```sql
SELECT first_name, last_name, salary, department_id
FROM employees
WHERE department_id = 1 AND salary < 80000;
```

`AND` is evaluated before `OR`, just as multiplication comes before addition. When you mix them, add parentheses to say what you mean:

```sql
-- Department 1 or 4, and earning over 90,000
WHERE (department_id = 1 OR department_id = 4) AND salary > 90000
```

Without the parentheses, that condition would mean "department 1, or (department 4 and over 90,000)", which returns different rows.

### Ranges and lists: BETWEEN and IN

`BETWEEN low AND high` keeps values in a range, **including both ends**:

```sql
WHERE salary BETWEEN 50000 AND 60000
-- the same as: salary >= 50000 AND salary <= 60000
```

`IN (...)` keeps values that match any item in a list. It's a shorter way to write several `OR`s on one column:

```sql
WHERE department_id IN (4, 5)
-- the same as: department_id = 4 OR department_id = 5
```

Both can be reversed: `NOT BETWEEN`, `NOT IN`.

### Text patterns: LIKE

`LIKE` matches text against a pattern with two wildcards:

- `%` matches any number of characters, including none.
- `_` matches exactly one character.

```sql
WHERE last_name LIKE 'B%'        -- starts with B
WHERE email LIKE '%@dghcorp.com' -- ends with @dghcorp.com
WHERE first_name LIKE '%an%'     -- contains "an" anywhere
WHERE first_name LIKE '_e%'      -- second letter is e
```

`LIKE` is case-sensitive. PostgreSQL also has `ILIKE`, which ignores case: `first_name ILIKE 'a%'` matches both "Amara" and "amara".

### NULL: the missing value

`NULL` means "no value" or "unknown". It isn't zero and it isn't an empty string. In the practice database, an employee with no department has `department_id` set to `NULL`.

Any comparison with `NULL` gives "unknown", which `WHERE` treats as false. So `WHERE department_id = NULL` returns **no rows**, even when there are NULLs. Use the special operators instead:

```sql
WHERE department_id IS NULL      -- the value is missing
WHERE department_id IS NOT NULL  -- the value is present
```

NULLs also affect `<>`: `WHERE department_id <> 1` does **not** return employees whose department is NULL, because "is NULL different from 1?" is unknown, not true.

The next note continues with sorting, limiting, removing duplicates, changing data, and creating tables.

```figure sql-null
```
