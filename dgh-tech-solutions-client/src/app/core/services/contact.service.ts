import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, ContactMessage } from '../models';
import { InquiryType } from '../data/contact-options';

export type MessageCounts = Record<'all' | 'new' | 'read' | 'replied' | 'archived', number>;
export interface MessagesPage extends ApiResponse<ContactMessage[]> { counts?: MessageCounts }

export interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  message: string;
  inquiryType?: InquiryType;
  details?: {
    service?: string;
    courseId?: string;
    courseFormat?: string;
    budget?: string;
    timeline?: string;
    teamSize?: string;
    supportTopic?: string;
  };
  /** Honeypot — must stay empty. */
  website?: string;
  /** Legacy field, still accepted by the API. */
  serviceInterest?: string;
}

export interface ContactSubmitResponse { success: boolean; message: string; id?: string }
export interface ContactFieldError { path: string; msg: string }

@Injectable({ providedIn: 'root' })
export class ContactService {
  private readonly base = `${environment.apiUrl}/contact`;
  constructor(private http: HttpClient) {}

  submit(form: ContactFormData): Observable<ContactSubmitResponse> {
    return this.http.post<ContactSubmitResponse>(this.base, form);
  }

  /** One page of the admin inbox, optionally filtered by status, plus inbox-wide counts per status. */
  getMessages(page = 1, limit = 20, status: ContactMessage['status'] | '' = ''): Observable<MessagesPage> {
    const params: Record<string, string> = { page: String(page), limit: String(limit) };
    if (status) params['status'] = status;
    return this.http.get<MessagesPage>(`${this.base}/messages`, { params });
  }

  updateStatus(id: string, status: ContactMessage['status']): Observable<ApiResponse<ContactMessage>> {
    return this.http.put<ApiResponse<ContactMessage>>(
      `${this.base}/messages/${id}/status`,
      { status }
    );
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/messages/${id}`);
  }
}
