/**
 * Adds the "SQL: Beginner to Advanced" exercise folder (Easy → Medium → Advanced) and its
 * SQL questions (content in scripts/sql-course/). Non-destructive by default:
 *  - the folder and each exercise are created only if their slug doesn't exist yet;
 *  - everything is created UNPUBLISHED and free (exercises access 'free').
 *
 *   DOTENV_CONFIG_PATH=/dev/null MONGO_URI=mongodb://127.0.0.1:27099/dgh_scratch \
 *     npx ts-node scripts/seed-sql-practice.ts
 *
 * Options (environment variables):
 *   SQL_PRACTICE_DRY_RUN=yes      validate everything against the models; don't connect to a database
 *   SQL_PRACTICE_UPDATE=yes       also update the existing folder (details, level notes) and exercises
 *                                 (moves them into the folder and out of any course). Publish state is kept.
 *   SQL_PRACTICE_PUBLISH=yes      publish the folder and its exercises
 *   SQL_PRACTICE_UNPUBLISH_OLD_COURSE=yes
 *                                 unpublish the earlier "SQL: Beginner to Advanced" course (slug
 *                                 sql-beginner-to-advanced) that this folder replaces. Nothing is deleted.
 *   SQL_PRACTICE_ALLOW_REMOTE=yes required to run against a non-local MONGO_URI
 */
import 'dotenv/config';
import mongoose, { Types } from 'mongoose';
import connectDB from '../config/db';
import Exercise from '../models/Exercise';
import ExerciseFolder from '../models/ExerciseFolder';
import Course from '../models/Course';
import Enrollment from '../models/Enrollment';
import { FOLDER_FIELDS, FOLDER_SLUG, LEVELS, PARTS, exerciseSortOrder } from './sql-course/folder';
import type { CourseExercise } from './sql-course/types';

const yes = (name: string) => process.env[name] === 'yes';
const DRY_RUN = yes('SQL_PRACTICE_DRY_RUN');
const UPDATE = yes('SQL_PRACTICE_UPDATE');
const PUBLISH = yes('SQL_PRACTICE_PUBLISH');
const UNPUBLISH_OLD_COURSE = yes('SQL_PRACTICE_UNPUBLISH_OLD_COURSE');
const OLD_COURSE_SLUG = 'sql-beginner-to-advanced';

const folderDoc = () => ({ ...FOLDER_FIELDS, levels: LEVELS });
const exerciseDocs = PARTS.flatMap(p => p.exercises.map((ex, i) => ({ ex, sortOrder: exerciseSortOrder(p.phase, i + 1) })));

function exerciseDoc(ex: CourseExercise, sortOrder: number, folderId: Types.ObjectId) {
  return { ...ex, runtime: 'sql' as const, access: 'free' as const, courseId: null, folderId, sortOrder };
}

function isLocal(uri: string): boolean {
  try {
    const host = new URL(uri).hostname;
    return uri.startsWith('mongodb://') && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host);
  } catch { return false; }
}

/** Validates every document with the real models without touching a database. */
async function dryRun(): Promise<void> {
  const errors: string[] = [];
  const folder = new ExerciseFolder({ ...folderDoc(), isPublished: false });
  await folder.validate().catch((e: Error) => errors.push(`folder: ${e.message}`));
  const slugs = new Set<string>();
  for (const { ex, sortOrder } of exerciseDocs) {
    if (slugs.has(ex.slug)) errors.push(`${ex.slug}: duplicate slug`);
    slugs.add(ex.slug);
    await new Exercise({ ...exerciseDoc(ex, sortOrder, folder._id as Types.ObjectId), isPublished: false })
      .validate().catch((e: Error) => errors.push(`${ex.slug}: ${e.message}`));
  }
  for (const l of LEVELS) {
    const count = exerciseDocs.filter(d => d.ex.level === l.level).length;
    console.log(`level ${l.level}: ${count} question(s), ${l.notes.length} note(s) (${l.notes.map(n => n.content.length + ' chars').join(', ') || '-'})`);
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log(`Dry run: the folder and ${exerciseDocs.length} exercise(s) are valid. Nothing was written.`);
}

async function main(): Promise<void> {
  if (DRY_RUN) return dryRun();

  const uri = process.env.MONGO_URI ?? '';
  if (!isLocal(uri) && !yes('SQL_PRACTICE_ALLOW_REMOTE')) {
    console.error('Refusing to run: MONGO_URI is not a local database. Set SQL_PRACTICE_ALLOW_REMOTE=yes only for an approved publish.');
    process.exitCode = 1;
    return;
  }
  await connectDB();

  let folder = await ExerciseFolder.findOne({ slug: FOLDER_SLUG });
  if (!folder) {
    folder = await ExerciseFolder.create({ ...folderDoc(), isPublished: PUBLISH });
    console.log(`added   folder ${FOLDER_SLUG}`);
  } else if (UPDATE) {
    folder.set(folderDoc());
    if (PUBLISH) folder.isPublished = true;
    await folder.save();
    console.log(`updated folder ${FOLDER_SLUG}`);
  } else {
    if (PUBLISH && !folder.isPublished) { folder.isPublished = true; await folder.save(); }
    console.log(`skip    folder ${FOLDER_SLUG} (already exists)`);
  }

  let added = 0, updated = 0, skipped = 0;
  for (const { ex, sortOrder } of exerciseDocs) {
    const doc = exerciseDoc(ex, sortOrder, folder._id as Types.ObjectId);
    const existing = await Exercise.findOne({ slug: ex.slug });
    if (!existing) {
      await Exercise.create({ ...doc, isPublished: PUBLISH });
      added++;
    } else if (UPDATE) {
      existing.set(doc);
      if (PUBLISH) existing.isPublished = true;
      await existing.save();
      updated++;
    } else {
      if (PUBLISH && !existing.isPublished) { existing.isPublished = true; await existing.save(); }
      skipped++;
    }
  }
  console.log(`exercises: ${added} added, ${updated} updated, ${skipped} skipped (already exist).`);

  if (UNPUBLISH_OLD_COURSE) {
    const course = await Course.findOne({ slug: OLD_COURSE_SLUG });
    if (!course) console.log('old course: not found (nothing to do).');
    else {
      const enrolled = await Enrollment.countDocuments({ courseId: course._id });
      if (course.isPublished) { course.isPublished = false; await course.save(); }
      console.log(`old course: unpublished (kept, not deleted; ${enrolled} enrollment(s) on it).`);
    }
  }
  console.log(`folder and exercises are ${PUBLISH ? 'PUBLISHED' : 'unpublished (unless they were published before)'}.`);
}

main()
  .catch(err => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
