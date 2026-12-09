import { pageCount, pageItems, pageOf } from './pagination';

describe('hands-on: question pages', () => {
  it('counts pages of ten', () => {
    expect(pageCount(50)).toBe(5);
    expect(pageCount(51)).toBe(6);
    expect(pageCount(0)).toBe(1);
  });

  it('finds the page of a question', () => {
    expect(pageOf(0)).toBe(1);
    expect(pageOf(9)).toBe(1);
    expect(pageOf(10)).toBe(2);
    expect(pageOf(49)).toBe(5);
    expect(pageOf(-1)).toBe(1);
  });

  it('shows every page when there are few', () => {
    expect(pageItems(5, 3)).toEqual([1, 2, 3, 4, 5]);
  });

  it('skips distant pages when there are many', () => {
    expect(pageItems(12, 1)).toEqual([1, 2, 3, 4, 'gap', 12]);
    expect(pageItems(12, 6)).toEqual([1, 'gap', 5, 6, 7, 'gap', 12]);
    expect(pageItems(12, 12)).toEqual([1, 'gap', 9, 10, 11, 12]);
  });
});
