/**
 * Downloads the Python libraries learners may import (runtime/py-packages.json) and everything
 * they depend on, as listed in the Pyodide lock file of the installed `pyodide` npm package.
 *
 * - Source: the Pyodide release on jsDelivr for exactly that version.
 * - Every file is checked against the SHA-256 in the lock file before it is kept, and again
 *   when cached files are reused, so a tampered or truncated download never ships.
 * - Output: vendor/pyodide-packages/ (git-ignored). angular.json copies it next to pyodide.mjs,
 *   which is where Pyodide looks for packages, so the site serves them itself.
 *
 *   node scripts/pyodide-packages/fetch.mjs      (runs before start / build automatically)
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'vendor', 'pyodide-packages');
const { version } = JSON.parse(readFileSync(join(root, 'node_modules/pyodide/package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'node_modules/pyodide/pyodide-lock.json'), 'utf8'));
const { packages: wanted } = JSON.parse(readFileSync(join(root, 'src/app/pages/public/hands-on/runtime/py-packages.json'), 'utf8'));
const BASE = `https://cdn.jsdelivr.net/pyodide/v${version}/full/`;

/** The packages and every dependency, by lock-file name. */
function closure(names) {
  const seen = new Set();
  const visit = name => {
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    const pkg = lock.packages[key];
    if (!pkg) throw new Error(`"${name}" is not in Pyodide ${version}'s lock file.`);
    seen.add(key);
    (pkg.depends ?? []).forEach(visit);
  };
  names.forEach(visit);
  return [...seen].sort().map(k => lock.packages[k]);
}

const sha256 = buf => createHash('sha256').update(buf).digest('hex');

async function download(pkg) {
  const target = join(out, pkg.file_name);
  if (existsSync(target) && sha256(readFileSync(target)) === pkg.sha256) return { pkg, bytes: readFileSync(target).length, cached: true };
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(BASE + pkg.file_name);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const got = sha256(buf);
      if (got !== pkg.sha256) throw new Error(`checksum mismatch (expected ${pkg.sha256}, got ${got})`);
      writeFileSync(target, buf);
      return { pkg, bytes: buf.length, cached: false };
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`Could not download ${pkg.file_name}: ${lastError?.message ?? lastError}`);
}

async function main() {
  mkdirSync(out, { recursive: true });
  const pkgs = closure(wanted);
  const results = [];
  for (let i = 0; i < pkgs.length; i += 4) results.push(...await Promise.all(pkgs.slice(i, i + 4).map(download)));
  // Drop files from an older version or a library no longer offered.
  const keep = new Set(pkgs.map(p => p.file_name));
  for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(join(out, f));
  const fresh = results.filter(r => !r.cached).length;
  const mb = results.reduce((n, r) => n + r.bytes, 0) / 1e6;
  console.log(`Python libraries: ${results.length} files (${mb.toFixed(1)} MB) for ${wanted.join(', ')}; ${fresh ? fresh + ' downloaded' : 'all already downloaded'}.`);
}

main().catch(err => { console.error(err.message ?? err); process.exit(1); });
