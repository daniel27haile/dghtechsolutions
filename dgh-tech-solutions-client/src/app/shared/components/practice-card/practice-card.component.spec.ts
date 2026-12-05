import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PracticeCardComponent } from './practice-card.component';
import { PracticeSummary } from '../../../core/models/exercise';
import { localDay } from '../../../core/utils/dates';

function week(activeToday: boolean): PracticeSummary['week'] {
  const days: PracticeSummary['week'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ day: localDay(d), checks: i === 0 && activeToday ? 3 : 0, passes: i === 0 && activeToday ? 1 : 0 });
  }
  return days;
}

const ref = { slug: 'ts-greet-user', title: 'Greet a typed user', runtime: 'typescript' as const, level: 'Beginner' as const, estimatedMinutes: 10 };

describe('PracticeCardComponent', () => {
  let http: HttpTestingController;

  function render(summary: PracticeSummary): HTMLElement {
    const fixture = TestBed.createComponent(PracticeCardComponent);
    fixture.detectChanges();
    const req = http.expectOne(r => r.url.endsWith('/exercises/me/summary'));
    expect(req.request.params.get('today')).toBe(localDay());
    req.flush({ success: true, data: summary });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PracticeCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('invites a learner who has never practised to try a first exercise', () => {
    const el = render({
      totals: { available: 5, passed: 0, inProgress: 0 }, byRuntime: [], continue: null, suggested: ref, week: week(false), activeDays: 0,
    });
    const cta = el.querySelector('a.btn') as HTMLAnchorElement;
    expect(cta.textContent).toContain('Try your first exercise');
    expect(cta.getAttribute('href')).toBe('/hands-on/ts-greet-user');
    expect(el.querySelector('.pc__days')).toBeNull();
  });

  it('shows where to continue, progress by language and the last 7 days', () => {
    const el = render({
      totals: { available: 5, passed: 1, inProgress: 1 },
      byRuntime: [{ runtime: 'javascript', total: 1, passed: 0 }, { runtime: 'python', total: 1, passed: 1 }],
      continue: { ...ref, slug: 'js-sum-array', title: 'Add up a list of numbers', runtime: 'javascript', lastResult: { passed: 2, total: 4 }, updatedAt: new Date().toISOString() },
      suggested: ref, week: week(true), activeDays: 1,
    });
    expect(el.querySelector('.pc__title')?.textContent).toContain('Add up a list of numbers');
    expect(el.querySelector('.pc__meta')?.textContent).toContain('2 of 4 tests passed last time');
    expect(el.querySelector('.pc__then')?.textContent).toContain('Greet a typed user');
    expect(el.querySelector('.pc__total')?.textContent?.replace(/\s+/g, ' ')).toContain('1 of 5 exercises passed');
    expect(el.querySelectorAll('.pc__langs li').length).toBe(2);
    const days = el.querySelectorAll('.pc__days li');
    expect(days.length).toBe(7);
    expect(days[6].classList).toContain('is-today');
    expect(days[6].classList).toContain('is-on');
    expect(days[6].getAttribute('aria-label')).toContain('Today');
    expect(days[6].getAttribute('aria-label')).toContain('3 test runs, 1 passed');
    expect(el.querySelector('.pc__weeknote')?.textContent).toContain('1 of the last 7 days');
  });

  it('stays hidden when there are no exercises', () => {
    const el = render({
      totals: { available: 0, passed: 0, inProgress: 0 }, byRuntime: [], continue: null, suggested: null, week: week(false), activeDays: 0,
    });
    expect(el.querySelector('.pc')).toBeNull();
  });
});
