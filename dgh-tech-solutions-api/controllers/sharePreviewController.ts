import { Request, Response, NextFunction } from 'express';
import Exercise from '../models/Exercise';
import ExerciseFolder from '../models/ExerciseFolder';
import { OG_HEIGHT, OG_WIDTH, OgCard, renderOgImage } from '../services/ogImage';

/**
 * Link previews for shared hands-on links. The site is a browser-built app, so LinkedIn, X,
 * WhatsApp, Slack… would only ever see the generic home card. nginx sends those preview
 * crawlers (never people, never search engines) for /hands-on/<slug> and /hands-on/path/<slug>
 * here, and gets a tiny page whose Open Graph tags name the question. og:url keeps the share
 * token, so a click on the card opens the question for the reader.
 */
const RUNTIME_NAMES: Record<string, string> = {
  javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', web: 'HTML & CSS',
  react: 'React', sql: 'PostgreSQL', design: 'System design',
};
const LEVEL_NAMES: Record<string, string> = { Beginner: 'Easy', Intermediate: 'Medium', Advanced: 'Advanced' };
const SITE_NAME = 'DGH Tech Solutions';

function siteUrl(): string {
  const raw = (process.env.FRONTEND_URL || 'https://dghtechsolutions.com').split(',')[0].trim();
  return raw.replace(/\/+$/, '');
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function page(res: Response, card: { title: string; description: string; path: string; image: string }): void {
  const url = siteUrl() + card.path;
  const image = siteUrl() + card.image;
  const t = esc(card.title), d = esc(card.description), u = esc(url);
  res.set('Cache-Control', 'public, max-age=600');
  res.type('html').send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>${t}</title>
<meta name="description" content="${d}">
<link rel="canonical" href="${u}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${u}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="${OG_WIDTH}">
<meta property="og:image:height" content="${OG_HEIGHT}">
<meta property="og:image:alt" content="${t}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${esc(image)}">
</head><body><h1>${t}</h1><p>${d}</p><p><a href="${u}">Open it on ${SITE_NAME}</a></p></body></html>`);
}

const GENERIC = {
  title: `Hands-on coding practice | ${SITE_NAME}`,
  description: 'Free coding questions that run in your browser: JavaScript, TypeScript, Python, HTML & CSS, React, PostgreSQL and system design. Write code, run the tests, see what passed.',
  path: '/hands-on',
  image: '/api/share/image/hands-on.png',
};
const GENERIC_CARD: OgCard = {
  eyebrow: 'Free in your browser', title: 'Hands-on coding practice',
  summary: 'JavaScript, TypeScript, Python, HTML & CSS, React, PostgreSQL and system design. Step-by-step paths from Easy to Advanced.',
  footer: 'Write code · Run the tests · See what passed', cta: 'Try a question',
};

/** A published question in a published path (or outside any path), or null. */
async function findQuestion(slug: string): Promise<any | null> {
  const e: any = await Exercise.findOne({ slug: slug.toLowerCase(), isPublished: true }).select('title slug summary runtime level folderId access updatedAt').lean();
  if (!e) return null;
  if (!e.folderId) return e;
  const f: any = await ExerciseFolder.findOne({ _id: e.folderId, isPublished: true }).select('icon').lean();
  return f ? { ...e, icon: f.icon || '' } : null;
}

/** Library paths (NumPy, pandas…) show the library, not the language they run as. */
const ICON_NAMES: Record<string, string> = { numpy: 'NumPy', pandas: 'pandas', matplotlib: 'Matplotlib', 'scikit-learn': 'scikit-learn' };
const subjectName = (e: any) => ICON_NAMES[e.icon] ?? RUNTIME_NAMES[e.runtime] ?? 'Coding';

function questionCard(e: any): OgCard {
  const design = e.runtime === 'design';
  return {
    runtime: e.icon || e.runtime,
    eyebrow: [design ? 'System design' : subjectName(e), LEVEL_NAMES[e.level]].filter(Boolean).join(' · '),
    title: e.title,
    summary: e.access === 'enrolled' ? '' : (e.summary || '').trim(),
    footer: design ? 'Draw it on the canvas · Run the checks · Free' : 'Write code in your browser · Run the tests · Free',
    cta: design ? 'Can you design it?' : 'Can you solve it?',
  };
}

async function findPath(slug: string): Promise<{ f: any; count: number } | null> {
  const f: any = await ExerciseFolder.findOne({ slug: slug.toLowerCase(), isPublished: true }).select('title summary slug runtime icon updatedAt').lean();
  return f ? { f, count: await Exercise.countDocuments({ folderId: f._id, isPublished: true }) } : null;
}

function pathCard({ f, count }: { f: any; count: number }): OgCard {
  return {
    runtime: f.icon || f.runtime,
    eyebrow: `${count} free questions · Easy to Advanced`,
    title: f.title,
    summary: (f.summary || '').trim(),
    footer: 'Notes for every level · Runs in your browser',
    cta: 'Start the path',
  };
}

const version = (d: any) => (d ? new Date(d).getTime().toString(36) : '0');

/** Only published questions in published paths get a card; anything else gets the generic hands-on card. */
export const exercisePreview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const slug = String(req.params.slug).toLowerCase();
    const share = typeof req.query.share === 'string' && /^[\w-]{10,64}$/.test(req.query.share) ? req.query.share : '';
    const e = await findQuestion(slug);
    if (!e) { page(res, GENERIC); return; }

    const lang = subjectName(e);
    const kind = e.runtime === 'design' ? 'System design question' : `${lang} question`;
    const level = LEVEL_NAMES[e.level] ? ` · ${LEVEL_NAMES[e.level]}` : '';
    const teaser = e.access === 'enrolled' ? '' : (e.summary || '').trim();
    page(res, {
      title: clip(`${e.title} | ${kind}${level}`, 90),
      description: clip(`${teaser ? teaser + ' ' : ''}Can you solve it? Write your answer in the browser and run the tests. Free on ${SITE_NAME}.`, 200),
      path: `/hands-on/${encodeURIComponent(e.slug ?? slug)}${share ? `?share=${share}` : ''}`,
      // The version changes when the question is edited, so LinkedIn's long image cache can't serve an old card.
      image: `/api/share/image/q/${encodeURIComponent(e.slug)}.png?v=${version(e.updatedAt)}`,
    });
  } catch (err) { next(err); }
};

export const pathPreview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const found = await findPath(String(req.params.slug));
    if (!found) { page(res, GENERIC); return; }
    const { f, count } = found;
    page(res, {
      title: clip(`${f.title} | ${count} free practice questions`, 90),
      description: clip(`${(f.summary || '').trim()} Easy, Medium and Advanced levels with notes, run in your browser. Free on ${SITE_NAME}.`.trim(), 200),
      path: `/hands-on/path/${encodeURIComponent(f.slug)}`,
      image: `/api/share/image/path/${encodeURIComponent(f.slug)}.png?v=${version(f.updatedAt)}-${count}`,
    });
  } catch (err) { next(err); }
};

/** Anything else under /hands-on (e.g. /hands-on/playground). */
export const genericPreview = (_req: Request, res: Response): void => { page(res, GENERIC); };

// ── Preview images (PNG) ─────────────────────────────────────────────────────
async function sendImage(res: Response, key: string, card: OgCard): Promise<void> {
  const png = await renderOgImage(key, card);
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('png').send(png);
}

export const questionImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const e = await findQuestion(String(req.params.slug));
    if (!e) { await sendImage(res, 'generic', GENERIC_CARD); return; }
    await sendImage(res, `q:${e.slug}:${version(e.updatedAt)}`, questionCard(e));
  } catch (err) { next(err); }
};

export const pathImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const found = await findPath(String(req.params.slug));
    if (!found) { await sendImage(res, 'generic', GENERIC_CARD); return; }
    await sendImage(res, `p:${found.f.slug}:${version(found.f.updatedAt)}:${found.count}`, pathCard(found));
  } catch (err) { next(err); }
};

export const genericImage = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try { await sendImage(res, 'generic', GENERIC_CARD); } catch (err) { next(err); }
};
