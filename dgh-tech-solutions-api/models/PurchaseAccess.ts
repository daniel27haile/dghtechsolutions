import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPurchaseAccessDocument extends Document {
  userId: Types.ObjectId;
  userEmail?: string;
  resourceId: Types.ObjectId;
  sourceResourceId?: Types.ObjectId;
  sourcePurchaseType: 'SINGLE_RESOURCE' | 'BUNDLE';
  status: 'PAID' | 'FAILED' | 'REFUNDED';
  accessType: 'LIFETIME' | 'SAVED_FREE';
  paymentProvider: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  amountPaid: number;
  createdAt: Date;
  updatedAt: Date;
}

const purchaseAccessSchema = new Schema<IPurchaseAccessDocument>(
  {
    userId:               { type: Schema.Types.ObjectId, ref: 'User',     required: true },
    userEmail:            { type: String },
    resourceId:           { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
    sourceResourceId:     { type: Schema.Types.ObjectId, ref: 'Resource' },
    sourcePurchaseType:   { type: String, enum: ['SINGLE_RESOURCE', 'BUNDLE'], default: 'SINGLE_RESOURCE' },
    status:               { type: String, enum: ['PAID', 'FAILED', 'REFUNDED'], default: 'PAID' },
    accessType:           { type: String, enum: ['LIFETIME', 'SAVED_FREE'], default: 'LIFETIME' },
    paymentProvider:      { type: String, default: 'STRIPE' },
    stripeSessionId:      { type: String },
    stripePaymentIntentId:{ type: String },
    amountPaid:           { type: Number, default: 0 },
  },
  { timestamps: true }
);

purchaseAccessSchema.index({ userId: 1, resourceId: 1 }, { unique: true });

export default mongoose.model<IPurchaseAccessDocument>('PurchaseAccess', purchaseAccessSchema);
