import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import AdminUser from '../models/AdminUser';
import Coupon from '../models/Coupon';
import AffiliateCommission from '../models/AffiliateCommission';
import AffiliatePayment from '../models/AffiliatePayment';
import AffiliateRequest from '../models/AffiliateRequest';
import { affiliateBalance, couponState } from '../services/affiliateLedger';
import { audit } from '../services/auditLog';
import Resource from '../models/Resource';
import { resourcePrice } from '../services/couponPricing';
import { displayImageUrl } from '../services/storage';

const round2 = (n: number) => Math.round(n * 100) / 100;
const bad = (res: Response, message: string, status = 400) => { res.status(status).json({ success: false, message }); };
const isId = (v: unknown) => typeof v === 'string' && mongoose.isValidObjectId(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const PROFILE_FIELDS = '-password';
const METHODS = ['bank_transfer', 'mobile_money', 'cash', 'other'];

function safeUser(u: any) {
  const o = u.toObject ? u.toObject() : { ...u };
  delete o.password;
  return o;
}

function couponView(c: any, forAdmin: boolean) {
  const o = c.toObject ? c.toObject() : c;
  const view: any = {
    _id: o._id, code: o.code, discountType: o.discountType, discountValue: o.discountValue,
    commissionType: o.commissionType, commissionValue: o.commissionValue,
    startsAt: o.startsAt, expiresAt: o.expiresAt, maxRedemptions: o.maxRedemptions,
    redemptionCount: o.redemptionCount, active: o.active, state: couponState(o),
    createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
  if (forAdmin) view.oneTimePerUser = o.oneTimePerUser;
  return view;
}

/** Validates coupon fields. `existing` is set for updates (fields not sent keep their value). */
async function couponInput(body: any, existing: any | null): Promise<{ error?: string; data?: any }> {
  const out: any = {};
  const pick = (k: string) => (body[k] !== undefined ? body[k] : existing?.[k]);

  const code = String(pick('code') ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { error: 'Code must be 3–30 letters, numbers, dashes or underscores.' };
  out.code = code;

  const discountType = pick('discountType');
  if (!['percentage', 'fixed'].includes(discountType)) return { error: 'Choose a discount type.' };
  const discountValue = Number(pick('discountValue'));
  if (!(discountValue > 0)) return { error: 'Customer discount must be more than 0.' };
  if (discountType === 'percentage' && discountValue > 100) return { error: 'A percentage discount cannot exceed 100.' };
  Object.assign(out, { discountType, discountValue });

  const commissionType = pick('commissionType');
  if (!['percentage', 'fixed'].includes(commissionType)) return { error: 'Choose a commission type.' };
  const commissionValue = Number(pick('commissionValue'));
  if (!(commissionValue > 0)) return { error: 'Commission must be more than 0.' };
  if (commissionType === 'percentage' && commissionValue > 100) return { error: 'A percentage commission cannot exceed 100.' };
  Object.assign(out, { commissionType, commissionValue });

  const startsAt = pick('startsAt') ? new Date(pick('startsAt')) : new Date();
  const expiresAt = pick('expiresAt') ? new Date(pick('expiresAt')) : null;
  if (isNaN(startsAt.getTime())) return { error: 'Start date is not valid.' };
  if (!expiresAt || isNaN(expiresAt.getTime())) return { error: 'Set an end date: affiliate coupons expire.' };
  if (expiresAt <= startsAt) return { error: 'The end date must be after the start date.' };
  Object.assign(out, { startsAt, expiresAt });

  const max = pick('maxRedemptions');
  if (max === null || max === '' || max === undefined) out.maxRedemptions = null;
  else {
    const n = Number(max);
    if (!Number.isInteger(n) || n < 1) return { error: 'Usage limit must be a whole number of at least 1, or empty for no limit.' };
    out.maxRedemptions = n;
  }
  if (typeof body.active === 'boolean') out.active = body.active;
  if (typeof body.oneTimePerUser === 'boolean') out.oneTimePerUser = body.oneTimePerUser;

  const clash = await Coupon.findOne({ code, ...(existing ? { _id: { $ne: existing._id } } : {}) }).select('_id');
  if (clash) return { error: `The code ${code} is already used by another coupon.` };
  return { data: out };
}

async function loadAffiliate(id: string) {
  if (!isId(id)) return null;
  return AdminUser.findOne({ _id: id, role: 'affiliate' }).select(PROFILE_FIELDS);
}

/** Everything about one affiliate. Admin views include customer emails on commissions. */
async function affiliateBundle(affiliateId: any, forAdmin: boolean) {
  const [coupons, balance, commissions, payments, requests] = await Promise.all([
    Coupon.find({ affiliateId, scope: 'affiliate' }).sort({ createdAt: -1 }),
    affiliateBalance(affiliateId),
    AffiliateCommission.find({ affiliateId }).sort({ createdAt: -1 }).limit(500)
      .select(forAdmin ? '-__v' : '-__v -customerEmail -orderId'),
    AffiliatePayment.find({ affiliateId }).sort({ paidAt: -1, createdAt: -1 }),
    AffiliateRequest.find({ affiliateId }).sort({ createdAt: -1 }).limit(200),
  ]);
  return { coupons: coupons.map(c => couponView(c, forAdmin)), balance, commissions, payments, requests };
}

const eventBy = (req: Request, role: 'admin' | 'affiliate') => ({
  at: new Date(), byId: req.admin!._id, byRole: role, byName: req.admin!.fullName ?? '',
});

// ════════════════════════════ Admin ════════════════════════════

// GET /api/affiliates
export const listAffiliates = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const affiliates: any[] = await AdminUser.find({ role: 'affiliate' }).select(PROFILE_FIELDS).sort({ createdAt: -1 });
    const ids = affiliates.map(a => a._id);
    const [coupons, openRequests] = await Promise.all([
      Coupon.find({ affiliateId: { $in: ids }, scope: 'affiliate' }).sort({ expiresAt: -1 }),
      AffiliateRequest.aggregate([
        { $match: { affiliateId: { $in: ids }, status: 'open' } },
        { $group: { _id: '$affiliateId', count: { $sum: 1 } } },
      ]),
    ]);
    const balances = await Promise.all(ids.map(id => affiliateBalance(id)));
    const reqCount = Object.fromEntries(openRequests.map((r: any) => [String(r._id), r.count]));
    const data = affiliates.map((a, k) => {
      const own = coupons.filter(c => String(c.affiliateId) === String(a._id));
      const main = own.find(c => couponState(c) === 'active') ?? own[0] ?? null;
      return {
        ...safeUser(a),
        coupon: main ? couponView(main, true) : null,
        couponCount: own.length,
        balance: balances[k],
        openRequests: reqCount[String(a._id)] ?? 0,
      };
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

// POST /api/affiliates   { username, email, password, fullName, phone?, payoutDetails?, bio?, coupon? }
export const createAffiliate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { username, email, password, fullName } = req.body ?? {};
    if (!username || !email || !password || !fullName) return bad(res, 'Full name, username, email and password are required.');
    if (typeof password !== 'string' || password.length < 8) return bad(res, 'Password must be at least 8 characters.');

    let couponData: any = null;
    if (req.body.coupon) {
      const r = await couponInput(req.body.coupon, null);
      if (r.error) return bad(res, r.error);
      couponData = r.data;
    }

    const affiliate: any = await AdminUser.create({
      username, email, password, fullName,
      phone: str(req.body.phone, 40), payoutDetails: str(req.body.payoutDetails, 300), bio: str(req.body.bio, 1000),
      role: 'affiliate',
    });
    if (couponData) {
      await Coupon.create({ ...couponData, scope: 'affiliate', affiliateId: affiliate._id, createdBy: req.admin!._id });
    }
    audit(req, 'affiliate.create', String(affiliate._id), { coupon: couponData?.code ?? null });
    res.status(201).json({ success: true, data: safeUser(affiliate) });
  } catch (err: any) {
    if (err.code === 11000) return bad(res, 'That username or email is already in use.', 409);
    next(err);
  }
};

// GET /api/affiliates/:id
export const getAffiliate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const affiliate = await loadAffiliate(req.params.id);
    if (!affiliate) return bad(res, 'Affiliate not found.', 404);
    res.json({ success: true, data: { affiliate, ...(await affiliateBundle(affiliate._id, true)) } });
  } catch (err) { next(err); }
};

// PUT /api/affiliates/:id   { fullName?, phone?, payoutDetails?, bio?, isActive?, password? }
export const updateAffiliate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const affiliate: any = await AdminUser.findOne({ _id: isId(req.params.id) ? req.params.id : null, role: 'affiliate' });
    if (!affiliate) return bad(res, 'Affiliate not found.', 404);
    const b = req.body ?? {};
    if (b.password !== undefined && b.password !== '' && (typeof b.password !== 'string' || b.password.length < 8)) {
      return bad(res, 'Password must be at least 8 characters.');
    }
    if (typeof b.fullName === 'string') {
      if (!b.fullName.trim()) return bad(res, 'Full name is required.');
      affiliate.fullName = b.fullName.trim();
    }
    if (typeof b.phone === 'string') affiliate.phone = str(b.phone, 40);
    if (typeof b.payoutDetails === 'string') affiliate.payoutDetails = str(b.payoutDetails, 300);
    if (typeof b.bio === 'string') affiliate.bio = str(b.bio, 1000);
    if (typeof b.isActive === 'boolean') affiliate.isActive = b.isActive;
    if (b.password) affiliate.password = b.password;
    await affiliate.save();

    // A deactivated affiliate's coupons stop working; reactivating does not turn them back on.
    if (b.isActive === false) await Coupon.updateMany({ affiliateId: affiliate._id, scope: 'affiliate' }, { active: false });

    audit(req, 'affiliate.update', String(affiliate._id), { isActive: affiliate.isActive, passwordChanged: !!b.password });
    res.json({ success: true, data: safeUser(affiliate) });
  } catch (err) { next(err); }
};

// POST /api/affiliates/:id/coupons
export const createAffiliateCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const affiliate = await loadAffiliate(req.params.id);
    if (!affiliate) return bad(res, 'Affiliate not found.', 404);
    const r = await couponInput(req.body ?? {}, null);
    if (r.error) return bad(res, r.error);
    const coupon = await Coupon.create({ ...r.data, scope: 'affiliate', affiliateId: affiliate._id, createdBy: req.admin!._id });
    audit(req, 'affiliate.coupon.create', String(coupon._id), { affiliate: String(affiliate._id), code: coupon.code });
    res.status(201).json({ success: true, data: couponView(coupon, true) });
  } catch (err: any) {
    if (err.code === 11000) return bad(res, 'That coupon code is already in use.', 409);
    next(err);
  }
};

// PUT /api/affiliates/:id/coupons/:couponId
export const updateAffiliateCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!isId(req.params.couponId) || !isId(req.params.id)) return bad(res, 'Coupon not found.', 404);
    const coupon: any = await Coupon.findOne({ _id: req.params.couponId, affiliateId: req.params.id, scope: 'affiliate' });
    if (!coupon) return bad(res, 'Coupon not found.', 404);
    const r = await couponInput(req.body ?? {}, coupon);
    if (r.error) return bad(res, r.error);
    Object.assign(coupon, r.data);
    await coupon.save();
    audit(req, 'affiliate.coupon.update', String(coupon._id), { fields: Object.keys(req.body ?? {}) });
    res.json({ success: true, data: couponView(coupon, true) });
  } catch (err: any) {
    if (err.code === 11000) return bad(res, 'That coupon code is already in use.', 409);
    next(err);
  }
};

// PATCH /api/affiliates/commissions/:commissionId/reverse   { reason }
export const reverseCommission = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const reason = str(req.body?.reason, 500);
    if (!reason) return bad(res, 'Give a reason for reversing this commission.');
    if (!isId(req.params.commissionId)) return bad(res, 'Commission not found.', 404);
    const c: any = await AffiliateCommission.findById(req.params.commissionId);
    if (!c) return bad(res, 'Commission not found.', 404);
    if (c.status === 'reversed') return bad(res, 'This commission is already reversed.', 409);
    c.status = 'reversed';
    c.reversedAt = new Date();
    c.reversedReason = reason;
    await c.save();
    audit(req, 'affiliate.commission.reverse', String(c._id), { amount: c.amount });
    res.json({ success: true, data: c });
  } catch (err) { next(err); }
};

// POST /api/affiliates/:id/payments   { amount, method, reference, paidAt, note?, requestId? }
export const recordPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const affiliate = await loadAffiliate(req.params.id);
    if (!affiliate) return bad(res, 'Affiliate not found.', 404);
    const b = req.body ?? {};
    const amount = round2(Number(b.amount));
    if (!(amount > 0)) return bad(res, 'Enter the amount you paid.');
    const balance = await affiliateBalance(affiliate._id);
    if (amount > balance.owed) return bad(res, `That is more than the $${balance.owed.toFixed(2)} this affiliate is owed.`);
    const method = METHODS.includes(b.method) ? b.method : 'bank_transfer';
    const reference = str(b.reference, 120);
    if (method === 'bank_transfer' && !reference) return bad(res, 'Add the bank transfer reference so the affiliate can match it.');
    const paidAt = b.paidAt ? new Date(b.paidAt) : new Date();
    if (isNaN(paidAt.getTime()) || paidAt.getTime() > Date.now() + 86_400_000) return bad(res, 'Payment date is not valid.');

    let request: any = null;
    if (b.requestId) {
      if (!isId(b.requestId)) return bad(res, 'Request not found.', 404);
      request = await AffiliateRequest.findOne({ _id: b.requestId, affiliateId: affiliate._id, type: 'payment', status: 'open' });
      if (!request) return bad(res, 'That payment request is not open.', 409);
    }

    const note = str(b.note, 1000);
    const payment = await AffiliatePayment.create({
      affiliateId: affiliate._id, amount, method, reference, paidAt, note,
      requestId: request?._id ?? null,
      events: [{ ...eventBy(req, 'admin'), action: 'recorded', note }],
    });
    if (request) {
      request.status = 'done';
      request.resolvedAt = new Date();
      request.paymentId = payment._id;
      request.adminNote = request.adminNote || `Paid $${amount.toFixed(2)}${reference ? ` (ref ${reference})` : ''}.`;
      await request.save();
    }
    audit(req, 'affiliate.payment.record', String(payment._id), { affiliate: String(affiliate._id), amount });
    res.status(201).json({ success: true, data: payment });
  } catch (err) { next(err); }
};

// POST /api/affiliates/payments/:paymentId/void   { reason }
export const voidPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const reason = str(req.body?.reason, 1000);
    if (!reason) return bad(res, 'Give a reason for voiding this payment.');
    if (!isId(req.params.paymentId)) return bad(res, 'Payment not found.', 404);
    const p: any = await AffiliatePayment.findById(req.params.paymentId);
    if (!p) return bad(res, 'Payment not found.', 404);
    if (p.status === 'confirmed') return bad(res, 'The affiliate confirmed this payment, so it cannot be voided.', 409);
    if (p.status === 'voided') return bad(res, 'This payment is already voided.', 409);
    p.status = 'voided';
    p.events.push({ ...eventBy(req, 'admin'), action: 'voided', note: reason });
    await p.save();
    audit(req, 'affiliate.payment.void', String(p._id), { amount: p.amount });
    res.json({ success: true, data: p });
  } catch (err) { next(err); }
};

// POST /api/affiliates/payments/:paymentId/respond   { note }  — answer a dispute
export const respondToDispute = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const note = str(req.body?.note, 1000);
    if (!note) return bad(res, 'Write a response for the affiliate.');
    if (!isId(req.params.paymentId)) return bad(res, 'Payment not found.', 404);
    const p: any = await AffiliatePayment.findById(req.params.paymentId);
    if (!p) return bad(res, 'Payment not found.', 404);
    if (p.status !== 'disputed') return bad(res, 'Only a disputed payment can be answered.', 409);
    p.status = 'awaiting_confirmation';
    p.events.push({ ...eventBy(req, 'admin'), action: 'responded', note });
    await p.save();
    res.json({ success: true, data: p });
  } catch (err) { next(err); }
};

// PATCH /api/affiliates/requests/:requestId   { status: 'done' | 'declined', adminNote? }
export const resolveRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const status = req.body?.status;
    if (!['done', 'declined'].includes(status)) return bad(res, 'Status must be done or declined.');
    if (!isId(req.params.requestId)) return bad(res, 'Request not found.', 404);
    const r: any = await AffiliateRequest.findById(req.params.requestId);
    if (!r) return bad(res, 'Request not found.', 404);
    if (r.status !== 'open') return bad(res, 'This request is already closed.', 409);
    if (r.type === 'payment' && status === 'done') return bad(res, 'Record the payment to complete a payment request.', 409);
    r.status = status;
    r.adminNote = str(req.body?.adminNote, 1000);
    r.resolvedAt = new Date();
    await r.save();
    audit(req, 'affiliate.request.resolve', String(r._id), { status });
    res.json({ success: true, data: r });
  } catch (err) { next(err); }
};

// ════════════════════════════ Affiliate (own data only) ════════════════════════════

// GET /api/affiliates/me
export const getMyAffiliate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const me = await AdminUser.findById(req.admin!._id).select(PROFILE_FIELDS);
    res.json({ success: true, data: { affiliate: me, ...(await affiliateBundle(req.admin!._id, false)) } });
  } catch (err) { next(err); }
};

// POST /api/affiliates/me/requests   { type, message?, couponId?, amount? }
export const createMyRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const me = req.admin!._id;
    const { type } = req.body ?? {};
    const message = str(req.body?.message, 1000);
    if (!['renewal', 'coupon_change', 'payment'].includes(type)) return bad(res, 'Unknown request type.');

    if (type === 'payment') {
      const amount = round2(Number(req.body?.amount));
      const balance = await affiliateBalance(me);
      if (await AffiliateRequest.exists({ affiliateId: me, type: 'payment', status: 'open' })) {
        return bad(res, 'You already have an open payment request.', 409);
      }
      if (!(amount > 0)) return bad(res, 'Enter the amount you want to be paid.');
      if (amount > balance.available) return bad(res, `You can request up to $${balance.available.toFixed(2)}.`);
      const r = await AffiliateRequest.create({ affiliateId: me, type, amount, message });
      res.status(201).json({ success: true, data: r }); return;
    }

    if (!isId(req.body?.couponId)) return bad(res, 'Choose the coupon this request is about.');
    const coupon = await Coupon.findOne({ _id: req.body.couponId, affiliateId: me, scope: 'affiliate' }).select('_id');
    if (!coupon) return bad(res, 'Coupon not found.', 404);
    if (type === 'coupon_change' && !message) return bad(res, 'Describe the change you would like.');
    if (await AffiliateRequest.exists({ affiliateId: me, type, couponId: coupon._id, status: 'open' })) {
      return bad(res, 'You already have an open request like this for that coupon.', 409);
    }
    const r = await AffiliateRequest.create({ affiliateId: me, type, couponId: coupon._id, message });
    res.status(201).json({ success: true, data: r });
  } catch (err) { next(err); }
};

async function myPayment(req: Request, res: Response) {
  if (!isId(req.params.paymentId)) { bad(res, 'Payment not found.', 404); return null; }
  const p: any = await AffiliatePayment.findOne({ _id: req.params.paymentId, affiliateId: req.admin!._id });
  if (!p) { bad(res, 'Payment not found.', 404); return null; }
  return p;
}

// POST /api/affiliates/me/payments/:paymentId/confirm   { note? }
export const confirmMyPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await myPayment(req, res);
    if (!p) return;
    if (!['awaiting_confirmation', 'disputed'].includes(p.status)) return bad(res, 'This payment cannot be confirmed.', 409);
    p.status = 'confirmed';
    p.confirmedAt = new Date();
    p.events.push({ ...eventBy(req, 'affiliate'), action: 'confirmed', note: str(req.body?.note, 1000) });
    await p.save();
    res.json({ success: true, data: p });
  } catch (err) { next(err); }
};

// POST /api/affiliates/me/payments/:paymentId/dispute   { reason }
export const disputeMyPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const reason = str(req.body?.reason, 1000);
    if (!reason) return bad(res, 'Explain what is wrong with this payment.');
    const p = await myPayment(req, res);
    if (!p) return;
    if (p.status !== 'awaiting_confirmation') return bad(res, 'Only a payment waiting for your confirmation can be disputed.', 409);
    p.status = 'disputed';
    p.events.push({ ...eventBy(req, 'affiliate'), action: 'disputed', note: reason });
    await p.save();
    res.json({ success: true, data: p });
  } catch (err) { next(err); }
};

// GET /api/affiliates/me/products — what this affiliate may promote right now
export const getMyProducts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const me = req.admin!._id;
    const resources: any[] = await Resource.find({
      isPublished: true,
      $or: [
        { ownerId: null },
        { 'affiliatePromotion.mode': 'all' },
        { 'affiliatePromotion.mode': 'selected', 'affiliatePromotion.affiliateIds': me },
      ],
    }).select('title type category isPaid price pricing thumbnailUrl ownerId').sort({ displayOrder: 1, createdAt: -1 }).lean();
    const ownerIds = [...new Set(resources.filter(r => r.ownerId).map(r => String(r.ownerId)))];
    const owners = new Map((await AdminUser.find({ _id: { $in: ownerIds } }).select('publisherName fullName').lean())
      .map((o: any) => [String(o._id), o.publisherName || o.fullName]));
    const data = resources.map(r => ({
      _id: r._id, title: r.title, type: r.type, category: r.category,
      price: r.isPaid ? resourcePrice(r) : 0,
      thumbnailUrl: displayImageUrl(r.thumbnailUrl),
      by: r.ownerId ? owners.get(String(r.ownerId)) ?? 'Publisher' : 'DGH Tech Solutions',
      path: `/resources/${r._id}`,
    }));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

// GET /api/affiliates/directory — names only, for publishers choosing who may promote their items
export const getDirectory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const affiliates = await AdminUser.find({ role: 'affiliate', isActive: true }).select('fullName').sort({ fullName: 1 }).lean();
    const self: any = req.admin!.role === 'publisher'
      ? await AdminUser.findById(req.admin!._id).select('affiliateCommissionPayer').lean()
      : null;
    res.json({
      success: true,
      data: {
        affiliates: affiliates.map((a: any) => ({ _id: a._id, fullName: a.fullName })),
        commissionPayer: self?.affiliateCommissionPayer ?? null,
      },
    });
  } catch (err) { next(err); }
};
