import { Component, OnInit, signal, computed } from '@angular/core';
import { StudyTrackService } from '../../../../core/services/study-track.service';
import { ToastService } from '../../../../core/services/toast.service';
import { StudyTrack, StudyTask, StudyTopic } from '../../../../core/models';
import { formatCalendarDate } from '../../../../core/utils/dates';

type FormType =
  | null
  | 'new-track' | 'edit-track'
  | 'new-topic' | 'edit-topic'
  | 'new-task'  | 'edit-task'
  | 'new-subtask';

interface FormCtx { trackId?: string; topicId?: string; taskId?: string; subId?: string; }

@Component({
  selector: 'app-workspace-study-track',
  standalone: true,
  imports: [],
  template: `
<div class="st-page">

  <!-- ══════════════════════════════════════════════════════════════════════
       TRACK LIST VIEW
       ══════════════════════════════════════════════════════════════════════ -->
  @if (view() === 'list') {
    <div class="st-header">
      <div>
        <h1 class="st-title">Study Tracks</h1>
        <p class="st-subtitle">{{ tracks().length }} track{{ tracks().length !== 1 ? 's' : '' }}
          @if (activeTrack()) { · <span class="active-label">Active: {{ activeTrack()!.name }}</span> }
        </p>
      </div>
      <button class="btn-primary" (click)="openNewTrack()"
              [disabled]="formType() !== null">+ New Track</button>
    </div>

    <!-- New / Edit track form -->
    @if (formType() === 'new-track' || formType() === 'edit-track') {
      <div class="st-form-card">
        <h3 class="form-heading">{{ formType() === 'edit-track' ? 'Edit Track' : 'New Learning Track' }}</h3>
        <div class="form-field">
          <label class="form-label">Track Name <span class="req">*</span></label>
          <input class="form-input" type="text" placeholder="e.g. AWS Solutions Architect"
                 [value]="formTitle()" (input)="formTitle.set($any($event.target).value)" maxlength="200" />
        </div>
        <div class="form-field">
          <label class="form-label">Description (optional)</label>
          <textarea class="form-input form-textarea" rows="2" placeholder="What is this track about?"
                    [value]="formDesc()" (input)="formDesc.set($any($event.target).value)" maxlength="1000"></textarea>
        </div>
        @if (formError()) { <p class="form-error">{{ formError() }}</p> }
        <div class="form-actions">
          <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
          <button class="btn-save" (click)="submitTrackForm()" [disabled]="saving()">
            {{ saving() ? 'Saving…' : formType() === 'edit-track' ? 'Save Changes' : 'Create Track' }}
          </button>
        </div>
      </div>
    }

    <!-- Loading / Error / Empty -->
    @if (loading()) {
      <div class="st-state"><div class="spinner"></div><p>Loading tracks…</p></div>
    } @else if (errorMsg()) {
      <div class="st-state st-state--error"><p>{{ errorMsg() }}</p></div>
    } @else if (tracks().length === 0 && formType() === null) {
      <div class="st-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="1.5" aria-hidden="true">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
        </svg>
        <p>No study tracks yet.</p>
        <button class="btn-primary" (click)="openNewTrack()">Create your first track</button>
      </div>
    } @else {
      <div class="tracks-grid">
        @for (track of pagedTracks(); track track._id) {
          <div class="track-card" [class.track-card--active]="track.isActive">
            @if (track.isActive) {
              <span class="track-card__active-badge">Active</span>
            }
            <div class="track-card__body" (click)="openDetail(track)">
              <h3 class="track-card__name">{{ track.name }}</h3>
              @if (track.description) {
                <p class="track-card__desc">{{ track.description }}</p>
              }
              <div class="track-card__meta">
                <span>{{ track.topics.length }} topic{{ track.topics.length !== 1 ? 's' : '' }}</span>
                <span>{{ countTasks(track) }} task{{ countTasks(track) !== 1 ? 's' : '' }}</span>
              </div>
              <div class="progress-bar-wrap">
                <div class="progress-bar-fill" [style.width.%]="track.progressPct"></div>
              </div>
              <span class="track-card__pct">{{ track.progressPct }}% complete</span>
            </div>
            <div class="track-card__footer">
              @if (!track.isActive) {
                <button class="btn-activate" (click)="activateTrack($event, track)">Set Active</button>
              }
              <button class="btn-icon btn-icon--edit" title="Edit track"
                      (click)="openEditTrack($event, track)">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn-icon btn-icon--delete" title="Delete track"
                      (click)="deleteTrack($event, track)"
                      [disabled]="deletingId() === track._id">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </div>
          </div>
        }
      </div>

      @if (trackPageCount() > 1) {
        <div class="tracks-pagination">
          <button class="tp-btn" (click)="prevTrackPage()" [disabled]="tracksPage() === 0">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            Prev
          </button>
          <span class="tp-info">{{ tracksPage() + 1 }} / {{ trackPageCount() }}</span>
          <button class="tp-btn" (click)="nextTrackPage()" [disabled]="tracksPage() >= trackPageCount() - 1">
            Next
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      }
    }
  }

  <!-- ══════════════════════════════════════════════════════════════════════
       TRACK DETAIL VIEW
       ══════════════════════════════════════════════════════════════════════ -->
  @if (view() === 'detail' && detailTrack()) {
    <!-- Detail header -->
    <div class="detail-header">
      <button class="btn-back" (click)="backToList()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
        All Tracks
      </button>
      <div class="detail-track-info">
        <div class="detail-track-title-row">
          <h1 class="detail-track-name">{{ detailTrack()!.name }}</h1>
          @if (detailTrack()!.isActive) {
            <span class="detail-active-badge">Active</span>
          } @else {
            <button class="btn-activate-sm" (click)="activateTrackDirect(detailTrack()!)">Set Active</button>
          }
        </div>
        @if (detailTrack()!.description) {
          <p class="detail-track-desc">{{ detailTrack()!.description }}</p>
        }
        <div class="detail-progress-row">
          <div class="detail-progress-bar-wrap">
            <div class="detail-progress-bar-fill" [style.width.%]="detailTrack()!.progressPct"></div>
          </div>
          <span class="detail-progress-pct">{{ detailTrack()!.progressPct }}%</span>
        </div>
        <p class="detail-meta">
          {{ detailTrack()!.topics.length }} topic{{ detailTrack()!.topics.length !== 1 ? 's' : '' }} ·
          {{ countTasks(detailTrack()!) }} task{{ countTasks(detailTrack()!) !== 1 ? 's' : '' }} ·
          {{ countDoneTasks(detailTrack()!) }} completed
        </p>
      </div>
      <div class="detail-header-actions">
        <button class="btn-icon btn-icon--edit" title="Edit track"
                (click)="openEditTrackDetail(detailTrack()!)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
      </div>
    </div>

    <!-- Edit track inline form (shown at top of detail) -->
    @if (formType() === 'edit-track' && formCtx().trackId === detailTrack()!._id) {
      <div class="st-form-card">
        <h3 class="form-heading">Edit Track</h3>
        <div class="form-field">
          <label class="form-label">Track Name <span class="req">*</span></label>
          <input class="form-input" type="text" [value]="formTitle()"
                 (input)="formTitle.set($any($event.target).value)" maxlength="200" />
        </div>
        <div class="form-field">
          <label class="form-label">Description</label>
          <textarea class="form-input form-textarea" rows="2" [value]="formDesc()"
                    (input)="formDesc.set($any($event.target).value)" maxlength="1000"></textarea>
        </div>
        @if (formError()) { <p class="form-error">{{ formError() }}</p> }
        <div class="form-actions">
          <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
          <button class="btn-save" (click)="submitTrackForm()" [disabled]="saving()">
            {{ saving() ? 'Saving…' : 'Save Changes' }}
          </button>
        </div>
      </div>
    }

    <!-- Topics -->
    <div class="topics-list">
      @for (topic of detailTrack()!.topics; track topic._id) {
        <div class="topic-panel" [class.topic-panel--expanded]="isTopicExpanded(topic._id!)">

          <!-- Topic header -->
          <div class="topic-header" (click)="toggleTopic(topic._id!)">
            <span class="topic-expand-icon" [class.open]="isTopicExpanded(topic._id!)">›</span>
            <span class="topic-title">{{ topic.title }}</span>
            @if (topic.description) {
              <span class="topic-desc-hint" (click)="$event.stopPropagation()">{{ topic.description }}</span>
            }
            <span class="topic-pct">{{ topic.progressPct }}%</span>
            <span class="topic-task-count">{{ topic.tasks.length }} task{{ topic.tasks.length !== 1 ? 's' : '' }}</span>
            <div class="topic-actions" (click)="$event.stopPropagation()">
              <button class="btn-icon btn-icon--edit" title="Edit topic"
                      (click)="openEditTopic(topic)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn-icon btn-icon--delete" title="Delete topic"
                      (click)="deleteTopic(topic)"
                      [disabled]="deletingId() === topic._id">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </div>
          </div>

          <!-- Topic progress bar (always visible) -->
          <div class="topic-progress-wrap">
            <div class="topic-progress-fill" [style.width.%]="topic.progressPct"></div>
          </div>

          <!-- Edit topic inline form -->
          @if (formType() === 'edit-topic' && formCtx().topicId === topic._id) {
            <div class="inline-form">
              <div class="form-field">
                <label class="form-label">Topic Title <span class="req">*</span></label>
                <input class="form-input" type="text" [value]="formTitle()"
                       (input)="formTitle.set($any($event.target).value)" maxlength="200" />
              </div>
              <div class="form-field">
                <label class="form-label">Description</label>
                <input class="form-input" type="text" [value]="formDesc()"
                       (input)="formDesc.set($any($event.target).value)" maxlength="1000" placeholder="Optional" />
              </div>
              @if (formError()) { <p class="form-error">{{ formError() }}</p> }
              <div class="form-actions">
                <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
                <button class="btn-save" (click)="submitTopicForm()" [disabled]="saving()">
                  {{ saving() ? 'Saving…' : 'Save' }}
                </button>
              </div>
            </div>
          }

          <!-- Tasks (shown when expanded) -->
          @if (isTopicExpanded(topic._id!)) {
            @if (topic.tasks.length === 0 && formType() !== 'new-task') {
              <p class="no-tasks-hint">No tasks yet. Add your first task below.</p>
            }

            <ul class="task-list">
              @for (task of sortedTasksOf(topic); track task._id) {
                <li class="task-row" [class.task-row--done]="task.completed">
                  <!-- Task header row -->
                  <div class="task-row__top">
                    <button class="task-check" [class.task-check--done]="task.completed"
                            (click)="toggleTask(topic, task)"
                            [attr.aria-label]="task.completed ? 'Mark incomplete' : 'Mark complete'">
                      @if (task.completed) {
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                      }
                    </button>
                    <span [class]="'priority-badge priority-badge--' + task.priority">{{ task.priority }}</span>
                    <span class="task-title" [class.done-text]="task.completed">{{ task.title }}</span>
                    @if (task.dueDate) {
                      <span class="task-due" [class.task-due--overdue]="isOverdue(task.dueDate)">
                        {{ formatDate(task.dueDate) }}
                      </span>
                    }
                    @if (task.estimateHours) {
                      <span class="task-est">{{ task.estimateHours }}h</span>
                    }
                    @if (task.subtasks.length > 0) {
                      <button class="btn-expand-subs" (click)="toggleTaskSubs(task._id!)"
                              [attr.aria-expanded]="isSubsExpanded(task._id!)">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                          @if (isSubsExpanded(task._id!)) {
                            <polyline points="18 15 12 9 6 15"/>
                          } @else {
                            <polyline points="6 9 12 15 18 9"/>
                          }
                        </svg>
                        {{ task.subtasks.length }}
                      </button>
                    }
                    <div class="task-actions">
                      <button class="btn-add-sub" title="Add subtask"
                              (click)="openAddSubtask(topic._id!, task._id!)">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      </button>
                      <button class="btn-icon btn-icon--edit" title="Edit task"
                              (click)="openEditTask(topic._id!, task)">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                      <button class="btn-icon btn-icon--delete" title="Delete task"
                              (click)="deleteTask(topic, task)"
                              [disabled]="deletingId() === task._id">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>
                      </button>
                    </div>
                  </div>

                  <!-- Task details row -->
                  @if (task.details) {
                    <p class="task-details">{{ task.details }}</p>
                  }

                  <!-- Edit task inline form -->
                  @if (formType() === 'edit-task' && formCtx().taskId === task._id) {
                    <div class="inline-form">
                      <div class="form-row">
                        <div class="form-field form-field--grow">
                          <label class="form-label">Title <span class="req">*</span></label>
                          <input class="form-input" type="text" [value]="formTitle()"
                                 (input)="formTitle.set($any($event.target).value)" maxlength="300" />
                        </div>
                        <div class="form-field">
                          <label class="form-label">Priority</label>
                          <select class="form-input form-select"
                                  [value]="formPriority()"
                                  (change)="formPriority.set($any($event.target).value)">
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                      </div>
                      <div class="form-row">
                        <div class="form-field form-field--grow">
                          <label class="form-label">Details</label>
                          <input class="form-input" type="text" [value]="formDesc()"
                                 (input)="formDesc.set($any($event.target).value)" maxlength="2000" placeholder="Optional" />
                        </div>
                        <div class="form-field">
                          <label class="form-label">Due Date</label>
                          <input class="form-input" type="date" [value]="formDue()"
                                 (input)="formDue.set($any($event.target).value)" />
                        </div>
                        <div class="form-field form-field--narrow">
                          <label class="form-label">Est. Hours</label>
                          <input class="form-input" type="number" min="0" step="0.5" placeholder="—"
                                 [value]="formEstimate()"
                                 (input)="formEstimate.set($any($event.target).value)" />
                        </div>
                      </div>
                      @if (formError()) { <p class="form-error">{{ formError() }}</p> }
                      <div class="form-actions">
                        <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
                        <button class="btn-save" (click)="submitTaskForm()" [disabled]="saving()">
                          {{ saving() ? 'Saving…' : 'Save' }}
                        </button>
                      </div>
                    </div>
                  }

                  <!-- Subtasks -->
                  @if (task.subtasks.length > 0 && isSubsExpanded(task._id!)) {
                    <ul class="subtask-list">
                      @for (sub of task.subtasks; track sub._id) {
                        <li class="subtask-row" [class.subtask-row--done]="sub.completed">
                          <button class="subtask-check" [class.subtask-check--done]="sub.completed"
                                  (click)="toggleSubtask(topic._id!, task._id!, sub._id!)">
                            @if (sub.completed) {
                              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                            }
                          </button>
                          <span class="subtask-title" [class.done-text]="sub.completed">{{ sub.title }}</span>
                          @if (sub.estimateHours) {
                            <span class="subtask-est">{{ sub.estimateHours }}h</span>
                          }
                          <button class="btn-icon btn-icon--delete btn-icon--sm" title="Delete subtask"
                                  (click)="deleteSubtask(topic._id!, task._id!, sub._id!)"
                                  [disabled]="deletingId() === sub._id">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>
                          </button>
                        </li>
                      }
                    </ul>
                  }

                  <!-- Add subtask form -->
                  @if (formType() === 'new-subtask' && formCtx().taskId === task._id) {
                    <div class="inline-form inline-form--subtask">
                      <div class="form-row">
                        <div class="form-field form-field--grow">
                          <input class="form-input" type="text" placeholder="Subtask title"
                                 [value]="formTitle()"
                                 (input)="formTitle.set($any($event.target).value)" maxlength="300" />
                        </div>
                        <div class="form-field form-field--narrow">
                          <input class="form-input" type="number" min="0" step="0.5" placeholder="Hours"
                                 [value]="formEstimate()"
                                 (input)="formEstimate.set($any($event.target).value)" />
                        </div>
                      </div>
                      @if (formError()) { <p class="form-error">{{ formError() }}</p> }
                      <div class="form-actions">
                        <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
                        <button class="btn-save" (click)="submitSubtaskForm()" [disabled]="saving()">
                          {{ saving() ? 'Adding…' : 'Add Subtask' }}
                        </button>
                      </div>
                    </div>
                  }
                </li>
              }
            </ul>

            <!-- Add task inline form -->
            @if (formType() === 'new-task' && formCtx().topicId === topic._id) {
              <div class="inline-form inline-form--task">
                <div class="form-row">
                  <div class="form-field form-field--grow">
                    <label class="form-label">Task Title <span class="req">*</span></label>
                    <input class="form-input" type="text" placeholder="What to study?"
                           [value]="formTitle()"
                           (input)="formTitle.set($any($event.target).value)" maxlength="300" />
                  </div>
                  <div class="form-field">
                    <label class="form-label">Priority</label>
                    <select class="form-input form-select"
                            [value]="formPriority()"
                            (change)="formPriority.set($any($event.target).value)">
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-field form-field--grow">
                    <label class="form-label">Details</label>
                    <input class="form-input" type="text" [value]="formDesc()"
                           (input)="formDesc.set($any($event.target).value)" maxlength="2000" placeholder="Optional notes" />
                  </div>
                  <div class="form-field">
                    <label class="form-label">Due Date</label>
                    <input class="form-input" type="date" [value]="formDue()"
                           (input)="formDue.set($any($event.target).value)" />
                  </div>
                  <div class="form-field form-field--narrow">
                    <label class="form-label">Est. Hours</label>
                    <input class="form-input" type="number" min="0" step="0.5" placeholder="—"
                           [value]="formEstimate()"
                           (input)="formEstimate.set($any($event.target).value)" />
                  </div>
                </div>
                @if (formError()) { <p class="form-error">{{ formError() }}</p> }
                <div class="form-actions">
                  <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
                  <button class="btn-save" (click)="submitTaskForm()" [disabled]="saving()">
                    {{ saving() ? 'Adding…' : 'Add Task' }}
                  </button>
                </div>
              </div>
            } @else {
              <button class="btn-add-row" (click)="openAddTask(topic._id!)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Add Task
              </button>
            }
          }
        </div>
      }

      <!-- Add topic form -->
      @if (formType() === 'new-topic') {
        <div class="inline-form inline-form--topic">
          <div class="form-field">
            <label class="form-label">Topic Title <span class="req">*</span></label>
            <input class="form-input" type="text" placeholder="e.g. Chapter 3: Databases"
                   [value]="formTitle()"
                   (input)="formTitle.set($any($event.target).value)" maxlength="200" />
          </div>
          <div class="form-field">
            <label class="form-label">Description</label>
            <input class="form-input" type="text" [value]="formDesc()"
                   (input)="formDesc.set($any($event.target).value)" maxlength="1000" placeholder="Optional" />
          </div>
          @if (formError()) { <p class="form-error">{{ formError() }}</p> }
          <div class="form-actions">
            <button class="btn-cancel" (click)="closeForm()" [disabled]="saving()">Cancel</button>
            <button class="btn-save" (click)="submitTopicForm()" [disabled]="saving()">
              {{ saving() ? 'Adding…' : 'Add Topic' }}
            </button>
          </div>
        </div>
      } @else {
        <button class="btn-add-topic" (click)="openAddTopic()">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Add Topic
        </button>
      }
    </div>
  }

</div>

<!-- ── Switch Track dialog ──────────────────────────────────────────────────── -->
@if (switchDialog()) {
  <div class="modal-backdrop" (click)="switchDialog.set(null)">
    <div class="modal" (click)="$event.stopPropagation()">
      <h3 class="modal__title">Switch Active Track?</h3>
      <p class="modal__body">
        You currently have <strong>{{ activeTrack()?.name }}</strong> set as your active track.
        Switch to <strong>{{ switchDialog()!.name }}</strong>?
      </p>
      <div class="modal__actions">
        <button class="modal__btn modal__btn--cancel" (click)="switchDialog.set(null)" [disabled]="saving()">Cancel</button>
        <button class="modal__btn modal__btn--confirm" (click)="confirmSwitch()" [disabled]="saving()">
          {{ saving() ? 'Switching…' : 'Switch Track' }}
        </button>
      </div>
    </div>
  </div>
}
  `,
  styles: [`
    .st-page {
      padding: 1.25rem 1.75rem;
    }

    /* ── Header ──────────────────────────────────────────────────────────────── */
    .st-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 1.25rem;
      flex-wrap: wrap;
    }

    .st-title { font-size: var(--fs-3xl); font-weight: 700; color: #0f172a; margin: 0 0 0.2rem; }
    .st-subtitle { color: #6b7280; font-size: var(--fs-base); margin: 0; }
    .active-label { color: #1b5bd9; font-weight: 600; }

    /* ── State (loading / empty / error) ─────────────────────────────────────── */
    .st-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.875rem;
      padding: 3rem 1rem;
      text-align: center;
    }

    .st-state p { color: #6b7280; font-size: var(--fs-base); margin: 0; }
    .st-state--error p { color: #dc2626; }

    .spinner {
      width: 32px; height: 32px;
      border: 3px solid #e5e7eb;
      border-top-color: #1b5bd9;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* ── Track list grid ─────────────────────────────────────────────────────── */
    .tracks-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 1.1rem;
    }

    @media (max-width: 700px) { .tracks-grid { grid-template-columns: 1fr; } }

    /* ── Track card ──────────────────────────────────────────────────────────── */
    .track-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 1px 4px rgba(15,23,42,.05);
      transition: box-shadow 0.2s, border-color 0.2s;
      position: relative;
      display: flex;
      flex-direction: column;
    }

    .track-card:hover { box-shadow: 0 4px 16px rgba(15,23,42,.1); border-color: #cbd5e1; }
    .track-card--active { border-color: #1b5bd9; }

    .track-card__active-badge {
      position: absolute;
      top: 10px; right: 10px;
      background: #1b5bd9;
      color: #fff;
      font-size: var(--fs-xs);
      font-weight: 700;
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .track-card__body {
      padding: 1.25rem 1.25rem 0.875rem;
      cursor: pointer;
      flex: 1;
    }

    .track-card__name {
      font-size: var(--fs-lg);
      font-weight: 700;
      color: #111827;
      margin: 0 0 0.3rem;
      padding-right: 3rem; /* avoid overlap with active badge */
    }

    .track-card__desc {
      font-size: var(--fs-md);
      color: #6b7280;
      margin: 0 0 0.75rem;
      line-height: 1.5;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .track-card__meta {
      display: flex;
      gap: 0.75rem;
      font-size: var(--fs-sm);
      color: var(--muted);
      margin-bottom: 0.75rem;
    }

    .progress-bar-wrap {
      height: 6px;
      background: #f1f5f9;
      border-radius: 999px;
      overflow: hidden;
      margin-bottom: 0.4rem;
    }

    .progress-bar-fill {
      height: 100%;
      background: #1b5bd9;
      border-radius: 999px;
      transition: width 0.4s ease;
    }

    .track-card__pct { font-size: var(--fs-xs); color: #6b7280; }

    .track-card__footer {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.6rem 1rem;
      border-top: 1px solid #f1f5f9;
      background: #fafafa;
    }

    /* ── Track form card ─────────────────────────────────────────────────────── */
    .st-form-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 1.25rem;
      margin-bottom: 1.25rem;
      box-shadow: 0 1px 4px rgba(15,23,42,.04);
    }

    .form-heading { font-size: var(--fs-lg); font-weight: 700; color: #111827; margin: 0 0 1rem; }

    /* ── Forms shared ─────────────────────────────────────────────────────────── */
    .form-field { display: flex; flex-direction: column; gap: 0.3rem; }
    .form-field--grow { flex: 1; min-width: 0; }
    .form-field--narrow { width: 90px; flex-shrink: 0; }

    .form-label { font-size: var(--fs-md); font-weight: 500; color: #6b7280; }
    .req { color: #dc2626; }

    .form-input {
      padding: 0.55rem 0.75rem;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 8px;
      color: #111827;
      font-size: var(--fs-base);
      outline: none;
      box-sizing: border-box;
      width: 100%;
      font-family: inherit;
      transition: border-color 0.15s, box-shadow 0.15s;
    }

    .form-input:focus { border-color: #1b5bd9; box-shadow: 0 0 0 3px rgba(37,99,235,.1); }
    .form-input::placeholder { color: var(--muted); }
    .form-textarea { resize: vertical; min-height: 60px; }
    .form-select { cursor: pointer; }

    .form-row {
      display: flex;
      gap: 0.75rem;
      align-items: flex-end;
      flex-wrap: wrap;
    }

    .form-error { color: #dc2626; font-size: var(--fs-md); margin: 0.25rem 0 0; }

    .form-actions {
      display: flex;
      gap: 0.5rem;
      justify-content: flex-end;
      margin-top: 0.5rem;
    }

    /* ── Inline forms ─────────────────────────────────────────────────────────── */
    .inline-form {
      padding: 0.875rem 1rem;
      background: #f8fafc;
      border-top: 1px solid #f1f5f9;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }

    .inline-form--topic {
      border-top: none;
      background: #fff;
      border: 1.5px dashed #e2e8f0;
      border-radius: 10px;
      margin-top: 0.5rem;
      padding: 1rem;
    }

    .inline-form--subtask {
      background: #f0f4ff;
      border-top: 1px dashed #bfdbfe;
      margin-left: 2rem;
    }

    /* ── Buttons ─────────────────────────────────────────────────────────────── */
    .btn-primary {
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
    }
    .btn-primary:not(:disabled):hover { background: #154ab5; border-color: #154ab5; }
    .btn-primary:disabled { opacity: 0.5; cursor: default; }

    .btn-save {
      padding: 0.5rem 1.1rem;
      background: #1b5bd9;
      color: #fff;
      border: 1.5px solid #1b5bd9;
      border-radius: 7px;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
    }
    .btn-save:not(:disabled):hover { background: #154ab5; }
    .btn-save:disabled { opacity: 0.5; cursor: default; }

    .btn-cancel {
      padding: 0.5rem 1rem;
      background: #fff;
      color: #374151;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
    }
    .btn-cancel:not(:disabled):hover { background: #f9fafb; border-color: #d1d5db; }
    .btn-cancel:disabled { opacity: 0.5; cursor: default; }

    .btn-activate {
      padding: 0.35rem 0.75rem;
      background: #eff6ff;
      color: #1b5bd9;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .btn-activate:hover { background: #dbeafe; }

    .btn-activate-sm {
      padding: 0.25rem 0.65rem;
      background: #eff6ff;
      color: #1b5bd9;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
    }
    .btn-activate-sm:hover { background: #dbeafe; }

    .btn-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px; height: 28px;
      background: none;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      color: var(--muted);
      transition: color 0.15s, background 0.15s;
      flex-shrink: 0;
      padding: 0;
    }
    .btn-icon--edit:hover { color: #1b5bd9; background: #eff6ff; }
    .btn-icon--delete:hover { color: #dc2626; background: #fef2f2; }
    .btn-icon--sm { width: 24px; height: 24px; }
    .btn-icon:disabled { opacity: 0.4; cursor: default; }

    .btn-add-sub {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px; height: 24px;
      background: none;
      border: none;
      border-radius: 5px;
      cursor: pointer;
      color: var(--muted);
      transition: color 0.15s, background 0.15s;
      flex-shrink: 0;
      padding: 0;
    }
    .btn-add-sub:hover { color: #1b5bd9; background: #eff6ff; }

    .btn-back {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      background: none;
      border: none;
      color: #1b5bd9;
      font-size: var(--fs-base);
      font-weight: 500;
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
    }
    .btn-back:hover { text-decoration: underline; }

    .btn-add-row {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.6rem 1rem;
      background: none;
      border: none;
      color: #6b7280;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      width: 100%;
      transition: color 0.15s, background 0.15s;
      border-radius: 0 0 10px 10px;
    }
    .btn-add-row:hover { color: #1b5bd9; background: #f8fafc; }

    .btn-add-topic {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      background: #fff;
      border: 1.5px dashed #e2e8f0;
      border-radius: 10px;
      color: #6b7280;
      font-size: var(--fs-base);
      font-weight: 500;
      cursor: pointer;
      width: 100%;
      margin-top: 0.5rem;
      transition: color 0.15s, border-color 0.15s, background 0.15s;
    }
    .btn-add-topic:hover { color: #1b5bd9; border-color: #bfdbfe; background: #f8fafc; }

    .btn-expand-subs {
      display: inline-flex;
      align-items: center;
      gap: 0.2rem;
      padding: 0.2rem 0.4rem;
      background: #f1f5f9;
      border: none;
      border-radius: 5px;
      color: #6b7280;
      font-size: var(--fs-md);
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .btn-expand-subs:hover { background: #e2e8f0; color: #374151; }

    /* ── Detail header ───────────────────────────────────────────────────────── */
    .detail-header {
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      margin-bottom: 1.25rem;
      flex-wrap: wrap;
    }

    .detail-track-info { flex: 1; min-width: 0; }

    .detail-track-title-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-bottom: 0.3rem;
    }

    .detail-track-name {
      font-size: var(--fs-3xl);
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }

    .detail-active-badge {
      background: #1b5bd9;
      color: #fff;
      font-size: var(--fs-xs);
      font-weight: 700;
      padding: 0.2rem 0.65rem;
      border-radius: 20px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .detail-track-desc {
      font-size: var(--fs-base);
      color: #6b7280;
      margin: 0 0 0.75rem;
    }

    .detail-progress-row {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      margin-bottom: 0.4rem;
    }

    .detail-progress-bar-wrap {
      flex: 1;
      max-width: 280px;
      height: 8px;
      background: #f1f5f9;
      border-radius: 999px;
      overflow: hidden;
    }

    .detail-progress-bar-fill {
      height: 100%;
      background: #1b5bd9;
      border-radius: 999px;
      transition: width 0.4s ease;
    }

    .detail-progress-pct {
      font-size: var(--fs-base);
      font-weight: 700;
      color: #1b5bd9;
      flex-shrink: 0;
    }

    .detail-meta { font-size: var(--fs-md); color: var(--muted); margin: 0; }

    .detail-header-actions {
      display: flex;
      gap: 0.4rem;
      flex-shrink: 0;
      padding-top: 0.25rem;
    }

    /* ── Topics list ─────────────────────────────────────────────────────────── */
    .topics-list {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }

    .topic-panel {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .topic-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.875rem 1rem;
      cursor: pointer;
      user-select: none;
      transition: background 0.15s;
    }
    .topic-header:hover { background: #f8fafc; }

    .topic-expand-icon {
      color: #6b7280;
      font-size: var(--fs-lg);
      line-height: 1;
      transition: transform 0.2s;
      display: inline-block;
      flex-shrink: 0;
    }
    .topic-expand-icon.open { transform: rotate(90deg); }

    .topic-title {
      font-size: var(--fs-lg);
      font-weight: 700;
      color: #111827;
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .topic-desc-hint {
      font-size: var(--fs-md);
      color: var(--muted);
      max-width: 200px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .topic-pct {
      font-size: var(--fs-xs);
      font-weight: 700;
      color: #1b5bd9;
      flex-shrink: 0;
    }

    .topic-task-count {
      font-size: var(--fs-xs);
      color: var(--muted);
      background: #f1f5f9;
      border: 1px solid #e5e7eb;
      padding: 0.1rem 0.5rem;
      border-radius: 20px;
      flex-shrink: 0;
    }

    .topic-actions {
      display: flex;
      gap: 0.1rem;
      flex-shrink: 0;
    }

    .topic-progress-wrap {
      height: 3px;
      background: #f1f5f9;
      overflow: hidden;
    }
    .topic-progress-fill {
      height: 100%;
      background: #1b5bd9;
      transition: width 0.4s ease;
    }

    .no-tasks-hint {
      padding: 0.875rem 1rem;
      font-size: var(--fs-md);
      color: var(--muted);
      text-align: center;
      margin: 0;
      border-top: 1px solid #f1f5f9;
    }

    /* ── Task list ───────────────────────────────────────────────────────────── */
    .task-list {
      list-style: none;
      margin: 0;
      padding: 0;
      border-top: 1px solid #f1f5f9;
    }

    .task-row {
      border-bottom: 1px solid #f8fafc;
    }
    .task-row:last-child { border-bottom: none; }

    .task-row__top {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.6rem 1rem;
      flex-wrap: wrap;
    }

    .task-row--done .task-row__top { opacity: 0.65; }

    .task-check {
      width: 20px; height: 20px;
      border: 2px solid #d1d5db;
      border-radius: 5px;
      background: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: border-color 0.15s, background 0.15s;
      padding: 0;
    }
    .task-check:hover { border-color: #1b5bd9; }
    .task-check--done { background: #1b5bd9; border-color: #1b5bd9; color: #fff; }

    .task-title {
      font-size: var(--fs-base);
      font-weight: 500;
      color: #111827;
      flex: 1;
      min-width: 120px;
    }
    .done-text { text-decoration: line-through; color: var(--muted); }

    .task-due {
      font-size: var(--fs-sm);
      color: #6b7280;
      flex-shrink: 0;
      white-space: nowrap;
    }
    .task-due--overdue { color: #dc2626; }

    .task-est {
      font-size: var(--fs-sm);
      color: var(--muted);
      background: #f1f5f9;
      padding: 0.1rem 0.4rem;
      border-radius: 4px;
      flex-shrink: 0;
    }

    .task-details {
      font-size: var(--fs-md);
      color: #6b7280;
      padding: 0 1rem 0.5rem 2.75rem;
      margin: 0;
      line-height: 1.5;
    }

    .task-actions {
      display: flex;
      gap: 0.1rem;
      flex-shrink: 0;
    }

    /* ── Priority badge ──────────────────────────────────────────────────────── */
    .priority-badge {
      font-size: var(--fs-xs);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 0.15rem 0.45rem;
      border-radius: 4px;
      flex-shrink: 0;
    }
    .priority-badge--low    { background: #f1f5f9; color: #64748b; }
    .priority-badge--medium { background: #fef3c7; color: #92400e; }
    .priority-badge--high   { background: #fee2e2; color: #991b1b; }

    /* ── Subtask list ────────────────────────────────────────────────────────── */
    .subtask-list {
      list-style: none;
      margin: 0;
      padding: 0;
      border-top: 1px dashed #f1f5f9;
      background: #fafbfc;
    }

    .subtask-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.45rem 1rem 0.45rem 2.5rem;
      border-bottom: 1px solid #f1f5f9;
    }
    .subtask-row:last-child { border-bottom: none; }

    .subtask-check {
      width: 16px; height: 16px;
      border: 1.5px solid #d1d5db;
      border-radius: 50%;
      background: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      padding: 0;
      transition: border-color 0.15s, background 0.15s;
    }
    .subtask-check:hover { border-color: #1b5bd9; }
    .subtask-check--done { background: #22c55e; border-color: #22c55e; color: #fff; }

    .subtask-title {
      font-size: var(--fs-md);
      color: #374151;
      flex: 1;
    }

    .subtask-est {
      font-size: var(--fs-sm);
      color: var(--muted);
      background: #f1f5f9;
      padding: 0.1rem 0.35rem;
      border-radius: 4px;
      flex-shrink: 0;
    }

    /* ── Switch / confirm modal ──────────────────────────────────────────────── */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 400;
      padding: 1rem;
    }

    .modal {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.75rem;
      max-width: 420px;
      width: 100%;
      box-shadow: 0 20px 60px rgba(15,23,42,.15);
    }

    .modal__title { font-size: var(--fs-lg); font-weight: 700; color: #111827; margin: 0 0 0.75rem; }
    .modal__body  { font-size: var(--fs-base); color: #6b7280; margin: 0 0 1.5rem; line-height: 1.6; }

    .modal__actions { display: flex; gap: 0.75rem; justify-content: flex-end; }

    .modal__btn {
      padding: 0.55rem 1.25rem;
      border-radius: 8px;
      font-size: var(--fs-base);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
    }
    .modal__btn:disabled { opacity: 0.5; cursor: not-allowed; }

    .modal__btn--cancel  { background: #fff; border: 1.5px solid #e5e7eb; color: #374151; }
    .modal__btn--cancel:not(:disabled):hover  { background: #f9fafb; }
    .modal__btn--confirm { background: #1b5bd9; border: 1.5px solid #1b5bd9; color: #fff; }
    .modal__btn--confirm:not(:disabled):hover { background: #154ab5; }

    /* ── Track pagination ───────────────────────────────────────────────────── */
    .tracks-pagination {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      margin-top: 1rem;
    }

    .tp-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.45rem 0.875rem;
      background: #fff;
      border: 1.5px solid #e5e7eb;
      border-radius: 7px;
      color: #374151;
      font-size: var(--fs-md);
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
    }
    .tp-btn:not(:disabled):hover { background: #f8fafc; border-color: #d1d5db; }
    .tp-btn:disabled { opacity: 0.4; cursor: default; }

    .tp-info { font-size: var(--fs-md); color: #6b7280; min-width: 50px; text-align: center; }

    /* ── Responsive ──────────────────────────────────────────────────────────── */
    @media (max-width: 600px) {
      .st-page { padding: 1rem; }
      .topic-desc-hint { display: none; }
      .detail-track-name { font-size: var(--fs-xl); }
      .form-row { flex-direction: column; }
      .form-field--narrow { width: 100%; }
    }
  `],
})
export class WorkspaceStudyTrackComponent implements OnInit {
  constructor(
    private svc:   StudyTrackService,
    private toast: ToastService,
  ) {}

  // ─── State ─────────────────────────────────────────────────────────────────
  tracks   = signal<StudyTrack[]>([]);
  loading  = signal(true);
  errorMsg = signal('');

  view          = signal<'list' | 'detail'>('list');
  detailTrackId = signal<string | null>(null);
  detailTrack   = computed(() => this.tracks().find(t => t._id === this.detailTrackId()) ?? null);
  activeTrack   = computed(() => this.tracks().find(t => t.isActive) ?? null);

  // Active track first, then rest by creation order
  sortedTracks = computed(() => {
    const all = this.tracks();
    return [...all].sort((a, b) => {
      if (a.isActive === b.isActive) return 0;
      return a.isActive ? -1 : 1;
    });
  });

  // Pagination — 6 cards per page
  private readonly TRACKS_PER_PAGE = 6;
  tracksPage = signal(0);
  trackPageCount = computed(() => Math.ceil(this.sortedTracks().length / this.TRACKS_PER_PAGE));
  pagedTracks = computed(() => {
    const start = this.tracksPage() * this.TRACKS_PER_PAGE;
    return this.sortedTracks().slice(start, start + this.TRACKS_PER_PAGE);
  });

  prevTrackPage(): void { this.tracksPage.update(p => Math.max(0, p - 1)); }
  nextTrackPage(): void { this.tracksPage.update(p => Math.min(this.trackPageCount() - 1, p + 1)); }

  expandedTopics   = signal<string[]>([]);
  expandedTaskSubs = signal<string[]>([]);

  // Form state
  formType     = signal<FormType>(null);
  formCtx      = signal<FormCtx>({});
  formTitle    = signal('');
  formDesc     = signal('');
  formPriority = signal<'low' | 'medium' | 'high'>('medium');
  formEstimate = signal('');
  formDue      = signal('');
  formError    = signal('');
  saving       = signal(false);
  deletingId   = signal<string | null>(null);

  switchDialog = signal<StudyTrack | null>(null);

  // ─── Init ──────────────────────────────────────────────────────────────────
  ngOnInit(): void { this.loadTracks(); }

  private loadTracks(): void {
    this.loading.set(true);
    this.svc.list().subscribe({
      next:  (r) => { this.tracks.set(r.data ?? []); this.loading.set(false); },
      error: ()  => { this.errorMsg.set('Failed to load tracks.'); this.loading.set(false); },
    });
  }

  private updateLocal(updated: StudyTrack): void {
    this.tracks.update(list =>
      list.map(t => t._id === updated._id ? updated : t)
    );
  }

  private clampTrackPage(): void {
    const max = Math.max(0, this.trackPageCount() - 1);
    if (this.tracksPage() > max) this.tracksPage.set(max);
  }

  // ─── Navigation ────────────────────────────────────────────────────────────
  openDetail(track: StudyTrack): void {
    this.closeForm();
    this.detailTrackId.set(track._id!);
    this.view.set('detail');
    // Auto-expand first topic
    if (track.topics.length > 0 && track.topics[0]._id) {
      this.expandedTopics.set([track.topics[0]._id]);
    }
  }

  backToList(): void {
    this.closeForm();
    this.view.set('list');
    this.detailTrackId.set(null);
    this.expandedTopics.set([]);
    this.expandedTaskSubs.set([]);
  }

  // ─── Expand helpers ────────────────────────────────────────────────────────
  isTopicExpanded(id: string): boolean { return this.expandedTopics().includes(id); }
  toggleTopic(id: string): void {
    this.expandedTopics.update(list =>
      list.includes(id) ? list.filter(x => x !== id) : [...list, id]
    );
  }

  isSubsExpanded(id: string): boolean { return this.expandedTaskSubs().includes(id); }
  toggleTaskSubs(id: string): void {
    this.expandedTaskSubs.update(list =>
      list.includes(id) ? list.filter(x => x !== id) : [...list, id]
    );
  }

  // ─── Computed helpers ──────────────────────────────────────────────────────
  countTasks(track: StudyTrack): number {
    return track.topics.reduce((s, t) => s + t.tasks.length, 0);
  }

  private readonly PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

  sortedTasksOf(topic: StudyTopic): StudyTask[] {
    return [...topic.tasks].sort(
      (a, b) => (this.PRIORITY_ORDER[a.priority] ?? 1) - (this.PRIORITY_ORDER[b.priority] ?? 1)
    );
  }

  countDoneTasks(track: StudyTrack): number {
    return track.topics.reduce((s, t) => s + t.tasks.filter(tk => tk.completed).length, 0);
  }

  formatDate(d: string): string {
    return formatCalendarDate(d, { month: 'short', day: 'numeric' });
  }

  isOverdue(d: string): boolean {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return new Date(d) < today;
  }

  // ─── Form open helpers ─────────────────────────────────────────────────────
  private resetForm(): void {
    this.formTitle.set(''); this.formDesc.set(''); this.formPriority.set('medium');
    this.formEstimate.set(''); this.formDue.set(''); this.formError.set('');
  }

  closeForm(): void { this.formType.set(null); this.formCtx.set({}); this.resetForm(); }

  openNewTrack(): void { this.resetForm(); this.formType.set('new-track'); this.formCtx.set({}); }

  openEditTrack(e: Event, track: StudyTrack): void {
    e.stopPropagation();
    this.resetForm();
    this.formTitle.set(track.name);
    this.formDesc.set(track.description ?? '');
    this.formType.set('edit-track');
    this.formCtx.set({ trackId: track._id });
  }

  openEditTrackDetail(track: StudyTrack): void {
    this.resetForm();
    this.formTitle.set(track.name);
    this.formDesc.set(track.description ?? '');
    this.formType.set('edit-track');
    this.formCtx.set({ trackId: track._id });
  }

  openAddTopic(): void   { this.resetForm(); this.formType.set('new-topic'); this.formCtx.set({ trackId: this.detailTrackId()! }); }
  openEditTopic(t: StudyTopic): void {
    this.resetForm();
    this.formTitle.set(t.title);
    this.formDesc.set(t.description ?? '');
    this.formType.set('edit-topic');
    this.formCtx.set({ trackId: this.detailTrackId()!, topicId: t._id });
    if (t._id && !this.isTopicExpanded(t._id)) this.toggleTopic(t._id);
  }

  openAddTask(topicId: string): void {
    this.resetForm();
    this.formType.set('new-task');
    this.formCtx.set({ trackId: this.detailTrackId()!, topicId });
    if (!this.isTopicExpanded(topicId)) this.toggleTopic(topicId);
  }

  openEditTask(topicId: string, task: StudyTask): void {
    this.resetForm();
    this.formTitle.set(task.title);
    this.formDesc.set(task.details ?? '');
    this.formPriority.set(task.priority);
    this.formEstimate.set(task.estimateHours?.toString() ?? '');
    this.formDue.set(task.dueDate ? task.dueDate.substring(0, 10) : '');
    this.formType.set('edit-task');
    this.formCtx.set({ trackId: this.detailTrackId()!, topicId, taskId: task._id });
  }

  openAddSubtask(topicId: string, taskId: string): void {
    this.resetForm();
    this.formType.set('new-subtask');
    this.formCtx.set({ trackId: this.detailTrackId()!, topicId, taskId });
    if (!this.isSubsExpanded(taskId)) this.toggleTaskSubs(taskId);
  }

  // ─── Track CRUD ────────────────────────────────────────────────────────────
  submitTrackForm(): void {
    const name = this.formTitle().trim();
    if (!name) { this.formError.set('Track name is required.'); return; }
    this.saving.set(true);
    const payload = { name, description: this.formDesc().trim() || undefined };
    const isEdit  = this.formType() === 'edit-track';
    const obs     = isEdit
      ? this.svc.update(this.formCtx().trackId!, payload)
      : this.svc.create(payload);

    obs.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.closeForm();
        const updated = r.data!;
        if (isEdit) {
          this.updateLocal(updated);
        } else {
          this.tracks.update(list => [updated, ...list]);
        }
        this.toast.show(isEdit ? 'Track updated.' : 'Track created.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.formError.set(e?.error?.message || 'Failed to save track.');
      },
    });
  }

  activateTrack(e: Event, track: StudyTrack): void {
    e.stopPropagation();
    if (this.activeTrack() && this.activeTrack()!._id !== track._id) {
      this.switchDialog.set(track);
    } else {
      this.doActivate(track);
    }
  }

  activateTrackDirect(track: StudyTrack): void {
    if (this.activeTrack() && this.activeTrack()!._id !== track._id) {
      this.switchDialog.set(track);
    } else {
      this.doActivate(track);
    }
  }

  confirmSwitch(): void {
    const track = this.switchDialog();
    if (!track) return;
    this.doActivate(track);
    this.switchDialog.set(null);
  }

  private doActivate(track: StudyTrack): void {
    this.saving.set(true);
    this.svc.update(track._id!, { isActive: true }).subscribe({
      next: (r) => {
        this.saving.set(false);
        const updated = r.data!;
        // Deactivate all in local state, then set the updated one
        this.tracks.update(list =>
          list.map(t => t._id === updated._id ? updated : { ...t, isActive: false })
        );
        this.toast.show(`"${updated.name}" is now your active track.`, 'success');
      },
      error: () => { this.saving.set(false); this.toast.show('Failed to switch track.', 'error'); },
    });
  }

  deleteTrack(e: Event, track: StudyTrack): void {
    e.stopPropagation();
    if (!confirm(`Delete "${track.name}"? This cannot be undone.`)) return;
    this.deletingId.set(track._id!);
    this.svc.delete(track._id!).subscribe({
      next: () => {
        this.tracks.update(list => list.filter(t => t._id !== track._id));
        this.clampTrackPage();
        this.deletingId.set(null);
        this.toast.show('Track deleted.', 'info');
      },
      error: () => { this.deletingId.set(null); this.toast.show('Failed to delete track.', 'error'); },
    });
  }

  // ─── Topic CRUD ────────────────────────────────────────────────────────────
  submitTopicForm(): void {
    const title = this.formTitle().trim();
    if (!title) { this.formError.set('Topic title is required.'); return; }
    this.saving.set(true);
    const { trackId, topicId } = this.formCtx();
    const payload = { title, description: this.formDesc().trim() || undefined };
    const isEdit  = this.formType() === 'edit-topic';
    const obs     = isEdit
      ? this.svc.updateTopic(trackId!, topicId!, payload)
      : this.svc.addTopic(trackId!, payload);

    obs.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.closeForm();
        this.updateLocal(r.data!);
        this.toast.show(isEdit ? 'Topic updated.' : 'Topic added.', 'success');
        // Expand the new topic
        if (!isEdit) {
          const newTopic = r.data!.topics.at(-1);
          if (newTopic?._id) this.expandedTopics.update(l => [...l, newTopic._id!]);
        }
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.formError.set(e?.error?.message || 'Failed to save topic.');
      },
    });
  }

  deleteTopic(topic: StudyTopic): void {
    if (!confirm(`Delete topic "${topic.title}" and all its tasks?`)) return;
    this.deletingId.set(topic._id!);
    this.svc.deleteTopic(this.detailTrackId()!, topic._id!).subscribe({
      next: (r) => { this.updateLocal(r.data!); this.deletingId.set(null); this.toast.show('Topic deleted.', 'info'); },
      error: () => { this.deletingId.set(null); this.toast.show('Failed to delete topic.', 'error'); },
    });
  }

  // ─── Task CRUD ─────────────────────────────────────────────────────────────
  submitTaskForm(): void {
    const title = this.formTitle().trim();
    if (!title) { this.formError.set('Task title is required.'); return; }
    this.saving.set(true);
    const { trackId, topicId, taskId } = this.formCtx();
    const payload = {
      title,
      details:       this.formDesc().trim() || undefined,
      priority:      this.formPriority(),
      estimateHours: this.formEstimate() ? Number(this.formEstimate()) : undefined,
      dueDate:       this.formDue() || undefined,
    };
    const isEdit = this.formType() === 'edit-task';
    const obs    = isEdit
      ? this.svc.updateTask(trackId!, topicId!, taskId!, payload)
      : this.svc.addTask(trackId!, topicId!, payload);

    obs.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.closeForm();
        this.updateLocal(r.data!);
        this.toast.show(isEdit ? 'Task updated.' : 'Task added.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.formError.set(e?.error?.message || 'Failed to save task.');
      },
    });
  }

  toggleTask(topic: StudyTopic, task: StudyTask): void {
    if (task.subtasks.length > 0) return; // subtask-driven; handled server side
    this.svc.updateTask(this.detailTrackId()!, topic._id!, task._id!, { completed: !task.completed }).subscribe({
      next: (r) => this.updateLocal(r.data!),
      error: ()  => this.toast.show('Failed to update task.', 'error'),
    });
  }

  deleteTask(topic: StudyTopic, task: StudyTask): void {
    if (!confirm(`Delete task "${task.title}"?`)) return;
    this.deletingId.set(task._id!);
    this.svc.deleteTask(this.detailTrackId()!, topic._id!, task._id!).subscribe({
      next: (r) => { this.updateLocal(r.data!); this.deletingId.set(null); this.toast.show('Task deleted.', 'info'); },
      error: () => { this.deletingId.set(null); this.toast.show('Failed to delete task.', 'error'); },
    });
  }

  // ─── Subtask CRUD ──────────────────────────────────────────────────────────
  submitSubtaskForm(): void {
    const title = this.formTitle().trim();
    if (!title) { this.formError.set('Subtask title is required.'); return; }
    this.saving.set(true);
    const { trackId, topicId, taskId } = this.formCtx();
    this.svc.addSubtask(trackId!, topicId!, taskId!, {
      title,
      estimateHours: this.formEstimate() ? Number(this.formEstimate()) : undefined,
    }).subscribe({
      next: (r) => {
        this.saving.set(false);
        this.closeForm();
        this.updateLocal(r.data!);
        // Keep subtasks expanded
        if (!this.isSubsExpanded(taskId!)) this.toggleTaskSubs(taskId!);
        this.toast.show('Subtask added.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.saving.set(false);
        this.formError.set(e?.error?.message || 'Failed to add subtask.');
      },
    });
  }

  toggleSubtask(topicId: string, taskId: string, subId: string): void {
    const track = this.detailTrack();
    if (!track) return;
    const topic = track.topics.find(t => t._id === topicId);
    const task  = topic?.tasks.find(tk => tk._id === taskId);
    const sub   = task?.subtasks.find(s => s._id === subId);
    if (!sub) return;
    this.svc.updateSubtask(track._id!, topicId, taskId, subId, { completed: !sub.completed }).subscribe({
      next: (r) => this.updateLocal(r.data!),
      error: ()  => this.toast.show('Failed to update subtask.', 'error'),
    });
  }

  deleteSubtask(topicId: string, taskId: string, subId: string): void {
    this.deletingId.set(subId);
    this.svc.deleteSubtask(this.detailTrackId()!, topicId, taskId, subId).subscribe({
      next: (r) => { this.updateLocal(r.data!); this.deletingId.set(null); this.toast.show('Subtask removed.', 'info'); },
      error: () => { this.deletingId.set(null); this.toast.show('Failed to delete subtask.', 'error'); },
    });
  }
}
