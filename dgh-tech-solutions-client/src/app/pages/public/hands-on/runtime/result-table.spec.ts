import { countLabel, guessNumeric, toTsv } from './result-table';

describe('result-table helpers', () => {
  it('finds number columns, ignoring missing values', () => {
    expect(guessNumeric(['a', 'b', 'c', 'd'], [['1', 'x', null, '-2.5e3'], ['2,000', 'y', null, 'nan']])).toEqual([true, false, false, true]);
  });

  it('makes tab-separated text with empty cells for missing values', () => {
    expect(toTsv(['a', 'b'], [['1', null], ['x\ty', '2']])).toBe('a\tb\n1\t\nx y\t2');
  });

  it('counts with the right plural and thousands separators', () => {
    expect(countLabel(1, 'row')).toBe('1 row');
    expect(countLabel(12000, 'row')).toBe('12,000 rows');
  });
});
