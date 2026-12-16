import { TestBed } from '@angular/core/testing';
import { whenIdle } from './when-idle';

describe('whenIdle', () => {
  it('runs the callback once the page is idle', async () => {
    let ran = false;
    TestBed.runInInjectionContext(() => whenIdle(() => { ran = true; }, { delay: 50, timeout: 50 }));
    expect(ran).toBeFalse();
    await new Promise(r => setTimeout(r, 400));
    expect(ran).toBeTrue();
  });
});
