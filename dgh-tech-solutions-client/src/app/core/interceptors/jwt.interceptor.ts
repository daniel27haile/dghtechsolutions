import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { UserAuthService } from '../services/user-auth.service';

/** Routes that need the public user JWT rather than the admin JWT */
const USER_ROUTE_PATTERNS = [
  '/api/users/',
  '/api/payments/',
  '/api/cart',
  '/api/tasks',
  '/api/job-applications',
  '/api/workspace',
  '/api/study-tracks',
  '/api/playgrounds',
];

function isUserRoute(url: string): boolean {
  if (USER_ROUTE_PATTERNS.some((p) => url.includes(p))) return true;
  // Courses: public + learner endpoints use the user token; /admin uses the admin token
  if (url.includes('/api/courses') && !url.includes('/api/courses/admin')) return true;
  // Hands-on exercises: same split (learner progress vs. admin authoring)
  if (url.includes('/api/exercises') && !url.includes('/api/exercises/admin')) return true;
  // Resource content endpoints that enforce purchase access, and resource detail
  // (the PDF location of a paid resource is only returned to users with access)
  if (/\/api\/resources\/[^/]+\/(questions|cards)/.test(url)) return true;
  if (/\/api\/resources\/(?!admin\b)[^/?]+(\?|$)/.test(url)) return true;
  // Contact submissions: attach the learner's identity when signed in (admin inbox routes keep the admin token).
  if (/\/api\/contact\/?$/.test(url)) return true;
  // Review routes — but NOT the admin sub-path
  if (url.includes('/api/reviews/') && !url.includes('/api/reviews/admin')) return true;
  // Progress routes — but NOT the admin sub-path
  if (url.includes('/api/progress/') && !url.includes('/api/progress/admin')) return true;
  return false;
}

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const adminToken = localStorage.getItem('dgh_token');
  const userToken  = localStorage.getItem('dgh_user_token');
  const router     = inject(Router);
  const auth       = inject(AuthService);
  const userAuth   = inject(UserAuthService);

  const token = isUserRoute(req.url) ? userToken : adminToken;

  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      // Admin 401 — clear session and redirect to admin login
      if (
        err.status === 401 &&
        req.url.includes('/api/') &&
        !req.url.endsWith('/auth/login') &&
        router.url.startsWith('/admin')
      ) {
        localStorage.removeItem('dgh_token');
        localStorage.removeItem('dgh_admin');
        auth.currentAdmin.set(null);
        router.navigate(['/admin/login']);
      }
      // User 401 — clear user session and go to home
      if (
        err.status === 401 &&
        isUserRoute(req.url) &&
        !req.url.endsWith('/users/login') &&
        !req.url.endsWith('/users/register')
      ) {
        localStorage.removeItem('dgh_user_token');
        localStorage.removeItem('dgh_user');
        userAuth.currentUser.set(null);
        router.navigate([''], { replaceUrl: true });
      }
      return throwError(() => err);
    }),
  );
};
