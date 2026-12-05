/**
 * One-off: sets lessonCount on every quiz and flashcard set to its real number of
 * questions/cards. Safe to re-run; it only writes counts.
 *   MONGO_URI=... npx ts-node scripts/backfill-item-counts.ts
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import Resource from '../models/Resource';
import { refreshItemCount } from '../controllers/resourceController';

(async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');
  await mongoose.connect(process.env.MONGO_URI);
  const items = await Resource.find({ type: { $in: ['MULTIPLE_CHOICE', 'SHORT_ANSWER'] } }).select('_id title lessonCount');
  for (const r of items) {
    await refreshItemCount(r._id);
    const after = await Resource.findById(r._id).select('lessonCount');
    console.log(`${r.title}: ${r.lessonCount} → ${after?.lessonCount}`);
  }
  await mongoose.disconnect();
})().catch(err => { console.error(err); process.exit(1); });
