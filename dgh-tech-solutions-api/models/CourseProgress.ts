import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ICourseProgressDocument extends Document {
  userId: Types.ObjectId;
  resourceId: Types.ObjectId;
  completedItemIds: string[];
  currentItemId: string | null;
  progressPercentage: number;
  status: 'not_started' | 'in_progress' | 'completed';
  startedAt: Date | null;
  lastAccessedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const courseProgressSchema = new Schema<ICourseProgressDocument>(
  {
    userId:     { type: Schema.Types.ObjectId, ref: 'User',     required: true, index: true },
    resourceId: { type: Schema.Types.ObjectId, ref: 'Resource', required: true, index: true },
    completedItemIds:   [{ type: String }],
    currentItemId:      { type: String, default: null },
    progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
    status: {
      type:    String,
      enum:    ['not_started', 'in_progress', 'completed'],
      default: 'not_started',
      index:   true,
    },
    startedAt:      { type: Date, default: null },
    lastAccessedAt: { type: Date, default: null },
    completedAt:    { type: Date, default: null },
  },
  { timestamps: true }
);

courseProgressSchema.index({ userId: 1, resourceId: 1 }, { unique: true });

export default mongoose.model<ICourseProgressDocument>('CourseProgress', courseProgressSchema);
