/**
 * Exercise folders: Easy → Medium → Advanced levels, visibility, admin management.
 *
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 *
 * Uses "<TEST_MONGO_URI db>_folders" so it can run alongside the other suites.
 * Refuses to run unless the database name contains "test"; the database is dropped first.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser';
import User from '../models/User';
import Exercise from '../models/Exercise';
import ExerciseFolder from '../models/ExerciseFolder';
import { exerciseSamples } from '../scripts/exerciseSamples';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = (() => {
  if (!BASE_URI) return '';
  const u = new URL(BASE_URI);
  u.pathname = `${u.pathname.replace(/\/$/, '')}_folders`;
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

const sql = exerciseSamples.find(s => s.runtime === 'sql')!;
const js = exerciseSamples.find(s => s.runtime === 'javascript')!;

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();

  const admin = await AdminUser.create({ username: 'fadmin', email: 'fadmin@test.local', password: 'Password#12345', fullName: 'Admin', role: 'admin' } as any);
  const learner = await User.create({ name: 'Learner', email: 'flearner@test.local', password: 'Password#12345' });

  const folder = await ExerciseFolder.create({
    title: 'SQL path', runtime: 'sql', isPublished: true,
    levels: [{ level: 'Beginner', intro: 'Basics', notes: [{ title: 'Reading data', content: '## SELECT' }], checklist: '- tick', doneMessage: 'Well done' }],
  });
  const hidden = await ExerciseFolder.create({ title: 'Hidden path', runtime: 'sql', isPublished: false });
  const mk = (slug: string, level: string, sortOrder: number, extra: Record<string, unknown> = {}) =>
    Exercise.create({ ...sql, slug, title: slug, level, folderId: folder._id, isPublished: true, sortOrder, ...extra });
  const e1 = await mk('f-easy-1', 'Beginner', 1);
  const e2 = await mk('f-easy-2', 'Beginner', 2);
  await mk('f-medium-1', 'Intermediate', 1);
  await mk('f-easy-draft', 'Beginner', 3, { isPublished: false });
  await Exercise.create({ ...sql, slug: 'f-in-hidden', title: 'In hidden folder', folderId: hidden._id, isPublished: true });
  await Exercise.create({ ...sql, slug: 'f-standalone', title: 'Standalone', isPublished: true });

  Object.assign(ids, { folder: String(folder._id), hidden: String(hidden._id), e1: String(e1._id), e2: String(e2._id) });
  Object.assign(tokens, {
    admin: jwt.sign({ id: String(admin._id) }, SECRET, { expiresIn: '1h' }),
    learner: jwt.sign({ id: String(learner._id), type: 'user' }, SECRET, { expiresIn: '1h' }),
  });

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

test('published folders list per-level counts; unpublished folders are hidden', { skip }, async () => {
  const r = await api('GET', '/exercises/folders');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((f: any) => f.slug), ['sql-path']);
  const f = r.body.data[0];
  assert.deepEqual(f.levels.map((l: any) => [l.level, l.total]), [['Beginner', 2], ['Intermediate', 1], ['Advanced', 0]]);
  assert.equal(f.total, 3);
  // Level preview for the path card: topics from the level's notes, plus the notes count.
  assert.deepEqual([f.levels[0].highlights, f.levels[0].moreTopics, f.levels[0].notes], [['SELECT'], 0, 1]);
  assert.deepEqual([f.levels[1].highlights, f.levels[1].notes], [[], 0]);
  assert.equal(f.levels[0].notes.content, undefined, 'note bodies are not sent');
  assert.equal((await api('GET', '/exercises/folders/hidden-path')).status, 404);
});

test('folder detail returns levels in order with notes and published questions in sort order', { skip }, async () => {
  const r = await api('GET', '/exercises/folders/sql-path');
  assert.equal(r.status, 200);
  const [easy, medium, advanced] = r.body.data.levels;
  assert.equal(easy.level, 'Beginner');
  assert.equal(easy.notes[0].title, 'Reading data');
  assert.equal(easy.doneMessage, 'Well done');
  // Signed out: only the first question is open; the rest keep their place without content.
  assert.deepEqual(easy.exercises.map((e: any) => [e.slug, e.locked]), [['f-easy-1', false], ['', true]]);
  assert.deepEqual(medium.exercises.map((e: any) => [e.slug, e.title, e.locked]), [['', '', true]]);
  assert.deepEqual([easy.locked, medium.locked, advanced.locked], [false, true, true]);
  assert.equal(advanced.exercises.length, 0);
  for (const e of easy.exercises) { assert.equal(e.tests, undefined); assert.equal(e.solutionFiles, undefined); }
});

test('exercises in an unpublished folder are hidden everywhere; others carry their folder', { skip }, async () => {
  const list = await api('GET', '/exercises');
  const slugs = list.body.data.map((e: any) => e.slug);
  assert.ok(!slugs.includes('f-in-hidden'));
  assert.ok(slugs.includes('f-standalone'));
  assert.equal(list.body.data.find((e: any) => e.slug === 'f-easy-1').folder.slug, 'sql-path');
  assert.equal(list.body.data.find((e: any) => e.slug === 'f-standalone').folder, null);
  assert.equal((await api('GET', '/exercises/f-in-hidden')).status, 404);
  assert.equal((await api('GET', '/exercises/f-easy-1')).body.data.folder.slug, 'sql-path');
  const summary = await api('GET', '/exercises/me/summary', tokens.learner);
  assert.equal(summary.body.data.totals.available, 4, 'standalone + 3 published folder questions');
});

test('a learner sees their progress per level', { skip }, async () => {
  await api('PUT', '/exercises/f-easy-1/progress', tokens.learner, { result: { passed: 2, total: 2 } });
  const r = await api('GET', '/exercises/folders', tokens.learner);
  const easy = r.body.data[0].levels[0];
  assert.deepEqual([easy.passed, easy.total], [1, 2]);
  const d = await api('GET', '/exercises/folders/sql-path', tokens.learner);
  assert.deepEqual(d.body.data.levels[0].exercises.map((e: any) => e.status), ['PASSED', null]);
});

test('questions open one at a time, and each level opens when the one before is passed', { skip }, async () => {
  // The learner has passed f-easy-1 (previous test): f-easy-2 is open, Medium is still locked.
  let d = await api('GET', '/exercises/folders/sql-path', tokens.learner);
  let [easy, medium] = d.body.data.levels;
  assert.deepEqual(easy.exercises.map((e: any) => e.locked), [false, false]);
  assert.equal(medium.locked, true);
  assert.equal(medium.exercises[0].slug, '');

  const locked = await api('GET', '/exercises/f-medium-1', tokens.learner);
  assert.equal(locked.status, 200);
  assert.equal(locked.body.data.locked, true);
  assert.equal(locked.body.data.lockReason, 'order');
  assert.equal(locked.body.data.blockedBy.slug, 'f-easy-2');
  assert.equal(locked.body.data.title, '');
  assert.equal(locked.body.data.instructions, undefined);
  assert.equal(locked.body.data.tests, undefined);

  const save = await api('PUT', '/exercises/f-medium-1/progress', tokens.learner, { result: { passed: 1, total: 1 } });
  assert.equal(save.status, 403);
  assert.equal(save.body.code, 'QUESTION_LOCKED');
  assert.equal((await api('GET', '/exercises/f-medium-1/solution', tokens.learner)).status, 403);

  const list = await api('GET', '/exercises', tokens.learner);
  assert.ok(!list.body.data.some((e: any) => e.slug === 'f-medium-1'), 'a locked question is not listed by slug');
  assert.equal(list.body.data.filter((e: any) => e.locked).length, 1);

  // Signed out, the second question points back to the first.
  const anon = await api('GET', '/exercises/f-easy-2');
  assert.equal(anon.body.data.lockReason, 'order');
  assert.equal(anon.body.data.blockedBy.slug, 'f-easy-1');

  // Passing the last Easy question unlocks Medium.
  assert.equal((await api('PUT', '/exercises/f-easy-2/progress', tokens.learner, { result: { passed: 2, total: 2 } })).status, 200);
  d = await api('GET', '/exercises/folders/sql-path', tokens.learner);
  [easy, medium] = d.body.data.levels;
  assert.equal(medium.locked, false);
  assert.deepEqual(medium.exercises.map((e: any) => [e.slug, e.locked]), [['f-medium-1', false]]);
  const open = await api('GET', '/exercises/f-medium-1', tokens.learner);
  assert.equal(open.body.data.locked, false);
  assert.ok(open.body.data.instructions);
  const cards = await api('GET', '/exercises/folders', tokens.learner);
  assert.deepEqual(cards.body.data[0].levels.map((l: any) => l.locked), [false, false, true], 'Advanced (no questions yet) waits for Medium');
});

test('admin: folder routes need an admin', { skip }, async () => {
  assert.equal((await api('GET', '/exercises/admin/folders')).status, 401);
  assert.equal((await api('GET', '/exercises/admin/folders', tokens.learner)).status, 401);
});

test('admin: create, list counts, update, and levels always come back as Easy, Medium, Advanced', { skip }, async () => {
  const c = await api('POST', '/exercises/admin/folders', tokens.admin, { title: 'Python basics', runtime: 'python' });
  assert.equal(c.status, 201);
  assert.equal(c.body.data.slug, 'python-basics');
  assert.deepEqual(c.body.data.levels.map((l: any) => l.level), ['Beginner', 'Intermediate', 'Advanced']);
  const u = await api('PUT', `/exercises/admin/folders/${c.body.data._id}`, tokens.admin, {
    levels: [{ level: 'Advanced', intro: 'Hard ones' }, { level: 'Beginner', intro: 'Easy ones' }],
  });
  assert.equal(u.status, 200);
  assert.deepEqual(u.body.data.levels.map((l: any) => [l.level, l.intro]), [['Beginner', 'Easy ones'], ['Intermediate', ''], ['Advanced', 'Hard ones']]);
  const dup = await api('PUT', `/exercises/admin/folders/${c.body.data._id}`, tokens.admin, { levels: [{ level: 'Beginner' }, { level: 'Beginner' }] });
  assert.equal(dup.status, 400);

  const list = await api('GET', '/exercises/admin/folders', tokens.admin);
  const sqlFolder = list.body.data.find((f: any) => f.slug === 'sql-path');
  assert.deepEqual(sqlFolder.counts.map((x: any) => [x.total, x.published]), [[3, 2], [1, 1], [0, 0]]);
  const detail = await api('GET', `/exercises/admin/folders/${ids.folder}`, tokens.admin);
  assert.equal(detail.body.data.exercises.length, 4, 'admin sees drafts too');
});

test('admin: an exercise can only join an existing folder of the same language', { skip }, async () => {
  const wrongLang = await api('POST', '/exercises/admin', tokens.admin, { ...js, slug: 'js-in-sql', folderId: ids.folder });
  assert.equal(wrongLang.status, 400);
  const ok = await api('POST', '/exercises/admin', tokens.admin, { ...sql, slug: 'f-easy-new', level: 'Beginner', folderId: ids.folder });
  assert.equal(ok.status, 201);
  const out = await api('PUT', `/exercises/admin/${ok.body.data._id}`, tokens.admin, { folderId: '' });
  assert.equal(out.body.data.folderId, null);
  await api('DELETE', `/exercises/admin/${ok.body.data._id}`, tokens.admin);
});

test('admin: a JavaScript folder also takes web (page + script) exercises, but not other languages', { skip }, async () => {
  const jsFolder = await api('POST', '/exercises/admin/folders', tokens.admin, { title: 'JS path', runtime: 'javascript' });
  assert.equal(jsFolder.status, 201);
  const fid = jsFolder.body.data._id;
  const web = exerciseSamples.find(s => s.runtime === 'web')!;
  const page = await api('POST', '/exercises/admin', tokens.admin, { ...web, slug: 'js-path-dom', folderId: fid });
  assert.equal(page.status, 201, 'web exercise joins a JavaScript folder');
  const script = await api('POST', '/exercises/admin', tokens.admin, { ...js, slug: 'js-path-logic', folderId: fid });
  assert.equal(script.status, 201);
  const py = exerciseSamples.find(s => s.runtime === 'python')!;
  assert.equal((await api('POST', '/exercises/admin', tokens.admin, { ...py, slug: 'js-path-py', folderId: fid })).status, 400);
  assert.equal((await api('POST', '/exercises/admin', tokens.admin, { ...web, slug: 'web-in-sql', folderId: ids.folder })).status, 400, 'only JavaScript folders take web exercises');
  await api('DELETE', `/exercises/admin/${page.body.data._id}`, tokens.admin);
  await api('DELETE', `/exercises/admin/${script.body.data._id}`, tokens.admin);
  await api('DELETE', `/exercises/admin/folders/${fid}`, tokens.admin);
});

test("admin: reorder a level's questions; the list must match the level", { skip }, async () => {
  const draft = await Exercise.findOne({ slug: 'f-easy-draft' }).lean();
  const order = [String(draft!._id), ids.e2, ids.e1];
  assert.equal((await api('PUT', `/exercises/admin/folders/${ids.folder}/order`, tokens.admin, { level: 'Beginner', ids: [ids.e2, ids.e1] })).status, 400);
  assert.equal((await api('PUT', `/exercises/admin/folders/${ids.folder}/order`, tokens.admin, { level: 'Beginner', ids: order })).status, 200);
  const d = await api('GET', '/exercises/folders/sql-path', tokens.learner);
  assert.deepEqual(d.body.data.levels[0].exercises.map((e: any) => e.slug), ['f-easy-2', 'f-easy-1']);
});

test('admin: only an empty folder can be deleted; a language change needs an empty folder', { skip }, async () => {
  const busy = await api('DELETE', `/exercises/admin/folders/${ids.folder}`, tokens.admin);
  assert.equal(busy.status, 409);
  const lang = await api('PUT', `/exercises/admin/folders/${ids.folder}`, tokens.admin, { runtime: 'python' });
  assert.equal(lang.status, 400);
  const empty = await api('POST', '/exercises/admin/folders', tokens.admin, { title: 'Empty', runtime: 'sql' });
  assert.equal((await api('DELETE', `/exercises/admin/folders/${empty.body.data._id}`, tokens.admin)).status, 200);
});
