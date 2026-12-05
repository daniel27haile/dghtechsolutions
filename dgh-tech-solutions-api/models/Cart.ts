import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ICartItem {
  resourceId: Types.ObjectId;
  title: string;
  thumbnailUrl: string;
  price: number;
  oldPrice: number;
  discountPct: number;
}

export interface ICartDocument extends Document {
  userId: Types.ObjectId;
  items: ICartItem[];
  couponId: Types.ObjectId | null;
  couponCode: string;
  couponDiscount: number;
  createdAt: Date;
  updatedAt: Date;
}

const cartItemSchema = new Schema<ICartItem>({
  resourceId:   { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
  title:        { type: String, required: true },
  thumbnailUrl: { type: String, default: '' },
  price:        { type: Number, required: true, min: 0 },
  oldPrice:     { type: Number, default: 0, min: 0 },
  discountPct:  { type: Number, default: 0, min: 0, max: 100 },
}, { _id: false });

const cartSchema = new Schema<ICartDocument>(
  {
    userId: {
      type:     Schema.Types.ObjectId,
      ref:      'User',
      required: true,
      unique:   true,
      index:    true,
    },
    items:          [cartItemSchema],
    couponId:       { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
    couponCode:     { type: String, default: '' },
    couponDiscount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model<ICartDocument>('Cart', cartSchema);
