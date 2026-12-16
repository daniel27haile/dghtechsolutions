import ExerciseFolder from '../models/ExerciseFolder';
import Exercise, { EXERCISE_LEVELS } from '../models/Exercise';
import ExerciseProgress from '../models/ExerciseProgress';

export interface FolderRef { _id: any; title: string; slug: string }

/** Ids of unpublished folders: their exercises are hidden from learners. */
export async function hiddenFolderIds(): Promise<any[]> {
  return ExerciseFolder.find({ isPublished: false }).distinct('_id');
}

/**
 * Batch size for reads of the whole question list (about 900 small documents). MongoDB's first
 * batch is 101 documents, so the rest would cost another round trip to the database.
 */
export const BIG_BATCH = 5000;

/** Folder title/slug by id, for exercise lists and breadcrumbs. */
export async function folderRefs(ids: any[]): Promise<Map<string, FolderRef>> {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const folders = await ExerciseFolder.find({ _id: { $in: unique } }).select('title slug').lean();
  return new Map(folders.map((f: any) => [String(f._id), { _id: f._id, title: f.title, slug: f.slug }]));
}

/** Learner-facing level names and URL keys. Stored levels stay Beginner / Intermediate / Advanced. */
export const LEVEL_KEYS: Record<string, string> = { Beginner: 'easy', Intermediate: 'medium', Advanced: 'advanced' };

export interface FolderLock {
  locked: boolean;
  /** For a locked question: the earliest question in the folder the learner still has to pass. */
  blockedBy: { slug: string; title: string; level: string } | null;
  /** True when an earlier question isn't passed yet: an open question here was opened early. */
  ahead?: boolean;
}

/**
 * Questions in a folder open one at a time: Easy → Medium → Advanced, and in order within
 * each level. A question is open when every earlier question in the folder is passed, or
 * when the learner already has progress on it (so reordering or adding questions never
 * takes away work someone has started). A question opened early is the exception: it stays
 * open only if practised within 24 hours (see earlyUnlockState). Signed-out visitors can open the
 * first FREE_PREVIEW questions of the Easy level (a shared link opens one more: see shareLinks.ts).
 * Returns the lock for every published exercise in the given folders, keyed by exercise id.
 */
/** Questions at the start of each path's Easy level that signed-out visitors can open. */
export const FREE_PREVIEW = 3;

export async function folderLocks(folderIds: any[], userId?: any): Promise<Map<string, FolderLock>> {
  const ids = [...new Set(folderIds.filter(Boolean).map(String))];
  const out = new Map<string, FolderLock>();
  if (!ids.length) return out;
  const exercises: any[] = await Exercise.find({ isPublished: true, folderId: { $in: ids } })
    .select('_id slug title level folderId sortOrder createdAt').sort({ sortOrder: 1, createdAt: 1 }).batchSize(BIG_BATCH).lean();
  const statuses = new Map<string, string>();
  if (userId && exercises.length) {
    const rows = await ExerciseProgress.find({ userId, exerciseId: { $in: exercises.map(e => e._id) } })
      .select('exerciseId status attempts unlockedEarly unlockedEarlyAt createdAt').batchSize(BIG_BATCH).lean();
    const now = Date.now();
    // A question opened early and not practised within its 24 hours locks again (its work is kept).
    rows.filter((r: any) => !earlyUnlockExpired(r, now)).forEach((r: any) => statuses.set(String(r.exerciseId), r.status));
  }
  for (const folderId of ids) {
    const ordered = EXERCISE_LEVELS.flatMap(level => exercises.filter(e => String(e.folderId) === folderId && e.level === level));
    const preview = userId ? null : new Set(ordered.filter(e => e.level === EXERCISE_LEVELS[0]).slice(0, FREE_PREVIEW).map(e => String(e._id)));
    let blocker: FolderLock['blockedBy'] = null;
    for (const e of ordered) {
      const id = String(e._id);
      const open = statuses.has(id) || !!preview?.has(id);
      out.set(id, { locked: !!blocker && !open, blockedBy: open ? null : blocker, ahead: !!blocker });
      if (!blocker && statuses.get(id) !== 'PASSED') blocker = { slug: e.slug, title: e.title, level: e.level };
    }
  }
  return out;
}

/** The lock for one exercise (open when it isn't in a folder). */
export async function folderLockFor(exercise: any, userId?: any): Promise<FolderLock> {
  if (!exercise?.folderId) return { locked: false, blockedBy: null };
  return (await folderLocks([exercise.folderId], userId)).get(String(exercise._id)) ?? { locked: false, blockedBy: null };
}

/** Passed, or tried PRACTISE_ATTEMPTS times. */
const isPractised = (r: any) => r.status === 'PASSED' || (r.attempts ?? 0) >= PRACTISE_ATTEMPTS;
const unlockedAt = (r: any) => new Date(r.unlockedEarlyAt ?? r.createdAt).getTime();

/** For a question opened early and not practised yet: when it locks again (ISO); otherwise null. */
export function earlyUnlockDeadline(r: any): string | null {
  return r?.unlockedEarly && !isPractised(r) ? new Date(unlockedAt(r) + EARLY_UNLOCK_WINDOW_MS).toISOString() : null;
}

/** True for a question opened early whose 24 hours are over without practice: it is locked again. */
export function earlyUnlockExpired(r: any, now = Date.now()): boolean {
  return !!r?.unlockedEarly && !isPractised(r) && now >= unlockedAt(r) + EARLY_UNLOCK_WINDOW_MS;
}

/**
 * Early unlocks (opening a locked question from search, e.g. to prepare for an interview), per path:
 *  - up to MAX_EARLY_UNLOCKS requests in a 24-hour window, which starts with the first request;
 *  - each question opened early stays open for 24 hours. Practised in that time (passed, or tried
 *    PRACTISE_ATTEMPTS times), it stays open for good; otherwise it locks again and has to be
 *    requested again. This keeps early unlocks for practice.
 */
export const MAX_EARLY_UNLOCKS = 3;
export const EARLY_UNLOCK_WINDOW_MS = 24 * 60 * 60 * 1000;
export const PRACTISE_ATTEMPTS = 3;

export interface EarlyUnlockItem { slug: string; title: string; attempts: number; practised: boolean; expiresAt: string; }
export interface EarlyUnlockState {
  /** Requests left in the current 24 hours. */
  left: number;
  /** 'window_full' when all requests of the current 24 hours are used. */
  reason: 'window_full' | null;
  /** When the current 24-hour window ends (ISO), while one is open. */
  windowEndsAt: string | null;
  /** Questions opened early that are still open and need practice before they lock again, soonest first. */
  toPractise: EarlyUnlockItem[];
}

const freshState = (): EarlyUnlockState => ({ left: MAX_EARLY_UNLOCKS, reason: null, windowEndsAt: null, toPractise: [] });

/** Per folder: the learner's early-unlock state (folders without early unlocks get a fresh state). */
export async function earlyUnlockState(userId: any, folderIds: any[], now = new Date()): Promise<Map<string, EarlyUnlockState>> {
  const out = new Map<string, EarlyUnlockState>();
  const ids = [...new Set(folderIds.filter(Boolean).map(String))];
  for (const id of ids) out.set(id, freshState());
  if (!userId || !ids.length) return out;
  const rows: any[] = await ExerciseProgress.find({ userId, unlockedEarly: true })
    .select('exerciseId status attempts unlockedEarly unlockedEarlyAt createdAt').lean();
  if (!rows.length) return out;
  const exercises: any[] = await Exercise.find({ _id: { $in: rows.map(r => r.exerciseId) }, isPublished: true, folderId: { $in: ids } })
    .select('slug title folderId').lean();
  const byId = new Map(exercises.map(e => [String(e._id), e]));

  const perFolder = new Map<string, any[]>();
  for (const r of rows) {
    const e = byId.get(String(r.exerciseId));
    if (!e) continue;
    const key = String(e.folderId);
    perFolder.set(key, [...(perFolder.get(key) ?? []), { ...r, slug: e.slug, title: e.title }]);
  }

  const t = now.getTime();
  for (const [key, list] of perFolder) {
    list.sort((a, b) => unlockedAt(a) - unlockedAt(b));
    // Rebuild the windows: a request 24 hours or more after its window began starts the next one.
    let start = -Infinity, inWindow = 0;
    for (const r of list) {
      if (unlockedAt(r) >= start + EARLY_UNLOCK_WINDOW_MS) { start = unlockedAt(r); inWindow = 0; }
      inWindow++;
    }
    const state = freshState();
    state.toPractise = list
      .filter(r => !isPractised(r) && !earlyUnlockExpired(r, t))
      .map(r => ({ slug: r.slug, title: r.title, attempts: r.attempts ?? 0, practised: false, expiresAt: new Date(unlockedAt(r) + EARLY_UNLOCK_WINDOW_MS).toISOString() }));
    if (t < start + EARLY_UNLOCK_WINDOW_MS) {
      state.windowEndsAt = new Date(start + EARLY_UNLOCK_WINDOW_MS).toISOString();
      state.left = Math.max(0, MAX_EARLY_UNLOCKS - inWindow);
      if (!state.left) state.reason = 'window_full';
    }
    out.set(key, state);
  }
  return out;
}

export interface EarlyQuestion {
  slug: string; title: string; level: string; runtime: string;
  folder: FolderRef | null;
  attempts: number;
  /** Open questions: when they lock again unless practised. Locked-again ones: when they locked. */
  at: string;
}

/**
 * The learner's early-opened questions for the workspace overview:
 *  - open: still open and not practised yet, soonest to lock first;
 *  - lockedAgain: not practised in time and locked again during the last 24 hours, most recent first.
 * Practised ones aren't listed: they stay open inside their level.
 */
export async function earlyQuestionsFor(userId: any, now = Date.now()): Promise<{ open: EarlyQuestion[]; lockedAgain: EarlyQuestion[] }> {
  const rows: any[] = await ExerciseProgress.find({ userId, unlockedEarly: true, status: { $ne: 'PASSED' }, attempts: { $lt: PRACTISE_ATTEMPTS } })
    .select('exerciseId status attempts unlockedEarly unlockedEarlyAt createdAt').lean();
  if (!rows.length) return { open: [], lockedAgain: [] };
  const hidden = await hiddenFolderIds();
  const exercises: any[] = await Exercise.find({
    _id: { $in: rows.map(r => r.exerciseId) }, isPublished: true,
    ...(hidden.length ? { folderId: { $nin: hidden } } : {}),
  }).select('slug title level runtime folderId').lean();
  const byId = new Map(exercises.map(e => [String(e._id), e]));
  const folders = await folderRefs(exercises.map(e => e.folderId));

  const open: EarlyQuestion[] = [], lockedAgain: EarlyQuestion[] = [];
  for (const r of rows) {
    const e = byId.get(String(r.exerciseId));
    if (!e) continue;
    const ends = unlockedAt(r) + EARLY_UNLOCK_WINDOW_MS;
    const item: EarlyQuestion = {
      slug: e.slug, title: e.title, level: e.level, runtime: e.runtime,
      folder: e.folderId ? (folders.get(String(e.folderId)) ?? null) : null,
      attempts: r.attempts ?? 0, at: new Date(ends).toISOString(),
    };
    if (now < ends) open.push(item);
    else if (now < ends + EARLY_UNLOCK_WINDOW_MS) lockedAgain.push(item);
  }
  // A question the learner has reached in turn (every earlier one passed) isn't early any more.
  const locks = await folderLocks(exercises.map(e => e.folderId), userId);
  const lockOf = (q: EarlyQuestion) => locks.get(String(exercises.find(x => x.slug === q.slug)?._id));
  open.sort((a, b) => a.at.localeCompare(b.at));
  lockedAgain.sort((a, b) => b.at.localeCompare(a.at));
  return { open: open.filter(q => lockOf(q)?.ahead), lockedAgain: lockedAgain.filter(q => lockOf(q)?.locked) };
}
