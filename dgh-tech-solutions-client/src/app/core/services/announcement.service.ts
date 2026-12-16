import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Announcement, AnnouncementsOverview, ApiResponse } from '../models';

/** Admin: announcement emails to learners who opted in. */
@Injectable({ providedIn: 'root' })
export class AnnouncementService {
  private http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/announcements`;

  overview(): Observable<ApiResponse<AnnouncementsOverview>> {
    return this.http.get<ApiResponse<AnnouncementsOverview>>(this.base);
  }

  sendTest(subject: string, body: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(`${this.base}/test`, { subject, body });
  }

  /** expectedRecipients: the subscriber count the admin confirmed; the API refuses if it has changed. */
  send(subject: string, body: string, expectedRecipients: number): Observable<ApiResponse<Announcement>> {
    return this.http.post<ApiResponse<Announcement>>(this.base, { subject, body, expectedRecipients });
  }

  resume(id: string): Observable<ApiResponse<Announcement>> {
    return this.http.post<ApiResponse<Announcement>>(`${this.base}/${id}/resume`, {});
  }
}
