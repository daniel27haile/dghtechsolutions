import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User, UserAuthResponse, ApiResponse } from '../models';

@Injectable({ providedIn: 'root' })
export class UserAuthService {
  private readonly base = `${environment.apiUrl}/users`;

  currentUser = signal<User | null>(this.loadUser());
  isLoggedIn  = computed(() => !!this.currentUser());

  constructor(private http: HttpClient, private router: Router) {}

  register(name: string, email: string, password: string, announcements = false): Observable<UserAuthResponse> {
    return this.http.post<UserAuthResponse>(`${this.base}/register`, { name, email, password, announcements }).pipe(
      tap((res) => this.persist(res))
    );
  }

  login(email: string, password: string): Observable<UserAuthResponse> {
    return this.http.post<UserAuthResponse>(`${this.base}/login`, { email, password }).pipe(
      tap((res) => this.persist(res))
    );
  }

  getMe(): Observable<ApiResponse<User>> {
    return this.http.get<ApiResponse<User>>(`${this.base}/me`);
  }

  /** Re-reads the account from the API so settings changed on another device show up here. */
  refresh(): void {
    if (!this.isLoggedIn()) return;
    this.getMe().subscribe({ next: (res) => { if (res.data) this.storeUser(res.data); }, error: () => {} });
  }

  /** Turns announcement emails on or off (also records that the learner has answered the prompt). */
  setAnnouncements(on: boolean): Observable<ApiResponse<User>> {
    return this.http.patch<ApiResponse<User>>(`${this.base}/preferences`, { announcements: on }).pipe(
      tap((res) => { if (res.data) this.storeUser(res.data); })
    );
  }

  /** The signed link from an announcement email; works without signing in. */
  unsubscribe(u: string, t: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(`${this.base}/unsubscribe`, { u, t });
  }

  logout(): void {
    localStorage.removeItem('dgh_user_token');
    localStorage.removeItem('dgh_user');
    this.currentUser.set(null);
    this.router.navigate([''], { replaceUrl: true });
  }

  private persist(res: UserAuthResponse): void {
    localStorage.setItem('dgh_user_token', res.token);
    localStorage.setItem('dgh_user', JSON.stringify(res.data));
    this.currentUser.set(res.data);
  }

  private storeUser(user: User): void {
    localStorage.setItem('dgh_user', JSON.stringify(user));
    this.currentUser.set(user);
  }

  private loadUser(): User | null {
    try {
      const raw = localStorage.getItem('dgh_user');
      return raw ? (JSON.parse(raw) as User) : null;
    } catch { return null; }
  }
}
