import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, QrCode, QrAnalytics } from '../models';

@Injectable({ providedIn: 'root' })
export class QrCodeService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/qr-codes`;

  list(): Observable<ApiResponse<QrCode[]>> {
    return this.http.get<ApiResponse<QrCode[]>>(this.base);
  }

  get(id: string): Observable<ApiResponse<QrCode>> {
    return this.http.get<ApiResponse<QrCode>>(`${this.base}/${id}`);
  }

  create(payload: Partial<QrCode>): Observable<ApiResponse<QrCode>> {
    return this.http.post<ApiResponse<QrCode>>(this.base, payload);
  }

  update(id: string, payload: Partial<QrCode>): Observable<ApiResponse<QrCode>> {
    return this.http.put<ApiResponse<QrCode>>(`${this.base}/${id}`, payload);
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/${id}`);
  }

  getAnalytics(id: string): Observable<ApiResponse<QrAnalytics>> {
    return this.http.get<ApiResponse<QrAnalytics>>(`${this.base}/${id}/analytics`);
  }
}
