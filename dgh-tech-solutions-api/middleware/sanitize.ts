import { Request, Response, NextFunction } from 'express';

/**
 * Removes keys that start with "$" or contain "." from JSON request bodies,
 * preventing MongoDB operator injection (e.g. {"email": {"$ne": null}}).
 * Raw (Buffer) bodies such as the Stripe webhook are left untouched.
 */
function clean(value: unknown, depth = 0): unknown {
  if (depth > 20 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => clean(v, depth + 1));
  if (Buffer.isBuffer(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k.startsWith('$') || k.includes('.')) continue;
    out[k] = clean(v, depth + 1);
  }
  return out;
}

export function sanitizeBody(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) req.body = clean(req.body);
  next();
}
