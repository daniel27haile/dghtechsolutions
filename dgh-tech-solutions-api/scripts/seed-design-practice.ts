/**
 * Adds the "System Design: Beginner to Advanced" exercise folder (Easy → Medium → Advanced) and its
 * design questions (content in scripts/design-course/). Non-destructive by default:
 *  - the folder and each exercise are created only if their slug doesn't exist yet;
 *  - everything is created UNPUBLISHED and free (exercises access 'free').
 *
 *   DOTENV_CONFIG_PATH=/dev/null MONGO_URI=mongodb://127.0.0.1:27099/dgh_scratch \
 *     npx ts-node scripts/seed-design-practice.ts
 *
 * Options (environment variables):
 *   DESIGN_PRACTICE_DRY_RUN=yes      validate everything against the models; don't connect to a database
 *   DESIGN_PRACTICE_UPDATE=yes       also update the existing folder (details, level notes) and exercises.
 *                                    Publish state is kept unless DESIGN_PRACTICE_PUBLISH is set.
 *   DESIGN_PRACTICE_PUBLISH=yes      publish the folder and its exercises
 *   DESIGN_PRACTICE_ALLOW_REMOTE=yes required to run against a non-local MONGO_URI
 *   DESIGN_PRACTICE_COURSE=ai        the AI System Design path (scripts/ai-design-course) instead
 */
import 'dotenv/config';
import mongoose, { Types } from 'mongoose';
import connectDB from '../config/db';
import Exercise from '../models/Exercise';
import ExerciseFolder from '../models/ExerciseFolder';
import * as systemDesign from './design-course/folder';
import * as aiDesign from './ai-design-course/folder';
import type { DesignExercise } from './design-course/build';

const yes = (name: string) => process.env[name] === 'yes';
const DRY_RUN = yes('DESIGN_PRACTICE_DRY_RUN');
const UPDATE = yes('DESIGN_PRACTICE_UPDATE');
const PUBLISH = yes('DESIGN_PRACTICE_PUBLISH');
/** Which path: "design" (System Design, default) or "ai" (AI System Design). */
const COURSE = process.env.DESIGN_PRACTICE_COURSE ?? 'design';
const PATHS = { design: systemDesign, ai: aiDesign } as const;
if (!(COURSE in PATHS)) throw new Error(`DESIGN_PRACTICE_COURSE must be "design" or "ai", not "${COURSE}".`);
const { FOLDER_FIELDS, FOLDER_SLUG, LEVELS, QUESTIONS, exerciseSortOrder } = PATHS[COURSE as keyof typeof PATHS];

const folderDoc = () => ({ ...FOLDER_FIELDS, levels: LEVELS });
const exerciseDocs = LEVELS.flatMap(l => QUESTIONS.filter(ex => ex.level === l.level).map((ex, i) => ({ ex, sortOrder: exerciseSortOrder(i) })));

/** Every question is runtime 'design' (design.json checked in the browser, answer.md ungraded). */
function exerciseDoc(ex: DesignExercise, sortOrder: number, folderId: Types.ObjectId) {
  return { ...ex, runtime: ex.runtime, setupSql: '', access: 'free' as const, courseId: null, folderId, sortOrder };
}

function isLocal(uri: string): boolean {
  try {
    const host = new URL(uri).hostname;
    return uri.startsWith('mongodb://') && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host);
  } catch { return false; }
}

/**
 * Validates every document with the real models without touching a database. Uses validate()
 * (not validateSync) so the pre-validate hook that checks design.json runs too.
 */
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
  if (!isLocal(uri) && !yes('DESIGN_PRACTICE_ALLOW_REMOTE')) {
    console.error('Refusing to run: MONGO_URI is not a local database. Set DESIGN_PRACTICE_ALLOW_REMOTE=yes only for an approved publish.');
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
  console.log(`folder and exercises are ${PUBLISH ? 'PUBLISHED' : 'unpublished (unless they were published before)'}.`);
}

main()
  .catch(err => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
