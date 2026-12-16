import { HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { EMPTY, catchError, concat, filter, of, tap } from 'rxjs';

/**
 * Pages built from slow reads (the hands-on paths, the workspace) show the last answer
 * at once when you come back to them, then update when the fresh one arrives.
 *
 * - Only the GETs below are kept, in memory, for this tab, for up to MAX_AGE_MS.
 * - Entries belong to the signed-in learner (the user token is part of the key).
 * - Any change (POST, PUT, PATCH, DELETE) clears everything, so saved work is never hidden.
 *   Page-view counting changes nothing a page shows, so it is the one exception.
 * - The fresh answer is passed on only when it differs, so pages do not render twice.
 * - When the fresh request fails after a remembered answer was shown, the page keeps it.
 */
const KEPT = [
  /\/api\/exercises(\?|$)/,
  /\/api\/exercises\/folders(\/[^/?]+)?(\?|$)/,
  /\/api\/exercises\/me\/summary(\?|$)/,
  /\/api\/tasks(\?|$)/,
  /\/api\/job-applications(\?|$)/,
  /\/api\/study-tracks(\?|$)/,
  /\/api\/courses\/me\/enrollments(\?|$)/,
  /\/api\/payments\/my-library(\?|$)/,
];
/** Writes that never change what these reads return. */
const PASSIVE = /\/api\/analytics\/track(\?|$)/;
export const MAX_AGE_MS = 10 * 60_000;
const MAX_ENTRIES = 40;

interface Entry { at: number; body: unknown; text: string; res: HttpResponse<unknown> }
const entries = new Map<string, Entry>();

/** Forget every remembered answer (also used by tests). */
export function clearRecentReads(): void { entries.clear(); }

export const recentReadsInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET') {
    if (!PASSIVE.test(req.url)) entries.clear();
    return next(req);
  }
  const url = req.urlWithParams;
  if (!KEPT.some(rx => rx.test(url))) return next(req);

  const key = `${localStorage.getItem('dgh_user_token') ?? ''} ${url}`;
  const hit = entries.get(key);
  const fresh = hit && Date.now() - hit.at < MAX_AGE_MS ? hit : null;

  const remember = tap((ev: HttpEvent<unknown>) => {
    if (!(ev instanceof HttpResponse) || ev.status !== 200) return;
    if (entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value!);
    entries.delete(key);
    entries.set(key, { at: Date.now(), body: ev.body, text: JSON.stringify(ev.body), res: ev });
  });

  if (!fresh) return next(req).pipe(remember);

  return concat(
    of<HttpEvent<unknown>>(fresh.res.clone()),
    next(req).pipe(
      remember, // an unchanged answer restarts its clock too
      filter((ev: HttpEvent<unknown>) => !(ev instanceof HttpResponse) || entries.get(key)?.text !== fresh.text),
      catchError(() => EMPTY),
    ),
  );
};
