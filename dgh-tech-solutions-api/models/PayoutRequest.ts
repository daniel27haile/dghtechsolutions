import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPayoutRequestDocument extends Document {
  publisherId: Types.ObjectId;
  grossAmount: number;
  platformFeeAmount: number;
  netAmount: number;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  requestedAt: Date;
  approvedAt: Date | null;
  paidAt: Date | null;
  rejectedAt: Date | null;
  rejectedReason: string;
  orderIds: Types.ObjectId[];
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const payoutRequestSchema = new Schema<IPayoutRequestDocument>(
  {
    publisherId:       { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    grossAmount:       { type: Number, required: true, min: 0 },
    platformFeeAmount: { type: Number, default: 0, min: 0 },
    netAmount:         { type: Number, required: true, min: 0 },
    status: {
      type:    String,
      enum:    ['pending', 'approved', 'rejected', 'paid'],
      default: 'pending',
      index:   true,
    },
    requestedAt:    { type: Date, default: () => new Date() },
    approvedAt:     { type: Date, default: null },
    paidAt:         { type: Date, default: null },
    rejectedAt:     { type: Date, default: null },
    rejectedReason: { type: String, default: '' },
    orderIds:       [{ type: Schema.Types.ObjectId, ref: 'Order' }],
    notes:          { type: String, default: '' },
  },
  { timestamps: true }
);

payoutRequestSchema.index({ publisherId: 1, status: 1 });
// At most one open (pending) request per publisher — closes the race between concurrent requests.
payoutRequestSchema.index({ publisherId: 1 }, { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_per_publisher' });

export default mongoose.model<IPayoutRequestDocument>('PayoutRequest', payoutRequestSchema);
