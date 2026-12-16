import { ExerciseFolderDetail, ExerciseLevel, ExerciseSummary, folderAcceptsRuntime } from '../../../../core/models/exercise';
import { currentLevel, folderPosition, levelFromKey, levelStates, nextQuestion } from './folders';

const q = (slug: string, level: ExerciseLevel, status: ExerciseSummary['status'] = null): ExerciseSummary => ({
  _id: slug, slug, title: slug, summary: '', runtime: 'sql', level, estimatedMinutes: 5, tags: [], access: 'free', course: null, status,
});
const lvl = (level: ExerciseLevel, exercises: ExerciseSummary[]) => ({ level, intro: '', notes: [], checklist: '', doneMessage: '', exercises });
const folder = (easy: ExerciseSummary[], medium: ExerciseSummary[] = [], advanced: ExerciseSummary[] = []): ExerciseFolderDetail => ({
  _id: 'f', title: 'SQL', slug: 'sql', runtime: 'sql', summary: '',
  levels: [lvl('Beginner', easy), lvl('Intermediate', medium), lvl('Advanced', advanced)],
});

describe('hands-on: folder levels', () => {
  it('maps URL keys to levels', () => {
    expect(levelFromKey('easy')).toBe('Beginner');
    expect(levelFromKey('Medium')).toBe('Intermediate');
    expect(levelFromKey('advanced')).toBe('Advanced');
    expect(levelFromKey('hard')).toBeNull();
  });

  it('works out each level\'s state, with empty levels marked "empty"', () => {
    const f = folder([q('e1', 'Beginner', 'PASSED'), q('e2', 'Beginner')], [q('m1', 'Intermediate')]);
    expect(levelStates(f).map(s => [s.label, s.state, s.passed, s.total])).toEqual([
      ['Easy', 'started', 1, 2], ['Medium', 'new', 0, 1], ['Advanced', 'empty', 0, 0],
    ]);
    expect(levelStates(f, 'e2')[0].state).toBe('done');
  });

  it('the current level is the first unfinished one that has questions', () => {
    expect(currentLevel(folder([q('e1', 'Beginner')], [q('m1', 'Intermediate')]))!.label).toBe('Easy');
    expect(currentLevel(folder([q('e1', 'Beginner', 'PASSED')], [q('m1', 'Intermediate')]))!.label).toBe('Medium');
    expect(currentLevel(folder([q('e1', 'Beginner', 'PASSED')]))!.label).toBe('Easy');
    expect(currentLevel(folder([]))).toBeNull();
  });

  it('continues from the first question not passed yet', () => {
    expect(nextQuestion(lvl('Beginner', [q('a', 'Beginner', 'PASSED'), q('b', 'Beginner')]))!.slug).toBe('b');
    expect(nextQuestion(lvl('Beginner', [q('a', 'Beginner', 'PASSED')]))!.slug).toBe('a');
  });

  it('positions a question inside its level and never jumps levels with next/prev', () => {
    const f = folder([q('e1', 'Beginner'), q('e2', 'Beginner')], [q('m1', 'Intermediate')]);
    const p = folderPosition(f, 'e2')!;
    expect([p.label, p.index, p.total]).toEqual(['Easy', 1, 2]);
    expect(p.prev!.slug).toBe('e1');
    expect(p.next).toBeNull();
    expect(p.nextLevel!.label).toBe('Medium');
    expect(folderPosition(f, 'm1')!.nextLevel!.total).toBe(0);       // Advanced has no questions yet
    expect(folderPosition(f, 'missing')).toBeNull();
  });

  it('a level is done only when every question is passed, counting a pass that just happened', () => {
    const f = folder([q('e1', 'Beginner', 'PASSED'), q('e2', 'Beginner')]);
    expect(folderPosition(f, 'e2')!.levelDone).toBeFalse();
    const justPassed = folderPosition(f, 'e2', 'e2')!;
    expect(justPassed.levelDone).toBeTrue();
    expect(justPassed.remaining).toBe(0);
    const skipped = folderPosition(folder([q('e1', 'Beginner'), q('e2', 'Beginner')]), 'e2', 'e2')!;
    expect(skipped.levelDone).toBeFalse();
    expect(skipped.firstOpen!.slug).toBe('e1');
    expect(folderPosition(folder([], [], [q('a1', 'Advanced')]), 'a1')!.nextLevel).toBeNull();
  });

  it('marks a level "locked" until the API opens it, and never picks a locked level or question', () => {
    const locked = (e: ExerciseSummary) => ({ ...e, slug: '', title: '', locked: true });
    const f = folder([q('e1', 'Beginner', 'PASSED'), q('e2', 'Beginner'), locked(q('e3', 'Beginner'))], [locked(q('m1', 'Intermediate'))]);
    f.levels[1].locked = true;
    expect(levelStates(f).map(s => s.state)).toEqual(['started', 'locked', 'empty']);
    expect(currentLevel(f)!.label).toBe('Easy');
    expect(nextQuestion(f.levels[0])!.slug).toBe('e2');
    expect(nextQuestion(f.levels[1])).toBeNull();
    expect(folderPosition(f, 'e2')!.next!.locked).toBeTrue();
    expect(folderPosition(f, 'e2')!.firstOpen).toBeNull();
  });

  it('keeps a level "locked" when a question in it was opened early and started or passed', () => {
    const f = folder([q('e1', 'Beginner')], [{ ...q('m1', 'Intermediate', 'PASSED'), unlockedEarly: true }, { ...q('m2', 'Intermediate'), slug: '', locked: true }]);
    f.levels[1].locked = true;
    expect(levelStates(f).map(s => s.state)).toEqual(['new', 'locked', 'empty']);
    expect(currentLevel(f)!.label).toBe('Easy');
  });
});

describe('folderAcceptsRuntime', () => {
  it('takes its own language, and web pages in a JavaScript folder only', () => {
    expect(folderAcceptsRuntime('sql', 'sql')).toBeTrue();
    expect(folderAcceptsRuntime('javascript', 'web')).toBeTrue();
    expect(folderAcceptsRuntime('javascript', 'python')).toBeFalse();
    expect(folderAcceptsRuntime('python', 'web')).toBeFalse();
    expect(folderAcceptsRuntime('web', 'javascript')).toBeFalse();
  });
});
