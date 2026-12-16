import mongoose, { Schema, Document, Types } from 'mongoose';

export type ExerciseProgressStatus = 'IN_PROGRESS' | 'PASSED';

/** A learner's saved code and result for one exercise. */
export interface IExerciseProgressDocument extends Document {
  userId: Types.ObjectId;
  exerciseId: Types.ObjectId;
  files: { name: string; content: string }[];
  status: ExerciseProgressStatus;
  /** Number of test runs ("Check" presses). Unlocks the solution after a few tries. */
  attempts: number;
  lastResult: { passed: number; total: number } | null;
  passedAt: Date | null;
  /** Opened ahead of its turn from search ("Unlock this question"); see services/exerciseFolders earlyUnlockState. */
  unlockedEarly: boolean;
  /** When it was opened early (starts or joins a 24-hour unlock window). Older rows fall back to createdAt. */
  unlockedEarlyAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const resultSchema = new Schema({ passed: Number, total: Number }, { _id: false });
const fileSchema = new Schema({ name: String, content: String }, { _id: false });

const progressSchema = new Schema<IExerciseProgressDocument>(
  {
    userId:     { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true, index: true },
    files:      { type: [fileSchema], default: [] },
    status:     { type: String, enum: ['IN_PROGRESS', 'PASSED'], default: 'IN_PROGRESS' },
    attempts:   { type: Number, default: 0, min: 0 },
    lastResult: { type: resultSchema, default: null },
    passedAt:   { type: Date, default: null },
    unlockedEarly: { type: Boolean, default: false },
    unlockedEarlyAt: { type: Date, default: null },
  },
  { timestamps: true }
);

progressSchema.index({ userId: 1, exerciseId: 1 }, { unique: true });

export default mongoose.model<IExerciseProgressDocument>('ExerciseProgress', progressSchema);
