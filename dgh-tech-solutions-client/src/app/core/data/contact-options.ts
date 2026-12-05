/**
 * Contact form options. Mirrors the API's validation/contactOptions.ts — keep
 * both lists identical (the API rejects values that are not in its list).
 */
export type InquiryType = 'general' | 'course' | 'project' | 'training' | 'support';

export interface InquiryOption {
  value: InquiryType;
  label: string;
  hint: string;
  messagePlaceholder: string;
}

export const INQUIRY_OPTIONS: readonly InquiryOption[] = [
  { value: 'general',  label: 'General question',          hint: 'Anything else',
    messagePlaceholder: 'How can we help?' },
  { value: 'course',   label: 'Courses & enrollment',      hint: 'Choosing a course, schedules, waitlists',
    messagePlaceholder: 'Tell us what you want to learn, or what you would like to know about this course.' },
  { value: 'project',  label: 'Project or service request', hint: 'Websites, apps, AI and cloud work',
    messagePlaceholder: 'Describe what you want to build, who it is for and any requirements you already know.' },
  { value: 'training', label: 'Team training',             hint: 'Private classes for your team',
    messagePlaceholder: 'Which skills should your team build, and when would you like to start?' },
  { value: 'support',  label: 'Technical support',         hint: 'Account, payments or course access',
    messagePlaceholder: 'What happened, and what did you expect to happen? Include any error message you saw.' },
];

export const SUPPORT_TOPICS = ['Account & sign-in', 'Payment & billing', 'Course access', 'Study materials', 'Something else'] as const;
export const BUDGETS = ['Under $1,000', '$1,000 – $5,000', '$5,000 – $10,000', '$10,000 – $25,000', '$25,000+', 'Not sure yet'] as const;
export const TIMELINES = ['ASAP', '2–4 weeks', '1–2 months', '3+ months', 'Flexible'] as const;
export const TEAM_SIZES = ['1–5', '6–15', '16–50', '50+'] as const;
export const COURSE_FORMATS = ['Self-paced', 'Live online', 'Not sure'] as const;

export const MESSAGE_MIN = 20;
export const MESSAGE_MAX = 2000;

export const INQUIRY_LABELS: Record<InquiryType, string> =
  Object.fromEntries(INQUIRY_OPTIONS.map(o => [o.value, o.label])) as Record<InquiryType, string>;
