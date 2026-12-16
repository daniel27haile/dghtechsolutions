/**
 * Public read cache (middleware/publicCache.ts): anonymous GETs are served from memory,
 * personalised requests never are, and writes clear the affected data at once.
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
import Resource from '../models/Resource';

const MONGO = process.env.TEST_MONGO_URI ?? '';
const SECRET = 'public-cache-test-secret-public-cache-test-secret-1234';
const PORT = 8800 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;

const skip = !MONGO ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(MONGO).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;

const t: Record<string, string> = {};
const ids: Record<string, string> = {};

async function api(method: string, url: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, cache: res.headers.get('x-cache'), body: json };
}

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();

  const admin = await AdminUser.create({ username: 'cacheadmin', email: 'cacheadmin@test.local', password: 'Password#12345', fullName: 'Admin', role: 'admin' } as any);
  const learner = await User.create({ name: 'Learner', email: 'learner@test.local', password: 'Password#12345' });
  const res = await Resource.create({ title: 'Free Guide', description: 'd', category: 'Interview Questions', type: 'PDF', isPaid: false, price: 0, pdfUrl: 'https://files.test/free.pdf', isPublished: true, ownerId: admin._id });

  ids.resource = String(res._id);
  t.admin = jwt.sign({ id: String(admin._id) }, SECRET, { expiresIn: '1h' });
  t.learner = jwt.sign({ id: String(learner._id), type: 'user' }, SECRET, { expiresIn: '1h' });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: SECRET, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost', PUBLIC_CACHE_TTL_MS: '60000' },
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

test('anonymous public reads are cached', { skip }, async () => {
  const first = await api('GET', '/settings');
  assert.equal(first.status, 200);
  assert.equal(first.cache, 'MISS');
  const second = await api('GET', '/settings');
  assert.equal(second.cache, 'HIT');
  assert.deepEqual(second.body, first.body);
});

test('an admin write clears the cache straight away', { skip }, async () => {
  await api('GET', '/settings');
  assert.equal((await api('PUT', '/settings', t.admin, { businessName: 'Cache Co' })).status, 200);
  const after = await api('GET', '/settings');
  assert.equal(after.cache, 'MISS');
  assert.equal(after.body.data.businessName, 'Cache Co');
});

test('signed-in requests are never served from or stored in the cache', { skip }, async () => {
  await api('GET', `/resources/${ids.resource}`);
  const anonHit = await api('GET', `/resources/${ids.resource}`);
  assert.equal(anonHit.cache, 'HIT');

  const signedIn = await api('GET', `/resources/${ids.resource}`, t.learner);
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.cache, null);
});

test('a failed write does not clear the cache', { skip }, async () => {
  await api('GET', '/settings');
  assert.equal((await api('PUT', '/settings', t.learner, { businessName: 'x' })).status, 401);
  assert.equal((await api('GET', '/settings')).cache, 'HIT');
});

test('error responses are not cached', { skip }, async () => {
  const missing = '/resources/000000000000000000000000';
  assert.equal((await api('GET', missing)).status, 404);
  const again = await api('GET', missing);
  assert.equal(again.status, 404);
  assert.notEqual(again.cache, 'HIT');
});
