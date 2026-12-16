import { Injectable, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { Observable, filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AnalyticsSummary, ApiResponse, UserGrowth } from '../models';

/**
 * First-party page-view counting that stores nothing on the visitor's device (no cookies,
 * localStorage or sessionStorage), so it needs no consent banner. The server counts one visit
 * per page per visitor per day (it de-duplicates on a hash of IP + browser, which it never stores
 * in raw form); the in-memory set below only avoids re-sending a path within the same page load.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly base = `${environment.apiUrl}/analytics`;
  private readonly sent = new Set<string>();

  constructor(private http: HttpClient, private router: Router, private zone: NgZone) {}

  init(): void {
    this.removeLegacyStorage();
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        if (!e.urlAfterRedirects.startsWith('/admin')) {
          this.track(e.urlAfterRedirects.split(/[?#]/)[0] || '/');   // never send query strings (tokens)
        }
      });
  }

  getSummary(): Observable<ApiResponse<AnalyticsSummary>> {
    return this.http.get<ApiResponse<AnalyticsSummary>>(`${this.base}/summary`);
  }

  /** Learner sign-ups, counted by day in the admin's own time zone. */
  getUserGrowth(year?: number): Observable<ApiResponse<UserGrowth>> {
    const params: Record<string, string> = { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
    if (year) params['year'] = String(year);
    return this.http.get<ApiResponse<UserGrowth>>(`${this.base}/users`, { params });
  }

  private track(path: string): void {
    // Only the production build counts visits. `ng serve` talks to the same database as the
    // live site, so without this, local development would inflate the real visitor numbers.
    if (!environment.production) return;
    if (this.sent.has(path)) return;
    this.sent.add(path);
    const referrer = document.referrer;
    // Counting the visit can wait for a quiet moment, so it never competes with the page loading.
    const send = () => this.zone.run(() => this.http.post(`${this.base}/track`, { path, referrer }).subscribe({ error: () => {} }));
    setTimeout(() => ('requestIdleCallback' in window ? window.requestIdleCallback(send, { timeout: 3000 }) : send()), 1500);
  }

  /** Earlier versions kept a session ID and one "visited" key per page per day in the browser. */
  private removeLegacyStorage(): void {
    try {
      sessionStorage.removeItem('dgh_session_id');
      const stale: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('dgh_visit_')) stale.push(key);
      }
      stale.forEach((key) => localStorage.removeItem(key));
    } catch { /* storage unavailable (private mode, sandbox): nothing to clean */ }
  }
}
