import { previewParagraphs } from './announcements.component';

describe('announcement preview', () => {
  it('splits paragraphs on blank lines and keeps single line breaks', () => {
    expect(previewParagraphs('One\ntwo\n\n  \nThree')).toEqual([['One', 'two'], ['Three']]);
  });

  it('is empty for a blank message', () => {
    expect(previewParagraphs('  \n ')).toEqual([]);
  });
});
