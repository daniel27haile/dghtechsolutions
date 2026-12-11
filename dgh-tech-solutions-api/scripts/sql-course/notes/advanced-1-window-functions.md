## Level overview

Welcome to the Advanced level. You can already join tables, group rows and use subqueries. This level adds the tools used in real reporting and analysis work:

- **window functions**, which compute rankings, running totals and comparisons with neighbouring rows while keeping every row;
- **CTEs** (`WITH`), which break a complicated query into named steps;
- **CASE** and **FILTER**, for conditional values and conditional counts;
- **ordered-set aggregates** such as the median;
- **date arithmetic** with intervals;
- **indexes** and **query plans** (`EXPLAIN`), which show how PostgreSQL actually runs your query.

The database is the same four tables as in Medium: `employees`, `departments`, `projects` and `employee_projects`.

## What you will learn

- What a window function is and how it differs from `GROUP BY`
- `OVER (PARTITION BY … ORDER BY …)`
- Ranking with `ROW_NUMBER`, `RANK` and `DENSE_RANK`
- Aggregates as window functions: per-group averages and totals on every row
- Running and cumulative totals
- Looking at the previous or next row with `LAG` and `LEAD`
- "Top N per group" queries
- Common table expressions (`WITH`)
- `CASE` expressions and `FILTER` clauses
- `PERCENTILE_CONT` and the median
- `age()`, intervals and `EXTRACT`
- Creating an index, and reading `EXPLAIN` and `EXPLAIN ANALYZE` output

## Detailed lesson notes: window functions

### The idea

`GROUP BY` collapses each group to one row. Often you want the group's figure **next to** each row instead: "each salary, and the department average". A window function does that. It looks at a set of related rows, its *window*, and returns one value for every row, without removing any.

```sql
SELECT first_name, department_id, salary,
       AVG(salary) OVER (PARTITION BY department_id) AS department_avg
FROM employees;
```

Every employee is still there; each one carries their department's average.

```figure sql-window
```

### OVER, PARTITION BY and ORDER BY

`OVER (…)` is what turns a function into a window function. Inside it:

- `PARTITION BY column` splits the rows into groups. The function is computed separately in each, and numbering restarts. Leave it out and the whole result is one window.
- `ORDER BY column` orders the rows **inside** each partition. This matters for ranking, for `LAG`/`LEAD`, and for aggregates: with `ORDER BY`, `SUM` becomes a running total.

`OVER ()` with nothing inside means "all rows". `SUM(salary) OVER ()` is the company payroll on every row.

### Ranking functions

```sql
SELECT first_name, department_id, salary,
       ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC) AS row_num,
       RANK()       OVER (PARTITION BY department_id ORDER BY salary DESC) AS rnk,
       DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS dense_rnk
FROM employees;
```

They differ only when there are ties. For salaries 100, 90, 90, 80:

| salary | ROW_NUMBER | RANK | DENSE_RANK |
| --- | --- | --- | --- |
| 100 | 1 | 1 | 1 |
| 90 | 2 | 2 | 2 |
| 90 | 3 | 2 | 2 |
| 80 | 4 | 4 | 3 |

`ROW_NUMBER` always counts 1, 2, 3; `RANK` leaves a gap after a tie; `DENSE_RANK` doesn't. In the practice data every salary is unique, so all three agree, but in real data the choice matters.

### Top N per group

You can't use a window function in `WHERE`, because `WHERE` runs before the window functions are computed. Compute the rank in a subquery or CTE, then filter outside:

```sql
WITH ranked AS (
  SELECT first_name, department_id, salary,
         ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rn
  FROM employees
)
SELECT first_name, department_id, salary
FROM ranked
WHERE rn <= 2;   -- the top two earners in each department
```

`rn = 1` gives the top earner and `rn = 2` the second. PostgreSQL also has a shortcut for "first row per group": `SELECT DISTINCT ON (department_id) … ORDER BY department_id, salary DESC`.

### Running and cumulative totals

When an aggregate's window has `ORDER BY`, the window grows row by row: it covers every row from the start of the partition up to the current one.

```sql
SELECT employee_id, project_id, hours_worked,
       SUM(hours_worked) OVER (PARTITION BY employee_id ORDER BY project_id) AS running_hours
FROM employee_projects;
```

If two rows have the same `ORDER BY` value, they are added together in one step (they are "peers"). Order by something unique if you want strictly one row at a time.

### LAG and LEAD

`LAG(column)` reads the value from the previous row in the window; `LEAD(column)` reads the next one. At the edge there is no such row, and the result is NULL.

```sql
SELECT first_name, department_id, salary,
       salary - LAG(salary) OVER (PARTITION BY department_id ORDER BY salary) AS gap_from_previous
FROM employees;
```

`LAG(salary, 2)` goes back two rows, and `LAG(salary, 1, 0)` returns 0 instead of NULL at the edge.

### Percentages of a total

Combine a row's value with a window total:

```sql
SELECT first_name, department_id, salary,
       ROUND(salary * 100.0 / SUM(salary) OVER (PARTITION BY department_id), 2) AS pct_of_department
FROM employees;
```

Watch out for integer division: if both sides are whole-number types (`INTEGER`, `BIGINT`), `7 / 2` is `3`. Multiplying by `100.0`, a decimal, makes the whole expression decimal.

Window functions also work after `GROUP BY`. They see the grouped rows, so `SUM(SUM(hours_worked)) OVER ()` is the grand total of the per-group totals.

## Worked examples

**Each employee's salary next to the highest salary in their department:**

```sql
SELECT first_name, department_id, salary,
       MAX(salary) OVER (PARTITION BY department_id) AS top_salary_in_department
FROM employees
WHERE department_id IS NOT NULL;
```

**The three most recent hires in the company, numbered:**

```sql
SELECT *
FROM (
  SELECT first_name, hire_date, ROW_NUMBER() OVER (ORDER BY hire_date DESC) AS n
  FROM employees
) recent
WHERE n <= 3;
```

**Days between each hire and the previous hire:**

```sql
SELECT first_name, hire_date,
       hire_date - LAG(hire_date) OVER (ORDER BY hire_date) AS days_since_previous_hire
FROM employees;
```

## Common mistakes

- **Filtering on a window function in `WHERE`.** Wrap the query in a CTE or subquery first.
- **Forgetting `PARTITION BY`.** The ranking or total then runs across the whole company instead of per department.
- **Wrong direction in `ORDER BY`.** For "highest first", the window needs `ORDER BY salary DESC`.
- **Expecting a running total without `ORDER BY`.** Without it, `SUM(…) OVER (PARTITION BY …)` is the group total on every row.
- **Integer division in percentages.** Use `100.0`, or cast with `::numeric`.

## What you should be able to do afterward

- Explain how a window function differs from `GROUP BY`.
- Rank rows within groups, and pick the right ranking function for ties.
- Write "top N per group" queries.
- Compute group averages, totals and percentages on every row.
- Write running totals, and compare a row with the previous one using `LAG`.
