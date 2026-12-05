import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse, Course, CourseCategory, Enrollment, EnrollResult, EnrollmentFormat, LearnData, PricingType,
  ProgressResult, UpcomingCohort,
} from '../models';

export interface CourseQuery {
  format?: 'self-paced' | 'live' | '';
  pricing?: PricingType | '';
  category?: string;
  level?: string;
  q?: string;
  featured?: boolean;
  sort?: 'popular' | 'newest' | 'price-asc' | 'price-desc' | 'title' | '';
}

@Injectable({ providedIn: 'root' })
export class CourseService {
  private readonly base = `${environment.apiUrl}/courses`;
  constructor(private http: HttpClient) {}

  /**
   * Short-lived cache for public catalog reads. The header, home page and
   * learning hub all request the same data on first load; sharing one response
   * avoids duplicate network calls. Errors are not cached.
   */
  private static readonly TTL_MS = 60_000;
  private cache = new Map<string, { at: number; obs: Observable<unknown> }>();
  private cached<T>(key: string, factory: () => Observable<T>): Observable<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CourseService.TTL_MS) return hit.obs as Observable<T>;
    const obs = factory().pipe(
      tap({ error: () => this.cache.delete(key) }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.cache.set(key, { at: Date.now(), obs });
    return obs;
  }
  /** Drop cached catalog data (e.g. after an enrollment changes seat counts). */
  invalidateCatalog(): void { this.cache.clear(); }

  // ── Public ────────────────────────────────────────────────────────────────
  list(query: CourseQuery = {}): Observable<ApiResponse<Course[]>> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '' && v !== false) params = params.set(k, String(v));
    }
    return this.cached(`list?${params.toString()}`, () => this.http.get<ApiResponse<Course[]>>(this.base, { params }));
  }
  categories(): Observable<ApiResponse<CourseCategory[]>> {
    return this.cached('categories', () => this.http.get<ApiResponse<CourseCategory[]>>(`${this.base}/categories`));
  }
  upcomingCohorts(limit = 6): Observable<ApiResponse<UpcomingCohort[]>> {
    return this.cached(`cohorts?${limit}`, () =>
      this.http.get<ApiResponse<UpcomingCohort[]>>(`${this.base}/cohorts/upcoming`, { params: { limit } }));
  }
  getBySlug(slug: string): Observable<ApiResponse<Course>> {
    return this.http.get<ApiResponse<Course>>(`${this.base}/${encodeURIComponent(slug)}`);
  }

  // ── Learner ───────────────────────────────────────────────────────────────
  enroll(courseId: string, format: EnrollmentFormat, cohortId?: string | null): Observable<ApiResponse<EnrollResult>> {
    return this.http.post<ApiResponse<EnrollResult>>(`${this.base}/${courseId}/enroll`, { format, cohortId: cohortId ?? undefined })
      .pipe(tap(() => this.invalidateCatalog()));
  }
  myEnrollments(): Observable<ApiResponse<Enrollment[]>> {
    return this.http.get<ApiResponse<Enrollment[]>>(`${this.base}/me/enrollments`);
  }
  myEnrollment(id: string): Observable<ApiResponse<{ enrollment: Enrollment; course: Partial<Course> }>> {
    return this.http.get<ApiResponse<{ enrollment: Enrollment; course: Partial<Course> }>>(`${this.base}/me/enrollments/${id}`);
  }
  verifySession(sessionId: string): Observable<ApiResponse<{ enrollment: Enrollment; course: Partial<Course> }>> {
    return this.http.get<ApiResponse<{ enrollment: Enrollment; course: Partial<Course> }>>(`${this.base}/me/verify/${encodeURIComponent(sessionId)}`);
  }

  learn(slug: string): Observable<ApiResponse<LearnData>> {
    return this.http.get<ApiResponse<LearnData>>(`${this.base}/${encodeURIComponent(slug)}/learn`);
  }
  saveProgress(slug: string, lessonId: string, completed?: boolean): Observable<ApiResponse<ProgressResult>> {
    return this.http.put<ApiResponse<ProgressResult>>(`${this.base}/${encodeURIComponent(slug)}/progress`, { lessonId, completed });
  }

  // ── Admin ─────────────────────────────────────────────────────────────────
  adminList(): Observable<ApiResponse<Course[]>> {
    return this.http.get<ApiResponse<Course[]>>(`${this.base}/admin`);
  }
  adminGet(id: string): Observable<ApiResponse<Course>> {
    return this.http.get<ApiResponse<Course>>(`${this.base}/admin/${id}`);
  }
  adminCreate(body: Partial<Course>): Observable<ApiResponse<Course>> {
    return this.http.post<ApiResponse<Course>>(`${this.base}/admin`, body).pipe(tap(() => this.invalidateCatalog()));
  }
  adminUpdate(id: string, body: Partial<Course>): Observable<ApiResponse<Course>> {
    return this.http.put<ApiResponse<Course>>(`${this.base}/admin/${id}`, body).pipe(tap(() => this.invalidateCatalog()));
  }
  adminDelete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/admin/${id}`).pipe(tap(() => this.invalidateCatalog()));
  }
  adminEnrollments(filter: { courseId?: string; status?: string; format?: string } = {}): Observable<ApiResponse<Enrollment[]>> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filter)) if (v) params = params.set(k, v);
    return this.http.get<ApiResponse<Enrollment[]>>(`${this.base}/admin/enrollments`, { params });
  }
  adminSetEnrollmentStatus(id: string, status: string): Observable<ApiResponse<Enrollment>> {
    return this.http.patch<ApiResponse<Enrollment>>(`${this.base}/admin/enrollments/${id}`, { status });
  }
}

/** Display helpers shared by course UI. */
export function effectivePrice(fmt: { price: number; salePrice: number | null }): number {
  return fmt.salePrice != null && fmt.salePrice >= 0 && fmt.salePrice < fmt.price ? fmt.salePrice : fmt.price;
}

export function startingPrice(c: Course): number | null {
  const prices: number[] = [];
  if (c.selfPaced?.enabled) prices.push(effectivePrice(c.selfPaced));
  if (c.live?.enabled) prices.push(effectivePrice(c.live));
  return prices.length ? Math.min(...prices) : null;
}

/** One purchasable offering of a course (a course has one per enabled format). */
export interface CourseOffering { format: EnrollmentFormat; price: number; listPrice: number; pricing: PricingType; }

export function offerings(c: Course): CourseOffering[] {
  const out: CourseOffering[] = [];
  if (c.selfPaced?.enabled) { const p = effectivePrice(c.selfPaced); out.push({ format: 'SELF_PACED', price: p, listPrice: c.selfPaced.price, pricing: p <= 0 ? 'free' : 'paid' }); }
  if (c.live?.enabled)      { const p = effectivePrice(c.live);      out.push({ format: 'LIVE',       price: p, listPrice: c.live.price,      pricing: p <= 0 ? 'free' : 'paid' }); }
  return out;
}

/**
 * Shared catalog matching used by Home and the learning hub. Free/Paid and
 * format are independent; both must hold for the same offering.
 */
export function matchesOffering(c: Course, format: '' | 'live' | 'self-paced', pricing: '' | PricingType): boolean {
  const want: EnrollmentFormat | null = format === 'live' ? 'LIVE' : format === 'self-paced' ? 'SELF_PACED' : null;
  return offerings(c).some(o => (!want || o.format === want) && (!pricing || o.pricing === pricing));
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export function formatUsd(n: number): string { return usd.format(n); }
