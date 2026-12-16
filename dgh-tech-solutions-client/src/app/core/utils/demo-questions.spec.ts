import { McqQuestion, Resource } from '../models';
import { DEMO_QUESTION_LIMIT, isUsableQuestion, pickDemoQuestions } from './demo-questions';

const quiz = (id: string) => ({ _id: id, title: `Quiz ${id}` } as Resource);
const q = (text: string, over: Partial<McqQuestion> = {}): McqQuestion => ({
  resourceId: 'r', question: text, choices: { A: 'a', B: 'b', C: 'c', D: 'd' }, correctAnswer: 'B', ...over,
});

describe('demo questions', () => {
  it('accepts only complete questions', () => {
    expect(isUsableQuestion(q('Ok'))).toBeTrue();
    expect(isUsableQuestion(q('  '))).toBeFalse();
    expect(isUsableQuestion(q('No D', { choices: { A: 'a', B: 'b', C: 'c', D: '' } }))).toBeFalse();
    expect(isUsableQuestion(q('Bad answer', { correctAnswer: 'E' as never }))).toBeFalse();
    expect(isUsableQuestion(null)).toBeFalse();
  });

  it('returns at most the limit, mixing quizzes, without repeats', () => {
    const picked = pickDemoQuestions([
      { resource: quiz('1'), questions: [q('One'), q('Two'), q('one ')] },
      { resource: quiz('2'), questions: [q('Three'), q('Four'), q('Bad', { question: '' })] },
    ]);
    expect(picked.length).toBe(DEMO_QUESTION_LIMIT);
    const texts = picked.map(p => p.question.question.trim().toLowerCase());
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts).not.toContain('bad');
  });

  it('keeps each question with its own quiz and never reorders the choices', () => {
    const picked = pickDemoQuestions([{ resource: quiz('7'), questions: [q('Only', { correctAnswer: 'D' })] }]);
    expect(picked.length).toBe(1);
    expect(picked[0].resource._id).toBe('7');
    expect(picked[0].question.choices).toEqual({ A: 'a', B: 'b', C: 'c', D: 'd' });
    expect(picked[0].question.correctAnswer).toBe('D');
  });

  it('changes the order with the random source', () => {
    const sets = [{ resource: quiz('1'), questions: [q('A1'), q('A2'), q('A3'), q('A4')] }];
    const first = pickDemoQuestions(sets, 4, () => 0).map(p => p.question.question);
    const last = pickDemoQuestions(sets, 4, () => 0.999).map(p => p.question.question);
    expect(first).not.toEqual(last);
  });

  it('handles quizzes that failed to load or have no questions', () => {
    expect(pickDemoQuestions([{ resource: quiz('1'), questions: null }, { resource: quiz('2'), questions: [] }])).toEqual([]);
  });
});
