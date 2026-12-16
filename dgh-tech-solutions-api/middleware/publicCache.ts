import { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * Short-lived in-memory cache for public, anonymous GET responses (courses, resources,
 * services, site content, settings, reviews). A page view makes 10–15 of these calls, and
 * their data rarely changes, so under a traffic spike most of them are answered without
 * touching MongoDB.
 *
 * - Only GET requests without an Authorization header are cached, so personalised
 *   responses (optionalUserAuth) and admin/learner routes are never stored or served.
 * - Only 200 JSON responses are stored.
 * - Any successful write (POST/PUT/PATCH/DELETE) under the same prefix clears that
 *   namespace, so admin edits show up immediately. Writes elsewhere that change these data
 *   (e.g. a Stripe webhook taking a cohort seat) name the namespaces they affect.
 * - Entries live for PUBLIC_CACHE_TTL_MS (default 30 s); 0 turns the cache off.
 *
 * The cache is per process. If the API ever runs as several instances, each keeps its own
 * copy and other instances may serve data up to one TTL old after a write.
 */

const TTL_MS = Math.max(0, Number(process.env.PUBLIC_CACHE_TTL_MS ?? 30_000) || 0);
const MAX_ENTRIES = 500;
const MAX_BODY_CHARS = 512 * 1024;

interface Entry { body: string; expires: number }

const store = new Map<string, Entry>();
/** Bumped on every invalidation, so a read that started before a write never stores stale data. */
const generations = new Map<string, number>();

const gen = (ns: string): number => generations.get(ns) ?? 0;

export function invalidatePublicCache(...namespaces: string[]): void {
  for (const ns of namespaces) {
    generations.set(ns, gen(ns) + 1);
    const prefix = `${ns} `;
    for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
  }
}

/** For tests. */
export function clearPublicCache(): void {
  store.clear();
  generations.clear();
}

function isWrite(method: string): boolean {
  return method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
}

/**
 * @param ns           namespace for this route prefix
 * @param alsoClears   other namespaces a write under this prefix makes stale
 */
export function publicCache(ns: string, alsoClears: string[] = []): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (isWrite(req.method)) {
      res.on('finish', () => {
        if (res.statusCode < 400) invalidatePublicCache(ns, ...alsoClears);
      });
      next();
      return;
    }

    if (TTL_MS === 0 || req.method !== 'GET' || req.headers.authorization) { next(); return; }

    const key = `${ns} ${req.originalUrl}`;
    const hit = store.get(key);
    if (hit) {
      if (hit.expires > Date.now()) {
        res.set('X-Cache', 'HIT');
        res.type('application/json').send(hit.body);
        return;
      }
      store.delete(key);
    }

    const startGen = gen(ns);
    const originalJson = res.json.bind(res);
    res.json = (body: unknown): Response => {
      if (res.statusCode === 200 && gen(ns) === startGen) {
        const text = JSON.stringify(body);
        if (text !== undefined && text.length <= MAX_BODY_CHARS) {
          store.set(key, { body: text, expires: Date.now() + TTL_MS });
          if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string);
        }
      }
      res.set('X-Cache', 'MISS');
      return originalJson(body);
    };
    next();
  };
}

/** For routes whose writes make cached public data stale but that serve nothing cacheable. */
export function clearsPublicCache(...namespaces: string[]): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (isWrite(req.method)) {
      res.on('finish', () => {
        if (res.statusCode < 400) invalidatePublicCache(...namespaces);
      });
    }
    next();
  };
}
