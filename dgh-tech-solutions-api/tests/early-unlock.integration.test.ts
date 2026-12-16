/**
 * Search and early unlock: find any question (locked ones too) and open up to 3 ahead of their turn
 * per 24 hours; one not practised (3 tries or a pass) within its 24 hours locks again.
 *
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 *
 * Uses "<TEST_MONGO_URI db>_unlock" so it can run alongside the other suites.
 * Refuses to run unless the database name contains "test"; the database is dropped first.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import Exercise from '../models/Exercise';
import ExerciseFolder from '../models/ExerciseFolder';
import { exerciseSamples } from '../scripts/exerciseSamples';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = (() => {
  if (!BASE_URI) return '';
  const u = new URL(BASE_URI);
  u.pathname = `${u.pathname.replace(/\/$/, '')}_unlock`;
  return u.toString();
})();
const SECRET = 'integration-test-secret-integration-test-secret-1234';
const PORT = 9700 + Math.floor(Math.random() * 200);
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

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();

  const learner = await User.create({ name: 'Learner', email: 'ulearner@test.local', password: 'Password#12345' });
  const other = await User.create({ name: 'Other', email: 'uother@test.local', password: 'Password#12345' });
  const folder = await ExerciseFolder.create({ title: 'Design path', runtime: 'sql', isPublished: true });
  const hidden = await ExerciseFolder.create({ title: 'Hidden path', runtime: 'sql', isPublished: false });
  const mk = (slug: string, title: string, level: string, sortOrder: number, extra: Record<string, unknown> = {}) =>
    Exercise.create({ ...sql, slug, title, summary: `Practice: ${title}`, level, folderId: folder._id, isPublished: true, sortOrder, ...extra });
  await mk('u-easy-1', 'Reading rows', 'Beginner', 1);
  await mk('u-easy-2', 'Filtering rows', 'Beginner', 2);
  await mk('u-med-1', 'A URL shortener', 'Intermediate', 1);
  await mk('u-adv-1', 'Rate limiter', 'Advanced', 1, { tags: ['interview'] });
  await mk('u-adv-2', 'Chat delivery', 'Advanced', 2, { tags: ['interview'] });
  await mk('u-adv-3', 'News feed', 'Advanced', 3, { tags: ['interview'] });
  await mk('u-draft', 'URL draft', 'Advanced', 4, { isPublished: false });
  await Exercise.create({ ...sql, slug: 'u-hidden', title: 'URL in hidden folder', folderId: hidden._id, isPublished: true });

  Object.assign(tokens, {
    learner: jwt.sign({ id: String(learner._id), type: 'user' }, SECRET, { expiresIn: '1h' }),
    other: jwt.sign({ id: String(other._id), type: 'user' }, SECRET, { expiresIn: '1h' }),
  });
  Object.assign(ids, { folder: String(folder._id), hidden: String(hidden._id) });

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

test('search finds locked questions by title, summary or tag, but never drafts or hidden folders', { skip }, async () => {
  const r = await api('GET', '/exercises/search?q=url', tokens.learner);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((e: any) => [e.slug, e.title, e.locked, e.earlyUnlocksLeft]), [['u-med-1', 'A URL shortener', true, 3]]);
  assert.equal(r.body.data[0].folder.slug, 'design-path');
  assert.equal(r.body.data[0].tests, undefined, 'no question content in search results');
  // Every word must match; tags count.
  assert.deepEqual((await api('GET', '/exercises/search?q=url%20short')).body.data.map((e: any) => e.slug), ['u-med-1']);
  assert.equal((await api('GET', '/exercises/search?q=interview')).body.data.length, 3, 'a query of only filler words still searches');
  // Filler words are ignored: "design a URL shortener system" finds the URL shortener.
  assert.deepEqual((await api('GET', '/exercises/search?q=design%20a%20URL%20shortener%20system')).body.data.map((e: any) => e.slug), ['u-med-1']);
  // Regex characters are treated literally.
  assert.equal((await api('GET', '/exercises/search?q=.*')).body.data.length, 0);
  // Scoped to one folder; a hidden folder returns nothing.
  assert.equal((await api('GET', `/exercises/search?q=rows&folder=${ids.folder}`)).body.data.length, 2);
  assert.equal((await api('GET', `/exercises/search?q=url&folder=${ids.hidden}`)).body.data.length, 0);
  assert.equal((await api('GET', '/exercises/search?q=a')).status, 400);
});

test('unlocking needs a signed-in learner', { skip }, async () => {
  assert.equal((await api('POST', '/exercises/u-adv-1/unlock')).status, 401);
  assert.equal((await api('POST', '/exercises/u-missing/unlock', tokens.learner)).status, 404);
});

test('an unlocked question opens on its own; the questions around it stay locked', { skip }, async () => {
  assert.equal((await api('GET', '/exercises/u-adv-2', tokens.learner)).body.data.lockReason, 'order');
  const u = await api('POST', '/exercises/u-adv-2/unlock', tokens.learner);
  assert.equal(u.status, 200);
  assert.deepEqual([u.body.data.unlocked, u.body.data.alreadyOpen, u.body.data.earlyUnlocksLeft], [true, false, 2]);

  const d = await api('GET', '/exercises/u-adv-2', tokens.learner);
  assert.equal(d.body.data.locked, false);
  assert.ok(d.body.data.instructions);
  assert.equal(d.body.data.progress.unlockedEarly, true);
  // Nothing else opened: the earlier and later questions are still locked.
  for (const slug of ['u-easy-2', 'u-med-1', 'u-adv-1', 'u-adv-3']) assert.equal((await api('GET', `/exercises/${slug}`, tokens.learner)).body.data.locked, true, slug);
  // Another learner is unaffected.
  assert.equal((await api('GET', '/exercises/u-adv-2', tokens.other)).body.data.locked, true);
  // Opening it again is harmless and doesn't use a slot.
  const again = await api('POST', '/exercises/u-adv-2/unlock', tokens.learner);
  assert.equal(again.body.data.alreadyOpen, true);
  assert.equal((await api('GET', '/exercises/search?q=interview', tokens.learner)).body.data[0].earlyUnlocksLeft, 2);
});

test('the solution still needs a pass or 3 attempts', { skip }, async () => {
  assert.equal((await api('GET', '/exercises/u-adv-2/solution', tokens.learner)).body.code, 'SOLUTION_LOCKED');
  for (let i = 0; i < 3; i++) await api('PUT', '/exercises/u-adv-2/progress', tokens.learner, { result: { passed: 0, total: 2 } });
  assert.equal((await api('GET', '/exercises/u-adv-2/solution', tokens.learner)).status, 200);
});

test('3 early unlocks per 24 hours; a question not practised in its 24 hours locks again', { skip }, async () => {
  // u-adv-2 was opened (and tried 3 times) above; two more use up the 24 hours' requests.
  assert.equal((await api('POST', '/exercises/u-adv-1/unlock', tokens.learner)).status, 200);
  const third = await api('POST', '/exercises/u-adv-3/unlock', tokens.learner);
  assert.equal(third.status, 200);
  assert.equal(third.body.data.earlyUnlocksLeft, 0);

  const full = await api('POST', '/exercises/u-med-1/unlock', tokens.learner);
  assert.equal(full.status, 409);
  assert.equal(full.body.code, 'UNLOCK_LIMIT');
  assert.equal(full.body.reason, 'window_full');
  assert.ok(Date.parse(full.body.windowEndsAt) > Date.now() + 23 * 3600e3, 'the window ends about 24 hours after the first request');
  assert.deepEqual(full.body.open.map((o: any) => [o.slug, o.attempts]), [['u-adv-1', 0], ['u-adv-3', 0]], 'u-adv-2 already has 3 tries');
  const hit = (await api('GET', '/exercises/search?q=url', tokens.learner)).body.data[0];
  assert.deepEqual([hit.earlyUnlocksLeft, hit.earlyUnlock.reason], [0, 'window_full']);

  // The workspace overview lists the open ones still to practise (u-adv-2 has its 3 tries), soonest to lock first.
  const early = (await api('GET', '/exercises/me/early', tokens.learner)).body.data;
  assert.deepEqual(early.open.map((q: any) => [q.slug, q.attempts, q.folder.slug]), [['u-adv-1', 0, 'design-path'], ['u-adv-3', 0, 'design-path']]);
  assert.ok(Date.parse(early.open[0].at) > Date.now() + 23 * 3600e3);
  assert.deepEqual(early.lockedAgain, []);
  assert.equal((await api('GET', '/exercises/me/early')).status, 401);
  // In the path, the Advanced level is still locked, but its early questions are open and tagged.
  const adv = (await api('GET', '/exercises/folders/design-path', tokens.learner)).body.data.levels.find((l: any) => l.level === 'Advanced');
  assert.equal(adv.locked, true);
  assert.deepEqual([adv.exercises.length, (await api('GET', '/exercises/folders/design-path', tokens.learner)).body.data.earlyUnlock.left], [3, 0]);
  assert.equal((await api('GET', '/exercises/folders/design-path')).body.data.earlyUnlock, null, 'signed out: no unlock state');
  assert.deepEqual(adv.exercises.map((e: any) => [e.slug, e.locked, !!e.unlockedEarly]), [['u-adv-1', false, true], ['u-adv-2', false, true], ['u-adv-3', false, true]]);

  // Practising doesn't add requests: passing one inside the 24 hours still leaves none.
  await api('PUT', '/exercises/u-adv-3/progress', tokens.learner, { result: { passed: 2, total: 2 } });
  assert.equal((await api('POST', '/exercises/u-med-1/unlock', tokens.learner)).body.reason, 'window_full');
  // u-adv-1 gets two tries only.
  for (let i = 0; i < 2; i++) await api('PUT', '/exercises/u-adv-1/progress', tokens.learner, { result: { passed: 0, total: 2 } });
  // Practised questions leave the overview list.
  assert.deepEqual((await api('GET', '/exercises/me/early', tokens.learner)).body.data.open.map((q: any) => [q.slug, q.attempts]), [['u-adv-1', 2]]);

  // 25 hours later: the practised ones (u-adv-2 tried 3 times, u-adv-3 passed) stay open;
  // u-adv-1 had only 2 tries, so it is locked again and its work can't be saved.
  await mongoose.connection.db!.collection('exerciseprogresses').updateMany({ unlockedEarly: true }, { $set: { unlockedEarlyAt: new Date(Date.now() - 25 * 3600e3) } });
  assert.equal((await api('GET', '/exercises/u-adv-2', tokens.learner)).body.data.locked, false);
  assert.equal((await api('GET', '/exercises/u-adv-3', tokens.learner)).body.data.locked, false);
  assert.equal((await api('GET', '/exercises/u-adv-1', tokens.learner)).body.data.locked, true);
  assert.equal((await api('PUT', '/exercises/u-adv-1/progress', tokens.learner, { result: { passed: 0, total: 2 } })).status, 403);
  const after = (await api('GET', '/exercises/me/early', tokens.learner)).body.data;
  assert.deepEqual([after.open, after.lockedAgain.map((q: any) => q.slug)], [[], ['u-adv-1']], 'it moves to "locked again" for a day');
  const adv2 = (await api('GET', '/exercises/folders/design-path', tokens.learner)).body.data.levels.find((l: any) => l.level === 'Advanced');
  assert.deepEqual(adv2.exercises.map((e: any) => [e.locked, !!e.unlockedEarly]), [[true, false], [false, true], [false, true]]);

  // A new 24 hours: requesting it again opens it with a fresh 24 hours, and its earlier tries are kept.
  const again = await api('POST', '/exercises/u-adv-1/unlock', tokens.learner);
  assert.equal(again.status, 200);
  assert.deepEqual([again.body.data.alreadyOpen, again.body.data.earlyUnlocksLeft], [false, 2]);
  const d = await api('GET', '/exercises/u-adv-1', tokens.learner);
  assert.equal(d.body.data.locked, false);
  assert.equal(d.body.data.progress.attempts, 2);
  assert.equal((await api('POST', '/exercises/u-med-1/unlock', tokens.learner)).status, 200);
  // Opening a question early doesn't open the ones before it.
  assert.equal((await api('GET', '/exercises/u-easy-2', tokens.learner)).body.data.locked, true);
});
