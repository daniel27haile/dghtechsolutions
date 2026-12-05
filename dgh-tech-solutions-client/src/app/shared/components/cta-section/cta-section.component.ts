import { Component, Input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-cta-section',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  template: `
    <section class="cta" [attr.aria-label]="heading">
      <div class="cta__inner">
        <div class="cta__text">
          <h2>{{ heading }}</h2>
          <p>{{ sub }}</p>
        </div>
        <div class="cta__actions">
          <ng-container [ngTemplateOutlet]="link" [ngTemplateOutletContext]="{ url: primaryLink, label: primaryLabel, cls: 'btn btn--light btn--lg' }" />
          @if (secondaryLabel) {
            <ng-container [ngTemplateOutlet]="link" [ngTemplateOutletContext]="{ url: secondaryLink, label: secondaryLabel, cls: 'btn btn--outline-white btn--lg' }" />
          }
        </div>
      </div>
    </section>

    <!-- Site paths may carry a query (e.g. /resources?tab=materials); other websites open as plain links. -->
    <ng-template #link let-url="url" let-label="label" let-cls="cls">
      @if (isExternal(url)) {
        <a [href]="url" [class]="cls" target="_blank" rel="noopener noreferrer">{{ label }}</a>
      } @else {
        <a [routerLink]="path(url)" [queryParams]="query(url)" [class]="cls">{{ label }}</a>
      }
    </ng-template>
  `,
  styles: [`
    .cta { padding: 0 1.5rem 5rem; background: #fff; }
    @media (max-width: 640px) { .cta { padding: 0 1rem 3rem; } }
    .cta__inner {
      max-width: var(--content-max); margin: 0 auto;
      display: flex; align-items: center; justify-content: space-between; gap: 2rem; flex-wrap: wrap;
      padding: 3rem 3.5rem;
      border-radius: var(--radius-lg);
      background: var(--brand);
    }
    @media (max-width: 760px) { .cta__inner { padding: 2.25rem 1.5rem; } }
    .cta__text { max-width: 640px; }
    h2 { color: #fff; font-size: clamp(1.5rem, 2.6vw, 2rem); margin: 0 0 .5rem; }
    p { color: rgba(255,255,255,.85); margin: 0; font-size: 1.05rem; }
    .cta__actions { display: flex; gap: .75rem; flex-wrap: wrap; }
    @media (max-width: 480px) { .cta__actions, .cta__actions .btn { width: 100%; } }
  `],
})
export class CtaSectionComponent {
  @Input() heading = 'Have a project in mind?';
  @Input() sub = 'Tell us what you\'re building and we\'ll help you determine the right technical approach.';
  @Input() primaryLabel = 'Start Your Project';
  @Input() primaryLink = '/contact';
  @Input() secondaryLabel = 'Contact Us';
  @Input() secondaryLink = '/contact';

  isExternal(url: string): boolean { return /^https?:\/\//i.test(url ?? ''); }
  path(url: string): string { return (url || '/').split(/[?#]/)[0] || '/'; }
  query(url: string): Record<string, string> {
    const q = (url ?? '').split('#')[0].split('?')[1];
    const out: Record<string, string> = {};
    if (q) new URLSearchParams(q).forEach((v, k) => { out[k] = v; });
    return out;
  }
}
