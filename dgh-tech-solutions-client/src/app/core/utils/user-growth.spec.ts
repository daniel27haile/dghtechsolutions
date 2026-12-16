import { UserGrowth } from '../models';
import { defaultMonth, monthBars, niceScale, weekBars } from './user-growth';

function growth(over: Partial<UserGrowth> = {}): UserGrowth {
  return {
    timeZone: 'UTC', subscribers: 0, today: '2026-03-10', total: 0,
    thisWeek: 0, lastWeek: 0, thisMonth: 0, lastMonth: 0, thisYear: 0, lastYear: 0,
    firstYear: 2025, year: 2026, totalBeforeYear: 100, days: {},
    ...over,
  };
}

describe('user growth charts', () => {
  it('builds twelve months with running totals; months after today are future', () => {
    const g = growth({ days: { '2026-01-05': 3, '2026-01-31': 2, '2026-02-14': 4, '2026-03-09': 1 } });
    const bars = monthBars(g);
    expect(bars.length).toBe(12);
    expect(bars.map(b => b.count).slice(0, 3)).toEqual([5, 4, 1]);
    expect(bars.map(b => b.cumulative).slice(0, 3)).toEqual([105, 109, 110]);
    expect(bars[2].partial).toBeTrue();
    expect(bars[3].future).toBeTrue();
    expect(bars[3].cumulative).toBeUndefined();
    expect(bars[0].longLabel).toBe('January 2026');
  });

  it('a past year has no future months and its December total equals the year end', () => {
    const g = growth({ year: 2025, totalBeforeYear: 0, days: { '2025-06-01': 7, '2025-12-31': 3 } });
    const bars = monthBars(g);
    expect(bars.some(b => b.future || b.partial)).toBeFalse();
    expect(bars[11].cumulative).toBe(10);
  });

  it('splits a month into day-range weeks that add up to the month', () => {
    const g = growth({ year: 2025, days: { '2025-01-01': 1, '2025-01-07': 1, '2025-01-08': 2, '2025-01-28': 3, '2025-01-29': 4, '2025-01-31': 5 } });
    const weeks = weekBars(g, 1);
    expect(weeks.map(w => w.label)).toEqual(['1–7', '8–14', '15–21', '22–28', '29–31']);
    expect(weeks.map(w => w.count)).toEqual([2, 2, 0, 3, 9]);
    expect(weeks.reduce((s, w) => s + w.count, 0)).toBe(monthBars(g)[0].count);
  });

  it('February has four weeks (five in a leap year)', () => {
    expect(weekBars(growth({ year: 2025 }), 2).length).toBe(4);
    expect(weekBars(growth({ year: 2028, today: '2028-12-31' }), 2).map(w => w.label).pop()).toBe('29–29');
  });

  it('marks this week as partial and later weeks of this month as future', () => {
    const weeks = weekBars(growth({ today: '2026-03-10' }), 3);
    expect(weeks.map(w => [w.partial, w.future])).toEqual([
      [false, false], [true, false], [false, true], [false, true], [false, true],
    ]);
  });

  it('picks the current month for this year and December for past years', () => {
    expect(defaultMonth(growth())).toBe(3);
    expect(defaultMonth(growth({ year: 2025 }))).toBe(12);
  });

  it('makes clean axis ticks', () => {
    expect(niceScale(0)).toEqual({ top: 4, ticks: [0, 2, 4] });
    expect(niceScale(3).ticks).toEqual([0, 1, 2, 3]);
    expect(niceScale(37)).toEqual({ top: 40, ticks: [0, 10, 20, 30, 40] });
    expect(niceScale(412).top).toBe(500);
    expect(niceScale(412).ticks.length).toBeLessThanOrEqual(6);
  });
});
