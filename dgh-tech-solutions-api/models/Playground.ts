import mongoose, { Schema, Document, Types } from 'mongoose';
import { EXERCISE_RUNTIMES, ExerciseRuntime, MAX_FILE_CHARS } from './Exercise';

/**
 * A learner's own code playground: free-form code in one runtime plus their notes
 * (e.g. the question they're practising). Code runs in the browser like exercises.
 * Each runtime has a fixed set of files, matching the client templates.
 */
export const PLAYGROUND_FILES: Record<ExerciseRuntime, string[]> = {
  javascript: ['main.js'],
  typescript: ['main.ts'],
  python:     ['main.py'],
  web:        ['index.html', 'styles.css', 'script.js'],
  react:      ['App.jsx', 'styles.css'],
  sql:        ['schema.sql', 'query.sql'],
};
export const MAX_PLAYGROUNDS_PER_USER = 50;

export interface IPlaygroundDocument extends Document {
  userId: Types.ObjectId;
  title: string;
  runtime: ExerciseRuntime;
  files: { name: string; content: string }[];
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const fileSchema = new Schema(
  { name: { type: String, required: true }, content: { type: String, default: '', maxlength: MAX_FILE_CHARS } },
  { _id: false },
);

const playgroundSchema = new Schema<IPlaygroundDocument>(
  {
    userId:  { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title:   { type: String, trim: true, default: 'Untitled playground', maxlength: 100 },
    runtime: { type: String, enum: EXERCISE_RUNTIMES, required: true },
    files:   { type: [fileSchema], default: [] },
    notes:   { type: String, default: '', maxlength: 5000 },
  },
  { timestamps: true }
);

playgroundSchema.index({ userId: 1, updatedAt: -1 });

playgroundSchema.pre('validate', function (next) {
  const allowed = PLAYGROUND_FILES[this.runtime] ?? [];
  const names = this.files.map(f => f.name);
  if (names.some(n => !allowed.includes(n)) || new Set(names).size !== names.length) {
    this.invalidate('files', `Files for a ${this.runtime} playground must be: ${allowed.join(', ')}.`);
  }
  if (!this.title?.trim()) this.title = 'Untitled playground';
  next();
});

export default mongoose.model<IPlaygroundDocument>('Playground', playgroundSchema);
