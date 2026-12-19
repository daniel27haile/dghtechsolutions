import { cleanAsked, withSavedIds } from './workspace-applications.component';

describe('interview question saving helpers', () => {
  it('sends trimmed questions, drops blank ones and leaves out empty answers', () => {
    expect(cleanAsked([
      { _id: 'a', question: '  Q1 ', answer: '  A1 ' },
      { question: '   ' },
      { question: 'Q2', answer: '   ' },
    ])).toEqual([{ _id: 'a', question: 'Q1', answer: 'A1' }, { question: 'Q2' }]);
  });

  it('gives new questions the ids the server saved, skipping blank ones', () => {
    const local = [{ _id: 'a', question: 'Q1' }, { question: '' }, { question: 'Q2' }];
    const out = withSavedIds(local, [{ _id: 'a', question: 'Q1' }, { _id: 'b', question: 'Q2' }]);
    expect(out.map(q => q._id)).toEqual(['a', undefined, 'b']);
    expect(out[0]).toBe(local[0], 'unchanged items are reused');
  });
});
