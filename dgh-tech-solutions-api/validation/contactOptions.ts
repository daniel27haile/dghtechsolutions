/**
 * Allowed values for the contact form. The client mirrors these in
 * src/app/core/data/contact-options.ts — keep both in sync (an integration
 * test exercises every inquiry type).
 */
export const INQUIRY_TYPES = ['general', 'course', 'project', 'training', 'support'] as const;
export type InquiryType = typeof INQUIRY_TYPES[number];

export const SUPPORT_TOPICS = ['Account & sign-in', 'Payment & billing', 'Course access', 'Study materials', 'Something else'] as const;
export const BUDGETS = ['Under $1,000', '$1,000 – $5,000', '$5,000 – $10,000', '$10,000 – $25,000', '$25,000+', 'Not sure yet'] as const;
export const TIMELINES = ['ASAP', '2–4 weeks', '1–2 months', '3+ months', 'Flexible'] as const;
export const TEAM_SIZES = ['1–5', '6–15', '16–50', '50+'] as const;
export const COURSE_FORMATS = ['Self-paced', 'Live online', 'Not sure'] as const;

export const MESSAGE_MIN = 20;
export const MESSAGE_MAX = 2000;

export const INQUIRY_LABELS: Record<InquiryType, string> = {
  general: 'General question',
  course: 'Courses & enrollment',
  project: 'Project or service request',
  training: 'Team training',
  support: 'Technical support',
};
