/**
 * Admin workflow integration tests: admin action → API → validation → database →
 * user-facing result. Runs the real server against a disposable database:
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 *
 * Uses its own database (<name>_admin) so it can run in parallel with the other
 * suite. Refuses to run unless the database name contains "test".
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
import PurchaseAccess from '../models/PurchaseAccess';
import Course from '../models/Course';
import Enrollment from '../models/Enrollment';
import ContactMessage from '../models/ContactMessage';
import Order from '../models/Order';
import PayoutRequest from '../models/PayoutRequest';
import Coupon from '../models/Coupon';
import { PDFDocument } from 'pdf-lib';
import { firstPages } from '../services/pdfPreview';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set'
  : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = BASE_URI ? (() => { const u = new URL(BASE_URI); u.pathname = `${u.pathname.replace(/\/$/, '')}_admin`; return u.toString(); })() : '';

const SECRET = 'admin-integration-secret-admin-integration-secret-1234';
const PORT = 8900 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;

const ids: Record<string, string> = {};
const t: Record<string, string> = {};
const adminToken = (id: unknown) => jwt.sign({ id: String(id), type: 'admin' }, SECRET, { expiresIn: '1h' });
const userToken = (id: unknown) => jwt.sign({ id: String(id), type: 'user' }, SECRET, { expiresIn: '1h' });

async function api(method: string, url: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + url, {
    method,
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, body: json };
}

const tomorrow = (days = 1) => new Date(Date.now() + days * 86_400_000).toISOString();

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();
  await Promise.all([PayoutRequest.syncIndexes(), Coupon.syncIndexes()]);

  const admin = await AdminUser.create({ username: 'boss', email: 'boss@test.local', password: 'Password#12345', fullName: 'Boss', role: 'admin' } as any);
  const pubA = await AdminUser.create({ username: 'pubaa', email: 'pubaa@test.local', password: 'Password#12345', fullName: 'Pub A', role: 'publisher' } as any);
  const pubB = await AdminUser.create({ username: 'pubbb', email: 'pubbb@test.local', password: 'Password#12345', fullName: 'Pub B', role: 'publisher' } as any);
  const learner = await User.create({ name: 'Learner', email: 'learner@test.local', password: 'Password#12345' });
  const shopper = await User.create({ name: 'Shopper', email: 'shopper@test.local', password: 'Password#12345' });

  const mk = (o: any) => Resource.create({ description: 'd', category: 'Interview Questions', type: 'PDF', isPublished: true, ...o });
  const resA = await mk({ title: 'Pub A Guide', isPaid: true, price: 100, ownerId: pubA._id });
  const resB = await mk({ title: 'Pub B Guide', isPaid: true, price: 50, ownerId: pubB._id });
  const owned = await mk({ title: 'Bought Guide', isPaid: true, price: 10 });
  const linked = await mk({ title: 'Linked Quiz', isPaid: true, price: 10 });
  const loose = await mk({ title: 'Unused Draft', isPaid: false, price: 0, isPublished: false });
  const uploaded = await mk({ title: 'Uploaded Files', isPaid: false, price: 0, thumbnailUrl: 'thumbnails/abc-1.png', pdfUrl: 'pdfs/secret-1.pdf' });
  await PurchaseAccess.create({ userId: learner._id, resourceId: owned._id, status: 'PAID', accessType: 'LIFETIME' });

  const course = await Course.create({
    title: 'Live Bootcamp', isPublished: true,
    selfPaced: { enabled: true, price: 0 },
    live: { enabled: true, price: 0, cohorts: [
      { label: 'Jan batch', startDate: tomorrow(10), seatsTotal: 1, status: 'OPEN' },
      { label: 'Feb batch', startDate: tomorrow(40), seatsTotal: 10, status: 'OPEN' },
    ] },
    curriculum: [{ title: 'M1', lessons: [{ title: 'L1', resourceId: linked._id }] }],
  });
  const [jan, feb] = course.live.cohorts;

  Object.assign(ids, {
    pubA: String(pubA._id), pubB: String(pubB._id), learner: String(learner._id),
    resA: String(resA._id), resB: String(resB._id), owned: String(owned._id), linked: String(linked._id),
    loose: String(loose._id), uploaded: String(uploaded._id),
    course: String(course._id), slug: course.slug, jan: String(jan._id), feb: String(feb._id),
  });
  Object.assign(t, {
    admin: adminToken(admin._id), pubA: adminToken(pubA._id), pubB: adminToken(pubB._id),
    learner: userToken(learner._id), shopper: userToken(shopper._id),
  });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: {
      ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: SECRET, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost',
      SERVER_URL: '', AWS_S3_BUCKET: '', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '',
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
  if (mongoose.connection.readyState === 1) await mongoose.disconnect();
});

// ── Authorization ───────────────────────────────────────────────────────────
test('learner tokens and missing tokens cannot reach admin endpoints', { skip }, async () => {
  for (const url of ['/courses/admin', '/contact/messages', '/coupons', '/publishers', '/payouts', '/resources/admin/all']) {
    assert.equal((await api('GET', url, t.learner)).status, 401, `${url} with learner token`);
    assert.equal((await api('GET', url)).status, 401, `${url} without token`);
  }
  assert.equal((await api('PUT', '/settings', t.learner, { businessName: 'x' })).status, 401);
});

test('publishers cannot use admin-only management endpoints', { skip }, async () => {
  const cases: [string, string, unknown?][] = [
    ['POST', '/courses/admin', { title: 'x' }], ['PUT', '/settings', { businessName: 'x' }],
    ['GET', '/publishers'], ['PUT', '/payouts/000000000000000000000000/approve'], ['GET', '/upload/presign?key=pdfs/a.pdf'],
    ['POST', '/projects/admin', { title: 'x', shortDescription: 'y', category: 'z' }],
  ];
  for (const [m, url, body] of cases) assert.equal((await api(m, url, t.pubA, body)).status, 403, `${m} ${url}`);
});

// ── Courses & enrollments ───────────────────────────────────────────────────
test('course: renaming keeps the URL slug and updates enrollment snapshots', { skip }, async () => {
  const e = await api('POST', `/courses/${ids.course}/enroll`, t.learner, { format: 'SELF_PACED' });
  assert.equal(e.status, 201);
  const r = await api('PUT', `/courses/admin/${ids.course}`, t.admin, { title: 'Live Bootcamp 2027' });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.slug, ids.slug, 'slug must not change on rename');
  const enr = await Enrollment.findOne({ courseId: ids.course, format: 'SELF_PACED' }).lean();
  assert.equal(enr!.courseTitle, 'Live Bootcamp 2027');
  assert.equal(enr!.courseSlug, ids.slug);
  // Learner-facing: still reachable at the same URL with the new title.
  const pub = await api('GET', `/courses/${ids.slug}`);
  assert.equal(pub.body.data.title, 'Live Bootcamp 2027');
});

test('course: an explicit slug is normalized and enrollments follow it', { skip }, async () => {
  const r = await api('PUT', `/courses/admin/${ids.course}`, t.admin, { slug: 'Live Bootcamp!! ' });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.slug, 'live-bootcamp');
  const enr = await Enrollment.findOne({ courseId: ids.course }).lean();
  assert.equal(enr!.courseSlug, 'live-bootcamp');
  ids.slug = 'live-bootcamp';
  assert.equal((await api('GET', '/courses/live-bootcamp')).status, 200);
});

test('course: server enforces format and schedule rules', { skip }, async () => {
  const none = await api('POST', '/courses/admin', t.admin, { title: 'No format', selfPaced: { enabled: false }, live: { enabled: false } });
  assert.equal(none.status, 400);
  const badDates = await api('POST', '/courses/admin', t.admin, {
    title: 'Bad dates', selfPaced: { enabled: false }, live: { enabled: true, price: 0, cohorts: [{ label: 'X', startDate: tomorrow(5), endDate: tomorrow(1) }] },
  });
  assert.equal(badDates.status, 400);
  const negative = await api('POST', '/courses/admin', t.admin, { title: 'Negative', selfPaced: { enabled: true, price: -5 } });
  assert.equal(negative.status, 400);
  const blank = await api('PUT', `/courses/admin/${ids.course}`, t.admin, { title: '   ' });
  assert.equal(blank.status, 400);
});

test('course: free/paid is independent of format (all four combinations save)', { skip }, async () => {
  const combos = [
    { selfPaced: { enabled: true, price: 0 }, live: { enabled: false } },
    { selfPaced: { enabled: true, price: 49 }, live: { enabled: false } },
    { selfPaced: { enabled: false }, live: { enabled: true, price: 0, cohorts: [{ label: 'A', startDate: tomorrow(3) }] } },
    { selfPaced: { enabled: false }, live: { enabled: true, price: 299, cohorts: [{ label: 'B', startDate: tomorrow(3) }] } },
  ];
  const expected = ['free', 'paid', 'free', 'paid'];
  for (const [i, c] of combos.entries()) {
    const r = await api('POST', '/courses/admin', t.admin, { title: `Combo ${i}`, isPublished: true, ...c });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const pub = await api('GET', `/courses/${r.body.data.slug}`);
    assert.equal(pub.body.data.pricing.type, expected[i], `combo ${i}`);
  }
});

test('course: a live class with enrolled learners cannot be removed, only closed', { skip }, async () => {
  const e = await api('POST', `/courses/${ids.course}/enroll`, t.learner, { format: 'LIVE', cohortId: ids.jan });
  assert.equal(e.status, 201);
  const course: any = await Course.findById(ids.course).lean();
  const feb = course.live.cohorts.find((c: any) => String(c._id) === ids.feb);
  const jan = course.live.cohorts.find((c: any) => String(c._id) === ids.jan);
  const removeJan = await api('PUT', `/courses/admin/${ids.course}`, t.admin, { live: { ...course.live, cohorts: [feb] } });
  assert.equal(removeJan.status, 409);
  const closeJan = await api('PUT', `/courses/admin/${ids.course}`, t.admin, {
    live: { ...course.live, cohorts: [{ ...jan, label: 'Jan batch (moved)', status: 'CLOSED', seatsTaken: 0 }, feb] },
  });
  assert.equal(closeJan.status, 200);
  const after: any = await Course.findById(ids.course).lean();
  assert.equal(after.live.cohorts.find((c: any) => String(c._id) === ids.jan).seatsTaken, 1, 'admin edits cannot reset seat counts');
  const enr = await Enrollment.findOne({ courseId: ids.course, format: 'LIVE' }).lean();
  assert.equal(enr!.cohortLabel, 'Jan batch (moved)', 'enrollment snapshot follows class rename');
  // Learner still sees their class on the learn page.
  const learn = await api('GET', `/courses/${ids.slug}/learn`, t.learner);
  assert.equal(learn.body.data.cohort?.label, 'Jan batch (moved)');
});

test('enrollment: re-activation respects class capacity', { skip }, async () => {
  const live: any = await Enrollment.findOne({ courseId: ids.course, format: 'LIVE' });
  assert.equal((await api('PATCH', `/courses/admin/enrollments/${live._id}`, t.admin, { status: 'CANCELLED' })).status, 200);
  let c: any = await Course.findById(ids.course).lean();
  assert.equal(c.live.cohorts.find((x: any) => String(x._id) === ids.jan).seatsTaken, 0, 'cancelling frees the seat');
  await Course.updateOne({ _id: ids.course, 'live.cohorts._id': ids.jan }, { $set: { 'live.cohorts.$.seatsTaken': 1 } });
  assert.equal((await api('PATCH', `/courses/admin/enrollments/${live._id}`, t.admin, { status: 'ACTIVE' })).status, 409);
  await Course.updateOne({ _id: ids.course, 'live.cohorts._id': ids.jan }, { $set: { 'live.cohorts.$.seatsTaken': 0 } });
  assert.equal((await api('PATCH', `/courses/admin/enrollments/${live._id}`, t.admin, { status: 'ACTIVE' })).status, 200);
  c = await Course.findById(ids.course).lean();
  assert.equal(c.live.cohorts.find((x: any) => String(x._id) === ids.jan).seatsTaken, 1);
  assert.equal((await api('PATCH', `/courses/admin/enrollments/${live._id}`, t.admin, { status: 'BOGUS' })).status, 400);
});

test('course: unpublishing hides it publicly but enrolled learners keep access', { skip }, async () => {
  assert.equal((await api('PUT', `/courses/admin/${ids.course}`, t.admin, { isPublished: false })).status, 200);
  assert.equal((await api('GET', `/courses/${ids.slug}`)).status, 404);
  const list = await api('GET', '/courses');
  assert.ok(!list.body.data.some((c: any) => String(c._id) === ids.course));
  assert.equal((await api('GET', `/courses/${ids.slug}/learn`, t.learner)).status, 200);
  assert.equal((await api('GET', '/courses/me/enrollments', t.learner)).body.data.length, 2);
  assert.equal((await api('PUT', `/courses/admin/${ids.course}`, t.admin, { isPublished: true })).status, 200);
});

test('course: delete is blocked with active learners and keeps payment history', { skip }, async () => {
  assert.equal((await api('DELETE', `/courses/admin/${ids.course}`, t.admin)).status, 409);
  const c = await Course.create({ title: 'To delete', selfPaced: { enabled: true, price: 0 } });
  await Enrollment.create([
    { userId: ids.learner, courseId: c._id, format: 'SELF_PACED', status: 'REFUNDED', courseTitle: 'To delete', amount: 20 },
    { userId: ids.learner, courseId: c._id, format: 'LIVE', status: 'PENDING', courseTitle: 'To delete' },
  ]);
  assert.equal((await api('DELETE', `/courses/admin/${c._id}`, t.admin)).status, 200);
  const left = await Enrollment.find({ courseId: c._id }).lean();
  assert.deepEqual(left.map(e => e.status), ['REFUNDED']);
  assert.equal((await api('DELETE', `/courses/admin/${c._id}`, t.admin)).status, 404);
});

// ── Resources & uploads ─────────────────────────────────────────────────────
test('resource: delete is blocked while learners own it or a course links to it', { skip }, async () => {
  assert.equal((await api('DELETE', `/resources/admin/${ids.owned}`, t.admin)).status, 409);
  assert.equal((await api('DELETE', `/resources/admin/${ids.linked}`, t.admin)).status, 409);
  assert.ok(await Resource.exists({ _id: ids.owned }));
  assert.equal((await api('DELETE', `/resources/admin/${ids.loose}`, t.admin)).status, 200);
  assert.equal((await api('DELETE', `/resources/admin/${ids.resB}`, t.pubA)).status, 403);
});

test('resource: unpublishing removes it from discovery without touching purchases', { skip }, async () => {
  assert.equal((await api('PATCH', `/resources/admin/${ids.owned}/publish`, t.admin)).status, 200);
  const list = await api('GET', '/resources');
  assert.ok(!list.body.data.some((r: any) => r._id === ids.owned));
  assert.equal((await api('GET', `/resources/${ids.owned}`)).status, 404);
  assert.ok(await PurchaseAccess.exists({ resourceId: ids.owned, userId: ids.learner }));
  assert.equal((await api('PATCH', `/resources/admin/${ids.owned}/publish`, t.admin)).status, 200);
});

test('uploads: stored keys become loadable URLs and private PDFs are never listed', { skip }, async () => {
  const list = await api('GET', '/resources');
  const r = list.body.data.find((x: any) => x._id === ids.uploaded);
  assert.equal(r.thumbnailUrl, '/api/upload/files/thumbnails/abc-1.png');
  assert.equal(r.pdfUrl, undefined);
  assert.equal(r.hasPdf, true);
  // Without S3 configured, uploads and file redirects fail clearly instead of with SDK errors.
  assert.equal((await api('GET', '/upload/files/thumbnails/abc-1.png')).status, 503);
  assert.equal((await api('POST', '/upload/thumbnail', t.admin, {})).status, 503);
  assert.equal((await api('GET', '/upload/presign?key=../../etc', t.admin)).status, 503);
});

// ── Coupons ─────────────────────────────────────────────────────────────────
test('coupons: validation, scope edits and clearing limits persist', { skip }, async () => {
  assert.equal((await api('POST', '/coupons', t.admin, { discountType: 'percentage', discountValue: 10 })).status, 400, 'missing code');
  assert.equal((await api('POST', '/coupons', t.admin, { code: 'BIG', discountType: 'percentage', discountValue: 150 })).status, 400);
  const c = await api('POST', '/coupons', t.admin, {
    code: 'save10', discountType: 'percentage', discountValue: 10, maxRedemptions: 5, expiresAt: tomorrow(30),
  });
  assert.equal(c.status, 201);
  assert.equal(c.body.data.code, 'SAVE10');
  assert.equal((await api('POST', '/coupons', t.admin, { code: 'SAVE10', discountType: 'fixed', discountValue: 5 })).status, 409, 'duplicate code');

  const id = c.body.data._id;
  const toCourse = await api('PUT', `/coupons/${id}`, t.admin, { scope: 'course', courseIds: [ids.resA] });
  assert.equal(toCourse.status, 200);
  assert.equal(toCourse.body.data.scope, 'course');
  const cleared = await api('PUT', `/coupons/${id}`, t.admin, { maxRedemptions: null, expiresAt: null });
  assert.equal(cleared.body.data.maxRedemptions, null);
  assert.equal(cleared.body.data.expiresAt, null);
  assert.equal((await api('PUT', `/coupons/${id}`, t.admin, { discountValue: 0 })).status, 400);
  ids.save10 = id;
});

test('coupons: publishers can only target their own resources', { skip }, async () => {
  const other = await api('POST', '/coupons', t.pubA, { code: 'PUBA-STEAL', discountType: 'percentage', discountValue: 50, courseIds: [ids.resB] });
  assert.equal(other.status, 400);
  const own = await api('POST', '/coupons', t.pubA, { code: 'PUBA-OWN', discountType: 'percentage', discountValue: 50, courseIds: [ids.resA] });
  assert.equal(own.status, 201);
  assert.equal(own.body.data.scope, 'course');
  assert.equal(own.body.data.publisherId, ids.pubA);
  const all = await api('POST', '/coupons', t.pubA, { code: 'PUBA-ALL', discountType: 'percentage', discountValue: 50, scope: 'global' });
  assert.equal(all.body.data.scope, 'publisher', 'publishers cannot create global coupons');
  assert.equal((await api('PUT', `/coupons/${ids.save10}`, t.pubA, { discountValue: 90 })).status, 403);
  assert.ok((await api('GET', '/coupons', t.pubA)).body.data.every((x: any) => x.publisherId === ids.pubA));
});

test('coupons: a scoped coupon discounts only the items it applies to', { skip }, async () => {
  for (const r of [ids.resA, ids.resB]) assert.equal((await api('POST', '/cart/items', t.shopper, { resourceId: r })).status, 201);
  // PUBA-ALL: 50% off Pub A's items only → 50% of $100, not of the $150 cart.
  const pub = await api('POST', '/cart/coupon', t.shopper, { code: 'puba-all' });
  assert.equal(pub.status, 200, JSON.stringify(pub.body));
  assert.equal(pub.body.data.couponDiscount, 50);
  // SAVE10 is now limited to resource A → 10% of $100.
  const course = await api('POST', '/cart/coupon', t.shopper, { code: 'SAVE10' });
  assert.equal(course.body.data.couponDiscount, 10);
  assert.equal((await api('POST', '/cart/coupon', t.shopper, {})).status, 400, 'missing code is a 400, not a crash');
});

test('pricing: a paid resource without a sale price is never sold for $0', { skip }, async () => {
  // Fixtures above set only the legacy `price` (pricing.salePrice defaults to 0).
  const cart = await api('GET', '/cart', t.shopper);
  const prices = Object.fromEntries(cart.body.data.items.map((i: any) => [String(i.resourceId), i.price]));
  assert.equal(prices[ids.resA], 100);
  assert.equal(prices[ids.resB], 50);
});

// ── Publishers & payouts ────────────────────────────────────────────────────
test('publishers: deactivated accounts stay listed and can be reactivated', { skip }, async () => {
  assert.equal((await api('DELETE', `/publishers/${ids.pubB}`, t.admin)).status, 200);
  assert.equal((await api('GET', '/coupons', t.pubB)).status, 401, 'deactivated publisher loses access');
  const list = await api('GET', '/publishers', t.admin);
  assert.equal(list.body.data.find((p: any) => p._id === ids.pubB)?.isActive, false);
  assert.equal((await api('PUT', `/publishers/${ids.pubB}`, t.admin, { password: 'short' })).status, 400);
  assert.equal((await api('PUT', `/publishers/${ids.pubB}`, t.admin, { isActive: true })).status, 200);
  assert.equal((await api('GET', '/coupons', t.pubB)).status, 200);
});

test('payouts: one open request per publisher; money actions follow the state machine', { skip }, async () => {
  await Order.create({
    userId: ids.learner, grossAmount: 100, finalAmount: 100, paymentStatus: 'PAID',
    items: [{ resourceId: ids.resA, ownerId: ids.pubA, title: 'A', priceAtPurchase: 100, platformFeeRate: 20, platformFeeAmount: 20, publisherNetAmount: 80 }],
  });
  const first = await api('POST', '/payouts/request', t.pubA);
  assert.equal(first.status, 201);
  assert.equal(first.body.data.netAmount, 80);
  assert.equal((await api('POST', '/payouts/request', t.pubA)).status, 409, 'duplicate request rejected');
  const id = first.body.data._id;
  assert.equal((await api('PUT', `/payouts/${id}/mark-paid`, t.admin)).status, 400, 'cannot pay before approval');
  assert.equal((await api('PUT', `/payouts/${id}/approve`, t.admin)).status, 200);
  assert.equal((await api('PUT', `/payouts/${id}/approve`, t.admin)).status, 400, 'double approve rejected');
  assert.equal((await api('PUT', `/payouts/${id}/mark-paid`, t.admin)).status, 200);
  const bal = await api('GET', '/payouts/balance', t.pubA);
  assert.equal(bal.body.data.net, 0, 'paid orders leave the balance');
});

// ── Messages, content, settings ─────────────────────────────────────────────
test('messages: pagination, filters and inbox-wide counts', { skip }, async () => {
  await ContactMessage.insertMany(Array.from({ length: 25 }, (_, i) => ({
    name: `N${i}`, email: `n${i}@test.local`, message: 'Hello there, this is a message.', status: i < 3 ? 'archived' : 'new',
  })));
  const p1 = await api('GET', '/contact/messages?page=1&limit=20', t.admin);
  assert.equal(p1.body.data.length, 20);
  assert.equal(p1.body.pagination.total, 25);
  assert.equal(p1.body.counts.new, 22);
  assert.equal(p1.body.counts.all, 25);
  const p2 = await api('GET', '/contact/messages?page=2&limit=20', t.admin);
  assert.equal(p2.body.data.length, 5);
  const arch = await api('GET', '/contact/messages?status=archived', t.admin);
  assert.equal(arch.body.pagination.total, 3);
  assert.equal((await api('GET', '/contact/messages?status=bogus', t.admin)).status, 400);
  const junk = await api('GET', '/contact/messages?page=abc&limit=99999', t.admin);
  assert.equal(junk.status, 200);
  assert.equal(junk.body.pagination.limit, 100);
  const read = await api('PATCH', `/contact/admin/messages/${p1.body.data[0]._id}/read`, t.admin);
  assert.equal(read.status, 200, 'mark-as-read needs no body');
  assert.equal(read.body.data.status, 'read');
});

test('projects & services: titles are stored as typed; updates are validated', { skip }, async () => {
  const p = await api('POST', '/projects/admin', t.admin, { title: 'AT&T <Portal>', shortDescription: 'x', category: 'Other' });
  assert.equal(p.status, 201);
  assert.equal(p.body.data.title, 'AT&T <Portal>');
  assert.equal((await api('PUT', `/projects/admin/${p.body.data._id}`, t.admin, { title: '' })).status, 400);
  const pub = await api('GET', '/projects');
  assert.ok(!pub.body.data.some((x: any) => x._id === p.body.data._id), 'unpublished projects are hidden');
  assert.equal((await api('PATCH', `/projects/admin/${p.body.data._id}/toggle-publish`, t.admin)).status, 200);
  assert.ok((await api('GET', '/projects')).body.data.some((x: any) => x._id === p.body.data._id));

  const s = await api('POST', '/services/admin', t.admin, { title: 'Q&A Support', shortDescription: 'x' });
  assert.equal(s.body.data.title, 'Q&A Support');
  assert.equal((await api('PUT', `/services/admin/${s.body.data._id}`, t.admin, { title: '' })).status, 400);
});

test('settings: only known fields are written and ranges are enforced', { skip }, async () => {
  assert.equal((await api('PUT', '/settings', t.admin, { platformFeePercent: 150 })).status, 400);
  const ok = await api('PUT', '/settings', t.admin, { businessName: 'DGH', isAdmin: true, platformFeePercent: 25 });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.isAdmin, undefined);
  assert.equal((await api('GET', '/settings')).body.data.businessName, 'DGH');
});

test('admin password change validates input instead of crashing', { skip }, async () => {
  assert.equal((await api('PUT', '/auth/change-password', t.admin, { newPassword: 'Password#99999' })).status, 400);
  assert.equal((await api('PUT', '/auth/change-password', t.admin, { currentPassword: 'wrong-one', newPassword: 'Password#99999' })).status, 401);
});

test('study materials: question count stays in sync and a zero-size sample gives nothing away', { skip }, async () => {
  const created = await api('POST', '/resources/admin', t.admin, {
    title: 'Count Quiz', description: 'Quiz for counting', category: 'Multiple Choice Practice', type: 'MULTIPLE_CHOICE',
    isPublished: true, previewPageLimit: 0, lessonCount: 99,
    pricing: { isFree: false, salePrice: 9, oldPrice: 0, discountPercent: 0, autoCalculateDiscount: true, currency: 'USD' },
  });
  assert.equal(created.status, 201);
  const id = created.body.data._id;
  assert.equal(created.body.data.lessonCount, 0, 'lessonCount is computed, not accepted from the client');
  assert.ok(created.body.data.publishedAt, 'published on creation gets a publish date');

  const q = (n: number) => ({ question: `Q${n}?`, choices: { A: 'a', B: 'b', C: 'c', D: 'd' }, correctAnswer: 'A', order: n });
  const first = await api('POST', `/resources/admin/${id}/questions`, t.admin, q(1));
  await api('POST', `/resources/admin/${id}/questions`, t.admin, q(2));
  assert.equal((await api('GET', `/resources/${id}`)).body.data.lessonCount, 2);
  await api('DELETE', `/resources/admin/questions/${first.body.data._id}`, t.admin);
  assert.equal((await api('GET', `/resources/${id}`)).body.data.lessonCount, 1);

  // Not bought + sample size 0 → no questions (MongoDB's limit(0) would otherwise return all of them).
  const sample = await api('GET', `/resources/${id}/questions`, t.shopper);
  assert.equal(sample.body.isPreview, true);
  assert.equal(sample.body.data.length, 0);
  await api('PUT', `/resources/admin/${id}`, t.admin, { previewPageLimit: 1 });
  assert.equal((await api('GET', `/resources/${id}/questions`, t.shopper)).body.data.length, 1);
});

test('study materials: file fields accept uploads or https links only', { skip }, async () => {
  const base = { title: 'Links', description: 'Link checks', category: 'Useful Resources', type: 'PDF' };
  assert.equal((await api('POST', '/resources/admin', t.admin, { ...base, pdfUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await api('POST', '/resources/admin', t.admin, { ...base, thumbnailUrl: 'data:image/png;base64,AAAA' })).status, 400);
  const ok = await api('POST', '/resources/admin', t.admin, { ...base, pdfUrl: '  https://files.example/guide.pdf ', thumbnailUrl: 'thumbnails/abc-2.png' });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.data.pdfUrl, 'https://files.example/guide.pdf');
  assert.equal((await api('PUT', `/resources/admin/${ok.body.data._id}`, t.admin, { pdfUrl: 'pdfs/new-1.pdf' })).status, 200);
});

test('uploads: the admin form can tell whether file storage is configured', { skip }, async () => {
  const r = await api('GET', '/upload/status', t.pubA);
  assert.equal(r.status, 200);
  assert.equal(typeof r.body.data.enabled, 'boolean');
  assert.equal((await api('GET', '/upload/status', t.learner)).status, 401);
});

test('study materials: paid PDFs offer a page-limited preview; buyers and free PDFs do not need one', { skip }, async () => {
  // A 5-page document → a 2-page preview that reports the full length.
  const doc = await PDFDocument.create();
  for (let i = 0; i < 5; i++) doc.addPage([200, 200]);
  const preview = await firstPages(await doc.save(), 2);
  assert.equal(preview.pages, 2);
  assert.equal(preview.totalPages, 5);
  assert.equal((await PDFDocument.load(preview.bytes)).getPageCount(), 2);
  assert.equal((await firstPages(await doc.save(), 50)).pages, 5, 'never more pages than the document has');

  // Endpoint rules (no file download needed for these answers).
  const paid = await Resource.create({ title: 'Paid PDF', description: 'd', category: 'Useful Resources', type: 'PDF', isPublished: true, isPaid: true, price: 5, pdfUrl: 'pdfs/x-1.pdf', previewPageLimit: 0 });
  assert.equal((await api('GET', `/resources/${paid._id}/preview.pdf`, t.shopper)).status, 404, 'no preview when set to 0');
  await PurchaseAccess.create({ userId: ids.learner, resourceId: paid._id, status: 'PAID', accessType: 'LIFETIME' });
  await Resource.updateOne({ _id: paid._id }, { previewPageLimit: 3 });
  assert.equal((await api('GET', `/resources/${paid._id}/preview.pdf`, t.learner)).status, 409, 'buyers open the full file');
  const free = await Resource.create({ title: 'Free PDF', description: 'd', category: 'Useful Resources', type: 'PDF', isPublished: true, pdfUrl: 'https://files.example/a.pdf' });
  assert.equal((await api('GET', `/resources/${free._id}/preview.pdf`)).status, 409);
});
