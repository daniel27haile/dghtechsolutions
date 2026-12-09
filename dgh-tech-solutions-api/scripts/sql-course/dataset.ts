/**
 * Shared practice database for the "SQL: Beginner to Advanced" course.
 *
 * One dataset serves every level. It is written as data (not SQL) so that:
 *  - the setup SQL every exercise runs is generated from it (see SETUP_SQL), and
 *  - each exercise's expected answer is computed from it in plain TypeScript, which
 *    gives an independent check on the canonical SQL solutions.
 *
 * Deliberate properties (questions depend on them; keep them when editing):
 *  - every salary is unique, and no salary sits exactly on a threshold used in a question
 *    (60k, 70k, 75k, 80k, 90k, 100k), so "top N", "second highest" and filters have one answer;
 *  - every hire date is unique; hires span 2019–2025, with gaps between months in 2024;
 *  - employees 19 and 20 have no department; department 6 (Research) has no employees;
 *  - department 5 (HR) has employees but no projects and no project assignments;
 *  - project 8 has no employees assigned;
 *  - employee 8 has no project assignments and manages nobody, so it can be deleted;
 *  - employees 4 and 12 work on projects owned by three different departments;
 *  - Customer Portal (1) and Billing Upgrade (3) share two employees (3 and 6), so "either project" needs de-duplicating;
 *  - Website Redesign (9) has 90 hours in total, the only staffed project at or under the 100-hour threshold.
 */

export interface Department { department_id: number; department_name: string; location: string | null }
export interface Employee {
  employee_id: number; first_name: string; last_name: string; email: string;
  department_id: number | null; salary: number; hire_date: string; manager_id: number | null;
}
export interface Project { project_id: number; project_name: string; department_id: number | null; start_date: string; budget: number }
export interface Assignment { employee_id: number; project_id: number; hours_worked: number; assigned_date: string }

export const DEPARTMENTS: Department[] = [
  { department_id: 1, department_name: 'Engineering',     location: 'Seattle' },
  { department_id: 2, department_name: 'Sales',           location: 'Chicago' },
  { department_id: 3, department_name: 'Marketing',       location: 'New York' },
  { department_id: 4, department_name: 'Finance',         location: 'Chicago' },
  { department_id: 5, department_name: 'Human Resources', location: 'Seattle' },
  { department_id: 6, department_name: 'Research',        location: 'Boston' },
];

const e = (employee_id: number, first_name: string, last_name: string, email: string, department_id: number | null,
  salary: number, hire_date: string, manager_id: number | null): Employee =>
  ({ employee_id, first_name, last_name, email, department_id, salary, hire_date, manager_id });

export const EMPLOYEES: Employee[] = [
  e(1,  'Amara',  'Okafor',   'amara.okafor@dghcorp.com',   1,    158000, '2019-03-11', null),
  e(2,  'Daniel', 'Reyes',    'daniel.reyes@dghcorp.com',   2,    132000, '2019-06-03', 1),
  e(3,  'Alan',   'Turner',   'alan.turner@dghcorp.com',    1,    121500, '2020-01-15', 1),
  e(4,  'Priya',  'Shah',     'priya.shah@dghcorp.com',     1,     98750, '2021-04-19', 3),
  e(5,  'Marcus', 'Lee',      'marcus.lee@gmail.com',       1,     87200, '2022-08-01', 3),
  e(6,  'Aisha',  'Bello',    'aisha.bello@dghcorp.com',    1,    112300, '2023-02-13', 3),
  e(7,  'Tom',    'Becker',   'tom.becker@dghcorp.com',     1,     72400, '2024-01-22', 4),
  e(8,  'Sofia',  'Rossi',    'sofia.rossi@gmail.com',      1,     64900, '2024-06-10', 4),
  e(9,  'Elena',  'Vasquez',  'elena.vasquez@dghcorp.com',  3,    104500, '2020-10-05', 1),
  e(10, 'Grace',  'Kim',      'grace.kim@dghcorp.com',      2,     76800, '2021-09-27', 2),
  e(11, 'Omar',   'Haddad',   'omar.haddad@gmail.com',      2,     68350, '2022-03-14', 2),
  e(12, 'Lucy',   'Chen',     'lucy.chen@dghcorp.com',      2,     81900, '2023-05-08', 2),
  e(13, 'Henry',  'Brooks',   'henry.brooks@dghcorp.com',   4,    118400, '2020-05-18', 1),
  e(14, 'Andre',  'Silva',    'andre.silva@gmail.com',      2,     59400, '2024-03-04', 2),
  e(15, 'Nina',   'Patel',    'nina.patel@dghcorp.com',     2,     71250, '2024-09-16', 2),
  e(16, 'Rachel', 'Adams',    'rachel.adams@dghcorp.com',   5,     79300, '2021-02-08', 1),
  e(17, 'Ben',    'Carter',   'ben.carter@dghcorp.com',     3,     66700, '2023-07-17', 9),
  e(18, 'Chloe',  'Martin',   'chloe.martin@gmail.com',     3,     92300, '2024-04-29', 9),
  e(19, 'Victor', 'Huang',    'victor.huang@gmail.com',     null,  69800, '2024-11-04', null),
  e(20, 'Ava',    'Thompson', 'ava.thompson@dghcorp.com',   null,  61500, '2025-01-13', null),
  e(21, 'Ian',    'Wallace',  'ian.wallace@dghcorp.com',    4,     74600, '2022-11-21', 13),
  e(22, 'Maya',   'Johnson',  'maya.johnson@dghcorp.com',   5,     58200, '2024-09-30', 16),
  e(23, 'Leo',    'Fischer',  'leo.fischer@dghcorp.com',    4,     95100, '2023-10-09', 13),
  e(24, 'Zara',   'Ahmed',    'zara.ahmed@dghcorp.com',     3,     83400, '2022-06-06', 9),
];

export const PROJECTS: Project[] = [
  { project_id: 1, project_name: 'Customer Portal',  department_id: 1, start_date: '2023-01-09', budget: 250000 },
  { project_id: 2, project_name: 'Data Platform',    department_id: 1, start_date: '2023-06-12', budget: 400000 },
  { project_id: 3, project_name: 'Billing Upgrade',  department_id: 1, start_date: '2024-02-05', budget: 180000 },
  { project_id: 4, project_name: 'Sales Dashboard',  department_id: 2, start_date: '2023-09-18', budget: 95000 },
  { project_id: 5, project_name: 'Lead Scoring',     department_id: 2, start_date: '2024-05-20', budget: 120000 },
  { project_id: 6, project_name: 'Brand Refresh',    department_id: 3, start_date: '2023-03-27', budget: 75000 },
  { project_id: 7, project_name: 'Budget Planner',   department_id: 4, start_date: '2024-01-15', budget: 60000 },
  { project_id: 8, project_name: 'Lab Automation',   department_id: 6, start_date: '2024-08-01', budget: 150000 },
  { project_id: 9, project_name: 'Website Redesign', department_id: 3, start_date: '2025-02-03', budget: 110000 },
];

const a = (employee_id: number, project_id: number, hours_worked: number, assigned_date: string): Assignment =>
  ({ employee_id, project_id, hours_worked, assigned_date });

export const ASSIGNMENTS: Assignment[] = [
  a(1, 2, 120, '2023-06-12'),
  a(3, 1, 310, '2023-01-16'), a(3, 2, 280, '2023-06-19'), a(3, 3, 150, '2024-02-12'),
  a(4, 1, 260, '2023-02-06'), a(4, 6, 60, '2023-04-10'), a(4, 4, 90, '2023-10-02'),
  a(5, 2, 340, '2023-07-03'), a(5, 3, 210, '2024-03-04'),
  a(6, 1, 230, '2023-03-06'), a(6, 3, 190, '2024-02-19'),
  a(7, 3, 175, '2024-02-26'),
  a(9, 6, 140, '2023-03-27'), a(9, 9, 30, '2025-02-10'),
  a(10, 4, 220, '2023-09-25'), a(10, 5, 160, '2024-05-27'),
  a(11, 4, 130, '2023-10-16'),
  a(12, 4, 110, '2023-11-06'), a(12, 2, 70, '2024-01-08'), a(12, 5, 145, '2024-06-03'), a(12, 9, 20, '2025-02-17'),
  a(14, 5, 85, '2024-07-01'),
  a(15, 5, 50, '2024-10-07'),
  a(17, 6, 125, '2023-08-07'),
  a(18, 9, 25, '2025-03-03'),
  a(19, 1, 45, '2024-11-11'),
  a(21, 7, 150, '2024-01-22'),
  a(23, 7, 105, '2024-02-05'),
  a(24, 6, 100, '2023-04-03'), a(24, 9, 15, '2025-02-24'),
];

// ---- SQL generation -------------------------------------------------------------------

const lit = (v: string | number | null): string =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`;

export const SCHEMA_SQL = {
  departments: [
    'CREATE TABLE departments (',
    '  department_id   INTEGER PRIMARY KEY,',
    '  department_name TEXT NOT NULL,',
    '  location        TEXT',
    ');',
  ].join('\n'),
  employees: [
    'CREATE TABLE employees (',
    '  employee_id   INTEGER PRIMARY KEY,',
    '  first_name    TEXT NOT NULL,',
    '  last_name     TEXT NOT NULL,',
    '  email         TEXT NOT NULL UNIQUE,',
    '  department_id INTEGER REFERENCES departments (department_id),',
    '  salary        NUMERIC(10, 2) NOT NULL,',
    '  hire_date     DATE NOT NULL,',
    '  manager_id    INTEGER REFERENCES employees (employee_id)',
    ');',
  ].join('\n'),
  projects: [
    'CREATE TABLE projects (',
    '  project_id    INTEGER PRIMARY KEY,',
    '  project_name  TEXT NOT NULL,',
    '  department_id INTEGER REFERENCES departments (department_id),',
    '  start_date    DATE NOT NULL,',
    '  budget        NUMERIC(12, 2) NOT NULL',
    ');',
  ].join('\n'),
  employee_projects: [
    'CREATE TABLE employee_projects (',
    '  employee_id   INTEGER NOT NULL REFERENCES employees (employee_id),',
    '  project_id    INTEGER NOT NULL REFERENCES projects (project_id),',
    '  hours_worked  INTEGER NOT NULL,',
    '  assigned_date DATE NOT NULL,',
    '  PRIMARY KEY (employee_id, project_id)',
    ');',
  ].join('\n'),
};

const insert = (table: string, cols: string[], rows: (string | number | null)[][]): string =>
  `INSERT INTO ${table} (${cols.join(', ')}) VALUES\n` +
  rows.map(r => '  (' + r.map(lit).join(', ') + ')').join(',\n') + ';';

export const DATA_SQL = {
  departments: insert('departments', ['department_id', 'department_name', 'location'],
    DEPARTMENTS.map(d => [d.department_id, d.department_name, d.location])),
  employees: insert('employees', ['employee_id', 'first_name', 'last_name', 'email', 'department_id', 'salary', 'hire_date', 'manager_id'],
    EMPLOYEES.map(x => [x.employee_id, x.first_name, x.last_name, x.email, x.department_id, x.salary, x.hire_date, x.manager_id])),
  projects: insert('projects', ['project_id', 'project_name', 'department_id', 'start_date', 'budget'],
    PROJECTS.map(p => [p.project_id, p.project_name, p.department_id, p.start_date, p.budget])),
  employee_projects: insert('employee_projects', ['employee_id', 'project_id', 'hours_worked', 'assigned_date'],
    ASSIGNMENTS.map(x => [x.employee_id, x.project_id, x.hours_worked, x.assigned_date])),
};

/** The full practice database: four related tables with sample data. */
export const SETUP_SQL = [
  '-- Practice database for the SQL course (rebuilt fresh on every run).',
  '-- departments 1-6, employees 1-24, projects 1-9, employee_projects assignments.',
  '',
  SCHEMA_SQL.departments, '', SCHEMA_SQL.employees, '', SCHEMA_SQL.projects, '', SCHEMA_SQL.employee_projects, '',
  DATA_SQL.departments, '', DATA_SQL.employees, '', DATA_SQL.projects, '', DATA_SQL.employee_projects, '',
].join('\n');

/** Phase 1, question 19: the learner creates `departments`, so it must not exist yet. */
export const SETUP_SQL_NO_DEPARTMENTS = [
  '-- This exercise starts with an empty database:',
  '-- the departments table does not exist yet. You will create it.',
  '',
].join('\n');
