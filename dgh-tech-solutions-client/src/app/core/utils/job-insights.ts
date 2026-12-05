import { InsightPeriod, JobApplication } from '../models';
import { calendarDay } from './dates';
import { daysBetween, localDay } from './due-alerts';

/**
 * Numbers for the Job Search Insights page. Pure (callers pass "today") so it is easy to test.
 *
 *  - Applications: by application date (created date when none was entered); "Preparing" ones
 *    haven't been sent, so they're left out.
 *  - Interviews held: completed rounds (older status-less rounds count once their day has passed);
 *    scheduled and cancelled rounds don't count.
 *  - Follow-ups: logged follow-ups dated up to today.
 *  - Interview rate: of the applications sent in the period, how many reached an interview
 *    (any round that wasn't cancelled, whenever it happened).
 *  - Pipeline: every application's current stage, regardless of period.
 *
 * Periods can be stepped back: `offset` 0 is the current week/month/year, -1 the one before, …
 * "All time" ignores the offset and charts the whole history — by month for up to two years,
 * by year beyond that.
 */

export interface InsightBucket {
  label: string;
  /** Longer label for tooltips/table, e.g. "Dec 1–7, 2026". */
  fullLabel: string;
  start: string;   // YYYY-MM-DD inclusive
  end: string;
  apps: number;
  interviews: number;
  followUps: number;
}

export interface JobInsights {
  range: string;
  buckets: InsightBucket[];
  totals: { apps: number; interviews: number; followUps: number; offers: number };
  /** Applications sent in the period that reached an interview. */
  interviewRate: { reached: number; of: number; percent: number | null };
  pipeline: { stage: string; count: number }[];
  /** Days since the most recent application was sent (null when none). */
  daysSinceLastApplication: number | null;
  /** Earliest offset with any activity (0 when everything is in the current period). */
  minOffset: number;
  /** First dated activity (YYYY-MM-DD) or '' — bounds the period picker. */
  firstDay: string;
  /** The offset actually shown (after clamping). */
  offset: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Pipeline order: open stages first, then outcomes. Legacy "Interviewing" reads as Interviewed. */
export const PIPELINE_STAGES = ['Preparing', 'Applied', 'Interview scheduled', 'Interviewed', 'Offer', 'No Response', 'Rejected', 'Withdrawn'];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

export function makeBuckets(period: InsightPeriod, today: Date, offset = 0, firstDay = ''): InsightBucket[] {
  const blank = { apps: 0, interviews: 0, followUps: 0 };
  // The period being shown: today shifted by `offset` weeks / months / years.
  const anchor =
    period === 'week'  ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7 * offset) :
    period === 'month' ? new Date(today.getFullYear(), today.getMonth() + offset, 1) :
    period === 'year'  ? new Date(today.getFullYear() + offset, 0, 1) : today;
  const y = anchor.getFullYear(), m = anchor.getMonth();
  if (period === 'week') {
    const mon = new Date(y, m, anchor.getDate() - ((anchor.getDay() + 6) % 7));
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => {
      const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
      const day = localDay(d);
      return { label, fullLabel: d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }), start: day, end: day, ...blank };
    });
  }
  if (period === 'month') {
    const dm = daysIn(y, m);
    return [[1, 7], [8, 14], [15, 21], [22, dm]].map(([a, b]) => ({
      label: `${MONTHS[m]} ${a}–${b}`, fullLabel: `${MONTHS[m]} ${a}–${b}, ${y}`,
      start: iso(y, m, a), end: iso(y, m, b), ...blank,
    }));
  }
  if (period === 'year') {
    return MONTHS.map((label, i) => ({ label, fullLabel: `${label} ${y}`, start: iso(y, i, 1), end: iso(y, i, daysIn(y, i)), ...blank }));
  }
  // All time: from the first activity (at least the last 6 months) to now.
  const fy = firstDay ? +firstDay.slice(0, 4) : y, fm = firstDay ? +firstDay.slice(5, 7) - 1 : m;
  const months = Math.max(6, (y - fy) * 12 + (m - fm) + 1);
  if (months > 24) {
    return Array.from({ length: y - fy + 1 }, (_, i) => {
      const yy = fy + i;
      return { label: String(yy), fullLabel: String(yy), start: iso(yy, 0, 1), end: iso(yy, 11, 31), ...blank };
    });
  }
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(y, m - months + 1 + i, 1);
    const yy = d.getFullYear(), mm = d.getMonth();
    const label = i === 0 || mm === 0 ? `${MONTHS[mm]} ’${String(yy).slice(2)}` : MONTHS[mm];
    return { label, fullLabel: `${MONTHS[mm]} ${yy}`, start: iso(yy, mm, 1), end: iso(yy, mm, daysIn(yy, mm)), ...blank };
  });
}

/** Earliest dated activity (sent application, interview, follow-up) up to today, or ''. */
export function firstActivityDay(apps: JobApplication[], todayIso: string): string {
  let first = '';
  const see = (d: string) => { if (d && d <= todayIso && (!first || d < first)) first = d; };
  for (const a of apps ?? []) {
    see(sentDay(a));
    for (const r of a.interviewRounds ?? []) if (r.status !== 'cancelled') see(calendarDay(r.date));
    for (const f of a.followUps ?? []) see(calendarDay(f.date));
  }
  return first;
}

/** Offset (≤ 0) of the week/month/year that contains `day`, counted back from today. */
export function offsetOf(period: InsightPeriod, day: string, today: Date): number {
  if (!day || period === 'all') return 0;
  const y = +day.slice(0, 4), m = +day.slice(5, 7) - 1;
  if (period === 'year') return Math.min(0, y - today.getFullYear());
  if (period === 'month') return Math.min(0, (y - today.getFullYear()) * 12 + (m - today.getMonth()));
  const monday = (d: Date) => localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
  const weeks = Math.floor(daysBetween(monday(today), monday(new Date(y, m, +day.slice(8, 10)))) / 7);
  return Math.min(0, weeks);
}

function rangeLabel(period: InsightPeriod, buckets: InsightBucket[], todayIso: string): string {
  const start = buckets[0].start, end = buckets[buckets.length - 1].end;
  const d = (s: string) => new Date(s + 'T12:00:00');
  if (period === 'year') return start.slice(0, 4);
  if (period === 'month') return d(start).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  if (period === 'all') {
    const mmyy = (s: string) => d(s).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return `${mmyy(start)} – ${mmyy(end < todayIso ? end : todayIso)}`;
  }
  const md = (s: string) => d(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${md(start)} – ${md(end)}, ${end.slice(0, 4)}`;
}

const sentDay = (a: JobApplication) => (a.status === 'Preparing' ? '' : calendarDay(a.applicationDate || a.createdAt));

function heldRoundDays(a: JobApplication, todayIso: string): string[] {
  return (a.interviewRounds ?? []).flatMap(r => {
    const day = calendarDay(r.date);
    if (!day) return [];
    const held = r.status ? r.status === 'completed' : day <= todayIso;
    return held ? [day] : [];
  });
}

export function buildJobInsights(apps: JobApplication[], period: InsightPeriod, today: Date, offset = 0): JobInsights {
  const todayIso = localDay(today);
  const first = firstActivityDay(apps, todayIso);
  const minOffset = offsetOf(period, first, today);
  // Never step past today or before the first activity.
  offset = period === 'all' ? 0 : Math.max(minOffset, Math.min(0, Math.trunc(offset) || 0));
  const buckets = makeBuckets(period, today, offset, first);
  const inRange = (day: string) =>
    !!day && (period === 'all' ? day <= todayIso : day >= buckets[0].start && day <= buckets[buckets.length - 1].end);
  const bucketOf = (day: string) => buckets.find(b => day >= b.start && day <= b.end);

  const totals = { apps: 0, interviews: 0, followUps: 0, offers: 0 };
  let reached = 0;
  let lastSent = '';

  for (const a of apps ?? []) {
    const sent = sentDay(a);
    if (sent && sent <= todayIso && sent > lastSent) lastSent = sent;
    if (inRange(sent)) {
      totals.apps++;
      bucketOf(sent) && bucketOf(sent)!.apps++;
      if (a.status === 'Offer') totals.offers++;
      if ((a.interviewRounds ?? []).some(r => r.status !== 'cancelled')) reached++;
    }
    for (const day of heldRoundDays(a, todayIso)) {
      if (!inRange(day)) continue;
      totals.interviews++;
      bucketOf(day) && bucketOf(day)!.interviews++;
    }
    for (const f of a.followUps ?? []) {
      const day = calendarDay(f.date);
      if (!day || day > todayIso || !inRange(day)) continue;
      totals.followUps++;
      bucketOf(day) && bucketOf(day)!.followUps++;
    }
  }

  const counts = new Map<string, number>();
  for (const a of apps ?? []) {
    const stage = (a.status as string) === 'Interviewing' ? 'Interviewed' : a.status;
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }

  return {
    range: rangeLabel(period, buckets, todayIso),
    buckets,
    totals,
    interviewRate: { reached, of: totals.apps, percent: totals.apps ? Math.round((reached / totals.apps) * 100) : null },
    pipeline: PIPELINE_STAGES.map(stage => ({ stage, count: counts.get(stage) ?? 0 })).filter(r => r.count > 0),
    daysSinceLastApplication: lastSent ? daysBetween(lastSent, todayIso) : null,
    minOffset,
    firstDay: first,
    offset,
  };
}
