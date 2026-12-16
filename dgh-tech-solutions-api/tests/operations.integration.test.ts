/**
 * Operations: request IDs (middleware/requestLog.ts), the health endpoint's contents, and the
 * page-visit analytics write (no raw user-agent stored: it only cost space on a 512 MB Atlas M0).
 * Uses its own database (<name>_ops).
 *
 *   DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import PageVisit from '../models/PageVisit';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set'
  : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = BASE_URI ? (() => { const u = new URL(BASE_URI); u.pathname = `${u.pathname.replace(/\/$/, '')}_ops`; return u.toString(); })() : '';
const SECRET = 'operations-test-secret-operations-test-secret-123456';
const PORT = 9200 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();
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

test('every response carries a request ID', { skip }, async () => {
  const a = await fetch(`${BASE}/health`);
  const b = await fetch(`${BASE}/no-such-route`);
  const idA = a.headers.get('x-request-id') ?? '';
  const idB = b.headers.get('x-request-id') ?? '';
  assert.match(idA, /^[A-Za-z0-9._-]{8,64}$/);
  assert.match(idB, /^[A-Za-z0-9._-]{8,64}$/);
  assert.notEqual(idA, idB);
  assert.equal(b.status, 404);
});

test('a well-formed incoming request ID is kept; anything else is replaced', { skip }, async () => {
  const kept = await fetch(`${BASE}/health`, { headers: { 'X-Request-Id': 'abc123-def456' } });
  assert.equal(kept.headers.get('x-request-id'), 'abc123-def456');

  const bad = await fetch(`${BASE}/health`, { headers: { 'X-Request-Id': 'x"><script>' } });
  const replaced = bad.headers.get('x-request-id') ?? '';
  assert.notEqual(replaced, 'x"><script>');
  assert.match(replaced, /^[A-Za-z0-9._-]{8,64}$/);
});

test('the health endpoint reports only status, never configuration', { skip }, async () => {
  const res = await fetch(`${BASE}/health`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(body).sort(), ['db', 'message', 'success', 'timestamp']);
  assert.equal(body.db, 'connected');
  assert.doesNotMatch(JSON.stringify(body), /mongodb|secret|password|127\.0\.0\.1/i);
});

test('a page visit is recorded without the raw user-agent string', { skip }, async () => {
  const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const res = await fetch(`${BASE}/analytics/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
    body: JSON.stringify({ path: '/ops-test', sessionId: 's-1' }),
  });
  assert.equal(res.status, 201);
  const visit: any = await PageVisit.findOne({ path: '/ops-test' }).lean();
  assert.ok(visit, 'visit stored');
  assert.equal(visit.browser, 'Chrome');
  assert.equal(visit.deviceType, 'desktop');
  assert.ok(visit.visitorHash, 'visitor hash still computed');
  assert.ok(!visit.userAgent, 'raw user-agent not stored');
  assert.ok(!visit.sessionId, 'a session ID sent by an older client is not stored');
});

test('the same visitor is counted once per page per day; another page still counts', { skip }, async () => {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
  const send = (path: string) => fetch(`${BASE}/analytics/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
    body: JSON.stringify({ path }),
  });
  assert.equal((await send('/dedupe-a')).status, 201);
  const again = await send('/dedupe-a');
  assert.equal(again.status, 200);
  assert.equal((await again.json()).counted, false);
  assert.equal((await send('/dedupe-b')).status, 201);
  assert.equal(await PageVisit.countDocuments({ path: '/dedupe-a' }), 1);
  assert.equal(await PageVisit.countDocuments({ path: '/dedupe-b' }), 1);
});

test('a non-string path is rejected', { skip }, async () => {
  const res = await fetch(`${BASE}/analytics/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: ['/x'] }),
  });
  assert.equal(res.status, 400);
});

test('query strings (tokens) are never stored with a visit', { skip }, async () => {
  const res = await fetch(`${BASE}/analytics/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'query-test-agent' },
    body: JSON.stringify({ path: '/unsubscribe?u=abc&t=secret#x', referrer: 'https://mail.example/inbox?token=secret' }),
  });
  assert.equal(res.status, 201);
  const visit: any = await PageVisit.findOne({ path: '/unsubscribe' }).lean();
  assert.ok(visit, 'stored under the bare path');
  assert.equal(visit.referrer, 'https://mail.example/inbox');
  assert.equal(await PageVisit.countDocuments({ path: /secret/ }), 0);
});
