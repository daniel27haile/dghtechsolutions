import mongoose, { Schema, Document } from 'mongoose';

export interface IPageVisitDocument extends Document {
  path: string;
  referrer: string;
  userAgent: string;
  deviceType: 'desktop' | 'tablet' | 'mobile' | 'unknown';
  browser: string;
  visitorHash: string;
  sessionId: string;
  country: string;
  timestamp: Date;
}

const pageVisitSchema = new Schema<IPageVisitDocument>(
  {
    path:        { type: String, required: true, trim: true },
    referrer:    { type: String, default: '', trim: true },
    userAgent:   { type: String, default: '' },
    deviceType:  { type: String, enum: ['desktop', 'tablet', 'mobile', 'unknown'], default: 'unknown' },
    browser:     { type: String, default: '' },
    visitorHash: { type: String, default: '' },
    sessionId:   { type: String, default: '' },
    country:     { type: String, default: '' },
    timestamp:   { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

pageVisitSchema.index({ timestamp: -1 });
pageVisitSchema.index({ path: 1, timestamp: -1 });

export default mongoose.model<IPageVisitDocument>('PageVisit', pageVisitSchema);
