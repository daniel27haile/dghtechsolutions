#!/usr/bin/env node
/**
 * Split a large PDF into small chunks so each can be read in full, keeping original page
 * numbers in the file names (needed because page-range reading requires poppler/pdftoppm,
 * which is not installed). Uses pdf-lib from the API's existing node_modules; installs nothing.
 *
 *   node .claude/tools/pdf-split.mjs source.pdf --out course-drafts/<name>/sources/<pdf> [--size 10]
 *
 * Writes <out>/<base>.p001-010.pdf, <base>.p011-020.pdf, … and prints the page map.
 * Record source pages from the file name (p011-020 → pages 11–20), not the chunk's own numbering.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(join(repo, 'dgh-tech-solutions-api', 'package.json'));
let PDFDocument;
try { ({ PDFDocument } = require('pdf-lib')); }
catch { console.error('pdf-split: pdf-lib not found. Run `npm ci` in dgh-tech-solutions-api first (it is already a dependency).'); process.exit(1); }

const args = process.argv.slice(2);
const src = args.find(a => !a.startsWith('--'));
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : d; };
const out = opt('out'); const size = Math.max(1, Number(opt('size', 10)));
if (!src || !out) { console.error('usage: pdf-split.mjs source.pdf --out <folder> [--size 10]'); process.exit(2); }

let doc;
try { doc = await PDFDocument.load(await readFile(src), { ignoreEncryption: false }); }
catch (e) { console.error(`pdf-split: cannot read ${src}: ${e.message}`); process.exit(1); }
const total = doc.getPageCount();
await mkdir(out, { recursive: true });
const base = basename(src).replace(/\.pdf$/i, '');
const pad = (n) => String(n).padStart(3, '0');
for (let start = 0; start < total; start += size) {
  const end = Math.min(start + size, total);
  const chunk = await PDFDocument.create();
  const pages = await chunk.copyPages(doc, Array.from({ length: end - start }, (_, i) => start + i));
  pages.forEach(p => chunk.addPage(p));
  const file = join(out, `${base}.p${pad(start + 1)}-${pad(end)}.pdf`);
  await writeFile(file, await chunk.save());
  console.log(`pages ${start + 1}-${end} → ${file}`);
}
console.log(`${total} pages in ${Math.ceil(total / size)} chunk(s)`);
