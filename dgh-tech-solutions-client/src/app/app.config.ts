import { ApplicationConfig, ErrorHandler, provideZoneChangeDetection } from '@angular/core';
import {
  provideRouter,
  withInMemoryScrolling,
  withPreloading,
  withViewTransitions,
} from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { jwtInterceptor } from './core/interceptors/jwt.interceptor';
import { dueAlertsInterceptor } from './core/interceptors/due-alerts.interceptor';
import { recentReadsInterceptor } from './core/interceptors/recent-reads.interceptor';
import { SelectivePreloadingStrategy } from './core/routing/selective-preloading.strategy';
import { ReportingErrorHandler } from './core/errors/reporting-error-handler';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withViewTransitions(),
      withPreloading(SelectivePreloadingStrategy),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })
    ),
    provideHttpClient(withInterceptors([recentReadsInterceptor, jwtInterceptor, dueAlertsInterceptor])),
    { provide: ErrorHandler, useClass: ReportingErrorHandler },
  ],
};
