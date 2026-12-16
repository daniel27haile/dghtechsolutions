import { Component, OnInit, DestroyRef, computed, signal, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of, timer, merge, EMPTY, Subject } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AnalyticsService } from '../../../core/services/analytics.service';
import { AuthService } from '../../../core/services/auth.service';
import { CourseService } from '../../../core/services/course.service';
import { ContactService, MessageCounts, MessagesPage } from '../../../core/services/contact.service';
import { AnalyticsSummary, ContactMessage, Course } from '../../../core/models';
import { StatCardComponent } from './components/stat-card.component';
import { RecentMessagesComponent } from './components/recent-messages.component';
import { TopPagesComponent } from './components/top-pages.component';
import { RecentVisitsComponent } from './components/recent-visits.component';
import { UserGrowthComponent } from './components/user-growth.component';

import { IconComponent } from '../../../shared/components/icon/icon.component';
const REFRESH_INTERVAL_MS = 30_000;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [IconComponent, RouterLink, DatePipe, StatCardComponent, RecentMessagesComponent, TopPagesComponent, RecentVisitsComponent, UserGrowthComponent],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  analytics    = signal<AnalyticsSummary | null>(null);
  courses      = signal<Course[]>([]);
  messages     = signal<ContactMessage[]>([]);
  /** Inbox-wide totals from the API (the message list itself is only the latest page). */
  messageCounts = signal<MessageCounts | null>(null);
  /** Bumped on every successful refresh so child panels with their own data reload too. */
  refreshTick  = signal(0);
  loading      = signal(true);
  error        = signal(false);
  refreshing   = signal(false);
  refreshError = signal('');
  lastUpdated  = signal<Date | null>(null);

  recentMessages = computed(() => this.messages().slice(0, 6));
  newMsgCount    = computed(() => this.messageCounts()?.new ?? 0);
  totalMsgCount  = computed(() => this.messageCounts()?.all ?? 0);
  publishedCourses = computed(() => this.courses().filter((c) => c.isPublished).length);

  private destroyRef    = inject(DestroyRef);
  private manualRefresh$ = new Subject<void>();
  private isFirstLoad   = true;

  constructor(
    private analyticsSvc: AnalyticsService,
    private authSvc:      AuthService,
    private courseSvc:    CourseService,
    private contactSvc:   ContactService,
    private router:       Router,
  ) {}

  getDeviceWidth(count: number): number {
    const devices = this.analytics()?.devices ?? [];
    const max = Math.max(...devices.map((d) => d.count), 1);
    return Math.round((count / max) * 100);
  }

  manualRefresh(): void {
    this.manualRefresh$.next();
  }

  ngOnInit(): void {
    if (this.authSvc.currentAdmin()?.role === 'publisher') {
      this.router.navigate(['/admin/publisher-dashboard'], { replaceUrl: true });
      return;
    }

    merge(timer(0, REFRESH_INTERVAL_MS), this.manualRefresh$).pipe(
      switchMap(() => {
        this.refreshError.set('');
        if (this.isFirstLoad) {
          this.loading.set(true);
        } else {
          this.refreshing.set(true);
        }

        return forkJoin({
          analytics: this.analyticsSvc.getSummary().pipe(
            catchError(() => of({ data: null } as { data: AnalyticsSummary | null }))
          ),
          courses:  this.courseSvc.adminList().pipe(catchError(() => of({ data: [] as Course[] }))),
          messages: this.contactSvc.getMessages(1, 6).pipe(catchError(() => of<MessagesPage>({ success: false, data: [] }))),
        }).pipe(
          catchError(() => {
            if (this.isFirstLoad) {
              this.error.set(true);
              this.loading.set(false);
            } else {
              this.refreshError.set('Could not refresh — showing last data.');
              this.refreshing.set(false);
            }
            return EMPTY;
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ analytics, courses, messages }) => {
      this.analytics.set(analytics.data ?? null);
      this.courses.set(courses.data ?? []);
      this.messages.set(messages.data ?? []);
      this.messageCounts.set(messages.counts ?? null);
      this.lastUpdated.set(new Date());
      this.refreshTick.update(n => n + 1);
      this.loading.set(false);
      this.refreshing.set(false);
      this.isFirstLoad = false;
    });
  }
}
