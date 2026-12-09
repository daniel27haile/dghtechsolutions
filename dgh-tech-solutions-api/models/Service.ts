import mongoose, { Schema, Document } from 'mongoose';

export interface IServiceDocument extends Document {
  title: string;
  shortDescription: string;
  features: string[];
  isPublished: boolean;
  sortOrder: number;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

const serviceSchema = new Schema<IServiceDocument>(
  {
    title: {
      type: String,
      required: [true, 'Service title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    shortDescription: {
      type: String,
      required: [true, 'Short description is required'],
      maxlength: [300, 'Short description cannot exceed 300 characters'],
    },
    features:        { type: [String], default: [] },
    isPublished:     { type: Boolean, default: false },
    sortOrder:       { type: Number, default: 0 },
    slug:            { type: String, unique: true, trim: true, lowercase: true },
  },
  { timestamps: true }
);

serviceSchema.pre('save', function (next) {
  if (this.isModified('title') || !this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  next();
});

export default mongoose.model<IServiceDocument>('Service', serviceSchema);
