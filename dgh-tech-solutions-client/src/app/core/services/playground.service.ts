import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models';
import { ExerciseFile, ExerciseRuntime, Playground, PlaygroundQuestion } from '../models/exercise';

export type QuestionInput = Partial<Pick<PlaygroundQuestion, 'title' | 'notes' | 'files' | 'done'>>;

/** The signed-in learner's own code playgrounds and the questions inside them. */
@Injectable({ providedIn: 'root' })
export class PlaygroundService {
  private readonly base = `${environment.apiUrl}/playgrounds`;
  constructor(private http: HttpClient) {}

  private url(id: string, rest = ''): string { return `${this.base}/${encodeURIComponent(id)}${rest}`; }

  list(): Observable<ApiResponse<Playground[]>> {
    return this.http.get<ApiResponse<Playground[]>>(this.base);
  }
  get(id: string): Observable<ApiResponse<Playground>> {
    return this.http.get<ApiResponse<Playground>>(this.url(id));
  }
  create(body: { title: string; runtime: ExerciseRuntime; questions: { title: string; notes: string; files: ExerciseFile[] }[] }): Observable<ApiResponse<Playground>> {
    return this.http.post<ApiResponse<Playground>>(this.base, body);
  }
  rename(id: string, title: string): Observable<ApiResponse<Playground>> {
    return this.http.put<ApiResponse<Playground>>(this.url(id), { title });
  }
  duplicate(id: string): Observable<ApiResponse<Playground>> {
    return this.http.post<ApiResponse<Playground>>(this.url(id, '/duplicate'), {});
  }
  remove(id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(this.url(id));
  }

  addQuestion(id: string, body: QuestionInput): Observable<ApiResponse<PlaygroundQuestion>> {
    return this.http.post<ApiResponse<PlaygroundQuestion>>(this.url(id, '/questions'), body);
  }
  updateQuestion(id: string, qid: string, body: QuestionInput): Observable<ApiResponse<Pick<PlaygroundQuestion, '_id' | 'title' | 'done'>>> {
    return this.http.put<ApiResponse<Pick<PlaygroundQuestion, '_id' | 'title' | 'done'>>>(this.url(id, `/questions/${encodeURIComponent(qid)}`), body);
  }
  deleteQuestion(id: string, qid: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(this.url(id, `/questions/${encodeURIComponent(qid)}`));
  }
  reorderQuestions(id: string, ids: string[]): Observable<ApiResponse<string[]>> {
    return this.http.put<ApiResponse<string[]>>(this.url(id, '/questions-order'), { ids });
  }
}
