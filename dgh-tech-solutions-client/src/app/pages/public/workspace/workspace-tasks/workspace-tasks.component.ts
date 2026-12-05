import { Component, DestroyRef, HostListener, OnInit, OnDestroy, effect, signal, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { WorkspaceService } from '../../../../core/services/workspace.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UserTask } from '../../../../core/models';
import { formatCalendarDate, formatClockTime } from '../../../../core/utils/dates';
import { CalInterview, buildCalendarInterviews } from '../../../../core/utils/calendar-interviews';
import { WorkspaceStudyTrackComponent } from '../workspace-study-track/workspace-study-track.component';

type ViewMode = "agenda" | "calendar" | "all" | "study";
type FilterStatus = 'all' | 'pending' | 'completed';
type FilterDue    = 'all' | 'overdue' | 'today' | 'this-week';

interface CalendarDay {
  date: Date;
  iso: string;         // YYYY-MM-DD
  isToday: boolean;
  isCurrentMonth: boolean;
  tasks: UserTask[];
  /** Interview rounds from Job Applications on this day. */
  interviews: CalInterview[];
}

/** One week of the phone agenda (Sun–Sat), e.g. "NOVEMBER 22 – 28". */
interface AgendaWeek {
  key: string;
  label: string;
  days: CalendarDay[];
}

interface AgendaGroup {
  iso: string;
  label: string;
  isOverdue: boolean;
  isToday: boolean;
  tasks: UserTask[];
}

/** Within a day: open before done; untimed first (like all-day events), then by time. */
function byDayOrder(a: UserTask, b: UserTask): number {
  if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
  return (a.dueTime ?? '').localeCompare(b.dueTime ?? '');
}

const MONTH_NAMES = ['January','February','March','April','May','June',
                     'July','August','September','October','November','December'];

@Component({
  selector: 'app-workspace-tasks',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, WorkspaceStudyTrackComponent],
  template: `
    <div class="tasks-page">

      <!-- ── Page header ──────────────────────────────────────────────────── -->
      @if (viewMode() !== 'study') {
        <div class="tasks-header">
          <div>
            <h1 class="tasks-title">My Tasks</h1>
            <p class="tasks-subtitle">{{ pending() }} pending · {{ done() }} completed</p>
          </div>
          <button class="btn-add" (click)="openCreate()" [disabled]="showForm()">+ New Task</button>
        </div>
      }

      <!-- ── View mode toggle ──────────────────────────────────────────────── -->
      <div class="view-toggle" role="tablist" aria-label="View mode">
        <button class="view-tab" [class.view-tab--active]="viewMode() === 'agenda'"
                role="tab" [attr.aria-selected]="viewMode() === 'agenda'"
                (click)="viewMode.set('agenda')">Agenda</button>
        <button class="view-tab" [class.view-tab--active]="viewMode() === 'calendar'"
                role="tab" [attr.aria-selected]="viewMode() === 'calendar'"
                (click)="viewMode.set('calendar')">Calendar</button>
        <button class="view-tab" [class.view-tab--active]="viewMode() === 'study'"
                role="tab" [attr.aria-selected]="viewMode() === 'study'"
                (click)="viewMode.set('study')">Study Track</button>
        <button class="view-tab" [class.view-tab--active]="viewMode() === 'all'"
                role="tab" [attr.aria-selected]="viewMode() === 'all'"
                (click)="viewMode.set('all')">All Tasks</button>
      </div>

      <!-- ── Task form ─────────────────────────────────────────────────────── -->
      @if (showForm() && viewMode() !== 'study') {
        <div class="task-form-card">
          <h3 class="form-heading">{{ editingTask() ? 'Edit Task' : 'New Task' }}</h3>
          <div class="form-field">
            <label class="form-label">Title <span class="req">*</span></label>
            <input class="form-input" type="text" placeholder="What needs to be done?"
                   [value]="formTitle()" (input)="formTitle.set($any($event.target).value)" maxlength="200" />
          </div>
          <div class="form-field">
            <label class="form-label">Details</label>
            <textarea class="form-input form-textarea" placeholder="Add more context (optional)"
                      [value]="formDetails()" (input)="formDetails.set($any($event.target).value)"
                      rows="3" maxlength="2000"></textarea>
          </div>
          <div class="form-row">
            <div class="form-field">
              <label class="form-label" for="task-due-date">Due Date</label>
              <input id="task-due-date" class="form-input" type="date"
                     [value]="formDueDate()" (input)="formDueDate.set($any($event.target).value)"
                     [min]="editingTask() ? '' : minDate()" />
            </div>
            <div class="form-field">
              <label class="form-label" for="task-due-time">Time <span class="form-optional">(optional)</span></label>
              <input id="task-due-time" class="form-input" type="time"
                     [value]="formDueTime()" (input)="formDueTime.set($any($event.target).value)"
                     [disabled]="!formDueDate()" [title]="formDueDate() ? '' : 'Pick a date first'" />
            </div>
          </div>
          @if (formError()) { <p class="form-error">{{ formError() }}</p> }
          <div class="form-actions">
            <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
            <button class="btn-save" (click)="submit()" [disabled]="saving()">
              {{ saving() ? 'Saving...' : editingTask() ? 'Save Changes' : 'Create Task' }}
            </button>
          </div>
        </div>
      }

      <!-- ════════════════════════════════════════════════════════════════════
           CALENDAR VIEW
           ════════════════════════════════════════════════════════════════════ -->
      @if (viewMode() === 'calendar') {
        <div class="list-view-wrap">
        <div class="view-card view-card--cal" [style.--cal-pin-top]="navHeight() + 'px'">
          <!-- On phones this block stays pinned under the site header while the agenda scrolls -->
          <div class="cal-pinned">
          <div class="view-card__toolbar">
            <button class="month-nav__btn" (click)="prevMonth()" aria-label="Previous month">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span class="month-nav__label">{{ monthLabel() }}</span>
            <button class="month-nav__btn" (click)="nextMonth()" aria-label="Next month">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
            @if (!isCurrentMonth()) {
              <button class="btn-today" (click)="goToToday()">Today</button>
            }
            <span class="vc-spacer"></span>
            <span class="view-card__count">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
              {{ monthTaskCount() }} task{{ monthTaskCount() === 1 ? '' : 's' }}
            </span>
          </div>

          @if (!loading() && !errorMsg()) {
            <ul class="cal-legend" aria-label="Colour key">
              <li><span class="cal-key cal-key--overdue"></span>Overdue</li>
              <li><span class="cal-key cal-key--today"></span>Due today</li>
              <li><span class="cal-key cal-key--upcoming"></span>Upcoming</li>
              <li><span class="cal-key cal-key--done"></span>Done</li>
              <li><span class="cal-key cal-key--interview"></span>Interview</li>
            </ul>
            <div class="cal-grid">
              @for (d of calDayHeaders; track d; let i = $index) {
                <div class="cal-dow" [class.cal-dow--weekend]="i === 0 || i === 6">{{ d }}</div>
              }
              @for (day of calendarDays(); track day.iso) {
                <div class="cal-cell" [attr.data-iso]="day.iso"
                     role="button" tabindex="0" [attr.aria-label]="dayLabel(day)"
                     [attr.aria-pressed]="isCompact() ? day.iso === calHighlightIso() : null"
                     [class.cal-cell--today]="day.isToday"
                     [class.cal-cell--other]="!day.isCurrentMonth"
                     [class.cal-cell--weekend]="day.date.getDay() === 0 || day.date.getDay() === 6"
                     [class.cal-cell--has-tasks]="day.tasks.length > 0"
                     [class.cal-cell--selected]="isCompact() && day.iso === calHighlightIso()"
                     (click)="onDayTap(day)" (keydown.enter)="onDayTap(day)">
                  <span class="cal-cell__num" [class.cal-cell__num--today]="day.isToday">{{ day.date.getDate() }}</span>
                  @for (iv of day.interviews.slice(0, 3); track iv.key) {
                    <div [class]="'cal-pill pill-interview pill-interview--' + iv.state"
                         (click)="$event.stopPropagation(); openInterview(iv)"
                         [title]="interviewTitle(iv)">
                      @if (iv.time) { <span class="cal-pill__time">{{ clock(iv.time) }}</span> }
                      <span class="sr-only">Interview with </span>{{ iv.company }}
                    </div>
                  }
                  @for (task of day.tasks.slice(0, taskSlots(day)); track task._id) {
                    <div [class]="pillClasses(task)" [attr.data-task-id]="task._id"
                         (click)="$event.stopPropagation(); openCalPopover($event, task)"
                         [title]="task.dueTime ? clock(task.dueTime) + ' · ' + task.title : task.title">
                      @if (task.dueTime) { <span class="cal-pill__time">{{ clock(task.dueTime) }}</span> }
                      {{ task.title }}
                    </div>
                  }
                  @if (day.interviews.length + day.tasks.length > 3) {
                    <div class="cal-more">+{{ day.interviews.length + day.tasks.length - 3 }}</div>
                  }
                  @if (day.interviews.length + day.tasks.length > 0) {
                    <div class="cal-dots" aria-hidden="true">
                      @for (iv of day.interviews.slice(0, 3); track iv.key) {
                        <span class="cal-dot" [class.dot-interview]="iv.state !== 'done'" [class.dot-done]="iv.state === 'done'"></span>
                      }
                      @for (task of day.tasks.slice(0, taskSlots(day)); track task._id) {
                        <span [class]="dotColorClass(task)"></span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
          </div>

          @if (loading()) {
            <div class="tasks-state"><div class="spinner"></div><p>Loading tasks…</p></div>
          } @else if (errorMsg()) {
            <div class="tasks-state tasks-state--error">
              <p>{{ errorMsg() }}</p>
              <button class="btn-retry" (click)="loadTasks()">Try Again</button>
            </div>
          } @else if (isCompact()) {
            <!-- Phone agenda: the month's tasks by day, in step with the grid above -->
            <div class="cal-agenda" aria-label="Tasks this month">
              @for (week of monthAgenda(); track week.key) {
                <h3 class="cal-agenda__week">{{ week.label }}</h3>
                @for (day of week.days; track day.iso) {
                  <section class="cal-agenda__day" [attr.data-iso]="day.iso"
                           [class.is-today]="day.isToday" [class.is-active]="day.iso === calHighlightIso()"
                           [attr.aria-label]="dayLabel(day)">
                    <div class="cal-agenda__date" aria-hidden="true">
                      <span class="cal-agenda__dow">{{ weekdayShort(day) }}</span>
                      <span class="cal-agenda__num">{{ day.date.getDate() }}</span>
                    </div>
                    <div class="cal-agenda__items">
                      @for (iv of day.interviews; track iv.key) {
                        <button type="button" class="cal-agenda__card cal-iv" [class.cal-iv--done]="iv.state === 'done'" (click)="openInterview(iv)">
                          <span class="cal-iv__main">
                            <span class="cal-iv__title">Interview · {{ iv.company }}</span>
                            <span class="cal-iv__meta">
                              @if (iv.time) { <strong>{{ clock(iv.time) }}</strong> · }
                              {{ iv.jobTitle }} · Round {{ iv.roundIndex }}@if (iv.type) { · {{ iv.type }} }
                            </span>
                            @if (iv.state === 'needs-update') { <span class="cal-iv__flag">Log how it went</span> }
                          </span>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                      }
                      @for (task of day.tasks; track task._id) {
                        <div class="cal-agenda__card task-item" [class.task-item--done]="task.completed"
                             [class.is-flash]="task._id === flashTaskId()">
                          <ng-container *ngTemplateOutlet="taskRow; context: { task: task }"></ng-container>
                        </div>
                      }
                      @if (!day.tasks.length && !day.interviews.length) {
                        <div class="cal-agenda__empty">
                          <span>{{ day.isToday ? 'Nothing planned today' : 'Nothing planned' }}</span>
                          <button type="button" class="cal-agenda__add" (click)="openCreateOnDate(day.iso)">+ Add task</button>
                        </div>
                      }
                    </div>
                  </section>
                }
              } @empty {
                <div class="cal-agenda__none">
                  <p>No tasks in {{ monthLabel() }}.</p>
                  <button type="button" class="cal-agenda__add" (click)="openCreateOnDate(toISOPublic(viewYear(), viewMonth()))">+ Add a task</button>
                </div>
              }
            </div>
          }
        </div>
        </div>
      }

      <!-- ════════════════════════════════════════════════════════════════════
           AGENDA VIEW
           ════════════════════════════════════════════════════════════════════ -->
      @if (viewMode() === 'agenda') {
      <div class="list-view-wrap">

        @if (loading()) {
          <div class="tasks-state"><div class="spinner"></div><p>Loading tasks…</p></div>
        } @else if (errorMsg()) {
          <div class="tasks-state tasks-state--error">
            <p>{{ errorMsg() }}</p>
            <button class="btn-retry" (click)="loadTasks()">Try Again</button>
          </div>
        } @else if (agendaGroups().length === 0) {
          <div class="view-card">
            <div class="tasks-state">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <p>No upcoming tasks with due dates. Create one above.</p>
            </div>
          </div>
        } @else {
          <div class="view-card">
            <div class="view-card__toolbar">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <span class="view-card__info">{{ agendaGroups().length }} date{{ agendaGroups().length === 1 ? '' : 's' }}</span>
              <span class="vc-spacer"></span>
              @if (agendaPageCount() > 1) {
                <button class="vc-page-btn" (click)="prevAgendaPage()" [disabled]="agendaPage() === 0" aria-label="Previous page">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <span class="vc-page-info">{{ agendaRangeLabel() }}</span>
                <button class="vc-page-btn" (click)="nextAgendaPage()" [disabled]="agendaPage() >= agendaPageCount() - 1" aria-label="Next page">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              }
            </div>
            <div class="groups-grid">
              @for (group of pagedAgendaGroups(); track group.iso) {
                <div class="week-group"
                     [class.week-group--overdue]="group.isOverdue"
                     [class.week-group--today]="group.isToday">
                  <div class="week-group__header">
                    <span class="week-group__label">{{ group.label }}</span>
                    <span class="week-group__count">{{ group.tasks.length }}</span>
                  </div>
                  <ul class="task-list">
                    @for (task of group.tasks; track task._id) {
                      <li class="task-item" [class.task-item--done]="task.completed">
                        <ng-container *ngTemplateOutlet="taskRow; context: { task: task }"></ng-container>
                      </li>
                    }
                  </ul>
                </div>
              }
            </div>
          </div>
        }
      </div>
      }

      <!-- ════════════════════════════════════════════════════════════════════
           ALL TASKS VIEW
           ════════════════════════════════════════════════════════════════════ -->
      @if (viewMode() === 'all') {
      <div class="list-view-wrap">
        <div class="view-card">

          <div class="view-card__toolbar">
            <div class="search-wrap">
              <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input class="search-input" type="search" placeholder="Search tasks…"
                     [ngModel]="searchQuery()" (ngModelChange)="searchQuery.set($event)" />
            </div>
            <select class="filter-select" [ngModel]="filterStatus()" (ngModelChange)="filterStatus.set($event)">
              <option value="all">All status</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
            </select>
            <select class="filter-select" [ngModel]="filterDue()" (ngModelChange)="filterDue.set($event)">
              <option value="all">Any date</option>
              <option value="overdue">Overdue</option>
              <option value="today">Due today</option>
              <option value="this-week">This week</option>
            </select>
            @if (isFiltered()) {
              <button class="btn-clear-filter" (click)="clearFilters()">Clear</button>
            }
            <span class="vc-spacer"></span>
            @if (!loading() && !errorMsg() && tasks().length > 0) {
              <span class="view-card__count">
                {{ filteredTasks().length }} task{{ filteredTasks().length === 1 ? '' : 's' }}
              </span>
            }
          </div>

          @if (loading()) {
            <div class="tasks-state"><div class="spinner"></div><p>Loading tasks…</p></div>
          } @else if (errorMsg()) {
            <div class="tasks-state tasks-state--error">
              <p>{{ errorMsg() }}</p>
              <button class="btn-retry" (click)="loadTasks()">Try Again</button>
            </div>
          } @else if (tasks().length === 0) {
            <div class="tasks-state">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5" aria-hidden="true"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
              <p>No tasks yet. Create your first one above.</p>
            </div>
          } @else if (filteredTasks().length === 0) {
            <div class="tasks-state">
              <p>No tasks match your filters.</p>
              <button class="btn-retry" (click)="clearFilters()">Clear filters</button>
            </div>
          } @else {
            <ul class="task-list task-list--grid">
              @for (task of pagedFilteredTasks(); track task._id) {
                <li class="task-item" [class.task-item--done]="task.completed">
                  <ng-container *ngTemplateOutlet="taskRow; context: { task: task }"></ng-container>
                </li>
              }
            </ul>
            @if (allPageCount() > 1) {
              <div class="view-card__footer">
                <button class="vc-page-btn vc-page-btn--wide" (click)="prevAllPage()" [disabled]="allPage() === 0" aria-label="Previous page">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
                  Prev
                </button>
                <span class="vc-page-info">{{ allRangeLabel() }}</span>
                <button class="vc-page-btn vc-page-btn--wide" (click)="nextAllPage()" [disabled]="allPage() >= allPageCount() - 1" aria-label="Next page">
                  Next
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </div>
            }
          }
        </div>
      </div>
      }

      <!-- ════════════════════════════════════════════════════════════════════
           STUDY TRACK VIEW
           ════════════════════════════════════════════════════════════════════ -->
      @if (viewMode() === 'study') {
        <app-workspace-study-track />
      }

    </div>

    <!-- ── Calendar task-detail popover ────────────────────────────────────── -->
    @if (calPopover()) {
      <div class="cal-pop-backdrop" (click)="closeCalPopover()"></div>
      @if (calPopoverTask(); as pt) {
        <div class="cal-pop"
             [style.left.px]="calPopover()!.x"
             [style.top.px]="calPopover()!.y"
             role="dialog"
             aria-modal="true"
             aria-label="Task details">

          <!-- Header: status chip + close -->
          <div class="cal-pop__header">
            <span class="cal-pop__status" [class.cal-pop__status--done]="pt.completed">
              @if (pt.completed) {
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                Completed
              } @else {
                <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="12"/></svg>
                Pending
              }
            </span>
            <button class="cal-pop__close" (click)="closeCalPopover()" aria-label="Close">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          <!-- Title -->
          <p class="cal-pop__title">{{ pt.title }}</p>

          <!-- Details (if any) -->
          @if (pt.details) {
            <p class="cal-pop__details">{{ pt.details }}</p>
          }

          <!-- Due date -->
          @if (pt.dueDate) {
            <p class="cal-pop__due" [class.cal-pop__due--overdue]="isOverdue(pt)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              {{ isOverdue(pt) ? 'Overdue · ' : '' }}Due {{ formatDate(pt.dueDate) }}@if (pt.dueTime) { · {{ clock(pt.dueTime) }} }
            </p>
          }

          <!-- Actions -->
          <div class="cal-pop__actions">
            <button class="cal-pop__btn cal-pop__btn--toggle"
                    (click)="toggleComplete(pt)"
                    [class.cal-pop__btn--undo]="pt.completed">
              @if (pt.completed) {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.4"/></svg>
                Mark Incomplete
              } @else {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                Mark Complete
              }
            </button>
            <button class="cal-pop__btn cal-pop__btn--edit" (click)="openEditFromPopover(pt)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              Edit
            </button>
          </div>
        </div>
      }
    }

    <!-- ── Shared task row template ────────────────────────────────────────── -->
    <ng-template #taskRow let-task="task">
      <button class="task-check" [class.task-check--done]="task.completed"
              (click)="toggleComplete(task)"
              [attr.aria-label]="task.completed ? 'Mark as incomplete' : 'Mark as complete'">
        @if (task.completed) {
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
        }
      </button>
      <div class="task-body">
        <span class="task-title">{{ task.title }}</span>
        @if (task.details) { <span class="task-details">{{ task.details }}</span> }
        @if (task.dueDate) {
          <span class="task-due" [class.task-due--overdue]="isOverdue(task)">
            Due {{ formatDate(task.dueDate) }}@if (task.dueTime) { · {{ clock(task.dueTime) }} }
          </span>
        }
      </div>
      <div class="task-actions">
        <button class="task-btn" (click)="openEdit(task)" aria-label="Edit task">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="task-btn task-btn--delete" (click)="deleteTask(task)"
                [disabled]="deletingId() === task._id" aria-label="Delete task">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
        </button>
      </div>
    </ng-template>
  `,
  styles: [`
    .tasks-page {
      padding: 1.25rem 1.75rem;
    }

    /* Header and form stay comfortably constrained; views are full width */
    .tasks-header,
    .view-toggle,
    .task-form-card {
      max-width: 820px;
      margin-left: auto;
      margin-right: auto;
    }

    /* ── Header ─────────────────────────────────────────────────────────────── */
    .tasks-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 1rem;
      flex-wrap: wrap;
    }

    .tasks-title { font-size: var(--fs-3xl); font-weight: 700; color: #0f172a; margin: 0 0 0.2rem; }
    .tasks-subtitle { color: #6b7280; font-size: var(--fs-base); margin: 0; }

    .btn-add {
      padding: 0.6rem 1.25rem;
      background: #1b5bd9;
      color: #fff;
      border: 1.5px solid #1b5bd9;
      border-radius: 8px;
      font-size: var(--fs-base);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
      flex-shrink: 0;
      &:not(:disabled):hover { background: #154ab5; border-color: #154ab5; }
      &:disabled { opacity: 0.5; cursor: default; }
    }

    /* ── View mode toggle ────────────────────────────────────────────────────── */
    .view-toggle {
      display: flex;
      gap: 0.3rem;
      margin-bottom: 1rem;
      background: #f8fafc;
      border: 1.5px solid #e5e7eb;
      border-radius: 10px;
      padding: 0.3rem;
      width: fit-content;
    }

    .view-tab {
      padding: 0.45rem 1rem;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: #6b7280;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
      white-space: nowrap;
      &:hover { background: #eff6ff; color: #154ab5; }
    }

    .view-tab--active { background: #1b5bd9; color: #fff; }

    /* ── Form ───────────────────────────────────────────────────────────────── */
    .task-form-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 1.125rem;
      margin-bottom: 1rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .form-heading { font-size: var(--fs-lg); font-weight: 600; color: #111827; margin: 0 0 0.875rem; }
    .form-field { margin-bottom: 0.75rem; }
    .form-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 .75rem; }
    @media (max-width: 420px) { .form-row { grid-template-columns: minmax(0, 1fr); } }
    .form-optional { font-weight: 400; color: var(--muted); }
    .form-input:disabled { background: var(--surface-2, #f3f4f6); cursor: not-allowed; }

    .form-label {
      display: block;
      font-size: var(--fs-md);
      font-weight: 500;
      color: #6b7280;
      margin-bottom: 0.4rem;
      .req { color: #dc2626; }
    }

    .form-input {
      width: 100%;
      padding: 0.6rem 0.875rem;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 8px;
      color: #111827;
      font-size: var(--fs-base);
      outline: none;
      box-sizing: border-box;
      font-family: inherit;
      transition: border-color 0.15s, box-shadow 0.15s;
      &:focus { border-color: #1b5bd9; box-shadow: 0 0 0 3px rgba(37,99,235,.1); }
      &::placeholder { color: var(--muted); }
    }

    .form-textarea { resize: vertical; min-height: 80px; }

    .form-error { color: #dc2626; font-size: var(--fs-md); margin: 0 0 0.75rem; }

    .form-actions { display: flex; gap: 0.75rem; justify-content: flex-end; }

    .btn-cancel {
      padding: 0.55rem 1rem;
      background: transparent;
      border: 1.5px solid #e5e7eb;
      border-radius: 8px;
      color: #374151;
      font-size: var(--fs-base);
      cursor: pointer;
      &:hover { background: #f9fafb; border-color: #d1d5db; }
      &:disabled { opacity: 0.5; cursor: default; }
    }

    .btn-save {
      padding: 0.55rem 1.25rem;
      background: #1b5bd9;
      border: 1.5px solid #1b5bd9;
      border-radius: 8px;
      color: #fff;
      font-size: var(--fs-base);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
      &:not(:disabled):hover { background: #154ab5; border-color: #154ab5; }
      &:disabled { opacity: 0.6; cursor: default; }
    }

    /* ── Month navigation (buttons/label — card wrapper is now .view-card) ──── */
    .month-nav {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .month-nav__btn {
      width: 34px; height: 34px;
      display: flex; align-items: center; justify-content: center;
      background: #f8fafc;
      border: 1.5px solid #e5e7eb;
      border-radius: 8px;
      color: #6b7280;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
      &:hover { background: #eff6ff; border-color: #bfdbfe; color: #1b5bd9; }
    }

    .month-nav__label {
      font-size: var(--fs-lg);
      font-weight: 700;
      color: #111827;
      min-width: 160px;
      text-align: center;
    }

    .month-nav__count {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 0.3rem;
      font-size: var(--fs-xs);
      color: #6b7280;
      background: #f1f5f9;
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      border: 1px solid #e5e7eb;
      font-weight: 500;
      white-space: nowrap;
      svg { flex-shrink: 0; color: #22c55e; }
    }

    .btn-today {
      padding: 0.35rem 0.75rem;
      background: #eff6ff;
      border: 1.5px solid #bfdbfe;
      border-radius: 7px;
      color: #154ab5;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s;
      &:hover { background: #dbeafe; }
    }

    /* ── Week group ──────────────────────────────────────────────────────────── */
    .week-group {
      margin-bottom: 0.75rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      overflow: hidden;
      background: #fff;
      box-shadow: 0 1px 3px rgba(15,23,42,.03);
    }

    .week-group__header {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.55rem 0.875rem;
      background: #f8fafc;
      border-bottom: 1px solid #f1f5f9;
    }

    .week-group__label { font-size: var(--fs-base); font-weight: 700; color: #111827; }
    .week-group__range { font-size: var(--fs-md); color: #6b7280; }

    .week-group__count {
      font-size: var(--fs-xs);
      color: #6b7280;
      background: #f1f5f9;
      padding: 0.15rem 0.5rem;
      border-radius: 20px;
      border: 1px solid #e5e7eb;
    }

    .week-group__add {
      margin-left: auto;
      padding: 0.3rem 0.65rem;
      background: transparent;
      border: 1.5px solid #bfdbfe;
      border-radius: 6px;
      color: #1b5bd9;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
      &:hover { background: #eff6ff; }
    }

    .week-group--overdue .week-group__header {
      background: #fff7ed;
      border-bottom-color: #fed7aa;
    }
    .week-group--overdue .week-group__label { color: #c2410c; }
    .week-group--overdue .week-group__count { background: #ffedd5; border-color: #fed7aa; color: #c2410c; }

    .week-group--today .week-group__header {
      background: #eff6ff;
      border-bottom-color: #bfdbfe;
    }
    .week-group--today .week-group__label { color: #154ab5; }
    .week-group--today .week-group__count { background: #dbeafe; border-color: #bfdbfe; color: #154ab5; }

    .week-empty {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem 0.875rem;
      color: #6b7280;
      font-size: var(--fs-md);
      p { margin: 0; }
    }

    .week-empty__add {
      padding: 0.3rem 0.6rem;
      background: transparent;
      border: 1.5px dashed #d1d5db;
      border-radius: 6px;
      color: #6b7280;
      font-size: var(--fs-md);
      cursor: pointer;
      transition: border-color 0.15s, color 0.15s;
      &:hover { border-color: #93c5fd; color: #1b5bd9; }
    }

    .btn-show-more {
      display: block;
      width: 100%;
      padding: 0.55rem 1rem;
      text-align: left;
      background: transparent;
      border: none;
      border-top: 1px solid #f1f5f9;
      color: #6b7280;
      font-size: var(--fs-md);
      cursor: pointer;
      transition: color 0.15s, background 0.15s;
      &:hover { color: #1b5bd9; background: #f8fafc; }
    }

    .btn-toggle-done {
      display: block;
      width: 100%;
      padding: 0.55rem 1rem;
      text-align: left;
      background: transparent;
      border: none;
      border-top: 1px solid #f1f5f9;
      color: #6b7280;
      font-size: var(--fs-md);
      cursor: pointer;
      transition: color 0.15s, background 0.15s;
      &:hover { color: #6b7280; background: #f8fafc; }
    }

    .task-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    .task-list--done { opacity: 0.65; }

    /* ── Filter row ──────────────────────────────────────────────────────────── */
    .filter-row {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 0.75rem;
    }

    .search-wrap { position: relative; flex: 1; min-width: 140px; }

    .search-icon {
      position: absolute;
      left: 0.65rem;
      top: 50%;
      transform: translateY(-50%);
      color: #6b7280;
      pointer-events: none;
    }

    .search-input {
      width: 100%;
      padding: 0.55rem 0.75rem 0.55rem 2.1rem;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 8px;
      color: #111827;
      font-size: var(--fs-md);
      outline: none;
      box-sizing: border-box;
      font-family: inherit;
      transition: border-color 0.15s;
      &:focus { border-color: #1b5bd9; }
      &::placeholder { color: var(--muted); }
      &::-webkit-search-cancel-button { display: none; }
    }

    .filter-select {
      padding: 0.55rem 0.75rem;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 8px;
      color: #374151;
      font-size: var(--fs-md);
      outline: none;
      cursor: pointer;
      font-family: inherit;
      transition: border-color 0.15s;
      &:focus { border-color: #1b5bd9; }
    }

    .btn-clear-filter {
      padding: 0.5rem 0.75rem;
      background: transparent;
      border: 1.5px solid #e5e7eb;
      border-radius: 8px;
      color: #6b7280;
      font-size: var(--fs-md);
      cursor: pointer;
      white-space: nowrap;
      &:hover { border-color: #d1d5db; color: #374151; background: #f9fafb; }
    }

    /* ── State ───────────────────────────────────────────────────────────────── */
    .tasks-state {
      text-align: center;
      padding: 2.5rem 1rem;
      color: #6b7280;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      p { margin: 0; }
    }

    .tasks-state--error { color: #dc2626; }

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

    /* ── Task row ────────────────────────────────────────────────────────────── */
    .task-item {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.65rem 0.875rem;
      border-bottom: 1px solid #f1f5f9;
      transition: background 0.15s;
      &:last-child { border-bottom: none; }
      &:hover { background: #f8fafc; }
      &:hover .task-actions { opacity: 1; }
    }

    .task-item--done .task-title { text-decoration: line-through; color: #6b7280; }

    .task-check {
      width: 20px; height: 20px;
      border-radius: 50%;
      border: 2px solid #d1d5db;
      background: transparent;
      cursor: pointer;
      flex-shrink: 0;
      margin-top: 2px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      transition: background 0.15s, border-color 0.15s;
      &:not(.task-check--done):hover { border-color: #1b5bd9; background: #eff6ff; }
    }

    .task-check--done { background: #22c55e; border-color: #22c55e; }

    .task-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    .task-title   { color: #111827; font-size: var(--fs-lg); font-weight: 500; word-break: break-word; }
    .task-details { color: #6b7280; font-size: var(--fs-md); word-break: break-word; }
    .task-due     { font-size: var(--fs-sm); color: #6b7280; }
    .task-due--overdue { color: #dc2626; }

    .task-actions {
      display: flex;
      gap: 0.25rem;
      flex-shrink: 0;
      opacity: 0;
      transition: opacity 0.15s;
    }

    .task-btn {
      width: 28px; height: 28px;
      border-radius: 6px;
      border: none;
      background: #f1f5f9;
      color: #6b7280;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s;
      &:hover { background: #e5e7eb; color: #111827; }
      &:disabled { opacity: 0.4; cursor: default; }
    }

    .task-btn--delete:hover { background: #fee2e2; color: #dc2626; }

    /* ── Calendar grid ──────────────────────────────────────────────────────── */
    .cal-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));   /* equal columns; long titles ellipsize */
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      overflow: hidden;
      background: #fff;
      box-shadow: 0 4px 16px rgba(15,23,42,.08), 0 1px 4px rgba(15,23,42,.04);
    }

    .cal-dow {
      background: var(--navy-900);
      border-bottom: 1px solid rgba(255,255,255,.1);
      padding: 0.7rem 0;
      text-align: center;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: rgba(255,255,255,.9);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    .cal-dow--weekend {
      background: var(--navy-800);
    }

    .cal-cell {
      min-height: 88px;
      padding: 0.4rem 0.35rem 0.3rem;
      border-right: 1px solid #f1f5f9;
      border-bottom: 1px solid #f1f5f9;
      cursor: pointer;
      transition: background 0.15s;
      display: flex;
      flex-direction: column;
      gap: 3px;
      -webkit-tap-highlight-color: transparent;
      &:nth-child(7n) { border-right: none; }
      &:hover { background: #f8fafc; }
    }

    .cal-cell--weekend { background: #fafaf9; &:hover { background: #f5f5f4; } }
    .cal-cell--today   { background: #fff;    &:hover { background: #f8fafc; } }
    .cal-cell--other   { opacity: 0.35; pointer-events: none;
      /* Allow dot taps on adjacent-month cells so the day sheet can still open */
      .cal-dots { pointer-events: auto; }
    }

    .cal-cell__num {
      font-size: var(--fs-md);
      font-weight: 600;
      color: #374151;
      line-height: 1;
      margin-bottom: 2px;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .cal-cell__num--today {
      background: #1b5bd9;
      color: #fff;
      font-weight: 700;
      box-shadow: 0 2px 6px rgba(37,99,235,.4);
    }

    .cal-pill {
      font-size: var(--fs-xs);
      padding: 2px 5px;
      border-radius: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      cursor: pointer;
      font-weight: 500;
      line-height: 1.4;
      transition: filter 0.1s;
      &:hover { filter: brightness(0.93); }
    }
    .cal-pill__time { font-weight: 700; margin-right: .25em; font-variant-numeric: tabular-nums; }

    /* Colour = status (same meaning as the header reminders) */
    .pill-overdue  { background: #fde2e2; color: #b42318; font-weight: 600; }
    .pill-today    { background: #dbe7ff; color: #1e40af; font-weight: 600; }
    .pill-upcoming { background: #dcf5e6; color: #166534; }

    .cal-legend {
      display: flex; flex-wrap: wrap; gap: 0.35rem 1.1rem;
      list-style: none; margin: 0; padding: 0.6rem 1rem;
      font-size: var(--fs-sm); color: var(--muted);
      li { display: inline-flex; align-items: center; gap: 0.4rem; }
    }
    .cal-key { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .cal-key--overdue, .dot-overdue   { background: #dc2626; }
    .cal-key--today, .dot-today       { background: var(--brand); }
    .cal-key--upcoming, .dot-upcoming { background: #16a34a; }
    .cal-key--done, .dot-done         { background: #94a3b8; }
    .cal-key--interview, .dot-interview { background: #7c3aed; }

    /* Interviews from Job Applications (same purple as the "Interview scheduled" stage) */
    .pill-interview { background: #ede9fe; color: #5b21b6; font-weight: 600; }
    .pill-interview--needs-update { background: #f5f3ff; color: #5b21b6; font-style: italic; }
    .pill-interview--done { background: #f1f5f9; color: var(--muted); font-weight: 500; }
    .cal-iv {
      display: flex; align-items: center; gap: .75rem; width: 100%; text-align: left; cursor: pointer;
      padding: .7rem .85rem; border: 1px solid #ddd6fe; border-radius: 10px; background: #f5f3ff; color: #4c1d95; font: inherit;
      &:hover { background: #ede9fe; }
      svg { flex-shrink: 0; color: #7c3aed; }
    }
    .cal-iv--done { background: #fff; border-color: #e5e7eb; color: var(--muted); svg { color: var(--muted); } }
    .cal-iv__main { display: flex; flex-direction: column; gap: .15rem; min-width: 0; flex: 1; }
    .cal-iv__title { font-weight: 600; font-size: var(--fs-md); }
    .cal-iv__meta { font-size: var(--fs-sm); color: inherit; opacity: .85; }
    .cal-iv__flag { font-size: var(--fs-xs); font-weight: 600; color: #b42318; }

    .cal-pill--done {
      background: #f1f5f9;
      color: var(--muted);
      text-decoration: line-through;
      opacity: 0.75;
    }

    .cal-more {
      font-size: var(--fs-xs);
      font-weight: 600;
      color: #6b7280;
      background: #f1f5f9;
      border: 1px solid #e5e7eb;
      border-radius: 3px;
      padding: 1px 4px;
      width: fit-content;
      margin-top: 1px;
    }

    /* ── Calendar popover ───────────────────────────────────────────────────── */
    .cal-pop-backdrop {
      position: fixed;
      inset: 0;
      z-index: 199;
    }

    .cal-pop {
      position: fixed;
      z-index: 200;
      width: 272px;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: 0 12px 40px rgba(15,23,42,.18), 0 2px 8px rgba(15,23,42,.08);
      overflow: hidden;
      animation: popIn 0.14s ease;
    }

    @keyframes popIn {
      from { opacity: 0; transform: translateY(-6px) scale(0.97); }
      to   { opacity: 1; transform: none; }
    }

    .cal-pop__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.6rem 0.75rem 0.5rem;
      border-bottom: 1px solid #f1f5f9;
    }

    .cal-pop__status {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      font-size: var(--fs-xs);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #f59e0b;
      svg { color: #f59e0b; }
    }

    .cal-pop__status--done {
      color: #22c55e;
      svg { color: #22c55e; }
    }

    .cal-pop__close {
      width: 26px; height: 26px;
      display: flex; align-items: center; justify-content: center;
      background: transparent;
      border: none;
      border-radius: 6px;
      color: var(--muted);
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
      &:hover { background: #f1f5f9; color: #374151; }
    }

    .cal-pop__title {
      font-size: var(--fs-lg);
      font-weight: 600;
      color: #111827;
      margin: 0;
      padding: 0.5rem 0.75rem 0;
      line-height: 1.4;
      word-break: break-word;
    }

    .cal-pop__details {
      font-size: var(--fs-md);
      color: #6b7280;
      margin: 0;
      padding: 0.25rem 0.75rem 0;
      line-height: 1.5;
      word-break: break-word;
    }

    .cal-pop__due {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      font-size: var(--fs-md);
      color: #6b7280;
      margin: 0;
      padding: 0.25rem 0.75rem 0;
      svg { flex-shrink: 0; }
    }

    .cal-pop__due--overdue { color: #dc2626; svg { color: #dc2626; } }

    .cal-pop__actions {
      display: flex;
      gap: 0.5rem;
      padding: 0.6rem 0.75rem 0.75rem;
      margin-top: 0.1rem;
    }

    .cal-pop__btn {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      padding: 0.5rem 0.5rem;
      border-radius: 8px;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
      white-space: nowrap;
      border: 1.5px solid;
    }

    .cal-pop__btn--toggle {
      background: #f0fdf4;
      border-color: #bbf7d0;
      color: #15803d;
      &:hover { background: #dcfce7; border-color: #86efac; }
    }

    .cal-pop__btn--undo {
      background: #fff7ed;
      border-color: #fed7aa;
      color: #c2410c;
      &:hover { background: #ffedd5; border-color: #fdba74; }
    }

    .cal-pop__btn--edit {
      background: #eff6ff;
      border-color: #bfdbfe;
      color: #154ab5;
      &:hover { background: #dbeafe; border-color: #93c5fd; }
    }

    /* ── Pagination ──────────────────────────────────────────────────────────── */
    .pagination {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.5rem 0.75rem;
      background: #f8fafc;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      margin-top: 0.5rem;
    }

    .pagination__btn {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.35rem 0.75rem;
      background: #fff;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      color: #374151;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
      white-space: nowrap;
      &:hover:not(:disabled) { background: #eff6ff; border-color: #bfdbfe; color: #154ab5; }
      &:disabled { opacity: 0.4; cursor: default; }
    }

    .pagination__info {
      font-size: var(--fs-md);
      color: #6b7280;
      font-weight: 500;
      text-align: center;
    }

    /* ── View card (unified card for all three views) ──────────────────────── */
    .view-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 1px 4px rgba(15,23,42,.05);
    }

    .view-card__toolbar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.6rem 0.875rem;
      background: #f8fafc;
      border-bottom: 1px solid #e5e7eb;
      min-height: 44px;
      flex-wrap: wrap;
    }

    .view-card__footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.5rem 0.875rem;
      background: #f8fafc;
      border-top: 1px solid #e5e7eb;
    }

    .view-card__count {
      display: flex;
      align-items: center;
      gap: 0.3rem;
      font-size: var(--fs-xs);
      color: #6b7280;
      background: #f1f5f9;
      border: 1px solid #e5e7eb;
      border-radius: 20px;
      padding: 0.2rem 0.6rem;
      font-weight: 600;
      white-space: nowrap;
      svg { flex-shrink: 0; color: #22c55e; }
    }

    .view-card__info {
      font-size: var(--fs-md);
      color: #6b7280;
      font-weight: 500;
    }

    .vc-spacer { flex: 1; }

    .vc-page-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      width: 28px; height: 28px;
      background: #fff;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      color: #374151;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
      flex-shrink: 0;
      &:hover:not(:disabled) { background: #eff6ff; border-color: #bfdbfe; color: #154ab5; }
      &:disabled { opacity: 0.35; cursor: default; }
    }

    .vc-page-btn--wide {
      width: auto;
      padding: 0 0.65rem;
    }

    .vc-page-info {
      font-size: var(--fs-md);
      color: #6b7280;
      font-weight: 500;
      white-space: nowrap;
    }

    /* Week-group inside a plain view-card — dividers only (non-grid context) */
    .view-card > .week-group {
      margin-bottom: 0;
      border: none;
      border-top: 1px solid #f1f5f9;
      border-radius: 0;
      box-shadow: none;
      &:first-of-type { border-top: none; }
    }

    .view-card > .week-group .week-group__header {
      border-bottom: 1px solid #f1f5f9;
    }

    /* Cal-grid inside a view-card — card provides the border/shadow */
    .view-card .cal-grid {
      border: none;
      border-radius: 0;
      box-shadow: none;
    }

    /* Suppress tap highlight on all interactive calendar elements */
    .cal-grid * { -webkit-tap-highlight-color: transparent; }

    /* ── Agenda two-column grid ─────────────────────────────────────────────── */
    .groups-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
      padding: 1rem;
    }

    /* Week-groups inside groups-grid are standalone cards */
    .groups-grid .week-group {
      margin-bottom: 0;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      overflow: hidden;
      background: #fff;
      box-shadow: 0 1px 4px rgba(15,23,42,.04);
    }

    .groups-grid .week-group__header {
      background: #f8fafc;
      border-bottom: 1px solid #e5e7eb;
      padding: 0.6rem 0.875rem;
    }

    .groups-grid .week-group--overdue .week-group__header { background: #fff7ed; border-bottom-color: #fed7aa; }
    .groups-grid .week-group--today   .week-group__header { background: #eff6ff; border-bottom-color: #bfdbfe; }

    /* ── All Tasks two-column grid ──────────────────────────────────────────── */
    .task-list--grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
      padding: 1rem;
      list-style: none;
      margin: 0;
    }

    .task-list--grid > .task-item {
      border: 1px solid #e5e7eb;
      border-bottom: 1px solid #e5e7eb;
      border-radius: 10px;
      box-shadow: 0 1px 3px rgba(15,23,42,.03);
      background: #fff;
      align-items: flex-start;
      &:last-child { border-bottom: 1px solid #e5e7eb; }
      &:hover { background: #f8fafc; border-color: #d1d5db; }
    }

    /* Dot indicators: hidden on desktop (pills shown instead), shown on mobile */
    .cal-dots { display: none; }


    /* ── Tablet (≤768px) ─────────────────────────────────────────────────────── */
    @media (max-width: 768px) {
      .cal-cell     { min-height: 72px; padding: 0.35rem 0.25rem; }
      .cal-pill     { font-size: 0.6875rem; padding: 1px 4px; }
      .cal-more     { font-size: 0.6875rem; }
      .view-card__toolbar { flex-wrap: wrap; gap: 0.4rem; }
      .groups-grid  { grid-template-columns: 1fr; gap: 0.75rem; }
      .task-list--grid { grid-template-columns: 1fr; gap: 0.5rem; }
    }

    /* ── Mobile (≤480px) ─────────────────────────────────────────────────────── */
    @media (max-width: 480px) {
      .tasks-page   { padding: 0.875rem 1rem; }
      .task-actions { opacity: 1; }
      .search-wrap  { min-width: unset; }
      .view-toggle  { width: 100%; max-width: unset; }
      .view-tab     { flex: 1 1 0; min-width: 0; text-align: center; padding: 0.45rem 0.25rem; white-space: normal; line-height: 1.25; }
      .groups-grid, .task-list--grid { padding: 0.75rem; gap: 0.5rem; }

      /* ── Phone calendar: pinned month grid + agenda (Google Calendar style) ── */
      /* The card's overflow must be visible or the grid cannot stay pinned while scrolling. */
      .view-card--cal { overflow: visible; border: none; box-shadow: none; background: transparent; }
      .cal-pinned {
        position: sticky;
        top: var(--cal-pin-top, 0px);
        z-index: 20;
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 14px;
        overflow: hidden;
        /* the spread ring in the page colour hides agenda content scrolling past the rounded corners */
        box-shadow: 0 0 0 12px #f8fafc, 0 8px 18px -12px rgba(15, 23, 42, 0.35);
      }
      .cal-pinned .cal-grid { border: none; border-radius: 0; box-shadow: none; }
      .cal-dow {
        background: #fff;
        color: var(--muted);
        padding: 0.45rem 0 0.2rem;
        border-bottom: none;
        letter-spacing: 0.04em;
      }
      .cal-dow--weekend { color: var(--muted); }

      /* Flat grid: no lines, round date badges, dots underneath */
      .cal-cell,
      .cal-cell--weekend,
      .cal-cell--today {
        min-height: 46px;
        padding: 3px 0 4px;
        gap: 3px;
        align-items: center;
        border: none;
        background: #fff;
        touch-action: manipulation;
        &:hover { background: #fff; }
      }
      .cal-cell--has-tasks { cursor: pointer; }
      /* Faded days from the next/previous month stay tappable when they have tasks */
      .cal-cell--other.cal-cell--has-tasks { pointer-events: auto; }
      .cal-cell__num {
        width: 30px; height: 30px;
        border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: var(--fs-md);
        font-weight: 500;
      }
      .cal-cell--selected .cal-cell__num:not(.cal-cell__num--today) { background: var(--brand-100); color: var(--brand); font-weight: 600; }
      .cal-cell__num--today { background: var(--brand); color: #fff; }

      /* Text pills give way to dots on phones */
      .cal-pill, .cal-more { display: none; }
      .cal-dots {
        display: flex;
        justify-content: center;
        gap: 3px;
        min-height: 6px;
        pointer-events: none;     /* the whole day is one tap target */
      }
      .cal-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }

      /* Agenda under the grid */
      .cal-agenda { min-height: 70vh; padding-bottom: 1rem; }
      .cal-agenda__week {
        margin: 1.25rem 0 0.5rem 3.75rem;
        font-family: var(--font-sans);
        font-size: var(--fs-xs);
        font-weight: 600;
        letter-spacing: 0.06em;
        color: var(--muted);
      }
      .cal-agenda__day { display: flex; gap: 0.75rem; padding: 0.375rem 0; }
      .cal-agenda__date {
        width: 3rem;
        flex-shrink: 0;
        display: flex; flex-direction: column; align-items: center;
        gap: 2px;
        padding-top: 0.15rem;
      }
      .cal-agenda__dow { font-size: var(--fs-xs); font-weight: 600; letter-spacing: 0.04em; color: var(--muted); }
      .cal-agenda__num {
        width: 2.5rem; height: 2.5rem;
        border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: var(--fs-xl);
        font-weight: 500;
        color: var(--ink);
      }
      .cal-agenda__day.is-today .cal-agenda__dow { color: var(--brand); }
      .cal-agenda__day.is-today .cal-agenda__num { background: var(--brand); color: #fff; }
      .cal-agenda__day.is-active:not(.is-today) .cal-agenda__num { background: var(--brand-100); color: var(--brand); }
      .cal-agenda__items { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.5rem; }
      /* Arrived from the header bell: briefly mark the task. */
      .cal-agenda__card.is-flash { animation: task-flash 2.2s ease-out; }
      @keyframes task-flash {
        0%, 40% { box-shadow: 0 0 0 2px var(--brand); background: var(--brand-50); }
        100%    { box-shadow: 0 0 0 0 transparent; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cal-agenda__card.is-flash { animation: none; box-shadow: 0 0 0 2px var(--brand); }
      }
      .cal-agenda__card {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        padding: 0.75rem;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
        &:last-child { border-bottom: 1px solid #e5e7eb; }
        &:hover { background: #fff; }
      }
      /* Compact cards: the day column already shows the date, so only an overdue date is repeated */
      .cal-agenda__card .task-title   { font-size: var(--fs-base); line-height: 1.35; }
      .cal-agenda__card .task-details { font-size: var(--fs-md); line-height: 1.45; }
      .cal-agenda__card .task-due:not(.task-due--overdue) { display: none; }
      .cal-agenda__card .task-due--overdue { font-size: var(--fs-sm); }
      .cal-agenda__empty {
        display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
        padding: 0.625rem 0.75rem;
        border: 1px dashed #cbd5e1;
        border-radius: 10px;
        color: var(--muted);
        font-size: var(--fs-md);
      }
      .cal-agenda__add {
        flex-shrink: 0;
        padding: 0.375rem 0.625rem;
        border-radius: 8px;
        color: var(--brand);
        font-size: var(--fs-md);
        font-weight: 600;
        &:hover { background: var(--brand-50); }
      }
      .cal-agenda__none { text-align: center; padding: 2.5rem 1rem; color: var(--muted); }

      /* Popover: ignore computed x/y and render as bottom sheet */
      .cal-pop {
        left: 0.75rem !important;
        right: 0.75rem !important;
        bottom: 0.75rem !important;
        top: auto !important;
        width: auto !important;
        border-radius: 16px;
      }

      .month-nav__label { min-width: 110px; font-size: var(--fs-base); }
      .view-card__toolbar { gap: 0.35rem; padding: 0.5rem 0.75rem; }
      .view-card__footer  { padding: 0.4rem 0.75rem; }
      .search-wrap { min-width: unset; }
      .filter-select { flex: 1; min-width: 0; }
    }
  `],
})
export class WorkspaceTasksComponent implements OnInit, OnDestroy {
  tasks       = signal<UserTask[]>([]);
  loading     = signal(true);
  errorMsg    = signal('');
  showForm    = signal(false);
  editingTask = signal<UserTask | null>(null);
  saving      = signal(false);
  deletingId  = signal('');

  formTitle   = signal('');
  formDetails = signal('');
  formDueDate = signal('');
  formDueTime = signal('');
  formError   = signal('');

  minDate = computed(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  });

  // ── View mode ──────────────────────────────────────────────────────────────
  viewMode  = signal<ViewMode>('agenda');

  // ── Month navigation ───────────────────────────────────────────────────────
  viewYear  = signal(new Date().getFullYear());
  viewMonth = signal(new Date().getMonth());

  monthLabel = computed(() => `${MONTH_NAMES[this.viewMonth()]} ${this.viewYear()}`);

  isCurrentMonth = computed(() => {
    const now = new Date();
    return this.viewMonth() === now.getMonth() && this.viewYear() === now.getFullYear();
  });

  prevMonth(): void {
    this.calSelectedIso.set(null); this.calActiveIso.set(null);
    if (this.viewMonth() === 0) { this.viewMonth.set(11); this.viewYear.update(y => y - 1); }
    else { this.viewMonth.update(m => m - 1); }
  }

  nextMonth(): void {
    this.calSelectedIso.set(null); this.calActiveIso.set(null);
    if (this.viewMonth() === 11) { this.viewMonth.set(0); this.viewYear.update(y => y + 1); }
    else { this.viewMonth.update(m => m + 1); }
  }

  goToToday(): void {
    const now = new Date();
    this.viewYear.set(now.getFullYear());
    this.viewMonth.set(now.getMonth());
    if (this.isCompact()) this.selectCalDay(this.toISO(now));
  }


  // ── Calendar grid ──────────────────────────────────────────────────────────

  readonly calDayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  toISOPublic(year: number, month: number): string { return this.toISO(new Date(year, month, 1)); }

  private toISO(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  calendarDays = computed((): CalendarDay[] => {
    const year  = this.viewYear();
    const month = this.viewMonth();
    const todayISO = this.toISO(new Date());

    // First cell: Sunday of the week containing the 1st of the month
    const firstOfMonth = new Date(year, month, 1);
    const startOffset  = firstOfMonth.getDay(); // 0=Sun
    const gridStart    = new Date(year, month, 1 - startOffset);

    // Last cell: Saturday of the week containing the last day of the month
    const lastOfMonth = new Date(year, month + 1, 0);
    const endOffset   = 6 - lastOfMonth.getDay();
    const gridEnd     = new Date(year, month + 1, endOffset);

    const tasksByDate = new Map<string, UserTask[]>();
    for (const task of this.tasks()) {
      if (!task.dueDate) continue;
      const iso = task.dueDate.substring(0, 10);
      if (!tasksByDate.has(iso)) tasksByDate.set(iso, []);
      tasksByDate.get(iso)!.push(task);
    }

    const interviewsByDate = new Map<string, CalInterview[]>();
    for (const iv of this.interviews()) {
      interviewsByDate.set(iv.day, [...(interviewsByDate.get(iv.day) ?? []), iv]);
    }

    const days: CalendarDay[] = [];
    const cursor = new Date(gridStart);
    while (cursor <= gridEnd) {
      const iso = this.toISO(cursor);
      days.push({
        date: new Date(cursor),
        iso,
        isToday: iso === todayISO,
        isCurrentMonth: cursor.getMonth() === month,
        tasks: (tasksByDate.get(iso) ?? []).sort(byDayOrder),
        interviews: interviewsByDate.get(iso) ?? [],
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  });

  /** Calendar colour follows status, matching the header reminders and the legend. */
  calStatus(task: UserTask): 'done' | 'overdue' | 'today' | 'upcoming' {
    if (task.completed) return 'done';
    const iso = task.dueDate?.substring(0, 10);
    const today = this.toISO(new Date());
    if (iso && iso < today) return 'overdue';
    return iso === today ? 'today' : 'upcoming';
  }

  pillClasses(task: UserTask): string {
    const st = this.calStatus(task);
    return st === 'done' ? 'cal-pill cal-pill--done' : `cal-pill pill-${st}`;
  }

  dotColorClass(task: UserTask): string { return `cal-dot dot-${this.calStatus(task)}`; }

  /** Returns only the color class (no size class) — used by the day sheet dot. */
  monthTaskCount = computed(() => {
    const y = this.viewYear();
    const m = this.viewMonth();
    return this.tasks().filter(t => {
      if (!t.dueDate) return false;
      const d = new Date(t.dueDate.substring(0, 10) + 'T12:00:00');
      return d.getFullYear() === y && d.getMonth() === m;
    }).length;
  });

  openCreateOnDate(iso: string): void {
    const today = this.minDate();
    const dateToSet = iso >= today ? iso : today;
    this.editingTask.set(null);
    this.formTitle.set('');
    this.formDetails.set('');
    this.formDueDate.set(dateToSet);
    this.formDueTime.set('');
    this.formError.set('');
    this.showForm.set(true);
    this.revealForm();
  }

  // ── Calendar popover ────────────────────────────────────────────────────────

  calPopover = signal<{ taskId: string; x: number; y: number } | null>(null);

  calPopoverTask = computed(() => {
    const p = this.calPopover();
    if (!p) return null;
    return this.tasks().find(t => t._id === p.taskId) ?? null;
  });

  openCalPopover(event: MouseEvent, task: UserTask): void {
    this.openCalPopoverAt(event.currentTarget as HTMLElement, task);
  }

  private openCalPopoverAt(anchor: HTMLElement, task: UserTask): void {
    const rect = anchor.getBoundingClientRect();
    const popW = 272, popH = 200;
    const x = rect.left + popW > window.innerWidth  ? rect.right - popW : rect.left;
    const y = rect.bottom + popH > window.innerHeight ? rect.top - popH - 6 : rect.bottom + 6;
    this.calPopover.set({ taskId: task._id!, x, y });
  }

  closeCalPopover(): void { this.calPopover.set(null); }

  openEditFromPopover(task: UserTask): void {
    this.closeCalPopover();
    this.openEdit(task);
  }

  // ── Phone calendar: pinned month grid + agenda (Google Calendar style) ──────
  // On phone widths the grid shows dots; the agenda under it lists the month's tasks by day.
  // Tapping a day scrolls the agenda to it; scrolling the agenda moves the grid highlight.

  /** Phone layout (matches the CSS breakpoint where the grid switches to dots). */
  isCompact = signal(false);
  /** Height of the sticky site header — the pinned calendar sits right below it. */
  navHeight = signal(0);
  /** Day the learner tapped. An empty tapped day gets a "Nothing planned" row in the agenda. */
  calSelectedIso = signal<string | null>(null);
  /** Day at the top of the agenda while scrolling. */
  calActiveIso = signal<string | null>(null);
  calHighlightIso = computed(() => this.calActiveIso() ?? this.calSelectedIso());

  private compactMql?: MediaQueryList;
  private readonly onCompactChange = (e: MediaQueryListEvent) => { this.isCompact.set(e.matches); this.measureNav(); };
  private suppressScrollSyncUntil = 0;
  private scrollRaf = 0;

  monthAgenda = computed((): AgendaWeek[] => {
    const selected = this.calSelectedIso();
    const weeks = new Map<string, AgendaWeek>();
    for (const d of this.calendarDays()) {
      if (!d.isCurrentMonth || !(d.tasks.length || d.isToday || d.iso === selected)) continue;
      const start = new Date(d.date);
      start.setDate(start.getDate() - start.getDay());
      const key = this.toISO(start);
      if (!weeks.has(key)) weeks.set(key, { key, label: this.weekLabel(start), days: [] });
      weeks.get(key)!.days.push(d);
    }
    return [...weeks.values()];
  });

  private weekLabel(start: Date): string {
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' }).toUpperCase();
    return start.getMonth() === end.getMonth()
      ? `${month(start)} ${start.getDate()} – ${end.getDate()}`
      : `${month(start)} ${start.getDate()} – ${month(end)} ${end.getDate()}`;
  }

  dayLabel(day: CalendarDay): string {
    const n = day.tasks.length;
    const i = day.interviews.length;
    const date = day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    const parts = [n ? n + ' task' + (n === 1 ? '' : 's') : '', i ? i + ' interview' + (i === 1 ? '' : 's') : ''].filter(Boolean);
    return `${date}, ${parts.length ? parts.join(', ') : 'no tasks'}`;
  }

  /** Interviews take the first of the 3 pill slots in a day cell; tasks fill the rest. */
  taskSlots(day: CalendarDay): number { return Math.max(0, 3 - day.interviews.length); }

  interviewTitle(iv: CalInterview): string {
    const when = iv.time ? `${this.clock(iv.time)} · ` : '';
    const note = iv.state === 'needs-update' ? ' — log how it went' : iv.state === 'done' ? ' (done)' : '';
    return `${when}Interview with ${iv.company} · ${iv.jobTitle} · Round ${iv.roundIndex}${iv.type ? ' · ' + iv.type : ''}${note}`;
  }

  openInterview(iv: CalInterview): void {
    this.router.navigate(['/workspace/applications'], { queryParams: { app: iv.appId } });
  }

  weekdayShort(day: CalendarDay): string {
    return day.date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  }

  /** Desktop: a day opens the new-task form. Phone: it selects the day and scrolls the agenda to it. */
  onDayTap(day: CalendarDay): void {
    if (!this.isCompact()) { this.openCreateOnDate(day.iso); return; }
    if (!day.isCurrentMonth) {
      this.viewYear.set(day.date.getFullYear());
      this.viewMonth.set(day.date.getMonth());
    }
    this.selectCalDay(day.iso);
  }

  selectCalDay(iso: string): void {
    this.calSelectedIso.set(iso);
    this.calActiveIso.set(iso);
    this.suppressScrollSyncUntil = Date.now() + 900;   // ignore the scroll events our own scroll causes
    setTimeout(() => this.scrollAgendaTo(iso), 30);     // after the agenda row has rendered
  }

  private scrollAgendaTo(iso: string): void {
    const row = document.querySelector<HTMLElement>(`.cal-agenda__day[data-iso="${iso}"]`);
    if (!row) return;
    const top = window.scrollY + row.getBoundingClientRect().top - this.pinnedBottom() - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  /** Screen height covered at the top once the calendar is pinned: site header + month grid. */
  private pinnedBottom(): number {
    const pinned = document.querySelector<HTMLElement>('.cal-pinned');
    return this.navHeight() + (pinned?.getBoundingClientRect().height ?? 0);
  }

  private measureNav(): void {
    if (typeof document === 'undefined') return;
    this.navHeight.set(Math.round(document.querySelector<HTMLElement>('header.nav')?.getBoundingClientRect().height ?? 0));
  }

  @HostListener('window:resize')
  onResize(): void { this.measureNav(); }

  /** Keep the grid highlight on the day at the top of the agenda as the learner scrolls. */
  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (!this.isCompact() || this.viewMode() !== 'calendar' || this.scrollRaf) return;
    this.scrollRaf = requestAnimationFrame(() => {
      this.scrollRaf = 0;
      if (Date.now() < this.suppressScrollSyncUntil) return;
      const line = this.pinnedBottom() + 12;
      const agenda = document.querySelector<HTMLElement>('.cal-agenda');
      if (!agenda || agenda.getBoundingClientRect().top > line) {   // agenda not scrolled under the grid yet
        if (this.calActiveIso() !== null) this.calActiveIso.set(null);
        return;
      }
      let current: string | null = null;
      for (const row of Array.from(document.querySelectorAll<HTMLElement>('.cal-agenda__day'))) {
        if (row.getBoundingClientRect().bottom > line) { current = row.dataset['iso'] ?? null; break; }
      }
      if (current !== this.calActiveIso()) this.calActiveIso.set(current);
    });
  }

  /** The add/edit form sits above the pinned calendar — bring it into view when it opens. */
  private revealForm(): void {
    setTimeout(() => {
      const form = document.querySelector<HTMLElement>('.task-form-card');
      if (!form) return;
      const rect = form.getBoundingClientRect();
      if (rect.top < this.navHeight() || rect.top > window.innerHeight * 0.6) {
        window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - this.navHeight() - 12), behavior: 'smooth' });
      }
      form.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    }, 30);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.closeCalPopover(); }

  // ── Agenda view ────────────────────────────────────────────────────────────

  agendaGroups = computed((): AgendaGroup[] => {
    const todayISO = this.toISO(new Date());
    const byDate = new Map<string, UserTask[]>();

    for (const task of this.tasks()) {
      if (!task.dueDate) continue;
      const iso = task.dueDate.substring(0, 10);
      if (!byDate.has(iso)) byDate.set(iso, []);
      byDate.get(iso)!.push(task);
    }

    // Include all dated tasks — past (overdue) and upcoming — sorted ascending.
    // Past-due groups come first so users see what they've missed immediately.
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([iso, tasks]) => {
        const isOverdue = iso < todayISO;
        const isToday   = iso === todayISO;
        const d = new Date(iso + 'T12:00:00');
        const dateLabel = d.toLocaleDateString('en-US', {
          weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
        });
        const label = isToday
          ? `Today — Due ${dateLabel}`
          : isOverdue
            ? `Overdue — Due ${dateLabel}`
            : `Due ${dateLabel}`;
        return {
          iso,
          label,
          isOverdue,
          isToday,
          tasks: tasks.sort(byDayOrder),
        };
      });
  });

  // ── Agenda pagination ───────────────────────────────────────────────────────
  readonly AGENDA_PAGE_SIZE = 5;
  agendaPage = signal(0);

  agendaPageCount = computed(() =>
    Math.max(1, Math.ceil(this.agendaGroups().length / this.AGENDA_PAGE_SIZE))
  );

  pagedAgendaGroups = computed((): AgendaGroup[] => {
    const groups = this.agendaGroups();
    if (groups.length === 0) return [];
    const page  = Math.min(this.agendaPage(), this.agendaPageCount() - 1);
    return groups.slice(page * this.AGENDA_PAGE_SIZE, (page + 1) * this.AGENDA_PAGE_SIZE);
  });

  agendaRangeLabel = computed(() => {
    const total = this.agendaGroups().length;
    if (total === 0) return '';
    const page = Math.min(this.agendaPage(), this.agendaPageCount() - 1);
    const from = page * this.AGENDA_PAGE_SIZE + 1;
    const to   = Math.min((page + 1) * this.AGENDA_PAGE_SIZE, total);
    return `${from}–${to} of ${total} dates`;
  });

  // ── All-tasks filters ──────────────────────────────────────────────────────
  searchQuery  = signal('');
  filterStatus = signal<FilterStatus>('all');
  filterDue    = signal<FilterDue>('all');

  isFiltered = computed(() =>
    this.searchQuery().trim() !== '' || this.filterStatus() !== 'all' || this.filterDue() !== 'all'
  );

  filteredTasks = computed(() => {
    const q      = this.searchQuery().trim().toLowerCase();
    const status = this.filterStatus();
    const due    = this.filterDue();
    const today  = new Date(); today.setHours(0, 0, 0, 0);
    const in7    = new Date(today); in7.setDate(in7.getDate() + 7);

    return this.tasks().filter(t => {
      if (q && !t.title.toLowerCase().includes(q)) return false;
      if (status === 'pending'   && t.completed)   return false;
      if (status === 'completed' && !t.completed)  return false;
      if (due !== 'all') {
        if (!t.dueDate) return false;
        // Use local noon to avoid UTC-midnight off-by-one in negative-offset timezones.
        const d = new Date(t.dueDate.substring(0, 10) + 'T12:00:00');
        d.setHours(0, 0, 0, 0);
        if (due === 'overdue'   && !(d < today))                    return false;
        if (due === 'today'     && d.getTime() !== today.getTime()) return false;
        if (due === 'this-week' && !(d >= today && d <= in7))       return false;
      }
      return true;
    });
  });

  clearFilters(): void {
    this.searchQuery.set('');
    this.filterStatus.set('all');
    this.filterDue.set('all');
  }

  prevAgendaPage(): void { this.agendaPage.set(Math.max(0, this.agendaPage() - 1)); }
  nextAgendaPage(): void { this.agendaPage.set(Math.min(this.agendaPageCount() - 1, this.agendaPage() + 1)); }
  prevAllPage():    void { this.allPage.set(Math.max(0, this.allPage() - 1)); }
  nextAllPage():    void { this.allPage.set(Math.min(this.allPageCount() - 1, this.allPage() + 1)); }

  // ── All-tasks pagination ────────────────────────────────────────────────────
  readonly ALL_PAGE_SIZE = 10;
  allPage = signal(0);

  allPageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredTasks().length / this.ALL_PAGE_SIZE))
  );

  pagedFilteredTasks = computed(() => {
    const all  = this.filteredTasks();
    if (all.length === 0) return [];
    const page  = Math.min(this.allPage(), this.allPageCount() - 1);
    return all.slice(page * this.ALL_PAGE_SIZE, (page + 1) * this.ALL_PAGE_SIZE);
  });

  allRangeLabel = computed(() => {
    const total = this.filteredTasks().length;
    if (total === 0) return '';
    const page = Math.min(this.allPage(), this.allPageCount() - 1);
    const from = page * this.ALL_PAGE_SIZE + 1;
    const to   = Math.min((page + 1) * this.ALL_PAGE_SIZE, total);
    return `${from}–${to} of ${total} tasks`;
  });

  pending = computed(() => this.tasks().filter(t => !t.completed).length);
  done    = computed(() => this.tasks().filter(t =>  t.completed).length);

  constructor(
    private workspaceSvc: WorkspaceService,
    private toastSvc: ToastService,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    // Reset All Tasks page whenever a filter signal changes
    effect(() => {
      this.searchQuery(); this.filterStatus(); this.filterDue();
      this.allPage.set(0);
    }, { allowSignalWrites: true });

    // Lock body scroll while the calendar popover or day sheet is open
    effect(() => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = this.calPopover() ? 'hidden' : '';
      }
    });
  }

  ngOnInit(): void {
    const view = this.route.snapshot.queryParamMap.get('view');
    if (view === 'study' || view === 'agenda' || view === 'calendar' || view === 'all') {
      this.viewMode.set(view);
    }
    this.loadTasks();
    // Links from the header bell: ?view=calendar&date=YYYY-MM-DD&task=<id>. Subscribed (not a
    // snapshot) so it also works when the learner is already on this page.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(q => {
      const date = q.get('date');
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      this.pendingFocus = { date, taskId: q.get('task') };
      if (q.get('view') === 'calendar') this.viewMode.set('calendar');
      if (!this.loading()) this.applyFocus();
    });
    if (typeof window !== 'undefined') {
      this.compactMql = window.matchMedia('(max-width: 480px)');
      this.isCompact.set(this.compactMql.matches);
      this.compactMql.addEventListener('change', this.onCompactChange);
      this.measureNav();
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.flashTimer);
    this.compactMql?.removeEventListener('change', this.onCompactChange);
    if (this.scrollRaf) cancelAnimationFrame(this.scrollRaf);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  /** Interview rounds from Job Applications, shown alongside tasks on the calendar. */
  interviews = signal<CalInterview[]>([]);

  private loadInterviews(): void {
    // Optional extra: if applications fail to load, the calendar still shows tasks.
    this.workspaceSvc.getApplications().subscribe({
      next: (r) => this.interviews.set(buildCalendarInterviews(r.data ?? [], this.toISO(new Date()))),
      error: () => this.interviews.set([]),
    });
  }

  loadTasks(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.loadInterviews();
    this.workspaceSvc.getTasks().subscribe({
      next:  (r) => { this.tasks.set(r.data ?? []); this.loading.set(false); this.applyFocus(); },
      error: ()  => { this.errorMsg.set('Failed to load tasks.'); this.loading.set(false); },
    });
  }

  // ── Focus a day/task (links from the header bell) ───────────────────────────
  private destroyRef = inject(DestroyRef);
  private pendingFocus: { date: string; taskId: string | null } | null = null;
  flashTaskId = signal<string | null>(null);
  private flashTimer?: ReturnType<typeof setTimeout>;

  private applyFocus(): void {
    const focus = this.pendingFocus;
    if (!focus) return;
    this.pendingFocus = null;
    const [y, m] = focus.date.split('-').map(Number);
    this.viewYear.set(y);
    this.viewMonth.set(m - 1);
    this.calPopover.set(null);
    const task = focus.taskId ? this.tasks().find(t => t._id === focus.taskId) : undefined;

    const focusView = () => {
      if (this.isCompact()) {
        this.selectCalDay(focus.date);
        if (task) {
          clearTimeout(this.flashTimer);
          this.flashTaskId.set(task._id!);
          this.flashTimer = setTimeout(() => this.flashTaskId.set(null), 2400);
        }
      } else if (task) {
        const pill = document.querySelector<HTMLElement>(`.cal-grid [data-task-id="${CSS.escape(task._id!)}"]`)
          ?? document.querySelector<HTMLElement>(`.cal-grid .cal-cell[data-iso="${focus.date}"]`);   // >3 tasks that day: no pill
        // Instant (the site uses smooth scrolling) so the popover is measured where the pill ends up.
        pill?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        if (pill) this.openCalPopoverAt(pill, task);
      }
    };

    // Drop the one-off params first (so a refresh or a repeat click from the bell behaves normally).
    // That navigation scrolls the window to the top, so scroll/measure only after it has settled.
    this.router.navigate([], {
      relativeTo: this.route, replaceUrl: true,
      queryParams: { date: null, task: null }, queryParamsHandling: 'merge',
    }).finally(() => setTimeout(focusView, 120));
  }

  openCreate(): void {
    this.editingTask.set(null);
    this.formTitle.set('');
    this.formDetails.set('');
    this.formDueDate.set('');
    this.formDueTime.set('');
    this.formError.set('');
    this.showForm.set(true);
  }

  openEdit(task: UserTask): void {
    this.editingTask.set(task);
    this.formTitle.set(task.title);
    this.formDetails.set(task.details ?? '');
    this.formDueDate.set(task.dueDate ? task.dueDate.substring(0, 10) : '');
    this.formDueTime.set(task.dueTime ?? '');
    this.formError.set('');
    this.showForm.set(true);
    this.revealForm();
  }

  closeForm(): void { this.showForm.set(false); this.editingTask.set(null); }

  submit(): void {
    if (!this.formTitle().trim()) { this.formError.set('Title is required.'); return; }
    // Prevent new tasks (not edits) from being set to a past date
    if (!this.editingTask() && this.formDueDate() && this.formDueDate() < this.minDate()) {
      this.formError.set('Due date cannot be in the past.');
      return;
    }
    this.formError.set('');
    this.saving.set(true);
    const data = {
      title:   this.formTitle().trim(),
      details: this.formDetails() || undefined,
      dueDate: this.formDueDate() || undefined,
      // '' clears a time on edit; a time is dropped when there's no date.
      dueTime: this.formDueDate() ? this.formDueTime() : '',
    };
    const editing = this.editingTask();
    const req = editing
      ? this.workspaceSvc.updateTask(editing._id!, data)
      : this.workspaceSvc.createTask({ ...data, completed: false });

    req.subscribe({
      next: (r) => {
        const task = r.data!;
        if (editing) {
          this.tasks.update(list => list.map(t => t._id === task._id ? task : t));
        } else {
          this.tasks.update(list => [task, ...list]);
        }
        this.saving.set(false);
        this.closeForm();
        this.toastSvc.show(editing ? 'Task updated.' : 'Task created.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.formError.set(e?.error?.message || 'Failed to save task.');
      },
    });
  }

  toggleComplete(task: UserTask): void {
    this.workspaceSvc.updateTask(task._id!, { completed: !task.completed }).subscribe({
      next: (r) => this.tasks.update(list => list.map(t => t._id === r.data!._id ? r.data! : t)),
      error: () => this.toastSvc.show('Could not update task.', 'error'),
    });
  }

  deleteTask(task: UserTask): void {
    if (!confirm(`Delete "${task.title}"?`)) return;
    this.deletingId.set(task._id!);
    this.workspaceSvc.deleteTask(task._id!).subscribe({
      next: () => {
        this.tasks.update(list => list.filter(t => t._id !== task._id));
        this.deletingId.set('');
        this.toastSvc.show('Task deleted.', 'info');
      },
      error: () => { this.deletingId.set(''); this.toastSvc.show('Could not delete task.', 'error'); },
    });
  }

  /** Due dates are calendar days — never shift them by time zone (see core/utils/dates). */
  clock(hhmm: string | undefined): string { return formatClockTime(hhmm); }

  formatDate(dateStr: string): string {
    return formatCalendarDate(dateStr);
  }

  isOverdue(task: UserTask): boolean {
    if (!task.dueDate || task.completed) return false;
    const due = new Date(task.dueDate.substring(0, 10) + 'T12:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return due < today;
  }
}
