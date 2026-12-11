## Level overview

Welcome to the Medium level. In the Easy level every question was answered from one table. Real questions rarely are: "which department does each employee work in?" needs `employees` **and** `departments`. This level teaches you to combine tables, summarise groups of rows, and use the result of one query inside another.

The practice database is the same one you used in Easy, now with all four tables:

- `employees`: `employee_id`, `first_name`, `last_name`, `email`, `department_id`, `salary`, `hire_date`, `manager_id`
- `departments`: `department_id`, `department_name`, `location`
- `projects`: `project_id`, `project_name`, `department_id`, `start_date`, `budget`
- `employee_projects`: `employee_id`, `project_id`, `hours_worked`, `assigned_date`

The tables are linked by matching ID columns. `employees.department_id` holds a `departments.department_id`; `employee_projects` links employees to projects, with one row per employee per project; `employees.manager_id` holds the `employee_id` of another employee.

The data has some deliberate gaps, because handling them is what most Medium questions are really about:

- two employees have no department (`department_id` is NULL);
- the Research department has no employees;
- one project has nobody assigned to it;
- several employees work on no project at all.

## What you will learn

- How to combine tables with `JOIN … ON`
- The difference between an inner join and a `LEFT JOIN`, and when each is right
- How to join three tables, and how to join a table to itself
- How to find rows that have **no** match (anti-joins and `NOT EXISTS`)
- How to summarise with `GROUP BY` and aggregates (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`)
- How to filter groups with `HAVING`
- How to use a subquery as a value
- How to combine results with `UNION`
- How to group by part of a date, such as the year

## Detailed lesson notes: joins

### Why joins exist

Look at one employee row:

```sql
SELECT first_name, last_name, department_id
FROM employees
WHERE employee_id = 1;
```

You get a `department_id` such as `1`, not the name "Engineering". The name is stored once, in `departments`, and every employee just points at it. This avoids repeating "Engineering" on many rows and having to fix all of them if it is renamed. A **join** follows those pointers back to the data.

### Inner join

```sql
SELECT e.first_name, e.last_name, d.department_name
FROM employees e
JOIN departments d ON d.department_id = e.department_id;
```

- `employees e` gives the table a short alias, `e`. You then write `e.first_name` to say which table a column comes from. This is required when both tables have a column with the same name, such as `department_id`, and it makes every query easier to read.
- `JOIN departments d ON …` says which rows belong together: an employee row and a department row are paired when the condition is true.
- `JOIN` on its own means `INNER JOIN`. It keeps only pairs that match. An employee with no department matches no department row, so it **disappears** from the result, and so does a department with no employees.

You can picture an inner join as: for every employee, find the department rows where the `ON` condition is true, and output one combined row for each.

### LEFT JOIN: keep rows without a match

Often "every department" really means every one, including empty departments. A `LEFT JOIN` keeps every row from the table on the **left** (written first). When there is no match on the right, the right-hand columns are NULL.

```sql
SELECT d.department_name, e.first_name
FROM departments d
LEFT JOIN employees e ON e.department_id = d.department_id;
```

Research appears once, with `first_name` NULL. The order matters: `departments LEFT JOIN employees` keeps every department, while `employees LEFT JOIN departments` keeps every employee.

There is also `RIGHT JOIN`, the mirror image, and `FULL JOIN`, which keeps unmatched rows from both sides. Most people just write the joins as LEFT JOINs and put the table they want to keep first.

```figure sql-joins
```

### Joining three tables

The link between employees and projects goes through `employee_projects`. Join one step at a time:

```sql
SELECT e.first_name, e.last_name, p.project_name
FROM employees e
JOIN employee_projects ep ON ep.employee_id = e.employee_id
JOIN projects p ON p.project_id = ep.project_id;
```

Each `JOIN` adds one more table to the rows built so far. You can then filter with `WHERE p.project_name = '…'` like any other column.

### Self-join

`manager_id` points at another row of the **same** table. To show a manager's name, join `employees` to itself under two aliases:

```sql
SELECT e.first_name, m.first_name AS manager_first_name
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.manager_id;
```

Read `e` as "the employee" and `m` as "their manager". A LEFT JOIN keeps employees who have no manager, with NULL manager names. Give the manager's columns aliases, because otherwise the result has two columns both called `first_name`.

### Finding rows with no match

"Projects with no employees" and "employees with no projects" are anti-joins: you want rows on one side that have **no** partner on the other. There are two common ways to write one.

`NOT EXISTS` says what you mean directly:

```sql
SELECT p.project_name
FROM projects p
WHERE NOT EXISTS (
  SELECT 1 FROM employee_projects ep WHERE ep.project_id = p.project_id
);
```

A LEFT JOIN, keeping only the rows where the right side came back empty:

```sql
SELECT p.project_name
FROM projects p
LEFT JOIN employee_projects ep ON ep.project_id = p.project_id
WHERE ep.project_id IS NULL;
```

`NOT IN (SELECT …)` also works, but be careful with it: if the subquery returns even one NULL, `NOT IN` returns no rows at all. Prefer `NOT EXISTS`.

## Worked examples

**Every employee with their department city, including employees without a department:**

```sql
SELECT e.first_name, e.last_name, d.location
FROM employees e
LEFT JOIN departments d ON d.department_id = e.department_id;
```

**Projects together with the department that owns them:**

```sql
SELECT p.project_name, d.department_name
FROM projects p
JOIN departments d ON d.department_id = p.department_id;
```

**Employees who work on a project owned by a department other than their own:**

```sql
SELECT DISTINCT e.first_name, e.last_name
FROM employees e
JOIN employee_projects ep ON ep.employee_id = e.employee_id
JOIN projects p ON p.project_id = ep.project_id
WHERE p.department_id <> e.department_id;
```

`DISTINCT` is needed because an employee on two such projects would otherwise appear twice.

## Common mistakes

- **Forgetting the `ON` condition, or writing it wrong.** `FROM employees, departments` with no condition pairs every employee with every department (24 × 6 = 144 rows). If a result has far more rows than you expect, check your join conditions.
- **Using an inner join when the question says "every" or "including".** Empty departments and unassigned employees vanish silently. Ask yourself which rows you must keep.
- **Filtering the right-hand table in `WHERE` after a LEFT JOIN.** `WHERE d.location = 'Boston'` removes the NULL rows the LEFT JOIN kept. Put such conditions in the `ON` clause if you want to keep unmatched rows.
- **Ambiguous column names.** `SELECT department_id FROM employees e JOIN departments d …` is an error, because both tables have that column. Prefix it: `e.department_id`.
- **Duplicates from one-to-many joins.** Joining employees to `employee_projects` gives one row per assignment. Use `DISTINCT` or `UNION` when you want each person once.

## What you should be able to do afterward

- Write an inner join between two tables using aliases.
- Decide between `JOIN` and `LEFT JOIN` from the wording of a question.
- Join three tables through a linking table.
- Join a table to itself.
- Find rows without a match using `NOT EXISTS` or a LEFT JOIN with `IS NULL`.
