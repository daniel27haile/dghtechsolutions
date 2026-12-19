// ─── API wrapper ─────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  count?: number;
  pagination?: Pagination;
  isPreview?: boolean;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

// ─── Domain models ─────────────────────────────────────────────────────────────

export interface Service {
  _id?: string;
  title: string;
  slug?: string;
  shortDescription: string;
  isPublished: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
  features?: string[];
}

export interface ContactMessage {
  _id: string;
  name: string;
  email: string;
  subject?: string;
  phone?: string;
  company?: string;
  serviceInterest?: string;
  message: string;
  inquiryType?: 'general' | 'course' | 'project' | 'training' | 'support';
  details?: {
    service?: string; courseId?: string | null; courseTitle?: string; courseFormat?: string;
    budget?: string; timeline?: string; teamSize?: string; supportTopic?: string;
  };
  userId?: string | null;
  status: 'new' | 'read' | 'replied' | 'archived';
  createdAt: string;
}

// ─── Site content ─────────────────────────────────────────────────────────────

export interface SiteContentSection {
  _id?: string;
  key: string;
  section?: string;
  title?: string;
  subtitle?: string;
  body?: string;
  imageUrl?: string;
  primaryButtonText?: string;
  primaryButtonUrl?: string;
  secondaryButtonText?: string;
  secondaryButtonUrl?: string;
  metadata?: Record<string, unknown>;
  updatedAt?: string;
}

// ─── Settings ────────────────────────────────────────────────────────────────

export interface SiteSettings {
  _id?: string;
  businessName: string;
  logoText: string;
  email: string;
  phone?: string;
  location?: string;
  socialLinks: {
    linkedin: string;
    github: string;
    twitter: string;
    instagram: string;
    facebook: string;
    youtube: string;
  };
  footerText: string;
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  fullName: string;
  username?: string;
  email: string;
  role: string;
}

export interface LoginResponse {
  success: boolean;
  token: string;
  admin: AdminUser;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  createdAt?: string;
  /** Opted in to announcement emails (new courses, live classes). */
  announcements?: boolean;
  /** Has answered the one-time announcements prompt. */
  announcementsAsked?: boolean;
}

export interface UserAuthResponse {
  success: boolean;
  token: string;
  data: User;
}

export interface PurchaseAccess {
  _id?: string;
  userId: string;
  userEmail?: string;
  resourceId: string;
  sourceResourceId?: string;
  sourcePurchaseType: 'SINGLE_RESOURCE' | 'BUNDLE';
  status: 'PAID' | 'FAILED' | 'REFUNDED';
  accessType?: 'LIFETIME';
  paymentProvider?: string;
  stripeSessionId?: string;
  amountPaid?: number;
  createdAt?: string;
}

export interface LibraryItem {
  resource: Resource;
  sourcePurchaseType: 'SINGLE_RESOURCE' | 'BUNDLE';
  sourceResourceId?: string;
  bundleName?: string | null;
  accessType: 'LIFETIME' | 'SAVED_FREE';
}

export interface LibraryResponse {
  purchased: LibraryItem[];
  savedFree: LibraryItem[];
}

// ─── Resource access state ────────────────────────────────────────────────────

export interface ResourceAccessState {
  isPurchased: boolean;
  isInLibrary: boolean;
}

// ─── Resources / Learning Hub ────────────────────────────────────────────────

export type ResourceType     = 'PDF' | 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'BUNDLE';
export type ResourceCategory =
  | 'Interview Questions'
  | 'Certification Questions'
  | 'Useful Resources'
  | 'Multiple Choice Practice'
  | 'Short Answer / Flashcards';

export interface ResourcePricing {
  isFree: boolean;
  oldPrice?: number;
  salePrice?: number;
  discountPercent?: number;
  autoCalculateDiscount?: boolean;
  currency?: string;
}

export interface ResourceLabels {
  bestSeller?: boolean;
  hotSelling?: boolean;
  isNew?: boolean;
  recommended?: boolean;
}

export interface ResourceCurriculumSection {
  sectionTitle: string;
  lessons: string[];
}

export interface Resource {
  _id?: string;
  title: string;
  slug?: string;
  description: string;
  category: ResourceCategory;
  type: ResourceType;
  thumbnailUrl?: string;
  pdfUrl?: string;
  /** True when a PDF exists; pdfUrl itself is only returned to users with access. */
  hasPdf?: boolean;
  previewPageLimit?: number;
  isPaid: boolean;
  price?: number;
  pricing?: ResourcePricing;
  labels?: ResourceLabels;
  isPublished: boolean;
  isFeatured: boolean;
  tags?: string[];
  displayOrder?: number;
  includedResourceIds?: string[];
  averageRating?: number;
  reviewCount?: number;
  // Extended detail fields
  fullDescription?: string;
  level?: 'Beginner → Intermediate' | 'Intermediate → Advanced' | 'All Levels';
  duration?: string;
  lessonCount?: number;
  whatYouWillLearn?: string[];
  curriculum?: ResourceCurriculumSection[];
  requirements?: string[];
  targetAudience?: string[];
  ownerId?: string | null;
  affiliatePromotion?: AffiliatePromotion;
  accessState?: ResourceAccessState;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Review {
  _id?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  resourceId?: string;
  rating: number;
  comment?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReviewSummary {
  averageRating: number;
  count: number;
}

export interface McqQuestion {
  _id?: string;
  resourceId: string;
  question: string;
  choices: { A: string; B: string; C: string; D: string };
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
  order?: number;
  phase?: 1 | 2;
}

export interface ShortAnswerCard {
  _id?: string;
  resourceId: string;
  question: string;
  answer: string;
  explanation?: string;
  order?: number;
  phase?: 1 | 2;
}

// ─── Course Progress ─────────────────────────────────────────────────────────

export type ProgressStatus = 'not_started' | 'in_progress' | 'completed';

export interface CourseProgress {
  _id?: string;
  userId?: string;
  resourceId?: string;
  completedItemIds: string[];
  currentItemId?: string | null;
  progressPercentage: number;
  status: ProgressStatus;
  startedAt?: string | null;
  lastAccessedAt?: string | null;
  completedAt?: string | null;
}

export interface AdminProgressRecord {
  _id?: string;
  userId?: string;
  userName: string;
  userEmail: string;
  resourceId?: string;
  resourceTitle: string;
  resourceType: string;
  progressPercentage: number;
  status: ProgressStatus;
  completedItemCount: number;
  startedAt?: string | null;
  lastAccessedAt?: string | null;
  completedAt?: string | null;
}

// ─── Cart ─────────────────────────────────────────────────────────────────────

export interface CartItem {
  resourceId: string;
  title: string;
  thumbnailUrl?: string;
  price: number;
  oldPrice?: number;
  discountPct?: number;
}

export interface CartData {
  items: CartItem[];
  couponCode: string | null;
  couponDiscount: number;
  subtotal: number;
  total: number;
  itemCount: number;
}

// ─── Coupon ───────────────────────────────────────────────────────────────────

export interface Coupon {
  _id?: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  scope: 'global' | 'course' | 'publisher';
  courseIds?: string[];
  publisherId?: string;
  maxRedemptions?: number | null;
  redemptionCount?: number;
  oneTimePerUser?: boolean;
  expiresAt?: string | null;
  minimumCartAmount?: number;
  active: boolean;
  createdBy?: string;
  createdAt?: string;
}

// ─── Orders ───────────────────────────────────────────────────────────────────

export interface OrderItem {
  resourceId: string;
  title?: string;
  ownerId?: string;
  priceAtPurchase: number;
  discountAtPurchase: number;
  platformFeeRate: number;
  platformFeeAmount: number;
  publisherNetAmount: number;
}

export interface Order {
  _id?: string;
  userId: string;
  userEmail?: string;
  items: OrderItem[];
  couponCode?: string;
  grossAmount: number;
  discountAmount: number;
  finalAmount: number;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  paymentProvider: 'STRIPE';
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  paidAt?: string;
  createdAt?: string;
}

// ─── Payouts ──────────────────────────────────────────────────────────────────

export type PayoutStatus = 'pending' | 'approved' | 'rejected' | 'paid';

export interface PayoutRequest {
  _id?: string;
  publisherId: string | { _id: string; fullName?: string; email?: string; publisherName?: string };
  grossAmount: number;
  platformFeeAmount: number;
  netAmount: number;
  status: PayoutStatus;
  requestedAt?: string;
  approvedAt?: string;
  paidAt?: string;
  rejectedAt?: string;
  rejectedReason?: string;
  orderIds?: string[];
  createdAt?: string;
}

export interface PublisherBalance {
  gross: number;
  feeTotal: number;
  net: number;
  platformFeePercent: number;
  minimumAmount: number;
  waitingDays: number;
  lastPayoutDate: string | null;
  nextEligibleDate: string | null;
  isEligible: boolean;
  ineligibleReason: string | null;
}

// ─── Publisher ────────────────────────────────────────────────────────────────

export interface PublisherAccount {
  _id: string;
  username: string;
  email: string;
  fullName: string;
  publisherName?: string;
  bio?: string;
  role: 'publisher';
  isActive: boolean;
  affiliateCommissionPayer?: CommissionPayer;
  createdAt?: string;
}

export interface PublisherStats {
  resourceCount: number;
  salesCount: number;
  grossRevenue: number;
  platformFees: number;
  netRevenue: number;
}

export interface PublisherSale {
  orderId: string;
  buyer?: { _id: string; name: string; email: string };
  resourceId: string;
  resourceTitle: string;
  priceAtPurchase: number;
  platformFeeAmount: number;
  publisherNet: number;
  paidAt: string;
}

// ─── QR Codes ────────────────────────────────────────────────────────────────

export interface QrCode {
  _id?: string;
  name: string;
  slug: string;
  destinationUrl: string;
  isActive: boolean;
  scanCount: number;
  lastScannedAt?: string | null;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface QrScanDaily {
  _id: string; // 'YYYY-MM-DD'
  count: number;
}

export interface QrAnalytics {
  qrCode: QrCode;
  daily: QrScanDaily[];
  totalScans: number;
  lastScannedAt: string | null;
}

// ─── Workspace — Tasks & Job applications ────────────────────────────────────

export interface UserTask {
  _id?: string;
  userId?: string;
  title: string;
  details?: string;
  dueDate?: string;
  /** Optional "HH:mm" on dueDate. */
  dueTime?: string;
  completed: boolean;
  completedAt?: string;
  jobApplicationId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type InterviewRoundType = 'Phone screen' | 'Technical' | 'System design' | 'Behavioral' | 'Onsite' | 'Final' | 'HR' | 'Other';
export type InterviewRoundStatus = 'scheduled' | 'completed' | 'cancelled';
export const INTERVIEW_ROUND_TYPES: InterviewRoundType[] = ['Phone screen', 'Technical', 'System design', 'Behavioral', 'Onsite', 'Final', 'HR', 'Other'];

export interface InterviewRound {
  _id?: string;
  date: string;
  /** "HH:mm" */
  time?: string;
  type?: InterviewRoundType;
  /** scheduled → completed (logged after the interview) or cancelled. Always set by the API. */
  status?: InterviewRoundStatus;
  /** Known after the interview. */
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  /** Before the interview: topics to prepare. Older completed rounds keep their questions here as text. */
  questions: string;
  /** After the interview: the questions asked, each with an optional answer. */
  askedQuestions?: AskedQuestion[];
  outcome?: string;
  lessonsLearned?: string;
}

/** One question from an interview, with what the learner answered (or wants to remember). */
export interface AskedQuestion {
  _id?: string;
  question: string;
  answer?: string;
}

/** Same limits as the API. */
export const ASKED_QUESTION_LIMITS = { count: 200, question: 1000, answer: 5000 } as const;

export interface FollowUp {
  _id?: string;
  recruiterName?: string;
  recruiterEmail?: string;
  recruiterPhone?: string;
  recruiterLinkedIn?: string;
  contactMethod?: string;
  date: string;
  notes?: string;
  futureFollowUpDate?: string;
}

/**
 * Preparing → Applied → Interview scheduled → Interviewed → Offer (Rejected / Withdrawn / No Response
 * at any point). The API moves between the interview stages automatically as rounds are scheduled
 * and logged; older "Interviewing" records come back as one of the two.
 */
export type ApplicationStatus =
  | 'Preparing' | 'Applied' | 'Interview scheduled' | 'Interviewed' | 'Offer'
  | 'Rejected' | 'Withdrawn' | 'No Response';

export interface JobApplication {
  _id?: string;
  userId?: string;
  company: string;
  jobTitle: string;
  jobId?: string;
  description?: string;
  applicationDate?: string;
  status: ApplicationStatus;
  notes?: string;
  interviewRounds: InterviewRound[];
  followUps: FollowUp[];
  createdAt?: string;
  updatedAt?: string;
}

// ─── Study Track ─────────────────────────────────────────────────────────────

export type TaskPriority = 'low' | 'medium' | 'high';

export interface StudySubtask {
  _id?: string;
  title: string;
  completed: boolean;
  estimateHours?: number;
}

export interface StudyTask {
  _id?: string;
  title: string;
  details?: string;
  dueDate?: string;
  priority: TaskPriority;
  estimateHours?: number;
  completed: boolean;
  subtasks: StudySubtask[];
}

export interface StudyTopic {
  _id?: string;
  title: string;
  description?: string;
  progressPct: number;
  tasks: StudyTask[];
}

export interface StudyTrack {
  _id?: string;
  userId?: string;
  name: string;
  description?: string;
  isActive: boolean;
  progressPct: number;
  topics: StudyTopic[];
  createdAt?: string;
  updatedAt?: string;
}

export type InsightPeriod = 'week' | 'month' | 'year' | 'all';

export interface WorkspaceInsights {
  period: InsightPeriod;
  applicationsSubmitted: number;
  interviewsCompleted: number;
  followUpsSent: number;
  tasksCompleted: number;
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export interface AnalyticsSummary {
  total: number;
  weekly: number;
  monthly: number;
  yearly: number;
  topPages: { path: string; count: number }[];
  daily: { date: string; count: number }[];
  devices: { device: string; count: number }[];
}

/** Learner sign-ups for the admin dashboard (GET /api/analytics/users). Days are local to timeZone. */
export interface UserGrowth {
  timeZone: string;
  /** Learners who opted in to announcement emails. */
  subscribers: number;
  today: string;              // YYYY-MM-DD in timeZone
  total: number;
  thisWeek: number;  lastWeek: number;    // weeks start on Monday
  thisMonth: number; lastMonth: number;
  thisYear: number;  lastYear: number;
  firstYear: number;
  year: number;               // the year `days` covers
  totalBeforeYear: number;    // learners who joined before Jan 1 of `year`
  days: Record<string, number>;   // YYYY-MM-DD → sign-ups that day (days with none are absent)
}

// ── Courses & enrollment ─────────────────────────────────────────────────────
export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';
export type EnrollmentFormat = 'SELF_PACED' | 'LIVE';

export interface CourseCohort {
  _id: string;
  label: string;
  startDate: string;
  endDate?: string | null;
  schedule: string;
  timezone: string;
  seatsTotal: number;
  /** Public API only — null means unlimited. */
  seatsLeft?: number | null;
  hasStarted?: boolean;
  /** Admin API only. */
  seatsTaken?: number;
  status?: 'OPEN' | 'CLOSED';
  /** Admin API and enrolled learners only. */
  meetingUrl?: string;
}

export interface LinkedResource { _id: string; title: string; type: ResourceType; isPaid: boolean; }

export interface CourseLesson {
  _id?: string;
  title: string;
  duration: string;
  isPreview: boolean;
  /** Present publicly only for preview lessons; always present for enrolled learners/admin. */
  videoUrl?: string;
  content?: string;
  hasVideo?: boolean;
  /** Admin payload: id of a linked study resource. */
  resourceId?: string | null;
  /** Public/learner payload: summary of the linked study resource. */
  resource?: LinkedResource | null;
}
export interface CourseModule { _id?: string; title: string; summary: string; lessons: CourseLesson[]; }

/** Free/Paid is independent of learning format and evaluated per offered format. */
export type PricingType = 'free' | 'paid';
export interface CoursePricing { selfPaced: PricingType | null; live: PricingType | null; type: PricingType | 'mixed'; }

export interface CourseSelfPaced {
  enabled: boolean;
  price: number;
  salePrice: number | null;
  durationHours: number;
  lessonCount: number;
  accessDays: number;
  includes: string[];
}

export interface CourseLive {
  enabled: boolean;
  price: number;
  salePrice: number | null;
  durationWeeks: number;
  sessionsPerWeek: number;
  sessionLength: string;
  includes: string[];
  cohorts: CourseCohort[];
}

export interface Course {
  _id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  category: string;
  level: CourseLevel;
  language: string;
  thumbnailUrl: string;
  tags: string[];
  outcomes: string[];
  requirements: string[];
  audience: string[];
  tools: string[];
  curriculum: CourseModule[];
  instructor: { name: string; title: string; bio: string; avatarUrl: string; linkedinUrl: string };
  faqs: { question: string; answer: string }[];
  certificate: boolean;
  selfPaced: CourseSelfPaced;
  live: CourseLive;
  isFeatured: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
  pricing?: CoursePricing;
  enrolledCount?: number;
  myEnrollments?: { _id: string; format: EnrollmentFormat; cohortId: string | null; cohortLabel: string; cohortStartDate: string | null; progressPercent?: number; lastLessonId?: string; completedAt?: string | null }[];
  enrollmentCounts?: { selfPaced: number; live: number };
}

export interface CourseCategory { name: string; count: number; }

export interface UpcomingCohort extends CourseCohort {
  course: { _id: string; title: string; slug: string; category: string; level: CourseLevel; durationWeeks: number; price: number; salePrice: number | null };
}

export interface Enrollment {
  _id: string;
  userId: string;
  userEmail: string;
  userName: string;
  courseId: string | null;
  courseTitle: string;
  courseSlug: string;
  format: EnrollmentFormat;
  cohortId: string | null;
  cohortLabel: string;
  cohortStartDate: string | null;
  status: 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'REFUNDED';
  amount: number;
  currency: string;
  activatedAt: string | null;
  createdAt: string;
  completedLessonIds?: string[];
  lastLessonId?: string;
  progressPercent?: number;
  lastAccessedAt?: string | null;
  completedAt?: string | null;
  /** Admin list only: lessons done / in the course now. */
  completedLessons?: number;
  totalLessons?: number | null;
  course?: Partial<Course> | null;
  cohort?: { label: string; startDate: string; endDate?: string | null; schedule: string; timezone: string } | null;
}

export interface EnrollResult { enrollment: Enrollment; checkoutUrl: string | null; }

export interface LearnLesson { _id: string; title: string; duration: string; isPreview: boolean; videoUrl: string; content: string; resource: LinkedResource | null; }
export interface LearnData {
  course: {
    _id: string; title: string; slug: string; subtitle: string; category: string; level: CourseLevel; thumbnailUrl: string;
    instructor: Course['instructor']; certificate: boolean;
    live: { sessionsPerWeek: number; sessionLength: string; durationWeeks: number };
    curriculum: { _id: string; title: string; summary: string; lessons: LearnLesson[] }[];
  };
  formats: EnrollmentFormat[];
  cohort: { _id: string; label: string; startDate: string; endDate?: string | null; schedule: string; timezone: string; meetingUrl: string } | null;
  progress: { completedLessonIds: string[]; lastLessonId: string; totalLessons: number; percent: number };
}
export interface ProgressResult { completedLessonIds: string[]; lastLessonId: string; percent: number; totalLessons: number; }

// ─── Affiliates ───────────────────────────────────────────────────────────────
export type CommissionPayer = 'publisher' | 'dgh' | 'split';
export type AffiliateCouponState = 'scheduled' | 'active' | 'expired' | 'off';

export interface AffiliateCoupon {
  _id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  commissionType: 'percentage' | 'fixed';
  commissionValue: number;
  startsAt: string | null;
  expiresAt: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  active: boolean;
  state: AffiliateCouponState;
}

export interface AffiliateBalance {
  earned: number;
  paid: number;
  pending: number;
  owed: number;
  requested: number;
  available: number;
  salesCount: number;
}

export interface Affiliate {
  _id: string;
  fullName: string;
  username: string;
  email: string;
  phone?: string;
  payoutDetails?: string;
  bio?: string;
  isActive: boolean;
  lastLogin?: string;
  createdAt?: string;
}

export interface AffiliateListItem extends Affiliate {
  coupon: AffiliateCoupon | null;
  couponCount: number;
  balance: AffiliateBalance;
  openRequests: number;
}

export interface AffiliateCommission {
  _id: string;
  couponCode: string;
  customerEmail?: string;
  saleAmount: number;
  commissionType: 'percentage' | 'fixed';
  commissionValue: number;
  amount: number;
  status: 'earned' | 'reversed';
  reversedReason?: string;
  createdAt: string;
}

export interface AffiliatePaymentEvent {
  at: string;
  byRole: 'admin' | 'affiliate';
  byName: string;
  action: 'recorded' | 'confirmed' | 'disputed' | 'responded' | 'voided';
  note: string;
}

export type AffiliatePaymentStatus = 'awaiting_confirmation' | 'confirmed' | 'disputed' | 'voided';

export interface AffiliatePayment {
  _id: string;
  amount: number;
  method: 'bank_transfer' | 'mobile_money' | 'cash' | 'other';
  reference: string;
  paidAt: string;
  note: string;
  status: AffiliatePaymentStatus;
  confirmedAt: string | null;
  events: AffiliatePaymentEvent[];
}

export interface AffiliateRequest {
  _id: string;
  type: 'renewal' | 'coupon_change' | 'payment';
  couponId: string | null;
  amount: number | null;
  message: string;
  status: 'open' | 'done' | 'declined';
  adminNote: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AffiliateBundle {
  affiliate: Affiliate;
  coupons: AffiliateCoupon[];
  balance: AffiliateBalance;
  commissions: AffiliateCommission[];
  payments: AffiliatePayment[];
  requests: AffiliateRequest[];
}

export interface AffiliateProduct {
  _id: string;
  title: string;
  type: string;
  category: string;
  price: number;
  thumbnailUrl?: string;
  by: string;
  path: string;
}

export interface AffiliatePromotion {
  mode: 'none' | 'all' | 'selected';
  affiliateIds: string[];
}

export interface Announcement {
  _id: string;
  subject: string;
  body: string;
  status: 'sending' | 'sent' | 'failed';
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  lastError?: string;
  createdByName?: string;
  startedAt: string;
  finishedAt?: string;
  createdAt: string;
}

export interface AnnouncementsOverview {
  mail: { enabled: boolean; mode: 'ses' | 'console' | 'file' | 'off'; reason?: string };
  subscribers: number;
  learners: number;
  items: Announcement[];
}
