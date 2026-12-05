import mongoose, { Schema, Document, Types } from 'mongoose';

export type EnrollmentFormat = 'SELF_PACED' | 'LIVE';
export type EnrollmentStatus = 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'REFUNDED';

export interface IEnrollmentDocument extends Document {
  userId: Types.ObjectId;
  userEmail: string;
  userName: string;
  courseId: Types.ObjectId;
  courseTitle: string;
  courseSlug: string;
  format: EnrollmentFormat;
  cohortId: Types.ObjectId | null;
  cohortLabel: string;
  cohortStartDate: Date | null;
  status: EnrollmentStatus;
  amount: number;
  currency: string;
  stripeSessionId: string;
  stripePaymentIntentId: string;
  activatedAt: Date | null;
  // Learning progress (per enrollment). Lesson ids reference Course.curriculum[].lessons[]._id
  completedLessonIds: string[];
  lastLessonId: string;
  progressPercent: number;
  lastAccessedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const enrollmentSchema = new Schema<IEnrollmentDocument>(
  {
    userId:                { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userEmail:             { type: String, default: '' },
    userName:              { type: String, default: '' },
    courseId:              { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    courseTitle:           { type: String, default: '' },
    courseSlug:            { type: String, default: '' },
    format:                { type: String, enum: ['SELF_PACED', 'LIVE'], required: true },
    cohortId:              { type: Schema.Types.ObjectId, default: null },
    cohortLabel:           { type: String, default: '' },
    cohortStartDate:       { type: Date, default: null },
    status:                { type: String, enum: ['PENDING', 'ACTIVE', 'CANCELLED', 'REFUNDED'], default: 'PENDING' },
    amount:                { type: Number, default: 0, min: 0 },
    currency:              { type: String, default: 'USD' },
    stripeSessionId:       { type: String, default: '' },
    stripePaymentIntentId: { type: String, default: '' },
    activatedAt:           { type: Date, default: null },
    completedLessonIds:    { type: [String], default: [] },
    lastLessonId:          { type: String, default: '' },
    progressPercent:       { type: Number, default: 0, min: 0, max: 100 },
    lastAccessedAt:        { type: Date, default: null },
    completedAt:           { type: Date, default: null },
  },
  { timestamps: true }
);

// One enrollment per user, course and format (a pending one is reused on retry).
enrollmentSchema.index({ userId: 1, courseId: 1, format: 1 }, { unique: true });
enrollmentSchema.index({ stripeSessionId: 1 });
enrollmentSchema.index({ stripePaymentIntentId: 1 });

export default mongoose.model<IEnrollmentDocument>('Enrollment', enrollmentSchema);
