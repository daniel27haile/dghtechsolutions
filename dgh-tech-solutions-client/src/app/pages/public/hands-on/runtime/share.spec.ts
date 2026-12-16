import { rememberShare, sharedTokenFor } from './share';

describe('share tokens for the visit', () => {
  beforeEach(() => sessionStorage.removeItem('hands-on-share:q1'));

  it('remembers a token from the link and reuses it without one', () => {
    expect(rememberShare('q1', 'abcDEF_123-xyz')).toBe('abcDEF_123-xyz');
    expect(rememberShare('q1', null)).toBe('abcDEF_123-xyz');
    expect(sharedTokenFor('q1')).toBe('abcDEF_123-xyz');
  });

  it('ignores malformed tokens', () => {
    expect(rememberShare('q1', '"><script>')).toBeNull();
    expect(sharedTokenFor('q1')).toBeNull();
  });
});
