import mongoose, { Schema, Document, Types } from 'mongoose';
import { INQUIRY_TYPES, InquiryType } from '../validation/contactOptions';

export interface IContactMessageDocument extends Document {
  name: string;
  email: string;
  subject: string;
  company: string;
  serviceInterest: string;
  message: string;
  phone: string;
  inquiryType: InquiryType;
  /** Inquiry-specific answers (only the fields relevant to inquiryType are set). */
  details: {
    service?: string;
    courseId?: Types.ObjectId | null;
    courseTitle?: string;
    courseFormat?: string;
    budget?: string;
    timeline?: string;
    teamSize?: string;
    supportTopic?: string;
  };
  userId: Types.ObjectId | null;
  status: 'new' | 'read' | 'replied' | 'archived';
  ipHash: string;
  createdAt: Date;
  updatedAt: Date;
}

const contactMessageSchema = new Schema<IContactMessageDocument>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    subject:         { type: String, trim: true, maxlength: [200, 'Subject cannot exceed 200 characters'], default: '' },
    company:         { type: String, trim: true, default: '' },
    serviceInterest: { type: String, trim: true, default: '' },
    message: {
      type: String,
      required: [true, 'Message is required'],
      maxlength: [2000, 'Message cannot exceed 2000 characters'],
    },
    phone:  { type: String, trim: true, default: '' },
    inquiryType: { type: String, enum: INQUIRY_TYPES, default: 'general', index: true },
    details: {
      service:      { type: String, trim: true, maxlength: 200 },
      courseId:     { type: Schema.Types.ObjectId, ref: 'Course', default: null },
      courseTitle:  { type: String, trim: true, maxlength: 200 },
      courseFormat: { type: String, trim: true, maxlength: 40 },
      budget:       { type: String, trim: true, maxlength: 40 },
      timeline:     { type: String, trim: true, maxlength: 40 },
      teamSize:     { type: String, trim: true, maxlength: 20 },
      supportTopic: { type: String, trim: true, maxlength: 60 },
    },
    /** Set when the sender was signed in (context for support/course questions). */
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['new', 'read', 'replied', 'archived'], default: 'new' },
    ipHash: { type: String, default: '' },
  },
  { timestamps: true }
);

contactMessageSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model<IContactMessageDocument>('ContactMessage', contactMessageSchema);
