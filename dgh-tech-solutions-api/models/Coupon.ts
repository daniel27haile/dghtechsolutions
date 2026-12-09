import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ICouponDocument extends Document {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  scope: 'global' | 'course' | 'publisher' | 'affiliate';
  courseIds: Types.ObjectId[];
  publisherId: Types.ObjectId | null;
  /** Affiliate coupons (scope 'affiliate'): who earns the commission, and how much. */
  affiliateId: Types.ObjectId | null;
  commissionType: 'percentage' | 'fixed' | null;
  commissionValue: number;
  startsAt: Date | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  oneTimePerUser: boolean;
  usedByUserIds: Types.ObjectId[];
  expiresAt: Date | null;
  minimumCartAmount: number;
  active: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const couponSchema = new Schema<ICouponDocument>(
  {
    code: {
      type:      String,
      required:  [true, 'Coupon code is required'],
      unique:    true,
      trim:      true,
      uppercase: true,
      maxlength: [50, 'Code cannot exceed 50 characters'],
    },
    discountType:  { type: String, required: true, enum: ['percentage', 'fixed'] },
    discountValue: { type: Number, required: true, min: [0.01, 'Discount must be positive'] },
    scope:         { type: String, required: true, enum: ['global', 'course', 'publisher', 'affiliate'], default: 'global' },
    courseIds:     [{ type: Schema.Types.ObjectId, ref: 'Resource' }],
    publisherId:   { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    affiliateId:     { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null, index: true },
    commissionType:  { type: String, enum: ['percentage', 'fixed', null], default: null },
    commissionValue: { type: Number, default: 0, min: 0 },
    startsAt:        { type: Date, default: null },
    maxRedemptions:  { type: Number, default: null, min: 1 },
    redemptionCount: { type: Number, default: 0, min: 0 },
    oneTimePerUser:  { type: Boolean, default: false },
    usedByUserIds:   [{ type: Schema.Types.ObjectId, ref: 'User' }],
    expiresAt:         { type: Date, default: null },
    minimumCartAmount: { type: Number, default: 0, min: 0 },
    active:    { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
  },
  { timestamps: true }
);

// `code` is already indexed (unique) via the field definition.
couponSchema.index({ active: 1, expiresAt: 1 });

export default mongoose.model<ICouponDocument>('Coupon', couponSchema);
