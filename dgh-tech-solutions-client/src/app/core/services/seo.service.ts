import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** The public address search engines should index (also in index.html, robots.txt and the sitemap). */
export const SITE_URL = 'https://dghtechsolutions.com';

/** Used when a page has no description of its own. */
export const DEFAULT_DESCRIPTION =
  'Practice coding the way the job tests it: questions in JavaScript, TypeScript, Python, NumPy, pandas, Matplotlib, ' +
  'SQL, React, HTML & CSS, system design and AI system design, with real tests in your browser. Plus courses taught by ' +
  'working engineers, interview study materials, and software development services for businesses.';

/**
 * Keeps the per-page SEO tags right in a single-page app:
 *  - canonical and og:url point at the page itself (without query or fragment), not at the home page;
 *  - the description comes from the route's `data.description`, or the default above;
 *  - pages whose route has `data.noindex` (accounts, checkout, admin, not found) ask not to be indexed.
 * Pages that load their content (a course, a path, a question) call setDescription() once it arrives.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private meta = inject(Meta);
  private doc = inject(DOCUMENT);
  private router = inject(Router);

  init(): void {
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe(e => {
      let route: ActivatedRouteSnapshot = this.router.routerState.snapshot.root;
      let description: string | undefined;
      let noindex = false;
      for (;;) {
        description = route.data['description'] ?? description;
        noindex = noindex || !!route.data['noindex'];
        if (!route.firstChild) break;
        route = route.firstChild;
      }
      this.setCanonical(e.urlAfterRedirects);
      this.setDescription(description ?? DEFAULT_DESCRIPTION);
      this.meta.updateTag({ name: 'robots', content: noindex ? 'noindex, follow' : 'index, follow' });
    });
  }

  /**
   * For a page whose content turned out not to exist (a 404 from the API, an unknown level): don't index it.
   * Set again after the current tick, because a check made while the route activates runs before
   * NavigationEnd, which would otherwise reset the tag.
   */
  markNotFound(): void {
    const set = () => this.meta.updateTag({ name: 'robots', content: 'noindex, follow' });
    set();
    setTimeout(set);
  }

  setDescription(text: string): void {
    const content = text.replace(/\s+/g, ' ').trim().slice(0, 300);
    this.meta.updateTag({ name: 'description', content });
    this.meta.updateTag({ property: 'og:description', content });
    this.meta.updateTag({ name: 'twitter:description', content });
  }

  private setCanonical(url: string): void {
    const path = url.split(/[?#]/)[0].replace(/\/+$/, '');
    const href = SITE_URL + (path || '/');
    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'canonical';
      this.doc.head.appendChild(link);
    }
    link.href = href;
    this.meta.updateTag({ property: 'og:url', content: href });
  }
}
