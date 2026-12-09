/**
 * Part 1 of the Easy level (the question bank's "Phase 1: SQL Foundations"): 20 questions.
 * The Easy level's notes and checklist live in levels.ts.
 *
 * Expected results are computed here from the dataset, not copied from running the
 * solutions, so the verification step (each solution must pass its own tests) checks
 * the SQL against an independent answer.
 */
import { EMPLOYEES, DEPARTMENTS, Employee, SETUP_SQL, SETUP_SQL_NO_DEPARTMENTS } from './dataset';
import { columnsTest, rowCountTest, rowsTest, stateTest, customTest, ExerciseTest } from './tests';
import type { CourseExercise, PracticePart } from './types';

const PHASE = 1;

const EMPLOYEES_TABLE =
  'The `employees` table has: `employee_id`, `first_name`, `last_name`, `email`, `department_id`, `salary`, `hire_date`, `manager_id`.';
const STARTER = '-- Write your query below\n';

type Col = keyof Employee;
const pick = (list: Employee[], cols: Col[]) => list.map(e => cols.map(c => e[c]));
const byCodeList = (cols: string[]) => cols.map(c => `\`${c}\``).join(', ');

interface SelectSpec {
  q: number;
  short: string;
  slug: string;
  topic: string;
  minutes?: number;
  question: string;
  extra?: string;
  cols: Col[];
  /** Expected rows, already filtered/sorted/limited. */
  expected: Employee[];
  ordered?: boolean;
  countHint: string;
  rowsHint: string;
  solution: string;
  hints: string[];
}

function exercise(q: number, short: string, slug: string, topic: string, rest: Omit<CourseExercise, 'slug' | 'title' | 'level' | 'tags' | 'starterFiles' | 'solutionFiles'> & { starter?: string; solution: string }): CourseExercise {
  const { starter, solution, ...fields } = rest;
  return {
    slug: `sql-p${PHASE}-${String(q).padStart(2, '0')}-${slug}`,
    title: short,
    level: 'Beginner',
    tags: ['sql-course', `phase-${PHASE}`, topic],
    starterFiles: [{ name: 'query.sql', content: starter ?? STARTER }],
    solutionFiles: [{ name: 'query.sql', content: solution.trim() + '\n' }],
    ...fields,
  };
}

function selectExercise(s: SelectSpec): CourseExercise {
  const tests: ExerciseTest[] = [
    columnsTest(s.cols),
    rowCountTest(s.expected.length, s.countHint),
    rowsTest(s.cols, pick(s.expected, s.cols), { ordered: s.ordered, hint: s.rowsHint }),
  ];
  const orderLine = s.ordered
    ? 'The order of the rows matters for this question.'
    : 'Any row order is fine.';
  return exercise(s.q, s.short, s.slug, s.topic, {
    summary: s.question,
    estimatedMinutes: s.minutes ?? 5,
    instructions: [
      `**Question:** ${s.question}`,
      s.extra ?? '',
      `Return these columns: ${byCodeList(s.cols)}. ${orderLine}`,
      EMPLOYEES_TABLE,
      'Write your query in **query.sql**, use **Run** to see the result, then **Run tests**.',
    ].filter(Boolean).join('\n\n'),
    setupSql: SETUP_SQL,
    tests,
    hints: s.hints,
    solution: s.solution,
  });
}

// ---- expected data helpers ----------------------------------------------------------------

const all = EMPLOYEES;
const where = (f: (e: Employee) => boolean) => all.filter(f);
const sortBy = <T>(list: T[], key: (x: T) => string | number, desc = false) =>
  [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * (desc ? -1 : 1));

const ALL_COLS: Col[] = ['employee_id', 'first_name', 'last_name', 'email', 'department_id', 'salary', 'hire_date', 'manager_id'];

// ---- the 20 exercises -----------------------------------------------------------------------

const exercises: CourseExercise[] = [
  selectExercise({
    q: 1, short: 'Select everything', slug: 'select-everything', topic: 'select',
    question: 'Show every column and row in the employees table.',
    cols: ALL_COLS, expected: all,
    countHint: 'This question asks for every row, so there should be no WHERE condition.',
    rowsHint: 'Some values differ from the employees table. Return the table exactly as it is stored.',
    solution: 'SELECT *\nFROM employees;',
    hints: [
      'A query starts with SELECT (which columns) and FROM (which table).',
      'There is a shorthand for "every column", so you do not need to type all eight names.',
    ],
  }),
  selectExercise({
    q: 2, short: 'Choose columns', slug: 'choose-columns', topic: 'select',
    question: 'Show each employee\'s first name, last name, and salary.',
    cols: ['first_name', 'last_name', 'salary'], expected: all,
    countHint: 'Every employee should appear once.',
    rowsHint: 'The values don\'t match the employees table. Select the columns without changing them.',
    solution: 'SELECT first_name, last_name, salary\nFROM employees;',
    hints: [
      'List the column names after SELECT, separated by commas.',
      'Use the exact column names from the table: first_name, last_name and salary.',
    ],
  }),
  selectExercise({
    q: 3, short: 'Rename a column with AS', slug: 'column-alias', topic: 'aliases',
    question: 'Give the salary column the output name annual_salary.',
    extra: 'Show each employee\'s first name and last name too, so you can tell the rows apart.',
    cols: ['first_name', 'last_name', 'annual_salary' as Col], expected: all.map(e => ({ ...e, annual_salary: e.salary }) as Employee),
    countHint: 'Every employee should appear once.',
    rowsHint: 'The annual_salary values should be the salaries, unchanged.',
    solution: 'SELECT first_name, last_name, salary AS annual_salary\nFROM employees;',
    hints: [
      'An alias renames a column in the output only. It does not change the table.',
      'The keyword for an alias goes between the column name and the new name.',
      'Keep the alias in lowercase with an underscore, and no quotes.',
    ],
  }),
  selectExercise({
    q: 4, short: 'Salary above 80,000', slug: 'salary-above', topic: 'where',
    question: 'List employees whose salary is greater than 80,000.',
    cols: ['first_name', 'last_name', 'salary'], expected: where(e => e.salary > 80000),
    countHint: 'Check the comparison operator and the number in your WHERE condition.',
    rowsHint: 'The right number of rows, but not the right employees. Check your WHERE condition.',
    solution: 'SELECT first_name, last_name, salary\nFROM employees\nWHERE salary > 80000;',
    hints: [
      'WHERE keeps only the rows where a condition is true.',
      '"Greater than" is the > operator.',
      'Write numbers without quotes or commas.',
    ],
  }),
  selectExercise({
    q: 5, short: 'Hired since 2023', slug: 'hired-since', topic: 'where',
    question: 'Find employees hired on or after January 1, 2023.',
    cols: ['first_name', 'last_name', 'hire_date'], expected: where(e => e.hire_date >= '2023-01-01'),
    countHint: '"On or after" includes the date itself. Check your operator and date.',
    rowsHint: 'The right number of rows, but not the right employees. Check your date condition.',
    solution: "SELECT first_name, last_name, hire_date\nFROM employees\nWHERE hire_date >= '2023-01-01';",
    hints: [
      'Dates are written in single quotes in YYYY-MM-DD form.',
      '"On or after" means greater than or equal to.',
    ],
  }),
  selectExercise({
    q: 6, short: 'Employees in department 2', slug: 'department-two', topic: 'where',
    question: 'Find employees who work in department 2.',
    cols: ['first_name', 'last_name', 'department_id'], expected: where(e => e.department_id === 2),
    countHint: 'Check the department number in your WHERE condition.',
    rowsHint: 'The right number of rows, but not the right employees. Check your WHERE condition.',
    solution: 'SELECT first_name, last_name, department_id\nFROM employees\nWHERE department_id = 2;',
    hints: [
      'Filter on the department_id column.',
      'Equality is a single = in SQL.',
    ],
  }),
  selectExercise({
    q: 7, short: 'Salary in a range', slug: 'salary-between', topic: 'between',
    question: 'Find employees whose salary is between 60,000 and 90,000.',
    extra: 'Include both ends of the range: a salary of exactly 60,000 or 90,000 would count.',
    cols: ['first_name', 'last_name', 'salary'], expected: where(e => e.salary >= 60000 && e.salary <= 90000),
    countHint: 'Check the two ends of your range.',
    rowsHint: 'The right number of rows, but not the right employees. Check your range.',
    solution: 'SELECT first_name, last_name, salary\nFROM employees\nWHERE salary BETWEEN 60000 AND 90000;',
    hints: [
      'SQL has an operator for "from this value to that value".',
      'BETWEEN low AND high includes both ends.',
    ],
  }),
  selectExercise({
    q: 8, short: 'First name starts with A', slug: 'name-starts-with', topic: 'like',
    question: 'Find employees whose first name starts with the letter A.',
    extra: 'Match a capital A, as the names are stored.',
    cols: ['first_name', 'last_name'], expected: where(e => e.first_name.startsWith('A')),
    countHint: 'Check your pattern: it should match names that start with A, whatever follows.',
    rowsHint: 'The right number of rows, but not the right employees. Check your pattern.',
    solution: "SELECT first_name, last_name\nFROM employees\nWHERE first_name LIKE 'A%';",
    hints: [
      'LIKE compares text with a pattern.',
      'In a LIKE pattern, % stands for "any characters, or none".',
      'LIKE is case-sensitive, so the letter in your pattern should be a capital.',
    ],
  }),
  selectExercise({
    q: 9, short: 'Gmail addresses', slug: 'email-contains', topic: 'like',
    question: 'Find employees whose email address contains gmail.com.',
    cols: ['first_name', 'last_name', 'email'], expected: where(e => e.email.includes('gmail.com')),
    countHint: 'Check your pattern: gmail.com can appear anywhere in the address.',
    rowsHint: 'The right number of rows, but not the right employees. Check your pattern.',
    solution: "SELECT first_name, last_name, email\nFROM employees\nWHERE email LIKE '%gmail.com%';",
    hints: [
      'This is a pattern match on the email column.',
      '"Contains" means there may be characters before and after the text you are looking for.',
    ],
  }),
  selectExercise({
    q: 10, short: 'Missing department', slug: 'missing-department', topic: 'null',
    question: 'Show employees with a missing department_id.',
    cols: ['first_name', 'last_name', 'department_id'], expected: where(e => e.department_id === null),
    countHint: 'A missing value is NULL. Remember that = NULL never matches anything.',
    rowsHint: 'The right number of rows, but not the right employees. Check your NULL test.',
    solution: 'SELECT first_name, last_name, department_id\nFROM employees\nWHERE department_id IS NULL;',
    hints: [
      'A missing value in SQL is NULL.',
      'Comparing with = NULL returns no rows. SQL has a special operator for testing NULL.',
    ],
  }),
  selectExercise({
    q: 11, short: 'Two conditions with AND', slug: 'salary-and-hire-date', topic: 'and-or',
    question: 'List employees earning more than 70,000 who were hired after January 1, 2022.',
    cols: ['first_name', 'last_name', 'salary', 'hire_date'], expected: where(e => e.salary > 70000 && e.hire_date > '2022-01-01'),
    countHint: 'Both conditions must be true for an employee to be listed.',
    rowsHint: 'The right number of rows, but not the right employees. Check both conditions.',
    solution: "SELECT first_name, last_name, salary, hire_date\nFROM employees\nWHERE salary > 70000\n  AND hire_date > '2022-01-01';",
    hints: [
      'Two conditions that must both hold are joined with AND.',
      '"After" a date means strictly greater than it.',
    ],
  }),
  selectExercise({
    q: 12, short: 'Department 2 or 3', slug: 'department-two-or-three', topic: 'and-or',
    question: 'List employees in department 2 or department 3.',
    cols: ['first_name', 'last_name', 'department_id'], expected: where(e => e.department_id === 2 || e.department_id === 3),
    countHint: 'An employee in either department should be listed.',
    rowsHint: 'The right number of rows, but not the right employees. Check your condition.',
    solution: 'SELECT first_name, last_name, department_id\nFROM employees\nWHERE department_id IN (2, 3);',
    hints: [
      'Either condition can be true, so this is OR rather than AND.',
      'IN (...) is a shorter way to write several ORs on the same column.',
    ],
  }),
  selectExercise({
    q: 13, short: 'Sort by salary', slug: 'order-by-salary', topic: 'order-by',
    question: 'Show employees ordered by salary from highest to lowest.',
    cols: ['first_name', 'last_name', 'salary'], expected: sortBy(all, e => e.salary, true), ordered: true,
    countHint: 'Every employee should appear once.',
    rowsHint: 'The rows are not in the requested order. The highest salary should come first.',
    solution: 'SELECT first_name, last_name, salary\nFROM employees\nORDER BY salary DESC;',
    hints: [
      'ORDER BY sorts the result.',
      'The default order is smallest first. There is a keyword to reverse it.',
    ],
  }),
  selectExercise({
    q: 14, short: 'Five newest hires', slug: 'newest-hires', topic: 'limit',
    question: 'Show the five most recently hired employees.',
    extra: 'List the most recent hire first.',
    cols: ['first_name', 'last_name', 'hire_date'], expected: sortBy(all, e => e.hire_date, true).slice(0, 5), ordered: true,
    countHint: 'The question asks for exactly five employees.',
    rowsHint: 'These are not the five most recent hires in newest-first order. Check how you sort.',
    solution: 'SELECT first_name, last_name, hire_date\nFROM employees\nORDER BY hire_date DESC\nLIMIT 5;',
    hints: [
      'First sort so the most recent hire comes first.',
      'Then keep only the first five rows.',
      'The clauses go in the order SELECT, FROM, ORDER BY, LIMIT.',
    ],
  }),
  selectExercise({
    q: 15, short: 'Distinct departments', slug: 'distinct-departments', topic: 'distinct',
    question: 'Return each distinct department_id found in the employees table.',
    extra: 'Each value should appear once. Employees with no department count as one value (NULL).',
    cols: ['department_id'],
    expected: [...new Set(all.map(e => e.department_id))].map(d => ({ department_id: d }) as Employee),
    countHint: 'Each department_id should appear exactly once, including the missing value.',
    rowsHint: 'The values are not the distinct department_ids in the employees table.',
    solution: 'SELECT DISTINCT department_id\nFROM employees;',
    hints: [
      'Many employees share a department, so you need to remove duplicates.',
      'A keyword placed right after SELECT returns each different value once.',
    ],
  }),

  // ---- data changes: the tests read the table afterwards ----
  exercise(16, 'Give a raise with UPDATE', 'update-salary', 'update', {
    summary: 'Increase the salary of employee 5 by 5,000.',
    estimatedMinutes: 5,
    instructions: [
      '**Question:** Increase the salary of employee 5 by 5,000.',
      'Change only that employee. The tests read the `employees` table after your SQL has run, so you don\'t need to return any rows; you can add a `SELECT` afterwards to check your change.',
      'Tip: add 5,000 to the current salary rather than typing the new total, so your statement would still be right if the salary were different.',
      EMPLOYEES_TABLE,
      'The database is rebuilt on every run, so you can try as often as you like.',
    ].join('\n\n'),
    setupSql: SETUP_SQL,
    tests: [
      stateTest('Employee 5\'s salary went up by 5,000',
        'SELECT employee_id, salary FROM employees WHERE employee_id = 5',
        ['employee_id', 'salary'], [[5, all[4].salary + 5000]],
        'Employee 5\'s salary is not 5,000 higher than it was. Make sure your UPDATE ran (check for errors with Run) and that it adds 5,000.'),
      stateTest('Every other employee is unchanged',
        'SELECT employee_id, salary FROM employees WHERE employee_id <> 5',
        ['employee_id', 'salary'], pick(where(e => e.employee_id !== 5), ['employee_id', 'salary']),
        'Other employees\' salaries changed, or rows are missing. Use WHERE so the UPDATE only touches employee 5.'),
    ],
    hints: [
      'UPDATE table SET column = new value WHERE which rows.',
      'The new value can use the old one: SET salary = salary + …',
      'Without WHERE, an UPDATE changes every row.',
    ],
    solution: 'UPDATE employees\nSET salary = salary + 5000\nWHERE employee_id = 5;',
  }),
  exercise(17, 'Change an email address', 'update-email', 'update', {
    summary: 'Change employee 3\'s email address to alan.turner@dghcorp.io.',
    estimatedMinutes: 5,
    instructions: [
      '**Question:** Change employee 3\'s email address to `alan.turner@dghcorp.io`.',
      'Change only that employee. The tests read the `employees` table after your SQL has run.',
      EMPLOYEES_TABLE,
    ].join('\n\n'),
    setupSql: SETUP_SQL,
    tests: [
      stateTest('Employee 3 has the new email address',
        'SELECT employee_id, email FROM employees WHERE employee_id = 3',
        ['employee_id', 'email'], [[3, 'alan.turner@dghcorp.io']],
        'Employee 3\'s email is not the address given in the question. Check the spelling, and that the text is in single quotes.'),
      stateTest('Every other employee is unchanged',
        'SELECT employee_id, email FROM employees WHERE employee_id <> 3',
        ['employee_id', 'email'], pick(where(e => e.employee_id !== 3), ['employee_id', 'email']),
        'Other employees\' email addresses changed, or rows are missing. Use WHERE so only employee 3 changes.'),
    ],
    hints: [
      'This is an UPDATE with SET on the email column.',
      'Text values go in single quotes.',
      'Pick the row with its primary key, employee_id.',
    ],
    solution: "UPDATE employees\nSET email = 'alan.turner@dghcorp.io'\nWHERE employee_id = 3;",
  }),
  exercise(18, 'Delete an employee', 'delete-employee', 'delete', {
    summary: 'Delete employee 8 from the table.',
    estimatedMinutes: 5,
    instructions: [
      '**Question:** Delete employee 8 from the table.',
      'Delete only that employee. The tests read the `employees` table after your SQL has run.',
      'Good habit: first run a `SELECT` with the same `WHERE` to see which row you are about to delete.',
      EMPLOYEES_TABLE,
    ].join('\n\n'),
    setupSql: SETUP_SQL,
    tests: [
      customTest('Employee 8 is gone', [
        `const left = await query('SELECT employee_id FROM employees WHERE employee_id = 8');`,
        `assert(left.length === 0, 'Employee 8 is still in the table. Check your DELETE ran without an error (use Run to see errors).');`,
      ].join('\n')),
      stateTest('Every other employee is still there',
        'SELECT employee_id FROM employees',
        ['employee_id'], where(e => e.employee_id !== 8).map(e => [e.employee_id]),
        'Other employees were deleted too. Use WHERE so only employee 8 is removed.'),
    ],
    hints: [
      'DELETE FROM table WHERE which rows.',
      'Without WHERE, DELETE removes every row in the table.',
    ],
    solution: 'DELETE FROM employees\nWHERE employee_id = 8;',
  }),
  exercise(19, 'Create the departments table', 'create-departments', 'create-table', {
    summary: 'Create a departments table with an integer primary key and a required department name.',
    estimatedMinutes: 8,
    instructions: [
      '**Question:** Create a `departments` table with an integer primary key and a required department name.',
      'This exercise starts with an **empty database**: no tables exist yet. Create the table with these columns:',
      [
        '- `department_id`: a whole number, and the primary key',
        '- `department_name`: text, required (it must not accept a missing value)',
        '- `location`: text, optional',
      ].join('\n'),
      'The tests inspect the table\'s definition after your SQL has run, so you don\'t need to insert any rows.',
    ].join('\n\n'),
    setupSql: SETUP_SQL_NO_DEPARTMENTS,
    starter: '-- Write your CREATE TABLE statement below\n',
    tests: [
      customTest('A departments table exists', [
        `const t = await query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'departments'");`,
        `assert(t.length === 1, 'There is no table called departments. Check the CREATE TABLE statement for errors (use Run) and the spelling of the name.');`,
      ].join('\n')),
      customTest('It has the columns department_id, department_name and location', [
        `const c = await query("SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'departments'");`,
        `const names = c.map(r => r.column_name).sort();`,
        `assert(JSON.stringify(names) === JSON.stringify(['department_id', 'department_name', 'location']), 'The table should have exactly these columns: department_id, department_name, location. It has: ' + (names.join(', ') || 'none'));`,
      ].join('\n')),
      customTest('department_id is a whole number and the primary key', [
        `const c = await query("SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'department_id'");`,
        `assert(c.length === 1 && ['integer', 'bigint', 'smallint'].includes(c[0].data_type), 'department_id should hold whole numbers.');`,
        `const pk = await query("SELECT k.column_name FROM information_schema.table_constraints t JOIN information_schema.key_column_usage k ON k.constraint_name = t.constraint_name AND k.table_schema = t.table_schema WHERE t.table_schema = 'public' AND t.table_name = 'departments' AND t.constraint_type = 'PRIMARY KEY'");`,
        `assert(pk.length === 1 && pk[0].column_name === 'department_id', 'department_id should be the primary key, on its own.');`,
      ].join('\n')),
      customTest('department_name is required text', [
        `const c = await query("SELECT data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'department_name'");`,
        `assert(c.length === 1 && ['text', 'character varying', 'character'].includes(c[0].data_type), 'department_name should be a text column.');`,
        `assert(c[0].is_nullable === 'NO', 'department_name should be required: the table must reject a row without a name.');`,
      ].join('\n')),
      customTest('location is optional text', [
        `const c = await query("SELECT data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'location'");`,
        `assert(c.length === 1 && ['text', 'character varying', 'character'].includes(c[0].data_type), 'location should be a text column.');`,
        `assert(c[0].is_nullable === 'YES', 'location should be optional, so a department can be added without one.');`,
      ].join('\n')),
    ],
    hints: [
      'CREATE TABLE name ( column type constraints, … );',
      'INTEGER holds whole numbers and TEXT holds text.',
      'PRIMARY KEY and NOT NULL go after a column\'s type. A column with neither is optional.',
    ],
    solution: [
      'CREATE TABLE departments (',
      '  department_id   INTEGER PRIMARY KEY,',
      '  department_name TEXT NOT NULL,',
      '  location        TEXT',
      ');',
    ].join('\n'),
  }),
  exercise(20, 'Insert a department', 'insert-department', 'insert', {
    summary: 'Insert one new department into the departments table: department 7, Customer Support, in Denver.',
    estimatedMinutes: 5,
    instructions: [
      '**Question:** Insert one new department into the `departments` table.',
      'Add department **7**, named **Customer Support**, located in **Denver**.',
      'The `departments` table has: `department_id`, `department_name`, `location`. It already contains departments 1 to 6. The tests read the table after your SQL has run.',
    ].join('\n\n'),
    setupSql: SETUP_SQL,
    tests: [
      stateTest('Department 7 was added with the right name and location',
        'SELECT department_id, department_name, location FROM departments WHERE department_id = 7',
        ['department_id', 'department_name', 'location'], [[7, 'Customer Support', 'Denver']],
        'Department 7 is missing, or its name or location is not exactly as given (spelling and capitals matter).'),
      stateTest('The existing departments are unchanged',
        'SELECT department_id, department_name, location FROM departments WHERE department_id <> 7',
        ['department_id', 'department_name', 'location'], DEPARTMENTS.map(d => [d.department_id, d.department_name, d.location]),
        'The other departments changed, or extra rows were added. Insert exactly one row.'),
    ],
    hints: [
      'INSERT INTO table (columns) VALUES (values);',
      'List the values in the same order as the columns.',
      'Numbers go without quotes; text goes in single quotes.',
    ],
    solution: "INSERT INTO departments (department_id, department_name, location)\nVALUES (7, 'Customer Support', 'Denver');",
  }),
];

export const phase1: PracticePart = { phase: PHASE, level: 'Beginner', exercises };
