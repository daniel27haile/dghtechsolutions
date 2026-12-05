import mongoose, { Schema, Document } from 'mongoose';

export interface ISiteContentDocument extends Document {
  key: string;
  data: any;
  createdAt: Date;
  updatedAt: Date;
}

const siteContentSchema = new Schema<ISiteContentDocument>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    data: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model<ISiteContentDocument>('SiteContent', siteContentSchema);
