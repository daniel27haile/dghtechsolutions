import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * A course can be offered in one or both learning formats:
 *  - Self-paced: on-demand access, single price.
 *  - Live:       instructor-led online classes run as dated cohorts with seat limits.
 * Prices of 0 mean the format is free.
 */

export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';
export type CohortStatus = 'OPEN' | 'CLOSED';

export interface ICohort {
  _id: Types.ObjectId;
  label: string;          // e.g. "January 2027 Weekend Batch"
  startDate: Date;
  endDate?: Date | null;
  schedule: string;       // e.g. "Sat & Sun · 9:00–11:00 AM"
  timezone: string;       // e.g. "PT"
  seatsTotal: number;     // 0 = unlimited
  seatsTaken: number;
  status: CohortStatus;
  meetingUrl: string;     // private — only returned to enrolled learners
}

export interface ILesson {
  _id: Types.ObjectId;
  title: string;
  duration: string;       // free-form, e.g. "12 min"
  isPreview: boolean;
  videoUrl: string;       // private unless isPreview
  content: string;        // private unless isPreview — plain text / notes
  resourceId: Types.ObjectId | null;  // optional linked study resource (quiz, flashcards, PDF)
}

export interface IModule {
  _id: Types.ObjectId;
  title: string;
  summary: string;
  lessons: ILesson[];
}

export interface ICourseDocument extends Document {
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  category: string;
  level: CourseLevel;
  language: string;
  thumbnailUrl: string;
  tags: string[];
  outcomes: string[];
  requirements: string[];
  audience: string[];
  tools: string[];
  curriculum: IModule[];
  instructor: {
    name: string;
    title: string;
    bio: string;
    avatarUrl: string;
    linkedinUrl: string;
  };
  faqs: { question: string; answer: string }[];
  certificate: boolean;
  selfPaced: {
    enabled: boolean;
    price: number;
    salePrice: number | null;
    durationHours: number;
    lessonCount: number;
    accessDays: number;     // 0 = lifetime
    includes: string[];
  };
  live: {
    enabled: boolean;
    price: number;
    salePrice: number | null;
    durationWeeks: number;
    sessionsPerWeek: number;
    sessionLength: string;  // e.g. "2 hours"
    includes: string[];
    cohorts: Types.DocumentArray<ICohort & Document>;
  };
  isFeatured: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

// Lessons and modules carry stable _ids so learner progress survives reordering/edits.
const lessonSchema = new Schema<ILesson>({
  title:      { type: String, required: true, trim: true, maxlength: 200 },
  duration:   { type: String, default: '', maxlength: 30 },
  isPreview:  { type: Boolean, default: false },
  videoUrl:   { type: String, default: '', trim: true, maxlength: 500 },
  content:    { type: String, default: '', maxlength: 20000 },
  resourceId: { type: Schema.Types.ObjectId, ref: 'Resource', default: null },
});

const moduleSchema = new Schema<IModule>({
  title:   { type: String, required: true, trim: true, maxlength: 200 },
  summary: { type: String, default: '', maxlength: 600 },
  lessons: { type: [lessonSchema], default: [] },
});

const cohortSchema = new Schema<ICohort>({
  label:      { type: String, required: true, trim: true, maxlength: 120 },
  startDate:  { type: Date, required: true },
  endDate:    { type: Date, default: null },
  schedule:   { type: String, default: '', maxlength: 120 },
  timezone:   { type: String, default: 'PT', maxlength: 20 },
  seatsTotal: { type: Number, default: 0, min: 0 },
  seatsTaken: { type: Number, default: 0, min: 0 },
  status:     { type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' },
  meetingUrl: { type: String, default: '', trim: true, maxlength: 500 },
});

const courseSchema = new Schema<ICourseDocument>(
  {
    title:        { type: String, required: [true, 'Course title is required'], trim: true, maxlength: 160 },
    slug:         { type: String, unique: true, trim: true, lowercase: true },
    subtitle:     { type: String, default: '', maxlength: 300 },
    description:  { type: String, default: '', maxlength: 8000 },
    category:     { type: String, default: 'General', trim: true, maxlength: 60 },
    level:        { type: String, enum: ['Beginner', 'Intermediate', 'Advanced', 'All Levels'], default: 'All Levels' },
    language:     { type: String, default: 'English', maxlength: 40 },
    thumbnailUrl: { type: String, default: '' },
    tags:         { type: [String], default: [] },
    outcomes:     { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    audience:     { type: [String], default: [] },
    tools:        { type: [String], default: [] },
    curriculum:   { type: [moduleSchema], default: [] },
    instructor: {
      name:        { type: String, default: '' },
      title:       { type: String, default: '' },
      bio:         { type: String, default: '', maxlength: 2000 },
      avatarUrl:   { type: String, default: '' },
      linkedinUrl: { type: String, default: '' },
    },
    faqs: {
      type: [new Schema({
        question: { type: String, required: true, maxlength: 300 },
        answer:   { type: String, required: true, maxlength: 2000 },
      }, { _id: false })],
      default: [],
    },
    certificate: { type: Boolean, default: true },
    selfPaced: {
      enabled:       { type: Boolean, default: true },
      price:         { type: Number, default: 0, min: 0 },
      salePrice:     { type: Number, default: null, min: 0 },
      durationHours: { type: Number, default: 0, min: 0 },
      lessonCount:   { type: Number, default: 0, min: 0 },
      accessDays:    { type: Number, default: 0, min: 0 },
      includes:      { type: [String], default: [] },
    },
    live: {
      enabled:         { type: Boolean, default: false },
      price:           { type: Number, default: 0, min: 0 },
      salePrice:       { type: Number, default: null, min: 0 },
      durationWeeks:   { type: Number, default: 0, min: 0 },
      sessionsPerWeek: { type: Number, default: 0, min: 0 },
      sessionLength:   { type: String, default: '' },
      includes:        { type: [String], default: [] },
      cohorts:         { type: [cohortSchema], default: [] },
    },
    isFeatured:  { type: Boolean, default: false },
    isPublished: { type: Boolean, default: false },
    sortOrder:   { type: Number, default: 0 },
  },
  { timestamps: true }
);

courseSchema.index({ isPublished: 1, sortOrder: 1 });
courseSchema.index({ category: 1 });
courseSchema.index({ title: 'text', subtitle: 'text', tags: 'text' });
courseSchema.index({ 'curriculum.lessons.resourceId': 1 });

export function slugify(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * The slug is the course's public URL and is referenced by learners' enrollments,
 * so it is only generated when missing; renaming a course keeps its URL. An
 * admin-entered slug is normalized to the same URL-safe format.
 */
courseSchema.pre('save', function (next) {
  if (this.isModified('slug') && this.slug) this.slug = slugify(this.slug);
  if (!this.slug) this.slug = slugify(this.title) || `course-${String(this._id).slice(-8)}`;
  next();
});

/** Effective price for a format (sale price wins when set and lower). */
export function effectivePrice(fmt: { price: number; salePrice?: number | null }): number {
  if (fmt.salePrice != null && fmt.salePrice >= 0 && fmt.salePrice < fmt.price) return fmt.salePrice;
  return fmt.price ?? 0;
}

export type PricingType = 'free' | 'paid';

/** Pricing type of one format offering (null when the format is not offered). */
export function offeringPricing(fmt: { enabled: boolean; price: number; salePrice?: number | null }): PricingType | null {
  if (!fmt?.enabled) return null;
  return effectivePrice(fmt) <= 0 ? 'free' : 'paid';
}

/**
 * Course-level pricing summary. Free/Paid is independent of learning format:
 * each offered format is free (price 0) or paid; "mixed" means one of each.
 */
export function coursePricing(c: any): { selfPaced: PricingType | null; live: PricingType | null; type: PricingType | 'mixed' } {
  const sp = offeringPricing(c.selfPaced);
  const lv = offeringPricing(c.live);
  const set = new Set([sp, lv].filter(Boolean));
  return { selfPaced: sp, live: lv, type: set.size === 2 ? 'mixed' : ([...set][0] as PricingType) ?? 'paid' };
}

export default mongoose.model<ICourseDocument>('Course', courseSchema);
