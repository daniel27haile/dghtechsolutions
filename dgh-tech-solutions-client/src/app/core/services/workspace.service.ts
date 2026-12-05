import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, UserTask, JobApplication, InterviewRound, FollowUp, User, WorkspaceInsights, InsightPeriod } from '../models';

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly tasksBase      = `${environment.apiUrl}/tasks`;
  private readonly appsBase       = `${environment.apiUrl}/job-applications`;
  private readonly usersBase      = `${environment.apiUrl}/users`;
  private readonly workspaceBase  = `${environment.apiUrl}/workspace`;

  constructor(private http: HttpClient) {}

  // ── Tasks ─────────────────────────────────────────────────────────────────

  getTasks(): Observable<ApiResponse<UserTask[]>> {
    return this.http.get<ApiResponse<UserTask[]>>(this.tasksBase);
  }

  createTask(data: Partial<UserTask>): Observable<ApiResponse<UserTask>> {
    return this.http.post<ApiResponse<UserTask>>(this.tasksBase, data);
  }

  updateTask(id: string, data: Partial<UserTask>): Observable<ApiResponse<UserTask>> {
    return this.http.patch<ApiResponse<UserTask>>(`${this.tasksBase}/${id}`, data);
  }

  deleteTask(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`${this.tasksBase}/${id}`);
  }

  // ── Job Applications ──────────────────────────────────────────────────────

  getApplications(): Observable<ApiResponse<JobApplication[]>> {
    return this.http.get<ApiResponse<JobApplication[]>>(this.appsBase);
  }

  createApplication(data: Partial<JobApplication>): Observable<ApiResponse<JobApplication>> {
    return this.http.post<ApiResponse<JobApplication>>(this.appsBase, data);
  }

  getApplication(id: string): Observable<ApiResponse<JobApplication>> {
    return this.http.get<ApiResponse<JobApplication>>(`${this.appsBase}/${id}`);
  }

  updateApplication(id: string, data: Partial<JobApplication>): Observable<ApiResponse<JobApplication>> {
    return this.http.patch<ApiResponse<JobApplication>>(`${this.appsBase}/${id}`, data);
  }

  deleteApplication(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`${this.appsBase}/${id}`);
  }

  addInterviewRound(appId: string, data: Partial<InterviewRound>): Observable<ApiResponse<JobApplication>> {
    return this.http.post<ApiResponse<JobApplication>>(`${this.appsBase}/${appId}/interview-rounds`, data);
  }

  updateInterviewRound(appId: string, rid: string, data: Partial<InterviewRound>): Observable<ApiResponse<JobApplication>> {
    return this.http.patch<ApiResponse<JobApplication>>(`${this.appsBase}/${appId}/interview-rounds/${rid}`, data);
  }

  deleteInterviewRound(appId: string, rid: string): Observable<ApiResponse<JobApplication>> {
    return this.http.delete<ApiResponse<JobApplication>>(`${this.appsBase}/${appId}/interview-rounds/${rid}`);
  }

  addFollowUp(appId: string, data: Partial<FollowUp>): Observable<ApiResponse<JobApplication>> {
    return this.http.post<ApiResponse<JobApplication>>(`${this.appsBase}/${appId}/follow-ups`, data);
  }

  updateFollowUp(appId: string, fid: string, data: Partial<FollowUp>): Observable<ApiResponse<JobApplication>> {
    return this.http.patch<ApiResponse<JobApplication>>(`${this.appsBase}/${appId}/follow-ups/${fid}`, data);
  }

  deleteFollowUp(appId: string, fid: string): Observable<ApiResponse<JobApplication>> {
    return this.http.delete<ApiResponse<JobApplication>>(`${this.appsBase}/${appId}/follow-ups/${fid}`);
  }

  // ── Profile ───────────────────────────────────────────────────────────────

  updateProfile(name: string): Observable<ApiResponse<User>> {
    return this.http.patch<ApiResponse<User>>(`${this.usersBase}/profile`, { name });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(`${this.usersBase}/change-password`, { currentPassword, newPassword });
  }

  // ── Insights ──────────────────────────────────────────────────────────────

  getInsights(period: InsightPeriod): Observable<ApiResponse<WorkspaceInsights>> {
    return this.http.get<ApiResponse<WorkspaceInsights>>(`${this.workspaceBase}/insights`, {
      params: { period },
    });
  }
}
