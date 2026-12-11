## Detailed lesson notes: grouping, subqueries and sets

### Aggregate functions

An aggregate turns many rows into one value:

| Function | Result |
| --- | --- |
| `COUNT(*)` | number of rows |
| `COUNT(column)` | number of rows where that column is **not** NULL |
| `SUM(column)` | total |
| `AVG(column)` | average |
| `MIN(column)` / `MAX(column)` | smallest / largest |

```sql
SELECT COUNT(*) AS employees, AVG(salary) AS average_salary
FROM employees;
```

All aggregates except `COUNT(*)` ignore NULLs.

### GROUP BY

`GROUP BY` splits the rows into groups and computes the aggregates once per group:

```sql
SELECT d.department_name, COUNT(*) AS employee_count, SUM(e.salary) AS total_payroll
FROM employees e
JOIN departments d ON d.department_id = e.department_id
GROUP BY d.department_id, d.department_name;
```

The rule: every column in `SELECT` must either be in `GROUP BY` or be inside an aggregate. `SELECT department_name, first_name … GROUP BY department_name` is an error, because a department has many first names and PostgreSQL can't know which one to show.

Grouping by the ID as well as the name is a good habit, because two departments could share a name.

```figure sql-group-by
```

### COUNT(*) versus COUNT(column) with LEFT JOIN

This is the most important detail of the level. To count employees in **every** department:

```sql
SELECT d.department_name, COUNT(e.employee_id) AS employee_count
FROM departments d
LEFT JOIN employees e ON e.department_id = d.department_id
GROUP BY d.department_id, d.department_name;
```

Research has no employees, but the LEFT JOIN still gives it one row, with `e.employee_id` NULL. `COUNT(*)` counts that row and reports **1**. `COUNT(e.employee_id)` skips the NULL and reports **0**, which is correct.

Similarly, `SUM` over no values is NULL, not 0. Wrap it: `COALESCE(SUM(ep.hours_worked), 0)`. `COALESCE(a, b)` returns the first argument that is not NULL.

### HAVING: filtering groups

`WHERE` filters rows **before** grouping; `HAVING` filters groups **after** the aggregates are computed:

```sql
SELECT d.department_name, SUM(e.salary) AS total_payroll
FROM employees e
JOIN departments d ON d.department_id = e.department_id
WHERE e.hire_date >= DATE '2020-01-01'   -- rows
GROUP BY d.department_id, d.department_name
HAVING SUM(e.salary) > 150000;           -- groups
```

You can't use an aggregate in `WHERE` (`WHERE SUM(salary) > …` is an error). Repeat the aggregate in `HAVING`; most databases, PostgreSQL included, don't let you refer to the `SELECT` alias there.

The full order in which a query is evaluated is: `FROM`/`JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`.

```figure sql-query-order
```

### ROUND

`AVG` of whole numbers can produce long decimals such as 81733.333333333333. `ROUND(value, 2)` rounds to two decimal places:

```sql
SELECT ROUND(AVG(salary), 2) AS avg_salary FROM employees;
```

### Subqueries as values

A query in parentheses that returns one value can be used wherever a value can:

```sql
SELECT first_name, last_name, salary
FROM employees
WHERE salary > (SELECT AVG(salary) FROM employees);
```

PostgreSQL runs the inner query first and compares each salary to its result. A subquery can also return a list for `IN`:

```sql
SELECT first_name, last_name
FROM employees
WHERE department_id IN (SELECT department_id FROM departments WHERE location = 'Seattle');
```

### UNION

`UNION` stacks the results of two queries and removes duplicate rows. `UNION ALL` keeps duplicates. Both queries must return the same number of columns, with compatible types.

```sql
SELECT e.first_name, e.last_name
FROM employees e JOIN employee_projects ep ON ep.employee_id = e.employee_id
WHERE ep.project_id = 1
UNION
SELECT e.first_name, e.last_name
FROM employees e JOIN employee_projects ep ON ep.employee_id = e.employee_id
WHERE ep.project_id = 3;
```

An employee on both projects appears once. The same result can be written with one query, `WHERE … IN (…)` plus `DISTINCT`.

### Working with dates

- `EXTRACT(YEAR FROM hire_date)` gives the year as a number. `EXTRACT(MONTH …)` and `EXTRACT(DAY …)` work the same way.
- Subtracting two dates gives a whole number of days: `hire_date - DATE '2020-01-01'`.
- `AVG` doesn't work on dates directly. To find an average date, average something numeric (days since a fixed date, or `EXTRACT(EPOCH FROM hire_date)`, the seconds since 1970) and compare with that.

```sql
SELECT EXTRACT(YEAR FROM hire_date) AS hire_year, COUNT(*) AS employee_count
FROM employees
GROUP BY EXTRACT(YEAR FROM hire_date)
ORDER BY hire_year;
```

## Worked examples

**Average hours per assignment on each project, busiest first:**

```sql
SELECT p.project_name, ROUND(AVG(ep.hours_worked), 2) AS avg_hours
FROM projects p
JOIN employee_projects ep ON ep.project_id = p.project_id
GROUP BY p.project_id, p.project_name
ORDER BY avg_hours DESC;
```

**Locations with more than one department:**

```sql
SELECT location, COUNT(*) AS departments
FROM departments
GROUP BY location
HAVING COUNT(*) > 1;
```

**The most recent hire:**

```sql
SELECT first_name, last_name, hire_date
FROM employees
WHERE hire_date = (SELECT MAX(hire_date) FROM employees);
```

## Common mistakes

- **`COUNT(*)` after a LEFT JOIN.** This counts the NULL row for an empty group as 1. Count a column from the right-hand table instead.
- **Columns in `SELECT` that are not grouped.** Add them to `GROUP BY` or wrap them in an aggregate.
- **Aggregates in `WHERE`.** Use `HAVING`.
- **Forgetting `ORDER BY`.** `GROUP BY` does not sort. If the question says "highest to lowest", add `ORDER BY … DESC`.
- **Subqueries that return several rows where one value is expected.** `WHERE salary > (SELECT salary FROM employees)` is an error. Use an aggregate inside, or `IN`, `ANY` or `ALL`.

## What you should be able to do afterward

- Count, sum and average per group, including groups with no rows.
- Filter groups with `HAVING`, and explain how it differs from `WHERE`.
- Compare rows against a value computed by a subquery.
- Combine two result sets with `UNION` and explain how `UNION ALL` differs.
- Group rows by the year of a date.
