import { buildJobInsights, makeBuckets, offsetOf } from './job-insights';
import { JobApplication } from '../models';

const today = new Date(2026, 11, 4, 10); // Fri Dec 4 2026, local
let n = 0;
const app = (over: Partial<JobApplication>): JobApplication =>
  ({ _id: `a${++n}`, company: 'Co', jobTitle: 'Dev', status: 'Applied', interviewRounds: [], followUps: [], ...over } as JobApplication);

describe('job insights', () => {
  it('builds Monday-first weeks and four month buckets ending on the last day', () => {
    const w = makeBuckets('week', today);
    expect(w[0].start).toBe('2026-11-30');
    expect(w[6].end).toBe('2026-12-06');
    expect(makeBuckets('month', today)[3].end).toBe('2026-12-31');
  });

  it('counts sent applications, held interviews and follow-ups in the period', () => {
    const r = buildJobInsights([
      app({ applicationDate: '2026-12-02', interviewRounds: [
        { date: '2026-12-03', status: 'completed', questions: '' },
        { date: '2026-12-09', status: 'scheduled', questions: '' },
        { date: '2026-12-01', status: 'cancelled', questions: '' },
      ] as any, followUps: [{ date: '2026-12-03' }, { date: '2026-12-20' }] as any }),
      app({ applicationDate: '2026-12-03', status: 'Offer' }),
      app({ applicationDate: '2026-12-03', status: 'Preparing' }),   // not sent
      app({ applicationDate: '2026-11-10' }),                        // other month
    ], 'month', today);
    expect(r.totals).toEqual({ apps: 2, interviews: 1, followUps: 1, offers: 1 });
    expect(r.buckets[0].apps).toBe(2);
    expect(r.interviewRate).toEqual({ reached: 1, of: 2, percent: 50 });
  });

  it('pipeline lists every current stage in order and reads legacy "Interviewing" as Interviewed', () => {
    const r = buildJobInsights([
      app({ status: 'Rejected' }), app({ status: 'Applied' }), app({ status: 'Interviewing' as any }), app({ status: 'Interviewed' }),
    ], 'week', today);
    expect(r.pipeline).toEqual([
      { stage: 'Applied', count: 1 }, { stage: 'Interviewed', count: 2 }, { stage: 'Rejected', count: 1 },
    ]);
  });

  it('all time covers every date up to today; rate is null with no applications', () => {
    const r = buildJobInsights([app({ applicationDate: '2024-01-05' })], 'all', today);
    expect(r.totals.apps).toBe(1);
    expect(r.daysSinceLastApplication).toBeGreaterThan(300);
    expect(buildJobInsights([], 'year', today).interviewRate.percent).toBeNull();
  });

  it('steps back to earlier weeks, months and years', () => {
    expect(makeBuckets('week', today, -1)[0].start).toBe('2026-11-23');
    expect(makeBuckets('month', today, -1)[0].start).toBe('2026-11-01');
    expect(makeBuckets('month', today, -12)[3].end).toBe('2025-12-31');
    expect(makeBuckets('year', today, -2)[0].start).toBe('2024-01-01');
    expect(offsetOf('week', '2026-11-30', today)).toBe(0);
    expect(offsetOf('week', '2026-11-29', today)).toBe(-1);
    expect(offsetOf('month', '2025-01-15', today)).toBe(-23);
  });

  it('first-year activity stays reachable in the third year', () => {
    const apps = [app({ applicationDate: '2024-03-10' }), app({ applicationDate: '2026-12-01' })];
    const y2024 = buildJobInsights(apps, 'year', today, -2);
    expect(y2024.range).toBe('2024');
    expect(y2024.totals.apps).toBe(1);
    expect(y2024.minOffset).toBe(-2);
    // Can't go before the first activity or after today.
    expect(buildJobInsights(apps, 'year', today, -9).range).toBe('2024');
    expect(buildJobInsights(apps, 'year', today, 3).range).toBe('2026');
    expect(buildJobInsights(apps, 'month', today, -1).range).toBe('November 2026');
  });

  it('all time charts the whole history: by month up to two years, then by year', () => {
    const short = buildJobInsights([app({ applicationDate: '2026-02-10' })], 'all', today);
    expect(short.buckets.length).toBe(11);
    expect(short.buckets[0].start).toBe('2026-02-01');
    expect(short.range).toBe('Feb 2026 – Dec 2026');
    const long = buildJobInsights([app({ applicationDate: '2024-03-10' }), app({ applicationDate: '2026-12-01' })], 'all', today);
    expect(long.buckets.map(b => b.label)).toEqual(['2024', '2025', '2026']);
    expect(long.buckets[0].apps).toBe(1);
    expect(long.totals.apps).toBe(2);
  });
});
