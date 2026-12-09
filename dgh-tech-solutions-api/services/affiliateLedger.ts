/**
 * Affiliate money rules, shared by checkout, the admin pages and the affiliate dashboard.
 *
 *  earned   = commissions that are not reversed
 *  paid     = payments the affiliate confirmed
 *  pending  = payments recorded but not yet confirmed (awaiting or disputed)
 *  owed     = earned − (paid + pending)      → what DGH still has to send
 *  available= owed − open payment requests   → what the affiliate can still ask for
 *
 * Voided payments count for nothing. Recorded-but-unconfirmed payments already reduce
 * "owed" so the admin can't accidentally pay the same commission twice.
 */
import { Types } from 'mongoose';
import Coupon from '../models/Coupon';
import AdminUser from '../models/AdminUser';
import AffiliateCommission from '../models/AffiliateCommission';
import AffiliatePayment from '../models/AffiliatePayment';
import AffiliateRequest from '../models/AffiliateRequest';
import { isCouponEligible } from './couponPricing';

const round2 = (n: number) => Math.round(n * 100) / 100;

export type CommissionPayer = 'publisher' | 'dgh' | 'split';

export interface PlanItem {
  resourceId: unknown;
  ownerId?: unknown;
  promotion?: { mode?: string; affiliateIds?: unknown[] } | null;
  /** What the customer pays for this item after the coupon discount. */
  netPrice: number;
  /** DGH's platform fee on this item (publisher items). */
  platformFeeAmount: number;
  platformFeeRate: number;
  /** The owner's agreement with DGH; ignored for DGH's own items. */
  payer?: CommissionPayer;
}

/**
 * Per-item affiliate commission, worked out at checkout and saved on the order.
 *  - percentage: that share of what the customer paid for each eligible item
 *  - fixed:      one amount per order, split across eligible items by price, never more
 *                than what was paid for them
 * Who funds it: DGH's own items → DGH. Publisher items follow the publisher's agreement:
 * 'publisher' takes it from their earnings, 'dgh' from DGH's fee, 'split' in proportion
 * to each side's share of the sale. A publisher's part never exceeds what they earn.
 */
export function commissionPlan(coupon: any, items: PlanItem[]): { commission: number; publisherShare: number }[] {
  const out = items.map(() => ({ commission: 0, publisherShare: 0 }));
  if (coupon?.scope !== 'affiliate' || !coupon.commissionType) return out;
  const eligible = items.map(i => i.netPrice > 0 && isCouponEligible(coupon, { resourceId: i.resourceId, price: i.netPrice, ownerId: i.ownerId, promotion: i.promotion }));
  const base = round2(items.reduce((s, i, k) => s + (eligible[k] ? i.netPrice : 0), 0));
  if (base <= 0) return out;
  const value = Math.max(0, Number(coupon.commissionValue) || 0);
  const total = round2(coupon.commissionType === 'percentage' ? base * Math.min(value, 100) / 100 : Math.min(value, base));

  const last = eligible.lastIndexOf(true);
  let allocated = 0;
  items.forEach((item, k) => {
    if (!eligible[k]) return;
    const commission = k === last ? round2(total - allocated) : round2(total * item.netPrice / base);
    allocated = round2(allocated + commission);
    let publisherShare = 0;
    if (item.ownerId) {
      const payer = item.payer ?? 'publisher';
      const want = payer === 'publisher' ? commission
        : payer === 'split' ? commission * (1 - (Number(item.platformFeeRate) || 0) / 100)
        : 0;
      publisherShare = round2(Math.min(want, Math.max(0, item.netPrice - item.platformFeeAmount)));
    }
    out[k] = { commission, publisherShare };
  });
  return out;
}

export interface OrderLike {
  _id: unknown;
  couponId?: unknown;
  userEmail?: string;
  items: { ownerId?: unknown; priceAtPurchase: number; discountAtPurchase: number; affiliateCommission?: number; affiliateCommissionPublisherShare?: number }[];
}

/** No commission when the buyer is the affiliate themselves. */
export async function isSelfPurchase(coupon: any, buyerEmail: string | undefined): Promise<boolean> {
  if (!coupon?.affiliateId || !buyerEmail) return false;
  const affiliate: any = await AdminUser.findById(coupon.affiliateId).select('email');
  return !!affiliate && String(affiliate.email).toLowerCase() === buyerEmail.toLowerCase();
}

/**
 * Called when an order becomes PAID: turns the commission saved on the order items into
 * one ledger entry. Safe to call more than once (one entry per order) and never throws,
 * so a ledger problem can't break a customer's checkout.
 */
export async function recordAffiliateCommission(order: OrderLike): Promise<void> {
  try {
    if (!order.couponId) return;
    const items = order.items.filter(i => (i.affiliateCommission ?? 0) > 0);
    if (!items.length) return;
    const coupon: any = await Coupon.findById(order.couponId);
    if (!coupon || coupon.scope !== 'affiliate' || !coupon.affiliateId) return;

    const amount = round2(items.reduce((s, i) => s + (i.affiliateCommission ?? 0), 0));
    const saleAmount = round2(items.reduce((s, i) => s + Math.max(0, i.priceAtPurchase - i.discountAtPurchase), 0));
    const shares = new Map<string, number>();
    for (const i of items) {
      const part = i.affiliateCommissionPublisherShare ?? 0;
      if (i.ownerId && part > 0) shares.set(String(i.ownerId), round2((shares.get(String(i.ownerId)) ?? 0) + part));
    }
    const publisherTotal = round2([...shares.values()].reduce((s, v) => s + v, 0));

    await AffiliateCommission.updateOne(
      { orderId: order._id },
      { $setOnInsert: {
        affiliateId: coupon.affiliateId, couponId: coupon._id, couponCode: coupon.code,
        orderId: order._id, customerEmail: order.userEmail ?? '',
        saleAmount, commissionType: coupon.commissionType, commissionValue: coupon.commissionValue, amount,
        dghShare: round2(amount - publisherTotal),
        publisherShares: [...shares].map(([publisherId, value]) => ({ publisherId, amount: value })),
      } },
      { upsert: true },
    );
  } catch (err) {
    console.error('Affiliate commission could not be recorded for order', String(order._id), err);
  }
}

export interface AffiliateBalance {
  earned: number;
  paid: number;
  pending: number;
  owed: number;
  requested: number;
  available: number;
  salesCount: number;
}

export async function affiliateBalance(affiliateId: Types.ObjectId | string): Promise<AffiliateBalance> {
  const id = new Types.ObjectId(String(affiliateId));
  const [earnedAgg, paymentAgg, requestAgg] = await Promise.all([
    AffiliateCommission.aggregate([
      { $match: { affiliateId: id, status: 'earned' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    AffiliatePayment.aggregate([
      { $match: { affiliateId: id, status: { $ne: 'voided' } } },
      { $group: { _id: '$status', total: { $sum: '$amount' } } },
    ]),
    AffiliateRequest.aggregate([
      { $match: { affiliateId: id, type: 'payment', status: 'open' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);
  const byStatus = Object.fromEntries(paymentAgg.map((p: any) => [p._id, p.total]));
  const earned = round2(earnedAgg[0]?.total ?? 0);
  const paid = round2(byStatus['confirmed'] ?? 0);
  const pending = round2((byStatus['awaiting_confirmation'] ?? 0) + (byStatus['disputed'] ?? 0));
  const owed = round2(Math.max(0, earned - paid - pending));
  const requested = round2(requestAgg[0]?.total ?? 0);
  return {
    earned, paid, pending, owed, requested,
    available: round2(Math.max(0, owed - requested)),
    salesCount: earnedAgg[0]?.count ?? 0,
  };
}

/** Coupon state for display: scheduled, active, expired or off. */
export function couponState(coupon: any, now = new Date()): 'scheduled' | 'active' | 'expired' | 'off' {
  if (!coupon.active) return 'off';
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) return 'expired';
  if (coupon.startsAt && new Date(coupon.startsAt) > now) return 'scheduled';
  return 'active';
}
