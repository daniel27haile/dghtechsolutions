import { ErrorHandler, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

/** A lazy page that no longer exists on the server: the tab is running an older version of the site. */
const STALE_CHUNK = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;
const RELOADED_KEY = 'dgh_reloaded_for_update';
/** At most this many reports per page load, so an error that repeats on every change can't flood the log. */
const MAX_REPORTS = 5;

/**
 * Replaces Angular's default error handler:
 *  - still prints every error to the console;
 *  - in production, sends a short report (message, stack, page path) to POST /api/client-errors,
 *    so a crash a learner hits is visible in the server log; each distinct error once per page load;
 *  - after a deploy, a tab opened on the old version can't load a page whose file was replaced:
 *    it reloads once to pick up the new version instead of leaving the learner on a broken screen.
 */
@Injectable()
export class ReportingErrorHandler implements ErrorHandler {
  private sent = new Set<string>();

  handleError(error: unknown): void {
    console.error(error);
    const err = (error as { rejection?: unknown })?.rejection ?? error;
    const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);

    if (STALE_CHUNK.test(message) && this.reloadOnce()) return;
    if (!environment.production || typeof window === 'undefined') return;
    if (this.sent.has(message) || this.sent.size >= MAX_REPORTS) return;
    this.sent.add(message);

    try {
      void fetch(`${environment.apiUrl}/client-errors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: message.slice(0, 300),
          stack: (err instanceof Error ? err.stack ?? '' : '').slice(0, 2000),
          path: window.location.pathname,
        }),
        keepalive: true,
      }).catch(() => { /* reporting must never cause another error */ });
    } catch { /* ditto */ }
  }

  /**
   * True if it started a reload. Not again within a minute of the last one, so a real outage
   * (the file is missing even after reloading) can't cause a reload loop; a later deploy still can.
   */
  private reloadOnce(): boolean {
    try {
      const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
      if (Date.now() - last < 60_000) return false;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch { return false; }
    window.location.reload();
    return true;
  }
}
