/**
 * Job application stages and interview-round lifecycle.
 *
 * Stages: Preparing → Applied → Interview scheduled → Interviewed → Offer
 *         (Rejected / Withdrawn / No Response at any point).
 * Rounds: scheduled → completed (logged after the interview) or cancelled.
 *
 * The stage follows the rounds automatically while it is one of the "pipeline" stages:
 * any scheduled round → "Interview scheduled"; otherwise any completed round → "Interviewed".
 * Offer / Rejected / Withdrawn / No Response are the learner's call and never change on their own.
 *
 * Older records used a single "Interviewing" stage and rounds without a status; they are
 * read as the new values (and written that way the next time the application is saved).
 */
export const APPLICATION_STAGES = [
  'Preparing', 'Applied', 'Interview scheduled', 'Interviewed', 'Offer', 'Rejected', 'Withdrawn', 'No Response',
] as const;
/** Stored values: the current stages plus the legacy one. */
export const STORED_STAGES = [...APPLICATION_STAGES, 'Interviewing'] as const;

export const ROUND_TYPES = ['Phone screen', 'Technical', 'System design', 'Behavioral', 'Onsite', 'Final', 'HR', 'Other'] as const;
export const ROUND_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type RoundStatus = typeof ROUND_STATUSES[number];

const PIPELINE = new Set<string>(['Preparing', 'Applied', 'Interview scheduled', 'Interviewed', 'Interviewing']);
const DAY = 86_400_000;

interface RoundLike { date?: Date | string | null; time?: string | null; status?: string | null }

/**
 * Status for a round saved before rounds had one: upcoming → scheduled, past → completed.
 * Dates are calendar days stored as UTC midnight; a one-day margin keeps "today" scheduled
 * for learners west of UTC.
 */
export function inferRoundStatus(date: Date | string | null | undefined, now = Date.now()): RoundStatus {
  const t = date ? new Date(date).getTime() : NaN;
  if (Number.isNaN(t)) return 'completed';
  const todayUtc = Math.floor(now / DAY) * DAY;
  return t >= todayUtc - DAY ? 'scheduled' : 'completed';
}

export function fillRoundStatuses(rounds: RoundLike[], now = Date.now()): void {
  for (const r of rounds) if (!r.status) r.status = inferRoundStatus(r.date, now);
}

/** Chronological order, so "Round 1, 2, 3…" follows the dates. */
export function sortRounds<T extends RoundLike>(rounds: T[]): T[] {
  const key = (r: RoundLike) => `${r.date ? new Date(r.date).toISOString().slice(0, 10) : '9999'} ${r.time || '99:99'}`;
  return rounds.sort((a, b) => key(a).localeCompare(key(b)));
}

/** The stage after a round was added, changed or removed. */
export function stageAfterRoundChange(stage: string, rounds: RoundLike[]): string {
  if (!PIPELINE.has(stage)) return stage;
  if (rounds.some(r => r.status === 'scheduled')) return 'Interview scheduled';
  if (rounds.some(r => r.status === 'completed')) return 'Interviewed';
  // No active rounds left (all cancelled or removed): back to Applied if it was in the interview stages.
  return stage === 'Preparing' ? stage : 'Applied';
}

/** Read an older "Interviewing" record as the matching current stage. */
export function currentStage(stage: string, rounds: RoundLike[]): string {
  if (stage !== 'Interviewing') return stage;
  return rounds.some(r => r.status === 'scheduled') ? 'Interview scheduled' : 'Interviewed';
}

/** Plain object for API responses, with legacy values shown as current ones. */
export function toClient(app: any): any {
  const obj = typeof app?.toObject === 'function' ? app.toObject() : { ...app };
  obj.interviewRounds = (obj.interviewRounds ?? []).map((r: any) => ({ ...r }));
  fillRoundStatuses(obj.interviewRounds);
  obj.status = currentStage(obj.status, obj.interviewRounds);
  return obj;
}
