/** Unit tests for the design runtime's file rules (no database needed). */
import test from 'node:test';
import assert from 'node:assert/strict';
import Exercise, { designFileProblem, MAX_DESIGN_BLOCKS, RUNTIME_FILE_PATTERN } from '../models/Exercise';
import Playground from '../models/Playground';

const good = JSON.stringify({ version: 1, nodes: [{ id: 'c', type: 'client', x: 0, y: 0 }, { id: 'a', type: 'appServer', x: 1, y: 0 }], edges: [{ id: 'e', from: 'c', to: 'a' }] });

test('design.json: accepts a valid design and an empty file', () => {
  assert.equal(designFileProblem(good), null);
  assert.equal(designFileProblem(''), null);
});

test('design.json: rejects broken JSON, unknown blocks, duplicate ids, dangling edges and oversized designs', () => {
  assert.match(designFileProblem('{nope')!, /not valid JSON/);
  assert.match(designFileProblem(JSON.stringify({ nodes: [{ id: 'x', type: 'mainframe' }], edges: [] }))!, /not a known block type/);
  assert.match(designFileProblem(JSON.stringify({ nodes: [{ id: 'x', type: 'client' }, { id: 'x', type: 'cache' }], edges: [] }))!, /share the id/);
  assert.match(designFileProblem(JSON.stringify({ nodes: [{ id: 'x', type: 'client' }], edges: [{ from: 'x', to: 'y' }] }))!, /doesn't exist/);
  const many = Array.from({ length: MAX_DESIGN_BLOCKS + 1 }, (_, i) => ({ id: 'n' + i, type: 'cache' }));
  assert.match(designFileProblem(JSON.stringify({ nodes: many, edges: [] }))!, /at most/);
});

const errorsOf = async (doc: { validate(): Promise<void> }) => { try { await doc.validate(); return {}; } catch (e: any) { return e.errors ?? {}; } };

test('design exercises only take design.json and answer.md, and validate the design', async () => {
  assert.ok(RUNTIME_FILE_PATTERN.design.test('design.json') && RUNTIME_FILE_PATTERN.design.test('answer.md'));
  assert.ok(!RUNTIME_FILE_PATTERN.design.test('main.js'));
  const base = { title: 'D', runtime: 'design', solutionFiles: [] };
  assert.deepEqual(Object.keys(await errorsOf(new Exercise({ ...base, starterFiles: [{ name: 'design.json', content: good }, { name: 'answer.md', content: '# Notes' }] }))), []);
  assert.ok((await errorsOf(new Exercise({ ...base, starterFiles: [{ name: 'design.json', content: '{bad' }] }))).starterFiles);
  assert.ok((await errorsOf(new Exercise({ ...base, starterFiles: [{ name: 'main.js', content: '' }] }))).starterFiles);
});

test('design playgrounds use design.json + answer.md and reject broken designs', async () => {
  const userId = '64b000000000000000000001';
  assert.equal((await errorsOf(new Playground({ userId, runtime: 'design', files: [{ name: 'design.json', content: good }, { name: 'answer.md', content: '' }] }))).files, undefined);
  assert.ok((await errorsOf(new Playground({ userId, runtime: 'design', files: [{ name: 'design.json', content: '[]x' }, { name: 'answer.md', content: '' }] }))).files);
});
