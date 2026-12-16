import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

/**
 * Request IDs and a production request log that stays quiet.
 *
 * - Every request gets an ID: an incoming `X-Request-Id` when it is a plain token, otherwise a new one.
 *   It is sent back in the `X-Request-Id` response header, so a user reporting an error can quote it,
 *   and the error handler prints it next to the stack trace.
 * - One JSON line is logged per request that failed with a 5xx or took longer than SLOW_REQUEST_MS
 *   (default 1000 ms; 0 logs every request). Normal fast requests are not logged: nginx already
 *   keeps an access log, and a line per request would fill the droplet's disk for nothing.
 * - Only the path is logged, never the query string, headers or body (they can carry tokens,
 *   e-mail addresses or search text).
 */

const ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;
const slowMs = (() => {
  const n = Number(process.env.SLOW_REQUEST_MS);
  return Number.isFinite(n) && n >= 0 ? n : 1000;
})();

export function requestLog(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.get('x-request-id');
  const id = incoming && ID_PATTERN.test(incoming) ? incoming : crypto.randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);

  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (res.statusCode < 500 && ms < slowMs) return;
    console.log(JSON.stringify({
      level:  res.statusCode >= 500 ? 'error' : 'warn',
      msg:    res.statusCode >= 500 ? 'request failed' : 'slow request',
      id,
      method: req.method,
      path:   req.originalUrl.split('?')[0].slice(0, 200),
      status: res.statusCode,
      ms:     Math.round(ms),
      time:   new Date().toISOString(),
    }));
  });
  next();
}
