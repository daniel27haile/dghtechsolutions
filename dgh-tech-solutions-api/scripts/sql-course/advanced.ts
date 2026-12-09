/**
 * The Advanced level: 20 questions — window functions, CTEs, CASE, FILTER, ordered-set
 * aggregates, date arithmetic, indexes and query plans.
 */
import { ASSIGNMENTS, PROJECTS, Employee } from './dataset';
import { columnsTest, customTest, rowCountTest } from './tests';
import {
  Cell, deptName, emps, hoursOf, inDept, projectHours, queryExercise, QuerySpec, round2, sortBy, staffedDepts, sum,
} from './build';
import type { CourseExercise, PracticePart } from './types';

const q = (s: QuerySpec): CourseExercise => queryExercise('Advanced', s);

const payroll = (staff: { salary: number }[]) => sum(staff.map(e => e.salary));
const deptOf = (e: Employee) => staffedDepts.find(d => d.department_id === e.department_id)!;
/** Position of an employee in their department, highest salary first (salaries are unique). */
const salaryRank = (e: Employee) => deptOf(e).staff.filter(x => x.salary > e.salary).length + 1;
const bySalaryAsc = (e: Employee) => sortBy(deptOf(e).staff, x => x.salary);
const base = (e: Employee): Cell[] => [e.first_name, e.last_name, deptName(e.department_id), e.salary];
const BASE_COLS = ['first_name', 'last_name', 'department_name', 'salary'];

const workers = emps.filter(e => hoursOf(e) > 0);
const avgWorkerHours = sum(workers.map(hoursOf)) / workers.length;
const allHours = sum(ASSIGNMENTS.map(a => a.hours_worked));
const sortedSalaries = sortBy(emps, e => e.salary).map(e => e.salary);
const median = (sortedSalaries[sortedSalaries.length / 2 - 1] + sortedSalaries[sortedSalaries.length / 2]) / 2;

const planTests = (what: { analyze: boolean; mustMention: string[]; mentionHint: string; join?: boolean }) => [
  customTest('The last statement is an EXPLAIN', [
    `assert(rows.length > 0 && Object.keys(rows[0]).includes('QUERY PLAN'), 'The last result should be a query plan (a column called QUERY PLAN). Put EXPLAIN${what.analyze ? ' ANALYZE' : ''} in front of your SELECT, as the last statement.');`,
  ].join('\n')),
  customTest('The plan is for the query the question asks for', [
    `const plan = rows.map(r => r['QUERY PLAN']).join('\\n');`,
    `const need = ${JSON.stringify(what.mustMention)};`,
    `assert(need.every(w => plan.includes(w)), '${what.mentionHint.replace(/'/g, "\\'")}');`,
    what.join ? `assert(/Hash Join|Nested Loop|Merge Join/.test(plan), 'The plan has no join step. Join employees to departments in the query you explain.');` : '',
    what.analyze
      ? `assert(plan.includes('actual time'), 'The plan has no "actual time" figures. Use EXPLAIN ANALYZE, which runs the query and measures it.');`
      : '',
  ].filter(Boolean).join('\n')),
];

const exercises: CourseExercise[] = [
  q({
    q: 1, title: 'Rank salaries within each department', slug: 'rank-salaries', topic: 'window-functions',
    question: 'Rank employees by salary within each department.',
    details: ['The highest salary in a department gets rank 1. Include employees that belong to a department.'],
    tables: ['employees', 'departments'],
    cols: [...BASE_COLS, 'salary_rank'],
    expected: inDept.map(e => [...base(e), salaryRank(e)]),
    countHint: 'Every employee with a department should appear once. A window function doesn\'t remove rows the way GROUP BY does.',
    rowsHint: 'Some ranks are wrong. Use RANK() OVER (PARTITION BY department ORDER BY salary DESC).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary,\n       RANK() OVER (PARTITION BY e.department_id ORDER BY e.salary DESC) AS salary_rank\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id;',
    hints: [
      'A window function computes a value for each row from a group of related rows, without collapsing them.',
      'PARTITION BY starts the numbering again for each department.',
      'ORDER BY salary DESC inside OVER (…) makes the highest salary rank 1.',
    ],
  }),
  q({
    q: 2, title: 'Salary next to the department average', slug: 'salary-vs-average', topic: 'window-functions',
    question: 'Show each employee\'s salary alongside their department\'s average salary.',
    details: ['Round the department average to two decimal places. Include employees that belong to a department.'],
    tables: ['employees', 'departments'],
    cols: [...BASE_COLS, 'department_avg_salary'],
    expected: inDept.map(e => [...base(e), round2(payroll(deptOf(e).staff), deptOf(e).staff.length)]),
    countHint: 'Every employee with a department should appear once.',
    rowsHint: 'Some averages are wrong. Use ROUND(AVG(salary) OVER (PARTITION BY department_id), 2).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary,\n       ROUND(AVG(e.salary) OVER (PARTITION BY e.department_id), 2) AS department_avg_salary\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id;',
    hints: [
      'AVG(…) OVER (PARTITION BY …) is an aggregate used as a window function: every row keeps its own data.',
      'Without ORDER BY inside OVER, the window is the whole department.',
    ],
  }),
  q({
    q: 3, title: 'Top earner in each department', slug: 'top-earner', topic: 'window-functions',
    question: 'Find the highest-paid employee in each department.',
    tables: ['employees', 'departments'],
    cols: BASE_COLS,
    expected: inDept.filter(e => salaryRank(e) === 1).map(base),
    countHint: 'One employee per department that has employees.',
    rowsHint: 'Not the right employees. Rank salaries per department in a subquery or CTE, then keep rank 1.',
    solution: 'WITH ranked AS (\n  SELECT e.first_name, e.last_name, d.department_name, e.salary,\n         ROW_NUMBER() OVER (PARTITION BY e.department_id ORDER BY e.salary DESC) AS rn\n  FROM employees e\n  JOIN departments d ON d.department_id = e.department_id\n)\nSELECT first_name, last_name, department_name, salary\nFROM ranked\nWHERE rn = 1;',
    hints: [
      'You can\'t use a window function in WHERE directly: compute it in a CTE or subquery first.',
      'Then filter the outer query on the rank or row number.',
      'Leave the helper column out of the final SELECT.',
    ],
  }),
  q({
    q: 4, title: 'Payroll over 150,000 with a CTE', slug: 'cte-payroll', topic: 'cte',
    question: 'Use a CTE to show departments with total payroll greater than 150,000.',
    details: ['The tests check the result. Write it with `WITH … AS (…)` to practise CTEs.'],
    tables: ['departments', 'employees'],
    cols: ['department_name', 'total_payroll'],
    expected: staffedDepts.filter(d => payroll(d.staff) > 150000).map(d => [d.department_name, payroll(d.staff)]),
    countHint: 'Keep departments whose payroll is above 150000.',
    rowsHint: 'The departments or totals are not right. Sum salaries per department in the CTE, then filter in the main query.',
    solution: 'WITH payroll AS (\n  SELECT department_id, SUM(salary) AS total_payroll\n  FROM employees\n  WHERE department_id IS NOT NULL\n  GROUP BY department_id\n)\nSELECT d.department_name, p.total_payroll\nFROM payroll p\nJOIN departments d ON d.department_id = p.department_id\nWHERE p.total_payroll > 150000;',
    hints: [
      'WITH name AS (query) gives a query a name you can use like a table.',
      'Inside the CTE, group and sum; in the main query, filter with an ordinary WHERE.',
    ],
  }),
  q({
    q: 5, title: 'Salary bands', slug: 'salary-bands', topic: 'case',
    question: 'Assign each employee a salary band: High for 90,000 or more, Medium for 70,000 or more, and Entry otherwise.',
    tables: ['employees'],
    cols: ['first_name', 'last_name', 'salary', 'salary_band'],
    expected: emps.map(e => [e.first_name, e.last_name, e.salary, e.salary >= 90000 ? 'High' : e.salary >= 70000 ? 'Medium' : 'Entry']),
    countHint: 'Every employee should appear once.',
    rowsHint: 'Some bands are wrong. CASE checks its WHEN conditions in order: put the 90,000 check first. Band names are High, Medium and Entry.',
    solution: "SELECT first_name, last_name, salary,\n       CASE\n         WHEN salary >= 90000 THEN 'High'\n         WHEN salary >= 70000 THEN 'Medium'\n         ELSE 'Entry'\n       END AS salary_band\nFROM employees;",
    hints: [
      'CASE WHEN condition THEN value … ELSE value END produces a value per row.',
      'The first true WHEN wins, so order the conditions from highest to lowest.',
      '"Or more" means >=.',
    ],
  }),
  q({
    q: 6, title: 'Months at the company', slug: 'months-worked', topic: 'dates',
    question: 'Show how many months each employee has worked at the company.',
    details: [
      'Count **complete** months from `hire_date` to today (`CURRENT_DATE`). `age(CURRENT_DATE, hire_date)` gives an interval such as "3 years 4 mons 12 days": that is 40 complete months.',
      'The answer changes as time passes; the tests work out today\'s answer when they run.',
    ],
    tables: ['employees'],
    cols: ['first_name', 'last_name', 'hire_date', 'months_worked'],
    tests: [
      columnsTest(['first_name', 'last_name', 'hire_date', 'months_worked']),
      rowCountTest(emps.length, 'Every employee should appear once.'),
      customTest('Returns the right number of months', [
        `const want = await query("SELECT first_name, last_name, (EXTRACT(YEAR FROM age(CURRENT_DATE, hire_date)) * 12 + EXTRACT(MONTH FROM age(CURRENT_DATE, hire_date)))::int AS m FROM employees");`,
        `const key = r => r.first_name + ' ' + r.last_name;`,
        `const expected = new Map(want.map(r => [key(r), Number(r.m)]));`,
        `const wrong = rows.filter(r => expected.get(key(r)) !== Number(r.months_worked));`,
        `assert(wrong.length === 0, 'Some month counts are wrong (for example ' + (wrong[0] ? key(wrong[0]) : '') + '). Count complete months: years × 12 + months from age(CURRENT_DATE, hire_date).');`,
      ].join('\n')),
    ],
    solution: 'SELECT first_name, last_name, hire_date,\n       (EXTRACT(YEAR FROM age(CURRENT_DATE, hire_date)) * 12\n        + EXTRACT(MONTH FROM age(CURRENT_DATE, hire_date)))::int AS months_worked\nFROM employees;',
    hints: [
      'age(later, earlier) returns an interval in years, months and days.',
      'EXTRACT(YEAR FROM interval) and EXTRACT(MONTH FROM interval) pull out the parts.',
      '::int turns the result into a whole number.',
    ],
  }),
  q({
    q: 7, title: 'Running total of project hours', slug: 'running-hours', topic: 'window-functions',
    question: 'Show a running total of project hours for each employee, ordered by project ID.',
    details: ['One row per assignment. For each employee, `running_hours` adds up their hours project by project, in project_id order.'],
    tables: ['employee_projects'],
    cols: ['employee_id', 'project_id', 'hours_worked', 'running_hours'],
    expected: ASSIGNMENTS.map(a => [a.employee_id, a.project_id, a.hours_worked,
      sum(ASSIGNMENTS.filter(b => b.employee_id === a.employee_id && b.project_id <= a.project_id).map(b => b.hours_worked))]),
    countHint: 'One row per assignment in employee_projects.',
    rowsHint: 'Some running totals are wrong. Use SUM(hours_worked) OVER (PARTITION BY employee_id ORDER BY project_id).',
    solution: 'SELECT employee_id, project_id, hours_worked,\n       SUM(hours_worked) OVER (PARTITION BY employee_id ORDER BY project_id) AS running_hours\nFROM employee_projects\nORDER BY employee_id, project_id;',
    hints: [
      'Adding ORDER BY inside OVER (…) turns SUM into a running total.',
      'PARTITION BY employee_id restarts the total for each employee.',
    ],
  }),
  q({
    q: 8, title: 'Above their department\'s average', slug: 'above-department-average', topic: 'subquery',
    question: 'Find employees whose salary is above their department\'s average salary.',
    tables: ['employees', 'departments'],
    cols: BASE_COLS,
    expected: inDept.filter(e => e.salary * deptOf(e).staff.length > payroll(deptOf(e).staff)).map(base),
    countHint: 'Compare each salary with the average of that employee\'s own department.',
    rowsHint: 'Not the right employees. The average must be per department: a correlated subquery or AVG(…) OVER (PARTITION BY department_id).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id\nWHERE e.salary > (\n  SELECT AVG(x.salary) FROM employees x WHERE x.department_id = e.department_id\n);',
    hints: [
      'A correlated subquery refers to the outer row (e.department_id) and runs per employee.',
      'Or compute the department average with a window function in a CTE and filter outside.',
    ],
  }),
  q({
    q: 9, title: 'Number employees by salary', slug: 'row-number', topic: 'window-functions',
    question: 'Number employees within each department, ordered from highest salary to lowest.',
    details: ['The highest-paid employee in each department is number 1. Include employees that belong to a department.'],
    tables: ['employees', 'departments'],
    cols: [...BASE_COLS, 'row_num'],
    expected: inDept.map(e => [...base(e), salaryRank(e)]),
    countHint: 'Every employee with a department should appear once.',
    rowsHint: 'Some numbers are wrong. Use ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary,\n       ROW_NUMBER() OVER (PARTITION BY e.department_id ORDER BY e.salary DESC) AS row_num\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id;',
    hints: [
      'ROW_NUMBER() always gives 1, 2, 3… even for ties; RANK() gives tied rows the same number.',
      'PARTITION BY restarts the numbering for each department.',
    ],
  }),
  q({
    q: 10, title: 'Index and EXPLAIN', slug: 'index-explain', topic: 'indexes',
    question: 'Create an index on hire_date, then use EXPLAIN to inspect a query that finds employees hired after January 1, 2024.',
    details: [
      'Write two statements: `CREATE INDEX …` on `employees (hire_date)`, then `EXPLAIN` in front of a `SELECT` that keeps employees with `hire_date > DATE \'2024-01-01\'`.',
      'Read the plan. With only 24 rows PostgreSQL will probably still choose a **Seq Scan**: reading a tiny table is cheaper than using an index. To see the index used, add `SET enable_seqscan = off;` before the EXPLAIN (only for experimenting).',
    ],
    tables: ['employees'],
    tests: [
      customTest('An index on employees (hire_date) exists', [
        `const idx = await query("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'employees'");`,
        `assert(idx.some(r => /\\(hire_date\\)/.test(r.indexdef)), 'There is no index on employees (hire_date). Use CREATE INDEX name ON employees (hire_date);');`,
      ].join('\n')),
      ...planTests({ analyze: false, mustMention: ['hire_date', '2024-01-01'], mentionHint: 'The plan doesn\'t filter on hire_date > 2024-01-01. EXPLAIN the query that finds employees hired after January 1, 2024.' }),
    ],
    solution: "CREATE INDEX idx_employees_hire_date ON employees (hire_date);\n\nEXPLAIN\nSELECT first_name, last_name, hire_date\nFROM employees\nWHERE hire_date > DATE '2024-01-01';",
    hints: [
      'CREATE INDEX index_name ON table (column);',
      'EXPLAIN shows the plan PostgreSQL would use, without running the query.',
      'Look for "Seq Scan" (read every row) or "Index Scan" / "Bitmap Index Scan" (use the index).',
    ],
  }),
  q({
    q: 11, title: 'Difference from the previous salary', slug: 'salary-lag', topic: 'window-functions',
    question: 'Show the salary difference between each employee and the previous employee in their department when ordered by salary.',
    details: ['Order by salary from lowest to highest. The lowest-paid employee in each department has no previous employee, so their difference is empty (NULL).'],
    tables: ['employees', 'departments'],
    cols: [...BASE_COLS, 'salary_difference'],
    expected: inDept.map(e => {
      const list = bySalaryAsc(e);
      const i = list.indexOf(e);
      return [...base(e), i === 0 ? null : e.salary - list[i - 1].salary];
    }),
    countHint: 'Every employee with a department should appear once.',
    rowsHint: 'Some differences are wrong. Use salary - LAG(salary) OVER (PARTITION BY department_id ORDER BY salary).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary,\n       e.salary - LAG(e.salary) OVER (PARTITION BY e.department_id ORDER BY e.salary) AS salary_difference\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id;',
    hints: [
      'LAG(column) reads the value from the previous row in the window.',
      'For the first row there is no previous one, so LAG returns NULL.',
    ],
  }),
  q({
    q: 12, title: 'Share of department payroll', slug: 'payroll-share', topic: 'window-functions',
    question: 'Show each employee\'s salary as a percentage of their department\'s total payroll.',
    details: ['Percentage = salary × 100 ÷ department payroll, rounded to two decimal places (e.g. `22.10`).'],
    tables: ['employees', 'departments'],
    cols: [...BASE_COLS, 'payroll_pct'],
    expected: inDept.map(e => [...base(e), round2(e.salary * 100, payroll(deptOf(e).staff))]),
    countHint: 'Every employee with a department should appear once.',
    rowsHint: 'Some percentages are wrong. Use ROUND(salary * 100 / SUM(salary) OVER (PARTITION BY department_id), 2).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary,\n       ROUND(e.salary * 100 / SUM(e.salary) OVER (PARTITION BY e.department_id), 2) AS payroll_pct\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id;',
    hints: [
      'SUM(salary) OVER (PARTITION BY department_id) is the department total on every row.',
      'Multiply by 100 before dividing, then ROUND to 2 places.',
    ],
  }),
  q({
    q: 13, title: 'Second-highest salary', slug: 'second-highest', topic: 'window-functions',
    question: 'Find the second-highest-paid employee in each department.',
    tables: ['employees', 'departments'],
    cols: BASE_COLS,
    expected: inDept.filter(e => salaryRank(e) === 2).map(base),
    countHint: 'One employee per department that has at least two employees.',
    rowsHint: 'Not the right employees. Rank salaries per department (highest first) and keep rank 2.',
    solution: 'WITH ranked AS (\n  SELECT e.first_name, e.last_name, d.department_name, e.salary,\n         DENSE_RANK() OVER (PARTITION BY e.department_id ORDER BY e.salary DESC) AS r\n  FROM employees e\n  JOIN departments d ON d.department_id = e.department_id\n)\nSELECT first_name, last_name, department_name, salary\nFROM ranked\nWHERE r = 2;',
    hints: [
      'Same pattern as the top earner, keeping position 2.',
      'With ties, DENSE_RANK gives "second-highest salary"; ROW_NUMBER gives "second row".',
    ],
  }),
  q({
    q: 14, title: 'Above-average project hours with a CTE', slug: 'cte-hours', topic: 'cte',
    question: 'Use a CTE to show employees whose total project hours are above the average employee project hours.',
    details: ['First total the hours for each employee who has assignments; the average is the average of those totals. Show employees whose total is above it.'],
    tables: ['employees', 'employee_projects'],
    cols: ['first_name', 'last_name', 'total_hours'],
    expected: workers.filter(e => hoursOf(e) > avgWorkerHours).map(e => [e.first_name, e.last_name, hoursOf(e)]),
    countHint: 'Average the per-employee totals (not the individual assignments), then compare.',
    rowsHint: 'Not the right employees. The average should be AVG(total_hours) over the CTE\'s rows, one per employee.',
    solution: 'WITH totals AS (\n  SELECT employee_id, SUM(hours_worked) AS total_hours\n  FROM employee_projects\n  GROUP BY employee_id\n)\nSELECT e.first_name, e.last_name, t.total_hours\nFROM totals t\nJOIN employees e ON e.employee_id = t.employee_id\nWHERE t.total_hours > (SELECT AVG(total_hours) FROM totals);',
    hints: [
      'The CTE has one row per employee with their total hours.',
      'A subquery can read the CTE too: (SELECT AVG(total_hours) FROM totals).',
    ],
  }),
  q({
    q: 15, title: 'Share of all project hours', slug: 'hours-share', topic: 'window-functions',
    question: 'Show each project\'s hours and the percentage those hours represent of all project hours.',
    details: ['Include projects that have hours. Round the percentage to two decimal places.'],
    tables: ['projects', 'employee_projects'],
    cols: ['project_name', 'total_hours', 'hours_pct'],
    expected: PROJECTS.filter(p => projectHours(p.project_id) > 0).map(p => [p.project_name, projectHours(p.project_id), round2(projectHours(p.project_id) * 100, allHours)]),
    countHint: 'One row per project that has hours.',
    rowsHint: 'Some percentages are wrong. Divide each project\'s total by the total of all hours: SUM(SUM(hours_worked)) OVER () works after GROUP BY.',
    solution: 'SELECT p.project_name, SUM(ep.hours_worked) AS total_hours,\n       ROUND(SUM(ep.hours_worked) * 100.0 / SUM(SUM(ep.hours_worked)) OVER (), 2) AS hours_pct\nFROM projects p\nJOIN employee_projects ep ON ep.project_id = p.project_id\nGROUP BY p.project_id, p.project_name;',
    hints: [
      'hours_worked is an integer: multiply by 100.0 so the division keeps decimals.',
      'OVER () with nothing inside is a window over all rows; after GROUP BY, SUM(SUM(x)) OVER () is the grand total.',
      'A subquery (SELECT SUM(hours_worked) FROM employee_projects) works too.',
    ],
  }),
  q({
    q: 16, title: 'Salary range per department', slug: 'salary-spread', topic: 'group-by',
    question: 'For each department, show the salary range: highest salary minus lowest salary.',
    tables: ['departments', 'employees'],
    cols: ['department_name', 'salary_range'],
    expected: staffedDepts.map(d => [d.department_name, Math.max(...d.staff.map(e => e.salary)) - Math.min(...d.staff.map(e => e.salary))]),
    countHint: 'One row per department that has employees.',
    rowsHint: 'Some ranges are wrong. Use MAX(salary) - MIN(salary).',
    solution: 'SELECT d.department_name, MAX(e.salary) - MIN(e.salary) AS salary_range\nFROM departments d\nJOIN employees e ON e.department_id = d.department_id\nGROUP BY d.department_id, d.department_name;',
    hints: ['Aggregates can be combined in an expression.'],
  }),
  q({
    q: 17, title: 'Counting with FILTER', slug: 'filter-counts', topic: 'filter',
    question: 'Use FILTER to show the number of employees hired before 2024 and the number hired in 2024 or later in one query.',
    tables: ['employees'],
    cols: ['hired_before_2024', 'hired_2024_or_later'],
    expected: [[emps.filter(e => e.hire_date < '2024-01-01').length, emps.filter(e => e.hire_date >= '2024-01-01').length]],
    countHint: 'This is one row with two counts.',
    rowsHint: 'The counts are not right. COUNT(*) FILTER (WHERE hire_date < DATE \'2024-01-01\') counts only the matching rows.',
    solution: "SELECT COUNT(*) FILTER (WHERE hire_date < DATE '2024-01-01') AS hired_before_2024,\n       COUNT(*) FILTER (WHERE hire_date >= DATE '2024-01-01') AS hired_2024_or_later\nFROM employees;",
    hints: [
      'aggregate(…) FILTER (WHERE condition) applies the aggregate to matching rows only.',
      'Two filtered counts in one SELECT give one row.',
    ],
  }),
  q({
    q: 18, title: 'Median salary', slug: 'median-salary', topic: 'ordered-set',
    question: 'Find the median salary for the company using a PostgreSQL ordered-set aggregate.',
    details: ['With an even number of employees, the median is halfway between the two middle salaries.'],
    tables: ['employees'],
    cols: ['median_salary'],
    expected: [[median]],
    countHint: 'This is one row with one value.',
    rowsHint: 'Not the median. Use PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY salary); PERCENTILE_DISC picks an actual salary instead of the halfway value.',
    solution: 'SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY salary) AS median_salary\nFROM employees;',
    hints: [
      'Ordered-set aggregates use WITHIN GROUP (ORDER BY …).',
      'PERCENTILE_CONT(0.5) is the median, interpolating between the two middle values.',
    ],
  }),
  q({
    q: 19, title: 'Cumulative payroll', slug: 'cumulative-payroll', topic: 'window-functions',
    question: 'Show each department\'s cumulative payroll as employees are ordered by salary from lowest to highest.',
    details: ['For each employee, `cumulative_payroll` is the sum of their salary and every lower salary in their department.'],
    tables: ['employees', 'departments'],
    cols: [...BASE_COLS, 'cumulative_payroll'],
    expected: inDept.map(e => [...base(e), sum(bySalaryAsc(e).filter(x => x.salary <= e.salary).map(x => x.salary))]),
    countHint: 'Every employee with a department should appear once.',
    rowsHint: 'Some totals are wrong. Use SUM(salary) OVER (PARTITION BY department_id ORDER BY salary).',
    solution: 'SELECT e.first_name, e.last_name, d.department_name, e.salary,\n       SUM(e.salary) OVER (PARTITION BY e.department_id ORDER BY e.salary) AS cumulative_payroll\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id\nORDER BY d.department_name, e.salary;',
    hints: ['A running total per department: PARTITION BY the department, ORDER BY salary.'],
  }),
  q({
    q: 20, title: 'EXPLAIN ANALYZE a join', slug: 'explain-analyze', topic: 'query-plans',
    question: 'Use EXPLAIN ANALYZE to inspect a query that joins employees to departments and filters employees with salaries above 70,000.',
    details: [
      'Put `EXPLAIN ANALYZE` in front of a `SELECT` that joins `employees` to `departments` and keeps `salary > 70000`.',
      'Unlike EXPLAIN, EXPLAIN ANALYZE **runs** the query and shows real timings and row counts next to the estimates. Never use it on an UPDATE or DELETE you don\'t want to happen.',
    ],
    tables: ['employees', 'departments'],
    tests: planTests({ analyze: true, join: true, mustMention: ['salary', '70000'], mentionHint: 'The plan doesn\'t filter on salary > 70000. EXPLAIN ANALYZE the query the question describes.' }),
    solution: 'EXPLAIN ANALYZE\nSELECT e.first_name, e.last_name, d.department_name, e.salary\nFROM employees e\nJOIN departments d ON d.department_id = e.department_id\nWHERE e.salary > 70000;',
    hints: [
      'EXPLAIN ANALYZE goes right before SELECT.',
      'Compare "rows=" in the estimate with "actual … rows=": big differences mean the planner guessed badly.',
      'Read the plan from the innermost (most indented) step outwards.',
    ],
  }),
];

export const advancedPart: PracticePart = { phase: 5, level: 'Advanced', exercises };
