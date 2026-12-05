import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, StudyTrack } from '../models';

@Injectable({ providedIn: 'root' })
export class StudyTrackService {
  private base = `${environment.apiUrl}/study-tracks`;

  constructor(private http: HttpClient) {}

  // ─── Tracks ────────────────────────────────────────────────────────────────
  list(): Observable<ApiResponse<StudyTrack[]>> {
    return this.http.get<ApiResponse<StudyTrack[]>>(this.base);
  }

  create(payload: { name: string; description?: string }): Observable<ApiResponse<StudyTrack>> {
    return this.http.post<ApiResponse<StudyTrack>>(this.base, payload);
  }

  update(id: string, payload: { name?: string; description?: string; isActive?: boolean }): Observable<ApiResponse<StudyTrack>> {
    return this.http.patch<ApiResponse<StudyTrack>>(`${this.base}/${id}`, payload);
  }

  delete(id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.base}/${id}`);
  }

  // ─── Topics ────────────────────────────────────────────────────────────────
  addTopic(trackId: string, payload: { title: string; description?: string }): Observable<ApiResponse<StudyTrack>> {
    return this.http.post<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics`, payload);
  }

  updateTopic(trackId: string, topicId: string, payload: { title?: string; description?: string }): Observable<ApiResponse<StudyTrack>> {
    return this.http.patch<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}`, payload);
  }

  deleteTopic(trackId: string, topicId: string): Observable<ApiResponse<StudyTrack>> {
    return this.http.delete<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}`);
  }

  // ─── Tasks ─────────────────────────────────────────────────────────────────
  addTask(trackId: string, topicId: string, payload: {
    title: string; details?: string; dueDate?: string;
    priority?: string; estimateHours?: number;
  }): Observable<ApiResponse<StudyTrack>> {
    return this.http.post<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}/tasks`, payload);
  }

  updateTask(trackId: string, topicId: string, taskId: string, payload: {
    title?: string; details?: string; dueDate?: string;
    priority?: string; estimateHours?: number; completed?: boolean;
  }): Observable<ApiResponse<StudyTrack>> {
    return this.http.patch<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}/tasks/${taskId}`, payload);
  }

  deleteTask(trackId: string, topicId: string, taskId: string): Observable<ApiResponse<StudyTrack>> {
    return this.http.delete<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}/tasks/${taskId}`);
  }

  // ─── Subtasks ──────────────────────────────────────────────────────────────
  addSubtask(trackId: string, topicId: string, taskId: string, payload: {
    title: string; estimateHours?: number;
  }): Observable<ApiResponse<StudyTrack>> {
    return this.http.post<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}/tasks/${taskId}/subtasks`, payload);
  }

  updateSubtask(trackId: string, topicId: string, taskId: string, subId: string, payload: {
    title?: string; completed?: boolean; estimateHours?: number;
  }): Observable<ApiResponse<StudyTrack>> {
    return this.http.patch<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}/tasks/${taskId}/subtasks/${subId}`, payload);
  }

  deleteSubtask(trackId: string, topicId: string, taskId: string, subId: string): Observable<ApiResponse<StudyTrack>> {
    return this.http.delete<ApiResponse<StudyTrack>>(`${this.base}/${trackId}/topics/${topicId}/tasks/${taskId}/subtasks/${subId}`);
  }
}
