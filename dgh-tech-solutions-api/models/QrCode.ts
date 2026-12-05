import mongoose, { Schema, Document } from 'mongoose';

export interface IQrCodeDocument extends Document {
  name: string;
  slug: string;
  destinationUrl: string;
  isActive: boolean;
  scanCount: number;
  lastScannedAt: Date | null;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const qrCodeSchema = new Schema<IQrCodeDocument>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name must be 100 characters or fewer'],
    },
    slug: {
      type: String,
      required: [true, 'Slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'],
      maxlength: [80, 'Slug must be 80 characters or fewer'],
    },
    destinationUrl: {
      type: String,
      required: [true, 'Destination URL is required'],
      maxlength: [2000, 'URL must be 2000 characters or fewer'],
    },
    isActive:      { type: Boolean, default: true },
    scanCount:     { type: Number, default: 0, min: 0 },
    lastScannedAt: { type: Date, default: null },
    notes:         { type: String, trim: true, maxlength: [500, 'Notes must be 500 characters or fewer'] },
  },
  { timestamps: true }
);

qrCodeSchema.index({ isActive: 1 });
qrCodeSchema.index({ createdAt: -1 });

export default mongoose.model<IQrCodeDocument>('QrCode', qrCodeSchema);
