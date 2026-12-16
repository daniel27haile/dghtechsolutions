import { NgZone, inject } from '@angular/core';

/**
 * Runs `fn` a little after the page has loaded (`delay` ms), at the browser's next quiet moment
 * (at most `timeout` ms later): for requests nothing on the first screen needs, such as the
 * Courses menu, the footer text or a page-view count. Started earlier, they compete with the
 * page's own scripts and data on slow connections, and the browser is often "idle" early while
 * it waits for that data. Call it in an injection context (a constructor or field initializer);
 * `fn` runs inside Angular's zone, so the view updates as usual.
 */
export function whenIdle(fn: () => void, { delay = 1500, timeout = 2500 } = {}): void {
  const zone = inject(NgZone);
  if (typeof window === 'undefined') return;
  const go = () => zone.run(fn);
  const schedule = () => setTimeout(() => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout });
    else go();
  }, delay);
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
}
