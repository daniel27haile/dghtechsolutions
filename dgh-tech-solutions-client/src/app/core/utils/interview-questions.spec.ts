import { parseQuestionLines, roundQuestions } from './interview-questions';
import { InterviewRound } from '../models';

describe('interview questions', () => {
  it('reads one question per line without numbers or bullets', () => {
    expect(parseQuestionLines('1. Design a traffic light?\n2) switchMap vs mergeMap?\n\n(3) Why us?\n- Tell me about you\n• Salary?'))
      .toEqual(['Design a traffic light?', 'switchMap vs mergeMap?', 'Why us?', 'Tell me about you', 'Salary?']);
  });

  it('keeps numbers that are part of the question', () => {
    expect(parseQuestionLines('1.5 million users: how would you scale?\n2023 goals?'))
      .toEqual(['1.5 million users: how would you scale?', '2023 goals?']);
  });

  it('uses the list when there is one, and older text otherwise', () => {
    const base = { date: '2026-12-11', status: 'completed' } as InterviewRound;
    expect(roundQuestions({ ...base, questions: 'old', askedQuestions: [{ question: 'Q', answer: 'A' }] }))
      .toEqual([{ question: 'Q', answer: 'A' }]);
    expect(roundQuestions({ ...base, questions: '1. A\n2. B' })).toEqual([{ question: 'A' }, { question: 'B' }]);
  });

  it('does not read topics to prepare as questions asked', () => {
    expect(roundQuestions({ date: '2026-12-20', status: 'scheduled', questions: 'System design' } as InterviewRound)).toEqual([]);
  });
});
