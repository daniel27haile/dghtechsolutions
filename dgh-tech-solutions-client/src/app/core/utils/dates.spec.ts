import { calendarDate, calendarDay, formatCalendarDate, formatTimestamp, startOfToday } from './dates';

describe('date helpers', () => {
  it('shows a stored calendar date as the day that was picked, whatever the time zone', () => {
    // Stored as UTC midnight; west of UTC this instant is still the previous evening.
    expect(formatCalendarDate('2026-11-28T00:00:00.000Z')).toBe('Nov 28, 2026');
    expect(formatCalendarDate('2026-11-28')).toBe('Nov 28, 2026');
    expect(formatCalendarDate(new Date('2026-01-01T00:00:00.000Z'), { month: 'short', day: 'numeric' })).toBe('Jan 1');
    expect(calendarDay('2026-11-28T00:00:00.000Z')).toBe('2026-11-28');
  });

  it('builds a local date for comparisons (same day as stored, at noon)', () => {
    const d = calendarDate('2026-11-28T00:00:00.000Z')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 28, 12]);
  });

  it('treats a task due today as due, not overdue', () => {
    const t = new Date();
    const todayStored = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}T00:00:00.000Z`;
    expect(calendarDate(todayStored)! < startOfToday()).toBeFalse();
  });

  it('formats real timestamps in local time and tolerates missing values', () => {
    const instant = new Date(2026, 10, 23, 23, 30);  // local 11:30 PM Nov 23
    expect(formatTimestamp(instant.toISOString())).toBe('Nov 23, 2026');
    expect(formatCalendarDate(null)).toBe('');
    expect(formatTimestamp(undefined)).toBe('');
    expect(calendarDate('not a date')).toBeNull();
  });
});
