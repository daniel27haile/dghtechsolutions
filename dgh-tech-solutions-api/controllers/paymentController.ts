import StripeLib from 'stripe';
import { Request, Response, NextFunction } from 'express';
import Resource from '../models/Resource';
import PurchaseAccess from '../models/PurchaseAccess';
import User from '../models/User';
import Cart from '../models/Cart';
import Order from '../models/Order';
import Coupon from '../models/Coupon';
import SiteSettings from '../models/SiteSettings';
import Enrollment from '../models/Enrollment';
import Course from '../models/Course';
import { activateEnrollment } from './courseController';
import { hasCourseLinkedAccess } from '../services/courseAccess';
import { allocateCouponDiscount, couponUnavailableReason, resourcePrice } from '../services/couponPricing';
import { absoluteImageUrl } from '../services/storage';
import AdminUser from '../models/AdminUser';
import { commissionPlan, isSelfPurchase, recordAffiliateCommission } from '../services/affiliateLedger';

// Lazy-init so the module loads without STRIPE_SECRET_KEY set in development
let _stripe: StripeLib;
function getStripe(): StripeLib {
  if (!_stripe) _stripe = new (StripeLib as any)(process.env.STRIPE_SECRET_KEY) as StripeLib;
  return _stripe;
}

// ── Helper: get platform fee rate from settings ──────────────────────────────
async function getPlatformFeeRate(): Promise<number> {
  try {
    const s: any = await SiteSettings.findOne({}).select('platformFeePercent');
    return s?.platformFeePercent ?? 20;
  } catch {
    return 20;
  }
}

// ── Helper: upsert PurchaseAccess (idempotent) ───────────────────────────────
async function grantResourceAccess(
  userId: any,
  resource: any,
  stripeSessionId: string | null,
  stripePaymentIntentId: string | null,
  amountPaid: number,
  userEmail: string,
): Promise<void> {
  const base = {
    status:                'PAID',
    accessType:            'LIFETIME',
    paymentProvider:       'STRIPE',
    stripeSessionId:       stripeSessionId ?? '',
    stripePaymentIntentId: stripePaymentIntentId ?? '',
    amountPaid:            amountPaid ?? 0,
    userEmail:             userEmail ?? '',
  };

  const upsert = (uid: any, rid: any, purchaseType: string, sourceId: any) =>
    PurchaseAccess.findOneAndUpdate(
      { userId: uid, resourceId: rid },
      { ...base, sourcePurchaseType: purchaseType, sourceResourceId: sourceId },
      { upsert: true, new: true }
    );

  if (resource.type === 'BUNDLE') {
    await upsert(userId, resource._id, 'BUNDLE', resource._id);
    for (const includedId of (resource.includedResourceIds ?? [])) {
      await upsert(userId, includedId.toString(), 'BUNDLE', resource._id);
    }
  } else {
    await upsert(userId, resource._id, 'SINGLE_RESOURCE', resource._id);
  }
}

// ── Single resource Stripe Checkout Session ───────────────────────────────────
export const createCheckoutSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId         = req.user!._id;

    const resource: any = await Resource.findById(resourceId);
    if (!resource || !resource.isPublished) {
      res.status(404).json({ success: false, message: 'Resource not found.' }); return;
    }
    if (!resource.isPaid || !resource.price) {
      res.status(400).json({ success: false, message: 'This resource is free.' }); return;
    }

    const existing = await PurchaseAccess.findOne({ userId, resourceId, status: 'PAID', accessType: { $ne: 'SAVED_FREE' } });
    if (existing) {
      res.status(409).json({ success: false, message: 'You already have access to this resource.' }); return;
    }

    const price = resourcePrice(resource);

    const session = await getStripe().checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency:     'usd',
          unit_amount:  Math.round(price * 100),
          product_data: {
            name:        resource.title,
            description: (resource.description || '').slice(0, 200),
            ...(absoluteImageUrl(resource.thumbnailUrl) ? { images: [absoluteImageUrl(resource.thumbnailUrl)!] } : {}),
          },
        },
        quantity: 1,
      }],
      mode:        'payment',
      metadata:    { type: 'single', userId: userId.toString(), resourceId: resource._id.toString() },
      success_url: `${process.env.FRONTEND_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${process.env.FRONTEND_URL}/resources/${resource._id}`,
    } as any);

    res.json({ success: true, data: { url: session.url, sessionId: session.id } });
  } catch (err) { next(err); }
};

// ── Cart Stripe Checkout Session ──────────────────────────────────────────────
export const createCartCheckoutSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;

    // 1. Load cart
    const cart: any = await Cart.findOne({ userId });
    if (!cart || cart.items.length === 0) {
      res.status(400).json({ success: false, message: 'Your cart is empty.' }); return;
    }

    // 2. Re-validate all resources from DB (never trust cart-stored prices)
    const resourceIds = cart.items.map((i: any) => i.resourceId);
    const resources: any[] = await Resource.find({ _id: { $in: resourceIds }, isPublished: true, isPaid: true });

    if (resources.length !== cart.items.length) {
      res.status(400).json({ success: false, message: 'One or more resources in your cart are no longer available.' }); return;
    }

    // 3. Check for already-owned items
    const alreadyOwned: any[] = await PurchaseAccess.find({
      userId,
      resourceId: { $in: resourceIds },
      status:     'PAID',
      accessType: { $ne: 'SAVED_FREE' },
    });
    if (alreadyOwned.length > 0) {
      const owned = resources.find((r: any) => r._id.toString() === alreadyOwned[0].resourceId.toString());
      res.status(409).json({
        success: false,
        message: `You already own "${owned?.title ?? 'a resource in your cart'}". Please remove it and try again.`,
      }); return;
    }

    // 4. Get platform fee
    const platformFeeRate = await getPlatformFeeRate();

    // 5. Validate coupon (re-check from DB)
    let coupon: any         = null;
    let discountAmount      = 0;
    const priceOf           = resourcePrice;
    const grossAmount       = +resources.reduce((s: number, r: any) => s + priceOf(r), 0).toFixed(2);
    let itemDiscounts: number[] = resources.map(() => 0);

    if (cart.couponId) {
      const c: any = await Coupon.findById(cart.couponId);
      if (c && !couponUnavailableReason(c, userId) && grossAmount >= (c.minimumCartAmount ?? 0)) {
        // Scoped coupons discount only their eligible items, allocated per item.
        const alloc = allocateCouponDiscount(c, resources.map((r: any) => ({ resourceId: r._id, price: priceOf(r), ownerId: r.ownerId, promotion: r.affiliatePromotion })));
        if (alloc.total > 0) {
          coupon = c;
          discountAmount = alloc.total;
          itemDiscounts = alloc.perItem;
        }
      }
    }

    const finalAmount = Math.max(0, +(grossAmount - discountAmount).toFixed(2));

    const user: any = await User.findById(userId).select('email');

    // 6. Build order items (fee calculations from DB prices)
    const priced = resources.map((resource: any, k: number) => {
      const netPrice = Math.max(0, priceOf(resource) - itemDiscounts[k]);
      return { netPrice, feeAmt: +(netPrice * platformFeeRate / 100).toFixed(2) };
    });

    // Affiliate commission is worked out now and saved on each item, so a publisher's
    // earnings already reflect their part of it (per their agreement with DGH).
    let plan = resources.map(() => ({ commission: 0, publisherShare: 0 }));
    if (coupon?.scope === 'affiliate' && !(await isSelfPurchase(coupon, user?.email))) {
      const ownerIds = [...new Set(resources.filter((r: any) => r.ownerId).map((r: any) => String(r.ownerId)))];
      const payers = new Map(
        (await AdminUser.find({ _id: { $in: ownerIds } }).select('affiliateCommissionPayer').lean())
          .map((o: any) => [String(o._id), o.affiliateCommissionPayer]),
      );
      plan = commissionPlan(coupon, resources.map((r: any, k: number) => ({
        resourceId: r._id, ownerId: r.ownerId, promotion: r.affiliatePromotion,
        netPrice: priced[k].netPrice, platformFeeAmount: priced[k].feeAmt, platformFeeRate,
        payer: r.ownerId ? payers.get(String(r.ownerId)) : undefined,
      })));
    }

    const orderItems = resources.map((resource: any, k: number) => {
      const { netPrice, feeAmt } = priced[k];
      return {
        resourceId:          resource._id,
        ownerId:             resource.ownerId ?? null,
        title:               resource.title,
        priceAtPurchase:     priceOf(resource),
        discountAtPurchase:  itemDiscounts[k],
        platformFeeRate,
        platformFeeAmount:   feeAmt,
        publisherNetAmount:  Math.max(0, +(netPrice - feeAmt - plan[k].publisherShare).toFixed(2)),
        affiliateCommission:               plan[k].commission,
        affiliateCommissionPublisherShare: plan[k].publisherShare,
      };
    });

    // 7. Handle fully-discounted cart (coupon covers 100%)
    if (finalAmount === 0) {
      const order = await Order.create({
        userId,
        userEmail:       user?.email ?? '',
        items:           orderItems,
        couponId:        coupon?._id ?? null,
        couponCode:      coupon?.code ?? '',
        grossAmount,
        discountAmount,
        finalAmount:     0,
        paymentStatus:   'PAID',
        paymentProvider: 'STRIPE',
        paidAt:          new Date(),
      });

      for (const resource of resources) {
        await grantResourceAccess(userId, resource, `free-coupon-${order._id}`, null, 0, user?.email);
      }
      await recordAffiliateCommission(order as any);

      if (coupon) {
        await Coupon.findByIdAndUpdate(coupon._id, {
          $inc: { redemptionCount: 1 },
          $addToSet: { usedByUserIds: userId },
        });
      }

      await Cart.deleteOne({ userId });
      res.json({ success: true, data: { free: true } }); return;
    }

    // 8. Create Stripe Checkout Session
    const lineItems = resources.map((resource: any) => {
      const price = resourcePrice(resource);
      return {
        price_data: {
          currency:     'usd',
          unit_amount:  Math.round(price * 100),
          product_data: {
            name:        resource.title,
            description: (resource.description || '').slice(0, 200),
            ...(absoluteImageUrl(resource.thumbnailUrl) ? { images: [absoluteImageUrl(resource.thumbnailUrl)!] } : {}),
          },
        },
        quantity: 1,
      };
    });

    // Apply coupon as a Stripe discount if applicable
    let sessionDiscounts: any[] = [];
    if (discountAmount > 0 && coupon) {
      const stripeCoupon = await getStripe().coupons.create({
        amount_off: Math.round(discountAmount * 100),
        currency:   'usd',
        duration:   'once',
        name:       `Coupon: ${coupon.code}`,
      });
      sessionDiscounts = [{ coupon: stripeCoupon.id }];
    }

    const session = await getStripe().checkout.sessions.create({
      payment_method_types: ['card'],
      line_items:           lineItems,
      ...(sessionDiscounts.length > 0 ? { discounts: sessionDiscounts } : {}),
      mode:     'payment',
      metadata: {
        type:       'cart',
        userId:     userId.toString(),
        couponId:   coupon?._id?.toString() ?? '',
        couponCode: coupon?.code ?? '',
      },
      success_url: `${process.env.FRONTEND_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${process.env.FRONTEND_URL}/resources`,
    } as any);

    // 9. Create PENDING Order now that we have the session ID
    await Order.create({
      userId,
      userEmail:       user?.email ?? '',
      items:           orderItems,
      couponId:        coupon?._id ?? null,
      couponCode:      coupon?.code ?? '',
      grossAmount,
      discountAmount,
      finalAmount,
      paymentStatus:   'PENDING',
      paymentProvider: 'STRIPE',
      stripeSessionId: session.id,
    });

    res.json({ success: true, data: { url: session.url, sessionId: session.id } });
  } catch (err) { next(err); }
};

// ── Stripe Webhook ────────────────────────────────────────────────────────────
export const stripeWebhook = async (req: Request, res: Response): Promise<void> => {
  const sig = req.headers['stripe-signature'] as string;
  let event: any;

  try {
    event = getStripe().webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET as string);
  } catch (err: any) {
    res.status(400).json({ success: false, message: `Webhook error: ${err.message}` }); return;
  }

  // If fulfilment fails (e.g. the database is briefly unavailable) answer 500 so Stripe retries the
  // event — every handler below is idempotent, so a retried event never grants anything twice.
  let failed = false;

  // ── checkout.session.completed ─────────────────────────────────────────────
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;

    if (session.payment_status !== 'paid') { res.json({ received: true }); return; }

    const { type, userId, resourceId, couponId, enrollmentId } = session.metadata ?? {};

    // ── Course enrollment checkout ─────────────────────────────────────────
    if (type === 'course') {
      try {
        if (enrollmentId) {
          await activateEnrollment(enrollmentId, session.id, session.payment_intent ?? '', (session.amount_total ?? 0) / 100);
        }
      } catch (err: any) {
        console.error('Course enrollment webhook error:', err.message);
        res.status(500).json({ received: false }); return;
      }
      res.json({ received: true }); return;
    }

    try {
      const user: any = await User.findById(userId).select('email');
      const userEmail = user?.email ?? '';

      if (type === 'cart') {
        // ── Cart checkout ────────────────────────────────────────────────────
        const order: any = await Order.findOne({ stripeSessionId: session.id });

        if (!order) {
          console.error(`Webhook: no pending Order found for session ${session.id}`);
          res.json({ received: true }); return;
        }

        // Idempotency — skip if already processed
        if (order.paymentStatus === 'PAID') { res.json({ received: true }); return; }

        const resources: any[] = await Resource.find({ _id: { $in: order.items.map((i: any) => i.resourceId) } });
        const resourceMap: Record<string, any> = Object.fromEntries(resources.map((r: any) => [r._id.toString(), r]));

        for (const item of order.items) {
          const resource = resourceMap[item.resourceId.toString()];
          if (!resource) continue;
          await grantResourceAccess(
            order.userId, resource,
            session.id, session.payment_intent,
            item.priceAtPurchase - item.discountAtPurchase,
            userEmail,
          );
        }

        order.paymentStatus         = 'PAID';
        order.stripePaymentIntentId = session.payment_intent ?? '';
        order.paidAt                = new Date();
        await order.save();
        await recordAffiliateCommission(order);

        if (couponId) {
          await Coupon.findByIdAndUpdate(couponId, {
            $inc: { redemptionCount: 1 },
            $addToSet: { usedByUserIds: order.userId },
          });
        }

        await Cart.deleteOne({ userId: order.userId });

      } else {
        // ── Single resource checkout ─────────────────────────────────────────
        if (!userId || !resourceId) { res.json({ received: true }); return; }

        const resource: any = await Resource.findById(resourceId);
        if (!resource) { res.json({ received: true }); return; }

        const price           = resourcePrice(resource);
        const platformFeeRate = await getPlatformFeeRate();
        const feeAmt          = +(price * platformFeeRate / 100).toFixed(2);

        await grantResourceAccess(
          userId, resource,
          session.id, session.payment_intent,
          (session.amount_total ?? 0) / 100,
          userEmail,
        );

        await Order.findOneAndUpdate(
          { stripeSessionId: session.id },
          {
            $setOnInsert: {
              userId,
              userEmail,
              items: [{
                resourceId:         resource._id,
                ownerId:            resource.ownerId ?? null,
                title:              resource.title,
                priceAtPurchase:    price,
                discountAtPurchase: 0,
                platformFeeRate,
                platformFeeAmount:  feeAmt,
                publisherNetAmount: +(price - feeAmt).toFixed(2),
              }],
              grossAmount:            price,
              discountAmount:         0,
              finalAmount:            (session.amount_total ?? 0) / 100,
              paymentStatus:          'PAID',
              paymentProvider:        'STRIPE',
              stripeSessionId:        session.id,
              stripePaymentIntentId:  session.payment_intent ?? '',
              paidAt:                 new Date(),
            },
          },
          { upsert: true }
        );
      }
    } catch (err: any) {
      console.error('Webhook processing error:', err.message);
      failed = true;
    }
  }

  // ── charge.refunded ────────────────────────────────────────────────────────
  if (event.type === 'charge.refunded') {
    const charge = event.data.object;
    // Only a full refund revokes access; partial refunds (goodwill credits) keep it.
    if (charge.payment_intent && charge.refunded === true) {
      try {
        await PurchaseAccess.updateMany(
          { stripePaymentIntentId: charge.payment_intent },
          { status: 'REFUNDED' }
        );
        await Order.findOneAndUpdate(
          { stripePaymentIntentId: charge.payment_intent },
          { paymentStatus: 'REFUNDED' }
        );
        // Refunded live-class enrollments give their seat back.
        const refunded = await Enrollment.find({ stripePaymentIntentId: charge.payment_intent, status: 'ACTIVE' });
        for (const e of refunded) {
          e.status = 'REFUNDED';
          await e.save();
          if (e.format === 'LIVE' && e.cohortId) {
            await Course.updateOne(
              { _id: e.courseId, 'live.cohorts._id': e.cohortId, 'live.cohorts.seatsTaken': { $gt: 0 } },
              { $inc: { 'live.cohorts.$.seatsTaken': -1 } },
            );
          }
        }
      } catch (err: any) {
        console.error('Refund webhook error:', err.message);
        failed = true;
      }
    }
  }

  if (failed) { res.status(500).json({ received: false }); return; }
  res.json({ received: true });
};

// ── My Library ────────────────────────────────────────────────────────────────
export const getMyLibrary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const records: any[] = await PurchaseAccess.find({ userId: req.user!._id, status: 'PAID' })
      .populate('resourceId')
      .populate('sourceResourceId', 'title type')
      .sort({ createdAt: -1 });

    const toItem = (p: any) => ({
      resource:           p.resourceId,
      sourcePurchaseType: p.sourcePurchaseType || 'SINGLE_RESOURCE',
      sourceResourceId:   p.sourceResourceId?._id ?? p.resourceId._id,
      bundleName:         p.sourcePurchaseType === 'BUNDLE' ? (p.sourceResourceId?.title ?? null) : null,
      accessType:         p.accessType || 'LIFETIME',
    });

    const valid     = records.filter((p) => p.resourceId);
    const purchased = valid.filter((p) => p.accessType !== 'SAVED_FREE').map(toItem);
    const savedFree = valid.filter((p) => p.accessType === 'SAVED_FREE').map(toItem);

    res.json({ success: true, data: { purchased, savedFree } });
  } catch (err) { next(err); }
};

// ── Save Free Resource ────────────────────────────────────────────────────────
export const saveResource = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId         = req.user!._id;

    const resource: any = await Resource.findById(resourceId);
    if (!resource) {
      res.status(404).json({ success: false, message: 'Resource not found.' }); return;
    }
    if (resource.isPaid) {
      res.status(400).json({ success: false, message: 'This resource requires purchase.' }); return;
    }

    const user: any = await User.findById(userId).select('email');

    await PurchaseAccess.findOneAndUpdate(
      { userId, resourceId },
      {
        $setOnInsert: {
          userEmail:          user?.email,
          status:             'PAID',
          accessType:         'SAVED_FREE',
          amountPaid:         0,
          sourcePurchaseType: 'SINGLE_RESOURCE',
          sourceResourceId:   resourceId,
        },
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: 'Resource saved to library.' });
  } catch (err) { next(err); }
};

// ── Unsave Free Resource ──────────────────────────────────────────────────────
export const unsaveResource = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId         = req.user!._id;

    const deleted = await PurchaseAccess.findOneAndDelete({
      userId,
      resourceId,
      accessType: 'SAVED_FREE',
    });

    if (!deleted) {
      res.status(404).json({ success: false, message: 'Saved resource not found.' }); return;
    }

    res.json({ success: true, message: 'Resource removed from library.' });
  } catch (err) { next(err); }
};

// ── Check Access ──────────────────────────────────────────────────────────────
export const checkAccess = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId         = req.user!._id;

    const purchase = await PurchaseAccess.findOne({ userId, resourceId, status: 'PAID' });
    const viaCourse = !purchase && await hasCourseLinkedAccess(userId, resourceId);
    res.json({ success: true, data: { hasAccess: !!purchase || viaCourse, viaCourse } });
  } catch (err) { next(err); }
};

// ── Verify Session (called from payment-success page) ────────────────────────
export const verifySession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { sessionId } = req.params;
    const userId        = req.user!._id;

    const session: any = await getStripe().checkout.sessions.retrieve(sessionId);
    const isPaid  = session.payment_status === 'paid';
    const isCart  = session.metadata?.type === 'cart';

    if (isCart) {
      const order: any = await Order.findOne({ stripeSessionId: sessionId, userId });
      let resources: any[] = [];
      if (order && order.paymentStatus === 'PAID') {
        resources = await Resource.find({ _id: { $in: order.items.map((i: any) => i.resourceId) } });
      }
      res.json({
        success: true,
        data: {
          paid:          isPaid,
          isCart:        true,
          resource:      null,
          resources,
          resourceCount: resources.length,
        },
      }); return;
    }

    const purchase: any = await PurchaseAccess.findOne({
      stripeSessionId: sessionId,
      status:          'PAID',
      userId,
    }).populate('resourceId');

    res.json({
      success: true,
      data: {
        paid:          isPaid,
        isCart:        false,
        resource:      purchase?.resourceId ?? null,
        resources:     [],
        resourceCount: purchase?.resourceId ? 1 : 0,
      },
    });
  } catch (err) { next(err); }
};
