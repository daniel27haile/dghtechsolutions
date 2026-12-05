import StripeLib from 'stripe';
import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import Course, { effectivePrice, coursePricing } from '../models/Course';
import Enrollment from '../models/Enrollment';
import Resource from '../models/Resource';
import { audit } from '../services/auditLog';
import { absoluteImageUrl } from '../services/storage';

let _stripe: StripeLib;
function getStripe(): StripeLib {
  if (!_stripe) _stripe = new (StripeLib as any)(process.env.STRIPE_SECRET_KEY) as StripeLib;
  return _stripe;
}

const PUBLIC_LIST_FIELDS =
  'title slug subtitle category level language thumbnailUrl tags certificate isFeatured sortOrder ' +
  'selfPaced live.enabled live.price live.salePrice live.durationWeeks live.sessionsPerWeek live.sessionLength live.cohorts ' +
  'instructor.name instructor.title instructor.avatarUrl createdAt';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Only future-or-running, open cohorts are shown publicly, soonest first. */
function publicCohorts(course: any): any[] {
  const now = Date.now();
  return (course.live?.cohorts ?? [])
    .filter((c: any) => c.status === 'OPEN' && (!c.endDate || new Date(c.endDate).getTime() >= now))
    .sort((a: any, b: any) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
    .map((c: any) => ({
      _id: c._id,
      label: c.label,
      startDate: c.startDate,
      endDate: c.endDate,
      schedule: c.schedule,
      timezone: c.timezone,
      seatsTotal: c.seatsTotal,
      seatsLeft: c.seatsTotal > 0 ? Math.max(0, c.seatsTotal - c.seatsTaken) : null,
      hasStarted: new Date(c.startDate).getTime() <= now,
    }));
}

/**
 * Public curriculum: lesson content and video are only exposed for preview lessons.
 * Full content is served by getLearn() to enrolled learners only.
 */
function publicCurriculum(curriculum: any[] | undefined, resources: Map<string, any> = new Map()): any[] | undefined {
  if (!curriculum) return undefined;
  return curriculum.map((m: any) => ({
    _id: m._id,
    title: m.title,
    summary: m.summary,
    lessons: (m.lessons ?? []).map((l: any) => ({
      _id: l._id,
      title: l.title,
      duration: l.duration,
      isPreview: l.isPreview,
      hasVideo: !!l.videoUrl,
      ...(l.isPreview ? { videoUrl: l.videoUrl ?? '', content: l.content ?? '' } : {}),
      resource: l.resourceId ? (resources.get(String(l.resourceId)) ?? null) : null,
    })),
  }));
}

function toPublic(course: any, resources?: Map<string, any>): any {
  const obj = typeof course.toObject === 'function' ? course.toObject() : course;
  return {
    ...obj,
    curriculum: publicCurriculum(obj.curriculum, resources),
    live: { ...obj.live, cohorts: publicCohorts(obj) },
    pricing: coursePricing(obj),
  };
}

/** Summaries of study resources linked from lessons ({_id, title, type, isPaid}). */
async function linkedResources(curriculum: any[] = []): Promise<Map<string, any>> {
  const ids = curriculum.flatMap((m: any) => (m.lessons ?? []).map((l: any) => l.resourceId)).filter(Boolean);
  if (!ids.length) return new Map();
  const rows = await Resource.find({ _id: { $in: ids } }).select('title type isPaid').lean();
  return new Map(rows.map((r: any) => [String(r._id), { _id: r._id, title: r.title, type: r.type, isPaid: r.isPaid }]));
}

/**
 * Courses created before lessons had ids are migrated lazily: assign and persist
 * ObjectIds for any module/lesson missing one, so progress can reference them.
 */
async function ensureCurriculumIds(course: any): Promise<any> {
  let changed = false;
  for (const m of course.curriculum ?? []) {
    if (!m._id) { m._id = new mongoose.Types.ObjectId(); changed = true; }
    for (const l of m.lessons ?? []) {
      if (!l._id) { l._id = new mongoose.Types.ObjectId(); changed = true; }
    }
  }
  if (changed) await Course.collection.updateOne({ _id: course._id }, { $set: { curriculum: course.curriculum } });
  return course;
}

const allLessonIds = (course: any): string[] =>
  (course.curriculum ?? []).flatMap((m: any) => (m.lessons ?? []).map((l: any) => String(l._id)));

/**
 * Progress against the course's current lessons. Admins can add or remove lessons after a
 * learner has started, so stored percentages are recomputed rather than trusted.
 */
function progressFor(completedIds: string[] | undefined, lessonIds: string[]): { done: string[]; percent: number } {
  const valid = new Set(lessonIds);
  const done = [...new Set((completedIds ?? []).map(String))].filter(id => valid.has(id));
  return { done, percent: lessonIds.length ? Math.round((done.length / lessonIds.length) * 100) : 0 };
}

/** Legacy courses get lesson ids lazily (ensureCurriculumIds); until then progress can't be recomputed. */
const hasLessonIds = (course: any): boolean =>
  (course.curriculum ?? []).every((m: any) => (m.lessons ?? []).every((l: any) => !!l._id));

/** Re-sync stored progress for every enrollment in a course after its lessons changed. */
async function resyncCourseProgress(course: any): Promise<void> {
  const ids = allLessonIds(course);
  const rows: any[] = await Enrollment.find({ courseId: course._id })
    .select('completedLessonIds progressPercent completedAt lastLessonId').lean();
  const ops = rows.flatMap(e => {
    const { done, percent } = progressFor(e.completedLessonIds, ids);
    const completedAt = percent === 100 ? (e.completedAt ?? new Date()) : null;
    const lastLessonId = ids.includes(String(e.lastLessonId)) ? e.lastLessonId : '';
    const same = percent === e.progressPercent && done.length === (e.completedLessonIds ?? []).length
      && !!completedAt === !!e.completedAt && lastLessonId === e.lastLessonId;
    return same ? [] : [{ updateOne: { filter: { _id: e._id }, update: { $set: { completedLessonIds: done, progressPercent: percent, completedAt, lastLessonId } } } }];
  });
  if (ops.length) await Enrollment.bulkWrite(ops);
}

// ── Public: list ─────────────────────────────────────────────────────────────
export const getCourses = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { format, category, level, q, featured, sort, pricing } = req.query as Record<string, string>;
    const filter: any = { isPublished: true };
    if (format === 'self-paced') filter['selfPaced.enabled'] = true;
    if (format === 'live')       filter['live.enabled'] = true;
    if (category) filter.category = category;
    if (level)    filter.level = level;
    if (featured === 'true') filter.isFeatured = true;
    if (q && q.trim()) {
      const rx = new RegExp(escapeRegex(q.trim().slice(0, 80)), 'i');
      filter.$or = [{ title: rx }, { subtitle: rx }, { tags: rx }, { category: rx }];
    }

    const sortSpec: any =
      sort === 'newest'     ? { createdAt: -1 } :
      sort === 'title'      ? { title: 1 } :
                              { isFeatured: -1, sortOrder: 1, createdAt: -1 };

    const courses = await Course.find(filter).sort(sortSpec).select(PUBLIC_LIST_FIELDS).lean();
    let data = courses.map(c => toPublic(c));

    // Free/Paid is evaluated per offered format, so "live + free" means the live offering is free.
    if (pricing === 'free' || pricing === 'paid') {
      data = data.filter((c: any) => {
        const offers = format === 'live' ? [c.pricing.live] : format === 'self-paced' ? [c.pricing.selfPaced] : [c.pricing.selfPaced, c.pricing.live];
        return offers.includes(pricing);
      });
    }

    if (sort === 'price-asc' || sort === 'price-desc') {
      const from = (c: any) => Math.min(
        c.selfPaced?.enabled ? effectivePrice(c.selfPaced) : Infinity,
        c.live?.enabled ? effectivePrice(c.live) : Infinity,
      );
      data = data.sort((a, b) => sort === 'price-asc' ? from(a) - from(b) : from(b) - from(a));
    }

    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};

// ── Public: categories with counts ───────────────────────────────────────────
export const getCategories = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rows = await Course.aggregate([
      { $match: { isPublished: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    res.json({ success: true, data: rows.map(r => ({ name: r._id, count: r.count })) });
  } catch (err) { next(err); }
};

// ── Public: upcoming live cohorts across all courses ─────────────────────────
export const getUpcomingCohorts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const limit = Math.min(Number(req.query.limit) || 6, 20);
    const courses = await Course.find({ isPublished: true, 'live.enabled': true })
      .select('title slug category level live.price live.salePrice live.durationWeeks live.cohorts')
      .lean();
    const rows = courses.flatMap((c: any) =>
      publicCohorts(c)
        .filter(ch => !ch.hasStarted)
        .map(ch => ({
          ...ch,
          course: {
            _id: c._id, title: c.title, slug: c.slug, category: c.category, level: c.level,
            durationWeeks: c.live.durationWeeks, price: c.live.price, salePrice: c.live.salePrice,
          },
        }))
    ).sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    res.json({ success: true, data: rows.slice(0, limit) });
  } catch (err) { next(err); }
};

// ── Public: detail (optionally includes the signed-in user's enrollments) ────
export const getCourseBySlug = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const course = await Course.findOne({ slug: req.params.slug, isPublished: true }).lean();
    if (!course) { res.status(404).json({ success: false, message: 'Course not found.' }); return; }
    await ensureCurriculumIds(course);
    const resources = await linkedResources(course.curriculum as any[]);

    const enrolledCount = await Enrollment.countDocuments({ courseId: course._id, status: 'ACTIVE' });
    let myEnrollments: any[] = [];
    if (req.user) {
      myEnrollments = await Enrollment.find({ userId: req.user._id, courseId: course._id, status: 'ACTIVE' })
        .select('format cohortId cohortLabel cohortStartDate status activatedAt progressPercent completedLessonIds lastLessonId completedAt')
        .lean();
      const ids = allLessonIds(course);
      myEnrollments = myEnrollments.map(({ completedLessonIds, ...e }) => ({ ...e, progressPercent: progressFor(completedLessonIds, ids).percent }));
    }
    res.json({ success: true, data: { ...toPublic(course, resources), enrolledCount, myEnrollments } });
  } catch (err) { next(err); }
};

// ── Enrollment activation (shared by webhook + verify) ───────────────────────
/**
 * Idempotently moves a PENDING enrollment to ACTIVE and takes a cohort seat.
 * Returns the enrollment (active) or null when nothing matched.
 */
export async function activateEnrollment(
  enrollmentId: string,
  stripeSessionId: string,
  paymentIntentId: string,
  amountPaid: number,
): Promise<any> {
  const updated = await Enrollment.findOneAndUpdate(
    { _id: enrollmentId, status: 'PENDING' },
    {
      status: 'ACTIVE',
      stripeSessionId,
      stripePaymentIntentId: paymentIntentId ?? '',
      amount: amountPaid,
      activatedAt: new Date(),
    },
    { new: true }
  );
  if (updated && updated.format === 'LIVE' && updated.cohortId) {
    await Course.updateOne(
      { _id: updated.courseId, 'live.cohorts._id': updated.cohortId },
      { $inc: { 'live.cohorts.$.seatsTaken': 1 } }
    );
  }
  return updated ?? Enrollment.findById(enrollmentId);
}

// ── Enroll ───────────────────────────────────────────────────────────────────
export const enroll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { format, cohortId } = req.body as { format: string; cohortId?: string };
    const user: any = req.user!;

    if (!mongoose.isValidObjectId(id)) { res.status(400).json({ success: false, message: 'Invalid course.' }); return; }
    if (format !== 'SELF_PACED' && format !== 'LIVE') {
      res.status(400).json({ success: false, message: 'Choose a learning format.' }); return;
    }

    const course: any = await Course.findOne({ _id: id, isPublished: true });
    if (!course) { res.status(404).json({ success: false, message: 'Course not found.' }); return; }

    const fmt = format === 'LIVE' ? course.live : course.selfPaced;
    if (!fmt?.enabled) {
      res.status(400).json({ success: false, message: 'This format is not available for this course.' }); return;
    }

    let cohort: any = null;
    if (format === 'LIVE') {
      if (!cohortId || !mongoose.isValidObjectId(cohortId)) {
        res.status(400).json({ success: false, message: 'Choose a class schedule.' }); return;
      }
      cohort = publicCohorts(course).find(c => c._id.toString() === cohortId);
      if (!cohort) { res.status(400).json({ success: false, message: 'That class schedule is no longer available.' }); return; }
      if (cohort.seatsLeft === 0) { res.status(409).json({ success: false, message: 'That class is full. Please choose another date.' }); return; }
    }

    const existing: any = await Enrollment.findOne({ userId: user._id, courseId: course._id, format });
    if (existing?.status === 'ACTIVE') {
      res.status(409).json({ success: false, message: 'You are already enrolled in this course.', data: existing }); return;
    }

    const price = effectivePrice(fmt);
    const base = {
      userEmail: user.email ?? '',
      userName:  user.name ?? '',
      courseTitle: course.title,
      courseSlug:  course.slug,
      cohortId:        cohort ? cohort._id : null,
      cohortLabel:     cohort ? cohort.label : '',
      cohortStartDate: cohort ? cohort.startDate : null,
      currency: 'USD',
    };

    const enrollment: any = await Enrollment.findOneAndUpdate(
      { userId: user._id, courseId: course._id, format },
      { $set: { ...base, status: 'PENDING', amount: price } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Free format — activate immediately.
    if (price <= 0) {
      const active = await activateEnrollment(enrollment._id.toString(), '', '', 0);
      res.status(201).json({ success: true, data: { enrollment: active, checkoutUrl: null } });
      return;
    }

    const formatLabel = format === 'LIVE' ? `Live online class — ${cohort.label}` : 'Self-paced';
    let session: any;
    try {
      session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: user.email,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(price * 100),
          product_data: {
            name: course.title,
            description: formatLabel,
            ...(absoluteImageUrl(course.thumbnailUrl) ? { images: [absoluteImageUrl(course.thumbnailUrl)!] } : {}),
          },
        },
      }],
      metadata: { type: 'course', enrollmentId: enrollment._id.toString(), userId: user._id.toString() },
      success_url: `${process.env.FRONTEND_URL}/enrollment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${process.env.FRONTEND_URL}/courses/${course.slug}/enroll?format=${format === 'LIVE' ? 'live' : 'self-paced'}${cohort ? `&cohort=${cohort._id}` : ''}&cancelled=1`,
      });
    } catch (stripeErr: any) {
      // Never surface Stripe auth errors as 401 — the client would treat it as the learner's session expiring.
      console.error('Stripe checkout error (course enrollment):', stripeErr?.message);
      res.status(502).json({ success: false, message: 'Payment is temporarily unavailable. Please try again shortly or contact us to enroll.' });
      return;
    }

    enrollment.stripeSessionId = session.id;
    await enrollment.save();

    res.status(201).json({ success: true, data: { enrollment, checkoutUrl: session.url } });
  } catch (err) { next(err); }
};

// ── Verify a Checkout session (enrollment success page) ──────────────────────
export const verifyEnrollmentSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { sessionId } = req.params;
    const enrollment: any = await Enrollment.findOne({ stripeSessionId: sessionId, userId: req.user!._id });
    if (!enrollment) { res.status(404).json({ success: false, message: 'Enrollment not found.' }); return; }

    let current = enrollment;
    if (enrollment.status === 'PENDING') {
      let session: any = null;
      try { session = await getStripe().checkout.sessions.retrieve(sessionId); }
      catch (stripeErr: any) { console.error('Stripe retrieve error (course enrollment):', stripeErr?.message); }
      if (session && session.payment_status === 'paid' && session.metadata?.enrollmentId === enrollment._id.toString()) {
        current = await activateEnrollment(
          enrollment._id.toString(), session.id, session.payment_intent ?? '', (session.amount_total ?? 0) / 100,
        );
      }
    }
    const course = await Course.findById(current.courseId).select('title slug thumbnailUrl category level live.sessionLength').lean();
    res.json({ success: true, data: { enrollment: current, course } });
  } catch (err) { next(err); }
};

// ── Get a single enrollment (free enrollment success page) ───────────────────
export const getMyEnrollment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const enrollment = await Enrollment.findOne({ _id: req.params.id, userId: req.user!._id }).lean();
    if (!enrollment) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const course = await Course.findById(enrollment.courseId).select('title slug thumbnailUrl category level live.sessionLength').lean();
    res.json({ success: true, data: { enrollment, course } });
  } catch (err) { next(err); }
};

// ── My enrollments ───────────────────────────────────────────────────────────
export const getMyEnrollments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rows = await Enrollment.find({ userId: req.user!._id, status: 'ACTIVE' })
      .sort({ activatedAt: -1 })
      .populate('courseId', 'title slug thumbnailUrl category level selfPaced.durationHours selfPaced.lessonCount live.sessionLength live.durationWeeks live.cohorts instructor.name curriculum.lessons._id')
      .lean();

    const data = rows.map((e: any) => {
      const course = e.courseId;
      let cohort = null;
      if (e.cohortId && course?.live?.cohorts) {
        const c = course.live.cohorts.find((x: any) => x._id.toString() === e.cohortId.toString());
        if (c) {
          // No end date set → the class ends after its advertised number of weeks.
          const weeks = course.live?.durationWeeks ?? 0;
          const endDate = c.endDate ?? (weeks > 0 ? new Date(new Date(c.startDate).getTime() + weeks * 7 * 86_400_000) : null);
          cohort = { label: c.label, startDate: c.startDate, endDate, schedule: c.schedule, timezone: c.timezone };
        }
      }
      // Progress against the course's current lessons (see progressFor).
      const progress = course?.curriculum && hasLessonIds(course) ? progressFor(e.completedLessonIds, allLessonIds(course)) : null;
      if (course?.live) delete course.live.cohorts;
      if (course) delete course.curriculum;
      return {
        ...e,
        ...(progress ? { completedLessonIds: progress.done, progressPercent: progress.percent } : {}),
        course, courseId: course?._id ?? null, cohort,
      };
    });
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};

// ── Learn: full course content for enrolled learners ─────────────────────────
/**
 * Returns lesson content, linked resources, the learner's progress and — for live
 * enrollments — their class details including the private meeting link.
 * Access requires an ACTIVE enrollment (enforced here, not just in the UI).
 */
export const getLearn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const course: any = await Course.findOne({ slug: req.params.slug }).lean();
    if (!course) { res.status(404).json({ success: false, message: 'Course not found.' }); return; }

    const enrollments: any[] = await Enrollment.find({ userId: req.user!._id, courseId: course._id, status: 'ACTIVE' }).lean();
    if (!enrollments.length) {
      res.status(403).json({ success: false, code: 'NOT_ENROLLED', message: 'Enroll in this course to access its lessons.' });
      return;
    }
    await ensureCurriculumIds(course);
    const resources = await linkedResources(course.curriculum);

    const live = enrollments.find(e => e.format === 'LIVE');
    let cohort: any = null;
    if (live?.cohortId) {
      const c = (course.live?.cohorts ?? []).find((x: any) => String(x._id) === String(live.cohortId));
      if (c) cohort = { _id: c._id, label: c.label, startDate: c.startDate, endDate: c.endDate, schedule: c.schedule, timezone: c.timezone, meetingUrl: c.meetingUrl ?? '' };
    }

    // Progress is shared across a learner's enrollments in the same course.
    const completed = [...new Set(enrollments.flatMap(e => e.completedLessonIds ?? []))];
    const last = enrollments.map(e => e.lastLessonId).find(Boolean) ?? '';
    const total = allLessonIds(course).length;

    res.json({
      success: true,
      data: {
        course: {
          _id: course._id, title: course.title, slug: course.slug, subtitle: course.subtitle, category: course.category,
          level: course.level, thumbnailUrl: course.thumbnailUrl, instructor: course.instructor, certificate: course.certificate,
          live: { sessionsPerWeek: course.live?.sessionsPerWeek, sessionLength: course.live?.sessionLength, durationWeeks: course.live?.durationWeeks },
          curriculum: (course.curriculum ?? []).map((m: any) => ({
            _id: m._id, title: m.title, summary: m.summary,
            lessons: (m.lessons ?? []).map((l: any) => ({
              _id: l._id, title: l.title, duration: l.duration, isPreview: l.isPreview,
              videoUrl: l.videoUrl ?? '', content: l.content ?? '',
              resource: l.resourceId ? (resources.get(String(l.resourceId)) ?? null) : null,
            })),
          })),
        },
        formats: enrollments.map(e => e.format),
        cohort,
        progress: {
          completedLessonIds: completed,
          lastLessonId: last,
          totalLessons: total,
          percent: total ? Math.round((completed.filter(id => allLessonIds(course).includes(id)).length / total) * 100) : 0,
        },
      },
    });
  } catch (err) { next(err); }
};

// ── Learn: record lesson progress ────────────────────────────────────────────
export const updateProgress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { lessonId, completed } = req.body as { lessonId?: string; completed?: boolean };
    if (!lessonId || typeof lessonId !== 'string') { res.status(400).json({ success: false, message: 'lessonId is required.' }); return; }

    const course: any = await Course.findOne({ slug: req.params.slug }).lean();
    if (!course) { res.status(404).json({ success: false, message: 'Course not found.' }); return; }
    await ensureCurriculumIds(course);
    const ids = allLessonIds(course);
    if (!ids.includes(lessonId)) { res.status(400).json({ success: false, message: 'Unknown lesson.' }); return; }

    const enrollments: any[] = await Enrollment.find({ userId: req.user!._id, courseId: course._id, status: 'ACTIVE' });
    if (!enrollments.length) {
      res.status(403).json({ success: false, code: 'NOT_ENROLLED', message: 'Enroll in this course to track progress.' });
      return;
    }

    const done = new Set<string>(enrollments.flatMap(e => e.completedLessonIds ?? []).filter(id => ids.includes(id)));
    if (completed === true) done.add(lessonId);
    if (completed === false) done.delete(lessonId);
    const percent = ids.length ? Math.round((done.size / ids.length) * 100) : 0;
    const now = new Date();

    for (const e of enrollments) {
      e.completedLessonIds = [...done];
      e.lastLessonId = lessonId;
      e.progressPercent = percent;
      e.lastAccessedAt = now;
      e.completedAt = percent === 100 ? (e.completedAt ?? now) : null;
      await e.save();
    }
    res.json({ success: true, data: { completedLessonIds: [...done], lastLessonId: lessonId, percent, totalLessons: ids.length } });
  } catch (err) { next(err); }
};

// ── Admin ────────────────────────────────────────────────────────────────────
const ADMIN_FIELDS = [
  'title', 'subtitle', 'description', 'category', 'level', 'language', 'thumbnailUrl', 'tags',
  'outcomes', 'requirements', 'audience', 'tools', 'curriculum', 'instructor', 'faqs', 'certificate',
  'selfPaced', 'live', 'isFeatured', 'isPublished', 'sortOrder', 'slug',
];

function pickCourseFields(body: any): any {
  const out: any = {};
  for (const k of ADMIN_FIELDS) if (body[k] !== undefined) out[k] = body[k];
  if (typeof out.slug === 'string' && !out.slug.trim()) delete out.slug;
  if (Array.isArray(out.curriculum)) {
    // Keep valid existing ids (so learner progress survives edits); let Mongoose create new ones otherwise.
    out.curriculum = out.curriculum.map((m: any) => {
      const mod: any = { ...m };
      if (!(mod._id && mongoose.isValidObjectId(mod._id))) delete mod._id;
      mod.lessons = (m.lessons ?? []).map((l: any) => {
        const les: any = { ...l, resourceId: l.resourceId && mongoose.isValidObjectId(l.resourceId) ? l.resourceId : null };
        if (!(les._id && mongoose.isValidObjectId(les._id))) delete les._id;
        delete les.resource;
        return les;
      });
      return mod;
    });
  }
  return out;
}

/** Business rules enforced on the server regardless of what the admin UI sends. */
function validateCourseFields(f: any, existing?: any): string | null {
  const sp = f.selfPaced ?? existing?.selfPaced;
  const lv = f.live ?? existing?.live;
  if (!sp?.enabled && !lv?.enabled) return 'Enable at least one learning format (self-paced or live).';
  for (const [name, fmt] of [['Self-paced', sp], ['Live', lv]] as const) {
    if (!fmt) continue;
    if (fmt.price != null && (typeof fmt.price !== 'number' || fmt.price < 0)) return `${name} price must be 0 or more.`;
    if (fmt.salePrice != null && (typeof fmt.salePrice !== 'number' || fmt.salePrice < 0)) return `${name} sale price must be 0 or more.`;
  }
  for (const [i, c] of (Array.isArray(f.live?.cohorts) ? f.live.cohorts : []).entries()) {
    const start = new Date(c.startDate);
    if (!String(c.label ?? '').trim() || isNaN(start.getTime())) return `Live class ${i + 1}: a name and valid start date are required.`;
    if (c.endDate && new Date(c.endDate) < start) return `Live class ${i + 1}: end date is before the start date.`;
  }
  return null;
}

export const adminGetCourses = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const courses = await Course.find().sort({ sortOrder: 1, createdAt: -1 }).lean();
    const counts = await Enrollment.aggregate([
      { $match: { status: 'ACTIVE' } },
      { $group: { _id: { course: '$courseId', format: '$format' }, n: { $sum: 1 } } },
    ]);
    const map: Record<string, { selfPaced: number; live: number }> = {};
    for (const r of counts) {
      const k = r._id.course.toString();
      map[k] ??= { selfPaced: 0, live: 0 };
      if (r._id.format === 'LIVE') map[k].live = r.n; else map[k].selfPaced = r.n;
    }
    res.json({
      success: true,
      count: courses.length,
      data: courses.map((c: any) => ({ ...c, enrollmentCounts: map[c._id.toString()] ?? { selfPaced: 0, live: 0 } })),
    });
  } catch (err) { next(err); }
};

export const adminGetCourse = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const course = await Course.findById(req.params.id).lean();
    if (!course) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    res.json({ success: true, data: course });
  } catch (err) { next(err); }
};

export const adminCreateCourse = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const fields = pickCourseFields(req.body);
    if (!fields.title?.trim()) { res.status(400).json({ success: false, message: 'Title is required.' }); return; }
    const invalid = validateCourseFields(fields);
    if (invalid) { res.status(400).json({ success: false, message: invalid }); return; }
    const course = await Course.create(fields);
    audit(req, 'course.create', String(course._id), { title: course.title });
    res.status(201).json({ success: true, data: course });
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ success: false, message: 'A course with this URL slug already exists.' }); return; }
    next(err);
  }
};

export const adminUpdateCourse = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const course: any = await Course.findById(req.params.id);
    if (!course) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const fields = pickCourseFields(req.body);
    if (fields.title !== undefined && !String(fields.title).trim()) {
      res.status(400).json({ success: false, message: 'Title is required.' }); return;
    }
    const invalid = validateCourseFields(fields, course);
    if (invalid) { res.status(400).json({ success: false, message: invalid }); return; }

    // Seat counts are owned by the server (enrollments change them); keep the stored
    // value for existing cohorts so an admin edit can't overwrite concurrent enrollments.
    if (Array.isArray(fields.live?.cohorts)) {
      // A class with enrolled learners cannot be removed — it holds their schedule and meeting link.
      const kept = new Set(fields.live.cohorts.map((c: any) => String(c._id ?? '')));
      const removed = (course.live?.cohorts ?? []).filter((c: any) => !kept.has(String(c._id)));
      if (removed.length) {
        const enrolled = await Enrollment.countDocuments({
          courseId: course._id, status: 'ACTIVE', cohortId: { $in: removed.map((c: any) => c._id) },
        });
        if (enrolled > 0) {
          res.status(409).json({
            success: false,
            message: `A live class you removed has ${enrolled} enrolled learner(s). Close it for enrollment instead of removing it.`,
          }); return;
        }
      }
      const taken = new Map<string, number>(
        (course.live?.cohorts ?? []).map((c: any) => [c._id.toString(), c.seatsTaken ?? 0])
      );
      fields.live.cohorts = fields.live.cohorts.map((c: any) => ({
        ...c,
        seatsTaken: c._id && taken.has(String(c._id)) ? taken.get(String(c._id)) : 0,
      }));
    }
    const before = { title: course.title, slug: course.slug, lessons: allLessonIds(course).join() };
    course.set(fields);
    await course.save();
    // Lessons added/removed → learners' stored progress no longer matches; recompute it.
    if (before.lessons !== allLessonIds(course).join()) await resyncCourseProgress(course);
    // Enrollments keep a snapshot of the title/slug for learners' course links — keep it current.
    if (before.title !== course.title || before.slug !== course.slug) {
      await Enrollment.updateMany({ courseId: course._id }, { $set: { courseTitle: course.title, courseSlug: course.slug } });
    }
    // Keep enrollment snapshots of renamed/rescheduled classes in step too.
    for (const c of course.live?.cohorts ?? []) {
      await Enrollment.updateMany(
        { courseId: course._id, cohortId: c._id, $or: [{ cohortLabel: { $ne: c.label } }, { cohortStartDate: { $ne: c.startDate } }] },
        { $set: { cohortLabel: c.label, cohortStartDate: c.startDate } },
      );
    }
    audit(req, 'course.update', String(course._id), { fields: Object.keys(fields) });
    res.json({ success: true, data: course });
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ success: false, message: 'A course with this URL slug already exists.' }); return; }
    next(err);
  }
};

export const adminDeleteCourse = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const active = await Enrollment.countDocuments({ courseId: req.params.id, status: 'ACTIVE' });
    if (active > 0) {
      res.status(409).json({
        success: false,
        message: `This course has ${active} active enrollment(s). Unpublish it instead of deleting.`,
      }); return;
    }
    const deleted = await Course.findByIdAndDelete(req.params.id);
    if (!deleted) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    // Abandoned checkouts are dropped; cancelled/refunded records are payment history and are kept
    // (they carry the course title snapshot, so the enrollments list still reads correctly).
    await Enrollment.deleteMany({ courseId: req.params.id, status: 'PENDING' });
    audit(req, 'course.delete', String(req.params.id), { title: deleted.title });
    res.json({ success: true, data: null });
  } catch (err) { next(err); }
};

export const adminGetEnrollments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { courseId, status, format } = req.query as Record<string, string>;
    const filter: any = {};
    if (courseId && mongoose.isValidObjectId(courseId)) filter.courseId = courseId;
    if (status) filter.status = status;
    if (format) filter.format = format;
    const rows: any[] = await Enrollment.find(filter).sort({ createdAt: -1 }).limit(500)
      .select('-stripeSessionId -stripePaymentIntentId').lean();
    // Same progress figure the learner sees on My learning (against the current lessons).
    const courseIds = [...new Set(rows.map(r => String(r.courseId)))];
    const courses: any[] = await Course.find({ _id: { $in: courseIds } }).select('curriculum.lessons._id').lean();
    const lessons = new Map(courses.map(c => [String(c._id), hasLessonIds(c) ? allLessonIds(c) : null]));
    const data = rows.map(({ completedLessonIds, ...r }) => {
      const ids = lessons.get(String(r.courseId));
      return {
        ...r,
        completedLessons: ids ? progressFor(completedLessonIds, ids).done.length : (completedLessonIds ?? []).length,
        totalLessons: ids ? ids.length : null,
        progressPercent: ids ? progressFor(completedLessonIds, ids).percent : r.progressPercent,
      };
    });
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};

export const adminUpdateEnrollmentStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status } = req.body as { status: string };
    if (!['ACTIVE', 'CANCELLED', 'REFUNDED'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid status.' }); return;
    }
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const e: any = await Enrollment.findById(req.params.id);
    if (!e) { res.status(404).json({ success: false, message: 'Not found.' }); return; }

    const wasActive = e.status === 'ACTIVE';
    const nowActive = status === 'ACTIVE';

    // Re-activating a live seat must respect the class capacity.
    if (nowActive && !wasActive && e.format === 'LIVE' && e.cohortId) {
      const course: any = await Course.findById(e.courseId).select('live.cohorts').lean();
      const cohort = course?.live?.cohorts?.find((c: any) => String(c._id) === String(e.cohortId));
      if (!cohort) {
        res.status(409).json({ success: false, message: 'This enrollment\'s live class no longer exists.' }); return;
      }
      if (cohort.seatsTotal > 0 && (cohort.seatsTaken ?? 0) >= cohort.seatsTotal) {
        res.status(409).json({ success: false, message: 'That live class is full. Increase its seats before activating.' }); return;
      }
    }
    e.status = status;
    if (nowActive && !e.activatedAt) e.activatedAt = new Date();
    await e.save();

    // Keep cohort seat counts in step with manual changes.
    if (e.format === 'LIVE' && e.cohortId && wasActive !== nowActive) {
      await Course.updateOne(
        { _id: e.courseId, 'live.cohorts._id': e.cohortId },
        { $inc: { 'live.cohorts.$.seatsTaken': nowActive ? 1 : -1 } }
      );
    }
    audit(req, 'enrollment.status', String(e._id), { from: wasActive ? 'ACTIVE' : 'inactive', to: status });
    res.json({ success: true, data: e });
  } catch (err) { next(err); }
};
