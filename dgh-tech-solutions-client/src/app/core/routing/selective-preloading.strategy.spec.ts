import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { SelectivePreloadingStrategy } from './selective-preloading.strategy';
import { UserAuthService } from '../services/user-auth.service';

describe('SelectivePreloadingStrategy', () => {
  const signedIn = signal(false);
  let strategy: SelectivePreloadingStrategy;

  beforeEach(() => {
    signedIn.set(false);
    TestBed.configureTestingModule({
      providers: [{ provide: UserAuthService, useValue: { isLoggedIn: () => signedIn() } }],
    });
    strategy = TestBed.inject(SelectivePreloadingStrategy);
  });

  it('never preloads routes without data.preload (e.g. admin)', () => {
    const load = jasmine.createSpy('load').and.returnValue(of(true));
    strategy.preload({ path: 'admin' }, load).subscribe();
    expect(load).not.toHaveBeenCalled();
  });

  it('preloads opted-in routes only after the initial delay', fakeAsync(() => {
    const load = jasmine.createSpy('load').and.returnValue(of(true));
    strategy.preload({ path: 'services', data: { preload: true } }, load).subscribe();
    tick(2999);
    expect(load).not.toHaveBeenCalled();
    tick(1);
    expect(load).toHaveBeenCalledTimes(1);
  }));

  it('preloads signed-in routes only for a signed-in learner', fakeAsync(() => {
    const load = jasmine.createSpy('load').and.returnValue(of(true));
    strategy.preload({ path: 'workspace', data: { preload: 'signed-in' } }, load).subscribe();
    tick(3000);
    expect(load).not.toHaveBeenCalled();
    signedIn.set(true);
    strategy.preload({ path: 'workspace', data: { preload: 'signed-in' } }, load).subscribe();
    tick(3000);
    expect(load).toHaveBeenCalledTimes(1);
  }));
});
