import { JobApplication, StudyTrack, UserTask } from '../models';
import { buildDueAlerts, daysBetween, relativeDueLabel } from './due-alerts';

// "Today" is Mon Nov 23 2026, mid-afternoon local time.
const TODAY = new Date(2026, 10, 23, 15, 0);
const stored = (day: string) => `${day}T00:00:00.000Z`;   // how the API stores calendar dates

const task = (id: string, due?: string, completed = false): UserTask =>
  ({ _id: id, title: `Task ${id}`, dueDate: due ? stored(due) : undefined, completed });

const app = (over: Partial<JobApplication>): JobApplication =>
  ({ _id: 'a1', company: 'Acme', jobTitle: 'Frontend Dev', status: 'Applied', interviewRounds: [], followUps: [], ...over });

describe('buildDueAlerts', () => {
  it('buckets unfinished tasks into overdue, today and the next 7 days', () => {
    const alerts = buildDueAlerts({ tasks: [
      task('late', '2026-11-20'), task('now', '2026-11-23'), task('soon', '2026-11-30'),
      task('far', '2026-12-01'), task('done', '2026-11-20', true), task('nodate'),
    ] }, TODAY);
    expect(alerts.map(a => [a.title, a.bucket, a.offset])).toEqual([
      ['Task late', 'overdue', -3], ['Task now', 'today', 0], ['Task soon', 'soon', 7],
    ]);
  });

  it('reads the stored day, not the UTC instant (a task due today is never "yesterday")', () => {
    const [a] = buildDueAlerts({ tasks: [task('t', '2026-11-23')] }, new Date(2026, 10, 23, 23, 59));
    expect(a.bucket).toBe('today');
  });

  it('links a task to its day in the calendar', () => {
    const [a] = buildDueAlerts({ tasks: [task('t1', '2026-11-25')] }, TODAY);
    expect(a.link).toEqual({ path: '/workspace/tasks', queryParams: { view: 'calendar', date: '2026-11-25', task: 't1' } });
  });

  it('includes unfinished study tasks with their track name', () => {
    const tracks: StudyTrack[] = [{ _id: 's', name: 'AWS', isActive: true, progressPct: 0, topics: [{
      title: 'EC2', progressPct: 0, tasks: [
        { _id: 'st1', title: 'Read docs', dueDate: stored('2026-11-24'), priority: 'medium', completed: false, subtasks: [] },
        { _id: 'st2', title: 'Done one', dueDate: stored('2026-11-24'), priority: 'low', completed: true, subtasks: [] },
      ] }] }];
    const alerts = buildDueAlerts({ tracks }, TODAY);
    expect(alerts.length).toBe(1);
    expect(alerts[0]).toEqual(jasmine.objectContaining({ kind: 'study', context: 'AWS', bucket: 'soon' }));
  });

  it('shows interviews today or upcoming, never past ones', () => {
    const alerts = buildDueAlerts({ applications: [app({ interviewRounds: [
      { _id: 'r1', date: stored('2026-11-20'), difficulty: 'Easy', questions: '' },
      { _id: 'r2', date: stored('2026-11-23'), difficulty: 'Hard', questions: '' },
      { _id: 'r3', date: stored('2026-11-26'), difficulty: 'Medium', questions: '' },
    ] })] }, TODAY);
    expect(alerts.map(a => [a.kind, a.bucket])).toEqual([['interview', 'today'], ['interview', 'soon']]);
    expect(alerts[0].context).toBe('Acme · Frontend Dev');
    expect(alerts[0].link).toEqual({ path: '/workspace/applications', queryParams: { app: 'a1' } });
  });

  it('reminds about the latest planned follow-up until a newer one is logged', () => {
    const planned = app({ followUps: [
      { _id: 'f1', date: stored('2026-11-10'), futureFollowUpDate: stored('2026-11-17') },
    ] });
    const [a] = buildDueAlerts({ applications: [planned] }, TODAY);
    expect([a.kind, a.bucket, a.day]).toEqual(['followup', 'overdue', '2026-11-17']);

    const handled = app({ followUps: [
      { _id: 'f1', date: stored('2026-11-10'), futureFollowUpDate: stored('2026-11-17') },
      { _id: 'f2', date: stored('2026-11-18') },
    ] });
    expect(buildDueAlerts({ applications: [handled] }, TODAY)).toEqual([]);
  });

  it('ignores rejected and withdrawn applications', () => {
    const base = { interviewRounds: [{ _id: 'r', date: stored('2026-11-24'), difficulty: 'Easy' as const, questions: '' }] };
    expect(buildDueAlerts({ applications: [app({ ...base, status: 'Rejected' }), app({ ...base, _id: 'a2', status: 'Withdrawn' })] }, TODAY)).toEqual([]);
  });

  it('skips cancelled and completed rounds, and interviews of ended applications', () => {
    const rounds = [
      { _id: 'c', date: stored('2026-11-24'), status: 'cancelled' as const, questions: '' },
      { _id: 'd', date: stored('2026-11-23'), status: 'completed' as const, questions: '' },
      { _id: 's', date: stored('2026-11-25'), status: 'scheduled' as const, questions: '' },
    ];
    expect(buildDueAlerts({ applications: [app({ interviewRounds: rounds })] }, TODAY).map(a => a.day)).toEqual(['2026-11-25']);
    for (const status of ['Offer', 'No Response'] as const) {
      expect(buildDueAlerts({ applications: [app({ status, interviewRounds: rounds })] }, TODAY)).toEqual([]);
    }
  });

  it('keeps follow-up reminders for offers and no-response applications', () => {
    const fu = { followUps: [{ _id: 'f1', date: stored('2026-11-10'), futureFollowUpDate: stored('2026-11-24') }] };
    expect(buildDueAlerts({ applications: [app({ ...fu, status: 'No Response' })] }, TODAY).map(a => a.kind)).toEqual(['followup']);
    expect(buildDueAlerts({ applications: [app({ ...fu, status: 'Offer' })] }, TODAY).map(a => a.kind)).toEqual(['followup']);
  });

  it('gives each reminder a key that changes when its date changes', () => {
    const [a] = buildDueAlerts({ tasks: [task('t', '2026-11-23')] }, TODAY);
    const [b] = buildDueAlerts({ tasks: [task('t', '2026-11-24')] }, TODAY);
    expect(a.key).not.toBe(b.key);
  });

  it('handles missing data', () => {
    expect(buildDueAlerts({}, TODAY)).toEqual([]);
  });
});

describe('due-alert labels', () => {
  it('counts whole calendar days across a DST change', () => {
    expect(daysBetween('2026-11-01', '2026-11-02')).toBe(1);   // US DST ends Nov 1 2026
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });

  it('describes how far away an item is', () => {
    expect(relativeDueLabel({ offset: -1, kind: 'task' })).toBe('1 day overdue');
    expect(relativeDueLabel({ offset: -4, kind: 'task' })).toBe('4 days overdue');
    expect(relativeDueLabel({ offset: 0, kind: 'task' })).toBe('Due today');
    expect(relativeDueLabel({ offset: 0, kind: 'interview' })).toBe('Today');
    expect(relativeDueLabel({ offset: 1, kind: 'followup' })).toBe('Tomorrow');
    expect(relativeDueLabel({ offset: 5, kind: 'task' })).toBe('In 5 days');
  });
});
