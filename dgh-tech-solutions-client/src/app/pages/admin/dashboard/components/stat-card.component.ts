import { Component, Input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

export type StatIcon = 'eye' | 'calendar' | 'folder' | 'mail';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <div class="stat-card">
      <span class="card-icon" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          @switch (icon) {
            @case ('eye') {
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>
            }
            @case ('calendar') {
              <rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>
            }
            @case ('folder') {
              <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
            }
            @case ('mail') {
              <rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>
            }
          }
        </svg>
      </span>
      <div class="card-body">
        <div class="card-label">{{ label }}</div>
        <div class="card-value">{{ value | number }}</div>
        @if (sublabel) { <div class="card-sub">{{ sublabel }}</div> }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .stat-card {
      height: 100%;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-xs);
      padding: 1.25rem 1.35rem;
      display: flex;
      align-items: flex-start;
      gap: 1rem;
    }
    .card-icon {
      flex-shrink: 0;
      width: 40px;
      height: 40px;
      border-radius: var(--radius);
      background: var(--surface-2);
      color: var(--brand);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .card-body { min-width: 0; }
    .card-label {
      font-size: var(--fs-md);
      font-weight: var(--fw-medium);
      color: var(--muted);
    }
    .card-value {
      margin-top: .3rem;
      font-size: var(--fs-3xl);
      font-weight: var(--fw-bold);
      color: var(--ink);
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .card-sub {
      margin-top: .3rem;
      font-size: var(--fs-sm);
      color: var(--muted);
    }
    /* Two cards per row on phones: drop the icon so the number has room. */
    @media (max-width: 600px) {
      .stat-card { padding: 1rem; }
      .card-icon { display: none; }
      .card-value { font-size: var(--fs-2xl); }
    }
  `],
})
export class StatCardComponent {
  @Input() label    = '';
  @Input() value:   number = 0;
  @Input() icon:    StatIcon = 'eye';
  @Input() sublabel = '';
}
