#!/usr/bin/env node
/**
 * Verifies a design path (System Design, or AI System Design with --course=ai): for every question, the SOLUTION must pass every test and the
 * STARTER must fail at least one. Uses the real checks engine and test prelude from the client
 * (hands-on/runtime/design/), run the same way the browser does: requirements come from the
 * starter design.json, then each test runs after the prelude with `design` and `analysis`.
 *
 *   cd dgh-tech-solutions-api && node --require ts-node/register/transpile-only ../.claude/tools/verify-design-course.cjs [--course=ai] [--verbose] [slug-filter]
 *
 * Exit code 1 if anything is wrong.
 */
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const design = path.join(root, 'dgh-tech-solutions-client/src/app/pages/public/hands-on/runtime/design');
const { parseDesign, analyseDesign } = require(path.join(design, 'model.ts'));
const { DESIGN_TEST_PRELUDE } = require(path.join(design, 'prelude.ts'));
const args = process.argv.slice(2);
// --course=ai checks the AI System Design path (scripts/ai-design-course); default: System Design.
const course = (args.find(a => a.startsWith('--course=')) || '--course=design').slice(9);
const COURSE_DIR = { design: 'design-course', ai: 'ai-design-course' }[course];
if (!COURSE_DIR) { console.error(`Unknown course "${course}" (use design or ai).`); process.exit(1); }
const { QUESTIONS, LEVELS } = require(path.join(root, 'dgh-tech-solutions-api/scripts', COURSE_DIR, 'folder.ts'));

const verbose = args.includes('--verbose');
const filter = args.find(a => !a.startsWith('--'));

function assert(cond, message) { if (!cond) throw new Error(message || 'Assertion failed'); }

/** Runs every test like the browser does; returns [{ name, ok, message }]. */
function runTests(ex, which) {
  const files = which === 'solution' ? ex.solutionFiles : ex.starterFiles;
  const starterDoc = parseDesign(ex.starterFiles.find(f => f.name === 'design.json').content);
  const doc = parseDesign(files.find(f => f.name === 'design.json').content);
  const analysis = analyseDesign(doc, starterDoc.requirements);
  return {
    analysis,
    results: ex.tests.map(t => {
      try {
        // eslint-disable-next-line no-new-func
        new Function('design', 'analysis', 'assert', `${DESIGN_TEST_PRELUDE}\n${t.code}`)(doc, JSON.parse(JSON.stringify(analysis)), assert);
        return { name: t.name, ok: true };
      } catch (e) {
        return { name: t.name, ok: false, message: e.message };
      }
    }),
  };
}

let problems = 0, checked = 0;
const slugs = new Set();
for (const ex of QUESTIONS) {
  if (filter && !ex.slug.includes(filter)) continue;
  checked++;
  if (slugs.has(ex.slug)) { console.log(`✕ ${ex.slug}: duplicate slug`); problems++; }
  slugs.add(ex.slug);
  let sol, sta;
  try { sol = runTests(ex, 'solution'); sta = runTests(ex, 'starter'); } catch (e) { console.log(`✕ ${ex.slug}: ${e.message}`); problems++; continue; }
  const solFails = sol.results.filter(r => !r.ok);
  const staFails = sta.results.filter(r => !r.ok);
  const issues = sol.analysis.issues;
  if (solFails.length || !staFails.length || issues.length) {
    problems++;
    console.log(`✕ ${ex.slug}`);
    for (const f of solFails) console.log(`    solution fails "${f.name}": ${f.message}`);
    if (!staFails.length) console.log('    starter passes every test (it should fail at least one)');
    for (const i of issues) console.log(`    solution analysis issue: ${i}`);
  } else if (verbose) {
    console.log(`✓ ${ex.slug}  (starter fails ${staFails.length}/${sta.results.length}: ${staFails.map(f => f.name).join('; ')})`);
  }
  if (verbose) {
    const a = sol.analysis;
    const hot = Object.values(a.nodes).filter(n => n.utilisation > 0).map(n => `${n.label} ${Math.round(n.utilisation * 100)}%`).join(', ');
    console.log(`    solution: p99 r/w ${a.latency.reads?.p99 ?? '-'}/${a.latency.writes?.p99 ?? '-'} ms · avail ${a.availability.reads ?? '-'}/${a.availability.writes ?? '-'} · ${hot}`);
  }
}
for (const l of LEVELS) {
  for (const n of l.notes) if (n.content.length > 20000) { console.log(`✕ note "${n.title}" is ${n.content.length} chars (max 20,000)`); problems++; }
}
console.log(`\n${checked} question(s) checked, ${problems} problem(s).`);
process.exitCode = problems ? 1 : 0;
