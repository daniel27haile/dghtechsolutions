/**
 * Learner sign-ups for the admin dashboard: GET /api/analytics/users (controllers/analyticsController.ts).
 * Uses its own database (<name>_growth).
 *
 *   DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser';
import User from '../models/User';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set'
  : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = BASE_URI ? (() => { const u = new URL(BASE_URI); u.pathname = `${u.pathname.replace(/\/$/, '')}_growth`; return u.toString(); })() : '';
const SECRET = 'user-growth-test-secret-user-growth-test-secret-1234';
const PORT = 9600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;
const t: Record<string, string> = {};

const now = Date.now();
const thisYear = new Date(now).getUTCFullYear();

async function growth(query: string, token = t.admin) {
  const res = await fetch(`${BASE}/analytics/users${query}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() as any };
}

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();

  const admin = await AdminUser.create({ username: 'growthadmin', email: 'growthadmin@test.local', password: 'Password#12345', fullName: 'Admin', role: 'admin' } as any);
  const publisher = await AdminUser.create({ username: 'growthpub', email: 'growthpub@test.local', password: 'Password#12345', fullName: 'Pub', role: 'publisher' } as any);
  t.admin = jwt.sign({ id: String(admin._id) }, SECRET, { expiresIn: '1h' });
  t.publisher = jwt.sign({ id: String(publisher._id) }, SECRET, { expiresIn: '1h' });

  // Raw inserts so each account gets exactly the createdAt we want.
  const at = (ms: number, i: number) => ({ name: `L${i}`, email: `l${i}@test.local`, password: 'x', createdAt: new Date(ms), updatedAt: new Date(ms) });
  await User.collection.insertMany([
    at(now, 1),                                                  // today
    at(now, 2),                                                  // today
    at(Date.UTC(thisYear - 1, 5, 10, 12), 3),                    // last year, June 10
    at(Date.UTC(thisYear - 1, 11, 31, 23, 30), 4),               // last year Dec 31 23:30 UTC = Jan 1 in Tokyo
    at(Date.UTC(thisYear - 2, 2, 1, 12), 5),                     // two years ago
  ]);
  // An account without createdAt (created before timestamps): counted by its ObjectId time (now).
  await User.collection.insertOne({ name: 'Legacy', email: 'legacy@test.local', password: 'x' } as any);

  const learner = await User.create({ name: 'Learner', email: 'learner@test.local', password: 'Password#12345' });
  t.learner = jwt.sign({ id: String(learner._id), type: 'user' }, SECRET, { expiresIn: '1h' });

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

test('only admins can read sign-up numbers', { skip }, async () => {
  assert.equal((await fetch(`${BASE}/analytics/users`)).status, 401);
  assert.equal((await growth('', t.learner)).status, 401);
  assert.equal((await growth('', t.publisher)).status, 403);
  assert.equal((await growth('')).status, 200);
});

test('totals and periods (UTC)', { skip }, async () => {
  const { body } = await growth('?tz=UTC');
  const d = body.data;
  // 5 dated + 1 legacy + the learner created in before() = 7
  assert.equal(d.total, 7);
  assert.equal(d.thisWeek, 4);          // two "today", the legacy account and the learner
  assert.equal(d.thisMonth, 4);
  assert.equal(d.thisYear, 4);
  assert.equal(d.lastYear, 2);
  assert.equal(d.firstYear, thisYear - 2);
  assert.equal(d.year, thisYear);
  assert.equal(d.totalBeforeYear, 3);
  assert.equal(Object.values(d.days as Record<string, number>).reduce((a, b) => a + b, 0), 4);
  assert.equal(d.timeZone, 'UTC');
});

test('a past year returns only that year\'s days', { skip }, async () => {
  const { body } = await growth(`?tz=UTC&year=${thisYear - 1}`);
  const d = body.data;
  assert.equal(d.year, thisYear - 1);
  assert.deepEqual(d.days, { [`${thisYear - 1}-06-10`]: 1, [`${thisYear - 1}-12-31`]: 1 });
  assert.equal(d.totalBeforeYear, 1);
});

test('days follow the admin\'s time zone', { skip }, async () => {
  const tokyo = (await growth(`?tz=Asia/Tokyo&year=${thisYear}`)).body.data;
  assert.equal(tokyo.timeZone, 'Asia/Tokyo');
  assert.equal(tokyo.days[`${thisYear}-01-01`], 1, 'Dec 31 23:30 UTC is Jan 1 in Tokyo');
  const utcLastYear = (await growth(`?tz=UTC&year=${thisYear - 1}`)).body.data;
  assert.equal(utcLastYear.days[`${thisYear - 1}-12-31`], 1);
});

test('bad input falls back safely', { skip }, async () => {
  const bad = (await growth('?tz=Not/AZone&year=1999')).body.data;
  assert.equal(bad.timeZone, 'UTC');
  assert.equal(bad.year, thisYear, 'a year before the first sign-up falls back to this year');
  const future = (await growth(`?tz=UTC&year=${thisYear + 1}`)).body.data;
  assert.equal(future.year, thisYear);
  const injected = await growth('?tz=' + encodeURIComponent('$where'));
  assert.equal(injected.status, 200);
  assert.equal(injected.body.data.timeZone, 'UTC');
});
