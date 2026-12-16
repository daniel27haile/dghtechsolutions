import mongoose, { Schema, Document, Types } from 'mongoose';

export type AnnouncementStatus = 'sending' | 'sent' | 'failed';

export interface IAnnouncement extends Document {
  subject: string;
  body: string;
  status: AnnouncementStatus;
  /** Subscribers when the send started. */
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  /** Progress checkpoint: recipients are sent in _id order, so a restart resumes after this one. */
  lastUserId?: Types.ObjectId;
  lastError?: string;
  createdBy: Types.ObjectId;
  createdByName?: string;
  startedAt: Date;
  finishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    subject:        { type: String, required: true, trim: true, maxlength: 150 },
    body:           { type: String, required: true, maxlength: 20000 },
    status:         { type: String, enum: ['sending', 'sent', 'failed'], default: 'sending', index: true },
    recipientCount: { type: Number, default: 0 },
    sentCount:      { type: Number, default: 0 },
    failedCount:    { type: Number, default: 0 },
    lastUserId:     { type: Schema.Types.ObjectId },
    lastError:      { type: String, maxlength: 500 },
    createdBy:      { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    createdByName:  { type: String },
    startedAt:      { type: Date, default: Date.now },
    finishedAt:     { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model<IAnnouncement>('Announcement', announcementSchema);
