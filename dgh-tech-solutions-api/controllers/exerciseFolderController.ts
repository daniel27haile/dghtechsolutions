import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import ExerciseFolder from '../models/ExerciseFolder';
import Exercise, { EXERCISE_LEVELS } from '../models/Exercise';
import ExerciseProgress from '../models/ExerciseProgress';
import { audit } from '../services/auditLog';
import { BIG_BATCH, FolderLock, earlyUnlockState, folderLocks } from '../services/exerciseFolders';
import { LevelPreview, cachedHighlights, levelHighlights, storeHighlights } from '../services/levelHighlights';

/**
 * Exercise folders: a language's questions grouped into Easy → Medium → Advanced levels.
 * Public routes only show published folders and their published exercises.
 */

const EXERCISE_FIELDS = 'title slug summary runtime level estimatedMinutes tags access folderId sortOrder';

async function statusesFor(userId: any, exerciseIds: any[]): Promise<Map<string, string>> {
  if (!userId || !exerciseIds.length) return new Map();
  const rows = await ExerciseProgress.find({ userId, exerciseId: { $in: exerciseIds } }).select('exerciseId status').batchSize(BIG_BATCH).lean();
  return new Map(rows.map((r: any) => [String(r.exerciseId), r.status]));
}

/**
 * A level is locked until the learner can open its first question. An empty level
 * ("coming soon") counts as locked while any earlier question is unpassed.
 */
function levelLocked(own: any[], level: string, locks: Map<string, FolderLock>, statuses: Map<string, string>): boolean {
  const first = own.find(e => e.level === level);
  // A level opens when the learner reaches it in order; a question opened early inside it doesn't open the level.
  if (first) { const l = locks.get(String(first._id)); return !!(l?.locked || l?.ahead); }
  const earlier = EXERCISE_LEVELS.slice(0, EXERCISE_LEVELS.indexOf(level as any));
  return own.some(e => earlier.includes(e.level) && statuses.get(String(e._id)) !== 'PASSED');
}

const levelCounts = (exercises: any[], statuses: Map<string, string>, level: string) => {
  const list = exercises.filter(e => e.level === level);
  return {
    total: list.length,
    passed: list.filter(e => statuses.get(String(e._id)) === 'PASSED').length,
    started: list.filter(e => statuses.has(String(e._id))).length,
  };
};

/**
 * Per-level preview (main topics + notes count) for the path cards. Notes are only
 * read for folders whose cached preview is missing or out of date.
 */
async function levelPreviews(folders: any[]): Promise<Map<string, Record<string, LevelPreview>>> {
  const out = new Map<string, Record<string, LevelPreview>>();
  const stale: any[] = [];
  for (const f of folders) {
    const hit = cachedHighlights(String(f._id), f.updatedAt);
    if (hit) out.set(String(f._id), hit); else stale.push(f._id);
  }
  if (stale.length) {
    const full: any[] = await ExerciseFolder.find({ _id: { $in: stale } }).select('levels.level levels.notes updatedAt').lean();
    for (const f of full) {
      const levels: Record<string, LevelPreview> = {};
      for (const l of f.levels ?? []) levels[l.level] = { ...levelHighlights(l.notes), notes: (l.notes ?? []).length };
      storeHighlights(String(f._id), f.updatedAt, levels);
      out.set(String(f._id), levels);
    }
  }
  return out;
}

// ── Public: published folders with per-level progress ───────────────────────
export const getFolders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const folders: any[] = await ExerciseFolder.find({ isPublished: true }).select('title slug runtime icon summary levels.level levels.intro sortOrder updatedAt')
      .sort({ sortOrder: 1, createdAt: 1 }).lean();
    // Independent lookups run together: each is a round trip to the database.
    const [previews, { exercises, statuses }, locks] = await Promise.all([
      levelPreviews(folders),
      (async () => {
        const exercises: any[] = folders.length
          ? await Exercise.find({ isPublished: true, folderId: { $in: folders.map(f => f._id) } }).select('level folderId sortOrder createdAt')
            .sort({ sortOrder: 1, createdAt: 1 }).batchSize(BIG_BATCH).lean()
          : [];
        return { exercises, statuses: await statusesFor(req.user?._id, exercises.map(e => e._id)) };
      })(),
      folderLocks(folders.map(f => f._id), req.user?._id),
    ]);

    res.json({
      success: true,
      data: folders.map(f => {
        const own = exercises.filter(e => String(e.folderId) === String(f._id));
        const levels = EXERCISE_LEVELS.map(level => ({
          level,
          intro: f.levels?.find((l: any) => l.level === level)?.intro ?? '',
          ...(previews.get(String(f._id))?.[level] ?? { highlights: [], moreTopics: 0, notes: 0 }),
          ...levelCounts(own, statuses, level),
          locked: levelLocked(own, level, locks, statuses),
        }));
        return {
          _id: f._id, title: f.title, slug: f.slug, runtime: f.runtime, icon: f.icon ?? '', summary: f.summary, levels,
          total: own.length, passed: levels.reduce((n, l) => n + l.passed, 0),
        };
      }),
    });
  } catch (err) { next(err); }
};

// ── Public: one folder with its levels, notes and questions ─────────────────
export const getFolder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const f: any = await ExerciseFolder.findOne({ slug: String(req.params.slug).toLowerCase(), isPublished: true }).lean();
    if (!f) { res.status(404).json({ success: false, message: 'Folder not found.' }); return; }
    const exercises: any[] = await Exercise.find({ isPublished: true, folderId: f._id }).select(EXERCISE_FIELDS)
      .sort({ sortOrder: 1, createdAt: 1 }).lean();
    const [statuses, locks, openedEarlyIds, unlockState] = await Promise.all([
      statusesFor(req.user?._id, exercises.map(e => e._id)),
      folderLocks([f._id], req.user?._id),
      req.user ? ExerciseProgress.find({ userId: req.user._id, unlockedEarly: true, exerciseId: { $in: exercises.map(e => e._id) } }).distinct('exerciseId') : Promise.resolve([]),
      req.user ? earlyUnlockState(req.user._id, [f._id]) : Promise.resolve(null),
    ]);
    const openedEarly = new Set((openedEarlyIds as any[]).map(String));
    const folderRef = { _id: f._id, title: f.title, slug: f.slug };
    const isLocked = (e: any) => !!locks.get(String(e._id))?.locked;

    res.json({
      success: true,
      data: {
        _id: f._id, title: f.title, slug: f.slug, runtime: f.runtime, icon: f.icon ?? '', summary: f.summary,
        // Signed in: how many questions can still be opened early in this path (3 per 24 hours).
        earlyUnlock: unlockState?.get(String(f._id)) ?? null,
        levels: EXERCISE_LEVELS.map(level => {
          const l = f.levels?.find((x: any) => x.level === level) ?? {};
          return {
            level,
            intro: l.intro ?? '',
            notes: l.notes ?? [],
            checklist: l.checklist ?? '',
            doneMessage: l.doneMessage ?? '',
            locked: levelLocked(exercises, level, locks, statuses),
            // Locked questions show their title (so learners see what's ahead, and can open one early)
            // but none of their content: no summary, instructions, files, tests or solution.
            exercises: exercises.filter(e => e.level === level).map(e => isLocked(e) ? {
              _id: e._id, title: e.title, slug: e.slug, summary: '', runtime: e.runtime, level: e.level, estimatedMinutes: e.estimatedMinutes,
              tags: [], access: e.access, course: null, folder: folderRef, status: null, locked: true,
            } : ({
              _id: e._id, title: e.title, slug: e.slug, summary: e.summary, runtime: e.runtime, level: e.level,
              estimatedMinutes: e.estimatedMinutes, tags: e.tags, access: e.access, course: null, folder: folderRef,
              status: statuses.get(String(e._id)) ?? null,
              locked: false,
              // Open ahead of the learner's place in the path: opened early from search.
              ...(openedEarly.has(String(e._id)) && locks.get(String(e._id))?.ahead ? { unlockedEarly: true } : {}),
            })),
          };
        }),
      },
    });
  } catch (err) { next(err); }
};

// ── Admin ────────────────────────────────────────────────────────────────────
const FOLDER_FIELDS = ['title', 'slug', 'runtime', 'icon', 'summary', 'levels', 'isPublished', 'sortOrder'] as const;

function pickFolderFields(body: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of FOLDER_FIELDS) if (body?.[k] !== undefined) out[k] = body[k];
  return out;
}

async function adminCounts(folderIds: any[]) {
  const rows = await Exercise.aggregate([
    { $match: { folderId: { $in: folderIds } } },
    { $group: { _id: { folder: '$folderId', level: '$level' }, total: { $sum: 1 }, published: { $sum: { $cond: ['$isPublished', 1, 0] } } } },
  ]);
  return (folderId: any) => EXERCISE_LEVELS.map(level => {
    const r = rows.find((x: any) => String(x._id.folder) === String(folderId) && x._id.level === level);
    return { level, total: r?.total ?? 0, published: r?.published ?? 0 };
  });
}

export const adminGetFolders = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const folders: any[] = await ExerciseFolder.find().select('title slug runtime icon summary isPublished sortOrder updatedAt')
      .sort({ sortOrder: 1, createdAt: 1 }).lean();
    const counts = await adminCounts(folders.map(f => f._id));
    res.json({ success: true, data: folders.map(f => ({ ...f, counts: counts(f._id) })) });
  } catch (err) { next(err); }
};

export const adminGetFolder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const f: any = await ExerciseFolder.findById(req.params.id).lean();
    if (!f) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const exercises: any[] = await Exercise.find({ folderId: f._id }).select('title slug runtime level isPublished sortOrder updatedAt')
      .sort({ sortOrder: 1, createdAt: 1 }).lean();
    const stats = await ExerciseProgress.aggregate([
      { $match: { exerciseId: { $in: exercises.map(e => e._id) } } },
      { $group: { _id: '$exerciseId', learners: { $sum: 1 }, passed: { $sum: { $cond: [{ $eq: ['$status', 'PASSED'] }, 1, 0] } } } },
    ]);
    const byId = new Map(stats.map((s: any) => [String(s._id), { learners: s.learners, passed: s.passed }]));
    res.json({
      success: true,
      data: { ...f, exercises: exercises.map(e => ({ ...e, stats: byId.get(String(e._id)) ?? { learners: 0, passed: 0 } })) },
    });
  } catch (err) { next(err); }
};

export const adminCreateFolder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const f = await ExerciseFolder.create(pickFolderFields(req.body));
    audit(req, 'exerciseFolder.create', String(f._id), { title: f.title });
    res.status(201).json({ success: true, data: f });
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ success: false, message: 'A folder with this URL slug already exists.' }); return; }
    next(err);
  }
};

export const adminUpdateFolder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const f = await ExerciseFolder.findById(req.params.id);
    if (!f) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const fields = pickFolderFields(req.body);
    if (fields.runtime !== undefined && fields.runtime !== f.runtime && (await Exercise.exists({ folderId: f._id }))) {
      res.status(400).json({ success: false, message: "A folder's language can't change while it has exercises." }); return;
    }
    f.set(fields);
    await f.save();
    audit(req, 'exerciseFolder.update', String(f._id), { title: f.title });
    res.json({ success: true, data: f });
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ success: false, message: 'A folder with this URL slug already exists.' }); return; }
    next(err);
  }
};

/** Only empty folders can be deleted, so no question (or learner's work) disappears with it. */
export const adminDeleteFolder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const count = await Exercise.countDocuments({ folderId: req.params.id });
    if (count) {
      res.status(409).json({ success: false, message: `This folder still has ${count} question${count === 1 ? '' : 's'}. Move or delete them first.` });
      return;
    }
    const f = await ExerciseFolder.findByIdAndDelete(req.params.id);
    if (!f) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    audit(req, 'exerciseFolder.delete', String(f._id), { title: f.title });
    res.json({ success: true });
  } catch (err) { next(err); }
};

/** Sets the order of one level's questions: body { level, ids } with every exercise of that level. */
export const adminReorderFolder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const { level, ids } = req.body as { level?: string; ids?: unknown };
    if (!(EXERCISE_LEVELS as readonly string[]).includes(String(level)) || !Array.isArray(ids) || ids.some(i => !mongoose.isValidObjectId(String(i)))) {
      res.status(400).json({ success: false, message: 'Send a level and the ordered question ids.' }); return;
    }
    const current: any[] = await Exercise.find({ folderId: req.params.id, level: level as typeof EXERCISE_LEVELS[number] }).select('_id').lean();
    const want = new Set(current.map(e => String(e._id)));
    if (ids.length !== want.size || new Set(ids.map(String)).size !== ids.length || ids.some(i => !want.has(String(i)))) {
      res.status(400).json({ success: false, message: "The list doesn't match this level's questions. Reload and try again." }); return;
    }
    await Exercise.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: (i + 1) * 10 } } } })));
    audit(req, 'exerciseFolder.reorder', String(req.params.id), { level });
    res.json({ success: true });
  } catch (err) { next(err); }
};
