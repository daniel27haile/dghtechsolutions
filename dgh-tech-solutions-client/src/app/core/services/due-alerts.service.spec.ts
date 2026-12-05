import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { DueAlertsService } from './due-alerts.service';
import { UserAuthService } from './user-auth.service';
import { dueAlertsInterceptor } from '../interceptors/due-alerts.interceptor';
import { localDay } from '../utils/due-alerts';

const API = environment.apiUrl;
const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return localDay(d); };
const task = (id: string, offset: number) => ({ _id: id, title: id, dueDate: `${day(offset)}T00:00:00.000Z`, completed: false });

describe('DueAlertsService', () => {
  let http: HttpTestingController;
  let auth: UserAuthService;

  function setup(signedInAs: string | null) {
    localStorage.removeItem('dgh_user');
    if (signedInAs) localStorage.setItem('dgh_user', JSON.stringify({ _id: signedInAs, name: 'U', email: 'u@example.com' }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([dueAlertsInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(UserAuthService);
    const svc = TestBed.inject(DueAlertsService);
    TestBed.flushEffects();
    return svc;
  }

  function answer(tasks: unknown[], opts: { failApps?: boolean } = {}) {
    http.expectOne(`${API}/tasks`).flush({ success: true, data: tasks });
    const apps = http.expectOne(`${API}/job-applications`);
    if (opts.failApps) apps.flush({}, { status: 500, statusText: 'err' }); else apps.flush({ success: true, data: [] });
    http.expectOne(`${API}/study-tracks`).flush({ success: true, data: [] });
  }

  beforeEach(() => { localStorage.removeItem('dgh_due_seen_u1'); localStorage.removeItem('dgh_due_seen_u2'); });
  afterEach(() => { http.verify(); localStorage.removeItem('dgh_user'); });

  it('does nothing while signed out', () => {
    const svc = setup(null);
    http.expectNone(`${API}/tasks`);
    expect(svc.unseenCount()).toBe(0);
  });

  it('counts every unseen reminder in the badge, upcoming ones included', () => {
    const svc = setup('u1');
    answer([task('late', -2), task('today', 0), task('soon', 3)]);
    expect(svc.alerts().length).toBe(3);
    expect(svc.unseenCount()).toBe(3);
  });

  it('"mark all as seen" clears the badge, remembered per user', () => {
    const svc = setup('u1');
    answer([task('late', -2), task('today', 0)]);
    svc.markAllSeen();
    expect(svc.unseenCount()).toBe(0);
    expect(JSON.parse(localStorage.getItem('dgh_due_seen_u1')!).length).toBe(2);

    // Another account on the same browser starts fresh.
    auth.currentUser.set({ _id: 'u2', name: 'V', email: 'v@example.com' });
    TestBed.flushEffects();
    answer([task('late', -2), task('today', 0)]);
    expect(svc.unseenCount()).toBe(2);
  });

  it('lists unseen items under "New"; an opened item moves to its date group', () => {
    const svc = setup('u1');
    answer([task('a', -3), task('b', -1), task('soon', 2)]);
    expect([svc.newCount(), svc.seenCount()]).toEqual([3, 0]);

    svc.markSeen(svc.fresh()[0]);                         // opened "a" (most overdue) from the bell
    expect([svc.newCount(), svc.seenCount()]).toEqual([2, 1]);
    expect(svc.unseenCount()).toBe(2);                    // badge = still unseen: "b" and "soon"
    expect(svc.fresh().map(x => x.title)).toEqual(['b', 'soon']);  // most urgent first, any date
    expect(svc.overdue().map(x => x.title)).toEqual(['a']);         // date groups hold seen items only
    expect(svc.soon()).toEqual([]);
  });

  it('"mark all as seen" also covers upcoming items; a re-dated item becomes new again', () => {
    const svc = setup('u1');
    answer([task('t', 0), task('soon', 3)]);
    svc.markAllSeen();
    expect(svc.newCount()).toBe(0);

    svc.refresh();
    answer([task('t', 1), task('soon', 3)]);               // "t" moved to tomorrow
    expect(svc.fresh().map(x => x.title)).toEqual(['t']);
    expect(svc.soon().map(x => x.title)).toEqual(['soon']);
  });

  it('still shows tasks when another source fails', () => {
    const svc = setup('u1');
    answer([task('today', 0)], { failApps: true });
    expect(svc.failed()).toBeFalse();
    expect(svc.fresh().map(x => x.title)).toEqual(['today']);
  });

  it('reloads after a task is saved', async () => {
    setup('u1');
    answer([]);
    TestBed.inject(HttpClient).post(`${API}/tasks`, { title: 'x' }).subscribe();
    http.expectOne(r => r.method === 'POST').flush({ success: true, data: {} });
    await new Promise(r => setTimeout(r, 450));   // refresh is debounced
    answer([task('new', 0)]);
  });

  it('clears reminders on sign-out', () => {
    const svc = setup('u1');
    answer([task('today', 0)]);
    auth.currentUser.set(null);
    TestBed.flushEffects();
    expect(svc.alerts()).toEqual([]);
    expect(svc.unseenCount()).toBe(0);
  });
});
