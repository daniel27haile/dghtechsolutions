import { Request, Response, NextFunction } from 'express';
import Coupon from '../models/Coupon';
import mongoose from 'mongoose';
import Resource from '../models/Resource';
import { isAdmin } from '../middleware/auth';
import { audit } from '../services/auditLog';

const num = (v: unknown): number | null => (v === null || v === '' || v === undefined ? null : Number(v));

/**
 * Validates and normalizes the editable coupon fields (create and update).
 * `null` clears an optional limit (no redemption cap / no expiry).
 * Publishers may only target their own resources: a list of their resources
 * makes a course-scoped coupon, an empty list applies to all their resources.
 */
async function resolveCouponFields(req: Request, body: any, existing: any): Promise<Record<string, unknown> | { error: string }> {
  const out: Record<string, unknown> = {};
  const discountType = body.discountType ?? existing?.discountType;
  if (!['percentage', 'fixed'].includes(discountType)) return { error: 'Choose a percentage or fixed discount.' };
  const discountValue = body.discountValue !== undefined ? num(body.discountValue) : existing?.discountValue;
  if (discountValue === null || !Number.isFinite(discountValue)) return { error: 'Discount value is required.' };
  if (discountType === 'percentage' && (discountValue < 1 || discountValue > 100)) return { error: 'Percentage discount must be between 1 and 100.' };
  if (discountType === 'fixed' && discountValue <= 0) return { error: 'Fixed discount must be positive.' };
  out.discountType = discountType;
  out.discountValue = discountValue;

  if (body.maxRedemptions !== undefined) {
    const m = num(body.maxRedemptions);
    if (m !== null && (!Number.isInteger(m) || m < 1)) return { error: 'Max redemptions must be a whole number of at least 1.' };
    out.maxRedemptions = m;
  }
  if (body.minimumCartAmount !== undefined) {
    const m = num(body.minimumCartAmount) ?? 0;
    if (!Number.isFinite(m) || m < 0) return { error: 'Minimum cart amount must be 0 or more.' };
    out.minimumCartAmount = m;
  }
  if (body.expiresAt !== undefined) {
    if (body.expiresAt === null || body.expiresAt === '') out.expiresAt = null;
    else {
      const d = new Date(body.expiresAt);
      if (isNaN(d.getTime())) return { error: 'Expiry date is invalid.' };
      out.expiresAt = d;
    }
  }

  const ids: string[] | undefined = Array.isArray(body.courseIds) ? body.courseIds.map(String) : undefined;
  if (ids && ids.some(id => !mongoose.isValidObjectId(id))) return { error: 'Invalid resource selection.' };

  if (isAdmin(req.admin)) {
    const scope = body.scope ?? existing?.scope ?? 'global';
    if (!['global', 'course', 'publisher'].includes(scope)) return { error: 'Invalid coupon scope.' };
    const courseIds = ids ?? (existing?.courseIds ?? []).map(String);
    if (scope === 'course' && !courseIds.length) return { error: 'Select at least one resource for a resource-specific coupon.' };
    out.scope = scope;
    out.courseIds = scope === 'course' ? courseIds : [];
  } else {
    const courseIds = ids ?? (existing?.courseIds ?? []).map(String);
    if (courseIds.length) {
      const owned = await Resource.countDocuments({ _id: { $in: courseIds }, ownerId: req.admin!._id });
      if (owned !== new Set(courseIds).size) return { error: 'You can only create coupons for your own resources.' };
    }
    out.scope = courseIds.length ? 'course' : 'publisher';
    out.courseIds = courseIds;
    out.publisherId = req.admin!._id;
  }
  return out;
}

// ── GET /api/coupons — admin: all; publisher: own ────────────────────────────
export const getCoupons = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Affiliate coupons are managed under Affiliates (they carry commission history).
    const filter = isAdmin(req.admin) ? { scope: { $ne: 'affiliate' as const } } : { publisherId: req.admin!._id };
    const coupons = await Coupon.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: coupons.length, data: coupons });
  } catch (err) { next(err); }
};

// ── POST /api/coupons ─────────────────────────────────────────────────────────
export const createCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { code, oneTimePerUser, active } = req.body;
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{3,50}$/.test(code.trim())) {
      res.status(400).json({ success: false, message: 'Code must be 3–50 letters, numbers, dashes or underscores.' }); return;
    }
    const fields = await resolveCouponFields(req, req.body, null);
    if ('error' in fields) { res.status(400).json({ success: false, message: fields.error }); return; }

    const coupon = await Coupon.create({
      code:              code.trim().toUpperCase(),
      ...fields,
      oneTimePerUser:    !!oneTimePerUser,
      active:            active ?? true,
      createdBy:         req.admin!._id,
    });

    audit(req, 'coupon.create', String(coupon._id), { code: coupon.code });
    res.status(201).json({ success: true, data: coupon });
  } catch (err: any) {
    if (err.code === 11000) {
      res.status(409).json({ success: false, message: 'A coupon with this code already exists.' }); return;
    }
    next(err);
  }
};

// ── PUT /api/coupons/:id ──────────────────────────────────────────────────────
export const updateCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const coupon: any = await Coupon.findById(req.params.id);
    if (!coupon) { res.status(404).json({ success: false, message: 'Coupon not found.' }); return; }
    if (coupon.scope === 'affiliate') {
      res.status(409).json({ success: false, message: 'This is an affiliate coupon. Manage it under Affiliates.' }); return;
    }

    if (!isAdmin(req.admin) && coupon.publisherId?.toString() !== req.admin!._id.toString()) {
      res.status(403).json({ success: false, message: 'Not authorized.' }); return;
    }

    const fields = await resolveCouponFields(req, req.body, coupon);
    if ('error' in fields) { res.status(400).json({ success: false, message: fields.error }); return; }
    coupon.set(fields);
    if (req.body.oneTimePerUser !== undefined) coupon.oneTimePerUser = !!req.body.oneTimePerUser;
    if (req.body.active !== undefined) coupon.active = !!req.body.active;
    await coupon.save();
    audit(req, 'coupon.update', String(coupon._id), { code: coupon.code });
    res.json({ success: true, data: coupon });
  } catch (err) { next(err); }
};

// ── DELETE /api/coupons/:id ───────────────────────────────────────────────────
export const deleteCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const coupon: any = await Coupon.findById(req.params.id);
    if (!coupon) { res.status(404).json({ success: false, message: 'Coupon not found.' }); return; }
    if (coupon.scope === 'affiliate') {
      res.status(409).json({ success: false, message: 'This is an affiliate coupon. Manage it under Affiliates.' }); return;
    }

    if (!isAdmin(req.admin) && coupon.publisherId?.toString() !== req.admin!._id.toString()) {
      res.status(403).json({ success: false, message: 'Not authorized.' }); return;
    }

    await coupon.deleteOne();
    audit(req, 'coupon.delete', String(coupon._id), { code: coupon.code });
    res.json({ success: true, message: 'Coupon deleted.' });
  } catch (err) { next(err); }
};
