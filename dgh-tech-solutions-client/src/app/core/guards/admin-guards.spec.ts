import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { adminOnlyGuard } from './admin-only.guard';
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
