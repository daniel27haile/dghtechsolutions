/**
 * Share-link tokens a visitor arrived with, kept for this browser tab (sessionStorage), so a
 * question opened from a share link still opens, and saves, after moving to another page and back.
 */
const KEY = (slug: string) => `hands-on-share:${slug}`;

function store(): Storage | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
}

/** Remembers `token` (from ?share=) for `slug` and returns the token to use: the new one or a remembered one. */
export function rememberShare(slug: string, token: string | null): string | null {
  const s = store();
  const clean = token && /^[\w-]{10,64}$/.test(token) ? token : null;
  try {
    if (clean) s?.setItem(KEY(slug), clean);
    return clean ?? s?.getItem(KEY(slug)) ?? null;
  } catch { return clean; }
}

export function sharedTokenFor(slug: string): string | null {
  try { return store()?.getItem(KEY(slug)) ?? null; } catch { return null; }
}
