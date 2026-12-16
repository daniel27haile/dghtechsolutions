import { UserGrowth } from '../models';

/** One column of the sign-ups charts. */
export interface GrowthBar {
  key: string;          // stable id: "2025-03" or "2025-03-w2"
  label: string;        // axis label: "Mar" / "1–7"
  longLabel: string;    // tooltip/table label: "March 2025" / "Mar 1–7"
  count: number;
  future: boolean;      // entirely after today: no bar, not selectable
  partial: boolean;     // contains today: the count is "so far"
  cumulative?: number;  // learners in total at the end of this period (months only; up to today if partial)
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export const monthName = (month: number): string => MONTHS_LONG[month - 1] ?? '';

function sumDays(g: UserGrowth, year: number, month: number, from: number, to: number): number {
  let s = 0;
  for (let d = from; d <= to; d++) s += g.days[`${year}-${pad(month)}-${pad(d)}`] ?? 0;
  return s;
}

/** Twelve monthly columns for g.year, with the running total of learners at each month's end. */
export function monthBars(g: UserGrowth): GrowthBar[] {
  const [ty, tm] = g.today.split('-').map(Number);
  let running = g.totalBeforeYear;
  return MONTHS_SHORT.map((label, i) => {
    const month = i + 1;
    const future = g.year > ty || (g.year === ty && month > tm);
    const count = future ? 0 : sumDays(g, g.year, month, 1, daysIn(g.year, month));
    running += count;
    return {
      key: `${g.year}-${pad(month)}`,
      label,
      longLabel: `${MONTHS_LONG[i]} ${g.year}`,
      count,
      future,
      partial: g.year === ty && month === tm,
      cumulative: future ? undefined : running,
    };
  });
}

/**
 * The weeks of one month as day ranges: 1–7, 8–14, 15–21, 22–28 and, in months longer than 28 days,
 * 29–end. Every day belongs to exactly one bucket and no week spills into the next month, so the
 * buckets always add up to the month's total.
 */
export function weekBars(g: UserGrowth, month: number): GrowthBar[] {
  const [ty, tm, td] = g.today.split('-').map(Number);
  const last = daysIn(g.year, month);
  const short = MONTHS_SHORT[month - 1];
  const bars: GrowthBar[] = [];
  for (let start = 1, w = 1; start <= last; start += 7, w++) {
    const end = Math.min(start + 6, last);
    const isThisMonth = g.year === ty && month === tm;
    const monthInFuture = g.year > ty || (g.year === ty && month > tm);
    const future = monthInFuture || (isThisMonth && start > td);
    bars.push({
      key: `${g.year}-${pad(month)}-w${w}`,
      label: `${start}–${end}`,
      longLabel: `${short} ${start}–${end}`,
      count: future ? 0 : sumDays(g, g.year, month, start, end),
      future,
      partial: isThisMonth && start <= td && td <= end,
    });
  }
  return bars;
}

/** A clean axis: top value and 3–5 evenly spaced ticks (0 / 5 / 10 / 15, 0 / 200 / 400 …). */
export function niceScale(max: number): { top: number; ticks: number[] } {
  if (!(max > 0)) return { top: 4, ticks: [0, 2, 4] };
  const rough = max / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 5, 10].map(m => m * pow).find(s => s >= rough) ?? 10 * pow;
  const stepInt = Math.max(1, Math.round(step));
  const top = Math.ceil(max / stepInt) * stepInt;
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += stepInt) ticks.push(v);
  return { top, ticks };
}

/** Default month to show: the current month for this year, December for a past year. */
export function defaultMonth(g: UserGrowth): number {
  const [ty, tm] = g.today.split('-').map(Number);
  return g.year === ty ? tm : 12;
}
