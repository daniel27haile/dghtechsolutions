import { Request, Response } from 'express';

/**
 * POST /api/client-errors — the site reports unexpected browser errors here (the client's
 * ReportingErrorHandler), so a crash a learner hits shows up in the server log next to API errors.
 *
 * Logged as one JSON line with level "error" and msg "client error". Only what helps debugging is kept,
 * clipped to a fixed size: the message, the stack, the page path (never the query string, which can
 * carry tokens or search text) and the browser name. No IP address, user ID or request body is logged.
 * Always answers 204, so a bad report never causes a second error in the browser.
 */
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

export function reportClientError(req: Request, res: Response): void {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const message = clip(b.message, 300).trim();
  if (message) {
    console.log(JSON.stringify({
      level:   'error',
      msg:     'client error',
      error:   message,
      stack:   clip(b.stack, 2000),
      path:    clip(b.path, 200).split(/[?#]/)[0],
      browser: clip(req.get('user-agent'), 160),
      id:      res.locals.requestId,
      time:    new Date().toISOString(),
    }));
  }
  res.status(204).end();
}
