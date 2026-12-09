import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IResourceDocument extends Document {
  title: string;
  slug: string;
  description: string;
  category: string;
  type: 'PDF' | 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'BUNDLE';
  includedResourceIds: Types.ObjectId[];
  thumbnailUrl: string;
  pdfUrl: string;
  previewPageLimit: number;
  isPaid: boolean;
  price: number;
  pricing: {
    isFree: boolean;
    oldPrice: number;
    salePrice: number;
    discountPercent: number;
    autoCalculateDiscount: boolean;
    currency: string;
  };
  labels: {
    bestSeller: boolean;
    hotSelling: boolean;
    isNew: boolean;
    recommended: boolean;
  };
  isPublished: boolean;
  isFeatured: boolean;
  tags: string[];
  displayOrder: number;
  averageRating: number;
  reviewCount: number;
  fullDescription: string;
  level: string;
  duration: string;
  lessonCount: number;
  whatYouWillLearn: string[];
  curriculum: Array<{ sectionTitle: string; lessons: string[] }>;
  requirements: string[];
  targetAudience: string[];
  ownerId: Types.ObjectId | null;
  /** Publisher resources: which affiliates may promote it. DGH's own resources are open to all affiliates. */
  affiliatePromotion: { mode: 'none' | 'all' | 'selected'; affiliateIds: Types.ObjectId[] };
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const resourceSchema = new Schema<IResourceDocument>(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: [
        'Interview Questions',
        'Certification Questions',
        'Useful Resources',
        'Multiple Choice Practice',
        'Short Answer / Flashcards',
      ],
    },
    type: {
      type: String,
      required: [true, 'Resource type is required'],
      enum: ['PDF', 'MULTIPLE_CHOICE', 'SHORT_ANSWER', 'BUNDLE'],
    },
    includedResourceIds: [{ type: Schema.Types.ObjectId, ref: 'Resource' }],
    thumbnailUrl:     { type: String, trim: true, default: '' },
    pdfUrl:           { type: String, trim: true, default: '' },
    previewPageLimit: { type: Number, default: 2, min: 0 },
    isPaid:           { type: Boolean, default: false },
    price:            { type: Number, default: 0, min: 0 },
    pricing: {
      isFree:                { type: Boolean, default: false },
      oldPrice:              { type: Number, default: 0, min: 0 },
      salePrice:             { type: Number, default: 0, min: 0 },
      discountPercent:       { type: Number, default: 0, min: 0, max: 100 },
      autoCalculateDiscount: { type: Boolean, default: true },
      currency:              { type: String, default: 'USD', trim: true },
    },
    labels: {
      bestSeller:  { type: Boolean, default: false },
      hotSelling:  { type: Boolean, default: false },
      isNew:       { type: Boolean, default: false },
      recommended: { type: Boolean, default: false },
    },
    isPublished:      { type: Boolean, default: false },
    isFeatured:       { type: Boolean, default: false },
    tags:             [{ type: String, trim: true }],
    displayOrder:     { type: Number, default: 0 },
    averageRating:    { type: Number, default: 0, min: 0, max: 5 },
    reviewCount:      { type: Number, default: 0, min: 0 },
    fullDescription:  { type: String, maxlength: 5000, trim: true, default: '' },
    level:            { type: String, enum: ['Beginner → Intermediate', 'Intermediate → Advanced', 'All Levels'], default: 'All Levels' },
    duration:         { type: String, trim: true, default: '' },
    lessonCount:      { type: Number, default: 0, min: 0 },
    whatYouWillLearn: [{ type: String, trim: true }],
    curriculum: [{
      sectionTitle: { type: String, trim: true },
      lessons:      [{ type: String, trim: true }],
    }],
    requirements:   [{ type: String, trim: true }],
    targetAudience: [{ type: String, trim: true }],
    ownerId: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null, index: true },
    affiliatePromotion: {
      mode:         { type: String, enum: ['none', 'all', 'selected'], default: 'none' },
      affiliateIds: [{ type: Schema.Types.ObjectId, ref: 'AdminUser' }],
    },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

resourceSchema.pre('validate', function (next) {
  if (!this.slug && this.title) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  next();
});

// Public catalog: published resources in display order.
resourceSchema.index({ isPublished: 1, displayOrder: 1, createdAt: -1 });

export default mongoose.model<IResourceDocument>('Resource', resourceSchema);
