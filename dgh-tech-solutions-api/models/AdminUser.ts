import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IAdminUserDocument extends Document {
  username: string;
  email: string;
  password?: string;
  fullName: string;
  role: 'superadmin' | 'admin' | 'publisher' | 'affiliate';
  publisherName: string;
  /** Affiliates: contact phone and how the admin pays them (e.g. bank name + last 4 digits). */
  phone: string;
  payoutDetails: string;
  /** Publishers: who pays affiliate commission on their sales, as agreed with DGH. */
  affiliateCommissionPayer: 'publisher' | 'dgh' | 'split';
  bio: string;
  isActive: boolean;
  lastLogin?: Date;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

const adminUserSchema = new Schema<IAdminUserDocument>(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Username must be at least 3 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    role: {
      type: String,
      enum: ['superadmin', 'admin', 'publisher', 'affiliate'],
      default: 'admin',
    },
    publisherName: { type: String, trim: true, default: '' },
    phone:         { type: String, trim: true, default: '', maxlength: 40 },
    payoutDetails: { type: String, trim: true, default: '', maxlength: 300 },
    affiliateCommissionPayer: { type: String, enum: ['publisher', 'dgh', 'split'], default: 'publisher' },
    bio:           { type: String, trim: true, default: '' },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
    },
  },
  { timestamps: true }
);

adminUserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password as string, salt);
  next();
});

adminUserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export default mongoose.model<IAdminUserDocument>('AdminUser', adminUserSchema);
