import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IQrScanDocument extends Document {
  qrCodeId: Types.ObjectId;
  userAgent?: string;
  referrer?: string;
  ip?: string;
  createdAt: Date;
  updatedAt: Date;
}

const qrScanSchema = new Schema<IQrScanDocument>(
  {
    qrCodeId:  { type: Schema.Types.ObjectId, ref: 'QrCode', required: true, index: true },
    userAgent: { type: String, trim: true, maxlength: 500 },
    referrer:  { type: String, trim: true, maxlength: 500 },
    ip:        { type: String, trim: true, maxlength: 45 },   // no longer written (older rows only)
  },
  { timestamps: true }
);

qrScanSchema.index({ createdAt: -1 });

export default mongoose.model<IQrScanDocument>('QrScan', qrScanSchema);
