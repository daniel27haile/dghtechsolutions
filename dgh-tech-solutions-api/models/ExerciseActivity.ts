import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * One row per learner per day of hands-on practice. Only "Check" runs count
 * (not plain Run), so the numbers reflect real attempts. `day` is the learner's
 * local calendar date (YYYY-MM-DD) as sent by the browser.
 */
export interface IExerciseActivityDocument extends Document {
  userId: Types.ObjectId;
  day: string;
  checks: number;
  /** Exercises passed for the first time that day. */
  passes: number;
  createdAt: Date;
  updatedAt: Date;
}

const activitySchema = new Schema<IExerciseActivityDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    day:    { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    checks: { type: Number, default: 0, min: 0 },
    passes: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

activitySchema.index({ userId: 1, day: 1 }, { unique: true });

export default mongoose.model<IExerciseActivityDocument>('ExerciseActivity', activitySchema);
