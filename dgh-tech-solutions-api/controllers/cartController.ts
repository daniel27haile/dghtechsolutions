import { Request, Response, NextFunction } from 'express';
import Cart from '../models/Cart';
import Resource from '../models/Resource';
import PurchaseAccess from '../models/PurchaseAccess';
import Coupon from '../models/Coupon';
import { allocateCouponDiscount, couponUnavailableReason, resourcePrice } from '../services/couponPricing';
import { displayImageUrl } from '../services/storage';

// ── Helper: build cart response ────────────────────────────────────────────────
const cartResponse = (cart: any) => {
  const subtotal = cart.items.reduce((sum: number, i: any) => sum + i.price, 0);
  const discount = cart.couponDiscount ?? 0;
  const total    = Math.max(0, subtotal - discount);
  return {
    items:          cart.items,
    couponCode:     cart.couponCode || null,
    couponDiscount: discount,
    subtotal:       +subtotal.toFixed(2),
    total:          +total.toFixed(2),
    itemCount:      cart.items.length,
  };
};

// ── GET /api/cart ──────────────────────────────────────────────────────────────
export const getCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cart = await Cart.findOne({ userId: req.user!._id });
    if (!cart) { res.json({ success: true, data: cartResponse({ items: [], couponDiscount: 0 }) }); return; }
    res.json({ success: true, data: cartResponse(cart) });
  } catch (err) { next(err); }
};

// ── POST /api/cart/items — add a resource to cart ────────────────────────────
export const addItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.body;
    const userId = req.user!._id;

    const resource = await Resource.findById(resourceId);
    if (!resource || !resource.isPublished) {
      res.status(404).json({ success: false, message: 'Resource not found.' }); return;
    }
    if (!resource.isPaid) {
      res.status(400).json({ success: false, message: 'Free resources do not go through the cart.' }); return;
    }

    // Already purchased?
    const owned = await PurchaseAccess.findOne({ userId, resourceId, status: 'PAID' });
    if (owned) {
      res.status(409).json({ success: false, message: 'You already own this resource.', errorCode: 'RESOURCE_ALREADY_OWNED' }); return;
    }

    let cart: any = await Cart.findOne({ userId });
    if (!cart) cart = new Cart({ userId, items: [] });

    const alreadyInCart = cart.items.some((i: any) => i.resourceId.toString() === resourceId);
    if (alreadyInCart) {
      res.status(409).json({ success: false, message: 'Already in cart.', errorCode: 'RESOURCE_ALREADY_IN_CART', data: cartResponse(cart) }); return;
    }

    const salePrice = resourcePrice(resource);
    cart.items.push({
      resourceId:   resource._id,
      title:        resource.title,
      thumbnailUrl: displayImageUrl((resource as any).thumbnailUrl),
      price:        salePrice,
      oldPrice:     (resource as any).pricing?.oldPrice ?? 0,
      discountPct:  (resource as any).pricing?.discountPercent ?? 0,
    });

    // Clear coupon when cart changes
    cart.couponId       = null;
    cart.couponCode     = '';
    cart.couponDiscount = 0;

    await cart.save();
    res.status(201).json({ success: true, data: cartResponse(cart) });
  } catch (err) { next(err); }
};

// ── DELETE /api/cart/items/:resourceId — remove from cart ────────────────────
export const removeItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const cart: any = await Cart.findOne({ userId: req.user!._id });
    if (!cart) { res.status(404).json({ success: false, message: 'Cart not found.' }); return; }

    const before = cart.items.length;
    cart.items = cart.items.filter((i: any) => i.resourceId.toString() !== resourceId);
    if (cart.items.length === before) {
      res.status(404).json({ success: false, message: 'Item not in cart.' }); return;
    }

    // Clear coupon if cart changed
    cart.couponId       = null;
    cart.couponCode     = '';
    cart.couponDiscount = 0;

    await cart.save();
    res.json({ success: true, data: cartResponse(cart) });
  } catch (err) { next(err); }
};

// ── DELETE /api/cart — clear entire cart ─────────────────────────────────────
export const clearCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await Cart.deleteOne({ userId: req.user!._id });
    res.json({ success: true, data: cartResponse({ items: [], couponDiscount: 0 }) });
  } catch (err) { next(err); }
};

// ── POST /api/cart/coupon — apply coupon ──────────────────────────────────────
export const applyCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const userId   = req.user!._id;
    if (!code) { res.status(400).json({ success: false, message: 'Enter a coupon code.' }); return; }

    const cart: any = await Cart.findOne({ userId });
    if (!cart || cart.items.length === 0) {
      res.status(400).json({ success: false, message: 'Your cart is empty.' }); return;
    }

    const coupon: any = await Coupon.findOne({ code, active: true });
    if (!coupon) {
      res.status(400).json({ success: false, message: 'Invalid coupon code.' }); return;
    }
    const unavailable = couponUnavailableReason(coupon, userId);
    if (unavailable) { res.status(400).json({ success: false, message: unavailable }); return; }

    const subtotal = cart.items.reduce((s: number, i: any) => s + i.price, 0);
    if (subtotal < coupon.minimumCartAmount) {
      res.status(400).json({
        success: false,
        message: `Minimum cart amount of $${coupon.minimumCartAmount.toFixed(2)} required.`,
      }); return;
    }

    // Scoped coupons only discount the items they apply to (see services/couponPricing).
    const owners = new Map(
      (await Resource.find({ _id: { $in: cart.items.map((i: any) => i.resourceId) } }).select('ownerId affiliatePromotion').lean())
        .map((r: any) => [String(r._id), r]),
    );
    const { total: discount } = allocateCouponDiscount(
      coupon,
      cart.items.map((i: any) => ({ resourceId: i.resourceId, price: i.price, ownerId: owners.get(String(i.resourceId))?.ownerId, promotion: owners.get(String(i.resourceId))?.affiliatePromotion })),
    );
    if (discount <= 0) {
      res.status(400).json({ success: false, message: 'This coupon is not valid for the items in your cart.' }); return;
    }

    cart.couponId       = (coupon as any)._id;
    cart.couponCode     = (coupon as any).code;
    cart.couponDiscount = discount;
    await cart.save();

    res.json({ success: true, data: cartResponse(cart) });
  } catch (err) { next(err); }
};

// ── DELETE /api/cart/coupon — remove coupon ────────────────────────────────────
export const removeCoupon = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cart: any = await Cart.findOne({ userId: req.user!._id });
    if (!cart) { res.status(404).json({ success: false, message: 'Cart not found.' }); return; }
    cart.couponId       = null;
    cart.couponCode     = '';
    cart.couponDiscount = 0;
    await cart.save();
    res.json({ success: true, data: cartResponse(cart) });
  } catch (err) { next(err); }
};
