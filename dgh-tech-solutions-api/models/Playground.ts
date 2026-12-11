import mongoose, { Schema, Document, Types } from 'mongoose';
import { EXERCISE_RUNTIMES, ExerciseRuntime, MAX_FILE_CHARS, designFileProblem } from './Exercise';

/**
 * A learner's own code playground in one runtime. It holds a list of questions they're
 * practising, each with its own notes, code and a "done" tick. Code runs in the browser
 * like exercises. Each runtime has a fixed set of files, matching the client templates.
 *
 * Playgrounds saved before questions existed keep their code in the top-level `files` /
 * `notes`; the controller moves them into "Question 1" the first time they're opened.
 */
export const PLAYGROUND_FILES: Record<ExerciseRuntime, string[]> = {
  javascript: ['main.js'],
  typescript: ['main.ts'],
  python:     ['main.py'],
  web:        ['index.html', 'styles.css', 'script.js'],
  react:      ['App.jsx', 'styles.css'],
  sql:        ['schema.sql', 'query.sql'],
  design:     ['design.json', 'answer.md'],
};
export const MAX_PLAYGROUNDS_PER_USER = 50;
export const MAX_QUESTIONS_PER_PLAYGROUND = 30;

export interface IPlaygroundQuestion {
  _id: Types.ObjectId;
  title: string;
  notes: string;
  files: { name: string; content: string }[];
  done: boolean;
}

export interface IPlaygroundDocument extends Document {
  userId: Types.ObjectId;
  title: string;
  runtime: ExerciseRuntime;
  questions: Types.DocumentArray<IPlaygroundQuestion & mongoose.Types.Subdocument>;
  /** Legacy (pre-questions) code and notes; empty once moved into a question. */
  files: { name: string; content: string }[];
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const fileSchema = new Schema(
  { name: { type: String, required: true }, content: { type: String, default: '', maxlength: MAX_FILE_CHARS } },
  { _id: false },
);

const questionSchema = new Schema<IPlaygroundQuestion>(
  {
    title: { type: String, trim: true, default: 'Question', maxlength: 100 },
    notes: { type: String, default: '', maxlength: 5000 },
    files: { type: [fileSchema], default: [] },
    done:  { type: Boolean, default: false },
  },
);

const playgroundSchema = new Schema<IPlaygroundDocument>(
  {
    userId:  { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title:   { type: String, trim: true, default: 'Untitled playground', maxlength: 100 },
    runtime: { type: String, enum: EXERCISE_RUNTIMES, required: true },
    questions: { type: [questionSchema], default: [] },
    files:   { type: [fileSchema], default: [] },
    notes:   { type: String, default: '', maxlength: 5000 },
  },
  { timestamps: true }
);

playgroundSchema.index({ userId: 1, updatedAt: -1 });

playgroundSchema.pre('validate', function (next) {
  const allowed = PLAYGROUND_FILES[this.runtime] ?? [];
  const badFiles = (files: { name: string }[]) => {
    const names = files.map(f => f.name);
    return names.some(n => !allowed.includes(n)) || new Set(names).size !== names.length;
  };
  const message = `Files for a ${this.runtime} playground must be: ${allowed.join(', ')}.`;
  if (badFiles(this.files)) this.invalidate('files', message);
  if (this.runtime === 'design') {
    const files = [...this.files, ...this.questions.flatMap(q => q.files)].filter(f => f.name === 'design.json');
    const problem = files.map(f => designFileProblem(f.content)).find(Boolean);
    if (problem) this.invalidate('files', problem);
  }
  this.questions.forEach((q, i) => {
    if (badFiles(q.files)) this.invalidate(`questions.${i}.files`, message);
    if (!q.title?.trim()) q.title = `Question ${i + 1}`;
  });
  if (this.questions.length > MAX_QUESTIONS_PER_PLAYGROUND) {
    this.invalidate('questions', `A playground can hold up to ${MAX_QUESTIONS_PER_PLAYGROUND} questions.`);
  }
  if (!this.title?.trim()) this.title = 'Untitled playground';
  next();
});

export default mongoose.model<IPlaygroundDocument>('Playground', playgroundSchema);
