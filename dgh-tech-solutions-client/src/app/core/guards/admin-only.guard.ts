import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Where each non-admin role lands. */
export const HOME_BY_ROLE: Record<string, string> = {
  publisher: '/admin/publisher-dashboard',
  affiliate: '/admin/affiliate-dashboard',
};

/**
 * Admin-only pages. Publishers and affiliates share the admin shell but each only has
 * their own area; the API enforces this (403) — these guards just send them to their
 * dashboard instead of a page that cannot load.
 */
export const adminOnlyGuard: CanActivateFn = () => {
  const role = inject(AuthService).currentAdmin()?.role ?? '';
  return HOME_BY_ROLE[role] ? inject(Router).createUrlTree([HOME_BY_ROLE[role]]) : true;
};

/** Pages shared by admins and publishers (resources, coupons, payouts). Affiliates never see them. */
export const adminOrPublisherGuard: CanActivateFn = () => {
  const role = inject(AuthService).currentAdmin()?.role;
  return role === 'affiliate' ? inject(Router).createUrlTree([HOME_BY_ROLE['affiliate']]) : true;
};

/** The affiliate's own dashboard. Admins manage affiliates from /admin/affiliates instead. */
export const affiliateOnlyGuard: CanActivateFn = () => {
  const role = inject(AuthService).currentAdmin()?.role ?? '';
  if (role === 'affiliate') return true;
  return inject(Router).createUrlTree([HOME_BY_ROLE[role] ?? '/admin/affiliates']);
};
