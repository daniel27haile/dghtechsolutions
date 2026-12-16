import { signal } from '@angular/core';

const OPEN_KEY = 'dgh_brief_open';
export const BRIEF_WIDTH_KEY = 'dgh_brief_w';
export const BRIEF_DEFAULT_WIDTH = 340;

/**
 * The left panel of the exercise and playground pages (the brief, or questions and notes):
 * open or hidden, and its width (set by the split handle). Both are remembered in this browser.
 */
export class BriefPanel {
  readonly open = signal(readOpen());
  readonly width = signal(BRIEF_DEFAULT_WIDTH);

  setOpen(open: boolean): void {
    this.open.set(open);
    try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* storage unavailable */ }
  }
}

function readOpen(): boolean {
  try { return localStorage.getItem(OPEN_KEY) !== '0'; } catch { return true; }
}
