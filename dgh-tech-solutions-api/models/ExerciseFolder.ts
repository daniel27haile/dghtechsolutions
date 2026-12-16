import mongoose, { Schema, Document } from 'mongoose';
import { EXERCISE_LEVELS, EXERCISE_RUNTIMES, ExerciseRuntime, slugify } from './Exercise';

/**
 * A folder of hands-on exercises for one language, split into three levels that
 * learners work through in order: Easy → Medium → Advanced (stored as the exercise
 * levels Beginner / Intermediate / Advanced).
 *
 * Exercises join a folder through `Exercise.folderId`; their `level` puts them in a
 * level and `sortOrder` orders them inside it. Each level carries its own notes (read
 * before the questions), a short checklist for moving on, and an encouragement
 * message shown when a learner passes every question in it.
 *
 * Exercises in an unpublished folder are hidden from learners, even if the exercise
 * itself is published.
 */
export type FolderLevelKey = typeof EXERCISE_LEVELS[number];

export interface IFolderNote { title: string; content: string; }
export interface IFolderLevel {
  level: FolderLevelKey;
  /** One or two sentences: what this level covers. */
  intro: string;
  /** Lesson notes, read before the questions (mini-Markdown, "## " headings). */
  notes: IFolderNote[];
  /** "Before you move on" self-check (mini-Markdown). */
  checklist: string;
  /** Shown when the learner passes every question in the level. */
  doneMessage: string;
}

/** Library logos a path can show in place of its language logo (client: lang-icon LIBRARY_LOGOS). */
export const FOLDER_ICONS = ['numpy', 'pandas', 'matplotlib', 'scikit-learn'] as const;
export type FolderIcon = typeof FOLDER_ICONS[number];

export interface IExerciseFolderDocument extends Document {
  title: string;
  slug: string;
  runtime: ExerciseRuntime;
  /** Logo shown instead of the runtime's, for a path about one library (e.g. NumPy, run as Python). */
  icon: FolderIcon | '';
  summary: string;
  levels: IFolderLevel[];
  isPublished: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export const MAX_FOLDER_NOTES = 12;

/**
 * Which exercises a folder can hold: its own language, and for a JavaScript folder also
 * "web" (HTML page + script) exercises, because DOM questions need a real page to run in.
 * Keep in sync with the client's folderAcceptsRuntime (core/models/exercise.ts).
 */
export function folderAcceptsRuntime(folderRuntime: ExerciseRuntime, exerciseRuntime: ExerciseRuntime): boolean {
  return folderRuntime === exerciseRuntime || (folderRuntime === 'javascript' && exerciseRuntime === 'web');
}

const noteSchema = new Schema<IFolderNote>(
  {
    title:   { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, default: '', maxlength: 20_000 },
  },
  { _id: false }
);

const levelSchema = new Schema<IFolderLevel>(
  {
    level:       { type: String, enum: EXERCISE_LEVELS, required: true },
    intro:       { type: String, default: '', trim: true, maxlength: 600 },
    notes:       { type: [noteSchema], default: [] },
    checklist:   { type: String, default: '', maxlength: 5000 },
    doneMessage: { type: String, default: '', trim: true, maxlength: 600 },
  },
  { _id: false }
);

const folderSchema = new Schema<IExerciseFolderDocument>(
  {
    title:       { type: String, required: true, trim: true, maxlength: 140 },
    slug:        { type: String, unique: true, trim: true, lowercase: true },
    runtime:     { type: String, enum: EXERCISE_RUNTIMES, required: true },
    icon:        { type: String, enum: ['', ...FOLDER_ICONS], default: '' },
    summary:     { type: String, default: '', trim: true, maxlength: 300 },
    levels:      { type: [levelSchema], default: [] },
    isPublished: { type: Boolean, default: false },
    sortOrder:   { type: Number, default: 0 },
  },
  { timestamps: true }
);

folderSchema.index({ isPublished: 1, sortOrder: 1 });

folderSchema.pre('validate', function () {
  if (this.isModified('slug') && this.slug) this.slug = slugify(this.slug);
  if (!this.slug) this.slug = slugify(this.title) || `folder-${String(this._id).slice(-8)}`;

  // Always exactly one entry per level, in Easy → Medium → Advanced order.
  // (Reassigning a path clears its validation errors, so invalidate after reassigning.)
  const given = new Map((this.levels ?? []).map(l => [l.level, l]));
  const duplicated = given.size !== (this.levels ?? []).length;
  this.levels = EXERCISE_LEVELS.map(level => given.get(level) ?? ({ level, intro: '', notes: [], checklist: '', doneMessage: '' } as IFolderLevel));
  if (duplicated) this.invalidate('levels', 'Each level can appear only once.');
  if (this.levels.some(l => (l.notes ?? []).length > MAX_FOLDER_NOTES)) this.invalidate('levels', `A level can have at most ${MAX_FOLDER_NOTES} notes.`);
});

export default mongoose.model<IExerciseFolderDocument>('ExerciseFolder', folderSchema);
