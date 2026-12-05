import { JobApplication } from '../models';
import { calendarDay } from './dates';
import { isEndedStage } from './application-stages';

/**
 * Interview rounds from Job Applications, shaped for the My Tasks calendar.
 * Pure (callers pass "today") so it is easy to test.
 *
 *  - Cancelled rounds are left out.
 *  - Completed rounds stay on their day as history ("done").
 *  - Scheduled rounds show as upcoming; once their day has passed they read "needs update"
 *    (the learner logs how it went on the application).
 *  - Ended applications (Offer, Rejected, Withdrawn, No Response) keep their history but drop scheduled rounds.
 *  - Older rounds without a status are read from their date, as the API does.
 */
export type CalInterviewState = 'scheduled' | 'needs-update' | 'done';

export interface CalInterview {
  key: string;
  appId: string;
  day: string;            // YYYY-MM-DD
  time: string;           // "HH:mm" or ''
  company: string;
  jobTitle: string;
  roundIndex: number;     // 1-based, as on the application
  type: string;
  state: CalInterviewState;
}


export function buildCalendarInterviews(apps: JobApplication[], todayIso: string): CalInterview[] {
  const out: CalInterview[] = [];
  for (const app of apps ?? []) {
    if (!app._id) continue;
    (app.interviewRounds ?? []).forEach((r, i) => {
      const day = calendarDay(r.date);
      if (!day) return;
      const status = r.status ?? (day >= todayIso ? 'scheduled' : 'completed');
      if (status === 'cancelled') return;
      if (status === 'scheduled' && isEndedStage(app.status)) return;
      out.push({
        key: `${app._id}:${r._id ?? i}`,
        appId: app._id!,
        day,
        time: r.time ?? '',
        company: app.company,
        jobTitle: app.jobTitle,
        roundIndex: i + 1,
        type: r.type ?? '',
        state: status === 'completed' ? 'done' : day < todayIso ? 'needs-update' : 'scheduled',
      });
    });
  }
  // Untimed first (like all-day events), then by time.
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
}
