/**
 * Sitemap (controllers/sitemapController.ts): lists the fixed public pages plus every published
 * path, level, question, course and study material, and nothing that is a draft.
 *
 *   DOTENV_CONFIG_PATH=/dev/null TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildSitemap } from '../controllers/sitemapController';

const MONGO = process.env.TEST_MONGO_URI ?? '';
const skip = !MONGO ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(MONGO).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;
const BASE = 'https://example.test';

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  const db = mongoose.connection.db!;
  for (const c of ['exercisefolders', 'exercises', 'courses', 'resources']) await db.collection(c).deleteMany({});
  const when = new Date('2026-12-01T10:00:00Z');
  const [live, draft] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  await db.collection('exercisefolders').insertMany([
    { _id: live, slug: 'live-path', isPublished: true, levels: [{ level: 'Beginner' }, { level: 'Advanced' }], updatedAt: when },
    { _id: draft, slug: 'draft-path', isPublished: false, levels: [{ level: 'Beginner' }], updatedAt: when },
  ]);
  await db.collection('exercises').insertMany([
    { slug: 'q-live', isPublished: true, folderId: live, updatedAt: when },
    { slug: 'q-unpublished', isPublished: false, folderId: live, updatedAt: when },
    { slug: 'q-in-draft-path', isPublished: true, folderId: draft, updatedAt: when },
  ]);
  await db.collection('courses').insertMany([
    { slug: 'live-course', isPublished: true, updatedAt: when },
    { slug: 'draft-course', isPublished: false, updatedAt: when },
  ]);
  await db.collection('resources').insertOne({ _id: new mongoose.Types.ObjectId('6b060912213212aac2a9b84a'), isPublished: true, updatedAt: when });
});

after(async () => {
  if (skip) return;
  await mongoose.connection.db!.dropDatabase();
  await mongoose.disconnect();
});

test('sitemap lists published pages only', { skip }, async () => {
  const xml = await buildSitemap(BASE);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(BASE, ''));

  for (const p of ['/', '/hands-on', '/resources', '/services', '/about', '/contact']) assert.ok(locs.includes(p), `missing ${p}`);
  for (const p of ['/hands-on/path/live-path', '/hands-on/path/live-path/easy', '/hands-on/path/live-path/advanced',
    '/hands-on/q-live', '/courses/live-course', '/resources/6b060912213212aac2a9b84a']) assert.ok(locs.includes(p), `missing ${p}`);

  for (const p of ['/hands-on/path/draft-path', '/hands-on/q-unpublished', '/hands-on/q-in-draft-path', '/courses/draft-course'])
    assert.ok(!locs.includes(p), `should not list ${p}`);
  for (const p of ['/workspace', '/admin', '/login']) assert.ok(!locs.some(l => l.startsWith(p)), `should not list ${p}`);

  assert.match(xml, /<url><loc>https:\/\/example\.test\/hands-on\/q-live<\/loc><lastmod>2026-12-01<\/lastmod><\/url>/);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
});
