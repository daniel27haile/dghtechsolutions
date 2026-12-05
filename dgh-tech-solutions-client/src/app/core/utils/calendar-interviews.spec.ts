import { buildCalendarInterviews } from './calendar-interviews';
import { JobApplication } from '../models';

const app = (over: Partial<JobApplication>): JobApplication =>
  ({ _id: 'a1', company: 'Infosys', jobTitle: 'Developer', status: 'Interview scheduled', interviewRounds: [], followUps: [], ...over } as JobApplication);

describe('buildCalendarInterviews', () => {
  const today = '2026-12-04';

  it('shows scheduled rounds with their time, sorted within the day', () => {
    const rows = buildCalendarInterviews([app({ interviewRounds: [
      { date: '2026-12-08T00:00:00.000Z', time: '14:30', status: 'scheduled', type: 'Technical', questions: '' },
      { date: '2026-12-08T00:00:00.000Z', time: '09:00', status: 'scheduled', questions: '' },
    ] as any })], today);
    expect(rows.map(r => [r.day, r.time, r.roundIndex, r.state])).toEqual([
      ['2026-12-08', '09:00', 2, 'scheduled'],
      ['2026-12-08', '14:30', 1, 'scheduled'],
    ]);
  });

  it('marks past scheduled rounds as needing an update and keeps completed ones as history', () => {
    const rows = buildCalendarInterviews([app({ interviewRounds: [
      { date: '2026-12-01', status: 'scheduled', questions: '' },
      { date: '2026-11-20', status: 'completed', questions: '' },
      { date: '2026-12-10', status: 'cancelled', questions: '' },
    ] as any })], today);
    expect(rows.map(r => r.state)).toEqual(['done', 'needs-update']);
  });

  it('drops scheduled rounds of rejected or withdrawn applications, keeps their history', () => {
    const rows = buildCalendarInterviews([app({ status: 'Rejected', interviewRounds: [
      { date: '2026-11-20', status: 'completed', questions: '' },
      { date: '2026-12-10', status: 'scheduled', questions: '' },
    ] as any })], today);
    expect(rows.length).toBe(1);
    expect(rows[0].state).toBe('done');
  });

  it('reads older rounds without a status from their date', () => {
    const rows = buildCalendarInterviews([app({ interviewRounds: [
      { date: '2026-12-06', questions: '' }, { date: '2026-11-01', questions: '' },
    ] as any })], today);
    expect(rows.map(r => r.state)).toEqual(['done', 'scheduled']);
  });
});
