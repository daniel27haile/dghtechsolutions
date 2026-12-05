import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, EMPTY, timer, switchMap } from 'rxjs';

/**
 * Preloads only routes marked `data: { preload: true }`, and only after the
 * initial page has had time to render, so preloading never competes with the
 * first paint on slow connections. Admin and account routes load on demand.
 */
@Injectable({ providedIn: 'root' })
export class SelectivePreloadingStrategy implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (!route.data?.['preload']) return EMPTY;
    return timer(3000).pipe(switchMap(() => load()));
  }
}
