/**
 * Builders for SQL exercise tests.
 *
 * Tests run in the learner's browser (see the hands-on SqlRunner). Each test receives:
 *   rows    – the last result that has columns, as objects (numbers as numbers, DATE as 'YYYY-MM-DD')
 *   results – every statement's rows
 *   query   – async (sql) => rows, run against the same database after the learner's SQL
 *   assert  – assert(condition, message)
 *
 * Test names and failure messages are shown to learners, so they describe what to check
 * and never print the expected values (the built-in assertEqual would, so it is not used).
 */

export interface ExerciseTest { name: string; code: string }
type Cell = string | number | null;

const J = (v: unknown) => JSON.stringify(v);

/** The result has exactly these columns (any order). */
export function columnsTest(cols: string[]): ExerciseTest {
  return {
    name: `Returns the columns: ${cols.join(', ')}`,
    code: [
      `assert(rows.length > 0, 'Your query returned no rows. Check your conditions, and make sure the last statement is your SELECT.');`,
      `const want = ${J([...cols].sort())};`,
      `const got = Object.keys(rows[0]).sort();`,
      `assert(JSON.stringify(got) === JSON.stringify(want), 'Return exactly these columns: ${cols.join(', ')}. Your columns: ' + Object.keys(rows[0]).join(', '));`,
    ].join('\n'),
  };
}

/** The result has exactly n rows. */
export function rowCountTest(n: number, hint: string): ExerciseTest {
  return {
    name: 'Returns the right number of rows',
    code: `assert(rows.length === ${n}, 'Your query returned ' + rows.length + ' row(s), which is not the expected number. ${hint.replace(/'/g, "\\'")}');`,
  };
}

/**
 * The result's values match. Unordered unless `ordered` (the question asked for an order).
 * Rows are compared as tuples over `cols`, so column order in the SELECT does not matter.
 */
export function rowsTest(cols: string[], expected: Cell[][], opts: { ordered?: boolean; name?: string; hint: string }): ExerciseTest {
  const ordered = !!opts.ordered;
  return {
    name: opts.name ?? (ordered ? 'Returns the right rows in the right order' : 'Returns the right rows'),
    code: [
      `const cols = ${J(cols)};`,
      `const key = r => JSON.stringify(cols.map(c => (r[c] === undefined ? null : r[c])));`,
      `const got = rows.map(key);`,
      `const want = ${J(expected.map(r => J(r)))};`,
      ordered ? '' : 'got.sort(); want.sort();',
      `assert(got.length === want.length && got.every((g, i) => g === want[i]), '${opts.hint.replace(/'/g, "\\'")}');`,
    ].filter(Boolean).join('\n'),
  };
}

/** Runs `sql` after the learner's statements and compares the rows (unordered). */
export function stateTest(name: string, sql: string, cols: string[], expected: Cell[][], hint: string): ExerciseTest {
  return {
    name,
    code: [
      `const cols = ${J(cols)};`,
      `const after = await query(${J(sql)});`,
      `const key = r => JSON.stringify(cols.map(c => (r[c] === undefined ? null : r[c])));`,
      `const got = after.map(key).sort();`,
      `const want = ${J(expected.map(r => J(r)))}.sort();`,
      `assert(got.length === want.length && got.every((g, i) => g === want[i]), '${hint.replace(/'/g, "\\'")}');`,
    ].join('\n'),
  };
}

/** Free-form test code (already written against rows/query/assert). */
export function customTest(name: string, code: string): ExerciseTest {
  return { name, code };
}
