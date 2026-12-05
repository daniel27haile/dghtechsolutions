import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models';
import {
  AdminExercise, AdminExerciseRow, ExerciseDetail, ExerciseFile, ExerciseProgress, ExerciseRuntime, ExerciseSummary, PracticeSummary,
} from '../models/exercise';
import { localDay } from '../utils/dates';

@Injectable({ providedIn: 'root' })
export class ExerciseService {
  private readonly base = `${environment.apiUrl}/exercises`;
  constructor(private http: HttpClient) {}

  list(query: { runtime?: ExerciseRuntime | ''; course?: string } = {}): Observable<ApiResponse<ExerciseSummary[]>> {
    let params = new HttpParams();
    if (query.runtime) params = params.set('runtime', query.runtime);
    if (query.course) params = params.set('course', query.course);
    return this.http.get<ApiResponse<ExerciseSummary[]>>(this.base, { params });
  }

  get(slug: string): Observable<ApiResponse<ExerciseDetail>> {
    return this.http.get<ApiResponse<ExerciseDetail>>(`${this.base}/${encodeURIComponent(slug)}`);
  }

  /** Save the learner's code and/or the result of a test run ("Check"). */
  saveProgress(slug: string, body: { files?: ExerciseFile[]; result?: { passed: number; total: number } }): Observable<ApiResponse<ExerciseProgress>> {
    // A check result is logged against the learner's own calendar day (for "this week" activity).
    const payload = body.result ? { ...body, day: localDay() } : body;
    return this.http.put<ApiResponse<ExerciseProgress>>(`${this.base}/${encodeURIComponent(slug)}/progress`, payload);
  }

  /** The signed-in learner's practice overview (progress, continue, suggestion, last 7 days). */
  mySummary(): Observable<ApiResponse<PracticeSummary>> {
    return this.http.get<ApiResponse<PracticeSummary>>(`${this.base}/me/summary`, { params: { today: localDay() } });
  }

  solution(slug: string): Observable<ApiResponse<{ files: ExerciseFile[] }>> {
    return this.http.get<ApiResponse<{ files: ExerciseFile[] }>>(`${this.base}/${encodeURIComponent(slug)}/solution`);
  }

  // ── Admin (admin token; see jwt.interceptor) ──────────────────────────────
  adminList(): Observable<ApiResponse<AdminExerciseRow[]>> {
    return this.http.get<ApiResponse<AdminExerciseRow[]>>(`${this.base}/admin`);
  }
  adminGet(id: string): Observable<ApiResponse<AdminExercise>> {
    return this.http.get<ApiResponse<AdminExercise>>(`${this.base}/admin/${encodeURIComponent(id)}`);
  }
  adminCreate(body: Partial<AdminExercise>): Observable<ApiResponse<AdminExercise>> {
    return this.http.post<ApiResponse<AdminExercise>>(`${this.base}/admin`, body);
  }
  adminUpdate(id: string, body: Partial<AdminExercise>): Observable<ApiResponse<AdminExercise>> {
    return this.http.put<ApiResponse<AdminExercise>>(`${this.base}/admin/${encodeURIComponent(id)}`, body);
  }
  adminDelete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/admin/${encodeURIComponent(id)}`);
  }
}
