import mongoose, { Schema, Document, Types } from 'mongoose';
import { ROUND_STATUSES, ROUND_TYPES, STORED_STAGES } from '../services/applicationStages';

export interface IInterviewRound {
  _id?: Types.ObjectId;
  date: Date;
  /** "HH:mm", optional. */
  time?: string;
  type?: typeof ROUND_TYPES[number];
  /** scheduled → completed / cancelled. Older rounds have none (see applicationStages). */
  status?: typeof ROUND_STATUSES[number];
  /** Known after the interview. */
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  questions: string;
  outcome?: string;
  lessonsLearned?: string;
}

export interface IFollowUp {
  _id?: Types.ObjectId;
  recruiterName?: string;
  recruiterEmail?: string;
  contactMethod?: string;
  date: Date;
  notes?: string;
  futureFollowUpDate?: Date;
}

export type ApplicationStatus = typeof STORED_STAGES[number];

export interface IJobApplicationDocument extends Document {
  userId: Types.ObjectId;
  company: string;
  jobTitle: string;
  jobId?: string;
  description?: string;
  applicationDate?: Date;
  status: ApplicationStatus;
  notes?: string;
  interviewRounds: Types.DocumentArray<IInterviewRound & Document>;
  followUps: Types.DocumentArray<IFollowUp & Document>;
  createdAt: Date;
  updatedAt: Date;
}

const interviewRoundSchema = new Schema<IInterviewRound>(
  {
    date:           { type: Date, required: true },
    time:           { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    type:           { type: String, enum: ROUND_TYPES },
    // No default: older rounds without a status are inferred from their date when read.
    status:         { type: String, enum: ROUND_STATUSES },
    difficulty:     { type: String, enum: ['Easy', 'Medium', 'Hard'] },
    // Optional: an upcoming interview is logged before anyone knows the questions.
    questions:      { type: String, default: '', maxlength: 10000 },
    outcome:        { type: String, maxlength: 2000 },
    lessonsLearned: { type: String, maxlength: 2000 },
  },
  { _id: true }
);

const followUpSchema = new Schema<IFollowUp>(
  {
    recruiterName:      { type: String, maxlength: 200 },
    recruiterEmail:     { type: String, maxlength: 200 },
    contactMethod:      { type: String, maxlength: 100 },
    date:               { type: Date, required: true },
    notes:              { type: String, maxlength: 2000 },
    futureFollowUpDate: { type: Date },
  },
  { _id: true }
);

const jobApplicationSchema = new Schema<IJobApplicationDocument>(
  {
    userId:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
    company:     { type: String, required: true, trim: true, maxlength: 200 },
    jobTitle:    { type: String, required: true, trim: true, maxlength: 200 },
    jobId:       { type: String, trim: true, maxlength: 100 },
    description:     { type: String, maxlength: 5000 },
    applicationDate: { type: Date },
    status:          {
      type: String,
      enum: STORED_STAGES,
      default: 'Preparing',
    },
    notes:           { type: String, maxlength: 5000 },
    interviewRounds: [interviewRoundSchema],
    followUps:       [followUpSchema],
  },
  { timestamps: true }
);

jobApplicationSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model<IJobApplicationDocument>('JobApplication', jobApplicationSchema);
