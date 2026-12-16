import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { clearRecentReads, recentReadsInterceptor } from './recent-reads.interceptor';

describe('recentReadsInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  const URL = '/api/exercises/folders';

  beforeEach(() => {
    clearRecentReads();
    localStorage.removeItem('dgh_user_token');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([recentReadsInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { ctrl.verify(); localStorage.removeItem('dgh_user_token'); });

  function get(url = URL): { seen: unknown[]; errors: unknown[] } {
    const out = { seen: [] as unknown[], errors: [] as unknown[] };
    http.get(url).subscribe({ next: b => out.seen.push(b), error: e => out.errors.push(e) });
    return out;
  }

  it('shows the remembered answer at once, then the fresh one when it changed', () => {
    get(); ctrl.expectOne(URL).flush({ v: 1 });
    const second = get();
    expect(second.seen).toEqual([{ v: 1 }]);
    ctrl.expectOne(URL).flush({ v: 2 });
    expect(second.seen).toEqual([{ v: 1 }, { v: 2 }]);
  });

  it('does not pass on a fresh answer that is the same', () => {
    get(); ctrl.expectOne(URL).flush({ v: 1 });
    const second = get();
    ctrl.expectOne(URL).flush({ v: 1 });
    expect(second.seen).toEqual([{ v: 1 }]);
  });

  it('keeps the remembered answer when the refresh fails', () => {
    get(); ctrl.expectOne(URL).flush({ v: 1 });
    const second = get();
    ctrl.expectOne(URL).flush('down', { status: 500, statusText: 'Server Error' });
    expect(second.seen).toEqual([{ v: 1 }]);
    expect(second.errors).toEqual([]);
  });

  it('forgets everything after a change', () => {
    get(); ctrl.expectOne(URL).flush({ v: 1 });
    http.put('/api/exercises/x/progress', {}).subscribe();
    ctrl.expectOne('/api/exercises/x/progress').flush({});
    const after = get();
    expect(after.seen).toEqual([]);
    ctrl.expectOne(URL).flush({ v: 2 });
    expect(after.seen).toEqual([{ v: 2 }]);
  });

  it('keeps answers when only a page view is counted', () => {
    get(); ctrl.expectOne(URL).flush({ v: 1 });
    http.post('/api/analytics/track', { path: '/' }).subscribe();
    ctrl.expectOne('/api/analytics/track').flush({});
    const after = get();
    expect(after.seen).toEqual([{ v: 1 }]);
    ctrl.expectOne(URL).flush({ v: 1 });
  });

  it('keeps answers per signed-in learner', () => {
    localStorage.setItem('dgh_user_token', 'a');
    get(); ctrl.expectOne(URL).flush({ who: 'a' });
    localStorage.setItem('dgh_user_token', 'b');
    const other = get();
    expect(other.seen).toEqual([]);
    ctrl.expectOne(URL).flush({ who: 'b' });
  });

  it('leaves other requests alone', () => {
    get('/api/courses'); ctrl.expectOne('/api/courses').flush({ v: 1 });
    const second = get('/api/courses');
    expect(second.seen).toEqual([]);
    ctrl.expectOne('/api/courses').flush({ v: 1 });
    expect(second.seen).toEqual([{ v: 1 }]);
  });
});
