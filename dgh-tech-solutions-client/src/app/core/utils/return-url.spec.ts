import { AFTER_SIGN_IN, returnUrlFrom, safeReturnUrl } from './return-url';

describe('return-url', () => {
  it('keeps this site\'s own pages, including query strings', () => {
    expect(safeReturnUrl('/resources/abc?learn=1')).toBe('/resources/abc?learn=1');
    expect(safeReturnUrl('/workspace/library')).toBe('/workspace/library');
  });

  it('falls back to My learning for anything else', () => {
    for (const bad of [undefined, '', 'https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', '/login', '/signup?x=1']) {
      expect(safeReturnUrl(bad)).toBe(AFTER_SIGN_IN);
    }
  });

  it('sign-in links return to the current page, except home and the sign-in pages', () => {
    expect(returnUrlFrom('/resources/abc')).toBe('/resources/abc');
    expect(returnUrlFrom('/courses/docker?tab=1')).toBe('/courses/docker?tab=1');
    expect(returnUrlFrom('/')).toBeNull();
    expect(returnUrlFrom('/login?returnUrl=%2Fx')).toBeNull();
  });
});
