/**
 * Renders a design write-up (answer.md, including the model answers) as safe HTML: headings,
 * paragraphs, bullet and numbered lists (nested by indentation), tables, fenced code, **bold**,
 * *italic* and `code`. A ```mermaid fence becomes a placeholder that renderMermaid() turns into a
 * diagram (the Mermaid library is only downloaded when there is one).
 *
 * Everything is HTML-escaped first; only the tags produced here are emitted.
 */
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
}

const LIST = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());

export function renderWriteUp(md: string | null | undefined): string {
  if (!md) return '';
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let para: string[] = [];
  const flushPara = () => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Fenced code (and Mermaid diagrams).
    if (/^\s*```/.test(line)) {
      flushPara();
      const lang = line.trim().slice(3).trim().toLowerCase();
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
      const body = esc(code.join('\n'));
      out.push(lang === 'mermaid'
        ? `<div class="md-mermaid"><pre class="md-mermaid__src"><code>${body}</code></pre></div>`
        : `<pre><code>${body}</code></pre>`);
      continue;
    }

    // Headings: # → h2 … #### → h5 (the page already has its own h1).
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { flushPara(); const lv = h[1].length + 1; out.push(`<h${lv}>${inline(h[2].trim())}</h${lv}>`); continue; }

    // Tables: a header row, a separator row, then body rows.
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      flushPara();
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      i--;
      out.push(`<div class="md-table"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${
        rows.map(r => `<tr>${head.map((_, j) => `<td>${inline(r[j] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    // Lists (bullets and numbers), nested by indentation.
    if (LIST.test(line)) {
      flushPara();
      const stack: { indent: number; tag: 'ul' | 'ol' }[] = [];
      let html = '';
      while (i < lines.length) {
        const m = LIST.exec(lines[i]);
        if (!m) {
          // A continuation line (indented text) joins the previous item; a blank line ends the list
          // unless another item follows.
          if (lines[i].trim() && /^\s+/.test(lines[i]) && stack.length) { html = html.replace(/<\/li>$/, '') + ' ' + inline(lines[i].trim()) + '</li>'; i++; continue; }
          if (!lines[i].trim()) {
            const next = lines.slice(i + 1).find(l => l.trim());
            if (next && LIST.test(next)) { i++; continue; }
          }
          break;
        }
        const indent = m[1].replace(/\t/g, '  ').length, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
        if (!stack.length || indent > stack[stack.length - 1].indent) {
          if (stack.length) html = html.replace(/<\/li>$/, '');
          stack.push({ indent, tag });
          html += `<${tag}>`;
        } else {
          while (stack.length > 1 && indent < stack[stack.length - 1].indent) { const t = stack.pop()!; html += `</${t.tag}></li>`; }
          // Numbers after bullets (or the reverse) at the same level start a new list.
          const top = stack[stack.length - 1];
          if (top.tag !== tag) { html += `</${top.tag}><${tag}>`; top.tag = tag; }
        }
        html += `<li>${inline(m[3])}</li>`;
        i++;
      }
      while (stack.length) { const t = stack.pop()!; html += `</${t.tag}>${stack.length ? '</li>' : ''}`; }
      out.push(html);
      i--;
      continue;
    }

    if (/^\s*(---|\*\*\*)\s*$/.test(line)) { flushPara(); out.push('<hr>'); continue; }
    if (!line.trim()) { flushPara(); continue; }
    para.push(line.trim());
  }
  flushPara();
  return out.join('');
}

let mermaidLoad: Promise<any> | null = null;
let seq = 0;

/**
 * Monaco's AMD loader puts a global `define` on the page; parts of Mermaid see it and try to
 * register as AMD modules, which fails. Hide it while Mermaid loads and draws (Monaco is loaded
 * already by then and doesn't need it).
 */
async function withoutAmd<T>(fn: () => Promise<T>): Promise<T> {
  const w = window as unknown as { define?: unknown };
  const saved = w.define;
  w.define = undefined;
  try { return await fn(); } finally { if (saved !== undefined) w.define = saved; }
}

/** Turns the Mermaid placeholders inside `root` into diagrams. The source stays visible if it fails. */
export async function renderMermaid(root: HTMLElement | null | undefined): Promise<void> {
  const blocks = root ? Array.from(root.querySelectorAll<HTMLElement>('.md-mermaid:not([data-done])')) : [];
  if (!blocks.length) return;
  for (const el of blocks) el.setAttribute('data-done', '');
  await withoutAmd(async () => {
    try {
      mermaidLoad ??= Promise.all([import('mermaid'), import('../../design-canvas/sketch-icons')]).then(([m, icons]) => {
        const mermaid = m.default;
        // Block icons for diagrams in model answers: "dgh:sql-database" etc., same as the canvas.
        mermaid.registerIconPacks([{ name: 'dgh', icons: icons.blockIconPack() }]);
        mermaid.initialize({
          startOnLoad: false, securityLevel: 'strict', theme: 'neutral',
          fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif', flowchart: { htmlLabels: false, curve: 'basis' },
        });
        return mermaid;
      });
      const mermaid = await mermaidLoad;
      for (const el of blocks) {
        const src = el.querySelector('code')?.textContent ?? '';
        try {
          const { svg } = await mermaid.render(`md-mermaid-${++seq}`, src);
          const fig = document.createElement('div');
          fig.className = 'md-mermaid__svg';
          fig.setAttribute('role', 'img');
          fig.setAttribute('aria-label', 'Architecture diagram');
          fig.innerHTML = svg;
          el.prepend(fig);
          el.classList.add('is-rendered');
        } catch { /* keep the source visible */ }
      }
    } catch { mermaidLoad = null; /* library unavailable: the source stays visible */ }
  });
}
