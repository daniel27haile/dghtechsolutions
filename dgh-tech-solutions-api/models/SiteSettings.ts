import mongoose, { Schema, Document } from 'mongoose';

export interface ISiteSettingsDocument extends Document {
  businessName: string;
  founderName: string;
  logoText: string;
  headerLogoUrl: string;
  footerLogoUrl: string;
  email: string;
  phone: string;
  location: string;
  domain: string;
  socialLinks: {
    linkedin: string;
    github: string;
    twitter: string;
    instagram: string;
    facebook: string;
    youtube: string;
  };
  footerText: string;
  metaDescription: string;
  metaKeywords: string;
  platformFeePercent: number;
  payoutMinimumAmount: number;
  payoutWaitingDays: number;
  createdAt: Date;
  updatedAt: Date;
}

const siteSettingsSchema = new Schema<ISiteSettingsDocument>(
  {
    businessName: { type: String, default: 'DGH Tech Solutions' },
    founderName:  { type: String, default: '' },
    logoText:     { type: String, default: 'DGH' },
    headerLogoUrl:{ type: String, default: '' },
    footerLogoUrl:{ type: String, default: '' },
    email:        { type: String, default: '' },
    phone:        { type: String, default: '' },
    location:     { type: String, default: '' },
    domain:       { type: String, default: '' },
    socialLinks: {
      linkedin:  { type: String, default: '' },
      github:    { type: String, default: '' },
      twitter:   { type: String, default: '' },
      instagram: { type: String, default: '' },
      facebook:  { type: String, default: '' },
      youtube:   { type: String, default: '' },
    },
    footerText:          { type: String, default: '' },
    metaDescription:     { type: String, default: '' },
    metaKeywords:        { type: String, default: '' },
    platformFeePercent:  { type: Number, default: 20, min: 0, max: 100 },
    payoutMinimumAmount: { type: Number, default: 20, min: 0 },
    payoutWaitingDays:   { type: Number, default: 30, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model<ISiteSettingsDocument>('SiteSettings', siteSettingsSchema);
