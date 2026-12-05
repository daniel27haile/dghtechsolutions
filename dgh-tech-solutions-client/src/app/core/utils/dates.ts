/**
 * Two kinds of dates come from the API:
 *
 *  - Calendar dates (task due dates, application/interview/follow-up dates) are picked as a
 *    day in a date input ("2026-11-28") and stored as UTC midnight of that day
 *    ("2026-11-28T00:00:00.000Z"). They have no time of day, so they must be read from the
 *    Y-M-D part — converting them to local time would show the previous day west of UTC.
 *  - Timestamps (createdAt, updatedAt, lastAccessedAt) are real instants and are shown in
 *    the viewer's local time.
 */
type DateInput = string | Date | null | undefined;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** The calendar day of a stored calendar date, as a local Date at noon (safe for comparisons). */
export function calendarDate(value: DateInput): Date | null {
  if (!value) return null;
  const iso = value instanceof Date ? value.toISOString() : String(value);
  const m = DAY_RE.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
}

/** "YYYY-MM-DD" of a stored calendar date (for date inputs and grouping). */
export function calendarDay(value: DateInput): string {
  if (!value) return '';
  const iso = value instanceof Date ? value.toISOString() : String(value);
  return DAY_RE.exec(iso)?.[0] ?? '';
}

const DEFAULT_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

export function formatCalendarDate(value: DateInput, opts: Intl.DateTimeFormatOptions = DEFAULT_FORMAT): string {
  return calendarDate(value)?.toLocaleDateString('en-US', opts) ?? '';
}

export function formatTimestamp(value: DateInput, opts: Intl.DateTimeFormatOptions = DEFAULT_FORMAT): string {
  if (!value) return '';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', opts);
}

/** Local midnight today. A calendar date is overdue when calendarDate(x) < startOfToday(). */
export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** "YYYY-MM-DD" of a moment in the viewer's own time zone (e.g. today for activity tracking). */
export function localDay(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "14:30" → "2:30 PM" (a wall-clock time with no date or zone attached). '' when absent/invalid. */
export function formatClockTime(hhmm: string | null | undefined): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm ?? '');
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}
