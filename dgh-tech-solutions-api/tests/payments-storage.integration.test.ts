/**
 * Stripe webhook fulfilment and S3 storage URL tests.
 *
 * Stripe events are signed locally with the official SDK helper (the same HMAC scheme Stripe
 * uses), so the real signature verification runs without network access. Storage tests check
 * pre-signed URL generation offline (signing needs no network) and the public URL helpers.
 *
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 * Uses its own database (<name>_payments); refuses names without "test".
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import StripeLib from 'stripe';
import User from '../models/User';
import Resource from '../models/Resource';
import PurchaseAccess from '../models/PurchaseAccess';
import Course from '../models/Course';
import Enrollment from '../models/Enrollment';
import Order from '../models/Order';
import { signedUrl, isStorageKey, isThumbnailKey, displayImageUrl, absoluteImageUrl } from '../services/storage';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set'
  : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = BASE_URI ? (() => { const u = new URL(BASE_URI); u.pathname = `${u.pathname.replace(/\/$/, '')}_payments`; return u.toString(); })() : '';

const WEBHOOK_SECRET = 'whsec_test_' + 'x'.repeat(32);
const PORT = 9500 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}/api`;
const stripe = new (StripeLib as any)('sk_test_dummy') as StripeLib;
let server: ChildProcess;
const ids: Record<string, any> = {};

/** POST an event to the webhook, signed like Stripe signs it (or with a bad signature). */
async function sendEvent(type: string, object: unknown, opts: { badSignature?: boolean; noSignature?: boolean } = {}) {
  const payload = JSON.stringify({ id: 'evt_' + Math.random().toString(36).slice(2), object: 'event', type, data: { object } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: opts.badSignature ? 'whsec_wrong' : WEBHOOK_SECRET });
  const res = await fetch(`${BASE}/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(opts.noSignature ? {} : { 'Stripe-Signature': header }) },
    body: payload,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();

  const buyer = await User.create({ name: 'Buyer', email: 'buyer@pay.test', password: 'Password#12345' });
  const guide = await Resource.create({ title: 'Paid Guide', description: 'd', category: 'Interview Questions', type: 'PDF', isPublished: true, isPaid: true, price: 25 });
  const course = await Course.create({
    title: 'Paid Live Course', isPublished: true, selfPaced: { enabled: false },
    live: { enabled: true, price: 300, cohorts: [{ label: 'Jan', startDate: new Date(Date.now() + 20 * 864e5), seatsTotal: 10 }] },
  });
  const enrollment = await Enrollment.create({
    userId: buyer._id, courseId: course._id, format: 'LIVE', cohortId: course.live.cohorts[0]._id, status: 'PENDING', amount: 300, stripeSessionId: 'cs_course_1',
  });
  Object.assign(ids, { buyer: String(buyer._id), guide: String(guide._id), course: String(course._id), cohort: String(course.live.cohorts[0]._id), enrollment: String(enrollment._id) });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: {
      ...process.env, PORT: String(PORT), MONGO_URI: MONGO, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost',
      JWT_SECRET: 'payments-test-secret-payments-test-secret-1234', STRIPE_SECRET_KEY: 'sk_test_dummy', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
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

const seats = async () => ((await Course.findById(ids.course).lean()) as any).live.cohorts[0].seatsTaken;

// ── Stripe webhook ───────────────────────────────────────────────────────────
test('stripe webhook: events with a bad or missing signature are rejected', { skip }, async () => {
  assert.equal((await sendEvent('checkout.session.completed', {}, { badSignature: true })).status, 400);
  assert.equal((await sendEvent('checkout.session.completed', {}, { noSignature: true })).status, 400);
});

test('stripe webhook: a paid course checkout activates the enrollment and takes a seat — once', { skip }, async () => {
  const session = { id: 'cs_course_1', object: 'checkout.session', payment_status: 'paid', payment_intent: 'pi_course_1', amount_total: 30000,
    metadata: { type: 'course', enrollmentId: ids.enrollment, userId: ids.buyer } };
  const first = await sendEvent('checkout.session.completed', session);
  assert.equal(first.status, 200);
  const e: any = await Enrollment.findById(ids.enrollment).lean();
  assert.equal(e.status, 'ACTIVE');
  assert.equal(e.amount, 300);
  assert.equal(await seats(), 1);
  // Stripe retries and duplicates are normal — a replay must not take a second seat.
  assert.equal((await sendEvent('checkout.session.completed', session)).status, 200);
  assert.equal(await seats(), 1);
});

test('stripe webhook: unpaid sessions are acknowledged without granting anything', { skip }, async () => {
  const r = await sendEvent('checkout.session.completed', { id: 'cs_unpaid', payment_status: 'unpaid', metadata: { userId: ids.buyer, resourceId: ids.guide } });
  assert.equal(r.status, 200);
  assert.equal(await PurchaseAccess.countDocuments({ userId: ids.buyer, resourceId: ids.guide }), 0);
});

test('stripe webhook: a paid resource checkout grants access and records the order', { skip }, async () => {
  const session = { id: 'cs_res_1', payment_status: 'paid', payment_intent: 'pi_res_1', amount_total: 2500, metadata: { userId: ids.buyer, resourceId: ids.guide } };
  assert.equal((await sendEvent('checkout.session.completed', session)).status, 200);
  const access: any = await PurchaseAccess.findOne({ userId: ids.buyer, resourceId: ids.guide }).lean();
  assert.equal(access?.status, 'PAID');
  assert.equal(access?.stripePaymentIntentId, 'pi_res_1');
  const order: any = await Order.findOne({ stripeSessionId: 'cs_res_1' }).lean();
  assert.equal(order?.paymentStatus, 'PAID');
  assert.equal(order?.finalAmount, 25);
});

test('stripe webhook: a partial refund keeps access; a full refund revokes it and frees the seat', { skip }, async () => {
  assert.equal((await sendEvent('charge.refunded', { id: 'ch_1', payment_intent: 'pi_res_1', refunded: false, amount_refunded: 500 })).status, 200);
  assert.equal(((await PurchaseAccess.findOne({ resourceId: ids.guide }).lean()) as any).status, 'PAID');

  assert.equal((await sendEvent('charge.refunded', { id: 'ch_2', payment_intent: 'pi_res_1', refunded: true })).status, 200);
  assert.equal(((await PurchaseAccess.findOne({ resourceId: ids.guide }).lean()) as any).status, 'REFUNDED');
  assert.equal(((await Order.findOne({ stripeSessionId: 'cs_res_1' }).lean()) as any).paymentStatus, 'REFUNDED');

  assert.equal((await sendEvent('charge.refunded', { id: 'ch_3', payment_intent: 'pi_course_1', refunded: true })).status, 200);
  assert.equal(((await Enrollment.findById(ids.enrollment).lean()) as any).status, 'REFUNDED');
  assert.equal(await seats(), 0, 'refunded live seat is released');
});

test('stripe webhook: is not throttled by the general API rate limit', { skip }, async () => {
  const res = await fetch(`${BASE}/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.headers.get('ratelimit-remaining'), null);
  assert.ok((await fetch(`${BASE}/health`)).headers.get('ratelimit-remaining') === null);
});

// ── S3 storage URLs (offline) ────────────────────────────────────────────────
test('storage: pre-signed URLs are generated for the private bucket with a short expiry', async () => {
  Object.assign(process.env, { AWS_REGION: 'us-east-1', AWS_S3_BUCKET: 'dgh-uploads-test', AWS_ACCESS_KEY_ID: 'AKIAEXAMPLE', AWS_SECRET_ACCESS_KEY: 'secret-example' });
  const url = new URL(await signedUrl('pdfs/123-abc.pdf', 600));
  assert.match(url.hostname, /dgh-uploads-test/);
  assert.equal(url.pathname, '/pdfs/123-abc.pdf');
  assert.equal(url.searchParams.get('X-Amz-Expires'), '600');
  assert.ok(url.searchParams.get('X-Amz-Signature'));
  assert.ok(isStorageKey('thumbnails/1-a.png') && isThumbnailKey('thumbnails/1-a.png'));
  assert.ok(!isStorageKey('../../etc/passwd') && !isStorageKey('thumbnails/../x') && !isThumbnailKey('pdfs/a.pdf'));
});

test('storage: public image URLs are same-origin; Stripe gets an absolute https URL', async () => {
  const saved = { FRONTEND_URL: process.env.FRONTEND_URL, PUBLIC_API_URL: process.env.PUBLIC_API_URL, NODE_ENV: process.env.NODE_ENV };
  try {
    Object.assign(process.env, { FRONTEND_URL: 'https://dghtechsolutions.com', NODE_ENV: 'production' });
    delete process.env.PUBLIC_API_URL;
    assert.equal(displayImageUrl('thumbnails/1-a.png'), '/api/upload/files/thumbnails/1-a.png');
    assert.equal(absoluteImageUrl('thumbnails/1-a.png'), 'https://dghtechsolutions.com/api/upload/files/thumbnails/1-a.png');
    assert.equal(absoluteImageUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
    assert.equal(absoluteImageUrl('http://insecure.example.com/a.png'), undefined, 'Stripe live mode needs https images');
    assert.equal(absoluteImageUrl(''), undefined);
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
