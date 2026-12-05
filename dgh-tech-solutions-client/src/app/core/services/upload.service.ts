import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models';

/** `url` is what a record should store: a public image URL, or the private key of a PDF. */
export interface UploadResult { key: string; url: string }

@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly base = `${environment.apiUrl}/upload`;

  constructor(private http: HttpClient) {}

  uploadThumbnail(file: File): Observable<ApiResponse<UploadResult>> {
    const fd = new FormData();
    fd.append('thumbnail', file);
    return this.http.post<ApiResponse<UploadResult>>(`${this.base}/thumbnail`, fd);
  }

  uploadPdf(file: File): Observable<ApiResponse<UploadResult>> {
    const fd = new FormData();
    fd.append('pdf', file);
    return this.http.post<ApiResponse<UploadResult>>(`${this.base}/pdf`, fd);
  }

  /** Whether file storage (S3) is configured on the server. */
  status(): Observable<ApiResponse<{ enabled: boolean; maxPdfMB: number; maxImageMB: number }>> {
    return this.http.get<ApiResponse<{ enabled: boolean; maxPdfMB: number; maxImageMB: number }>>(`${this.base}/status`);
  }

  /** Get a short-lived presigned URL for a private S3 key */
  getPresignedUrl(key: string): Observable<ApiResponse<{ url: string }>> {
    return this.http.get<ApiResponse<{ url: string }>>(`${this.base}/presign`, {
      params: { key },
    });
  }
}
