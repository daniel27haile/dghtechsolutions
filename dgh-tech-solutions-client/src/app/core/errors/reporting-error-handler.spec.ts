import { ReportingErrorHandler } from './reporting-error-handler';

describe('ReportingErrorHandler', () => {
  beforeEach(() => sessionStorage.removeItem('dgh_reloaded_for_update'));

  it('still logs errors to the console', () => {
    const spy = spyOn(console, 'error');
    new ReportingErrorHandler().handleError(new Error('boom'));
    expect(spy).toHaveBeenCalled();
  });

  it('does not send reports outside production', () => {
    spyOn(console, 'error');
    const fetchSpy = spyOn(window, 'fetch');
    new ReportingErrorHandler().handleError(new Error('boom'));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not reload twice within a minute for a missing page file', () => {
    spyOn(console, 'error');
    sessionStorage.setItem('dgh_reloaded_for_update', String(Date.now()));
    // Already reloaded just now: handling the error again must not throw or loop.
    expect(() => new ReportingErrorHandler().handleError(new TypeError('Failed to fetch dynamically imported module: x.js'))).not.toThrow();
  });
});
