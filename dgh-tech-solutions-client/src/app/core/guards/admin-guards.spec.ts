import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { adminOnlyGuard, adminOrPublisherGuard, affiliateOnlyGuard } from './admin-only.guard';
import { unsavedChangesGuard } from './unsaved-changes.guard';

describe('admin route guards', () => {
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
  });

  const runAdminOnly = () => TestBed.runInInjectionContext(() => adminOnlyGuard({} as any, {} as any));

  it('lets admins open admin-only pages', () => {
    auth.currentAdmin.set({ role: 'admin' } as any);
    expect(runAdminOnly()).toBeTrue();
  });

  it('sends publishers to their dashboard instead of an admin-only page', () => {
    auth.currentAdmin.set({ role: 'publisher' } as any);
    const result = runAdminOnly() as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/admin/publisher-dashboard');
  });

  it('keeps affiliates on their own dashboard', () => {
    auth.currentAdmin.set({ role: 'affiliate' } as any);
    const router = TestBed.inject(Router);
    const url = (r: unknown) => router.serializeUrl(r as UrlTree);
    expect(url(runAdminOnly())).toBe('/admin/affiliate-dashboard');
    expect(url(TestBed.runInInjectionContext(() => adminOrPublisherGuard({} as any, {} as any)))).toBe('/admin/affiliate-dashboard');
    expect(TestBed.runInInjectionContext(() => affiliateOnlyGuard({} as any, {} as any))).toBeTrue();
  });

  it('sends admins from the affiliate dashboard to the affiliates list', () => {
    auth.currentAdmin.set({ role: 'admin' } as any);
    const result = TestBed.runInInjectionContext(() => affiliateOnlyGuard({} as any, {} as any)) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/admin/affiliates');
    expect(TestBed.runInInjectionContext(() => adminOrPublisherGuard({} as any, {} as any))).toBeTrue();
  });

  it('only asks for confirmation when a form has unsaved changes', () => {
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
    const run = (dirty: boolean) => TestBed.runInInjectionContext(() =>
      unsavedChangesGuard({ hasUnsavedChanges: () => dirty }, {} as any, {} as any, {} as any));
    expect(run(false)).toBeTrue();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(run(true)).toBeFalse();
    confirmSpy.and.returnValue(true);
    expect(run(true)).toBeTrue();
  });
});
