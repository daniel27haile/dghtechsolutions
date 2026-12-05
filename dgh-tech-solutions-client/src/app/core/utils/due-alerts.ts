import { JobApplication, StudyTrack, UserTask } from '../models';
import { calendarDay } from './dates';
import { followUpsStopped, isEndedStage } from './application-stages';

/**
 * Turns workspace data into the reminders shown by the header bell.
 * Pure (no Angular, no clock): callers pass "today" so it is easy to test.
 *
 * Rules
 *  - Tasks and study tasks: unfinished with a due date → overdue / today / next 7 days.
 *  - Interviews: a scheduled round dated today or in the next 7 days (past, completed and cancelled
 *    rounds are history, not reminders). None once the application has ended (Offer, Rejected,
 *    Withdrawn, No Response — see application-stages).
 *  - Follow-ups: the latest "follow up on" date of an open application, until a newer follow-up
 *    is logged on or after that day. Can be overdue.
 *  - Applications that are Rejected or Withdrawn produce no follow-up reminders.
 */

export type DueAlertKind = 'task' | 'study' | 'interview' | 'followup';
export type DueBucket = 'overdue' | 'today' | 'soon';

export interface DueAlert {
  /** Stable per item and date — changing the date makes it "new" again. */
  key: string;
  kind: DueAlertKind;
  title: string;
  /** Where it comes from: application company/role, study track name. */
  context?: string;
  day: string;            // YYYY-MM-DD
  bucket: DueBucket;
  /** Whole days from today (negative = overdue). */
  offset: number;
  link: { path: string; queryParams?: Record<string, string> };
}

export const SOON_DAYS = 7;

/** Local calendar day "YYYY-MM-DD" of a Date. */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Whole calendar days from `from` to `to` (both YYYY-MM-DD), DST-safe. */
export function daysBetween(from: string, to: string): number {
  const utc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

function bucketFor(offset: number): DueBucket | null {
  if (offset < 0) return 'overdue';
  if (offset === 0) return 'today';
  if (offset <= SOON_DAYS) return 'soon';
  return null;
}

export function buildDueAlerts(
  input: { tasks?: UserTask[]; applications?: JobApplication[]; tracks?: StudyTrack[] },
  today: Date,
): DueAlert[] {
  const todayIso = localDay(today);
  const out: DueAlert[] = [];

  const push = (a: Omit<DueAlert, 'bucket' | 'offset'>, allowOverdue = true) => {
    if (!a.day) return;
    const offset = daysBetween(todayIso, a.day);
    const bucket = bucketFor(offset);
    if (!bucket || (bucket === 'overdue' && !allowOverdue)) return;
    out.push({ ...a, bucket, offset });
  };

  for (const t of input.tasks ?? []) {
    if (t.completed || !t._id) continue;
    const day = calendarDay(t.dueDate);
    push({
      key: `task:${t._id}:${day}`, kind: 'task', title: t.title, day,
      link: { path: '/workspace/tasks', queryParams: { view: 'calendar', date: day, task: t._id } },
    });
  }

  for (const track of input.tracks ?? []) {
    for (const topic of track.topics ?? []) {
      for (const t of topic.tasks ?? []) {
        if (t.completed || !t._id) continue;
        const day = calendarDay(t.dueDate);
        push({
          key: `study:${t._id}:${day}`, kind: 'study', title: t.title, context: track.name, day,
          link: { path: '/workspace/tasks', queryParams: { view: 'study' } },
        });
      }
    }
  }

  for (const app of input.applications ?? []) {
    if (!app._id || followUpsStopped(app.status)) continue;
    const context = [app.company, app.jobTitle].filter(Boolean).join(' · ');
    const link = { path: '/workspace/applications', queryParams: { app: app._id } };

    for (const r of isEndedStage(app.status) ? [] : app.interviewRounds ?? []) {
      if (r.status && r.status !== 'scheduled') continue;   // completed or cancelled
      const day = calendarDay(r.date);
      push({ key: `interview:${app._id}:${r._id ?? day}:${day}`, kind: 'interview', title: 'Interview', context, day, link }, false);
    }

    // Follow-up reminder: the latest planned date, unless a follow-up was already logged on/after it.
    const followUps = app.followUps ?? [];
    const planned = followUps.map(f => calendarDay(f.futureFollowUpDate)).filter(Boolean).sort();
    const next = planned[planned.length - 1];
    if (next) {
      const lastLogged = followUps.map(f => calendarDay(f.date)).filter(Boolean).sort().pop() ?? '';
      if (lastLogged < next) {
        push({ key: `followup:${app._id}:${next}`, kind: 'followup', title: 'Follow up', context, day: next, link });
      }
    }
  }

  // Most urgent first: oldest overdue → today → soonest upcoming; ties by title.
  return out.sort((a, b) => a.offset - b.offset || a.title.localeCompare(b.title));
}

/** "3 days overdue", "Due today", "Tomorrow", "In 4 days". */
export function relativeDueLabel(a: Pick<DueAlert, 'offset' | 'kind'>): string {
  const n = a.offset;
  if (n < 0) return n === -1 ? '1 day overdue' : `${-n} days overdue`;
  if (n === 0) return a.kind === 'interview' ? 'Today' : 'Due today';
  if (n === 1) return 'Tomorrow';
  return `In ${n} days`;
}
