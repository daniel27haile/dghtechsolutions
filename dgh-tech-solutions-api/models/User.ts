import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IUserDocument extends Document {
  name: string;
  email: string;
  password?: string;
  /** Opted in to announcement emails (new courses, live classes). Off unless the learner turns it on. */
  announcements: boolean;
  /** When they last turned announcements on or off: the record of their consent. */
  announcementsChangedAt?: Date;
  /** They've answered the one-time "get announcements?" prompt (yes or no), so it isn't shown again. */
  announcementsAsked: boolean;
  createdAt: Date;
  updatedAt: Date;
  matchPassword(entered: string): Promise<boolean>;
}

const userSchema = new Schema<IUserDocument>(
  {
    name:     { type: String, required: [true, 'Name is required'],  trim: true, maxlength: 100 },
    email:    { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true },
    password: { type: String, required: [true, 'Password is required'], minlength: 8, select: false },
    announcements:          { type: Boolean, default: false, index: true },
    announcementsChangedAt: { type: Date },
    announcementsAsked:     { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password as string, 12);
});

userSchema.methods.matchPassword = async function (entered: string): Promise<boolean> {
  return bcrypt.compare(entered, this.password);
};

export default mongoose.model<IUserDocument>('User', userSchema);
