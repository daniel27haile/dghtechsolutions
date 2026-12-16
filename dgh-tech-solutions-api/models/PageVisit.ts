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
    // No longer written: only deviceType/browser (derived from it) are ever read. Older rows
    // still have it. Kept in the schema so those rows stay valid.
    userAgent:   { type: String, default: '' },
    deviceType:  { type: String, enum: ['desktop', 'tablet', 'mobile', 'unknown'], default: 'unknown' },
    browser:     { type: String, default: '' },
    visitorHash: { type: String, default: '' },
    sessionId:   { type: String, default: '' },   // no longer written (only older rows have it)
    country:     { type: String, default: '' },
    timestamp:   { type: Date, default: Date.now },
  },
  { timestamps: false }
);

// One timestamp index (the field used to carry `index: true` as well, which built a second,
// identical index). On a 512 MB Atlas M0, every index counts towards the storage limit.
pageVisitSchema.index({ timestamp: -1 });
pageVisitSchema.index({ path: 1, timestamp: -1 });

export default mongoose.model<IPageVisitDocument>('PageVisit', pageVisitSchema);
