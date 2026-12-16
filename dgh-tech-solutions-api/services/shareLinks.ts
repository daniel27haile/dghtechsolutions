import crypto from 'node:crypto';

/**
 * Share links for hands-on questions. A learner who can open a question gets a token for it;
 * a link carrying the token opens that one question for whoever follows it, even when it is
 * still locked for them (path order, or past the signed-out preview). It never opens other
 * questions, the solution (still a pass or 3 tries), or course-only exercises.
 *
 * The token is an HMAC of the exercise id, so it can't be guessed or moved to another
 * question, and needs no storage. Changing JWT_SECRET retires every share link.
 */
const LABEL = 'hands-on-share:v1:';

function secret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not set');
  return s;
}

export function shareToken(exerciseId: unknown): string {
  return crypto.createHmac('sha256', secret()).update(LABEL + String(exerciseId)).digest('base64url').slice(0, 22);
}

export function isValidShare(exerciseId: unknown, token: unknown): boolean {
  if (typeof token !== 'string' || token.length !== 22) return false;
  const a = Buffer.from(token), b = Buffer.from(shareToken(exerciseId));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
