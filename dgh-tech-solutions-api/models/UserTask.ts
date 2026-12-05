import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUserTaskDocument extends Document {
  userId: Types.ObjectId;
  title: string;
  details?: string;
  dueDate?: Date;
  /** Optional time of day on dueDate, "HH:mm" (24h, learner's local time). */
  dueTime?: string;
  completed: boolean;
  completedAt?: Date;
  jobApplicationId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const userTaskSchema = new Schema<IUserTaskDocument>(
  {
    userId:           { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title:            { type: String, required: true, trim: true, maxlength: 200 },
    details:          { type: String, trim: true, maxlength: 2000 },
    dueDate:          { type: Date },
    dueTime:          { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    completed:        { type: Boolean, default: false },
    completedAt:      { type: Date },
    jobApplicationId: { type: Schema.Types.ObjectId, ref: 'JobApplication' },
  },
  { timestamps: true }
);

userTaskSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model<IUserTaskDocument>('UserTask', userTaskSchema);
