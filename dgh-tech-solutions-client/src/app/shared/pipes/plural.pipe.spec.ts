import { PluralPipe } from './plural.pipe';

describe('PluralPipe', () => {
  const p = new PluralPipe();
  it('uses the singular for exactly one', () => expect(p.transform(1, 'module')).toBe('1 module'));
  it('uses the plural otherwise', () => {
    expect(p.transform(0, 'module')).toBe('0 modules');
    expect(p.transform(3, 'lesson')).toBe('3 lessons');
    expect(p.transform(null, 'lesson')).toBe('0 lessons');
  });
  it('takes an irregular plural and formats thousands', () => {
    expect(p.transform(2, 'person', 'people')).toBe('2 people');
    expect(p.transform(1250, 'learner')).toBe('1,250 learners');
  });
});
