import ExerciseFolder from '../models/ExerciseFolder';
import Exercise, { EXERCISE_LEVELS } from '../models/Exercise';
import ExerciseProgress from '../models/ExerciseProgress';

export interface FolderRef { _id: any; title: string; slug: string }

/** Ids of unpublished folders: their exercises are hidden from learners. */
export async function hiddenFolderIds(): Promise<any[]> {
  return ExerciseFolder.find({ isPublished: false }).distinct('_id');
}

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
}

/**
 * Questions in a folder open one at a time: Easy → Medium → Advanced, and in order within
 * each level. A question is open when every earlier question in the folder is passed, or
 * when the learner already has progress on it (so reordering or adding questions never
 * takes away work someone has started). Signed-out visitors can open only the first one.
 * Returns the lock for every published exercise in the given folders, keyed by exercise id.
 */
export async function folderLocks(folderIds: any[], userId?: any): Promise<Map<string, FolderLock>> {
  const ids = [...new Set(folderIds.filter(Boolean).map(String))];
  const out = new Map<string, FolderLock>();
  if (!ids.length) return out;
  const exercises: any[] = await Exercise.find({ isPublished: true, folderId: { $in: ids } })
    .select('_id slug title level folderId sortOrder createdAt').sort({ sortOrder: 1, createdAt: 1 }).lean();
  const statuses = new Map<string, string>();
  if (userId && exercises.length) {
    const rows = await ExerciseProgress.find({ userId, exerciseId: { $in: exercises.map(e => e._id) } }).select('exerciseId status').lean();
    rows.forEach((r: any) => statuses.set(String(r.exerciseId), r.status));
  }
  for (const folderId of ids) {
    const ordered = EXERCISE_LEVELS.flatMap(level => exercises.filter(e => String(e.folderId) === folderId && e.level === level));
    let blocker: FolderLock['blockedBy'] = null;
    for (const e of ordered) {
      const id = String(e._id);
      out.set(id, { locked: !!blocker && !statuses.has(id), blockedBy: statuses.has(id) ? null : blocker });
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
