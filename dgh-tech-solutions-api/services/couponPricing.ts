/**
 * Coupon pricing shared by the cart preview and checkout, so both always agree.
 *
 * A scoped coupon only discounts the items it applies to:
 *  - global:    every item
 *  - course:    items listed in coupon.courseIds
 *  - publisher: items owned by coupon.publisherId
 * The discount is allocated to eligible items in proportion to their price, so a
 * publisher's coupon never reduces another publisher's earnings.
 */
export interface PricedItem {
  resourceId: unknown;
  price: number;
  ownerId?: unknown;
}

/**
 * Selling price of a paid study resource. `pricing.salePrice` is the managed price but
 * defaults to 0 on records created without a pricing block, so a 0 there must never make
 * a paid resource free — fall back to the legacy `price` field.
 */
export function resourcePrice(r: any): number {
  const sale = Number(r?.pricing?.salePrice);
  return sale > 0 ? sale : Math.max(0, Number(r?.price) || 0);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function isCouponEligible(coupon: any, item: PricedItem): boolean {
  if (coupon.scope === 'course') return (coupon.courseIds ?? []).some((id: unknown) => String(id) === String(item.resourceId));
  if (coupon.scope === 'publisher') return !!item.ownerId && String(item.ownerId) === String(coupon.publisherId);
  return true;
}

/** Whether the coupon can still be redeemed by this user right now (not scope/minimum). */
export function couponUnavailableReason(coupon: any, userId: unknown, now = new Date()): string | null {
  if (!coupon?.active) return 'Invalid coupon code.';
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) return 'This coupon has expired.';
  if (coupon.maxRedemptions != null && coupon.redemptionCount >= coupon.maxRedemptions) return 'This coupon has reached its redemption limit.';
  if (coupon.oneTimePerUser && (coupon.usedByUserIds ?? []).some((id: unknown) => String(id) === String(userId))) {
    return 'You have already used this coupon.';
  }
  return null;
}

export function allocateCouponDiscount(coupon: any, items: PricedItem[]): { total: number; perItem: number[]; eligibleSubtotal: number } {
  const eligible = items.map(i => isCouponEligible(coupon, i) && i.price > 0);
  const eligibleSubtotal = round2(items.reduce((s, i, k) => s + (eligible[k] ? i.price : 0), 0));
  const perItem = items.map(() => 0);
  if (eligibleSubtotal <= 0) return { total: 0, perItem, eligibleSubtotal };

  const raw = coupon.discountType === 'percentage'
    ? eligibleSubtotal * (Number(coupon.discountValue) / 100)
    : Number(coupon.discountValue);
  const total = round2(Math.min(Math.max(0, raw), eligibleSubtotal));

  // Proportional split; the last eligible item absorbs rounding so the parts sum to the total.
  const last = eligible.lastIndexOf(true);
  let allocated = 0;
  items.forEach((item, k) => {
    if (!eligible[k]) return;
    const share = k === last ? round2(total - allocated) : round2(total * (item.price / eligibleSubtotal));
    perItem[k] = Math.min(share, item.price);
    allocated = round2(allocated + perItem[k]);
  });
  return { total, perItem, eligibleSubtotal };
}
