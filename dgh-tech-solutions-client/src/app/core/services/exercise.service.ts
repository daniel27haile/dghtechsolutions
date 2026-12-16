import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models';
import {
  AdminExercise, AdminExerciseFolder, AdminExerciseRow, AdminFolderRow, ExerciseDetail, ExerciseFile, ExerciseFolderDetail,
  ExerciseFolderSummary, ExerciseLevel, ExerciseProgress, ExerciseRuntime, ExerciseSearchHit, ExerciseSummary, PracticeSummary,
  UnlockResult, EarlyQuestions,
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

  /** Published folders (Easy → Medium → Advanced paths) with the learner's progress. */
  folders(): Observable<ApiResponse<ExerciseFolderSummary[]>> {
    return this.http.get<ApiResponse<ExerciseFolderSummary[]>>(`${this.base}/folders`);
  }

  folder(slug: string): Observable<ApiResponse<ExerciseFolderDetail>> {
    return this.http.get<ApiResponse<ExerciseFolderDetail>>(`${this.base}/folders/${encodeURIComponent(slug)}`);
  }

  /** Search every path by title, summary or tag; locked questions are included. */
  search(q: string, folderId?: string): Observable<ApiResponse<ExerciseSearchHit[]>> {
    let params = new HttpParams().set('q', q);
    if (folderId) params = params.set('folder', folderId);
    return this.http.get<ApiResponse<ExerciseSearchHit[]>>(`${this.base}/search`, { params });
  }

  /** Open one locked question ahead of its turn (409 UNLOCK_LIMIT when the path's early unlocks are used up). */
  unlock(slug: string): Observable<ApiResponse<UnlockResult>> {
    return this.http.post<ApiResponse<UnlockResult>>(`${this.base}/${encodeURIComponent(slug)}/unlock`, {});
  }

  /** `share`: the token from a share link, which opens the question even when it is locked. */
  get(slug: string, share?: string | null): Observable<ApiResponse<ExerciseDetail>> {
    return this.http.get<ApiResponse<ExerciseDetail>>(`${this.base}/${encodeURIComponent(slug)}`, share ? { params: { share } } : {});
  }

  /** Save the learner's code and/or the result of a test run ("Check"). */
  saveProgress(slug: string, body: { files?: ExerciseFile[]; result?: { passed: number; total: number }; share?: string }): Observable<ApiResponse<ExerciseProgress>> {
    // A check result is logged against the learner's own calendar day (for "this week" activity).
    const payload = body.result ? { ...body, day: localDay() } : body;
    return this.http.put<ApiResponse<ExerciseProgress>>(`${this.base}/${encodeURIComponent(slug)}/progress`, payload);
  }

  /** The signed-in learner's practice overview (progress, continue, suggestion, last 7 days). */
  mySummary(): Observable<ApiResponse<PracticeSummary>> {
    return this.http.get<ApiResponse<PracticeSummary>>(`${this.base}/me/summary`, { params: { today: localDay() } });
  }

  /** The signed-in learner's questions opened early: still to practise, and those that locked again. */
  myEarly(): Observable<ApiResponse<EarlyQuestions>> {
    return this.http.get<ApiResponse<EarlyQuestions>>(`${this.base}/me/early`);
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

  adminFolders(): Observable<ApiResponse<AdminFolderRow[]>> {
    return this.http.get<ApiResponse<AdminFolderRow[]>>(`${this.base}/admin/folders`);
  }
  adminFolder(id: string): Observable<ApiResponse<AdminExerciseFolder>> {
    return this.http.get<ApiResponse<AdminExerciseFolder>>(`${this.base}/admin/folders/${encodeURIComponent(id)}`);
  }
  adminCreateFolder(body: Partial<AdminExerciseFolder>): Observable<ApiResponse<AdminExerciseFolder>> {
    return this.http.post<ApiResponse<AdminExerciseFolder>>(`${this.base}/admin/folders`, body);
  }
  adminUpdateFolder(id: string, body: Partial<AdminExerciseFolder>): Observable<ApiResponse<AdminExerciseFolder>> {
    return this.http.put<ApiResponse<AdminExerciseFolder>>(`${this.base}/admin/folders/${encodeURIComponent(id)}`, body);
  }
  adminDeleteFolder(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/admin/folders/${encodeURIComponent(id)}`);
  }
  /** Saves the order of one level's questions (every question of that level, in order). */
  adminReorderFolder(id: string, level: ExerciseLevel, ids: string[]): Observable<ApiResponse<null>> {
    return this.http.put<ApiResponse<null>>(`${this.base}/admin/folders/${encodeURIComponent(id)}/order`, { level, ids });
  }
}
