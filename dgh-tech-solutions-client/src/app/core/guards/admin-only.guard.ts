import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Admin-only pages. Publishers share the admin shell but only manage their own
 * resources, coupons and payouts; the API enforces this (403) — this guard just
 * sends them to their dashboard instead of a page that cannot load.
 */
export const adminOnlyGuard: CanActivateFn = () => {
  const role = inject(AuthService).currentAdmin()?.role;
  return role === 'publisher' ? inject(Router).createUrlTree(['/admin/publisher-dashboard']) : true;
};
