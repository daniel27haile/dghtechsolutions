/** Where people land after signing in when there's no page to go back to: "My learning". */
export const AFTER_SIGN_IN = '/workspace/courses';

const AUTH_PAGES = /^\/(login|signup)(\/|\?|#|$)/;

/**
 * A safe place to go after signing in: only this site's own paths ("/…"), never another
 * site ("//evil.com", "/\evil.com", "https://…") and never back to the sign-in pages.
 */
export function safeReturnUrl(raw: unknown): string {
  if (typeof raw !== 'string') return AFTER_SIGN_IN;
  const v = raw.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || AUTH_PAGES.test(v)) return AFTER_SIGN_IN;
  return v;
}

/**
 * The returnUrl to attach to a "Sign in" link from the page someone is on, or null when
 * coming back there wouldn't help (home page, sign-in pages) and "My learning" is better.
 */
export function returnUrlFrom(currentUrl: string): string | null {
  const path = currentUrl.split(/[?#]/)[0];
  if (path === '/' || path === '' || AUTH_PAGES.test(currentUrl)) return null;
  return currentUrl;
}
