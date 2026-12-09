#!/usr/bin/env node
/**
 * Validates a course/question-bank draft made by the dgh-course-author agent.
 *
 *   node .claude/tools/validate-draft.mjs course-drafts/<name>/draft.json
 *
 * Checks the draft against what the DGH API accepts today:
 *   - MULTIPLE_CHOICE (McqQuestion): question, exactly four non-empty choices A–D,
 *     correctAnswer A|B|C|D, explanation (may be empty), order, phase 1|2.
 *   - SHORT_ANSWER (ShortAnswerCard): question, answer, explanation, order, phase 1|2.
 *   - Resource level is one of the three Resource.level values.
 * …and the review rules: every item cites a known source; "ready" items have no blocking
 * flags; "needs_review" items say why; AI suggestions only when the draft opted in, and kept
 * apart from the real answer fields. Topic/difficulty are review notes (no API field).
 *
 * Exit 0 = structurally valid (flagged items are expected and listed). Exit 1 = errors.
 * Reads only the draft folder; no network, no database.
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const LEVELS = ['Beginner → Intermediate', 'Intermediate → Advanced', 'All Levels'];
const TYPES = ['MULTIPLE_CHOICE', 'SHORT_ANSWER'];
const SOURCE_KINDS = ['pdf', 'docx', 'image', 'text', 'prompt'];
const FLAGS = {
  // blocking: the item cannot be imported until a person resolves it
  illegible: true, missing_answer: true, missing_choices: true, not_four_choices: true,
  multiple_correct: true, conflicting_answer: true, answer_key_mismatch: true,
  uncertain_extraction: true, depends_on_image: true, incomplete_question: true,
  // informational: worth a look, does not block
  missing_explanation: false, possible_duplicate: false, formatting_lost: false, ai_suggestion_present: false,
};
const STATUSES = ['ready', 'needs_review'];

const file = process.argv[2];
if (!file) { console.error('usage: validate-draft.mjs <draft.json>'); process.exit(2); }
let d;
try { d = JSON.parse(readFileSync(file, 'utf8')); }
catch (e) { console.error(`✗ ${file} is not valid JSON: ${e.message}`); process.exit(1); }

const errors = []; const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const str = (v) => typeof v === 'string' && v.trim().length > 0;

// ---- top level -----------------------------------------------------------------------
if (d.draftVersion !== 1) err('draft', 'draftVersion must be 1');
if (typeof d.aiSuggestions !== 'boolean') err('draft', 'aiSuggestions must be true or false');
if (!Array.isArray(d.sources) || d.sources.length === 0) err('draft', 'sources must list at least one source');
const sourceIds = new Set();
for (const [i, s] of (d.sources ?? []).entries()) {
  const at = `sources[${i}]`;
  if (!str(s.id)) err(at, 'id is required'); else if (sourceIds.has(s.id)) err(at, `duplicate id ${s.id}`); else sourceIds.add(s.id);
  if (!SOURCE_KINDS.includes(s.kind)) err(at, `kind must be one of ${SOURCE_KINDS.join(', ')}`);
  if (!str(s.name)) err(at, 'name is required (file name, or e.g. "prompt, block 1")');
}

const banks = Array.isArray(d.banks) ? d.banks : [];
if (banks.length === 0 && !d.course) err('draft', 'nothing to review: add at least one bank or a course outline');

// ---- banks (one per DGH study resource) ---------------------------------------------------
const stats = { items: 0, ready: 0, review: 0, flags: {} };
const bankKeys = new Set();
for (const [b, bank] of banks.entries()) {
  const at = `banks[${b}]`;
  if (!str(bank.key)) err(at, 'key is required (used to link lessons)'); else if (bankKeys.has(bank.key)) err(at, `duplicate key ${bank.key}`); else bankKeys.add(bank.key);
  const r = bank.resource ?? {};
  if (!str(r.title)) err(`${at}.resource`, 'title is required');
  if (!TYPES.includes(r.type)) err(`${at}.resource`, `type must be ${TYPES.join(' or ')}`);
  if (r.level !== undefined && !LEVELS.includes(r.level)) err(`${at}.resource`, `level must be one of: ${LEVELS.join(' | ')}`);
  if (r.tags !== undefined && (!Array.isArray(r.tags) || r.tags.some(t => !str(t)))) err(`${at}.resource`, 'tags must be non-empty strings');
  if (r.isPublished !== undefined && r.isPublished !== false) err(`${at}.resource`, 'drafts are never published: isPublished must be false or absent');

  const items = bank.items ?? [];
  if (!Array.isArray(items) || items.length === 0) err(at, 'items must be a non-empty list');
  const orders = [];
  for (const [i, q] of items.entries()) {
    const w = `${at}.items[${i}] (order ${q.order ?? '?'})`;
    stats.items++;
    orders.push(q.order);
    if (!Number.isInteger(q.order) || q.order < 1) err(w, 'order must be a whole number from 1');
    if (![1, 2].includes(q.phase ?? 1)) err(w, 'phase must be 1 or 2');
    const rv = q.review ?? {};
    if (!STATUSES.includes(rv.status)) err(w, 'review.status must be "ready" or "needs_review"');
    const src = rv.source ?? {};
    if (!str(src.sourceId) || !sourceIds.has(src.sourceId)) err(w, 'review.source.sourceId must match a listed source');
    if (!str(src.location)) err(w, 'review.source.location is required (e.g. "page 3, question 4" or "image, top half")');
    const flags = Array.isArray(rv.flags) ? rv.flags : [];
    for (const f of flags) {
      if (!(f?.code in FLAGS)) err(w, `unknown flag "${f?.code}"`);
      else stats.flags[f.code] = (stats.flags[f.code] ?? 0) + 1;
      if (!str(f?.detail)) err(w, `flag ${f?.code} needs a detail explaining it`);
    }
    const blocking = flags.filter(f => FLAGS[f?.code] === true);
    if (rv.suggested !== undefined) {
      if (!d.aiSuggestions) err(w, 'review.suggested is only allowed when aiSuggestions is true (the owner asked for suggestions)');
      if (!flags.some(f => f?.code === 'ai_suggestion_present')) err(w, 'items with review.suggested must carry the ai_suggestion_present flag');
    }

    const isMcq = r.type === 'MULTIPLE_CHOICE';
    // What the API would accept as-is:
    const apiProblems = [];
    if (!str(q.question)) apiProblems.push('question is empty');
    if (isMcq) {
      const c = q.choices ?? {};
      const keys = Object.keys(c);
      if (keys.some(k => !['A', 'B', 'C', 'D'].includes(k))) apiProblems.push(`choices may only be A–D (found ${keys.join(', ')}); put the source's options in review.originalChoices`);
      for (const k of ['A', 'B', 'C', 'D']) if (!str(c[k])) apiProblems.push(`choice ${k} is empty`);
      if (!['A', 'B', 'C', 'D'].includes(q.correctAnswer)) apiProblems.push('correctAnswer is not A–D');
      if (q.answer !== undefined) apiProblems.push('multiple-choice items use correctAnswer, not answer');
    } else {
      if (!str(q.answer)) apiProblems.push('answer is empty');
      if (q.choices !== undefined || q.correctAnswer !== undefined) apiProblems.push('short-answer items use answer, not choices/correctAnswer');
    }
    if (q.explanation !== undefined && typeof q.explanation !== 'string') apiProblems.push('explanation must be text');

    if (rv.status === 'ready') {
      stats.ready++;
      if (apiProblems.length) err(w, `marked ready but the API would reject it: ${apiProblems.join('; ')}`);
      if (blocking.length) err(w, `marked ready but has blocking flags: ${blocking.map(f => f.code).join(', ')}`);
      if (rv.suggested !== undefined) err(w, 'marked ready while relying on an AI suggestion; a person must confirm it first');
    } else if (rv.status === 'needs_review') {
      stats.review++;
      if (!blocking.length) err(w, 'needs_review must carry at least one blocking flag saying why');
      if (apiProblems.length && !blocking.length) warnings.push(`${w}: ${apiProblems.join('; ')}`);
    }
    if (q.correctAnswer && rv.suggested?.correctAnswer && q.correctAnswer === rv.suggested.correctAnswer && rv.status !== 'ready' && !flags.some(f => f.code === 'ai_suggestion_present')) {
      err(w, 'suggested answer appears copied into correctAnswer');
    }
  }
  const sorted = [...orders].sort((a, b) => a - b);
  if (sorted.some((o, i) => o !== i + 1)) err(at, `orders must run 1..${orders.length} without gaps or repeats (found ${orders.join(', ')})`);
}

// ---- optional course outline --------------------------------------------------------------
if (d.course) {
  const c = d.course;
  if (!str(c.title)) err('course', 'title is required');
  if (c.isPublished !== undefined && c.isPublished !== false) err('course', 'drafts are never published: isPublished must be false or absent');
  for (const [m, mod] of (c.modules ?? []).entries()) {
    if (!str(mod.title)) err(`course.modules[${m}]`, 'title is required');
    for (const [l, les] of (mod.lessons ?? []).entries()) {
      const at = `course.modules[${m}].lessons[${l}]`;
      if (!str(les.title)) err(at, 'title is required');
      if (les.bankKey !== undefined && !bankKeys.has(les.bankKey)) err(at, `bankKey "${les.bankKey}" does not match a bank`);
      if (les.source !== undefined && !sourceIds.has(les.source.sourceId)) err(at, 'source.sourceId must match a listed source');
    }
  }
}

// ---- review sheet ---------------------------------------------------------------------
const sheet = join(dirname(file), 'review.md');
if (!existsSync(sheet)) err('draft', `review sheet missing: ${sheet}`);

// ---- report ---------------------------------------------------------------------------
console.log(`Draft: ${file}`);
console.log(`Items: ${stats.items}  ·  ready to enter: ${stats.ready}  ·  need your review: ${stats.review}`);
const fl = Object.entries(stats.flags);
if (fl.length) console.log(`Flags: ${fl.map(([k, v]) => `${k} ×${v}`).join(', ')}`);
for (const w of warnings) console.log(`  note: ${w}`);
if (errors.length) {
  console.log(`\n✗ ${errors.length} problem(s):`);
  for (const e of errors) console.log(`  - ${e}`);
  process.exit(1);
}
console.log('\n✓ Draft is valid. Items marked "ready" match what the admin forms accept; resolve the flagged ones before entering them.');
