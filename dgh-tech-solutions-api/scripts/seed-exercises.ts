/**
 * Adds the sample hands-on exercises (one per language). Non-destructive: an
 * exercise whose slug already exists is left untouched.
 *
 *   npx ts-node scripts/seed-exercises.ts
 *
 * The samples are free and published so /hands-on has content straight away.
 * Unpublish or edit them later (admin API: /api/exercises/admin).
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db';
import Exercise from '../models/Exercise';
import { exerciseSamples } from './exerciseSamples';

async function main(): Promise<void> {
  await connectDB();
  let added = 0;
  for (const [i, sample] of exerciseSamples.entries()) {
    if (await Exercise.exists({ slug: sample.slug })) {
      console.log(`skip  ${sample.slug} (already exists)`);
      continue;
    }
    await Exercise.create({ ...sample, access: 'free', isPublished: true, sortOrder: (i + 1) * 10 } as any); // loose seed data
    console.log(`added ${sample.slug}`);
    added++;
  }
  console.log(`${added} exercise(s) added.`);
}

main()
  .catch(err => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
