import { highlightParts, searchTerms } from './question-search.component';

describe('question search: highlighting', () => {
  it('ignores filler words, unless the query is only filler words', () => {
    expect(searchTerms('design a  URL shortener system')).toEqual(['URL', 'shortener']);
    expect(searchTerms('system design')).toEqual(['system', 'design']);
  });

  it('marks every searched word, ignoring case', () => {
    expect(highlightParts('A URL shortener with url aliases', ['url', 'short'])).toEqual([
      { text: 'A ', hit: false },
      { text: 'URL', hit: true },
      { text: ' ', hit: false },
      { text: 'short', hit: true },
      { text: 'ener with ', hit: false },
      { text: 'url', hit: true },
      { text: ' aliases', hit: false },
    ]);
  });

  it('prefers the longest word and treats regex characters as text', () => {
    expect(highlightParts('newsfeed', ['news', 'newsfeed'])).toEqual([{ text: 'newsfeed', hit: true }]);
    expect(highlightParts('C++ (basics)', ['c++'])).toEqual([{ text: 'C++', hit: true }, { text: ' (basics)', hit: false }]);
  });

  it('returns the text unchanged when there is nothing to mark', () => {
    expect(highlightParts('Rate limiter', [])).toEqual([{ text: 'Rate limiter', hit: false }]);
    expect(highlightParts('Rate limiter', ['cache'])).toEqual([{ text: 'Rate limiter', hit: false }]);
  });
});
