import { Component, OnInit, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { combineLatest, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { WorkspaceService } from '../../../../core/services/workspace.service';
import { StudyTrackService } from '../../../../core/services/study-track.service';
import { UserTask, JobApplication, ApplicationStatus, StudyTrack } from '../../../../core/models';
import { calendarDate, formatCalendarDate, formatTimestamp, startOfToday } from '../../../../core/utils/dates';
import { isEndedStage } from '../../../../core/utils/application-stages';

interface DonutSlice { d: string; color: string; label: string; count: number; pct: number; }
interface TaskBar { label: string; done: number; total: number; pct: number; color: string; }

interface UpcomingInterview {
  appId: string;
  company: string;
  jobTitle: string;
  roundIndex: number;
  date: string;
  time?: string;
  type?: string;
  daysUntil: number;
}

import { PracticeCardComponent } from '../../../../shared/components/practice-card/practice-card.component';
import { EarlyQuestionsCardComponent } from '../../../../shared/components/early-questions-card/early-questions-card.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
@Component({
  selector: 'app-workspace-overview',
  standalone: true,
  imports: [IconComponent, RouterLink, PracticeCardComponent, EarlyQuestionsCardComponent],
  template: `
    <div class="overview-page">
      <div class="overview-header">
        <h1 class="overview-title">Overview</h1>
        <p class="overview-subtitle">Your learning and job search at a glance</p>
      </div>

      <app-early-questions-card />
      <app-practice-card />

      @if (loading()) {
        <div class="ov-state">
          <div class="spinner"></div>
          <p>Loading...</p>
        </div>
      } @else if (errorMsg()) {
        <div class="ov-state ov-state--error">
          <p>{{ errorMsg() }}</p>
          <button class="btn-retry" (click)="load()">Try again</button>
        </div>
      } @else {

        <!-- Offer milestone (dismissible) -->
        @if (latestOffer(); as o) {
          <section class="offer-card" aria-labelledby="offer-card-title">
            <svg class="offer-card__icon" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/></svg>
            <div class="offer-card__body">
              <h2 id="offer-card-title">Congratulations on your offer from {{ o.company }}!</h2>
              <p>{{ o.jobTitle }}. Wishing you a great start. Your workspace stays here for whatever comes next.</p>
              <div class="offer-card__links">
                <a routerLink="../applications" [queryParams]="{ app: o._id }">View the offer and next steps</a>
                <a routerLink="/resources">Get ready for day one</a>
              </div>
            </div>
            <button type="button" class="offer-card__close" (click)="dismissOffer(o._id!)" aria-label="Dismiss">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </section>
        }

        <!-- Visual summary row -->
        @if (tasks().length > 0 || applications().length > 0) {
          <div class="summary-row">

            <!-- Application status donut -->
            @if (applications().length > 0) {
              <div class="summary-card">
                <h2 class="summary-card__title">Applications by status</h2>
                <div class="donut-wrap">
                  <svg viewBox="0 0 120 120" class="donut-svg" aria-label="Application status donut chart" role="img">
                    @for (slice of donutSlices(); track slice.label) {
                      <path [attr.d]="slice.d" [attr.fill]="slice.color" />
                    }
                    <!-- Center label -->
                    <text x="60" y="55" class="donut-center-val">{{ applications().length }}</text>
                    <text x="60" y="68" class="donut-center-lbl">Total</text>
                  </svg>
                  <div class="donut-legend">
                    @for (slice of donutSlices(); track slice.label) {
                      <div class="donut-legend-item">
                        <span class="donut-legend-dot" [style.background]="slice.color"></span>
                        <span class="donut-legend-label">{{ slice.label }}</span>
                        <span class="donut-legend-count">{{ slice.count }}</span>
                      </div>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- Task completion summary -->
            @if (tasks().length > 0) {
              <div class="summary-card">
                <h2 class="summary-card__title">Task progress</h2>
                <div class="task-bars">
                  @for (bar of taskBars(); track bar.label) {
                    <div class="task-bar-row">
                      <span class="task-bar-label">{{ bar.label }}</span>
                      <div class="task-bar-track">
                        <div class="task-bar-fill" [style.width.%]="bar.pct" [style.background]="bar.color"></div>
                      </div>
                      <span class="task-bar-stat">{{ bar.done }}/{{ bar.total }}</span>
                    </div>
                  }
                  <div class="task-pct-label">
                    {{ taskCompletionPct() }}% overall completion
                  </div>
                </div>
              </div>
            }

          </div>
        }

        <!-- Active Study Track card -->
        @if (activeTrack()) {
          <section class="st-ov-card">
            <p class="st-ov-section-label">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
              Study Track
            </p>
            <div class="st-ov-card__header">
              <div class="st-ov-card__title-row">
                <span class="st-ov-active-badge">Active</span>
                <h2 class="st-ov-card__title">{{ activeTrack()!.name }}</h2>
              </div>
              <div class="st-ov-card__header-right">
                <span class="st-ov-meta">
                  {{ activeTrackTaskCounts().done }}/{{ activeTrackTaskCounts().total }} tasks done
                </span>
                <a class="ov-card__link" routerLink="../tasks" [queryParams]="{ view: 'study' }">Open <app-icon name="arrow-right" [size]="14" /></a>
              </div>
            </div>

            <!-- Overall progress -->
            <div class="st-ov-progress-row">
              <div class="st-ov-bar-wrap">
                <div class="st-ov-bar-fill" [style.width.%]="activeTrack()!.progressPct"></div>
              </div>
              <span class="st-ov-pct">{{ activeTrack()!.progressPct }}%</span>
            </div>

            <!-- Per-topic breakdown -->
            @if (activeTrack()!.topics.length > 0) {
              <div class="st-ov-topics">
                @for (topic of activeTrack()!.topics.slice(0, 3); track topic._id) {
                  <div class="st-ov-topic">
                    <span class="st-ov-topic__name">{{ topic.title }}</span>
                    <div class="st-ov-topic__bar-wrap">
                      <div class="st-ov-topic__bar-fill" [style.width.%]="topic.progressPct"
                           [style.background]="topic.progressPct === 100 ? '#22c55e' : '#1b5bd9'"></div>
                    </div>
                    <span class="st-ov-topic__pct"
                          [style.color]="topic.progressPct === 100 ? '#16a34a' : '#6b7280'">
                      {{ topic.progressPct }}%
                    </span>
                  </div>
                }
                @if (activeTrack()!.topics.length > 3) {
                  <a class="st-ov-more-btn" routerLink="../tasks" [queryParams]="{ view: 'study' }">
                    +{{ activeTrack()!.topics.length - 3 }} more topic{{ activeTrack()!.topics.length - 3 === 1 ? '' : 's' }} · View all
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                  </a>
                }
              </div>
            }
          </section>
        }

        <!-- Two-column action area -->
        <div class="ov-columns">

          <!-- Left: Action items -->
          <section class="ov-card">
            <div class="ov-card__header">
              <h2 class="ov-card__title">Action items</h2>
              <a class="ov-card__link" routerLink="../tasks">View all</a>
            </div>

            @if (interviewsToLog().length > 0) {
              <div class="action-group">
                <span class="action-group__label action-group__label--log">Log how it went</span>
                @for (iv of interviewsToLog(); track iv.appId + iv.roundIndex) {
                  <a class="action-item action-item--log" routerLink="/workspace/applications" [queryParams]="{ app: iv.appId }">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    <div class="action-item__body">
                      <span class="action-item__title">Interview with {{ iv.company }} · Round {{ iv.roundIndex }}</span>
                      <span class="action-item__meta">Was on {{ formatDate(iv.date) }}. Add difficulty, questions and outcome.</span>
                    </div>
                  </a>
                }
              </div>
            }

            @if (overdueTasks().length === 0 && dueSoonTasks().length === 0 && interviewsToLog().length === 0) {
              <div class="ov-empty">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5" aria-hidden="true"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                <p>No overdue or upcoming tasks — nice work!</p>
              </div>
            } @else {

              @if (overdueTasks().length > 0) {
                <div class="action-group">
                  <span class="action-group__label action-group__label--overdue">Overdue</span>
                  @for (task of overdueTasks(); track task._id) {
                    <div class="action-item action-item--overdue">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                      <div class="action-item__body">
                        <span class="action-item__title">{{ task.title }}</span>
                        <span class="action-item__meta">Due {{ formatDate(task.dueDate!) }}</span>
                      </div>
                    </div>
                  }
                </div>
              }

              @if (dueSoonTasks().length > 0) {
                <div class="action-group">
                  <span class="action-group__label action-group__label--soon">Due soon</span>
                  @for (task of dueSoonTasks(); track task._id) {
                    <div class="action-item action-item--soon">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                      <div class="action-item__body">
                        <span class="action-item__title">{{ task.title }}</span>
                        <span class="action-item__meta">Due {{ formatDate(task.dueDate!) }}</span>
                      </div>
                    </div>
                  }
                </div>
              }
            }
          </section>

          <!-- Right: Upcoming interviews -->
          <section class="ov-card">
            <div class="ov-card__header">
              <h2 class="ov-card__title">Upcoming interviews</h2>
              <a class="ov-card__link" routerLink="../applications">View all</a>
            </div>

            @if (upcomingInterviews().length === 0) {
              <div class="ov-empty">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <p>No interviews in the next 14 days.</p>
                <a routerLink="/workspace/applications" class="ov-empty__link">Add an interview to a job application</a>
              </div>
            } @else {
              <div class="interview-list">
                @for (iv of upcomingInterviews(); track iv.appId + iv.roundIndex) {
                  <a class="interview-item" routerLink="/workspace/applications" [queryParams]="{ app: iv.appId }">
                    <div class="interview-item__dot"
                         [class.interview-item__dot--soon]="iv.daysUntil <= 2"></div>
                    <div class="interview-item__body">
                      <span class="interview-item__company">{{ iv.company }}</span>
                      <span class="interview-item__role">{{ iv.jobTitle }} · Round {{ iv.roundIndex }}@if (iv.type) { · {{ iv.type }} }</span>
                      <div class="interview-item__meta">
                        <span>{{ formatDate(iv.date) }}@if (iv.time) { · {{ iv.time }} }</span>
                        @if (iv.daysUntil === 0) {
                          <span class="day-badge day-badge--today">Today</span>
                        } @else if (iv.daysUntil === 1) {
                          <span class="day-badge day-badge--tomorrow">Tomorrow</span>
                        } @else {
                          <span class="day-badge">In {{ iv.daysUntil }} days</span>
                        }
                      </div>
                    </div>
                  </a>
                }
              </div>
            }
          </section>
        </div>

        <!-- Recent applications -->
        @if (recentApplications().length > 0) {
          <section class="ov-card ov-card--wide">
            <div class="ov-card__header">
              <h2 class="ov-card__title">Recent applications</h2>
              <a class="ov-card__link" routerLink="../applications">View all</a>
            </div>
            <ul class="recent-list">
              @for (app of recentApplications(); track app._id) {
                <li class="recent-item">
                  <div class="recent-item__info">
                    <span class="recent-item__company">{{ app.company }}</span>
                    <span class="recent-item__role">{{ app.jobTitle }}</span>
                  </div>
                  <div class="recent-item__right">
                    <span class="status-badge status-badge--{{ statusClass(app.status) }}">{{ app.status }}</span>
                    <span class="recent-item__date">{{ formatStamp(app.updatedAt!) }}</span>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        @if (tasks().length === 0 && applications().length === 0) {
          <div class="ov-welcome">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            <h2 class="ov-welcome__title">Welcome to your workspace</h2>
            <p class="ov-welcome__sub">Get started by tracking your first task or job application.</p>
            <div class="ov-welcome__actions">
              <a class="btn-primary" routerLink="../tasks">Create a Task</a>
              <a class="btn-outline" routerLink="../applications">Add application</a>
            </div>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .offer-card {
      display: flex; gap: .9rem; align-items: flex-start; margin-bottom: 1.25rem; padding: 1rem 1.1rem;
      background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px;
      h2 { margin: 0; font-size: var(--fs-lg); font-weight: 700; color: #14532d; }
      p { margin: .2rem 0 0; color: #166534; font-size: var(--fs-md); line-height: 1.5; }
    }
    .offer-card__icon { flex-shrink: 0; color: var(--success); margin-top: 2px; }
    .offer-card__body { flex: 1; min-width: 0; }
    .offer-card__links {
      display: flex; flex-wrap: wrap; gap: .35rem 1.1rem; margin-top: .55rem;
      a { font-size: var(--fs-md); font-weight: 600; color: #14532d; text-decoration: underline; text-underline-offset: 3px; }
      a:hover { color: var(--ink); }
    }
    .offer-card__close {
      flex-shrink: 0; display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 6px;
      background: transparent; color: #166534; cursor: pointer;
      &:hover { background: #dcfce7; }
    }
    .overview-page {
      padding: 1.25rem 1.75rem;
    }

    .overview-header { margin-bottom: 1.25rem; }

    .overview-title {
      font-size: var(--fs-3xl);
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 0.2rem;
    }

    .overview-subtitle { color: #6b7280; font-size: var(--fs-base); margin: 0; }

    /* ── State ─────────────────────────────────────────────────────────────── */
    .ov-state {
      text-align: center;
      padding: 2.5rem 1rem;
      color: #6b7280;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      p { margin: 0; }
    }
    .ov-state--error { color: #dc2626; }

    .spinner {
      width: 32px; height: 32px;
      border: 3px solid #e5e7eb;
      border-top-color: #1b5bd9;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .btn-retry {
      padding: 0.5rem 1rem;
      background: transparent;
      border: 1.5px solid #fca5a5;
      border-radius: 8px;
      color: #dc2626;
      cursor: pointer;
      font-size: var(--fs-base);
      &:hover { background: #fef2f2; }
    }

    /* ── Summary row ───────────────────────────────────────────────────────── */
    .summary-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }

    .summary-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.25rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .summary-card__title {
      font-size: var(--fs-xl);
      font-weight: 600;
      color: #111827;
      margin: 0 0 1rem;
    }

    /* ── Donut chart ───────────────────────────────────────────────────────── */
    .donut-wrap {
      display: flex;
      align-items: center;
      gap: 1rem;
    }

    .donut-svg {
      width: 124px;
      height: 124px;
      flex-shrink: 0;
    }

    .donut-center-val {
      font-size: 26px;
      font-weight: 700;
      fill: #111827;
      text-anchor: middle;
      font-family: var(--font-sans);
    }

    .donut-center-lbl {
      font-size: 13px;
      fill: #6b7280;
      text-anchor: middle;
      font-family: var(--font-sans);
    }

    .donut-legend {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      flex: 1;
      min-width: 0;
    }

    .donut-legend-item {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-size: var(--fs-base);
    }

    .donut-legend-dot {
      width: 10px; height: 10px;
      border-radius: 2px;
      flex-shrink: 0;
    }

    .donut-legend-label {
      flex: 1;
      color: #374151;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .donut-legend-count {
      color: #6b7280;
      font-weight: 600;
      flex-shrink: 0;
    }

    /* ── Task bars ─────────────────────────────────────────────────────────── */
    .task-bars {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }

    .task-bar-row {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .task-bar-label {
      width: 92px;
      font-size: var(--fs-base);
      color: #374151;
      flex-shrink: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .task-bar-track {
      flex: 1;
      height: 8px;
      background: #f1f5f9;
      border-radius: 20px;
      overflow: hidden;
    }

    .task-bar-fill {
      height: 100%;
      border-radius: 20px;
      transition: width 0.4s ease;
      min-width: 0;
    }

    .task-bar-stat {
      font-size: var(--fs-base);
      color: #6b7280;
      flex-shrink: 0;
      min-width: 28px;
      text-align: right;
    }

    .task-pct-label {
      font-size: var(--fs-md);
      color: #6b7280;
      margin-top: 0.25rem;
    }

    /* ── Two column ────────────────────────────────────────────────────────── */
    .ov-columns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
      margin-bottom: 1rem;
    }

    /* ── Cards ─────────────────────────────────────────────────────────────── */
    .ov-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.25rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .ov-card--wide { grid-column: 1 / -1; margin-top: 0; }

    .ov-card__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 1rem;
    }

    .ov-card__title { font-size: var(--fs-xl); font-weight: 600; color: #111827; margin: 0; }

    .ov-card__link {
      font-size: var(--fs-md);
      color: #1b5bd9;
      text-decoration: none;
      &:hover { text-decoration: underline; }
    }

    .ov-empty__link { font-size: var(--fs-md); font-weight: 600; color: var(--brand); }
    .ov-empty__link:hover { text-decoration: underline; }
    .ov-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 1.5rem 1rem;
      text-align: center;
      color: #6b7280;
      font-size: var(--fs-md);
      p { margin: 0; }
      svg { stroke: #cbd5e1; }
    }

    /* ── Action items ──────────────────────────────────────────────────────── */
    .action-group { margin-bottom: 0.875rem; }

    .action-group__label {
      display: block;
      font-size: var(--fs-xs);
      font-weight: 700;
      margin-bottom: 0.5rem;
    }
    .action-group__label--overdue { color: #dc2626; }
    .action-group__label--soon    { color: #d97706; }
    .action-group__label--log     { color: #b45309; }

    .action-item {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      padding: 0.6rem 0.75rem;
      border-radius: 8px;
      margin-bottom: 0.375rem;
      border: 1px solid transparent;
      svg { flex-shrink: 0; margin-top: 2px; }
    }
    .action-item--overdue { background: #fef2f2; border-color: #fecaca; color: #dc2626; }
    .action-item--soon    { background: #fefce8; border-color: #fde68a; color: #d97706; }
    .action-item--log     { background: #fffbeb; border-color: #fcd34d; color: #b45309; text-decoration: none; }
    .action-item--log:hover { border-color: #d97706; }

    .action-item__body { display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
    .action-item__title { font-size: var(--fs-base); font-weight: 500; color: #111827; word-break: break-word; }
    .action-item__meta  { font-size: var(--fs-md); color: #6b7280; }

    /* ── Upcoming interviews ───────────────────────────────────────────────── */
    .interview-list { display: flex; flex-direction: column; gap: 0.5rem; }

    a.interview-item { color: inherit; text-decoration: none; }
    a.interview-item:hover { border-color: #c7d2fe; }
    .interview-item {
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      padding: 0.75rem;
      background: #f8fafc;
      border: 1px solid #e5e7eb;
      border-radius: 9px;
    }

    .interview-item__dot {
      width: 10px; height: 10px;
      border-radius: 50%;
      background: #bfdbfe;
      border: 2px solid #1b5bd9;
      flex-shrink: 0;
      margin-top: 5px;
    }
    .interview-item__dot--soon { background: #fde68a; border-color: #d97706; }

    .interview-item__body { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
    .interview-item__company { font-size: var(--fs-base); font-weight: 600; color: #111827; }
    .interview-item__role    { font-size: var(--fs-md); color: #6b7280; }

    .interview-item__meta {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 0.25rem;
      font-size: var(--fs-md);
      color: #6b7280;
    }

    .diff-badge {
      font-size: var(--fs-xs);
      font-weight: 700;
      padding: 0.1rem 0.45rem;
      border-radius: 20px;
      letter-spacing: 0.05em;
    }
    .diff-badge--easy   { background: #dcfce7; color: #166534; }
    .diff-badge--medium { background: #fefce8; color: #854d0e; }
    .diff-badge--hard   { background: #fee2e2; color: #991b1b; }

    .day-badge {
      font-size: var(--fs-xs);
      font-weight: 600;
      padding: 0.1rem 0.5rem;
      border-radius: 20px;
      background: #f1f5f9;
      color: #6b7280;
    }
    .day-badge--today    { background: #fee2e2; color: #991b1b; }
    .day-badge--tomorrow { background: #fefce8; color: #854d0e; }

    /* ── Recent applications ───────────────────────────────────────────────── */
    .recent-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0; }

    .recent-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.7rem 0;
      border-bottom: 1px solid #f1f5f9;
      &:last-child { border-bottom: none; }
    }

    .recent-item__info { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }

    .recent-item__company {
      font-size: var(--fs-base);
      font-weight: 600;
      color: #111827;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .recent-item__role {
      font-size: var(--fs-md);
      color: #6b7280;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .recent-item__right { display: flex; align-items: center; gap: 0.75rem; flex-shrink: 0; }
    .recent-item__date  { font-size: var(--fs-md); color: #6b7280; white-space: nowrap; }

    /* ── Status badges ─────────────────────────────────────────────────────── */
    .status-badge {
      display: inline-block;
      font-size: var(--fs-xs);
      font-weight: 600;
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      letter-spacing: 0.04em;
      white-space: nowrap;
      background: #f1f5f9;
      color: #475569;
    }
    .status-badge--preparing    { background: #f1f5f9;  color: #475569; }
    .status-badge--applied      { background: #eff6ff;  color: #154ab5; }
    .status-badge--interviewing,
    .status-badge--interview-scheduled { background: #f5f3ff;  color: #6d28d9; }
    .status-badge--interviewed  { background: #eef2ff;  color: #4338ca; }
    .status-badge--offer        { background: #f0fdf4;  color: #166534; }
    .status-badge--rejected     { background: #fef2f2;  color: #991b1b; }
    .status-badge--withdrawn    { background: #f9fafb;  color: #6b7280; }
    .status-badge--no-response  { background: #fefce8;  color: #854d0e; }

    /* ── Welcome ───────────────────────────────────────────────────────────── */
    .ov-welcome {
      text-align: center;
      padding: 4rem 1rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
    }

    .ov-welcome__title { font-size: var(--fs-xl); font-weight: 700; color: #111827; margin: 0; }
    .ov-welcome__sub   { color: #6b7280; font-size: var(--fs-base); margin: 0; }

    .ov-welcome__actions {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      justify-content: center;
      margin-top: 0.5rem;
    }

    .btn-primary {
      padding: 0.6rem 1.25rem;
      background: #1b5bd9;
      color: #fff;
      border-radius: 8px;
      font-size: var(--fs-base);
      font-weight: 600;
      text-decoration: none;
      border: 1.5px solid #1b5bd9;
      &:hover { background: #154ab5; border-color: #154ab5; }
    }

    .btn-outline {
      padding: 0.6rem 1.25rem;
      background: transparent;
      border: 1.5px solid #e5e7eb;
      color: #374151;
      border-radius: 8px;
      font-size: var(--fs-base);
      font-weight: 500;
      text-decoration: none;
      &:hover { background: #f9fafb; border-color: #d1d5db; }
    }

    /* ── Active Study Track card ───────────────────────────────────────────── */
    .st-ov-section-label {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: #6b7280;
      letter-spacing: 0.07em;
      margin: 0 0 0.75rem;
    }

    .st-ov-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.25rem;
      margin-bottom: 1.5rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .st-ov-card__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.875rem;
      flex-wrap: wrap;
    }

    .st-ov-card__title-row {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .st-ov-active-badge {
      background: #1b5bd9;
      color: #fff;
      font-size: var(--fs-xs);
      font-weight: 700;
      padding: 0.2rem 0.55rem;
      border-radius: 20px;
      letter-spacing: 0.05em;
      flex-shrink: 0;
    }

    .st-ov-card__title {
      font-size: var(--fs-xl);
      font-weight: 700;
      color: #111827;
      margin: 0;
    }

    .st-ov-card__header-right {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-shrink: 0;
    }

    .st-ov-meta {
      font-size: var(--fs-md);
      color: #6b7280;
    }

    .st-ov-progress-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }

    .st-ov-bar-wrap {
      flex: 1;
      height: 8px;
      background: #f1f5f9;
      border-radius: 999px;
      overflow: hidden;
    }

    .st-ov-bar-fill {
      height: 100%;
      background: #1b5bd9;
      border-radius: 999px;
      transition: width 0.4s ease;
    }

    .st-ov-pct {
      font-size: var(--fs-base);
      font-weight: 700;
      color: #1b5bd9;
      flex-shrink: 0;
      min-width: 36px;
      text-align: right;
    }

    .st-ov-topics {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      border-top: 1px solid #f1f5f9;
      padding-top: 0.875rem;
    }

    .st-ov-topic {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .st-ov-topic__name {
      font-size: var(--fs-md);
      color: #374151;
      width: 160px;
      flex-shrink: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .st-ov-topic__bar-wrap {
      flex: 1;
      height: 5px;
      background: #f1f5f9;
      border-radius: 999px;
      overflow: hidden;
    }

    .st-ov-topic__bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.4s ease;
    }

    .st-ov-topic__pct {
      font-size: var(--fs-xs);
      font-weight: 600;
      min-width: 32px;
      text-align: right;
      flex-shrink: 0;
    }

    .st-ov-more-btn {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.25rem;
      font-size: var(--fs-md);
      font-weight: 500;
      color: #1b5bd9;
      text-decoration: none;
      margin-top: 0.35rem;
      padding-top: 0.5rem;
      border-top: 1px solid #f1f5f9;
    }
    .st-ov-more-btn:hover { text-decoration: underline; }

    /* ── Responsive ────────────────────────────────────────────────────────── */
    @media (max-width: 860px) {
      .summary-row { grid-template-columns: 1fr; }
      .ov-columns  { grid-template-columns: 1fr; }
    }

    @media (max-width: 600px) {
      .overview-page { padding: 1rem; }
      .recent-item { flex-direction: column; align-items: flex-start; gap: 0.5rem; }
      .recent-item__right { flex-wrap: wrap; }
      .donut-wrap { flex-direction: column; align-items: flex-start; }
      .donut-legend { width: 100%; }
      .st-ov-topic__name { width: 100px; }
      .st-ov-card__header { flex-direction: column; align-items: flex-start; }
    }
  `],
})
export class WorkspaceOverviewComponent implements OnInit {
  tasks        = signal<UserTask[]>([]);
  applications = signal<JobApplication[]>([]);

  // ── Offer milestone: newest offer the learner hasn't dismissed ────────────
  private readonly offerKey = (() => {
    try { return `dgh_offer_dismissed_${JSON.parse(localStorage.getItem('dgh_user') || '{}')._id ?? ''}`; } catch { return 'dgh_offer_dismissed_'; }
  })();
  private dismissedOffers = signal<string[]>((() => {
    try { return JSON.parse(localStorage.getItem(this.offerKey) || '[]'); } catch { return []; }
  })());
  latestOffer = computed(() => this.applications()
    .filter(a => a.status === 'Offer' && a._id && !this.dismissedOffers().includes(a._id))
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0] ?? null);
  dismissOffer(id: string): void {
    const next = [...this.dismissedOffers(), id];
    this.dismissedOffers.set(next);
    try { localStorage.setItem(this.offerKey, JSON.stringify(next)); } catch { /* storage unavailable: hides for this visit */ }
  }
  loading      = signal(true);
  errorMsg     = signal('');

  pendingTasks = computed(() => this.tasks().filter(t => !t.completed).length);

  activeApplications = computed(() =>
    this.applications().filter(a =>
      !['Rejected', 'Withdrawn', 'No Response'].includes(a.status)
    ).length
  );

  // Calendar dates (due/interview) are read as the stored day, never shifted by time zone.
  private localDate(dateStr: string): Date {
    return calendarDate(dateStr) ?? new Date(NaN);
  }

  overdueTasks = computed(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.tasks().filter(t =>
      !t.completed && !!t.dueDate && this.localDate(t.dueDate!) < today
    );
  });

  dueSoonTasks = computed(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in7 = new Date(today);
    in7.setDate(in7.getDate() + 7);
    return this.tasks().filter(t => {
      if (t.completed || !t.dueDate) return false;
      const due = this.localDate(t.dueDate!);
      return due >= today && due <= in7;
    });
  });


  upcomingInterviews = computed((): UpcomingInterview[] => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in14 = new Date(today);
    in14.setDate(in14.getDate() + 14);
    const result: UpcomingInterview[] = [];

    for (const app of this.applications()) {
      // Ended applications (Offer, Rejected, Withdrawn, No Response) keep their rounds as history,
      // but nothing is "upcoming" any more.
      if (isEndedStage(app.status)) continue;

      app.interviewRounds.forEach((round, idx) => {
        if (round.status && round.status !== 'scheduled') return;   // done or cancelled
        const d = this.localDate(round.date);
        d.setHours(0, 0, 0, 0);
        if (d >= today && d <= in14) {
          const daysUntil = Math.round((d.getTime() - today.getTime()) / 86_400_000);
          result.push({
            appId: app._id!,
            company: app.company,
            jobTitle: app.jobTitle,
            roundIndex: idx + 1,
            date: round.date,
            time: round.time,
            type: round.type,
            daysUntil,
          });
        }
      });
    }

    return result.sort((a, b) => a.daysUntil - b.daysUntil);
  });

  /** Scheduled interviews whose date has passed: nudge the learner to log how they went. */
  interviewsToLog = computed((): UpcomingInterview[] => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const result: UpcomingInterview[] = [];
    for (const app of this.applications()) {
      if (isEndedStage(app.status)) continue;
      app.interviewRounds.forEach((round, idx) => {
        if (round.status !== 'scheduled') return;
        const d = this.localDate(round.date);
        if (d < today) {
          result.push({ appId: app._id!, company: app.company, jobTitle: app.jobTitle, roundIndex: idx + 1, date: round.date, daysUntil: Math.round((d.getTime() - today.getTime()) / 86_400_000) });
        }
      });
    }
    return result.sort((a, b) => a.daysUntil - b.daysUntil);
  });

  recentApplications = computed(() =>
    [...this.applications()]
      .sort((a, b) => new Date(b.updatedAt!).getTime() - new Date(a.updatedAt!).getTime())
      .slice(0, 5)
  );

  // ── Donut chart ─────────────────────────────────────────────────────────────

  private readonly STATUS_CONFIG: { status: ApplicationStatus; color: string }[] = [
    { status: 'Applied',      color: '#3b82f6' },
    { status: 'Interview scheduled', color: '#8b5cf6' },
    { status: 'Interviewed',  color: '#6366f1' },
    { status: 'Offer',        color: '#22c55e' },
    { status: 'Preparing',    color: '#94a3b8' },
    { status: 'Rejected',     color: '#f87171' },
    { status: 'Withdrawn',    color: '#d1d5db' },
    { status: 'No Response',  color: '#fbbf24' },
  ];

  donutSlices = computed((): DonutSlice[] => {
    const apps  = this.applications();
    const total = apps.length;
    if (total === 0) return [];

    const counts = new Map<ApplicationStatus, number>();
    for (const app of apps) {
      counts.set(app.status, (counts.get(app.status) ?? 0) + 1);
    }

    const R = 50, cx = 60, cy = 60, innerR = 32;
    let startAngle = -Math.PI / 2;
    const slices: DonutSlice[] = [];

    for (const { status, color } of this.STATUS_CONFIG) {
      const count = counts.get(status) ?? 0;
      if (count === 0) continue;
      const pct   = count / total;
      const angle = pct * 2 * Math.PI;
      const end   = startAngle + angle;

      const x1 = cx + R * Math.cos(startAngle);
      const y1 = cy + R * Math.sin(startAngle);
      const x2 = cx + R * Math.cos(end);
      const y2 = cy + R * Math.sin(end);
      const ix1 = cx + innerR * Math.cos(startAngle);
      const iy1 = cy + innerR * Math.sin(startAngle);
      const ix2 = cx + innerR * Math.cos(end);
      const iy2 = cy + innerR * Math.sin(end);
      const large = angle > Math.PI ? 1 : 0;

      const d = [
        `M ${x1} ${y1}`,
        `A ${R} ${R} 0 ${large} 1 ${x2} ${y2}`,
        `L ${ix2} ${iy2}`,
        `A ${innerR} ${innerR} 0 ${large} 0 ${ix1} ${iy1}`,
        'Z',
      ].join(' ');

      slices.push({ d, color, label: status, count, pct: Math.round(pct * 100) });
      startAngle = end;
    }

    return slices;
  });

  // ── Task bars ────────────────────────────────────────────────────────────────

  taskBars = computed((): TaskBar[] => {
    const tasks = this.tasks();
    if (tasks.length === 0) return [];

    const today  = startOfToday();
    const in7    = new Date(today);
    in7.setDate(in7.getDate() + 7);

    // Same rules as overdueTasks/dueSoonTasks, so the numbers on this page always agree.
    const overdue  = tasks.filter(t => !t.completed && !!t.dueDate && this.localDate(t.dueDate) < today);
    const thisWeek = tasks.filter(t => { const d = t.dueDate ? this.localDate(t.dueDate) : null; return !!d && d >= today && d <= in7; });
    const allTasks = tasks;

    const makeBar = (label: string, items: UserTask[], color: string): TaskBar => {
      const done  = items.filter(t => t.completed).length;
      const total = items.length;
      const pct   = total === 0 ? 0 : Math.round((done / total) * 100);
      return { label, done, total, pct, color };
    };

    return [
      makeBar('All Tasks',  allTasks,  '#3b82f6'),
      makeBar('This Week',  thisWeek,  '#8b5cf6'),
      makeBar('Overdue',    overdue,   '#f87171'),
    ];
  });

  taskCompletionPct = computed(() => {
    const tasks = this.tasks();
    if (tasks.length === 0) return 0;
    return Math.round((tasks.filter(t => t.completed).length / tasks.length) * 100);
  });

  activeTrack = signal<StudyTrack | null>(null);

  activeTrackTaskCounts = computed(() => {
    const t = this.activeTrack();
    if (!t) return { done: 0, total: 0 };
    const all  = t.topics.flatMap(tp => tp.tasks);
    return { done: all.filter(tk => tk.completed).length, total: all.length };
  });

  constructor(private workspaceSvc: WorkspaceService, private studyTrackSvc: StudyTrackService) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    // combineLatest, not forkJoin: a remembered answer shows at once, and the fresh one replaces it.
    combineLatest({
      tasks:  this.workspaceSvc.getTasks(),
      apps:   this.workspaceSvc.getApplications(),
      tracks: this.studyTrackSvc.list().pipe(catchError(() => of({ data: [] as StudyTrack[], success: true }))),
    }).subscribe({
      next: ({ tasks, apps, tracks }) => {
        this.tasks.set(tasks.data ?? []);
        this.applications.set(apps.data ?? []);
        this.activeTrack.set(tracks.data?.find(t => t.isActive) ?? null);
        this.loading.set(false);
      },
      error: () => {
        this.errorMsg.set('Failed to load workspace data.');
        this.loading.set(false);
      },
    });
  }

  /** Calendar dates (due dates, interview dates). */
  formatDate(dateStr: string): string {
    return formatCalendarDate(dateStr);
  }

  /** Real instants (updatedAt) in the viewer's local time. */
  formatStamp(dateStr: string): string {
    return formatTimestamp(dateStr);
  }

  statusClass(status: string): string {
    return status.toLowerCase().replace(/ /g, '-');
  }
}
