/**
 * Hands-on exercises: access rules, saved progress and solution unlocking.
 *
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 *
 * Uses "<TEST_MONGO_URI db>_exercises" so it can run alongside the other suites.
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
import Course from '../models/Course';
import Enrollment from '../models/Enrollment';
import Exercise from '../models/Exercise';
import { exerciseSamples } from '../scripts/exerciseSamples';
import { learnerDay } from '../controllers/exerciseController';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = (() => {
  if (!BASE_URI) return '';
  const u = new URL(BASE_URI);
  u.pathname = `${u.pathname.replace(/\/$/, '')}_exercises`;
  return u.toString();
})();
const SECRET = 'integration-test-secret-integration-test-secret-1234';
const PORT = 8900 + Math.floor(Math.random() * 400);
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

  const admin = await AdminUser.create({ username: 'exadmin', email: 'exadmin@test.local', password: 'Password#12345', fullName: 'Admin', role: 'admin' } as any);
  const pub = await AdminUser.create({ username: 'expub', email: 'expub@test.local', password: 'Password#12345', fullName: 'Pub', role: 'publisher' } as any);
  const learner = await User.create({ name: 'Learner', email: 'learner@test.local', password: 'Password#12345' });
  const enrolled = await User.create({ name: 'Enrolled', email: 'enrolled@test.local', password: 'Password#12345' });
  const course = await Course.create({ title: 'Paid Course', isPublished: true, selfPaced: { enabled: true, price: 50 }, live: { enabled: false, price: 0 } });
  await Enrollment.create({ userId: enrolled._id, courseId: course._id, format: 'SELF_PACED', status: 'ACTIVE' });

  for (const [i, s] of exerciseSamples.entries()) await Exercise.create({ ...s, access: 'free', isPublished: true, sortOrder: i });
  const js = exerciseSamples[0];
  await Exercise.create({ ...js, title: 'Course only', slug: 'course-only', access: 'enrolled', courseId: course._id, isPublished: true, sortOrder: 99 });
  await Exercise.create({ ...js, title: 'Draft', slug: 'draft-exercise', isPublished: false });

  Object.assign(ids, { course: String(course._id) });
  Object.assign(tokens, {
    admin: jwt.sign({ id: String(admin._id) }, SECRET, { expiresIn: '1h' }),
    pub: jwt.sign({ id: String(pub._id) }, SECRET, { expiresIn: '1h' }),
    learner: jwt.sign({ id: String(learner._id), type: 'user' }, SECRET, { expiresIn: '1h' }),
    enrolled: jwt.sign({ id: String(enrolled._id), type: 'user' }, SECRET, { expiresIn: '1h' }),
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

test('list shows published exercises only, without tests or solutions', { skip }, async () => {
  const r = await api('GET', '/exercises');
  assert.equal(r.status, 200);
  const slugs = r.body.data.map((e: any) => e.slug);
  assert.ok(slugs.includes('js-sum-array'));
  assert.ok(slugs.includes('course-only'));
  assert.ok(!slugs.includes('draft-exercise'));
  for (const e of r.body.data) {
    assert.equal(e.tests, undefined);
    assert.equal(e.solutionFiles, undefined);
    assert.equal(e.starterFiles, undefined);
  }
  const py = await api('GET', '/exercises?runtime=python');
  assert.deepEqual(py.body.data.map((e: any) => e.slug), ['py-word-count']);
  const sql = await api('GET', '/exercises/sql-top-customers');
  assert.ok(sql.body.data.setupSql.includes('CREATE TABLE customers'), 'SQL exercises send their database setup');
});

test('a free exercise opens for visitors, but never includes the solution', { skip }, async () => {
  const r = await api('GET', '/exercises/js-sum-array');
  assert.equal(r.status, 200);
  assert.equal(r.body.data.locked, false);
  assert.equal(r.body.data.starterFiles[0].name, 'main.js');
  assert.equal(r.body.data.tests.length, 4);
  assert.equal(r.body.data.hasSolution, true);
  assert.equal(r.body.data.solutionFiles, undefined);
  assert.equal(r.body.data.progress, null);
  assert.equal((await api('GET', '/exercises/draft-exercise')).status, 404);
});

test('a course exercise is locked unless the learner has an active enrollment', { skip }, async () => {
  const anon = await api('GET', '/exercises/course-only');
  assert.equal(anon.body.data.locked, true);
  assert.equal(anon.body.data.starterFiles, undefined);
  assert.equal(anon.body.data.tests, undefined);
  assert.equal(anon.body.data.course.title, 'Paid Course');

  const notEnrolled = await api('GET', '/exercises/course-only', tokens.learner);
  assert.equal(notEnrolled.body.data.locked, true);
  assert.equal((await api('PUT', '/exercises/course-only/progress', tokens.learner, { files: [] })).status, 403);

  const enrolled = await api('GET', '/exercises/course-only', tokens.enrolled);
  assert.equal(enrolled.body.data.locked, false);
  assert.ok(enrolled.body.data.tests.length > 0);
});

test('learners save code; only known files are accepted', { skip }, async () => {
  assert.equal((await api('PUT', '/exercises/js-sum-array/progress', undefined, { files: [] })).status, 401);
  const bad = await api('PUT', '/exercises/js-sum-array/progress', tokens.learner, { files: [{ name: 'evil.js', content: 'x' }] });
  assert.equal(bad.status, 400);
  const tooLong = await api('PUT', '/exercises/js-sum-array/progress', tokens.learner, { files: [{ name: 'main.js', content: 'x'.repeat(50_001) }] });
  assert.equal(tooLong.status, 400);

  const code = 'function sum(n) { return n.reduce((a, b) => a + b, 0); }';
  const saved = await api('PUT', '/exercises/js-sum-array/progress', tokens.learner, { files: [{ name: 'main.js', content: code }] });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.status, 'IN_PROGRESS');
  assert.equal(saved.body.data.attempts, 0);

  const again = await api('GET', '/exercises/js-sum-array', tokens.learner);
  assert.equal(again.body.data.progress.files[0].content, code);

  const list = await api('GET', '/exercises', tokens.learner);
  assert.equal(list.body.data.find((e: any) => e.slug === 'js-sum-array').status, 'IN_PROGRESS');
});

test('the solution unlocks after enough checks, and passing is permanent', { skip }, async () => {
  const slug = 'py-word-count';
  assert.equal((await api('GET', `/exercises/${slug}/solution`)).status, 401);
  assert.equal((await api('GET', `/exercises/${slug}/solution`, tokens.learner)).status, 403);

  assert.equal((await api('PUT', `/exercises/${slug}/progress`, tokens.learner, { result: { passed: 4, total: 3 } })).status, 400);
  for (let i = 0; i < 2; i++) {
    const r = await api('PUT', `/exercises/${slug}/progress`, tokens.learner, { result: { passed: 1, total: 3 } });
    assert.equal(r.body.data.attempts, i + 1);
  }
  const locked = await api('GET', `/exercises/${slug}/solution`, tokens.learner);
  assert.equal(locked.status, 403);
  assert.equal(locked.body.code, 'SOLUTION_LOCKED');

  const third = await api('PUT', `/exercises/${slug}/progress`, tokens.learner, { result: { passed: 2, total: 3 } });
  assert.equal(third.body.data.attempts, 3);
  const sol = await api('GET', `/exercises/${slug}/solution`, tokens.learner);
  assert.equal(sol.status, 200);
  assert.ok(sol.body.data.files[0].content.includes('def word_count'));

  const pass = await api('PUT', `/exercises/${slug}/progress`, tokens.learner, { result: { passed: 3, total: 3 } });
  assert.equal(pass.body.data.status, 'PASSED');
  assert.ok(pass.body.data.passedAt);
  const later = await api('PUT', `/exercises/${slug}/progress`, tokens.learner, { result: { passed: 0, total: 3 } });
  assert.equal(later.body.data.status, 'PASSED', 'a later failing run must not undo a pass');
});

test('learnerDay accepts the browser date only within a day of UTC', () => {
  const now = new Date('2026-12-03T10:00:00Z');
  assert.equal(learnerDay('2026-12-02', now), '2026-12-02');
  assert.equal(learnerDay('2026-12-04', now), '2026-12-04');
  assert.equal(learnerDay('2026-11-20', now), '2026-12-03');
  assert.equal(learnerDay('not-a-day', now), '2026-12-03');
  assert.equal(learnerDay(undefined, now), '2026-12-03');
});

test('practice summary: progress, continue, suggestion and this week', { skip }, async () => {
  assert.equal((await api('GET', '/exercises/me/summary')).status, 401);
  const today = new Date().toISOString().slice(0, 10);
  const r = await api('GET', `/exercises/me/summary?today=${today}`, tokens.learner);
  assert.equal(r.status, 200);
  const d = r.body.data;
  // Earlier tests: js-sum-array saved (in progress), py-word-count checked 5 times and passed once.
  assert.deepEqual(d.totals, { available: 6, passed: 1, inProgress: 1 });
  assert.equal(d.continue.slug, 'js-sum-array');
  assert.equal(d.suggested.slug, 'ts-greet-user');
  assert.deepEqual(d.byRuntime.find((x: any) => x.runtime === 'python'), { runtime: 'python', total: 1, passed: 1 });
  assert.equal(d.week.length, 7);
  assert.equal(d.week[6].day, today);
  assert.deepEqual({ checks: d.week[6].checks, passes: d.week[6].passes }, { checks: 5, passes: 1 });
  assert.equal(d.activeDays, 1);

  // An enrolled learner also counts course exercises, and they're suggested first.
  const e = await api('GET', `/exercises/me/summary?today=${today}`, tokens.enrolled);
  assert.equal(e.body.data.totals.available, 7);
  assert.equal(e.body.data.suggested.slug, 'course-only');
  assert.equal(e.body.data.continue, null);
  assert.equal(e.body.data.activeDays, 0);
});

test('exercise authoring is admin-only and validates file names', { skip }, async () => {
  assert.equal((await api('GET', '/exercises/admin')).status, 401);
  assert.equal((await api('GET', '/exercises/admin', tokens.pub)).status, 403);
  assert.equal((await api('GET', '/exercises/admin', tokens.learner)).status, 401);
  const list = await api('GET', '/exercises/admin', tokens.admin);
  assert.equal(list.status, 200);
  assert.ok(list.body.data.some((e: any) => e.slug === 'draft-exercise'));

  const badName = await api('POST', '/exercises/admin', tokens.admin, {
    title: 'Bad', runtime: 'python', starterFiles: [{ name: 'main.js', content: '' }],
  });
  assert.equal(badName.status, 400);
  assert.match(badName.body.message, /not a valid file name/);

  const noCourse = await api('POST', '/exercises/admin', tokens.admin, {
    title: 'Needs course', runtime: 'python', access: 'enrolled', starterFiles: [{ name: 'main.py', content: '' }],
  });
  assert.equal(noCourse.status, 400);

  const created = await api('POST', '/exercises/admin', tokens.admin, {
    title: 'Hello Python', runtime: 'python', starterFiles: [{ name: 'main.py', content: 'print("hi")' }],
    tests: [{ name: 't', code: 'assert True' }],
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.slug, 'hello-python');
  assert.equal(created.body.data.isPublished, false);

  const upd = await api('PUT', `/exercises/admin/${created.body.data._id}`, tokens.admin, { isPublished: true });
  assert.equal(upd.status, 200);
  assert.equal((await api('GET', '/exercises/hello-python')).status, 200);
  assert.equal((await api('DELETE', `/exercises/admin/${created.body.data._id}`, tokens.admin)).status, 200);
  assert.equal((await api('GET', '/exercises/hello-python')).status, 404);
});
