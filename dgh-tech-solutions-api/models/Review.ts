import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IReviewDocument extends Document {
  userId: Types.ObjectId;
  resourceId: Types.ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReviewDocument>(
  {
    userId:     { type: Schema.Types.ObjectId, ref: 'User',     required: true },
    resourceId: { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
    rating:     { type: Number, required: true, min: 1, max: 5 },
    comment:    { type: String, maxlength: 2000, trim: true, default: '' },
  },
  { timestamps: true }
);

reviewSchema.index({ userId: 1, resourceId: 1 }, { unique: true });

export default mongoose.model<IReviewDocument>('Review', reviewSchema);
