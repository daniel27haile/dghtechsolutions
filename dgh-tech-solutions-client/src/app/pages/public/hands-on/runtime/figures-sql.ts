/** Diagrams for the SQL path. See figure-kit.ts for the building blocks. */
import { Figure, arr, box, branch, chip, cols, flow, note, panel, table, title } from './figure-kit';

const customers = table(['id', 'name'], [['1', 'Ada'], ['2', 'Grace'], ['3', 'Linus']]);
const orders = table(['id', 'customer_id', 'total'], [['10', '1', '30'], ['11', '1', '15'], ['12', '2', '50']]);

export const SQL_FIGURES: Record<string, Figure> = {
  'sql-table': {
    label: 'A customers table. Each column has a name and a type; each row is one customer; id is the primary key, unique for every row; an empty cell is NULL, meaning no value.',
    caption: '**A table.** Columns are the fields every row has, each with a type. A row is one record. The **primary key** (`id`) identifies each row and is never repeated. `NULL` means "no value", which isn\'t the same as 0 or an empty string.',
    html: `${table(['!amber id (primary key)', 'name', 'city', 'email'], [
      ['!amber 1', 'Ada', 'London', 'ada@example.com'],
      ['!amber 2', 'Grace', '!grey NULL', 'grace@example.com'],
      ['!amber 3', 'Linus', 'Helsinki', '!grey NULL'],
    ], { 0: 'hot' })}<div class="fx-row fx-row--out">${chip('a row: one customer', 'blue')}${chip('primary key: unique', 'amber')}${chip('NULL: no value', 'grey')}</div>`,
  },

  'sql-query-order': {
    label: 'The order you write a query in, SELECT first, differs from the order the database runs it: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, then LIMIT.',
    caption: '**Written order vs run order.** The database starts with `FROM`, filters rows with `WHERE`, groups, filters groups with `HAVING`, and only then works out the `SELECT` list. That\'s why an alias from `SELECT` can\'t be used in `WHERE`, but can be used in `ORDER BY`.',
    html: cols([
      panel(`${title('You write')}<div class="fx-chain fx-chain--tight">${['SELECT city, COUNT(*) AS n', 'FROM customers', 'WHERE active', 'GROUP BY city', 'HAVING COUNT(*) > 1', 'ORDER BY n DESC', 'LIMIT 5'].map(x => chip(x, 'grey')).join('')}</div>`),
      panel(`${title('The database runs')}<div class="fx-chain fx-chain--tight">${[
        ['1. FROM', 'take the table'], ['2. WHERE', 'keep matching rows'], ['3. GROUP BY', 'make groups'], ['4. HAVING', 'keep matching groups'],
        ['5. SELECT', 'compute columns, aliases'], ['6. ORDER BY', 'sort (aliases work)'], ['7. LIMIT', 'keep the first rows'],
      ].map(([a, b], i) => box(a, b, i === 4 ? 'amber' : 'blue')).join('')}</div>`),
    ]),
  },

  'sql-joins': {
    label: 'Customers Ada, Grace and Linus, and three orders: two for Ada, one for Grace. An inner join gives three rows, one per matching pair, and Linus disappears. A left join keeps Linus with NULL in the order columns.',
    caption: '**INNER JOIN vs LEFT JOIN.** An inner join returns one row for every matching pair, so customers without orders vanish and customers with two orders appear twice. A `LEFT JOIN` keeps every row from the left table and fills the missing side with `NULL`; add `WHERE o.id IS NULL` to find the customers with no orders.',
    html: cols([
      panel(`${title('customers c')}${customers}`),
      panel(`${title('orders o')}${orders}`),
      panel(`${title('INNER JOIN … ON o.customer_id = c.id')}${table(['name', 'total'], [['Ada', '30'], ['Ada', '15'], ['Grace', '50']])}${note('Linus has no orders, so he\'s gone.')}`),
      panel(`${title('LEFT JOIN … ON o.customer_id = c.id')}${table(['name', 'total'], [['Ada', '30'], ['Ada', '15'], ['Grace', '50'], ['Linus', '!grey NULL']], { 3: 'new' })}${note('Every customer is kept.')}`),
    ]),
  },

  'sql-group-by': {
    label: 'Five orders from London, Paris and Rome are grouped by city into three rows: London with 2 orders totalling 45, Paris with 2 totalling 70, Rome with 1 totalling 10.',
    caption: '**GROUP BY.** Rows with the same value in the grouping column collapse into one row per group, and aggregates (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) summarise each group. Every selected column must be grouped or aggregated. `WHERE` filters rows before grouping; `HAVING` filters the groups after.',
    html: `<div class="fx-row fx-row--wide">${table(['city', 'total'], [['London', '30'], ['London', '15'], ['Paris', '50'], ['Paris', '20'], ['Rome', '10']], { 0: 'g1', 1: 'g1', 2: 'g2', 3: 'g2', 4: 'g3' })}${arr('GROUP BY city →')}${table(['city', 'COUNT(*)', 'SUM(total)'], [['London', '2', '45'], ['Paris', '2', '70'], ['Rome', '1', '10']], { 0: 'g1', 1: 'g2', 2: 'g3' })}</div>`,
  },

  'sql-window': {
    label: 'GROUP BY collapses five orders into three city rows. A window function keeps all five rows and adds a column: each city\'s total next to every order, and a running total within each city.',
    caption: '**Window functions keep the rows.** `SUM(total) OVER (PARTITION BY city)` computes the city total but writes it on **every** row instead of collapsing them. Add `ORDER BY` inside `OVER` and it becomes a running total. Ranking (`ROW_NUMBER`, `RANK`) and `LAG`/`LEAD` work the same way.',
    html: cols([
      panel(`${title('GROUP BY city: 3 rows')}${table(['city', 'sum'], [['London', '45'], ['Paris', '70'], ['Rome', '10']], { 0: 'g1', 1: 'g2', 2: 'g3' })}`),
      panel(`${title('OVER (PARTITION BY city): all 5 rows')}${table(['city', 'day', 'total', 'city_sum', 'running'], [
        ['London', '1', '30', '!amber 45', '!green 30'], ['London', '3', '15', '!amber 45', '!green 45'],
        ['Paris', '2', '50', '!amber 70', '!green 50'], ['Paris', '4', '20', '!amber 70', '!green 70'], ['Rome', '2', '10', '!amber 10', '!green 10'],
      ], { 0: 'g1', 1: 'g1', 2: 'g2', 3: 'g2', 4: 'g3' }, 'fx-tbl--num')}${note('running = SUM(total) OVER (PARTITION BY city ORDER BY day)')}`),
    ]),
  },

  'sql-index': {
    label: 'Without an index the database reads every row to find one email, a sequential scan. With an index on email it looks the value up in a sorted structure and jumps straight to the one row.',
    caption: '**What an index does.** Without one, `WHERE email = \'linus@example.com\'` reads the whole table (`Seq Scan` in `EXPLAIN`). An index keeps the column sorted with pointers to the rows, so the lookup takes a few steps (`Index Scan`). Indexes speed up reads, but every insert and update has to maintain them too.',
    html: cols([
      panel(`${title('No index: Seq Scan')}<div class="fx-chain fx-chain--tight">${['ada@…', 'grace@…', 'ken@…', 'barbara@…', 'linus@…', 'margaret@…'].map(e => box(e, e === 'linus@…' ? 'checked: match ✓' : 'checked ✕', e === 'linus@…' ? 'green' : 'grey')).join('')}</div>${note('Every row is read, even after the match.')}`),
      panel(`${title('Index on email: Index Scan')}<div class="fx-chain">${box('sorted keys', 'ada… barbara… grace… ken… linus… margaret…', 'blue')}${arr('↓ jump straight to the match')}${box('row 5', 'linus@example.com', 'green')}</div>${note('A few steps, however big the table.')}`),
    ]),
  },

  'sql-null': {
    label: 'How NULL behaves: comparing anything with NULL using equals gives NULL, meaning unknown, not true; IS NULL is the way to test for it; arithmetic with NULL gives NULL; COUNT of a column skips NULLs; COALESCE replaces NULL with a default.',
    caption: '**NULL means unknown.** Any comparison with `NULL` is unknown, and `WHERE` keeps a row only when the condition is TRUE, so `city = NULL` matches nothing. Use `IS NULL` / `IS NOT NULL`, and `COALESCE` for a fallback value.',
    html: table(['expression', 'result'], [
      ['NULL = NULL', '!amber NULL (unknown), not TRUE'],
      ["city = NULL", '!red matches no rows, ever'],
      ['city IS NULL', '!green TRUE for rows with no city'],
      ['NULL + 5', '!amber NULL'],
      ['COUNT(city)   vs   COUNT(*)', '!blue skips NULLs   vs   counts every row'],
      ["COALESCE(city, 'unknown')", "!green 'unknown' when city is NULL"],
    ], {}, 'fx-tbl--code'),
  },

  'sql-transaction': {
    label: 'A transfer in a transaction: begin, take 100 from account 1, add 100 to account 2. Commit saves both changes together; rollback, or an error, undoes both, so money is never lost halfway.',
    caption: '**Transactions: all or nothing.** Statements between `BEGIN` and `COMMIT` take effect together. If anything fails, `ROLLBACK` puts everything back, so a transfer can never take money from one account without adding it to the other. Other sessions don\'t see the changes until the commit.',
    html: `${flow([chip('BEGIN', 'navy'), arr(), chip('UPDATE … balance - 100 WHERE id = 1', 'blue'), arr(), chip('UPDATE … balance + 100 WHERE id = 2', 'blue')])}${branch(box('both UPDATEs done', 'others can\'t see them yet', 'grey'), ['COMMIT →', box('both saved ✓', 'everyone sees the new balances', 'green')], ['ROLLBACK or error →', box('neither saved', 'balances are as before BEGIN', 'red')])}`,
  },
};
