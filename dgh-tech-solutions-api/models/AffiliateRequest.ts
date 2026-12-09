import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * Something an affiliate asks the admin for:
 *  - renewal:       extend a coupon that is expiring or expired
 *  - coupon_change: change the code, discount or anything else about a coupon
 *  - payment:       pay out (part of) the commission they are owed
 */
export interface IAffiliateRequestDocument extends Document {
  affiliateId: Types.ObjectId;
  type: 'renewal' | 'coupon_change' | 'payment';
  couponId: Types.ObjectId | null;
  amount: number | null;
  message: string;
  status: 'open' | 'done' | 'declined';
  adminNote: string;
  resolvedAt: Date | null;
  paymentId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const affiliateRequestSchema = new Schema<IAffiliateRequestDocument>(
  {
    affiliateId: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    type:        { type: String, enum: ['renewal', 'coupon_change', 'payment'], required: true },
    couponId:    { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
    amount:      { type: Number, default: null, min: 0 },
    message:     { type: String, trim: true, default: '', maxlength: 1000 },
    status:      { type: String, enum: ['open', 'done', 'declined'], default: 'open', index: true },
    adminNote:   { type: String, trim: true, default: '', maxlength: 1000 },
    resolvedAt:  { type: Date, default: null },
    paymentId:   { type: Schema.Types.ObjectId, ref: 'AffiliatePayment', default: null },
  },
  { timestamps: true },
);

export default mongoose.model<IAffiliateRequestDocument>('AffiliateRequest', affiliateRequestSchema);
