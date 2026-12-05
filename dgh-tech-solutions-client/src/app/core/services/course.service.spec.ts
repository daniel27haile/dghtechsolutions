import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Course } from '../models';
import { CourseService, effectivePrice, matchesOffering, offerings, startingPrice } from './course.service';

function course(sp: { enabled: boolean; price: number; salePrice?: number | null }, live: { enabled: boolean; price: number; salePrice?: number | null }): Course {
  return {
    _id: 'c1', title: 'T', slug: 't',
    selfPaced: { enabled: sp.enabled, price: sp.price, salePrice: sp.salePrice ?? null, durationHours: 0, lessonCount: 0, accessDays: 0, includes: [] },
    live: { enabled: live.enabled, price: live.price, salePrice: live.salePrice ?? null, durationWeeks: 0, sessionsPerWeek: 0, sessionLength: '', includes: [], cohorts: [] },
  } as unknown as Course;
}

describe('course pricing helpers', () => {
  it('uses the sale price only when it is lower than the list price', () => {
    expect(effectivePrice({ price: 100, salePrice: 80 })).toBe(80);
    expect(effectivePrice({ price: 100, salePrice: 120 })).toBe(100);
    expect(effectivePrice({ price: 100, salePrice: null })).toBe(100);
  });

  it('lists one offering per enabled format with its pricing type', () => {
    const c = course({ enabled: true, price: 0 }, { enabled: true, price: 299 });
    expect(offerings(c).map(o => `${o.format}:${o.pricing}`)).toEqual(['SELF_PACED:free', 'LIVE:paid']);
    expect(startingPrice(c)).toBe(0);
  });

  it('treats format and price as independent filters on the same offering', () => {
    const freeSelfPaidLive = course({ enabled: true, price: 0 }, { enabled: true, price: 299 });
    expect(matchesOffering(freeSelfPaidLive, '', 'free')).toBeTrue();
    expect(matchesOffering(freeSelfPaidLive, 'live', 'free')).toBeFalse();
    expect(matchesOffering(freeSelfPaidLive, 'live', 'paid')).toBeTrue();
    expect(matchesOffering(freeSelfPaidLive, 'self-paced', 'paid')).toBeFalse();
  });

  it('never matches a format the course does not offer', () => {
    const liveOnly = course({ enabled: false, price: 0 }, { enabled: true, price: 0 });
    expect(matchesOffering(liveOnly, 'self-paced', '')).toBeFalse();
    expect(matchesOffering(liveOnly, 'live', 'free')).toBeTrue();
  });
});

describe('CourseService catalog cache', () => {
  let svc: CourseService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(CourseService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('shares one HTTP request between concurrent subscribers', () => {
    let a = 0, b = 0;
    svc.categories().subscribe(() => a++);
    svc.categories().subscribe(() => b++);
    http.expectOne(r => r.url.endsWith('/courses/categories')).flush({ success: true, data: [] });
    expect([a, b]).toEqual([1, 1]);
  });

  it('refetches after the catalog is invalidated (e.g. after enrolling)', () => {
    svc.list().subscribe();
    http.expectOne(r => r.url.endsWith('/courses')).flush({ success: true, data: [] });
    svc.invalidateCatalog();
    svc.list().subscribe();
    http.expectOne(r => r.url.endsWith('/courses')).flush({ success: true, data: [] });
  });

  it('does not cache failed responses', () => {
    svc.upcomingCohorts(4).subscribe({ error: () => {} });
    http.expectOne(r => r.url.includes('/cohorts/upcoming')).flush('boom', { status: 500, statusText: 'Server Error' });
    svc.upcomingCohorts(4).subscribe();
    http.expectOne(r => r.url.includes('/cohorts/upcoming')).flush({ success: true, data: [] });
  });
});
