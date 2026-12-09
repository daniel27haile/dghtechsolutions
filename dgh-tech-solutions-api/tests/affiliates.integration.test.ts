/**
 * Affiliate program: accounts, coupons, commissions, requests and payments.
 * Runs the real server against a disposable database (<name>_aff):
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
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
import Order from '../models/Order';
import Coupon from '../models/Coupon';
import AffiliateCommission from '../models/AffiliateCommission';
import { commissionPlan, recordAffiliateCommission } from '../services/affiliateLedger';

const BASE_URI = process.env.TEST_MONGO_URI ?? '';
const skip = !BASE_URI ? 'TEST_MONGO_URI not set'
  : !/test/i.test(new URL(BASE_URI).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const MONGO = BASE_URI ? (() => { const u = new URL(BASE_URI); u.pathname = `${u.pathname.replace(/\/$/, '')}_aff`; return u.toString(); })() : '';

const SECRET = 'affiliate-integration-secret-affiliate-integration-1234';
const PORT = 9500 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;

const ids: Record<string, string> = {};
const t: Record<string, string> = {};
const adminToken = (id: unknown) => jwt.sign({ id: String(id), type: 'admin' }, SECRET, { expiresIn: '1h' });
const userToken = (id: unknown) => jwt.sign({ id: String(id), type: 'user' }, SECRET, { expiresIn: '1h' });
const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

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

const coupon = (o: Record<string, unknown> = {}) => ({
  code: 'HELEN10', discountType: 'percentage', discountValue: 10,
  commissionType: 'percentage', commissionValue: 20, startsAt: days(-1), expiresAt: days(30), ...o,
});

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();
  await Promise.all([Coupon.syncIndexes(), AffiliateCommission.syncIndexes()]);

  const admin = await AdminUser.create({ username: 'boss', email: 'boss@test.local', password: 'Password#12345', fullName: 'Boss', role: 'admin' } as any);
  const pub = await AdminUser.create({ username: 'pubby', email: 'pub@test.local', password: 'Password#12345', fullName: 'Pub', role: 'publisher' } as any);
  const shopper = await User.create({ name: 'Shopper', email: 'shopper@test.local', password: 'Password#12345' });
  const mk = (o: any) => Resource.create({ description: 'd', category: 'Interview Questions', type: 'PDF', isPublished: true, isPaid: true, ...o });
  const dgh = await mk({ title: 'DGH Guide', price: 100 });
  const pubClosed = await mk({ title: 'Pub Closed', price: 50, ownerId: pub._id });
  const pubOpen = await mk({ title: 'Pub Open', price: 40, ownerId: pub._id, affiliatePromotion: { mode: 'all', affiliateIds: [] } });

  Object.assign(ids, { pub: String(pub._id), dgh: String(dgh._id), pubClosed: String(pubClosed._id), pubOpen: String(pubOpen._id), shopper: String(shopper._id) });
  Object.assign(t, { admin: adminToken(admin._id), pub: adminToken(pub._id), shopper: userToken(shopper._id) });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: SECRET, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost', SERVER_URL: '', AWS_S3_BUCKET: '' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
});

after(async () => {
  server?.kill();
  if (mongoose.connection.readyState === 1) await mongoose.disconnect();
});

test('admin creates affiliates with a coupon; coupons must expire and codes are unique', { skip }, async () => {
  const noEnd = await api('POST', '/affiliates', t.admin, {
    fullName: 'Helen', username: 'helen', email: 'helen@test.local', password: 'Password#12345', coupon: coupon({ expiresAt: '' }),
  });
  assert.equal(noEnd.status, 400);
  assert.match(noEnd.body.message, /end date/i);

  const helen = await api('POST', '/affiliates', t.admin, {
    fullName: 'Helen', username: 'helen', email: 'helen@test.local', password: 'Password#12345',
    phone: '+251 900', payoutDetails: 'CBE ****1234', coupon: coupon(),
  });
  assert.equal(helen.status, 201, JSON.stringify(helen.body));
  assert.equal(helen.body.data.role, 'affiliate');
  assert.equal(helen.body.data.password, undefined);
  ids.helen = helen.body.data._id;
  t.helen = adminToken(ids.helen);

  const sam = await api('POST', '/affiliates', t.admin, { fullName: 'Sam', username: 'sammy', email: 'sam@test.local', password: 'Password#12345' });
  ids.sam = sam.body.data._id;
  t.sam = adminToken(ids.sam);
  const dup = await api('POST', `/affiliates/${ids.sam}/coupons`, t.admin, coupon());
  assert.equal(dup.status, 400);
  assert.match(dup.body.message, /already used/);
  const samCoupon = await api('POST', `/affiliates/${ids.sam}/coupons`, t.admin, coupon({ code: 'SAM5', commissionType: 'fixed', commissionValue: 5 }));
  assert.equal(samCoupon.status, 201);

  const list = await api('GET', '/affiliates', t.admin);
  assert.equal(list.body.data.length, 2);
  const h = list.body.data.find((a: any) => a._id === ids.helen);
  assert.equal(h.coupon.code, 'HELEN10');
  assert.equal(h.coupon.state, 'active');
});

test('affiliates only reach their own dashboard, never admin or publisher areas', { skip }, async () => {
  const blocked: [string, string][] = [
    ['GET', '/affiliates'], ['GET', `/affiliates/${ids.sam}`], ['GET', '/coupons'], ['GET', '/payouts'],
    ['GET', '/resources/admin/all'], ['POST', '/resources/admin'], ['GET', '/publishers'], ['GET', '/analytics/summary'],
    ['PUT', '/settings'], ['GET', '/contact/messages'], ['GET', '/courses/admin'], ['GET', '/affiliates/directory'],
  ];
  for (const [m, url] of blocked) {
    const r = await api(m, url, t.helen, m === 'GET' ? undefined : {});
    assert.ok([401, 403].includes(r.status), `${m} ${url} → ${r.status}`);
  }
  assert.equal((await api('GET', '/affiliates/me', t.admin)).status, 403, 'admins use the admin pages, not /me');
  assert.equal((await api('GET', '/affiliates/me', t.pub)).status, 403);
  const me = await api('GET', '/affiliates/me', t.helen);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.coupons[0].code, 'HELEN10');
});

test('affiliate coupons are kept out of the general coupons page', { skip }, async () => {
  const all = await api('GET', '/coupons', t.admin);
  assert.ok(!all.body.data.some((c: any) => c.code === 'HELEN10'));
  const c = await Coupon.findOne({ code: 'HELEN10' });
  assert.equal((await api('PUT', `/coupons/${c!._id}`, t.admin, { discountValue: 50 })).status, 409);
  assert.equal((await api('DELETE', `/coupons/${c!._id}`, t.admin)).status, 409);
});

test('publishers choose which affiliates may promote each resource', { skip }, async () => {
  const dir = await api('GET', '/affiliates/directory', t.pub);
  assert.equal(dir.status, 200);
  assert.deepEqual(Object.keys(dir.body.data.affiliates[0]).sort(), ['_id', 'fullName'], 'publishers only see names');
  assert.equal(dir.body.data.commissionPayer, 'publisher');

  const none = await api('PUT', `/resources/admin/${ids.pubClosed}`, t.pub, { affiliatePromotion: { mode: 'selected', affiliateIds: [ids.pub] } });
  assert.equal(none.status, 400, 'a publisher id is not an affiliate');
  const ok = await api('PUT', `/resources/admin/${ids.pubClosed}`, t.pub, { affiliatePromotion: { mode: 'selected', affiliateIds: [ids.sam] } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));

  const pub = await api('GET', `/resources/${ids.pubClosed}`);
  assert.equal(pub.body.data.affiliatePromotion, undefined, 'the setting is not public');

  const helenProducts = (await api('GET', '/affiliates/me/products', t.helen)).body.data.map((p: any) => p.title).sort();
  assert.deepEqual(helenProducts, ['DGH Guide', 'Pub Open']);
  const samProducts = (await api('GET', '/affiliates/me/products', t.sam)).body.data.map((p: any) => p.title).sort();
  assert.deepEqual(samProducts, ['DGH Guide', 'Pub Closed', 'Pub Open']);
});

test('an affiliate coupon only discounts items that affiliate may promote', { skip }, async () => {
  for (const r of [ids.dgh, ids.pubClosed, ids.pubOpen]) assert.equal((await api('POST', '/cart/items', t.shopper, { resourceId: r })).status, 201);
  const helen = await api('POST', '/cart/coupon', t.shopper, { code: 'helen10' });
  assert.equal(helen.status, 200, JSON.stringify(helen.body));
  assert.equal(helen.body.data.couponDiscount, 14, '10% of DGH $100 + Pub Open $40, not Pub Closed');
  const sam = await api('POST', '/cart/coupon', t.shopper, { code: 'SAM5' });
  assert.equal(sam.body.data.couponDiscount, 19, 'Sam may promote all three: 10% of $190');
});

test('commission plan: percentage or fixed, funded per the publisher agreement', () => {
  const c = { scope: 'affiliate', affiliateId: 'A', commissionType: 'percentage', commissionValue: 20 };
  const items = [
    { resourceId: 1, ownerId: null, netPrice: 90, platformFeeAmount: 18, platformFeeRate: 20 },
    { resourceId: 2, ownerId: 'P', promotion: { mode: 'all' }, netPrice: 36, platformFeeAmount: 7.2, platformFeeRate: 20, payer: 'publisher' as const },
    { resourceId: 3, ownerId: 'P', promotion: { mode: 'none' }, netPrice: 50, platformFeeAmount: 10, platformFeeRate: 20, payer: 'publisher' as const },
  ];
  assert.deepEqual(commissionPlan(c, items), [
    { commission: 18, publisherShare: 0 },        // DGH item: DGH pays
    { commission: 7.2, publisherShare: 7.2 },     // publisher pays all
    { commission: 0, publisherShare: 0 },         // not open to affiliates
  ]);
  const split = commissionPlan(c, [{ ...items[1], payer: 'split' }]);
  assert.deepEqual(split, [{ commission: 7.2, publisherShare: 5.76 }], 'publisher pays 80% (their share of the sale)');
  assert.deepEqual(commissionPlan(c, [{ ...items[1], payer: 'dgh' }]), [{ commission: 7.2, publisherShare: 0 }]);

  const fixed = commissionPlan({ ...c, commissionType: 'fixed', commissionValue: 10 }, items.slice(0, 2));
  assert.equal(+(fixed[0].commission + fixed[1].commission).toFixed(2), 10, 'one fixed amount per order, split by price');
  assert.deepEqual(commissionPlan({ ...c, commissionType: 'fixed', commissionValue: 500 }, [items[0]]), [{ commission: 90, publisherShare: 0 }], 'capped at what was paid');
});

test('a paid order records one commission, and payments follow confirm/dispute rules', { skip }, async () => {
  const helenCoupon = await Coupon.findOne({ code: 'HELEN10' });
  const order = await Order.create({
    userId: ids.shopper, userEmail: 'shopper@test.local', couponId: helenCoupon!._id, couponCode: 'HELEN10',
    items: [
      { resourceId: ids.dgh, ownerId: null, title: 'DGH', priceAtPurchase: 100, discountAtPurchase: 10, affiliateCommission: 18, affiliateCommissionPublisherShare: 0 },
      { resourceId: ids.pubOpen, ownerId: ids.pub, title: 'Pub', priceAtPurchase: 40, discountAtPurchase: 4, affiliateCommission: 7.2, affiliateCommissionPublisherShare: 7.2, publisherNetAmount: 21.6 },
    ],
    grossAmount: 140, discountAmount: 14, finalAmount: 126, paymentStatus: 'PAID',
  } as any);
  await recordAffiliateCommission(order as any);
  await recordAffiliateCommission(order as any); // webhook retries must not double-count
  const rows = await AffiliateCommission.find({ orderId: order._id });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 25.2);
  assert.equal(rows[0].dghShare, 18);
  assert.equal(rows[0].publisherShares[0].amount, 7.2);

  const mine = await api('GET', '/affiliates/me', t.helen);
  assert.equal(mine.body.data.balance.earned, 25.2);
  assert.equal(mine.body.data.commissions[0].customerEmail, undefined, 'affiliates never see who bought');

  // Request payment
  assert.equal((await api('POST', '/affiliates/me/requests', t.helen, { type: 'payment', amount: 30 })).status, 400, 'more than available');
  const reqd = await api('POST', '/affiliates/me/requests', t.helen, { type: 'payment', amount: 20, message: 'Monthly payout' });
  assert.equal(reqd.status, 201);
  assert.equal((await api('POST', '/affiliates/me/requests', t.helen, { type: 'payment', amount: 1 })).status, 409, 'one open payment request');

  // Admin records the bank transfer
  assert.equal((await api('POST', `/affiliates/${ids.helen}/payments`, t.admin, { amount: 26, reference: 'TX1' })).status, 400, 'more than owed');
  assert.equal((await api('POST', `/affiliates/${ids.helen}/payments`, t.admin, { amount: 20 })).status, 400, 'bank transfers need a reference');
  const paid = await api('POST', `/affiliates/${ids.helen}/payments`, t.admin, { amount: 20, method: 'bank_transfer', reference: 'CBE-778', requestId: reqd.body.data._id });
  assert.equal(paid.status, 201, JSON.stringify(paid.body));
  const pid = paid.body.data._id;

  let me = (await api('GET', '/affiliates/me', t.helen)).body.data;
  assert.equal(me.requests.find((r: any) => r._id === reqd.body.data._id).status, 'done');
  assert.deepEqual([me.balance.paid, me.balance.pending, me.balance.owed], [0, 20, 5.2]);

  // Sam can't touch Helen's payment
  assert.equal((await api('POST', `/affiliates/me/payments/${pid}/confirm`, t.sam)).status, 404);

  // Dispute → admin responds → confirm
  assert.equal((await api('POST', `/affiliates/me/payments/${pid}/dispute`, t.helen, {})).status, 400, 'a reason is required');
  assert.equal((await api('POST', `/affiliates/me/payments/${pid}/dispute`, t.helen, { reason: 'Not in my account yet' })).status, 200);
  assert.equal((await api('POST', `/affiliates/payments/${pid}/respond`, t.admin, { note: 'Bank confirms it was sent on Monday; receipt attached by email.' })).status, 200);
  const conf = await api('POST', `/affiliates/me/payments/${pid}/confirm`, t.helen, { note: 'Arrived today' });
  assert.equal(conf.status, 200);
  assert.deepEqual(conf.body.data.events.map((e: any) => e.action), ['recorded', 'disputed', 'responded', 'confirmed']);

  assert.equal((await api('POST', `/affiliates/payments/${pid}/void`, t.admin, { reason: 'oops' })).status, 409, 'confirmed payments stay');
  me = (await api('GET', '/affiliates/me', t.helen)).body.data;
  assert.deepEqual([me.balance.paid, me.balance.pending, me.balance.owed, me.balance.available], [20, 0, 5.2, 5.2]);
});

test('coupon renewal requests and deactivation', { skip }, async () => {
  const helenCoupon = await Coupon.findOne({ code: 'HELEN10' });
  const renew = await api('POST', '/affiliates/me/requests', t.helen, { type: 'renewal', couponId: String(helenCoupon!._id), message: 'Extend 3 months' });
  assert.equal(renew.status, 201);
  assert.equal((await api('POST', '/affiliates/me/requests', t.helen, { type: 'renewal', couponId: String(helenCoupon!._id) })).status, 409);
  const samCoupon = await Coupon.findOne({ code: 'SAM5' });
  assert.equal((await api('POST', '/affiliates/me/requests', t.helen, { type: 'renewal', couponId: String(samCoupon!._id) })).status, 404, 'not her coupon');

  const extended = await api('PUT', `/affiliates/${ids.helen}/coupons/${helenCoupon!._id}`, t.admin, { expiresAt: days(120) });
  assert.equal(extended.status, 200, JSON.stringify(extended.body));
  assert.equal((await api('PATCH', `/affiliates/requests/${renew.body.data._id}`, t.admin, { status: 'done', adminNote: 'Extended to 120 days' })).status, 200);

  assert.equal((await api('PUT', `/affiliates/${ids.sam}`, t.admin, { isActive: false })).status, 200);
  assert.equal((await Coupon.findOne({ code: 'SAM5' }))!.active, false, 'their coupons stop working');
  assert.equal((await api('GET', '/affiliates/me', t.sam)).status, 401, 'deactivated accounts are signed out');
  assert.equal((await api('POST', '/cart/coupon', t.shopper, { code: 'SAM5' })).status, 400);
});
