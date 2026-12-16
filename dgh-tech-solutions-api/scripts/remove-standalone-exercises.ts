/**
 * Deletes exercises that are not in a practice path (folderId is null), with
 * learners' saved work on them. Learners reach questions only through a path,
 * so these can't be found on the site; they were the early one-per-language samples.
 *
 *   npx ts-node scripts/remove-standalone-exercises.ts                 list only (default)
 *   STANDALONE_DELETE=yes npx ts-node scripts/remove-standalone-exercises.ts
 *
 *   STANDALONE_DELETE=yes        actually delete (otherwise nothing is written)
 *   STANDALONE_ALLOW_REMOTE=yes  required for a non-local MONGO_URI (approved cleanup only)
 *
 * ExerciseActivity (per-day check counts) is kept: it has no exercise id and
 * still reflects what the learner did that day.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db';
import Exercise from '../models/Exercise';
import ExerciseProgress from '../models/ExerciseProgress';

const yes = (name: string) => process.env[name] === 'yes';
const DELETE = yes('STANDALONE_DELETE');

function isLocal(uri: string): boolean {
  try {
    const host = new URL(uri).hostname;
    return uri.startsWith('mongodb://') && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host);
  } catch { return false; }
}

async function main(): Promise<void> {
  const uri = process.env.MONGO_URI ?? '';
  if (!isLocal(uri) && !yes('STANDALONE_ALLOW_REMOTE')) {
    console.error('Refusing to run: MONGO_URI is not a local database. Set STANDALONE_ALLOW_REMOTE=yes only for an approved cleanup.');
    process.exitCode = 1;
    return;
  }
  await connectDB();

  const list: any[] = await Exercise.find({ folderId: null }).select('slug title runtime isPublished').sort({ runtime: 1, slug: 1 }).lean();
  if (!list.length) { console.log('Every exercise is in a path. Nothing to do.'); return; }

  const ids = list.map(e => e._id);
  for (const e of list) {
    const saved = await ExerciseProgress.countDocuments({ exerciseId: e._id });
    console.log(`${DELETE ? 'delete' : 'would delete'}  ${e.slug} (${e.runtime}, ${e.isPublished ? 'published' : 'draft'}, ${saved} learner save(s))`);
  }
  if (!DELETE) {
    console.log(`${list.length} exercise(s) are outside a path. Nothing was written; set STANDALONE_DELETE=yes to delete them.`);
    return;
  }
  const progress = await ExerciseProgress.deleteMany({ exerciseId: { $in: ids } });
  const exercises = await Exercise.deleteMany({ _id: { $in: ids }, folderId: null });
  console.log(`Deleted ${exercises.deletedCount} exercise(s) and ${progress.deletedCount} learner save(s).`);
}

main()
  .catch(err => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
