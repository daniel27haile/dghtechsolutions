/**
 * Small syntax highlighter for code blocks in notes and instructions (```sql, ```jsx, ```python, ```html …).
 * No dependencies: a sticky-regex scanner per language. Every piece of text is
 * HTML-escaped; the only markup produced is <span class="hl-…">.
 *
 * Token classes (coloured in styles.scss): hl-kw keyword, hl-str string, hl-num number,
 * hl-com comment, hl-fn function call, hl-type type / component name, hl-tag JSX/HTML tag,
 * hl-attr attribute / prop name. Languages: py, js/ts (jsx, tsx), sql, css, html and http (endpoint lists).
 */

type Rule = [cls: string | null, re: RegExp];

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const words = (list: string, flags = '') => new RegExp(`\\b(?:${list.trim().split(/\s+/).join('|')})\\b`, 'y' + flags);

const JS_KEYWORDS = `const let var function return if else for while do switch case break continue import from export default
  type interface new async await true false null undefined typeof instanceof of in class extends implements try catch
  finally throw this void as enum readonly`;

const JS_RULES: Rule[] = [
  ['hl-com', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
  // Strings stay on one line, so an apostrophe in JSX text can't colour the rest of the block.
  ['hl-str', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y],
  ['hl-tag', /<\/?[A-Za-z][\w.]*/y],
  // JSX text between a tag's ">" and the next tag or "{" stays plain (so "No items" isn't read as code).
  [null, /(?<=>)[^\s<>{}][^<>{}\n]*(?=<\/?[A-Za-z]|\{)/y],
  ['hl-attr', /[A-Za-z_][\w-]*(?==(?![=>]))/y],
  ['hl-kw', words(JS_KEYWORDS)],
  ['hl-num', /\b\d+(?:\.\d+)?\b/y],
  ['hl-fn', /[a-z_$][\w$]*(?=\s*\()/y],
  ['hl-type', /[A-Z][\w$]*/y],
  [null, /[A-Za-z_$][\w$]*/y],
];

const SQL_KEYWORDS = `select from where and or not in is null as order by asc desc limit offset insert into values update set
  delete create table primary key foreign references distinct between like ilike join inner left right full outer cross on
  group having case when then else end union intersect except all any exists default check unique constraint alter add
  drop column index view with recursive returning begin commit rollback transaction true false nulls first last over
  partition window rows range preceding following current row explain analyze cascade if`;
const SQL_TYPES = `integer int bigint smallint serial bigserial numeric decimal real double precision text varchar char date
  timestamp timestamptz time interval boolean bool json jsonb uuid`;

const SQL_RULES: Rule[] = [
  ['hl-com', /--[^\n]*|\/\*[\s\S]*?\*\//y],
  ['hl-str', /'(?:''|[^'])*'/y],
  ['hl-num', /\b\d+(?:\.\d+)?\b/y],
  ['hl-type', words(SQL_TYPES, 'i')],
  ['hl-kw', words(SQL_KEYWORDS, 'i')],
  ['hl-fn', /[A-Za-z_][\w]*(?=\s*\()/y],
  [null, /[A-Za-z_][\w]*/y],
];

const CSS_RULES: Rule[] = [
  ['hl-com', /\/\*[\s\S]*?\*\//y],
  ['hl-str', /'[^'\n]*'|"[^"\n]*"/y],
  ['hl-attr', /[a-z-]+(?=\s*:)/y],
  ['hl-num', /#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|rem|em|%|vh|vw|s|ms)?\b/y],
  ['hl-tag', /[.#]?[A-Za-z][\w-]*/y],
];

// HTML: tags, attribute names and their quoted values. Text between tags stays plain, and a quote
// only starts a string right after "=", so apostrophes in text ("we'll") can't colour the rest.
const HTML_RULES: Rule[] = [
  ['hl-com', /<!--[\s\S]*?-->/y],
  ['hl-kw', /<!doctype[^>]*>/iy],
  ['hl-tag', /<\/?[A-Za-z][\w-]*/y],
  ['hl-attr', /[A-Za-z_:@][\w:.-]*(?==)/y],
  ['hl-str', /(?<==)(?:"[^"\n]*"|'[^'\n]*')/y],
  [null, /[^<"'=\s]+/y],
];

const PY_KEYWORDS = `def return if elif else for while break continue pass import from as class try except finally raise
  with lambda yield async await global nonlocal assert del in is not and or True False None match case`;

const PY_RULES: Rule[] = [
  ['hl-com', /#[^\n]*/y],
  // Triple-quoted strings may span lines; other strings stay on one line. Prefixes like f, r, b, rb are included.
  ['hl-str', /(?:[rRbBuUfF]{1,2})?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/y],
  ['hl-attr', /@[A-Za-z_][\w.]*/y],
  ['hl-kw', words(PY_KEYWORDS)],
  ['hl-num', /\b\d[\d_]*(?:\.\d+)?\b/y],
  ['hl-fn', /[a-z_][\w]*(?=\s*\()/y],
  ['hl-type', /[A-Z][\w]*/y],
  [null, /[A-Za-z_][\w]*/y],
];

// HTTP endpoint lists ("POST /links { long_url } → 201 { code }"): methods, paths, status codes and
// snake_case field names; other words stay plain.
const HTTP_RULES: Rule[] = [
  ['hl-com', /#[^\n]*/y],
  ['hl-kw', /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/y],
  // A path, including {placeholders} inside it ("/links/{code}"); a "{" after a space starts a body instead.
  ['hl-str', /\/(?:[^\s{}]|\{\w+\})*/y],
  ['hl-num', /\b[1-5]\d\d\b/y],
  ['hl-attr', /[a-z]+(?:_[a-z0-9]+)+/y],
  [null, /[A-Za-z_][\w]*/y],
];

const LANGS: Record<string, Rule[]> = {
  http: HTTP_RULES,
  py: PY_RULES, python: PY_RULES,
  js: JS_RULES, jsx: JS_RULES, javascript: JS_RULES, ts: JS_RULES, tsx: JS_RULES, typescript: JS_RULES,
  sql: SQL_RULES, pgsql: SQL_RULES, postgresql: SQL_RULES,
  css: CSS_RULES,
  html: HTML_RULES,
};

/** True when `lang` (a code fence's info string) is a language this highlighter knows. */
export const canHighlight = (lang: string | undefined | null): boolean => !!lang && lang.toLowerCase() in LANGS;

/** HTML for `code` with token spans. Unknown languages come back escaped and uncoloured. */
export function highlight(code: string, lang: string): string {
  const rules = LANGS[lang.toLowerCase()];
  if (!rules) return escapeHtml(code);
  let out = '';
  let plain = '';
  let pos = 0;
  outer: while (pos < code.length) {
    for (const [cls, re] of rules) {
      re.lastIndex = pos;
      const m = re.exec(code);
      if (m && m[0].length) {
        if (cls) {
          out += escapeHtml(plain) + `<span class="${cls}">${escapeHtml(m[0])}</span>`;
          plain = '';
        } else plain += m[0];
        pos += m[0].length;
        continue outer;
      }
    }
    plain += code[pos++];
  }
  return out + escapeHtml(plain);
}
