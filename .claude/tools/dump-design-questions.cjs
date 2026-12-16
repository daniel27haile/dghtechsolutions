#!/usr/bin/env node
/**
 * Dumps every System Design question (brief, requirements, solution diagram) with the engine's
 * analysis of the SOLUTION, so model answers can quote exactly the numbers learners see.
 *
 *   cd dgh-tech-solutions-api && node --require ts-node/register/transpile-only ../.claude/tools/dump-design-questions.cjs <out-dir>
 */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const design = path.join(root, 'dgh-tech-solutions-client/src/app/pages/public/hands-on/runtime/design');
const { parseDesign, analyseDesign } = require(path.join(design, 'model.ts'));
const { QUESTIONS } = require(path.join(root, 'dgh-tech-solutions-api/scripts/design-course/folder.ts'));
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const r = n => Math.round(n * 100) / 100;
for (const ex of QUESTIONS) {
  const starter = parseDesign(ex.starterFiles.find(f => f.name === 'design.json').content);
  const doc = parseDesign(ex.solutionFiles.find(f => f.name === 'design.json').content);
  const a = analyseDesign(doc, starter.requirements);
  const lines = [];
  lines.push(`# ${ex.slug} — ${ex.title} (${ex.level})`, '', ex.instructions, '');
  lines.push('## Current model answer (key points)', ex.solutionFiles.find(f => f.name === 'answer.md').content, '');
  lines.push('## Tests', ...ex.tests.map(t => `- ${t.name}`), '');
  lines.push('## Starter blocks', starter.nodes.map(n => `${n.id}:${n.type}${n.props ? JSON.stringify(n.props) : ''}`).join(', '), '');
  lines.push('## Solution blocks (engine analysis)');
  for (const n of doc.nodes) {
    const x = a.nodes[n.id];
    lines.push(`- ${n.id} ${n.type}${n.label ? ` "${n.label}"` : ''} props=${JSON.stringify(n.props ?? {})} copies=${x.copies} load r/w/s=${x.load.reads}/${x.load.writes}/${x.load.static} cap=${x.capacity} util=${r(x.utilisation * 100)}% ${x.status}${x.drainRate !== undefined ? ` drain=${x.drainRate}` : ''}`);
  }
  lines.push('## Solution connections');
  for (const e of doc.edges) { const x = a.edges[e.id]; lines.push(`- ${e.from} -> ${e.to} (${x.kind}) flow r/w/s=${x.flow.reads}/${x.flow.writes}/${x.flow.static}${e.props ? ' props=' + JSON.stringify(e.props) : ''}`); }
  lines.push('## Results', `latency: ${JSON.stringify(a.latency)}`, `availability: ${JSON.stringify(a.availability)}`, `spof: ${JSON.stringify(a.spof)} issues: ${JSON.stringify(a.issues)}`, '');
  fs.writeFileSync(path.join(out, ex.slug + '.md'), lines.join('\n'));
}
console.log(QUESTIONS.length + ' questions dumped to ' + out);
