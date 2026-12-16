import { Injectable, inject } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, EMPTY, timer, switchMap } from 'rxjs';
import { UserAuthService } from '../services/user-auth.service';

/**
 * Preloads only routes marked `data: { preload: true }`, and only after the
 * initial page has had time to render, so preloading never competes with the
 * first paint on slow connections. Routes marked `preload: 'signed-in'` (the
 * workspace) preload only for a signed-in learner. Admin routes load on demand.
 */
@Injectable({ providedIn: 'root' })
export class SelectivePreloadingStrategy implements PreloadingStrategy {
  private userAuth = inject(UserAuthService);

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const want = route.data?.['preload'];
    if (want === 'signed-in') {
      if (!this.userAuth.isLoggedIn()) return EMPTY;
    } else if (!want) return EMPTY;
    return timer(3000).pipe(switchMap(() => load()));
  }
}
