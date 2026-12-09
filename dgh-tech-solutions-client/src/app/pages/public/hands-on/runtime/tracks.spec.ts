import { ExerciseSummary } from '../../../../core/models/exercise';
import { buildTracks, formatMinutes, trackPosition } from './tracks';

const ex = (slug: string, runtime: ExerciseSummary['runtime'], status: ExerciseSummary['status'] = null, level: ExerciseSummary['level'] = 'Beginner'): ExerciseSummary => ({
  _id: slug, slug, title: slug, summary: '', runtime, level, estimatedMinutes: 10, tags: [], access: 'free', course: null, status,
});

describe('hands-on: language tracks', () => {
  const list = [
    ex('js-1', 'javascript', 'PASSED'), ex('py-1', 'python'), ex('js-2', 'javascript', 'IN_PROGRESS'),
    ex('web-1', 'web'), ex('js-3', 'javascript', null, 'Intermediate'),
  ];

  it('groups exercises by language in a fixed order, keeping catalog order inside a track', () => {
    const tracks = buildTracks(list);
    expect(tracks.map(t => t.runtime)).toEqual(['javascript', 'python', 'web']);
    expect(tracks[0].items.map(e => e.slug)).toEqual(['js-1', 'js-2', 'js-3']);
  });

  it('works out progress, levels, total time and where to continue', () => {
    const js = buildTracks(list)[0];
    expect(js.total).toBe(3);
    expect(js.passed).toBe(1);
    expect(js.state).toBe('started');
    expect(js.next.slug).toBe('js-2');
    expect(js.levels).toBe('Easy to Medium');
    expect(js.minutes).toBe(30);
    expect(buildTracks(list)[1].state).toBe('new');
  });

  it('a finished track is "done" and continues from the first exercise', () => {
    const [t] = buildTracks([ex('a', 'python', 'PASSED'), ex('b', 'python', 'PASSED')]);
    expect(t.state).toBe('done');
    expect(t.next.slug).toBe('a');
  });

  it('next and previous stay in the same language', () => {
    expect(trackPosition(list, 'js-2')).toEqual(jasmine.objectContaining({ index: 1, total: 3 }));
    expect(trackPosition(list, 'js-2')!.prev!.slug).toBe('js-1');
    expect(trackPosition(list, 'js-2')!.next!.slug).toBe('js-3');
    const py = trackPosition(list, 'py-1')!;
    expect(py.total).toBe(1);
    expect(py.next).toBeNull();      // never jumps to another language
    expect(py.prev).toBeNull();
    expect(trackPosition(list, 'missing')).toBeNull();
  });

  it('leaves out exercises that belong to a folder (they are reached through the folder)', () => {
    const inFolder = { ...ex('sql-f', 'sql'), folder: { _id: 'f', title: 'SQL path', slug: 'sql-path' } };
    expect(buildTracks([inFolder, ex('sql-1', 'sql')])[0].items.map(e => e.slug)).toEqual(['sql-1']);
    expect(buildTracks([inFolder]).length).toBe(0);
    expect(trackPosition([inFolder, ex('sql-1', 'sql')], 'sql-f')).toBeNull();
  });

  it('formats total time', () => {
    expect(formatMinutes(45)).toBe('about 45 min');
    expect(formatMinutes(60)).toBe('about 1 h');
    expect(formatMinutes(95)).toBe('about 1 h 35 min');
  });
});
