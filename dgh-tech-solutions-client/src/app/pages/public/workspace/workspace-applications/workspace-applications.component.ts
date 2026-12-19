import { Component, DestroyRef, OnInit, signal, computed, effect, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceService } from '../../../../core/services/workspace.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  AskedQuestion, JobApplication, InterviewRound, FollowUp, ApplicationStatus, INTERVIEW_ROUND_TYPES, InterviewRoundStatus, InterviewRoundType,
} from '../../../../core/models';
import { HighlightPipe } from '../../../../shared/pipes/highlight.pipe';
import { StatusPickerComponent } from './status-picker/status-picker.component';
import { OfferCelebrationComponent } from '../../../../shared/components/offer-celebration/offer-celebration.component';
import { OFFER_NEXT_STEPS, becameOffer, otherOpenApplications } from '../../../../core/utils/offer';
import { calendarDate, formatCalendarDate, formatTimestamp, startOfToday } from '../../../../core/utils/dates';
import { endedStageNote, isEndedStage } from '../../../../core/utils/application-stages';
import { localDay } from '../../../../core/utils/due-alerts';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { RoundQuestionsComponent } from './round-questions/round-questions.component';
import { QuestionsEditorComponent } from './questions-editor/questions-editor.component';
import { roundQuestions } from '../../../../core/utils/interview-questions';
import { CONTACT_METHODS, caretAfterFormat, contactFields, emailError, formatPhone, knownMethod, linkedinError, linkedinUrl, phoneError, telHref } from '../../../../core/utils/contact';
const ALL_STATUSES: ApplicationStatus[] = [
  'Preparing', 'Applied', 'Interview scheduled', 'Interviewed', 'Offer', 'Rejected', 'Withdrawn', 'No Response',
];

type FilterPeriod    = 'all' | 'week' | 'month' | 'year';
type FilterDateField = 'application' | 'interview';

/** Pause in typing before questions and answers save. */
export const ASKED_SAVE_DELAY_MS = 900;

/** Questions to send: blank ones dropped, text trimmed, empty answers left out. */
export function cleanAsked(list: AskedQuestion[]): AskedQuestion[] {
  return list
    .filter(q => q.question.trim())
    .map(q => ({ ...(q._id ? { _id: q._id } : {}), question: q.question.trim(), ...(q.answer?.trim() ? { answer: q.answer.trim() } : {}) }));
}

/** The local list with ids from the saved one (blank local questions were not sent, so they are skipped). */
export function withSavedIds(local: AskedQuestion[], saved: AskedQuestion[]): AskedQuestion[] {
  let k = 0;
  return local.map(q => {
    if (!q.question.trim()) return q;
    const id = saved[k++]?._id;
    return id && q._id !== id ? { ...q, _id: id } : q;
  });
}

@Component({
  selector: 'app-workspace-applications',
  standalone: true,
  imports: [IconComponent, FormsModule, HighlightPipe, OfferCelebrationComponent, StatusPickerComponent, RoundQuestionsComponent, QuestionsEditorComponent],
  template: `
    <div class="apps-page">

      <!-- ── List panel ───────────────────────────────────────────────────── -->
      <div class="apps-list-panel" [class.apps-list-panel--hidden]="mobileShowDetail()">
        <div class="apps-list-header">
          <div>
            <h1 class="apps-title">Job applications</h1>
            <p class="apps-subtitle">
              {{ filteredApplications().length }}
              @if (isFiltered()) { of {{ applications().length }} }
              tracked
            </p>
          </div>
          <button class="btn-add" (click)="openCreate()">+ New</button>
        </div>

        <!-- Search + filter row -->
        <div class="apps-filter-row">
          <div class="search-wrap">
            <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input class="search-input"
                   type="search"
                   placeholder="Company, title, job ID..."
                   [ngModel]="searchQuery()"
                   (ngModelChange)="searchQuery.set($event)" />
          </div>
          <select class="filter-select"
                  [ngModel]="filterStatus()"
                  (ngModelChange)="filterStatus.set($event)">
            <option value="all">All statuses</option>
            @for (s of allStatuses; track s) {
              <option [value]="s">{{ s }}</option>
            }
          </select>
          <select class="filter-select"
                  [ngModel]="filterPeriod()"
                  (ngModelChange)="filterPeriod.set($event)">
            <option value="all">All time</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="year">This year</option>
          </select>
          @if (filterPeriod() !== 'all') {
            <select class="filter-select filter-select--narrow"
                    [ngModel]="filterDateField()"
                    (ngModelChange)="filterDateField.set($event)">
              <option value="application">By app date</option>
              <option value="interview">By interview</option>
            </select>
          }
          @if (isFiltered()) {
            <button class="btn-clear" (click)="clearFilters()">Clear</button>
          }
        </div>

        @if (loading()) {
          <div class="apps-state">
            <div class="spinner"></div>
          </div>
        } @else if (errorMsg()) {
          <div class="apps-state apps-state--error">
            <p>{{ errorMsg() }}</p>
            <button class="btn-retry" (click)="loadApplications()">Try again</button>
          </div>
        } @else if (applications().length === 0) {
          <div class="apps-state">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="1.5" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            <p>No applications yet.</p>
          </div>
        } @else if (filteredApplications().length === 0) {
          <div class="apps-state">
            <p>No applications match your filters.</p>
            <button class="btn-retry" (click)="clearFilters()">Clear filters</button>
          </div>
        } @else {
          <ul class="apps-list">
            @for (app of filteredApplications(); track app._id) {
              <li class="apps-item" [attr.data-app-id]="app._id"
                  [class.apps-item--selected]="selected()?._id === app._id"
                  (click)="selectApp(app)">
                <div class="apps-item-main">
                  <span class="apps-item-company">
                    @for (seg of (app.company | highlight:searchQuery()); track $index) {
                      @if (seg.match) {<mark class="hl">{{ seg.text }}</mark>} @else {{{ seg.text }}}
                    }
                  </span>
                  <span class="apps-item-title">
                    @for (seg of (app.jobTitle | highlight:searchQuery()); track $index) {
                      @if (seg.match) {<mark class="hl">{{ seg.text }}</mark>} @else {{{ seg.text }}}
                    }
                  </span>
                  @if (app.jobId) {
                    <span class="apps-item-jobid">
                      @for (seg of (app.jobId | highlight:searchQuery()); track $index) {
                        @if (seg.match) {<mark class="hl">{{ seg.text }}</mark>} @else {{{ seg.text }}}
                      }
                    </span>
                  }
                </div>
                <span [class]="'status-badge status-badge--' + statusClass(app.status)">
                  {{ app.status }}
                </span>
              </li>
            }
          </ul>
        }
      </div>

      <!-- ── Detail panel ─────────────────────────────────────────────────── -->
      <div class="apps-detail-panel" [class.apps-detail-panel--visible]="mobileShowDetail()">

        @if (appFormOpen()) {
          <!-- Application create/edit form -->
          <div class="detail-card">
            <h2 class="detail-heading">{{ editingApp() ? 'Edit Application' : 'New application' }}</h2>
            <div class="form-grid">
              <div class="form-field">
                <label class="form-label">Company <span class="req">*</span></label>
                <input class="form-input" type="text" placeholder="Company name"
                       [value]="fCompany()" (input)="fCompany.set($any($event.target).value)" maxlength="200" />
              </div>
              <div class="form-field">
                <label class="form-label">Job title <span class="req">*</span></label>
                <input class="form-input" type="text" placeholder="Role you applied for"
                       [value]="fJobTitle()" (input)="fJobTitle.set($any($event.target).value)" maxlength="200" />
              </div>
              <div class="form-field">
                <label class="form-label">Job ID / Req #</label>
                <input class="form-input" type="text" placeholder="Optional"
                       [value]="fJobId()" (input)="fJobId.set($any($event.target).value)" maxlength="100" />
              </div>
              <div class="form-field">
                <label class="form-label">Status</label>
                <select class="form-input form-select"
                        [value]="fStatus()"
                        (change)="fStatus.set($any($event.target).value)">
                  @for (s of allStatuses; track s) {
                    <option [value]="s">{{ s }}</option>
                  }
                </select>
              </div>
              <div class="form-field">
                <label class="form-label" for="f-applied">Application date</label>
                <input id="f-applied" class="form-input" type="date"
                       [value]="fApplicationDate()" (input)="fApplicationDate.set($any($event.target).value)" />
                @if (fStatus() === 'Preparing') { <span class="form-hint">Add it when you send the application.</span> }
              </div>
              <!-- What else the chosen status needs -->
              @if (showInterviewField()) {
                <div class="form-field form-field--full">
                  <label class="form-label" for="f-interview">
                    @if (interviewRequired()) { Interview date <span class="req">*</span> } @else { Upcoming interview }
                  </label>
                  <div class="interview-when">
                    <input id="f-interview" class="form-input" type="date" aria-describedby="f-interview-hint" [min]="todayIso"
                           [value]="fInterviewDate()" (input)="fInterviewDate.set($any($event.target).value)" />
                    <input class="form-input" type="time" aria-label="Interview time (optional)"
                           [value]="fInterviewTime()" (input)="fInterviewTime.set($any($event.target).value)" [disabled]="!fInterviewDate()" />
                  </div>
                  <span class="form-hint" id="f-interview-hint">
                    @if (interviewRequired()) { Needed for this status, so the interview shows on your calendar and reminders. Time is optional. }
                    @else if (scheduledCount()) { {{ scheduledCount() }} interview{{ scheduledCount() === 1 ? ' is' : 's are' }} already scheduled. Add another date only for a new round. }
                    @else { Optional. Adds an interview round to your calendar and reminders. }
                  </span>
                </div>
              } @else {
                <div class="form-field form-field--full">
                  <p class="stage-note" role="status">{{ stageNote() }}</p>
                </div>
              }
              <div class="form-field form-field--full">
                <label class="form-label">Description / Job Posting</label>
                <textarea class="form-input form-textarea" rows="4" placeholder="Paste the job description..."
                          [value]="fDescription()" (input)="fDescription.set($any($event.target).value)" maxlength="5000"></textarea>
              </div>
              <div class="form-field form-field--full">
                <label class="form-label">Notes</label>
                <textarea class="form-input form-textarea" rows="3" placeholder="Private notes..."
                          [value]="fNotes()" (input)="fNotes.set($any($event.target).value)" maxlength="5000"></textarea>
              </div>
            </div>
            @if (formError()) { <p class="form-error">{{ formError() }}</p> }
            <div class="form-actions">
              <button class="btn-cancel" (click)="cancelAppForm()" [disabled]="saving()">Cancel</button>
              <button class="btn-save" (click)="submitApp()" [disabled]="saving()">
                {{ saving() ? 'Saving...' : editingApp() ? 'Save' : 'Create' }}
              </button>
            </div>
          </div>
        }

        @if (!appFormOpen() && selected()) {
          <div class="detail-scroll">
            <!-- Back button (mobile only) -->
            <button class="btn-back" (click)="mobileShowDetail.set(false)" aria-label="Back to list">
              <app-icon name="arrow-left" [size]="15" /> Back
            </button>

            <!-- Application header -->
            <div class="app-header-card">
              <div class="app-header-top">
                <div>
                  <h2 class="app-company">{{ selected()!.company }}</h2>
                  <p class="app-job-title">{{ selected()!.jobTitle }}</p>
                  @if (selected()!.jobId) {
                    <p class="app-job-id">Job ID: {{ selected()!.jobId }}</p>
                  }
                </div>
                <div class="app-header-actions">
                  <app-status-picker [value]="selected()!.status" [disabled]="statusSaving()" (changed)="updateStatus($event)" />
                  <button class="icon-btn" (click)="openEditApp()" aria-label="Edit application">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </button>
                  <button class="icon-btn icon-btn--danger" (click)="deleteApp()" aria-label="Delete application">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>
                  </button>
                </div>
              </div>
              @if (selected()!.status === 'Offer') {
                <!-- An offer is a milestone: keep the wish and the next steps with the application -->
                <div class="offer-panel">
                  <div class="offer-panel__head">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/></svg>
                    <div>
                      <p class="offer-panel__title">Offer received. Congratulations!</p>
                      <p class="offer-panel__wish">Wishing you a great start at {{ selected()!.company }}.</p>
                    </div>
                  </div>
                  <details class="offer-panel__steps">
                    <summary>Before you say yes</summary>
                    <ol>
                      @for (st of offerSteps; track st.title) { <li><strong>{{ st.title }}.</strong> {{ st.detail }}</li> }
                    </ol>
                    @if (otherOpenCount(selected()!._id); as n) {
                      <p class="offer-panel__note">{{ n }} other application{{ n === 1 ? ' is' : 's are' }} still in progress. Once you accept, mark {{ n === 1 ? 'it' : 'them' }} as Withdrawn so the reminders stop.</p>
                    }
                  </details>
                </div>
              }
              @if (selected()!.description) {
                <details class="app-desc-details">
                  <summary class="app-desc-summary">Job Description</summary>
                  <p class="app-desc-body">{{ selected()!.description }}</p>
                </details>
              }
              @if (selected()!.notes) {
                <div class="app-notes">
                  <span class="section-label">Notes</span>
                  <p class="app-notes-body">{{ selected()!.notes }}</p>
                </div>
              }
              @if (selected()!.applicationDate) {
                <p class="app-added">Applied {{ formatDate(selected()!.applicationDate!) }}</p>
              } @else {
                <p class="app-added">Added {{ formatStamp(selected()!.createdAt!) }}</p>
              }
            </div>

            <!-- Interview Rounds -->
            <div class="section-block">
              <div class="section-block-header">
                <h3 class="section-block-title">Interview rounds ({{ selected()!.interviewRounds.length }})</h3>
                @if (!isEnded(selected()!.status)) {
                  <button class="btn-add-sm" (click)="openAddRound()">+ Schedule round</button>
                }
              </div>

              @if (roundFormOpen()) {
                <div class="sub-form">
                  <h4 class="sub-form-heading">{{ roundFormTitle() }}</h4>
                  <div class="form-grid form-grid--2">
                    <div class="form-field">
                      <label class="form-label" for="r-date">Date <span class="req">*</span></label>
                      <input id="r-date" class="form-input" type="date" [value]="rDate()" (input)="rDate.set($any($event.target).value)" />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="r-time">Time <span class="form-hint">(optional)</span></label>
                      <input id="r-time" class="form-input" type="time" [value]="rTime()" (input)="rTime.set($any($event.target).value)" />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="r-type">Type</label>
                      <select id="r-type" class="form-input form-select" [value]="rType()" (change)="rType.set($any($event.target).value)">
                        <option value="">Not set</option>
                        @for (t of roundTypes; track t) { <option [value]="t" [selected]="t === rType()">{{ t }}</option> }
                      </select>
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="r-status">Status</label>
                      <select id="r-status" class="form-input form-select" [value]="rStatus()" (change)="rStatus.set($any($event.target).value)">
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Done</option>
                        <option value="cancelled">Canceled</option>
                      </select>
                    </div>

                    @if (rStatus() === 'completed') {
                      <div class="form-field">
                        <label class="form-label" for="r-diff">Difficulty <span class="req">*</span></label>
                        <select id="r-diff" class="form-input form-select" [value]="rDifficulty()" (change)="rDifficulty.set($any($event.target).value)">
                          <option value="" disabled>How hard was it?</option>
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </div>
                      <div class="form-field">
                        <label class="form-label" for="r-outcome">Outcome</label>
                        <input id="r-outcome" class="form-input" type="text" list="r-outcomes" placeholder="Passed, Not passed, Waiting to hear back"
                               [value]="rOutcome()" (input)="rOutcome.set($any($event.target).value)" />
                        <datalist id="r-outcomes"><option value="Passed"></option><option value="Not passed"></option><option value="Waiting to hear back"></option></datalist>
                      </div>
                      <div class="form-field form-field--full">
                        <label class="form-label" for="r-lessons">Lessons learned</label>
                        <input id="r-lessons" class="form-input" type="text" placeholder="What would you do differently?"
                               [value]="rLessons()" (input)="rLessons.set($any($event.target).value)" />
                      </div>
                      <div class="form-field form-field--full">
                        <app-questions-editor [(items)]="rAsked" [saveState]="askedTarget() ? askedSave() : 'off'"
                                              (edited)="onAskedEdited()" (focusout)="saveAsked()" (commit)="saveAsked()" (retry)="retryAsked()" />
                      </div>
                    } @else if (rStatus() === 'scheduled') {
                      <div class="form-field form-field--full">
                        <label class="form-label" for="r-q">Topics to prepare <span class="form-hint">(optional)</span></label>
                        <textarea id="r-q" class="form-input form-textarea" rows="3" placeholder="e.g. System design, React hooks, salary expectations"
                                  [value]="rQuestions()" (input)="rQuestions.set($any($event.target).value)"></textarea>
                      </div>
                    }
                  </div>
                  @if (subFormError()) { <p class="form-error">{{ subFormError() }}</p> }
                  <div class="form-actions">
                    <button class="btn-cancel" (click)="cancelRoundForm()">Cancel</button>
                    <button class="btn-save" (click)="submitRound()" [disabled]="saving()">
                      {{ saving() ? 'Saving...' : 'Save Round' }}
                    </button>
                  </div>
                </div>
              }

              @if (selected()!.interviewRounds.length === 0 && !roundFormOpen()) {
                <p class="empty-hint">No interview rounds recorded yet.</p>
              } @else {
                <div class="timeline">
                  @for (round of selected()!.interviewRounds; track round._id; let i = $index) {
                    <div class="timeline-item" [class.timeline-item--done]="round.status === 'completed'" [class.timeline-item--cancelled]="round.status === 'cancelled'">
                      <div class="timeline-dot"></div>
                      <div class="timeline-card">
                        <div class="timeline-header">
                          <span class="timeline-title">Round {{ i + 1 }}@if (round.type) { · {{ round.type }} }</span>
                          <span class="round-chip round-chip--{{ round.status === 'scheduled' && isPastRound(round) ? 'due' : (round.status || 'scheduled') }}">{{ roundStatusLabel(round) }}</span>
                          @if (round.difficulty && round.status === 'completed') {
                            <span class="diff-badge" [class]="'diff-badge--' + round.difficulty.toLowerCase()">{{ round.difficulty }}</span>
                          }
                          <div class="timeline-actions">
                            <button class="icon-btn-xs" (click)="openEditRound(round)" aria-label="Edit round">
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                            </button>
                            <button class="icon-btn-xs icon-btn-xs--danger" (click)="deleteRound(round)" aria-label="Delete round">
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>
                            </button>
                          </div>
                        </div>
                        <p class="timeline-date">{{ formatDate(round.date) }}@if (round.time) { · {{ round.time }} }</p>

                        @if (round.status === 'scheduled') {
                          @if (isPastRound(round)) {
                            <p class="round-due">This interview date has passed. How did it go?</p>
                          }
                          @if (round.questions) { <p class="timeline-meta"><strong>To prepare:</strong> {{ round.questions }}</p> }
                          @let saved = askedByRound().get(round._id!) ?? [];
                          @if (saved.length) {
                            <app-round-questions [questions]="saved" [editable]="cardEditable(round)" [saveState]="cardSaveFor(round)"
                                                 (answerChange)="onCardAnswer(round, $event)" (commit)="saveCard()" (retry)="retryCard()" />
                          }
                          <button class="btn-log" (click)="openLogRound(round)">{{ saved.length ? 'Finish logging' : 'Log how it went' }}</button>
                        } @else if (round.status === 'completed') {
                          @let asked = askedByRound().get(round._id!) ?? [];
                          @if (round.outcome) { <p class="timeline-meta"><strong>Outcome:</strong> {{ round.outcome }}</p> }
                          @if (round.lessonsLearned) { <p class="timeline-meta"><strong>Lessons:</strong> {{ round.lessonsLearned }}</p> }
                          @if (asked.length) {
                            <app-round-questions [questions]="asked" [editable]="cardEditable(round)" [saveState]="cardSaveFor(round)"
                                                 (answerChange)="onCardAnswer(round, $event)" (commit)="saveCard()" (retry)="retryCard()" />
                          }
                          @if (!asked.length && !round.outcome && !round.lessonsLearned) { <p class="timeline-meta">No notes yet.</p> }
                        }
                      </div>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Follow-Ups -->
            <div class="section-block">
              <div class="section-block-header">
                <h3 class="section-block-title">Follow-Ups ({{ selected()!.followUps.length }})</h3>
                <button class="btn-add-sm" (click)="openAddFollowUp()">+ Add</button>
              </div>

              @if (followUpFormOpen()) {
                <div class="sub-form">
                  <h4 class="sub-form-heading">{{ editingFollowUp() ? 'Edit Follow-Up' : 'Add Follow-Up' }}</h4>
                  <div class="form-grid form-grid--2">
                    <div class="form-field">
                      <label class="form-label" for="fu-date">Date <span class="req">*</span></label>
                      <input id="fu-date" class="form-input" type="date"
                             [value]="fuDate()" (input)="fuDate.set($any($event.target).value)" />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="fu-method">Contact method</label>
                      <select id="fu-method" class="form-input form-select" (change)="setFuMethod($any($event.target).value)">
                        <option value="" [selected]="!fuMethod()">Not set</option>
                        @for (m of fuMethodOptions(); track m) { <option [value]="m" [selected]="m === fuMethod()">{{ m }}</option> }
                      </select>
                    </div>
                    <div class="form-field" [class.form-field--full]="!fuFields().email && !fuFields().phone && !fuFields().linkedin">
                      <label class="form-label" for="fu-name">Recruiter name</label>
                      <input id="fu-name" class="form-input" type="text" autocomplete="off"
                             [value]="fuName()" (input)="fuName.set($any($event.target).value)" />
                    </div>
                    @if (fuFields().email) {
                      <div class="form-field">
                        <label class="form-label" for="fu-email">Recruiter email</label>
                        <input id="fu-email" class="form-input" type="email" inputmode="email" autocomplete="off" placeholder="name@company.com"
                               maxlength="200" [class.is-invalid]="fuEmailErr()" [attr.aria-invalid]="fuEmailErr() ? 'true' : null"
                               [attr.aria-describedby]="fuEmailErr() ? 'fu-email-err' : null"
                               [value]="fuEmail()" (input)="fuEmail.set($any($event.target).value)" (blur)="fuEmailTouched.set(true)" />
                        @if (fuEmailErr()) { <p id="fu-email-err" class="field-error">{{ fuEmailErr() }}</p> }
                      </div>
                    }
                    @if (fuFields().phone) {
                      <div class="form-field">
                        <label class="form-label" for="fu-phone">Recruiter phone</label>
                        <input id="fu-phone" class="form-input" type="tel" inputmode="tel" autocomplete="off" placeholder="(206) 555-0123"
                               maxlength="24" [class.is-invalid]="fuPhoneErr()" [attr.aria-invalid]="fuPhoneErr() ? 'true' : null"
                               [attr.aria-describedby]="fuPhoneErr() ? 'fu-phone-err' : 'fu-phone-hint'"
                               [value]="fuPhone()" (input)="onFuPhoneInput($event)" (blur)="fuPhoneTouched.set(true)" />
                        @if (fuPhoneErr()) { <p id="fu-phone-err" class="field-error">{{ fuPhoneErr() }}</p> }
                        @else { <p id="fu-phone-hint" class="field-hint">Outside the US and Canada, start with + and the country code.</p> }
                      </div>
                    }
                    @if (fuFields().linkedin) {
                      <div class="form-field">
                        <label class="form-label" for="fu-linkedin">Recruiter LinkedIn</label>
                        <input id="fu-linkedin" class="form-input" type="text" inputmode="url" autocomplete="off" spellcheck="false"
                               placeholder="linkedin.com/in/jane-doe" maxlength="300"
                               [class.is-invalid]="fuLinkedInErr()" [attr.aria-invalid]="fuLinkedInErr() ? 'true' : null"
                               [attr.aria-describedby]="fuLinkedInErr() ? 'fu-linkedin-err' : null"
                               [value]="fuLinkedIn()" (input)="fuLinkedIn.set($any($event.target).value)" (blur)="onFuLinkedInBlur()" />
                        @if (fuLinkedInErr()) { <p id="fu-linkedin-err" class="field-error">{{ fuLinkedInErr() }}</p> }
                      </div>
                    }
                    <div class="form-field form-field--full">
                      <label class="form-label">Notes</label>
                      <textarea class="form-input form-textarea" rows="3"
                                [value]="fuNotes()" (input)="fuNotes.set($any($event.target).value)"></textarea>
                    </div>
                    <div class="form-field">
                      <label class="form-label">Future Follow-Up Date</label>
                      <input class="form-input" type="date"
                             [value]="fuFutureDate()" (input)="fuFutureDate.set($any($event.target).value)" />
                    </div>
                  </div>
                  @if (subFormError()) { <p class="form-error">{{ subFormError() }}</p> }
                  <div class="form-actions">
                    <button class="btn-cancel" (click)="cancelFollowUpForm()">Cancel</button>
                    <button class="btn-save" (click)="submitFollowUp()" [disabled]="saving()">
                      {{ saving() ? 'Saving...' : 'Save Follow-Up' }}
                    </button>
                  </div>
                </div>
              }

              @if (selected()!.followUps.length === 0 && !followUpFormOpen()) {
                <p class="empty-hint">No follow-ups recorded yet.</p>
              } @else {
                <div class="followup-list">
                  @for (fu of sortedFollowUps(); track fu._id) {
                    <div class="followup-card">
                      <div class="followup-header">
                        <span class="followup-date">{{ formatDate(fu.date) }}</span>
                        @if (fu.contactMethod) {
                          <span class="followup-method">{{ fu.contactMethod }}</span>
                        }
                        @if (fu.futureFollowUpDate) {
                          <span class="followup-future">Follow up: {{ formatDate(fu.futureFollowUpDate) }}</span>
                        }
                        <div class="timeline-actions">
                          <button class="icon-btn-xs" (click)="openEditFollowUp(fu)" aria-label="Edit follow-up">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                          </button>
                          <button class="icon-btn-xs icon-btn-xs--danger" (click)="deleteFollowUp(fu)" aria-label="Delete follow-up">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>
                          </button>
                        </div>
                      </div>
                      @if (fu.recruiterName || fu.recruiterEmail || fu.recruiterPhone || fu.recruiterLinkedIn) {
                        <p class="followup-recruiter">
                          @if (fu.recruiterName) { <span>{{ fu.recruiterName }}</span> }
                          @if (fu.recruiterEmail) { <a [href]="'mailto:' + fu.recruiterEmail">{{ fu.recruiterEmail }}</a> }
                          @if (fu.recruiterPhone) { <a [href]="tel(fu.recruiterPhone)">{{ fu.recruiterPhone }}</a> }
                          @if (fu.recruiterLinkedIn) { <a [href]="fu.recruiterLinkedIn" target="_blank" rel="noopener noreferrer">LinkedIn profile</a> }
                        </p>
                      }
                      @if (fu.notes) { <p class="followup-notes">{{ fu.notes }}</p> }
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }

        @if (!appFormOpen() && !selected()) {
          <div class="detail-empty">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="1.5" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            @if (isFiltered() && applications().length > 0) {
              <p>No applications match your search or filters.</p>
              <button class="detail-empty__clear" (click)="clearFilters()">Clear filters</button>
            } @else {
              <p>No applications yet. Click <strong>+ New</strong> to create one.</p>
            }
          </div>
        }

      </div>
    </div>
    @if (celebrate(); as c) {
      <app-offer-celebration [company]="c.company" [jobTitle]="c.jobTitle" [otherOpen]="c.otherOpen" (closed)="celebrate.set(null)" />
    }
  `,
  styles: [`
    .apps-page {
      display: flex;
      height: 100%;
      min-height: calc(100vh - 160px);
    }

    /* ── List panel ─────────────────────────────────────────────────────────── */
    .apps-list-panel {
      width: 280px;
      flex-shrink: 0;
      border-right: 1px solid #e5e7eb;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #fff;
    }

    .apps-list-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 1rem 0.75rem;
      flex-shrink: 0;
    }

    .apps-title {
      font-size: var(--fs-lg);
      font-weight: 700;
      color: #111827;
      margin: 0 0 0.2rem;
    }

    .apps-subtitle {
      color: #6b7280;
      font-size: var(--fs-md);
      margin: 0;
    }

    .btn-add {
      padding: 0.45rem 0.875rem;
      background: #1b5bd9;
      color: #fff;
      border: 1.5px solid #1b5bd9;
      border-radius: 7px;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s;
    }

    .btn-add:hover { background: #154ab5; border-color: #154ab5; }

    .apps-state {
      text-align: center;
      padding: 3rem 1rem;
      color: #6b7280;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      p { margin: 0; font-size: var(--fs-base); }
    }
    .apps-state--error { color: #dc2626; }

    .spinner {
      width: 28px; height: 28px;
      border: 2px solid #e5e7eb;
      border-top-color: #1b5bd9;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .btn-retry {
      padding: 0.4rem 0.875rem;
      background: transparent;
      border: 1.5px solid #fca5a5;
      border-radius: 7px;
      color: #dc2626;
      cursor: pointer;
      font-size: var(--fs-md);
      transition: background 0.15s;
    }

    .btn-retry:hover { background: #fef2f2; }

    .apps-list {
      list-style: none;
      margin: 0;
      padding: 0 0.5rem 1rem;
      overflow-y: auto;
      flex: 1;
    }

    .apps-item {
      padding: 0.75rem 0.75rem;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      margin-bottom: 0.25rem;
      transition: background 0.15s;
    }

    .apps-item:hover { background: #f1f5f9; }
    .apps-item--selected { background: #eff6ff; }

    .apps-item-main { display: flex; flex-direction: column; gap: 0.15rem; }
    .apps-item-company { color: #111827; font-size: var(--fs-base); font-weight: 600; }
    .apps-item-title   { color: #6b7280; font-size: var(--fs-md); }
    .apps-item-jobid   { color: var(--muted); font-size: var(--fs-sm); }

    /* ── Search match highlight ─────────────────────────────────────────────── */
    mark.hl {
      background: #fef08a;
      color: #111827;
      border-radius: 2px;
      padding: 0 1px;
      font-weight: inherit;
      font-style: normal;
    }

    /* ── Status badges ──────────────────────────────────────────────────────── */
    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      font-size: var(--fs-xs);
      font-weight: 700;
      width: fit-content;
      background: #f1f5f9;
      color: #6b7280;
      border: none;
      cursor: default;
    }
    .status-badge--preparing    { background: #f1f5f9;  color: #475569; }
    .status-badge--applied      { background: #eff6ff;  color: #154ab5; }
    .status-badge--interviewing,
    .status-badge--interview-scheduled { background: #f5f3ff;  color: #6d28d9; }
    .status-badge--interviewed  { background: #eef2ff;  color: #4338ca; }
    .status-badge--offer        { background: #f0fdf4;  color: #166534; }
    .status-badge--rejected     { background: #fee2e2;  color: #991b1b; }
    .status-badge--withdrawn    { background: #f9fafb;  color: #6b7280; }
    .status-badge--no-response  { background: #f9fafb;  color: #6b7280; }


    /* ── Detail panel ───────────────────────────────────────────────────────── */
    .apps-detail-panel {
      flex: 1;
      min-width: 0;
      overflow-y: auto;
      background: #f8fafc;
    }

    .detail-scroll {
      padding: 1.25rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .btn-back {
      display: none;
      padding: 0.4rem 0.75rem;
      background: #fff;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      color: #374151;
      font-size: var(--fs-md);
      cursor: pointer;
      transition: background 0.15s;
    }

    .btn-back:hover { background: #f1f5f9; }

    .detail-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      gap: 1rem;
      color: #d1d5db;
      padding: 4rem;
      text-align: center;
      p { margin: 0; font-size: var(--fs-base); color: #6b7280; }
    }

    .detail-empty__clear {
      padding: 0.45rem 1rem;
      background: transparent;
      border: 1.5px solid #e5e7eb;
      border-radius: 8px;
      color: #374151;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
      &:hover { background: #f1f5f9; border-color: #d1d5db; }
    }

    /* ── Application header card ────────────────────────────────────────────── */
    .app-header-card, .detail-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.25rem 1.5rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .app-header-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.75rem;
      flex-wrap: wrap;
    }

    .app-company   { font-size: var(--fs-xl); font-weight: 700; color: #111827; margin: 0 0 0.2rem; }
    .app-job-title { color: #6b7280; font-size: var(--fs-lg); margin: 0 0 0.2rem; }
    .app-job-id    { color: #6b7280; font-size: var(--fs-md); margin: 0; }
    .app-added     { color: #6b7280; font-size: var(--fs-sm); margin: 0.75rem 0 0; }

    .app-header-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-shrink: 0;
    }

    .app-desc-details { margin: 0.75rem 0 0; }
    .app-desc-summary {
      cursor: pointer;
      font-size: var(--fs-md);
      color: #6b7280;
      user-select: none;
      transition: color 0.15s;
    }

    .app-desc-summary:hover { color: #374151; }

    .app-desc-body {
      color: #6b7280;
      font-size: var(--fs-md);
      margin: 0.5rem 0 0;
      white-space: pre-wrap;
      max-height: 240px;
      overflow-y: auto;
    }

    .app-notes { margin: 0.75rem 0 0; }
    .section-label {
      font-size: var(--fs-xs);
      letter-spacing: 0.08em;
      color: #6b7280;
      font-weight: 700;
      display: block;
      margin-bottom: 0.3rem;
    }
    .app-notes-body { color: #6b7280; font-size: var(--fs-md); margin: 0; white-space: pre-wrap; }

    /* ── Icon buttons ───────────────────────────────────────────────────────── */
    .icon-btn {
      width: 30px; height: 30px;
      border-radius: 7px;
      border: 1.5px solid #e5e7eb;
      background: #fff;
      color: #6b7280;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s, border-color 0.15s;
    }

    .icon-btn:hover { background: #f1f5f9; color: #111827; border-color: #d1d5db; }
    .icon-btn--danger:hover { background: #fef2f2; color: #dc2626; border-color: #fca5a5; }

    .icon-btn-xs {
      width: 22px; height: 22px;
      border-radius: 5px;
      border: 1px solid #e5e7eb;
      background: #fff;
      color: #6b7280;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s;
    }

    .icon-btn-xs:hover { background: #f1f5f9; color: #374151; }
    .icon-btn-xs--danger:hover { background: #fef2f2; color: #dc2626; border-color: #fca5a5; }

    /* ── Section blocks ─────────────────────────────────────────────────────── */
    .section-block {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.25rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .section-block-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 1rem;
    }

    .section-block-title {
      font-size: var(--fs-lg);
      font-weight: 600;
      color: #111827;
      margin: 0;
    }

    .btn-add-sm {
      padding: 0.35rem 0.75rem;
      background: #eff6ff;
      border: 1.5px solid #bfdbfe;
      border-radius: 7px;
      color: #154ab5;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
    }

    .btn-add-sm:hover { background: #dbeafe; }

    .empty-hint {
      color: #6b7280;
      font-size: var(--fs-md);
      margin: 0;
    }

    /* ── Timeline ───────────────────────────────────────────────────────────── */
    .timeline { display: flex; flex-direction: column; gap: 0; }

    .timeline-item {
      display: flex;
      gap: 1rem;
      position: relative;
    }

    .timeline-item:not(:last-child)::before {
      content: '';
      position: absolute;
      left: 7px;
      top: 20px;
      bottom: -8px;
      width: 2px;
      background: #e5e7eb;
    }

    .timeline-dot {
      width: 16px; height: 16px;
      border-radius: 50%;
      background: #eff6ff;
      border: 2px solid #1b5bd9;
      flex-shrink: 0;
      margin-top: 4px;
    }

    .timeline-card {
      flex: 1;
      background: #f8fafc;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 0.875rem 1rem;
      margin-bottom: 0.75rem;
    }

    .timeline-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
      flex-wrap: wrap;
    }

    .timeline-title   { font-size: var(--fs-md); font-weight: 600; color: var(--ink); }
    .timeline-date    { margin: .2rem 0 .35rem; font-size: var(--fs-sm); color: #6b7280; }
    .timeline-item--cancelled .timeline-card { opacity: .6; }
    .timeline-item--done .timeline-dot { background: #15803d; border-color: #15803d; }
    .round-chip { padding: .1rem .5rem; border-radius: 999px; font-size: var(--fs-xs); font-weight: 600; }
    .round-chip--scheduled { background: #eff6ff; color: #154ab5; }
    .round-chip--completed { background: #f0fdf4; color: #15803d; }
    .round-chip--cancelled { background: #f1f5f9; color: #5c6b80; }
    .round-chip--due { background: #fffbeb; color: #b45309; }
    .round-due { margin: .25rem 0 .5rem; padding: .45rem .6rem; border-radius: 6px; background: #fffbeb; color: #92400e; font-size: var(--fs-sm); font-weight: 500; }
    .btn-log {
      margin-top: .4rem; height: 32px; padding: 0 .8rem; border-radius: 6px; border: 1px solid var(--brand); background: #fff;
      color: var(--brand); font: inherit; font-size: var(--fs-sm); font-weight: 600; cursor: pointer;
    }
    .btn-log:hover { background: var(--brand-50); }
    .btn-log:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .timeline-actions { display: flex; gap: 0.25rem; margin-left: auto; }

    .diff-badge {
      font-size: var(--fs-xs);
      font-weight: 700;
      padding: 0.15rem 0.5rem;
      border-radius: 20px;
      letter-spacing: 0.05em;
    }
    .diff-badge--easy   { background: #f0fdf4; color: #15803d; }
    .diff-badge--medium { background: #fefce8; color: #92400e; }
    .diff-badge--hard   { background: #fee2e2; color: #991b1b; }


    .timeline-meta {
      color: #6b7280;
      font-size: var(--fs-md);
      margin: 0.2rem 0 0;
      strong { color: #6b7280; font-weight: 600; }
    }

    /* ── Follow-ups ─────────────────────────────────────────────────────────── */
    .followup-list { display: flex; flex-direction: column; gap: 0.5rem; }

    .followup-card {
      background: #f8fafc;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 0.75rem 1rem;
    }

    .followup-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 0.4rem;
    }

    .followup-date     { font-size: var(--fs-md); color: #374151; font-weight: 500; }
    .followup-method   { font-size: var(--fs-sm); color: #1b5bd9; }
    .followup-future   { font-size: var(--fs-sm); color: #d97706; margin-left: auto; }

    .followup-recruiter {
      display: flex; flex-wrap: wrap; gap: .2rem 1rem;
      color: #6b7280;
      font-size: var(--fs-md);
      margin: 0 0 0.3rem;
      a { color: var(--brand); text-decoration: none; overflow-wrap: anywhere; }
      a:hover { text-decoration: underline; }
    }

    .followup-notes {
      color: #6b7280;
      font-size: var(--fs-md);
      margin: 0;
      white-space: pre-wrap;
    }

    /* ── Forms ──────────────────────────────────────────────────────────────── */
    .sub-form {
      background: #f8fafc;
      border: 1.5px solid #bfdbfe;
      border-radius: 10px;
      padding: 1rem;
      margin-bottom: 1rem;
    }

    .sub-form-heading {
      font-size: var(--fs-base);
      font-weight: 600;
      color: #111827;
      margin: 0 0 1rem;
    }

    .detail-heading {
      font-size: var(--fs-lg);
      font-weight: 700;
      color: #111827;
      margin: 0 0 1.25rem;
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.875rem;
    }

    .form-field { display: flex; flex-direction: column; }
    .form-field--full { grid-column: 1 / -1; }
    .offer-panel {
      margin-top: 1rem; padding: .9rem 1rem; border-radius: 10px; background: #f0fdf4; border: 1px solid #bbf7d0;
    }
    .offer-panel__head { display: flex; gap: .7rem; align-items: flex-start; svg { flex-shrink: 0; color: var(--success); margin-top: 1px; } }
    .offer-panel__title { margin: 0; font-weight: 700; color: #14532d; font-size: var(--fs-base); }
    .offer-panel__wish { margin: .15rem 0 0; color: #166534; font-size: var(--fs-md); }
    .offer-panel__steps {
      margin-top: .6rem; padding-left: calc(22px + .7rem);
      summary { cursor: pointer; font-size: var(--fs-md); font-weight: 600; color: #14532d; }
      ol { margin: .5rem 0 0; padding-left: 1.1rem; list-style: decimal; display: grid; gap: .35rem; font-size: var(--fs-md); color: var(--body); line-height: 1.5; }
      strong { color: var(--ink); font-weight: 600; }
    }
    .offer-panel__note { margin: .6rem 0 0; font-size: var(--fs-md); color: var(--body); }
    .interview-when { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 9rem); gap: .6rem; }
    .interview-when input:disabled { background: var(--surface-2); cursor: not-allowed; }
    .stage-note {
      margin: 0; padding: .65rem .85rem; border-radius: 8px; background: var(--surface); border: 1px solid var(--line);
      font-size: var(--fs-md); color: var(--body); line-height: 1.5;
    }

    .form-label {
      font-size: var(--fs-md);
      font-weight: 500;
      color: #6b7280;
      margin-bottom: 0.35rem;
    }

    .req { color: #dc2626; }

    .form-input {
      padding: 0.55rem 0.75rem;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 7px;
      color: #111827;
      font-size: var(--fs-md);
      outline: none;
      box-sizing: border-box;
      font-family: inherit;
      transition: border-color 0.15s, box-shadow 0.15s;
    }

    .form-input:focus { border-color: #1b5bd9; box-shadow: 0 0 0 3px rgba(37,99,235,.1); }
    .form-input::placeholder { color: var(--muted); }

    .form-textarea { resize: vertical; min-height: 80px; }
    .form-input.is-invalid { border-color: #dc2626; }
    .form-input.is-invalid:focus { box-shadow: 0 0 0 3px rgba(220, 38, 38, .12); }
    .field-error { margin: .3rem 0 0; font-size: var(--fs-sm); color: #b91c1c; }
    .field-hint { margin: .3rem 0 0; font-size: var(--fs-xs); color: var(--muted); }

    .form-error {
      color: #dc2626;
      font-size: var(--fs-md);
      margin: 0.5rem 0 0;
    }

    .form-actions {
      display: flex;
      gap: 0.75rem;
      justify-content: flex-end;
      margin-top: 1rem;
    }

    .btn-cancel {
      padding: 0.5rem 0.875rem;
      background: #fff;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      color: #374151;
      font-size: var(--fs-md);
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
    }

    .btn-cancel:hover { background: #f9fafb; border-color: #d1d5db; }
    .btn-cancel:disabled { opacity: 0.5; cursor: default; }

    .btn-save {
      padding: 0.5rem 1.125rem;
      background: #1b5bd9;
      border: 1.5px solid #1b5bd9;
      border-radius: 7px;
      color: #fff;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
    }

    .btn-save:not(:disabled):hover { background: #154ab5; border-color: #154ab5; }
    .btn-save:disabled { opacity: 0.6; cursor: default; }

    /* ── Filter row ─────────────────────────────────────────────────────────── */
    .apps-filter-row {
      display: flex;
      gap: 0.4rem;
      align-items: center;
      flex-wrap: wrap;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid #e5e7eb;
      background: #fff;
    }

    .search-wrap {
      position: relative;
      flex: 1;
      min-width: 150px;
    }

    .search-icon {
      position: absolute;
      left: 0.6rem;
      top: 50%;
      transform: translateY(-50%);
      color: #6b7280;
      pointer-events: none;
    }

    .search-input {
      width: 100%;
      padding: 0.5rem 0.6rem 0.5rem 2rem;
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-radius: 7px;
      color: #111827;
      font-size: var(--fs-md);
      outline: none;
      box-sizing: border-box;
      font-family: inherit;
      transition: border-color 0.15s;
    }

    .search-input:focus { border-color: #1b5bd9; }
    .search-input::placeholder { color: var(--muted); }
    .search-input::-webkit-search-cancel-button { display: none; }

    .filter-select {
      padding: 0.5rem 0.6rem;
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-radius: 7px;
      color: #374151;
      font-size: var(--fs-md);
      outline: none;
      cursor: pointer;
      font-family: inherit;
      transition: border-color 0.15s;
    }

    .filter-select:focus { border-color: #1b5bd9; }
    .filter-select--narrow { max-width: 130px; }

    .btn-clear {
      padding: 0.45rem 0.65rem;
      background: transparent;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      color: #6b7280;
      font-size: var(--fs-md);
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 0.15s, color 0.15s;
    }

    .btn-clear:hover { background: #f1f5f9; color: #374151; border-color: #d1d5db; }

    /* ── Mobile ─────────────────────────────────────────────────────────────── */
    /* Phones: 16px fields and selects (readable option lists, no iOS zoom on focus) */
    @media (max-width: 640px) {
      .form-input, .form-select, .filter-select, .search-input { font-size: 16px; }
      select option { font-size: 16px; color: var(--ink); background: #fff; font-weight: 400; }
    }

    @media (max-width: 768px) {
      .apps-page { flex-direction: column; }

      .apps-list-panel {
        width: 100%;
        border-right: none;
        border-bottom: 1px solid #e5e7eb;
        max-height: 50vh;
        overflow-y: auto;
      }
      .apps-list-panel--hidden { display: none; }

      .apps-detail-panel { display: none; }
      .apps-detail-panel--visible { display: block; }

      .btn-back { display: block; margin-bottom: 0.75rem; }

      .detail-scroll { padding: 1rem; }

      .form-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class WorkspaceApplicationsComponent implements OnInit {
  allStatuses = ALL_STATUSES;

  applications   = signal<JobApplication[]>([]);
  selected       = signal<JobApplication | null>(null);
  loading        = signal(true);
  errorMsg       = signal('');
  saving         = signal(false);
  statusSaving   = signal(false);
  mobileShowDetail = signal(false);

  // ── Filters ───────────────────────────────────────────────────────────────
  searchQuery      = signal('');
  filterStatus     = signal<ApplicationStatus | 'all'>('all');
  filterPeriod     = signal<FilterPeriod>('all');
  filterDateField  = signal<FilterDateField>('application');

  isFiltered = computed(() =>
    this.searchQuery().trim() !== '' ||
    this.filterStatus() !== 'all' ||
    this.filterPeriod() !== 'all'
  );

  filteredApplications = computed(() => {
    const q      = this.searchQuery().trim().toLowerCase();
    const status = this.filterStatus();
    const period = this.filterPeriod();
    const field  = this.filterDateField();

    let start: Date | null = null;
    if (period !== 'all') {
      const now = new Date();
      if (period === 'week') {
        start = new Date(); start.setDate(start.getDate() - 7);
      } else if (period === 'month') {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
      } else if (period === 'year') {
        start = new Date(now.getFullYear(), 0, 1);
      }
    }

    return this.applications().filter(app => {
      if (q && !app.company.toLowerCase().includes(q) &&
               !app.jobTitle.toLowerCase().includes(q) &&
               !(app.jobId ?? '').toLowerCase().includes(q)) return false;
      if (status !== 'all' && app.status !== status) return false;
      if (start) {
        if (field === 'application') {
          if (!app.applicationDate) return false;
          if (calendarDate(app.applicationDate)! < start) return false;
        } else {
          const hasRecent = app.interviewRounds.some(r => calendarDate(r.date)! >= start!);
          if (!hasRecent) return false;
        }
      }
      return true;
    });
  });

  clearFilters(): void {
    this.searchQuery.set('');
    this.filterStatus.set('all');
    this.filterPeriod.set('all');
    this.filterDateField.set('application');
  }

  // ── App form ──────────────────────────────────────────────────────────────
  appFormOpen      = signal(false);
  editingApp       = signal<JobApplication | null>(null);
  fCompany         = signal('');
  fJobTitle        = signal('');
  fJobId           = signal('');
  fApplicationDate = signal('');
  /** Optional: creates an interview round on save (see submitApp). */
  fInterviewDate = signal('');
  fInterviewTime = signal('');

  // ── Offer milestone ──────────────────────────────────────────────────────
  readonly offerSteps = OFFER_NEXT_STEPS;
  celebrate = signal<{ company: string; jobTitle: string; otherOpen: number } | null>(null);
  otherOpenCount(id?: string): number { return otherOpenApplications(this.applications(), id); }
  /** Celebrate once, when a save moves an application into Offer. */
  private maybeCelebrate(before: string | null | undefined, app: JobApplication): void {
    if (!becameOffer(before, app.status)) return;
    this.celebrate.set({ company: app.company, jobTitle: app.jobTitle, otherOpen: this.otherOpenCount(app._id) });
  }
  readonly todayIso = localDay(new Date());

  // The form adapts to the chosen status (see core/utils/application-stages).
  isEnded = isEndedStage;
  showInterviewField = computed(() => !isEndedStage(this.fStatus()));
  stageNote = computed(() => endedStageNote(this.fStatus()));
  /** Interviews already scheduled on the application being edited. */
  scheduledCount = computed(() => (this.editingApp()?.interviewRounds ?? []).filter(r => r.status === 'scheduled').length);
  /** "Interview scheduled" needs a date unless one is already scheduled. */
  interviewRequired = computed(() => this.fStatus() === 'Interview scheduled' && this.scheduledCount() === 0);
  fDescription     = signal('');
  fStatus          = signal<ApplicationStatus>('Preparing');
  fNotes           = signal('');
  formError        = signal('');

  // Interview round form
  roundFormOpen  = signal(false);
  editingRound   = signal<InterviewRound | null>(null);
  rDate          = signal('');
  rTime          = signal('');
  rType          = signal<InterviewRoundType | ''>('');
  rStatus        = signal<InterviewRoundStatus>('scheduled');
  rDifficulty    = signal<'Easy' | 'Medium' | 'Hard' | ''>('');
  rQuestions     = signal('');
  /** Questions asked (a completed round), each with an optional answer. */
  rAsked         = signal<AskedQuestion[]>([]);
  /** Each completed round's questions; rounds logged as text are read one per line. */
  readonly askedByRound = computed(() => {
    const draft = this.cardDraft();
    return new Map((this.selected()?.interviewRounds ?? []).map(r => [r._id!, draft && draft.roundId === r._id ? draft.list : roundQuestions(r)]));
  });

  // ── Answers added on the round card save as you type ──────────────────────
  /** Answers typed on a round card and not saved yet (shown at once, saved after a pause). */
  readonly cardDraft = signal<{ appId: string; roundId: string; list: AskedQuestion[] } | null>(null);
  readonly cardSave = signal<{ roundId: string; state: 'idle' | 'saving' | 'saved' | 'error' } | null>(null);
  private cardDirty = false;
  private cardInFlight = false;
  private cardTimer: ReturnType<typeof setTimeout> | undefined;

  /** A round being edited in the form is answered there, not on its card. */
  cardEditable(round: InterviewRound): boolean {
    return !(this.roundFormOpen() && this.editingRound()?._id === round._id);
  }

  cardSaveFor(round: InterviewRound): 'idle' | 'saving' | 'saved' | 'error' {
    const s = this.cardSave();
    return s && s.roundId === round._id ? s.state : 'idle';
  }

  onCardAnswer(round: InterviewRound, e: { index: number; answer: string }): void {
    const app = this.selected();
    if (!app?._id || !round._id) return;
    const draft = this.cardDraft();
    if (draft && draft.roundId !== round._id) this.saveCard();          // another round: save that one first
    const base = this.cardDraft()?.roundId === round._id ? this.cardDraft()!.list : roundQuestions(round);
    const list = base.map((q, k) => (k === e.index ? { ...q, answer: e.answer } : q));
    this.cardDraft.set({ appId: app._id, roundId: round._id, list });
    this.cardDirty = true;
    if (this.cardSave()?.state !== 'saving') this.cardSave.set({ roundId: round._id, state: 'idle' });
    clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => this.saveCard(), ASKED_SAVE_DELAY_MS);
  }

  retryCard(): void { this.cardDirty = true; this.saveCard(); }

  saveCard(): void {
    clearTimeout(this.cardTimer);
    const draft = this.cardDraft();
    if (!draft || !this.cardDirty || this.cardInFlight) return;
    this.cardDirty = false;
    this.cardInFlight = true;
    this.cardSave.set({ roundId: draft.roundId, state: 'saving' });
    const seq = ++this.roundWriteSeq;
    const round = this.applications().find(a => a._id === draft.appId)?.interviewRounds.find(r => r._id === draft.roundId);
    // A round logged as text keeps its questions in the list from now on.
    const legacyText = round && !round.askedQuestions?.length && round.status === 'completed' ? { questions: '' } : {};
    this.workspaceSvc.updateInterviewRound(draft.appId, draft.roundId, { askedQuestions: cleanAsked(draft.list), ...legacyText } as Partial<InterviewRound>).subscribe({
      next: (r) => {
        this.cardInFlight = false;
        const updated = r.data!;
        if (seq === this.roundWriteSeq) {
          this.applications.update(list => list.map(a => (a._id === updated._id ? updated : a)));
          if (this.selected()?._id === updated._id) this.selected.set(updated);
        }
        this.cardSave.set({ roundId: draft.roundId, state: this.cardDirty ? 'idle' : 'saved' });
        if (this.cardDirty) { this.saveCard(); return; }
        if (this.cardDraft() === draft) this.cardDraft.set(null);     // the saved round now shows the same answers
      },
      error: () => {
        this.cardInFlight = false;
        this.cardDirty = true;
        this.cardSave.set({ roundId: draft.roundId, state: 'error' });
      },
    });
  }
  rOutcome       = signal('');
  rLessons       = signal('');
  subFormError   = signal('');

  // Follow-up form
  followUpFormOpen  = signal(false);
  editingFollowUp   = signal<FollowUp | null>(null);
  fuDate            = signal('');
  fuMethod          = signal('');
  fuName            = signal('');
  fuEmail           = signal('');
  fuPhone           = signal('');
  fuEmailTouched    = signal(false);
  fuPhoneTouched    = signal(false);
  fuLinkedIn        = signal('');
  fuLinkedInTouched = signal(false);
  /** Save was pressed: every shown field shows its error. */
  fuSubmitted       = signal(false);
  /** Which recruiter fields the contact method uses. Hidden fields are not checked or sent. */
  readonly fuFields = computed(() => contactFields(this.fuMethod()));
  /** The list, plus an older free-text method being edited (so it is not lost). */
  readonly fuMethodOptions = computed<string[]>(() => {
    const m = this.fuMethod();
    return m && !(CONTACT_METHODS as readonly string[]).includes(m) ? [...CONTACT_METHODS, m] : [...CONTACT_METHODS];
  });
  readonly fuEmailErr = computed(() =>
    this.fuFields().email && (this.fuEmailTouched() || this.fuSubmitted()) ? emailError(this.fuEmail()) : null);
  readonly fuPhoneErr = computed(() =>
    this.fuFields().phone && (this.fuPhoneTouched() || this.fuSubmitted()) ? phoneError(this.fuPhone()) : null);
  readonly fuLinkedInErr = computed(() =>
    this.fuFields().linkedin && (this.fuLinkedInTouched() || this.fuSubmitted()) ? linkedinError(this.fuLinkedIn()) : null);
  readonly tel = telHref;
  fuNotes           = signal('');
  fuFutureDate      = signal('');

  sortedFollowUps = computed(() =>
    [...(this.selected()?.followUps ?? [])].sort((a, b) =>
      new Date(b.date).getTime() - new Date(a.date).getTime()
    )
  );

  constructor(
    private workspaceSvc: WorkspaceService,
    private toastSvc: ToastService,
  ) {
    /**
     * Keeps the selected application valid whenever the filtered list changes.
     *
     * - If the current selection is still in the filtered list → leave it alone.
     * - If not (filtered out, deleted, or nothing was selected) → pick the first item.
     * - If the list is empty (no matches) → clear selection so the empty state shows.
     * - While the application-create form is open `selected` is intentionally null;
     *   skip the auto-select so the form is not dismissed.
     */
    effect(() => {
      if (this.appFormOpen()) return;

      const filtered = this.filteredApplications();
      const current  = this.selected();

      // Current selection is still visible — nothing to do.
      if (current && filtered.some(a => a._id === current._id)) return;

      // Auto-select first, or clear when nothing matches.
      this.selected.set(filtered.length > 0 ? filtered[0] : null);
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.loadApplications();
    // Links from the header bell: ?app=<id> opens that application (also when already on this page).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(q => {
      // ?status=<stage> (from Insights) filters the list to that stage.
      const status = q.get('status');
      if (status && (ALL_STATUSES as readonly string[]).includes(status)) {
        this.filterStatus.set(status as ApplicationStatus);
        this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: { status: null }, queryParamsHandling: 'merge' });
      }
      const id = q.get('app');
      if (!id) return;
      this.pendingAppId = id;
      if (!this.loading()) this.applyFocus();
    });
  }

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private readonly saveOnLeave = this.destroyRef.onDestroy(() => { this.saveAsked(); this.saveCard(); });
  private pendingAppId: string | null = null;

  private applyFocus(): void {
    const id = this.pendingAppId;
    if (!id) return;
    this.pendingAppId = null;
    const app = this.applications().find(a => a._id === id);
    if (app) {
      this.clearFilters();          // a filter could hide it, and the list would auto-select another
      this.selectApp(app);
    }
    // Clearing the param scrolls the window to the top; reveal the list item after that.
    this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: { app: null }, queryParamsHandling: 'merge' })
      .finally(() => setTimeout(() => {
        if (app) document.querySelector(`.apps-list [data-app-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
      }, 120));
  }

  loadApplications(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.workspaceSvc.getApplications().subscribe({
      next:  (r) => { this.applications.set(r.data ?? []); this.loading.set(false); this.applyFocus(); },
      error: ()  => { this.errorMsg.set('Failed to load applications.'); this.loading.set(false); },
    });
  }

  selectApp(app: JobApplication): void {
    this.closeRoundForm();
    this.saveCard();
    this.selected.set(app);
    this.appFormOpen.set(false);
    this.followUpFormOpen.set(false);
    this.mobileShowDetail.set(true);
  }

  // ── Application form ───────────────────────────────────────────────────────

  openCreate(): void {
    this.editingApp.set(null);
    this.fCompany.set(''); this.fJobTitle.set(''); this.fJobId.set('');
    this.fApplicationDate.set('');
    this.fInterviewDate.set('');
    this.fInterviewTime.set('');
    this.fDescription.set(''); this.fStatus.set('Preparing'); this.fNotes.set('');
    this.formError.set('');
    this.appFormOpen.set(true);
    this.selected.set(null);
    this.mobileShowDetail.set(true);
  }

  openEditApp(): void {
    const app = this.selected()!;
    this.editingApp.set(app);
    this.fCompany.set(app.company);
    this.fJobTitle.set(app.jobTitle);
    this.fJobId.set(app.jobId ?? '');
    this.fApplicationDate.set(app.applicationDate ? app.applicationDate.substring(0, 10) : '');
    this.fInterviewDate.set('');
    this.fInterviewTime.set('');
    this.fDescription.set(app.description ?? '');
    this.fStatus.set(app.status);
    this.fNotes.set(app.notes ?? '');
    this.formError.set('');
    this.appFormOpen.set(true);
  }

  cancelAppForm(): void { this.appFormOpen.set(false); this.editingApp.set(null); }

  submitApp(): void {
    if (!this.fCompany().trim() || !this.fJobTitle().trim()) {
      this.formError.set('Company and job title are required.');
      return;
    }
    if (this.interviewRequired() && !this.fInterviewDate()) {
      this.formError.set('Add the interview date, or choose a different status.');
      return;
    }
    this.formError.set('');
    this.saving.set(true);
    const data: Partial<JobApplication> = {
      company: this.fCompany().trim(),
      jobTitle: this.fJobTitle().trim(),
      jobId: this.fJobId() || undefined,
      applicationDate: this.fApplicationDate() || undefined,
      description: this.fDescription() || undefined,
      status: this.fStatus(),
      notes: this.fNotes() || undefined,
    };
    const editing = this.editingApp();
    const req = editing
      ? this.workspaceSvc.updateApplication(editing._id!, data)
      : this.workspaceSvc.createApplication({ ...data, interviewRounds: [], followUps: [] });

    // Only offered while the status allows an upcoming interview.
    const interviewDate = this.showInterviewField() ? this.fInterviewDate() : '';
    const interviewTime = interviewDate ? this.fInterviewTime() : '';
    req.subscribe({
      next: (r) => {
        const app = r.data!;
        if (editing) {
          this.applications.update(list => list.map(a => a._id === app._id ? app : a));
          this.selected.set(app);
        } else {
          this.applications.update(list => [app, ...list]);
          this.selected.set(app);
        }
        this.maybeCelebrate(editing?.status ?? null, app);
        // "Upcoming interview date": add it as an interview round (unless that date is already logged).
        const alreadyLogged = !!interviewDate && app.interviewRounds.some(x => x.date?.substring(0, 10) === interviewDate);
        if (interviewDate && !alreadyLogged) {
          this.workspaceSvc.addInterviewRound(app._id!, { date: interviewDate, ...(interviewTime ? { time: interviewTime } : {}), status: 'scheduled', questions: '' }).subscribe({
            next: (rr) => {
              const updated = rr.data!;
              this.applications.update(list => list.map(a => a._id === updated._id ? updated : a));
              if (this.selected()?._id === updated._id) this.selected.set(updated);
              this.saving.set(false);
              this.cancelAppForm();
              this.toastSvc.show(`${editing ? 'Application updated' : 'Application created'} · interview added for ${this.formatDate(interviewDate)}.`, 'success');
            },
            error: () => {
              this.saving.set(false);
              this.cancelAppForm();
              this.toastSvc.show('Application saved, but the interview could not be added. Add it under Interview Rounds.', 'error');
            },
          });
          return;
        }
        this.saving.set(false);
        this.cancelAppForm();
        this.toastSvc.show(editing ? 'Application updated.' : 'Application created.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.formError.set(e?.error?.message || 'Failed to save.');
      },
    });
  }

  updateStatus(status: ApplicationStatus): void {
    const app = this.selected();
    if (!app || this.statusSaving()) return;
    this.statusSaving.set(true);
    this.workspaceSvc.updateApplication(app._id!, { status }).subscribe({
      next: (r) => {
        const updated = r.data!;
        this.selected.set(updated);
        this.applications.update(list => list.map(a => a._id === updated._id ? updated : a));
        this.statusSaving.set(false);
        this.maybeCelebrate(app.status, updated);
      },
      error: () => { this.statusSaving.set(false); this.toastSvc.show('Could not update status.', 'error'); },
    });
  }

  deleteApp(): void {
    const app = this.selected();
    if (!app || !confirm(`Delete application for "${app.jobTitle}" at "${app.company}"?`)) return;
    this.workspaceSvc.deleteApplication(app._id!).subscribe({
      next: () => {
        this.applications.update(list => list.filter(a => a._id !== app._id));
        this.selected.set(null);
        this.mobileShowDetail.set(false);
        this.toastSvc.show('Application deleted.', 'info');
      },
      error: () => this.toastSvc.show('Could not delete application.', 'error'),
    });
  }

  // ── Interview round form ───────────────────────────────────────────────────

  readonly roundTypes = INTERVIEW_ROUND_TYPES;
  /** 'schedule' (new), 'log' (after the interview) or 'edit'. */
  roundMode = signal<'schedule' | 'log' | 'edit'>('schedule');
  roundFormTitle(): string {
    return this.roundMode() === 'schedule' ? 'Schedule an interview' : this.roundMode() === 'log' ? 'Log how it went' : 'Edit round';
  }

  openAddRound(): void {
    this.editingRound.set(null);
    this.roundMode.set('schedule');
    this.fillRoundForm(null, 'scheduled');
  }

  openEditRound(round: InterviewRound): void {
    this.editingRound.set(round);
    this.roundMode.set('edit');
    this.fillRoundForm(round, round.status ?? 'scheduled');
  }

  /** After the interview: same round, switched to Done, ready for difficulty, questions and outcome. */
  openLogRound(round: InterviewRound): void {
    this.editingRound.set(round);
    this.roundMode.set('log');
    this.fillRoundForm(round, 'completed');
    if (round.status === 'scheduled') this.rQuestions.set('');   // "topics to prepare" aren't the questions asked
  }

  private fillRoundForm(round: InterviewRound | null, status: InterviewRoundStatus): void {
    const draft = this.cardDraft();
    if (round && draft && draft.roundId === round._id) {
      // Answers typed on the card are part of this round: start the form from them and save them.
      round = { ...round, askedQuestions: draft.list };
      this.saveCard();
    }
    this.rDate.set(round?.date?.substring(0, 10) ?? '');
    this.rTime.set(round?.time ?? '');
    this.rType.set(round?.type ?? '');
    this.rStatus.set(status);
    this.rDifficulty.set(round?.difficulty ?? '');
    this.rQuestions.set(round?.questions ?? '');
    this.rAsked.set(round ? roundQuestions(round).map(q => ({ ...q })) : []);
    this.askedTarget.set(round?._id && this.selected()?._id ? { appId: this.selected()!._id!, roundId: round._id } : null);
    this.askedSave.set('idle');
    this.askedDirty = false;
    this.rOutcome.set(round?.outcome ?? '');
    this.rLessons.set(round?.lessonsLearned ?? '');
    this.subFormError.set('');
    this.roundFormOpen.set(true);
    this.followUpFormOpen.set(false);
  }

  roundStatusLabel(round: InterviewRound): string {
    if (round.status === 'completed') return 'Done';
    if (round.status === 'cancelled') return 'Canceled';
    return this.isPastRound(round) ? 'Needs update' : 'Scheduled';
  }

  /** A scheduled round whose date is before today. */
  isPastRound(round: InterviewRound): boolean {
    const d = calendarDate(round.date);
    return !!d && d < startOfToday();
  }

  cancelRoundForm(): void { this.closeRoundForm(); this.editingRound.set(null); }

  /** Closing the form saves questions and answers typed since the last save. */
  private closeRoundForm(): void {
    this.saveAsked();
    this.askedTarget.set(null);
    this.roundFormOpen.set(false);
  }

  // ── Questions and answers save as you type ─────────────────────────────────
  // Only for a round that already exists (logging or editing it). A new round is saved by Save Round.

  /** The round whose questions are being edited, or null when there is nothing to save to yet. */
  readonly askedTarget = signal<{ appId: string; roundId: string } | null>(null);
  readonly askedSave = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  private askedDirty = false;
  private askedInFlight = false;
  private askedTimer: ReturnType<typeof setTimeout> | undefined;
  /** Save Round was pressed while a save was running: it runs when that save ends. */
  private submitWhenSaved = false;
  /** Bumped by every write to a round, so an older reply never replaces a newer one on screen. */
  private roundWriteSeq = 0;

  /** A pause in typing saves; leaving the questions saves at once (focusout). */
  onAskedEdited(): void {
    if (!this.askedTarget()) return;
    this.askedDirty = true;
    if (this.askedSave() !== 'saving') this.askedSave.set('idle');
    clearTimeout(this.askedTimer);
    this.askedTimer = setTimeout(() => this.saveAsked(), ASKED_SAVE_DELAY_MS);
  }

  retryAsked(): void { this.askedDirty = true; this.saveAsked(); }

  saveAsked(): void {
    clearTimeout(this.askedTimer);
    const target = this.askedTarget();
    if (!target || !this.askedDirty) return;
    if (this.askedInFlight) return;               // runs again when the current save ends
    this.askedDirty = false;
    this.askedInFlight = true;
    this.askedSave.set('saving');
    const seq = ++this.roundWriteSeq;
    const local = this.rAsked();
    this.workspaceSvc.updateInterviewRound(target.appId, target.roundId, { askedQuestions: cleanAsked(local) } as Partial<InterviewRound>).subscribe({
      next: (r) => {
        this.askedInFlight = false;
        const updated = r.data!;
        if (seq === this.roundWriteSeq) {
          this.applications.update(list => list.map(a => (a._id === updated._id ? updated : a)));
          if (this.selected()?._id === updated._id) this.selected.set(updated);
        }
        // New questions get their ids, so later saves keep them (only when nothing changed meanwhile).
        if (!this.askedDirty && this.rAsked() === local && this.askedTarget()?.roundId === target.roundId) {
          const saved = updated.interviewRounds.find(x => x._id === target.roundId)?.askedQuestions ?? [];
          this.rAsked.set(withSavedIds(local, saved));
        }
        this.askedSave.set(this.askedDirty ? 'idle' : 'saved');
        this.afterAskedSave();
      },
      error: () => {
        this.askedInFlight = false;
        this.askedDirty = true;
        this.askedSave.set('error');
        // Save Round was waiting: it sends every question itself, so it goes ahead.
        if (this.submitWhenSaved) { this.submitWhenSaved = false; this.submitRound(); }
      },
    });
  }

  private afterAskedSave(): void {
    if (this.submitWhenSaved) { this.submitWhenSaved = false; this.submitRound(); return; }
    if (this.askedDirty && this.askedTarget()) this.saveAsked();
  }

  submitRound(): void {
    if (!this.rDate()) { this.subFormError.set('Choose the interview date.'); return; }
    if (this.rStatus() === 'completed' && !this.rDifficulty()) { this.subFormError.set('Choose how difficult it was.'); return; }
    this.subFormError.set('');
    // The form sends every question, so a pending autosave is not needed; a running one finishes first.
    clearTimeout(this.askedTimer);
    this.askedDirty = false;
    if (this.askedInFlight) { this.submitWhenSaved = true; this.saving.set(true); return; }
    this.roundWriteSeq++;
    this.saving.set(true);
    const done = this.rStatus() === 'completed';
    const data = {
      date: this.rDate(),
      time: this.rTime(),
      type: this.rType(),
      status: this.rStatus(),
      difficulty: done ? this.rDifficulty() : '',
      // Done: the questions asked go in the list (older text questions move into it).
      // Scheduled: the text is topics to prepare. Canceled: both stay as they were.
      questions: this.rStatus() === 'cancelled' ? (this.editingRound()?.questions ?? '') : done ? '' : this.rQuestions().trim(),
      ...(done ? { askedQuestions: cleanAsked(this.rAsked()) } : {}),
      outcome: done ? this.rOutcome().trim() : '',
      lessonsLearned: done ? this.rLessons().trim() : '',
    } as unknown as Partial<InterviewRound>;
    const app = this.selected()!;
    const editing = this.editingRound();
    const req = editing
      ? this.workspaceSvc.updateInterviewRound(app._id!, editing._id!, data)
      : this.workspaceSvc.addInterviewRound(app._id!, data);

    req.subscribe({
      next: (r) => {
        const updated = r.data!;
        this.selected.set(updated);
        this.applications.update(list => list.map(a => a._id === updated._id ? updated : a));
        this.saving.set(false);
        this.cancelRoundForm();
        const stage = updated.status !== app.status ? ` Status: ${updated.status}.` : '';
        this.toastSvc.show((this.roundMode() === 'log' ? 'Interview logged.' : 'Interview round saved.') + stage, 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.subFormError.set(e?.error?.message || 'Failed to save.');
      },
    });
  }

  deleteRound(round: InterviewRound): void {
    if (!confirm('Delete this interview round?')) return;
    const app = this.selected()!;
    this.workspaceSvc.deleteInterviewRound(app._id!, round._id!).subscribe({
      next: (r) => {
        const updated = r.data!;
        this.selected.set(updated);
        this.applications.update(list => list.map(a => a._id === updated._id ? updated : a));
        this.toastSvc.show('Round deleted.', 'info');
      },
      error: () => this.toastSvc.show('Could not delete round.', 'error'),
    });
  }

  // ── Follow-up form ─────────────────────────────────────────────────────────

  openAddFollowUp(): void {
    this.editingFollowUp.set(null);
    this.fuDate.set(''); this.fuMethod.set(''); this.fuName.set('');
    this.fuEmail.set(''); this.fuNotes.set(''); this.fuFutureDate.set('');
    this.fuPhone.set(''); this.fuLinkedIn.set(''); this.resetFuChecks();
    this.subFormError.set('');
    this.followUpFormOpen.set(true);
    this.closeRoundForm();
  }

  openEditFollowUp(fu: FollowUp): void {
    this.editingFollowUp.set(fu);
    this.fuDate.set(fu.date.substring(0, 10));
    this.fuMethod.set(knownMethod(fu.contactMethod, fu.recruiterEmail, fu.recruiterPhone, fu.recruiterLinkedIn));
    this.fuName.set(fu.recruiterName ?? '');
    this.fuEmail.set(fu.recruiterEmail ?? '');
    this.fuPhone.set(fu.recruiterPhone ? formatPhone(fu.recruiterPhone) : '');
    this.fuLinkedIn.set(fu.recruiterLinkedIn ?? '');
    this.resetFuChecks();
    this.fuNotes.set(fu.notes ?? '');
    this.fuFutureDate.set(fu.futureFollowUpDate ? fu.futureFollowUpDate.substring(0, 10) : '');
    this.subFormError.set('');
    this.followUpFormOpen.set(true);
    this.closeRoundForm();
  }

  cancelFollowUpForm(): void { this.followUpFormOpen.set(false); this.editingFollowUp.set(null); }

  private resetFuChecks(): void {
    this.fuEmailTouched.set(false);
    this.fuPhoneTouched.set(false);
    this.fuLinkedInTouched.set(false);
    this.fuSubmitted.set(false);
  }

  /** A new method shows its own fields; values typed in fields that hide stay until saving, then are left out. */
  setFuMethod(method: string): void {
    this.fuMethod.set(method);
    this.fuSubmitted.set(false);
  }

  /** Leaving the LinkedIn field shows its error, or tidies a good link into one clean form. */
  onFuLinkedInBlur(): void {
    this.fuLinkedInTouched.set(true);
    const clean = linkedinUrl(this.fuLinkedIn());
    if (clean) this.fuLinkedIn.set(clean);
  }

  /** Formats the phone number as it is typed, keeping the cursor after the same digit. */
  onFuPhoneInput(e: Event): void {
    const el = e.target as HTMLInputElement;
    const caret = el.selectionStart ?? el.value.length;
    const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
    const formatted = formatPhone(el.value);
    this.fuPhone.set(formatted);
    if (el.value !== formatted) {
      el.value = formatted;
      const pos = caretAfterFormat(formatted, digitsBefore);
      el.setSelectionRange(pos, pos);
    }
  }

  submitFollowUp(): void {
    if (!this.fuDate()) { this.subFormError.set('Date is required.'); return; }
    const shown = this.fuFields();
    this.fuSubmitted.set(true);
    const firstBad = shown.email && emailError(this.fuEmail()) ? 'fu-email'
      : shown.phone && phoneError(this.fuPhone()) ? 'fu-phone'
      : shown.linkedin && linkedinError(this.fuLinkedIn()) ? 'fu-linkedin' : null;
    if (firstBad) {
      this.subFormError.set('');
      document.getElementById(firstBad)?.focus();
      return;
    }
    this.subFormError.set('');
    this.saving.set(true);
    const isEdit = !!this.editingFollowUp();
    // Fields the method does not use are not sent; when editing, they are cleared instead.
    const contact = (show: boolean, value: string) => (show && value.trim()) || (isEdit ? '' : undefined);
    const data: Partial<FollowUp> = {
      date: this.fuDate(),
      contactMethod: this.fuMethod() || (isEdit ? '' : undefined),
      recruiterName: this.fuName() || undefined,
      recruiterEmail: contact(shown.email, this.fuEmail()),
      recruiterPhone: contact(shown.phone, this.fuPhone()),
      recruiterLinkedIn: contact(shown.linkedin, linkedinUrl(this.fuLinkedIn()) ?? ''),
      notes: this.fuNotes() || undefined,
      futureFollowUpDate: this.fuFutureDate() || undefined,
    };
    const app = this.selected()!;
    const editing = this.editingFollowUp();
    const req = editing
      ? this.workspaceSvc.updateFollowUp(app._id!, editing._id!, data)
      : this.workspaceSvc.addFollowUp(app._id!, data);

    req.subscribe({
      next: (r) => {
        const updated = r.data!;
        this.selected.set(updated);
        this.applications.update(list => list.map(a => a._id === updated._id ? updated : a));
        this.saving.set(false);
        this.cancelFollowUpForm();
        this.toastSvc.show('Follow-up saved.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.subFormError.set(e?.error?.message || 'Failed to save.');
      },
    });
  }

  deleteFollowUp(fu: FollowUp): void {
    if (!confirm('Delete this follow-up?')) return;
    const app = this.selected()!;
    this.workspaceSvc.deleteFollowUp(app._id!, fu._id!).subscribe({
      next: (r) => {
        const updated = r.data!;
        this.selected.set(updated);
        this.applications.update(list => list.map(a => a._id === updated._id ? updated : a));
        this.toastSvc.show('Follow-up deleted.', 'info');
      },
      error: () => this.toastSvc.show('Could not delete follow-up.', 'error'),
    });
  }

  // ── Utilities ──────────────────────────────────────────────────────────────

  /** Applied, interview and follow-up dates are calendar days (see core/utils/dates). */
  formatDate(dateStr: string | undefined): string {
    return formatCalendarDate(dateStr);
  }

  /** Real instants (createdAt) in the viewer's local time. */
  formatStamp(dateStr: string | undefined): string {
    return formatTimestamp(dateStr);
  }

  statusClass(status: ApplicationStatus): string {
    return status.toLowerCase().replace(/ /g, '-');
  }
}
