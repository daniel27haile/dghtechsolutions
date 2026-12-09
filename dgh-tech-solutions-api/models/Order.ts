import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IOrderItem {
  resourceId: Types.ObjectId;
  ownerId: Types.ObjectId | null;
  title: string;
  priceAtPurchase: number;
  discountAtPurchase: number;
  platformFeeRate: number;
  platformFeeAmount: number;
  publisherNetAmount: number;
  /** Affiliate commission on this item, and the part of it taken from the publisher's earnings. */
  affiliateCommission: number;
  affiliateCommissionPublisherShare: number;
}

export interface IOrderDocument extends Document {
  userId: Types.ObjectId;
  userEmail: string;
  items: IOrderItem[];
  couponId: Types.ObjectId | null;
  couponCode: string;
  grossAmount: number;
  discountAmount: number;
  finalAmount: number;
  currency: string;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  paymentProvider: string;
  stripeSessionId: string;
  stripePaymentIntentId: string;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>({
  resourceId:          { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
  ownerId:             { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
  title:               { type: String, required: true },
  priceAtPurchase:     { type: Number, required: true, min: 0 },
  discountAtPurchase:  { type: Number, default: 0, min: 0 },
  platformFeeRate:     { type: Number, default: 0, min: 0, max: 100 },
  platformFeeAmount:   { type: Number, default: 0, min: 0 },
  publisherNetAmount:  { type: Number, default: 0, min: 0 },
  affiliateCommission:               { type: Number, default: 0, min: 0 },
  affiliateCommissionPublisherShare: { type: Number, default: 0, min: 0 },
}, { _id: false });

const orderSchema = new Schema<IOrderDocument>(
  {
    userId:          { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userEmail:       { type: String, default: '' },
    items:           [orderItemSchema],
    couponId:        { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
    couponCode:      { type: String, default: '' },
    grossAmount:     { type: Number, required: true, min: 0 },
    discountAmount:  { type: Number, default: 0, min: 0 },
    finalAmount:     { type: Number, required: true, min: 0 },
    currency:        { type: String, default: 'USD' },
    paymentStatus:         { type: String, enum: ['PENDING', 'PAID', 'FAILED', 'REFUNDED'], default: 'PENDING' },
    paymentProvider:       { type: String, default: 'STRIPE' },
    stripeSessionId:       { type: String, default: '' },
    stripePaymentIntentId: { type: String, default: '' },
    paidAt:                { type: Date, default: null },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1 });
orderSchema.index({ 'items.ownerId': 1 });
orderSchema.index({ stripeSessionId: 1 });

export default mongoose.model<IOrderDocument>('Order', orderSchema);
