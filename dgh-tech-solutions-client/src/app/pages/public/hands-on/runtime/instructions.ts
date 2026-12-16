/**
 * Renders exercise instructions written in a small, safe subset of Markdown:
 * paragraphs, "- " bullet lists, "1. " numbered lists, `inline code`, **bold** and ``` fenced code blocks.
 * A numbered list keeps its first number (a list that starts at 4 shows 4, 5, 6…).
 * A fence with a known language (```sql, ```jsx, ```tsx …) is syntax-highlighted (see highlight.ts).
 * A ```figure name fence inserts a built-in diagram (see figures.ts); its body is ignored.
 * All text is HTML-escaped first; only the tags produced here are emitted.
 *
 * Options (off by default, so exercise instructions render exactly as before):
 *  - lineBreaks: a single newline inside a paragraph becomes a line break (course lesson
 *    notes were written as plain text shown with preserved line breaks).
 *  - headings: "## Title" and "### Title" lines become <h3> / <h4>. A "###" with no "##" before it
 *    (a note section, already split at its "## " title) is an <h3>, so no heading level is skipped.
 */
import { canHighlight, highlight } from './highlight';
import { renderFigure } from './figures';

export interface RenderOptions { lineBreaks?: boolean; headings?: boolean; }

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(s: string): string {
  return escapeHtml(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

/** A bullet ("- ", "* ") or numbered ("1. ", "1) ") list item: [marker, text]. */
const LIST_ITEM = /^\s*([-*]|\d{1,3}[.)])\s+(.*)$/;

export function renderInstructions(text: string | undefined | null, opts: RenderOptions = {}): string {
  if (!text) return '';
  const out: string[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  let list: string[] = [];
  let ordered = false;
  let start = 1;
  const flushPara = () => {
    if (para.length) out.push(`<p>${opts.lineBreaks ? para.map(inline).join('<br>') : inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list.length) {
      const items = list.map(li => `<li>${inline(li)}</li>`).join('');
      out.push(ordered ? `<ol${start !== 1 ? ` start="${start}"` : ''}>${items}</ol>` : `<ul>${items}</ul>`);
    }
    list = [];
  };

  let sawH3 = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flushPara(); flushList();
      const lang = line.trim().slice(3).trim().split(/\s+/)[0];
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
      if (lang === 'figure') { out.push(renderFigure(line.trim().slice(3).trim().split(/\s+/)[1] ?? '')); continue; }
      out.push(canHighlight(lang)
        ? `<pre class="hl-code"><code class="hl" data-lang="${escapeHtml(lang.toLowerCase())}">${highlight(code.join('\n'), lang)}</code></pre>`
        : `<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
    } else if (opts.headings && /^#{2,3}\s+\S/.test(line)) {
      flushPara(); flushList();
      const sub = line.startsWith('###');
      const level = sub && sawH3 ? 4 : 3;
      if (!sub) sawH3 = true;
      out.push(`<h${level}>${inline(line.replace(/^#{2,3}\s+/, '').trim())}</h${level}>`);
    } else if (LIST_ITEM.test(line)) {
      flushPara();
      const m = LIST_ITEM.exec(line)!;
      const isOrdered = /\d/.test(m[1]);
      // A switch between bullets and numbers starts a new list.
      if (list.length && isOrdered !== ordered) flushList();
      if (!list.length) { ordered = isOrdered; start = isOrdered ? parseInt(m[1], 10) : 1; }
      list.push(m[2]);
    } else if (!line.trim()) {
      flushPara();
      // A blank line between two list items keeps them in one list.
      const next = lines.slice(i + 1).find(l => l.trim());
      if (!next || !LIST_ITEM.test(next)) flushList();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara(); flushList();
  return out.join('');
}
