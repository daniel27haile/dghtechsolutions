import mongoose, { Schema, Document, Types } from 'mongoose';

export type AffiliatePaymentStatus = 'awaiting_confirmation' | 'confirmed' | 'disputed' | 'voided';

export interface IPaymentEvent {
  at: Date;
  byId: Types.ObjectId;
  byRole: 'admin' | 'affiliate';
  byName: string;
  action: 'recorded' | 'confirmed' | 'disputed' | 'responded' | 'voided';
  note: string;
}

/**
 * A payment the admin made to an affiliate (usually a bank transfer outside the app).
 * The affiliate confirms receipt or disputes it. The amount, method and reference never
 * change after recording, and every step is appended to `events`, so the record can be
 * used as evidence. Payments are never deleted; a wrong one is voided with a reason.
 */
export interface IAffiliatePaymentDocument extends Document {
  affiliateId: Types.ObjectId;
  amount: number;
  method: 'bank_transfer' | 'mobile_money' | 'cash' | 'other';
  reference: string;
  paidAt: Date;
  note: string;
  requestId: Types.ObjectId | null;
  status: AffiliatePaymentStatus;
  confirmedAt: Date | null;
  events: IPaymentEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const eventSchema = new Schema<IPaymentEvent>(
  {
    at:     { type: Date, default: () => new Date() },
    byId:   { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    byRole: { type: String, enum: ['admin', 'affiliate'], required: true },
    byName: { type: String, default: '' },
    action: { type: String, enum: ['recorded', 'confirmed', 'disputed', 'responded', 'voided'], required: true },
    note:   { type: String, default: '', maxlength: 1000 },
  },
  { _id: false },
);

const affiliatePaymentSchema = new Schema<IAffiliatePaymentDocument>(
  {
    affiliateId: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    amount:      { type: Number, required: true, min: [0.01, 'Amount must be positive'] },
    method:      { type: String, enum: ['bank_transfer', 'mobile_money', 'cash', 'other'], default: 'bank_transfer' },
    reference:   { type: String, trim: true, default: '', maxlength: 120 },
    paidAt:      { type: Date, required: true },
    note:        { type: String, trim: true, default: '', maxlength: 1000 },
    requestId:   { type: Schema.Types.ObjectId, ref: 'AffiliateRequest', default: null },
    status:      { type: String, enum: ['awaiting_confirmation', 'confirmed', 'disputed', 'voided'], default: 'awaiting_confirmation', index: true },
    confirmedAt: { type: Date, default: null },
    events:      { type: [eventSchema], default: [] },
  },
  { timestamps: true },
);

export default mongoose.model<IAffiliatePaymentDocument>('AffiliatePayment', affiliatePaymentSchema);
