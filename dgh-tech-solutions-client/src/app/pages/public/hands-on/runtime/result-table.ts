/** Helpers shared by the result tables of SQL runs and of Python data runs. */

const NUMBER = /^[-+]?(\d[\d,]*(\.\d*)?|\.\d+)(e[+-]?\d+)?$|^[-+]?(inf|nan)$/i;

/** Without column types: a column holds numbers when every value shown is a number or missing (and one is not missing). */
export function guessNumeric(columns: readonly string[], rows: readonly (readonly (string | null)[])[]): boolean[] {
  return columns.map((_, i) => {
    let seen = false;
    for (const r of rows) {
      const v = r[i];
      if (v === null || v === undefined) continue;
      if (!NUMBER.test(v.trim())) return false;
      seen = true;
    }
    return seen;
  });
}

/** Tab-separated text, which pastes into a spreadsheet as columns. Missing values become empty cells. */
export function toTsv(columns: readonly string[], rows: readonly (readonly (string | null)[])[]): string {
  const clean = (v: string | null) => (v ?? '').replace(/[\t\n\r]+/g, ' ');
  return [columns.map(clean), ...rows.map(r => r.map(clean))].map(r => r.join('\t')).join('\n');
}

export const countLabel = (n: number, one: string, many = one + 's'): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
