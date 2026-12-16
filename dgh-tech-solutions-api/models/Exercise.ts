import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * Hands-on coding exercise. Every runtime here executes in the learner's browser
 * (no code ever runs on the server), so tests are sent to the client and grading
 * is client-side: fine for practice, not for certification.
 *
 * - javascript / typescript: files run in a Web Worker; tests are JavaScript.
 * - python: files run in Pyodide (WebAssembly) in a Web Worker; tests are Python. NumPy, pandas,
 *   Matplotlib and scikit-learn can be imported (the client serves them; see py-packages.json).
 * - web / react: files render in a sandboxed iframe; tests are JavaScript run
 *   against the rendered page (document, window).
 * - sql: PostgreSQL (PGlite, WebAssembly) in a Web Worker. `setupSql` creates the
 *   tables/data before the learner's query; tests are JavaScript given the query's
 *   `rows` and an async `query(sql)` for checking the database afterwards.
 * - design: a system design drawn on a canvas (design.json) plus an ungraded write-up
 *   (answer.md). The browser analyses the design (load, latency, availability, single
 *   points of failure); tests are JavaScript assertions over that analysis.
 */
export const EXERCISE_RUNTIMES = ['javascript', 'typescript', 'python', 'web', 'react', 'sql', 'design'] as const;
export type ExerciseRuntime = typeof EXERCISE_RUNTIMES[number];
export const EXERCISE_LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
export type ExerciseAccess = 'free' | 'enrolled';

/** File names allowed per runtime (the editor shows one tab per starter file). */
export const RUNTIME_FILE_PATTERN: Record<ExerciseRuntime, RegExp> = {
  javascript: /^[\w-]+\.js$/,
  typescript: /^[\w-]+\.ts$/,
  // input.txt: the lines a program's input() calls read, as if the learner typed them.
  // .csv: data files a program reads (pandas.read_csv('sales.csv')).
  python:     /^(?:[\w-]+\.(?:py|csv)|input\.txt)$/,
  web:        /^[\w-]+\.(html|css|js)$/,
  react:      /^[\w-]+\.(jsx|tsx|css)$/,
  sql:        /^[\w-]+\.sql$/,
  design:     /^(?:design\.json|answer\.md)$/,
};

/**
 * Block types a design.json may use. Keep in sync with the client's catalogue
 * (hands-on/runtime/design/catalog.ts).
 */
export const DESIGN_BLOCK_TYPES = [
  'client', 'cdn', 'loadBalancer', 'apiGateway', 'appServer', 'worker', 'realtimeGateway', 'authService', 'idService',
  'cache', 'sqlDatabase', 'nosqlStore', 'objectStorage', 'searchIndex', 'queue', 'scheduler', 'externalService',
  'monitoring', 'secretsManager', 'llmApi', 'gpuModelServer', 'modelGateway', 'semanticCache', 'embeddingService',
  'vectorDatabase', 'reranker', 'guardrails', 'agentOrchestrator', 'featureStore', 'modelRegistry', 'trainingPipeline',
  'evaluationPipeline',
] as const;
export const MAX_DESIGN_BLOCKS = 60;
export const MAX_DESIGN_CONNECTIONS = 120;

/**
 * Problem with a design.json file, or null when it's fine. The client is the real editor; this
 * only stops broken or oversized files being stored.
 */
export function designFileProblem(content: string): string | null {
  if (!content.trim()) return null;
  let doc: any;
  try { doc = JSON.parse(content); } catch { return 'design.json is not valid JSON.'; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'design.json must be an object.';
  const nodes = doc.nodes ?? [], edges = doc.edges ?? [];
  if (!Array.isArray(nodes) || !Array.isArray(edges)) return 'design.json needs "nodes" and "edges" lists.';
  if (nodes.length > MAX_DESIGN_BLOCKS) return `A design can have at most ${MAX_DESIGN_BLOCKS} blocks.`;
  if (edges.length > MAX_DESIGN_CONNECTIONS) return `A design can have at most ${MAX_DESIGN_CONNECTIONS} connections.`;
  const ids = new Set<string>();
  for (const n of nodes) {
    if (!n || typeof n.id !== 'string' || !n.id || n.id.length > 60) return 'Every block needs a short id.';
    if (!(DESIGN_BLOCK_TYPES as readonly string[]).includes(n.type)) return `"${String(n.type).slice(0, 40)}" is not a known block type.`;
    if (ids.has(n.id)) return `Two blocks share the id "${n.id}".`;
    ids.add(n.id);
  }
  for (const e of edges) {
    if (!e || !ids.has(e.from) || !ids.has(e.to)) return 'A connection points at a block that doesn\'t exist.';
  }
  return null;
}

export const MAX_FILES = 6;
export const MAX_FILE_CHARS = 50_000;

export interface IExerciseFile { name: string; content: string; }
export interface IExerciseTest { name: string; code: string; }

export interface IExerciseDocument extends Document {
  title: string;
  slug: string;
  summary: string;
  instructions: string;
  runtime: ExerciseRuntime;
  level: typeof EXERCISE_LEVELS[number];
  estimatedMinutes: number;
  tags: string[];
  starterFiles: IExerciseFile[];
  solutionFiles: IExerciseFile[];
  tests: IExerciseTest[];
  hints: string[];
  /** SQL exercises: statements that create the tables and sample data before each run. */
  setupSql: string;
  access: ExerciseAccess;
  courseId: Types.ObjectId | null;
  /** Folder (ExerciseFolder) this exercise belongs to; `level` picks the folder level. */
  folderId: Types.ObjectId | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const fileSchema = new Schema<IExerciseFile>(
  {
    name:    { type: String, required: true, trim: true, maxlength: 60 },
    content: { type: String, default: '', maxlength: MAX_FILE_CHARS },
  },
  { _id: false }
);

const testSchema = new Schema<IExerciseTest>(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    code: { type: String, required: true, maxlength: 10_000 },
  },
  { _id: false }
);

export function slugify(s: string): string {
  return String(s ?? '').toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
    .slice(0, 80);
}

const exerciseSchema = new Schema<IExerciseDocument>(
  {
    title:            { type: String, required: true, trim: true, maxlength: 140 },
    slug:             { type: String, unique: true, trim: true, lowercase: true },
    summary:          { type: String, default: '', trim: true, maxlength: 300 },
    instructions:     { type: String, default: '', maxlength: 20_000 },
    runtime:          { type: String, enum: EXERCISE_RUNTIMES, required: true },
    level:            { type: String, enum: EXERCISE_LEVELS, default: 'Beginner' },
    estimatedMinutes: { type: Number, default: 10, min: 1, max: 600 },
    tags:             { type: [String], default: [] },
    starterFiles:     { type: [fileSchema], default: [] },
    solutionFiles:    { type: [fileSchema], default: [] },
    tests:            { type: [testSchema], default: [] },
    hints:            { type: [String], default: [] },
    setupSql:         { type: String, default: '', maxlength: MAX_FILE_CHARS },
    access:           { type: String, enum: ['free', 'enrolled'], default: 'free' },
    courseId:         { type: Schema.Types.ObjectId, ref: 'Course', default: null, index: true },
    folderId:         { type: Schema.Types.ObjectId, ref: 'ExerciseFolder', default: null, index: true },
    isPublished:      { type: Boolean, default: false },
    sortOrder:        { type: Number, default: 0 },
  },
  { timestamps: true }
);

exerciseSchema.index({ isPublished: 1, sortOrder: 1 });

exerciseSchema.pre('validate', function () {
  if (this.isModified('slug') && this.slug) this.slug = slugify(this.slug);
  if (!this.slug) this.slug = slugify(this.title) || `exercise-${String(this._id).slice(-8)}`;

  // invalidate() makes save() fail with a normal ValidationError (→ 400 in errorHandler).
  const pattern = RUNTIME_FILE_PATTERN[this.runtime];
  const names = this.starterFiles.map(f => f.name);
  if (!names.length) this.invalidate('starterFiles', 'At least one starter file is required.');
  else if (names.length > MAX_FILES) this.invalidate('starterFiles', `At most ${MAX_FILES} files are allowed.`);
  else if (new Set(names).size !== names.length) this.invalidate('starterFiles', 'File names must be unique.');
  const bad = pattern && [...names, ...this.solutionFiles.map(f => f.name)].find(n => !pattern.test(n));
  if (bad) this.invalidate('starterFiles', `"${bad}" is not a valid file name for a ${this.runtime} exercise.`);
  if (this.access === 'enrolled' && !this.courseId) this.invalidate('courseId', 'Choose a course for an enrolled-only exercise.');
  if (this.runtime === 'design') {
    for (const f of [...this.starterFiles, ...this.solutionFiles].filter(f => f.name === 'design.json')) {
      const problem = designFileProblem(f.content);
      if (problem) { this.invalidate('starterFiles', problem); break; }
    }
  }
});

export default mongoose.model<IExerciseDocument>('Exercise', exerciseSchema);
