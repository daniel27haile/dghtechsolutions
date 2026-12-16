import { Component, Input, computed, signal } from '@angular/core';

/** Category → [background, accent, icon] so covers without artwork still look intentional. */
const PALETTE: Record<string, [string, string, string]> = {
  'Web Development':       ['#13294b', '#5b8ff5', 'code'],
  'Cloud & DevOps':        ['#0f3b3a', '#3cc4a8', 'cloud'],
  'AI Integration':        ['#2a1f4f', '#9b82f5', 'spark'],
  'Interview Preparation': ['#3d2414', '#e7964a', 'brief'],
  'Data & Analytics':      ['#102f4a', '#4bb3e3', 'chart'],
};
const FALLBACK: [string, string, string][] = [
  ['#13294b', '#5b8ff5', 'code'], ['#0f3b3a', '#3cc4a8', 'cloud'], ['#2a1f4f', '#9b82f5', 'spark'], ['#3d2414', '#e7964a', 'brief'],
];

@Component({
  selector: 'app-course-cover',
  standalone: true,
  host: { '[class.cover--compact]': 'compact' },
  template: `
    @if (src && !failed()) {
      <img class="cover__img" [src]="src" [alt]="alt" loading="lazy" (error)="failed.set(true)" />
    } @else {
      @let p = palette();
      <div class="cover__art" [style.background]="p[0]" aria-hidden="true">
        <span class="cover__icon" [style.color]="p[1]">
          @switch (p[2]) {
            @case ('code')  { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/></svg> }
            @case ('cloud') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H8a5 5 0 1 1 1.1-9.88A6 6 0 0 1 20.5 12 3.5 3.5 0 0 1 17.5 19z"/></svg> }
            @case ('spark') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M6.3 17.7l2.8-2.8M14.9 9.1l2.8-2.8"/></svg> }
            @case ('brief') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/></svg> }
            @default        { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg> }
          }
        </span>
      </div>
    }
  `,
  styles: [`
    :host { display: block; position: relative; aspect-ratio: 16 / 9; overflow: hidden; background: #e2e8f0; }
    .cover__img { width: 100%; height: 100%; object-fit: cover; }
    .cover__art { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
    .cover__icon { display: flex; opacity: .9; }
    .cover__icon svg { width: 44px; height: 44px; }
    :host(.cover--compact) .cover__icon svg, :host-context(.cover--compact) .cover__icon svg { width: 22px; height: 22px; }
  `],
})
export class CourseCoverComponent {
  @Input() src = '';
  @Input() alt = '';
  @Input() title = '';
  /** Small thumbnails (smaller icon). */
  @Input() compact = false;
  @Input() set category(v: string) { this._category.set(v ?? ''); }
  get category(): string { return this._category(); }

  private _category = signal('');
  failed = signal(false);

  palette = computed<[string, string, string]>(() => {
    const c = this._category();
    if (PALETTE[c]) return PALETTE[c];
    let h = 0;
    for (const ch of c) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return FALLBACK[h % FALLBACK.length];
  });
}
