import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { tap } from 'rxjs';
import { DueAlertsService } from '../services/due-alerts.service';

/** Workspace endpoints whose changes affect the header bell. */
const WATCHED = /\/api\/(tasks|job-applications|study-tracks)(\/|\?|$)/;

/**
 * Keeps the header bell current without wiring every task/application/study form to it:
 * after a successful create, update or delete on a watched endpoint, the bell reloads.
 */
export const dueAlertsInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method === 'GET' || !WATCHED.test(req.url)) return next(req);
  // Resolved lazily: DueAlertsService itself depends on HttpClient.
  const injector = inject(Injector);
  return next(req).pipe(
    tap(ev => { if (ev instanceof HttpResponse && ev.ok) injector.get(DueAlertsService).scheduleRefresh(); }),
  );
};
