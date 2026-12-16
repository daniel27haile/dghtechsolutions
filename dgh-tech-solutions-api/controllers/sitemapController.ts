import { Request, Response } from 'express';
import Course from '../models/Course';
import Exercise from '../models/Exercise';
import ExerciseFolder from '../models/ExerciseFolder';
import Resource from '../models/Resource';
import { LEVEL_KEYS } from '../services/exerciseFolders';

/**
 * GET /sitemap.xml — every public page search engines should know about, built from the database,
 * so a new path, question, course or study material is listed as soon as it is published.
 * nginx sends /sitemap.xml here (see the client's nginx.conf); robots.txt points to it.
 * Kept in memory for a few minutes: crawlers fetch it often and it changes rarely.
 */
const CACHE_MS = 10 * 60 * 1000;
let cached: { xml: string; at: number } | null = null;

/** Pages that are always there. Account, checkout and admin pages are left out on purpose (they are noindex). */
const STATIC_PAGES = ['/', '/hands-on', '/hands-on/playground', '/resources', '/services', '/about', '/contact', '/signup', '/privacy-policy', '/terms'];

function siteUrl(): string {
  const raw = (process.env.FRONTEND_URL || 'https://dghtechsolutions.com').split(',')[0].trim();
  return raw.replace(/\/+$/, '');
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
const day = (d?: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : undefined);

export async function buildSitemap(base = siteUrl()): Promise<string> {
  const [folders, courses, resources] = await Promise.all([
    ExerciseFolder.find({ isPublished: true }).select('slug levels.level updatedAt').lean(),
    Course.find({ isPublished: true }).select('slug updatedAt').lean(),
    Resource.find({ isPublished: true }).select('_id updatedAt').lean(),
  ]);
  // Questions are listed only when their path is published too (a draft path hides its questions).
  const exercises = await Exercise.find({ isPublished: true, folderId: { $in: folders.map(f => f._id) } })
    .select('slug updatedAt').lean();

  const urls: { loc: string; lastmod?: string }[] = STATIC_PAGES.map(p => ({ loc: p }));
  for (const f of folders) {
    urls.push({ loc: `/hands-on/path/${f.slug}`, lastmod: day(f.updatedAt) });
    for (const l of f.levels ?? []) {
      const key = LEVEL_KEYS[l.level];
      if (key) urls.push({ loc: `/hands-on/path/${f.slug}/${key}`, lastmod: day(f.updatedAt) });
    }
  }
  for (const e of exercises) urls.push({ loc: `/hands-on/${e.slug}`, lastmod: day(e.updatedAt) });
  for (const c of courses) urls.push({ loc: `/courses/${c.slug}`, lastmod: day(c.updatedAt) });
  for (const r of resources) urls.push({ loc: `/resources/${r._id}`, lastmod: day(r.updatedAt) });

  const body = urls.map(u =>
    `  <url><loc>${esc(base + (u.loc === '/' ? '/' : u.loc))}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`,
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export async function sitemap(_req: Request, res: Response): Promise<void> {
  try {
    if (!cached || Date.now() - cached.at > CACHE_MS) cached = { xml: await buildSitemap(), at: Date.now() };
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=600');
    res.send(cached.xml);
  } catch {
    res.status(503).type('text/plain').send('Sitemap temporarily unavailable.');
  }
}

/** For tests: forget the cached copy. */
export function clearSitemapCache(): void { cached = null; }
