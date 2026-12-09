import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * One commission per paid order that used an affiliate coupon. The coupon's rates are
 * copied at the time of the sale, so later coupon changes never rewrite history.
 * Commissions are never deleted; a wrong one is reversed with a reason.
 */
export interface IAffiliateCommissionDocument extends Document {
  affiliateId: Types.ObjectId;
  couponId: Types.ObjectId;
  couponCode: string;
  orderId: Types.ObjectId;
  /** Shown to the admin only; affiliates never see who bought. */
  customerEmail: string;
  /** What the customer paid for the items the coupon applied to (after the discount). */
  saleAmount: number;
  commissionType: 'percentage' | 'fixed';
  commissionValue: number;
  amount: number;
  /** Who funds it: DGH's part and the publishers' parts (from their earnings). */
  dghShare: number;
  publisherShares: { publisherId: Types.ObjectId; amount: number }[];
  status: 'earned' | 'reversed';
  reversedAt: Date | null;
  reversedReason: string;
  createdAt: Date;
  updatedAt: Date;
}

const affiliateCommissionSchema = new Schema<IAffiliateCommissionDocument>(
  {
    affiliateId:     { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    couponId:        { type: Schema.Types.ObjectId, ref: 'Coupon', required: true },
    couponCode:      { type: String, default: '' },
    orderId:         { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    customerEmail:   { type: String, default: '' },
    saleAmount:      { type: Number, required: true, min: 0 },
    commissionType:  { type: String, enum: ['percentage', 'fixed'], required: true },
    commissionValue: { type: Number, required: true, min: 0 },
    amount:          { type: Number, required: true, min: 0 },
    dghShare:        { type: Number, default: 0, min: 0 },
    publisherShares: [{ _id: false, publisherId: { type: Schema.Types.ObjectId, ref: 'AdminUser' }, amount: { type: Number, min: 0 } }],
    status:          { type: String, enum: ['earned', 'reversed'], default: 'earned' },
    reversedAt:      { type: Date, default: null },
    reversedReason:  { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true },
);

export default mongoose.model<IAffiliateCommissionDocument>('AffiliateCommission', affiliateCommissionSchema);
