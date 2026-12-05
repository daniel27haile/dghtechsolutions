import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models';
import { ExerciseFile, ExerciseRuntime, Playground } from '../models/exercise';

/** The signed-in learner's own code playgrounds. */
@Injectable({ providedIn: 'root' })
export class PlaygroundService {
  private readonly base = `${environment.apiUrl}/playgrounds`;
  constructor(private http: HttpClient) {}

  list(): Observable<ApiResponse<Playground[]>> {
    return this.http.get<ApiResponse<Playground[]>>(this.base);
  }
  get(id: string): Observable<ApiResponse<Playground>> {
    return this.http.get<ApiResponse<Playground>>(`${this.base}/${encodeURIComponent(id)}`);
  }
  create(body: { title: string; runtime: ExerciseRuntime; files: ExerciseFile[]; notes: string }): Observable<ApiResponse<Playground>> {
    return this.http.post<ApiResponse<Playground>>(this.base, body);
  }
  update(id: string, body: { title?: string; files?: ExerciseFile[]; notes?: string }): Observable<ApiResponse<Playground>> {
    return this.http.put<ApiResponse<Playground>>(`${this.base}/${encodeURIComponent(id)}`, body);
  }
  remove(id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.base}/${encodeURIComponent(id)}`);
  }
}
