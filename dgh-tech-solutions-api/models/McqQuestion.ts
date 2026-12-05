import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMcqQuestionDocument extends Document {
  resourceId: Types.ObjectId;
  question: string;
  choices: { A: string; B: string; C: string; D: string };
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  order: number;
  phase: 1 | 2;
  createdAt: Date;
  updatedAt: Date;
}

const mcqQuestionSchema = new Schema<IMcqQuestionDocument>(
  {
    resourceId: {
      type: Schema.Types.ObjectId,
      ref: 'Resource',
      required: [true, 'Resource ID is required'],
    },
    question: { type: String, required: [true, 'Question text is required'], trim: true },
    choices: {
      A: { type: String, required: [true, 'Choice A is required'], trim: true },
      B: { type: String, required: [true, 'Choice B is required'], trim: true },
      C: { type: String, required: [true, 'Choice C is required'], trim: true },
      D: { type: String, required: [true, 'Choice D is required'], trim: true },
    },
    correctAnswer: { type: String, required: [true, 'Correct answer is required'], enum: ['A', 'B', 'C', 'D'] },
    explanation: { type: String, trim: true, default: '' },
    order:       { type: Number, default: 0 },
    phase:       { type: Number, enum: [1, 2], default: 1 },
  },
  { timestamps: true }
);

// Quiz content is always loaded per resource in phase/order sequence.
mcqQuestionSchema.index({ resourceId: 1, phase: 1, order: 1 });

export default mongoose.model<IMcqQuestionDocument>('McqQuestion', mcqQuestionSchema);
