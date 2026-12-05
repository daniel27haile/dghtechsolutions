import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-section-title',
  standalone: true,
  template: `
    <div class="st" [class.st--center]="center" [class.st--dark]="dark">
      @if (subtitle) { <p class="overline st__over">{{ subtitle }}</p> }
      <h2 [attr.id]="headingId || null">{{ title }}@if (accent) {<span class="st__accent"> {{ accent }}</span>}</h2>
      @if (description) { <p class="st__desc">{{ description }}</p> }
    </div>
  `,
  styles: [`
    .st { margin-bottom: 2.25rem; max-width: 680px; }
    .st--center { text-align: center; margin-left: auto; margin-right: auto; }
    h2 { margin: 0 0 .6rem; color: var(--ink); }
    .st__accent { color: var(--brand); }
    .st__desc { margin: 0; color: var(--muted); font-size: 1.0625rem; line-height: 1.65; }
    .st--dark h2 { color: #fff; }
    .st--dark .st__over { color: #8fb4ff; }
    .st--dark .st__accent { color: #8fb4ff; }
    .st--dark .st__desc { color: #a9b6cb; }
  `],
})
export class SectionTitleComponent {
  @Input() title = '';
  /** Optional trailing phrase rendered in the brand colour. */
  @Input() accent = '';
  @Input() subtitle = '';
  @Input() description = '';
  @Input() center = false;
  @Input() dark = false;
  /** Optional id placed on the h2 for aria-labelledby. */
  @Input() headingId = '';
}
