/**
 * Announcement emails: opt-in at sign-up, preferences, admin sending, unsubscribe links and resume.
 * Mail goes to a JSONL file (MAIL_TRANSPORT=file:…), never to a real mailbox. Own database (<name>_mail).
 *
 *   DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser';
import User from '../models/User';
import Announcement from '../models/Announcement';
import { mailStatus } from '../services/mailer';
import { renderAnnouncement, runAnnouncement } from '../services/announcements';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set'
  : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = BASE_URI ? (() => { const u = new URL(BASE_URI); u.pathname = `${u.pathname.replace(/\/$/, '')}_mail`; return u.toString(); })() : '';
const SECRET = 'announcement-test-secret-announcement-test-secret-12';
const PORT = 9300 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}/api`;
const dir = mkdtempSync(path.join(tmpdir(), 'dgh-mail-'));
const MAIL_FILE = path.join(dir, 'mail.jsonl');
let server: ChildProcess;
const t: Record<string, string> = {};

interface Sent { to: string; subject: string; text: string; html: string; headers?: Record<string, string> }
const sent = (): Sent[] => existsSync(MAIL_FILE) ? readFileSync(MAIL_FILE, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];

async function call(method: string, url: string, token?: string, body?: unknown) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() as any };
}

async function waitUntilDone(id: string) {
  for (let i = 0; i < 100; i++) {
    const a = await Announcement.findById(id).lean();
    if (a && a.status !== 'sending') return a;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('announcement did not finish');
}

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();
  const admin = await AdminUser.create({ username: 'mailadmin', email: 'mailadmin@test.local', password: 'Password#12345', fullName: 'Mail Admin', role: 'admin' } as any);
  const publisher = await AdminUser.create({ username: 'mailpub', email: 'mailpub@test.local', password: 'Password#12345', fullName: 'Pub', role: 'publisher' } as any);
  t.admin = jwt.sign({ id: String(admin._id) }, SECRET, { expiresIn: '1h' });
  t.publisher = jwt.sign({ id: String(publisher._id) }, SECRET, { expiresIn: '1h' });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: {
      ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: SECRET, NODE_ENV: 'test',
      FRONTEND_URL: 'https://site.test', MAIL_TRANSPORT: `file:${MAIL_FILE}`, MAIL_RATE_PER_SEC: '20',
      MAIL_POSTAL_ADDRESS: '1 Test Street, Testville',
    },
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
  if (!skip) { await mongoose.connection.db?.dropDatabase(); await mongoose.disconnect(); }
  rmSync(dir, { recursive: true, force: true });
});

test('sign-up opts in only on an explicit yes', { skip }, async () => {
  const yes = await call('POST', '/users/register', undefined, { name: 'Ada Lovelace', email: 'ada@test.local', password: 'Password#12345', announcements: true });
  const no  = await call('POST', '/users/register', undefined, { name: 'Bob', email: 'bob@test.local', password: 'Password#12345' });
  const str = await call('POST', '/users/register', undefined, { name: 'Cy', email: 'cy@test.local', password: 'Password#12345', announcements: 'true' });
  assert.equal(yes.status, 201);
  assert.equal(yes.body.data.announcements, true);
  assert.equal(yes.body.data.announcementsAsked, true);
  assert.equal(no.body.data.announcements, false);
  assert.equal(str.body.data.announcements, false, 'only boolean true counts as consent');
  t.ada = yes.body.token; t.bob = no.body.token; t.cy = str.body.token;
  const ada = await User.findOne({ email: 'ada@test.local' }).lean();
  assert.ok(ada?.announcementsChangedAt, 'consent time recorded');
});

test('learners change their choice in settings', { skip }, async () => {
  assert.equal((await call('PATCH', '/users/preferences', t.bob, { announcements: 'yes' })).status, 400);
  const on = await call('PATCH', '/users/preferences', t.bob, { announcements: true });
  assert.equal(on.status, 200);
  assert.equal(on.body.data.announcements, true);
  assert.equal((await call('GET', '/users/me', t.bob)).body.data.announcements, true);
  assert.equal((await call('PATCH', '/users/preferences', undefined, { announcements: true })).status, 401);
});

test('only admins can use announcements', { skip }, async () => {
  assert.equal((await call('GET', '/announcements')).status, 401);
  assert.equal((await call('GET', '/announcements', t.ada)).status, 401);
  assert.equal((await call('GET', '/announcements', t.publisher)).status, 403);
  const ok = await call('GET', '/announcements', t.admin);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.subscribers, 2);   // Ada and Bob
  assert.equal(ok.body.data.learners, 3);
  assert.equal(ok.body.data.mail.enabled, true);
  // The sign-ups panel shows the same count.
  assert.equal((await call('GET', '/analytics/users', t.admin)).body.data.subscribers, 2);
});

test('a test goes to the admin only', { skip }, async () => {
  const before = sent().length;
  assert.equal((await call('POST', '/announcements/test', t.admin, { subject: 'Hi\nBcc: x@y', body: 'x' })).status, 400);
  assert.equal((await call('POST', '/announcements/test', t.admin, { subject: '', body: 'x' })).status, 400);
  const r = await call('POST', '/announcements/test', t.admin, { subject: 'New course', body: 'Hello' });
  assert.equal(r.status, 200);
  const mails = sent().slice(before);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'mailadmin@test.local');
  assert.equal(mails[0].subject, '[Test] New course');
});

test('sending reaches subscribers only, each with their own unsubscribe link', { skip }, async () => {
  const before = sent().length;
  const msg = { subject: 'Live class on Friday', body: 'Join us at https://site.test/courses.\n\n<b>See you</b>' };
  const stale = await call('POST', '/announcements', t.admin, { ...msg, expectedRecipients: 5 });
  assert.equal(stale.status, 409, 'must confirm the current audience');
  assert.equal(stale.body.subscribers, 2);

  const r = await call('POST', '/announcements', t.admin, { ...msg, expectedRecipients: 2 });
  assert.equal(r.status, 202);
  const busy = await call('POST', '/announcements', t.admin, { ...msg, expectedRecipients: 2 });
  assert.equal(busy.status, 409, 'one send at a time');

  const done = await waitUntilDone(r.body.data._id);
  assert.equal(done.status, 'sent');
  assert.equal(done.sentCount, 2);
  const mails = sent().slice(before);
  assert.deepEqual(mails.map(m => m.to).sort(), ['ada@test.local', 'bob@test.local']);
  for (const m of mails) {
    assert.match(m.headers!['List-Unsubscribe'], /^<https:\/\/site\.test\/api\/users\/unsubscribe\?u=[a-f0-9]{24}&t=[\w-]{32}>$/);
    assert.equal(m.headers!['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.match(m.text, /Unsubscribe: https:\/\/site\.test\/unsubscribe\?u=/);
    assert.match(m.text, /1 Test Street, Testville/);
    assert.ok(m.html.includes('&lt;b&gt;See you&lt;/b&gt;'), 'message text is escaped in HTML');
    assert.ok(m.html.includes('<a href="https://site.test/courses"'), 'links are clickable');
  }
  assert.match(mails.find(m => m.to === 'ada@test.local')!.text, /^Hi Ada,/);
  // Each link only works for its own learner.
  const link = (to: string) => new URL(mails.find(m => m.to === to)!.headers!['List-Unsubscribe'].slice(1, -1));
  assert.notEqual(link('ada@test.local').searchParams.get('t'), link('bob@test.local').searchParams.get('t'));
  t.adaLink = link('ada@test.local').toString();
  t.bobLink = link('bob@test.local').toString();
  const list = await call('GET', '/announcements', t.admin);
  assert.equal(list.body.data.items[0].subject, 'Live class on Friday');
  assert.equal(list.body.data.items[0].lastUserId, undefined);
});

test('unsubscribe links work without signing in and cannot be forged', { skip }, async () => {
  const bob = new URL(t.bobLink);
  const forged = `/users/unsubscribe?u=${new URL(t.adaLink).searchParams.get('u')}&t=${bob.searchParams.get('t')}`;
  assert.equal((await call('POST', forged)).status, 400);
  assert.equal((await call('POST', '/users/unsubscribe?u=nope&t=nope')).status, 400);
  assert.equal((await User.findOne({ email: 'ada@test.local' }).lean())!.announcements, true);

  // A mail app's one-click unsubscribe: form-encoded POST to the header URL.
  const oneClick = await fetch(t.adaLink.replace('https://site.test/api', BASE), {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click',
  });
  assert.equal(oneClick.status, 200);
  assert.equal((await User.findOne({ email: 'ada@test.local' }).lean())!.announcements, false);
  // The page link (body instead of query) works too, and repeating it is harmless.
  const page = await call('POST', '/users/unsubscribe', undefined, { u: bob.searchParams.get('u'), t: bob.searchParams.get('t') });
  assert.equal(page.status, 200);
  assert.equal((await call('POST', '/users/unsubscribe', undefined, { u: bob.searchParams.get('u'), t: bob.searchParams.get('t') })).status, 200);
  assert.equal((await call('GET', '/announcements', t.admin)).body.data.subscribers, 0);
  assert.equal((await call('POST', '/announcements', t.admin, { subject: 'x', body: 'y', expectedRecipients: 0 })).status, 400);
});

test('a stopped send resumes after the last learner it reached', { skip }, async () => {
  const users = await User.insertMany([1, 2, 3, 4].map(i => ({ name: `R${i}`, email: `r${i}@test.local`, password: 'Password#12345', announcements: true })));
  const admin = await AdminUser.findOne({ username: 'mailadmin' });
  const a = await Announcement.create({
    subject: 'Resume me', body: 'Hello', status: 'failed', recipientCount: 4, sentCount: 2,
    lastUserId: users[1]._id, createdBy: admin!._id, lastError: 'Throttled',
  });
  const before = sent().length;
  assert.equal((await call('POST', `/announcements/${a._id}/resume`, t.admin)).status, 202);
  const done = await waitUntilDone(String(a._id));
  assert.equal(done.status, 'sent');
  assert.equal(done.sentCount, 4);
  assert.equal(done.lastError, undefined);
  assert.deepEqual(sent().slice(before).map(m => m.to), ['r3@test.local', 'r4@test.local']);
  assert.equal((await call('POST', `/announcements/${a._id}/resume`, t.admin)).status, 409, 'a finished send cannot resume');
});

test('repeated failures stop the send and rewind so nobody is skipped', { skip }, async () => {
  // Run in this process with a transport that always fails (the folder doesn't exist).
  const saved = { ...process.env };
  Object.assign(process.env, { MAIL_TRANSPORT: `file:${path.join(dir, 'missing', 'x.jsonl')}`, MAIL_RATE_PER_SEC: '1000', JWT_SECRET: SECRET });
  try {
    await User.updateMany({}, { $set: { announcements: false } });
    await User.insertMany([1, 2, 3, 4, 5, 6, 7].map(i => ({ name: `F${i}`, email: `f${i}@test.local`, password: 'Password#12345', announcements: true })));
    const admin = await AdminUser.findOne({ username: 'mailadmin' });
    const a = await Announcement.create({ subject: 'Fail', body: 'x', status: 'sending', recipientCount: 7, createdBy: admin!._id });
    await runAnnouncement(String(a._id));
    const done = await Announcement.findById(a._id).lean();
    assert.equal(done!.status, 'failed');
    assert.equal(done!.sentCount, 0);
    assert.equal(done!.failedCount, 0, 'the failed streak is retried on resume, not counted');
    assert.equal(done!.lastUserId, undefined, 'rewound to before the first learner');
    assert.match(done!.lastError!, /ENOENT/);
  } finally {
    process.env = saved;
  }
});

test('mail settings refuse unsafe combinations', () => {
  assert.equal(mailStatus({ NODE_ENV: 'production', MAIL_TRANSPORT: 'console' }).enabled, false);
  assert.equal(mailStatus({ NODE_ENV: 'production', MAIL_TRANSPORT: 'file:/tmp/x' }).enabled, false);
  assert.equal(mailStatus({ NODE_ENV: 'production' }).enabled, false, 'no MAIL_FROM');
  assert.equal(mailStatus({ NODE_ENV: 'production', MAIL_FROM: 'a@b.c', AWS_REGION: 'us-east-1' }).enabled, false, 'no postal address');
  assert.equal(mailStatus({ NODE_ENV: 'production', MAIL_FROM: 'a@b.c', AWS_REGION: 'us-east-1', MAIL_POSTAL_ADDRESS: 'x' }).enabled, true);
  assert.equal(mailStatus({ MAIL_TRANSPORT: 'smtp' }).enabled, false);
  assert.equal(mailStatus({ NODE_ENV: 'development', MAIL_TRANSPORT: 'console' }).enabled, true);
});

test('rendering escapes names and keeps plain text readable', () => {
  const { text, html } = renderAnnouncement({ subject: 'S', body: 'Line one\nline two\n\nPara two' }, { name: '<img src=x> Eve', unsubscribeUrl: 'https://site.test/unsubscribe?u=1&t=2' });
  assert.ok(!html.includes('<img src=x>'));
  assert.ok(html.includes('Line one<br>line two'));
  assert.ok(html.includes('href="https://site.test/unsubscribe?u=1&amp;t=2"'));
  assert.match(text, /Line one\nline two\n\nPara two/);
});
