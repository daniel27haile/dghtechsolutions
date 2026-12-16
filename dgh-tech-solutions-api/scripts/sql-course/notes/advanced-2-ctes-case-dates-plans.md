## Detailed lesson notes: CTEs, conditional logic, dates and query plans

### Common table expressions (WITH)

A CTE gives a query a name so you can use it like a table in the rest of the statement:

```sql
WITH payroll AS (
  SELECT department_id, SUM(salary) AS total_payroll
  FROM employees
  WHERE department_id IS NOT NULL
  GROUP BY department_id
)
SELECT d.department_name, p.total_payroll
FROM payroll p
JOIN departments d ON d.department_id = p.department_id
WHERE p.total_payroll > 150000;
```

Why use one?

- **Readability.** Each step has a name and is written in the order you think it: first compute payroll, then filter it.
- **Reuse.** A CTE can be referenced more than once, including from a subquery: `WHERE total_hours > (SELECT AVG(total_hours) FROM totals)`.
- **Two-step logic.** Anything that needs a value computed first (a window function, an aggregate of aggregates) is easiest as a CTE followed by a simple query.

Several CTEs are separated by commas, and later ones can use earlier ones:

```sql
WITH totals AS (
  SELECT employee_id, SUM(hours_worked) AS total_hours
  FROM employee_projects
  GROUP BY employee_id
),
average AS (
  SELECT AVG(total_hours) AS avg_hours FROM totals
)
SELECT t.employee_id, t.total_hours
FROM totals t, average a
WHERE t.total_hours > a.avg_hours;
```

### CASE expressions

`CASE` produces a value based on conditions, like if/else:

```sql
SELECT first_name, salary,
       CASE
         WHEN salary >= 100000 THEN 'Senior'
         WHEN salary >= 75000  THEN 'Mid'
         ELSE 'Junior'
       END AS level
FROM employees;
```

The conditions are checked **in order** and the first true one wins, so put the most restrictive first. Without `ELSE`, unmatched rows get NULL. `CASE` works anywhere a value does: in `SELECT`, `ORDER BY`, `GROUP BY`, even inside an aggregate.

### Conditional aggregates with FILTER

To count several subsets in one pass, add `FILTER (WHERE …)` to an aggregate:

```sql
SELECT COUNT(*)                                  AS everyone,
       COUNT(*) FILTER (WHERE salary >= 100000)  AS six_figures,
       AVG(salary) FILTER (WHERE department_id = 1) AS engineering_avg
FROM employees;
```

Each aggregate only sees the rows its filter allows. In other databases the same thing is written `SUM(CASE WHEN … THEN 1 ELSE 0 END)`; `FILTER` is the clearer PostgreSQL form.

### Ordered-set aggregates: the median

The average is pulled up by a few very high salaries. The **median**, the middle value, isn't. PostgreSQL computes it with an ordered-set aggregate, which needs its input sorted, given in `WITHIN GROUP (ORDER BY …)`:

```sql
SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY salary) AS median_salary
FROM employees;
```

- `PERCENTILE_CONT(0.5)` interpolates: with an even number of rows, it returns the halfway point between the two middle values.
- `PERCENTILE_DISC(0.5)` always returns an actual value from the data (the lower of the two middle values).
- Other fractions give other percentiles, for example `PERCENTILE_CONT(0.9)` for the 90th percentile.
- `MODE() WITHIN GROUP (ORDER BY x)` returns the most common value.

### Dates and intervals

- `CURRENT_DATE` is today's date.
- `date - date` gives a whole number of **days**.
- `age(later, earlier)` gives an **interval** in years, months and days, for example `3 years 4 mons 12 days`. `age(date)` on its own means `age(CURRENT_DATE, date)`.
- `EXTRACT(YEAR FROM interval)` and `EXTRACT(MONTH FROM interval)` pull out the parts. Complete months = years × 12 + months.
- You can add intervals to dates: `hire_date + INTERVAL '90 days'`, `CURRENT_DATE - INTERVAL '1 year'`.
- `date_trunc('month', hire_date)` rounds a date down to the start of its month, which is useful for grouping by month.

```sql
SELECT first_name, hire_date,
       age(CURRENT_DATE, hire_date) AS time_here,
       (EXTRACT(YEAR FROM age(CURRENT_DATE, hire_date)) * 12
        + EXTRACT(MONTH FROM age(CURRENT_DATE, hire_date)))::int AS months_here
FROM employees;
```

`::int` is a cast, which converts a value to another type. `CAST(x AS integer)` is the standard spelling of the same thing.

### Indexes

Without an index, finding rows means reading the whole table: a **sequential scan**. An index is a separate, sorted structure (by default a B-tree) that lets PostgreSQL jump straight to matching rows, the way a book's index lets you skip to a page.

```sql
CREATE INDEX idx_employees_hire_date ON employees (hire_date);
```

- Indexes speed up `WHERE`, `JOIN … ON` and `ORDER BY` on the indexed column(s) when only a small part of a large table matches.
- They cost space, and they slow down every `INSERT`, `UPDATE` and `DELETE`, because the index must be updated too. Don't index everything.
- Primary keys and `UNIQUE` columns get an index automatically.
- `DROP INDEX idx_employees_hire_date;` removes one.

```figure sql-index
```

### Reading query plans: EXPLAIN

`EXPLAIN` shows the plan PostgreSQL has chosen for a query, without running it:

```sql
EXPLAIN
SELECT * FROM employees WHERE hire_date > DATE '2024-01-01';
```

```sql
Seq Scan on employees  (cost=0.00..1.30 rows=8 width=...)
  Filter: (hire_date > '2024-01-01'::date)
```

- Each line is a step (a **node**). Indented nodes feed their results to the node above them, so read from the innermost outwards.
- `Seq Scan` reads every row; `Index Scan` or `Bitmap Index Scan` uses an index.
- `cost=start..total` is the planner's estimate in arbitrary units, and `rows=` is how many rows it expects.

**Why isn't my index used?** On a 24-row table, reading everything is cheaper than consulting an index, so the planner correctly picks a sequential scan. Indexes pay off on large tables. To see an index scan on small practice data, you can run `SET enable_seqscan = off;` first. That is only for experimenting, never for real use.

### EXPLAIN ANALYZE

`EXPLAIN ANALYZE` **runs** the query and adds what actually happened:

```sql
EXPLAIN ANALYZE
SELECT e.first_name, d.department_name
FROM employees e
JOIN departments d ON d.department_id = e.department_id
WHERE e.salary > 70000;
```

- Each node shows `actual time=…` (milliseconds) and `rows=…`, the real count. Compare it with the estimate: a big difference means the planner's statistics are off.
- Join nodes show the join method the planner chose: **Hash Join** (builds a hash table of one side), **Nested Loop** (for each row on one side, look up the other) or **Merge Join** (walks two sorted inputs together).
- Because it really runs the statement, `EXPLAIN ANALYZE` on an `UPDATE` or `DELETE` changes data. Wrap it in `BEGIN; … ROLLBACK;` if you need to analyze one.

## Worked examples

**Count and average salary per salary band:**

```sql
SELECT CASE WHEN salary >= 90000 THEN 'High' WHEN salary >= 70000 THEN 'Medium' ELSE 'Entry' END AS band,
       COUNT(*) AS employees,
       ROUND(AVG(salary), 2) AS avg_salary
FROM employees
GROUP BY band
ORDER BY avg_salary DESC;
```

**Employees approaching their next work anniversary within 30 days:**

```sql
SELECT first_name, hire_date
FROM employees
WHERE hire_date + (EXTRACT(YEAR FROM age(CURRENT_DATE, hire_date)) + 1) * INTERVAL '1 year'
      <= CURRENT_DATE + INTERVAL '30 days';
```

**Median salary per department:**

```sql
SELECT d.department_name,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY e.salary) AS median_salary
FROM employees e
JOIN departments d ON d.department_id = e.department_id
GROUP BY d.department_id, d.department_name;
```

## Common mistakes

- **`CASE` conditions in the wrong order.** If `salary >= 70000` comes first, nobody is ever "High".
- **Averaging the wrong thing.** "Average employee hours" means the average of per-employee totals, not of individual assignment rows. Total first (in a CTE), then average.
- **Treating `date - date` as months.** It gives days. Use `age()` for calendar months and years.
- **Concluding an index is useless from a tiny table.** The planner's choice depends on table size and statistics.
- **Running `EXPLAIN ANALYZE` on a data change** without a transaction to roll it back.

## What you should be able to do afterward

- Structure a multi-step query with one or more CTEs.
- Classify rows with `CASE` and count subsets with `FILTER`.
- Compute a median and other percentiles.
- Work with `age()`, intervals and `EXTRACT`.
- Create an index and say when it helps and what it costs.
- Read an `EXPLAIN` / `EXPLAIN ANALYZE` plan: scan types, join methods, estimated versus actual rows.
