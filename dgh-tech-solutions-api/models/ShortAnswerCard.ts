import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IShortAnswerCardDocument extends Document {
  resourceId: Types.ObjectId;
  question: string;
  answer: string;
  explanation: string;
  order: number;
  phase: 1 | 2;
  createdAt: Date;
  updatedAt: Date;
}

const shortAnswerCardSchema = new Schema<IShortAnswerCardDocument>(
  {
    resourceId:  { type: Schema.Types.ObjectId, ref: 'Resource', required: [true, 'Resource ID is required'] },
    question:    { type: String, required: [true, 'Question is required'], trim: true },
    answer:      { type: String, required: [true, 'Answer is required'], trim: true },
    explanation: { type: String, trim: true, default: '' },
    order:       { type: Number, default: 0 },
    phase:       { type: Number, enum: [1, 2], default: 1 },
  },
  { timestamps: true }
);

// Flashcards are always loaded per resource in phase/order sequence.
shortAnswerCardSchema.index({ resourceId: 1, phase: 1, order: 1 });

export default mongoose.model<IShortAnswerCardDocument>('ShortAnswerCard', shortAnswerCardSchema);
