import { Request } from 'express';

/**
 * Structured audit trail for privileged changes (deletes, money movements,
 * access changes). Written to stdout as one JSON line so the container log
 * collector keeps it; no request bodies or secrets are recorded.
 */
export function audit(req: Request, action: string, target: string, details: Record<string, unknown> = {}): void {
  if (process.env.NODE_ENV === 'test') return;
  const actor = req.admin ? { id: String(req.admin._id), role: req.admin.role } : null;
  console.info(JSON.stringify({ audit: true, at: new Date().toISOString(), action, target, actor, ...details }));
}
