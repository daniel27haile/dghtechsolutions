import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import Exercise, { EXERCISE_RUNTIMES, MAX_FILES, MAX_FILE_CHARS } from '../models/Exercise';
import ExerciseProgress from '../models/ExerciseProgress';
import ExerciseActivity from '../models/ExerciseActivity';
import Course from '../models/Course';
import Enrollment from '../models/Enrollment';
import { audit } from '../services/auditLog';

/** Failed checks needed before the solution can be revealed (passing unlocks it too). */
export const SOLUTION_UNLOCK_ATTEMPTS = 3;

// ── Learner-local calendar days ("YYYY-MM-DD") ──────────────────────────────
const DAY_MS = 86_400_000;
const utcDay = (d: Date) => d.toISOString().slice(0, 10);
const shiftDay = (day: string, by: number) => utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS));

/**
 * The learner's local date as sent by the browser, accepted only when it is within
 * a day of the server's UTC date (time zones span UTC-12 to UTC+14); otherwise UTC today.
 */
export function learnerDay(raw: unknown, now = new Date()): string {
  const today = utcDay(now);
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) return today;
  return [shiftDay(today, -1), today, shiftDay(today, 1)].includes(raw) ? raw : today;
}

const LIST_FIELDS = 'title slug summary runtime level estimatedMinutes tags access courseId sortOrder';

async function courseRefs(ids: any[]): Promise<Map<string, { _id: any; title: string; slug: string }>> {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const courses = await Course.find({ _id: { $in: unique } }).select('title slug').lean();
  return new Map(courses.map((c: any) => [String(c._id), { _id: c._id, title: c.title, slug: c.slug }]));
}

/** Free exercises are open to everyone; enrolled-only ones need an ACTIVE enrollment in their course. */
async function canAccess(exercise: any, user: any): Promise<boolean> {
  if (exercise.access !== 'enrolled') return true;
  if (!user || !exercise.courseId) return false;
  return !!(await Enrollment.exists({ userId: user._id, courseId: exercise.courseId, status: 'ACTIVE' }));
}

async function findPublished(slug: string) {
  return Exercise.findOne({ slug: String(slug).toLowerCase(), isPublished: true }).lean();
}

function progressView(p: any) {
  if (!p) return null;
  return {
    files: p.files ?? [],
    status: p.status,
    attempts: p.attempts ?? 0,
    lastResult: p.lastResult ?? null,
    passedAt: p.passedAt ?? null,
    updatedAt: p.updatedAt,
  };
}

// ── Public: list ─────────────────────────────────────────────────────────────
export const getExercises = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const filter: Record<string, unknown> = { isPublished: true };
    const runtime = String(req.query.runtime ?? '');
    if ((EXERCISE_RUNTIMES as readonly string[]).includes(runtime)) filter.runtime = runtime;
    if (req.query.course && mongoose.isValidObjectId(String(req.query.course))) filter.courseId = String(req.query.course);

    const exercises: any[] = await Exercise.find(filter).select(LIST_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean();
    const courses = await courseRefs(exercises.map(e => e.courseId));

    let statuses = new Map<string, string>();
    if (req.user && exercises.length) {
      const rows = await ExerciseProgress.find({ userId: req.user._id, exerciseId: { $in: exercises.map(e => e._id) } })
        .select('exerciseId status').lean();
      statuses = new Map(rows.map((r: any) => [String(r.exerciseId), r.status]));
    }

    res.json({
      success: true,
      data: exercises.map(e => ({
        _id: e._id, title: e.title, slug: e.slug, summary: e.summary, runtime: e.runtime, level: e.level,
        estimatedMinutes: e.estimatedMinutes, tags: e.tags, access: e.access,
        course: e.courseId ? (courses.get(String(e.courseId)) ?? null) : null,
        status: statuses.get(String(e._id)) ?? null,
      })),
    });
  } catch (err) { next(err); }
};

// ── Public: detail (files and tests only when the learner has access) ────────
export const getExercise = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const e: any = await findPublished(req.params.slug);
    if (!e) { res.status(404).json({ success: false, message: 'Exercise not found.' }); return; }

    const course = e.courseId ? ((await courseRefs([e.courseId])).get(String(e.courseId)) ?? null) : null;
    const base = {
      _id: e._id, title: e.title, slug: e.slug, summary: e.summary, runtime: e.runtime, level: e.level,
      estimatedMinutes: e.estimatedMinutes, tags: e.tags, access: e.access, course,
    };

    if (!(await canAccess(e, req.user))) {
      res.json({ success: true, data: { ...base, locked: true } });
      return;
    }

    const progress = req.user ? await ExerciseProgress.findOne({ userId: req.user._id, exerciseId: e._id }).lean() : null;
    res.json({
      success: true,
      data: {
        ...base,
        locked: false,
        instructions: e.instructions,
        starterFiles: e.starterFiles,
        tests: e.tests,
        hints: e.hints,
        setupSql: e.setupSql ?? '',
        hasSolution: (e.solutionFiles ?? []).length > 0,
        solutionUnlockAttempts: SOLUTION_UNLOCK_ATTEMPTS,
        progress: progressView(progress),
      },
    });
  } catch (err) { next(err); }
};

// ── Learner: solution (after passing or a few attempts) ─────────────────────
export const getSolution = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const e: any = await findPublished(req.params.slug);
    if (!e) { res.status(404).json({ success: false, message: 'Exercise not found.' }); return; }
    if (!(await canAccess(e, req.user))) { res.status(403).json({ success: false, code: 'NOT_ENROLLED', message: 'Enroll in the course to open this exercise.' }); return; }
    if (!(e.solutionFiles ?? []).length) { res.status(404).json({ success: false, message: 'This exercise has no solution yet.' }); return; }

    const p: any = await ExerciseProgress.findOne({ userId: req.user!._id, exerciseId: e._id }).lean();
    if (!p || (p.status !== 'PASSED' && (p.attempts ?? 0) < SOLUTION_UNLOCK_ATTEMPTS)) {
      res.status(403).json({ success: false, code: 'SOLUTION_LOCKED', message: `Run the tests ${SOLUTION_UNLOCK_ATTEMPTS} times to unlock the solution.` });
      return;
    }
    res.json({ success: true, data: { files: e.solutionFiles } });
  } catch (err) { next(err); }
};

// ── Learner: save code and/or a test result ──────────────────────────────────
export const saveProgress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const e: any = await findPublished(req.params.slug);
    if (!e) { res.status(404).json({ success: false, message: 'Exercise not found.' }); return; }
    if (!(await canAccess(e, req.user))) { res.status(403).json({ success: false, code: 'NOT_ENROLLED', message: 'Enroll in the course to open this exercise.' }); return; }

    const { files, result, day } = req.body as { files?: unknown; result?: unknown; day?: unknown };
    const update: Record<string, any> = {};
    const inc: Record<string, number> = {};

    if (files !== undefined) {
      const allowed = new Set((e.starterFiles ?? []).map((f: any) => f.name));
      if (!Array.isArray(files) || files.length > MAX_FILES) { res.status(400).json({ success: false, message: 'Invalid files.' }); return; }
      const clean: { name: string; content: string }[] = [];
      for (const f of files as any[]) {
        if (!f || typeof f.name !== 'string' || typeof f.content !== 'string' || !allowed.has(f.name)) {
          res.status(400).json({ success: false, message: 'Invalid files.' }); return;
        }
        if (f.content.length > MAX_FILE_CHARS) { res.status(400).json({ success: false, message: `${f.name} is too long.` }); return; }
        if (!clean.some(c => c.name === f.name)) clean.push({ name: f.name, content: f.content });
      }
      update.files = clean;
    }

    let passedNow = false;
    if (result !== undefined) {
      const r = result as any;
      const passed = Number(r?.passed), total = Number(r?.total);
      if (!Number.isInteger(passed) || !Number.isInteger(total) || passed < 0 || total < 0 || passed > total || total > 500) {
        res.status(400).json({ success: false, message: 'Invalid result.' }); return;
      }
      update.lastResult = { passed, total };
      inc.attempts = 1;
      passedNow = total > 0 && passed === total;
    }

    if (!Object.keys(update).length) { res.status(400).json({ success: false, message: 'Nothing to save.' }); return; }

    const filter = { userId: req.user!._id, exerciseId: e._id };
    let p: any = await ExerciseProgress.findOneAndUpdate(
      filter,
      { $set: update, ...(Object.keys(inc).length ? { $inc: inc } : {}) },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    // Passing is permanent — a later failing run doesn't take it away. The conditional
    // update makes "first pass" count once even if two saves race.
    let firstPass = false;
    if (passedNow && p.status !== 'PASSED') {
      const passedDoc = await ExerciseProgress.findOneAndUpdate(
        { ...filter, status: { $ne: 'PASSED' } }, { $set: { status: 'PASSED', passedAt: new Date() } }, { new: true },
      );
      if (passedDoc) { p = passedDoc; firstPass = true; }
    }
    // Every Check counts towards the learner's daily activity.
    if (result !== undefined) {
      await ExerciseActivity.updateOne(
        { userId: req.user!._id, day: learnerDay(day) },
        { $inc: { checks: 1, passes: firstPass ? 1 : 0 } },
        { upsert: true },
      );
    }
    res.json({ success: true, data: progressView(p) });
  } catch (err) { next(err); }
};

// ── Learner: practice summary for "My learning" ──────────────────────────────
export const getMySummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;
    const today = learnerDay(req.query.today);

    // Exercises this learner can open: free ones plus those in courses they're enrolled in.
    const courseIds = await Enrollment.find({ userId, status: 'ACTIVE' }).distinct('courseId');
    const exercises: any[] = await Exercise.find({
      isPublished: true,
      $or: [{ access: 'free' }, { courseId: { $in: courseIds } }],
    }).select('title slug runtime level estimatedMinutes courseId').sort({ sortOrder: 1, createdAt: 1 }).lean();

    const progress: any[] = await ExerciseProgress.find({ userId, exerciseId: { $in: exercises.map(e => e._id) } })
      .select('exerciseId status lastResult updatedAt').sort({ updatedAt: -1 }).lean();
    const byId = new Map(progress.map(p => [String(p.exerciseId), p]));
    const view = (e: any) => ({ slug: e.slug, title: e.title, runtime: e.runtime, level: e.level, estimatedMinutes: e.estimatedMinutes });

    const byRuntime = EXERCISE_RUNTIMES
      .map(runtime => {
        const list = exercises.filter(e => e.runtime === runtime);
        return { runtime, total: list.length, passed: list.filter(e => byId.get(String(e._id))?.status === 'PASSED').length };
      })
      .filter(r => r.total > 0);

    // Continue: the most recently touched exercise that isn't passed yet.
    const lastOpen = progress.find(p => p.status !== 'PASSED');
    const continueEx = lastOpen ? exercises.find(e => String(e._id) === String(lastOpen.exerciseId)) : null;

    // Suggested: not started yet — course exercises first, then languages already practised, then catalog order.
    const used = new Set(progress.map(p => exercises.find(e => String(e._id) === String(p.exerciseId))?.runtime).filter(Boolean));
    const fresh = exercises.filter(e => !byId.has(String(e._id)));
    const suggested = fresh.find(e => e.courseId && courseIds.some(c => String(c) === String(e.courseId)))
      ?? fresh.find(e => used.has(e.runtime))
      ?? fresh[0] ?? null;

    const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
    const activity: any[] = await ExerciseActivity.find({ userId, day: { $in: days } }).select('day checks passes').lean();
    const week = days.map(day => {
      const a = activity.find(x => x.day === day);
      return { day, checks: a?.checks ?? 0, passes: a?.passes ?? 0 };
    });

    res.json({
      success: true,
      data: {
        totals: {
          available: exercises.length,
          passed: progress.filter(p => p.status === 'PASSED').length,
          inProgress: progress.filter(p => p.status !== 'PASSED').length,
        },
        byRuntime,
        continue: continueEx ? { ...view(continueEx), lastResult: lastOpen.lastResult ?? null, updatedAt: lastOpen.updatedAt } : null,
        suggested: suggested ? view(suggested) : null,
        week,
        activeDays: week.filter(d => d.checks > 0).length,
      },
    });
  } catch (err) { next(err); }
};

// ── Admin ────────────────────────────────────────────────────────────────────
const ADMIN_FIELDS = [
  'title', 'slug', 'summary', 'instructions', 'runtime', 'level', 'estimatedMinutes', 'tags',
  'starterFiles', 'solutionFiles', 'tests', 'hints', 'setupSql', 'access', 'courseId', 'isPublished', 'sortOrder',
] as const;

function pickFields(body: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of ADMIN_FIELDS) if (body?.[k] !== undefined) out[k] = body[k];
  if (out.courseId === '') out.courseId = null;
  return out;
}

export const adminGetExercises = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const exercises: any[] = await Exercise.find().select(`${LIST_FIELDS} isPublished updatedAt`).sort({ sortOrder: 1, createdAt: 1 }).lean();
    const passed = await ExerciseProgress.aggregate([
      { $group: { _id: '$exerciseId', learners: { $sum: 1 }, passed: { $sum: { $cond: [{ $eq: ['$status', 'PASSED'] }, 1, 0] } } } },
    ]);
    const stats = new Map(passed.map((s: any) => [String(s._id), { learners: s.learners, passed: s.passed }]));
    res.json({ success: true, data: exercises.map(e => ({ ...e, stats: stats.get(String(e._id)) ?? { learners: 0, passed: 0 } })) });
  } catch (err) { next(err); }
};

export const adminGetExercise = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const e = await Exercise.findById(req.params.id).lean();
    if (!e) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    res.json({ success: true, data: e });
  } catch (err) { next(err); }
};

export const adminCreateExercise = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const e = await Exercise.create(pickFields(req.body));
    audit(req, 'exercise.create', String(e._id), { title: e.title });
    res.status(201).json({ success: true, data: e });
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ success: false, message: 'An exercise with this URL slug already exists.' }); return; }
    next(err);
  }
};

export const adminUpdateExercise = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const e = await Exercise.findById(req.params.id);
    if (!e) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    e.set(pickFields(req.body));
    await e.save();
    audit(req, 'exercise.update', String(e._id), { title: e.title });
    res.json({ success: true, data: e });
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ success: false, message: 'An exercise with this URL slug already exists.' }); return; }
    next(err);
  }
};

export const adminDeleteExercise = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const e = await Exercise.findByIdAndDelete(req.params.id);
    if (!e) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    await ExerciseProgress.deleteMany({ exerciseId: e._id });
    audit(req, 'exercise.delete', String(e._id), { title: e.title });
    res.json({ success: true });
  } catch (err) { next(err); }
};
