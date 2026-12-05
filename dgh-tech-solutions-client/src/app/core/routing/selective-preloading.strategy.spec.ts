import { fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { SelectivePreloadingStrategy } from './selective-preloading.strategy';

describe('SelectivePreloadingStrategy', () => {
  const strategy = new SelectivePreloadingStrategy();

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
});
