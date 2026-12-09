/**
 * Small Emmet-like helpers for JSX in the Monaco editor (.jsx / .tsx files only):
 *  - type a tag name such as `div` or `h2` where an element can go, press Enter or Tab → `<div>|</div>`;
 *  - type the `>` of an opening tag (`<section className="x">`) → its closing tag is added after the cursor.
 * Monaco's TypeScript mode has neither (VS Code gets them from Emmet / its TS extension).
 */
import type * as MonacoNs from 'monaco-editor';

type Monaco = typeof MonacoNs;

export const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'track', 'wbr', 'area', 'col', 'embed']);

export const JSX_TAGS = [
  'div', 'span', 'p', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'button', 'input', 'label', 'form',
  'textarea', 'select', 'option', 'img', 'section', 'header', 'footer', 'main', 'nav', 'article', 'aside', 'strong',
  'em', 'small', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'code', 'pre', 'blockquote', 'fieldset',
  'legend', 'dl', 'dt', 'dd', 'figure', 'figcaption', 'details', 'summary', 'dialog', 'time', 'mark',
];

export const isJsxFile = (path: string) => /\.(jsx|tsx)$/i.test(path);

/**
 * True when a tag name typed right after `before` (the line's text before the word) would start a JSX element:
 * at the start of a line, or after `(`, `>`, `?`, `:`, `return`, `=>`, `&&` or `||`. Never inside a string,
 * after a dot (`items.map`) or after `const` / `let` / `function` names.
 */
export function canStartElement(before: string): boolean {
  for (const q of ["'", '"', '`']) if ((before.split(q).length - 1) % 2 === 1) return false;
  return /(^\s*|[(>?:]\s*|\breturn\s+|=>\s*|&&\s*|\|\|\s*)$/.test(before);
}

/** The snippet for a tag: `<div>$0</div>`, or `<img $0/>` for elements that can't have children. */
export function tagSnippet(tag: string): string {
  return VOID_TAGS.has(tag) ? `<${tag} $0/>` : `<${tag}>$0</${tag}>`;
}

/**
 * The closing tag to add after the user typed the `>` that ends `before` (the line up to the cursor), or null.
 * `<div className="a">` → `</div>`; not for `<br>`, `<Card />`, `=>`, comparisons or generics such as `useRef<HTMLInputElement>`.
 */
export function closingTagFor(before: string, after: string): string | null {
  if (!before.endsWith('>')) return null;
  for (let i = before.length - 2; i >= 0; i--) {
    if (before[i] !== '<' || !/[A-Za-z]/.test(before[i + 1] ?? '') || (i > 0 && /[\w$.\])]/.test(before[i - 1]))) continue;
    const tag = /^[A-Za-z][\w.]*/.exec(before.slice(i + 1))![0];
    const end = before.length - 1;
    let j = i + 1 + tag.length;
    if (j < end && !/\s/.test(before[j])) continue; // "<string[]>" and similar are not tags
    let quote = '';
    let depth = 0;
    let ok = true;
    for (; j < end; j++) {
      const c = before[j];
      if (quote) { if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'" || (c === '`' && depth > 0)) quote = c;
      else if (c === '{') depth++;
      else if (c === '}') { if (--depth < 0) { ok = false; break; } }
      else if (c === '>' && depth === 0) return null; // this tag was already closed earlier on the line
    }
    if (!ok) continue; // the "<" was inside an expression, e.g. {a < b}; look further left
    if (quote || depth) return null; // the ">" just typed is inside a value
    if (before.slice(0, end).trimEnd().endsWith('/') || VOID_TAGS.has(tag)) return null;
    const close = `</${tag}>`;
    return after.trimStart().startsWith(close) ? null : close;
  }
  return null;
}

/** Register the helpers once per page (Monaco's language providers are global). */
export function registerJsxHelpers(monaco: Monaco): void {
  const w = monaco as Monaco & { __dghJsx?: boolean };
  if (w.__dghJsx) return;
  w.__dghJsx = true;

  for (const lang of ['typescript', 'javascript']) {
    monaco.languages.registerCompletionItemProvider(lang, {
      provideCompletionItems(model, position) {
        if (!isJsxFile(model.uri.path)) return { suggestions: [] };
        const word = model.getWordUntilPosition(position);
        if (!word.word || !/^[a-z][a-z0-9]*$/.test(word.word)) return { suggestions: [] };
        const before = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
        if (!canStartElement(before)) return { suggestions: [] };
        const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
        const suggestions = JSX_TAGS.filter(t => t.startsWith(word.word)).map(tag => ({
          label: tag,
          kind: monaco.languages.CompletionItemKind.Snippet,
          detail: VOID_TAGS.has(tag) ? `<${tag} />` : `<${tag}></${tag}>`,
          documentation: 'JSX element',
          insertText: tagSnippet(tag),
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          sortText: '!' + tag,
          preselect: tag === word.word,
        }));
        return { suggestions };
      },
    });
  }

  monaco.editor.onDidCreateEditor(created => {
    const editor = created as MonacoNs.editor.ICodeEditor;
    editor.onDidChangeModelContent(e => {
      // Only a single ">" typed by the learner (not undo/redo, paste or a programmatic replace).
      if (e.isUndoing || e.isRedoing || e.isFlush || e.changes.length !== 1) return;
      const change = e.changes[0];
      if (change.text !== '>' || change.rangeLength !== 0) return;
      const model = editor.getModel();
      if (!model || !isJsxFile(model.uri.path)) return;
      const lineNumber = change.range.startLineNumber;
      const column = change.range.startColumn + 1; // just after the ">"
      const line = model.getLineContent(lineNumber);
      const close = closingTagFor(line.slice(0, column - 1), line.slice(column - 1));
      if (!close) return;
      // Edit after Monaco finishes this change; keep the cursor between the tags.
      queueMicrotask(() => {
        if (editor.getModel() !== model || model.getLineContent(lineNumber) !== line) return;
        editor.executeEdits('jsx-close-tag', [{ range: new monaco.Range(lineNumber, column, lineNumber, column), text: close }],
          [new monaco.Selection(lineNumber, column, lineNumber, column)]);
      });
    });
  });
}
