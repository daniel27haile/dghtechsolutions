/**
 * Learner playgrounds: owner-only access, file validation, questions and the per-user limit.
 *
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 *
 * Uses "<TEST_MONGO_URI db>_playgrounds"; refuses database names without "test".
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import Playground, { MAX_PLAYGROUNDS_PER_USER, MAX_QUESTIONS_PER_PLAYGROUND } from '../models/Playground';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = (() => {
  if (!BASE_URI) return '';
  const u = new URL(BASE_URI);
  u.pathname = `${u.pathname.replace(/\/$/, '')}_playgrounds`;
  return u.toString();
})();
const SECRET = 'integration-test-secret-integration-test-secret-1234';
const PORT = 9300 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};

async function api(method: string, url: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, body: json };
}

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();
  const a = await User.create({ name: 'A', email: 'a@test.local', password: 'Password#12345' });
  const b = await User.create({ name: 'B', email: 'b@test.local', password: 'Password#12345' });
  const full = await User.create({ name: 'Full', email: 'full@test.local', password: 'Password#12345' });
  await Playground.insertMany(Array.from({ length: MAX_PLAYGROUNDS_PER_USER }, (_, i) => ({
    userId: full._id, title: `P${i}`, runtime: 'javascript', files: [{ name: 'main.js', content: '' }],
  })));
  const sign = (id: unknown) => jwt.sign({ id: String(id), type: 'user' }, SECRET, { expiresIn: '1h' });
  Object.assign(tokens, { a: sign(a._id), b: sign(b._id), full: sign(full._id) });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: SECRET, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('API did not start');
});

after(async () => {
  server?.kill();
  if (mongoose.connection.readyState === 1) await mongoose.disconnect();
});

test('playgrounds require sign-in', { skip }, async () => {
  assert.equal((await api('GET', '/playgrounds')).status, 401);
  assert.equal((await api('POST', '/playgrounds', undefined, { runtime: 'python' })).status, 401);
});

test('a learner creates, lists, updates and deletes their playground', { skip }, async () => {
  const created = await api('POST', '/playgrounds', tokens.a, {
    title: 'Binary search', runtime: 'python', notes: 'Find x in a sorted list', files: [{ name: 'main.py', content: 'print(1)' }],
  });
  assert.equal(created.status, 201);
  ids.a = created.body.data._id;
  assert.equal(created.body.data.runtime, 'python');

  const list = await api('GET', '/playgrounds', tokens.a);
  assert.deepEqual(list.body.data.map((p: any) => p.title), ['Binary search']);
  assert.equal(list.body.data[0].files, undefined, 'the list does not include code');

  const upd = await api('PUT', `/playgrounds/${ids.a}`, tokens.a, { title: 'Binary search v2', runtime: 'javascript', files: [{ name: 'main.py', content: 'print(2)' }] });
  assert.equal(upd.status, 200);
  const got = await api('GET', `/playgrounds/${ids.a}`, tokens.a);
  assert.equal(got.body.data.title, 'Binary search v2');
  assert.equal(got.body.data.runtime, 'python', 'runtime cannot change after creation');
  assert.equal(got.body.data.questions.length, 1, 'a new playground starts with one question');
  assert.equal(got.body.data.questions[0].title, 'Question 1');
  assert.equal(got.body.data.questions[0].files[0].content, 'print(2)', 'legacy files update the first question');
  assert.equal(got.body.data.questions[0].notes, 'Find x in a sorted list');
  assert.equal(list.body.data[0].questionCount, 1);

  assert.equal((await api('DELETE', `/playgrounds/${ids.a}`, tokens.a)).status, 200);
  assert.equal((await api('GET', `/playgrounds/${ids.a}`, tokens.a)).status, 404);
});

test("learners can't see or change someone else's playground", { skip }, async () => {
  const created = await api('POST', '/playgrounds', tokens.a, { runtime: 'javascript', files: [{ name: 'main.js', content: 'secret()' }] });
  const id = created.body.data._id;
  assert.equal(created.body.data.title, 'Untitled playground');
  assert.equal((await api('GET', `/playgrounds/${id}`, tokens.b)).status, 404);
  assert.equal((await api('PUT', `/playgrounds/${id}`, tokens.b, { title: 'mine now' })).status, 404);
  assert.equal((await api('DELETE', `/playgrounds/${id}`, tokens.b)).status, 404);
  assert.deepEqual((await api('GET', '/playgrounds', tokens.b)).body.data, []);
  assert.equal((await api('GET', '/playgrounds/not-an-id', tokens.a)).status, 404);
});

test('file names must match the runtime, and code size is limited', { skip }, async () => {
  const wrong = await api('POST', '/playgrounds', tokens.a, { runtime: 'python', files: [{ name: 'main.js', content: '' }] });
  assert.equal(wrong.status, 400);
  const badRuntime = await api('POST', '/playgrounds', tokens.a, { runtime: 'java', files: [] });
  assert.equal(badRuntime.status, 400);
  const big = await api('POST', '/playgrounds', tokens.a, { runtime: 'javascript', files: [{ name: 'main.js', content: 'x'.repeat(50_001) }] });
  assert.equal(big.status, 400);
});

test('each learner can keep a limited number of playgrounds', { skip }, async () => {
  const r = await api('POST', '/playgrounds', tokens.full, { runtime: 'javascript', files: [{ name: 'main.js', content: '' }] });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'PLAYGROUND_LIMIT');
});

test('questions: add, rename, tick done, edit code, reorder and delete', { skip }, async () => {
  const created = await api('POST', '/playgrounds', tokens.a, {
    title: 'array-pg', runtime: 'javascript',
    questions: [{ title: 'Reverse an array', notes: 'No reverse()', files: [{ name: 'main.js', content: 'q1' }] }],
  });
  assert.equal(created.status, 201);
  const id = created.body.data._id;
  const q1 = created.body.data.questions[0]._id;

  const add = await api('POST', `/playgrounds/${id}/questions`, tokens.a, { files: [{ name: 'main.js', content: 'q2' }] });
  assert.equal(add.status, 201);
  assert.equal(add.body.data.title, 'Question 2', 'new questions are numbered');
  const q2 = add.body.data._id;
  assert.equal((await api('POST', `/playgrounds/${id}/questions`, tokens.a, { files: [{ name: 'main.py', content: '' }] })).status, 400, 'files must match the runtime');

  const upd = await api('PUT', `/playgrounds/${id}/questions/${q2}`, tokens.a, { title: 'Max without max()', done: true, notes: 'n2', files: [{ name: 'main.js', content: 'q2 v2' }] });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.done, true);
  assert.equal((await api('PUT', `/playgrounds/${id}/questions/${q2}`, tokens.a, { title: '   ' })).body.data.title, 'Question 2', 'a blank name falls back to the number');

  const list = await api('GET', '/playgrounds', tokens.a);
  const row = list.body.data.find((p: any) => p._id === id);
  assert.equal(row.questionCount, 2);
  assert.equal(row.doneCount, 1);

  assert.equal((await api('PUT', `/playgrounds/${id}/questions-order`, tokens.a, { ids: [q2] })).status, 400, 'every id is required');
  assert.equal((await api('PUT', `/playgrounds/${id}/questions-order`, tokens.a, { ids: [q2, q1] })).status, 200);
  let got = (await api('GET', `/playgrounds/${id}`, tokens.a)).body.data;
  assert.deepEqual(got.questions.map((q: any) => q._id), [q2, q1]);
  assert.equal(got.questions[0].files[0].content, 'q2 v2', 'code stays with its question after reordering');

  assert.equal((await api('DELETE', `/playgrounds/${id}/questions/${q2}`, tokens.a)).status, 200);
  assert.equal((await api('DELETE', `/playgrounds/${id}/questions/${q1}`, tokens.a)).status, 409, 'the last question cannot be deleted');
  got = (await api('GET', `/playgrounds/${id}`, tokens.a)).body.data;
  assert.deepEqual(got.questions.map((q: any) => q.title), ['Reverse an array']);

  // Other learners can't touch the questions.
  assert.equal((await api('POST', `/playgrounds/${id}/questions`, tokens.b, {})).status, 404);
  assert.equal((await api('PUT', `/playgrounds/${id}/questions/${q1}`, tokens.b, { title: 'x' })).status, 404);
  assert.equal((await api('DELETE', `/playgrounds/${id}/questions/${q1}`, tokens.b)).status, 404);
  assert.equal((await api('PUT', `/playgrounds/${id}/questions/not-an-id`, tokens.a, {})).status, 404);
});

test('a playground holds a limited number of questions', { skip }, async () => {
  const created = await api('POST', '/playgrounds', tokens.b, {
    runtime: 'javascript', questions: Array.from({ length: MAX_QUESTIONS_PER_PLAYGROUND }, (_, i) => ({ title: `Q${i}`, files: [] })),
  });
  assert.equal(created.status, 201);
  const r = await api('POST', `/playgrounds/${created.body.data._id}/questions`, tokens.b, {});
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'QUESTION_LIMIT');
  await api('DELETE', `/playgrounds/${created.body.data._id}`, tokens.b);
});

test('playgrounds saved before questions existed become "Question 1" when opened', { skip }, async () => {
  const user = await User.findOne({ email: 'b@test.local' });
  const old = await Playground.collection.insertOne({
    userId: user!._id, title: 'Old one', runtime: 'python', files: [{ name: 'main.py', content: 'print("old")' }], notes: 'old notes',
    createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-02'),
  });
  const id = String(old.insertedId);
  const list = await api('GET', '/playgrounds', tokens.b);
  assert.equal(list.body.data.find((p: any) => p._id === id).questionCount, 1);
  const got = (await api('GET', `/playgrounds/${id}`, tokens.b)).body.data;
  assert.equal(got.questions.length, 1);
  assert.equal(got.questions[0].title, 'Question 1');
  assert.equal(got.questions[0].files[0].content, 'print("old")');
  assert.equal(got.questions[0].notes, 'old notes');
  const raw: any = await Playground.collection.findOne({ _id: old.insertedId });
  assert.equal(raw.files.length, 0, 'the old copy is moved, not duplicated');
  assert.equal(new Date(raw.updatedAt).toISOString(), new Date('2026-01-02').toISOString(), 'opening does not count as an edit');
});

test('a learner can duplicate their playground', { skip }, async () => {
  const created = await api('POST', '/playgrounds', tokens.b, {
    title: 'sql-pg', runtime: 'sql', questions: [{ title: 'Top salaries', files: [{ name: 'query.sql', content: 'select 1;' }] }],
  });
  const dup = await api('POST', `/playgrounds/${created.body.data._id}/duplicate`, tokens.b);
  assert.equal(dup.status, 201);
  assert.equal(dup.body.data.title, 'sql-pg (copy)');
  const got = (await api('GET', `/playgrounds/${dup.body.data._id}`, tokens.b)).body.data;
  assert.equal(got.questions[0].files[0].content, 'select 1;');
  assert.equal((await api('POST', `/playgrounds/${created.body.data._id}/duplicate`, tokens.a)).status, 404, 'only the owner can copy it');
  const full = await api('POST', `/playgrounds/${created.body.data._id}/duplicate`, tokens.full);
  assert.equal(full.status, 404);
});
