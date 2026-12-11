/**
 * Renders exercise instructions written in a small, safe subset of Markdown:
 * paragraphs, "- " lists, `inline code`, **bold** and ``` fenced code blocks.
 * A fence with a known language (```sql, ```jsx, ```tsx …) is syntax-highlighted (see highlight.ts).
 * A ```figure name fence inserts a built-in diagram (see figures.ts); its body is ignored.
 * All text is HTML-escaped first; only the tags produced here are emitted.
 *
 * Options (off by default, so exercise instructions render exactly as before):
 *  - lineBreaks: a single newline inside a paragraph becomes a line break (course lesson
 *    notes were written as plain text shown with preserved line breaks).
 *  - headings: "## Title" and "### Title" lines become <h3> / <h4>.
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

export function renderInstructions(text: string | undefined | null, opts: RenderOptions = {}): string {
  if (!text) return '';
  const out: string[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${opts.lineBreaks ? para.map(inline).join('<br>') : inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => { if (list.length) out.push(`<ul>${list.map(li => `<li>${inline(li)}</li>`).join('')}</ul>`); list = []; };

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
      const level = line.startsWith('###') ? 4 : 3;
      out.push(`<h${level}>${inline(line.replace(/^#{2,3}\s+/, '').trim())}</h${level}>`);
    } else if (/^\s*[-*]\s+/.test(line)) {
      flushPara();
      list.push(line.replace(/^\s*[-*]\s+/, ''));
    } else if (!line.trim()) {
      flushPara();
      // A blank line between two list items keeps them in one list.
      const next = lines.slice(i + 1).find(l => l.trim());
      if (!next || !/^\s*[-*]\s+/.test(next)) flushList();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara(); flushList();
  return out.join('');
}
