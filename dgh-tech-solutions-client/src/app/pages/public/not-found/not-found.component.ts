import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

/**
 * Shown for any address the app doesn't know (the last route, '**'). It says the page doesn't
 * exist instead of quietly sending people home, and offers the places most visitors look for.
 * The route marks it noindex.
 */
@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="nf">
      <div class="nf__inner">
        <h1>We can't find that page</h1>
        <p class="nf__lead">The address <code>{{ path }}</code> doesn't exist. It may have moved, or the link may have a typo.</p>
        <div class="nf__actions">
          <a routerLink="/" class="nf__primary">Go to the home page</a>
          <a routerLink="/hands-on" class="nf__secondary">Practice coding</a>
        </div>
        <ul class="nf__links">
          <li><a routerLink="/resources">Courses and study materials</a></li>
          <li><a routerLink="/services">Services for businesses</a></li>
          <li><a routerLink="/contact">Contact us</a></li>
        </ul>
      </div>
    </section>
  `,
  styles: [`
    /* Fills the main area of the layout (at least 100vh - 110px), so no white band shows above the footer. */
    :host { display: block; }
    .nf { min-height: calc(100vh - 110px); display: flex; align-items: center; padding: 4rem 1.25rem; background: var(--surface); }
    .nf__inner { width: 100%; max-width: 560px; margin: 0 auto; }
    h1 { margin: 0 0 .75rem; font-size: var(--fs-3xl, 2rem); font-weight: 700; color: var(--ink); letter-spacing: -.01em; }
    .nf__lead { margin: 0 0 1.75rem; font-size: var(--fs-base); line-height: 1.6; color: var(--muted); overflow-wrap: anywhere; }
    code { font-size: .9em; padding: .1rem .35rem; border-radius: 6px; background: #fff; border: 1px solid var(--line); color: var(--ink); }
    .nf__actions { display: flex; flex-wrap: wrap; gap: .75rem; margin-bottom: 2rem; }
    .nf__primary, .nf__secondary {
      display: inline-flex; align-items: center; min-height: 44px; padding: 0 1.25rem; border-radius: 10px;
      font-weight: 600; text-decoration: none;
    }
    .nf__primary { background: var(--brand); color: #fff; &:hover { background: var(--brand-hover); } }
    .nf__secondary { background: #fff; color: var(--ink); border: 1px solid var(--line-2); &:hover { border-color: var(--brand); color: var(--brand); } }
    .nf__links { list-style: none; margin: 0; padding: 1.25rem 0 0; border-top: 1px solid var(--line); display: flex; flex-wrap: wrap; gap: .5rem 1.5rem; }
    .nf__links a { display: inline-block; padding: .35rem 0; color: var(--brand); font-weight: 500; text-decoration: none; &:hover { text-decoration: underline; } }
  `],
})
export class NotFoundComponent {
  readonly path = inject(Router).url.split(/[?#]/)[0];
}
