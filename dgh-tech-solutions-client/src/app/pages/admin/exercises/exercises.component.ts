import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ExerciseService } from '../../../core/services/exercise.service';
import { AdminExerciseRow, AdminFolderRow, RUNTIME_LABELS } from '../../../core/models/exercise';
import { ADMIN_COURSE_STYLES } from '../courses/admin-courses.styles';
import { LangIconComponent } from '../../../shared/components/lang-icon/lang-icon.component';

/**
 * Hands-on practice in admin: one row per path (an ExerciseFolder: Easy → Medium → Advanced).
 * Every question lives in a path; learners reach questions only through their path.
 */
@Component({
  selector: 'app-admin-exercises',
  standalone: true,
  imports: [RouterLink, DatePipe, LangIconComponent],
  template: `
    <div class="ac">
      <div class="ac__head">
        <div>
          <h1>Exercises</h1>
          <p>
            {{ folders().length }} {{ folders().length === 1 ? 'path' : 'paths' }}
            · {{ totalQuestions() }} questions · {{ liveQuestions() }} live
          </p>
        </div>
        <div class="ac__actions">
          <a href="/hands-on" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">View on site</a>
          <a routerLink="/admin/exercises/folders/new" class="btn btn--primary btn--sm">+ New path</a>
        </div>
      </div>

      @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

      @if (loading()) {
        <div class="ac__loading"><span class="spinner"></span></div>
      } @else if (!folders().length) {
        <div class="empty-state">
          <p class="empty-state__title">No paths yet</p>
          <p class="empty-state__text">A path groups one language's questions into Easy, Medium and Advanced levels, each with its own notes. Learners work through the levels in order.</p>
          <a routerLink="/admin/exercises/folders/new" class="btn btn--primary">Create a path</a>
        </div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Path</th>
                @for (l of levelNames; track l) { <th class="num">{{ l }}</th> }
                <th class="num">Total</th>
                <th>Updated</th>
                <th>Status</th>
                <th><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (f of folders(); track f._id) {
                <tr>
                  <td>
                    <div class="ax__ex">
                      <app-lang-icon [runtime]="f.runtime" [icon]="f.icon" size="lg" />
                      <div>
                        <a class="ac__title ax__link" [routerLink]="['/admin/exercises/folders', f._id]">{{ f.title }}</a>
                        <div class="ac__sub">{{ labels[f.runtime] }} · /hands-on/path/{{ f.slug }}</div>
                      </div>
                    </div>
                  </td>
                  @for (c of f.counts; track c.level) {
                    <td class="num">
                      @if (c.total) {
                        {{ c.total }}@if (c.published !== c.total) { <span class="ac__sub"> ({{ c.published }} live)</span> }
                      } @else { <span class="muted">0</span> }
                    </td>
                  }
                  <td class="num"><strong>{{ total(f) }}</strong></td>
                  <td class="num">{{ f.updatedAt | date:'MMM d' }}</td>
                  <td>
                    <button type="button" class="badge" [class.badge--success]="f.isPublished" [class.badge--muted]="!f.isPublished"
                            (click)="toggleFolder(f)" [title]="f.isPublished ? 'Click to unpublish (hides all its questions)' : 'Click to publish'">
                      {{ f.isPublished ? 'Published' : 'Draft' }}
                    </button>
                  </td>
                  <td>
                    <div class="ac__row-actions">
                      @if (f.isPublished) { <a class="btn btn--ghost btn--sm" [href]="'/hands-on/path/' + f.slug" target="_blank" rel="noopener">View</a> }
                      <a class="btn btn--secondary btn--sm" [routerLink]="['/admin/exercises/folders', f._id]">Open</a>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="ax-note">Open a path to add, reorder or edit its questions. Questions in a draft path stay hidden from learners even if they are published themselves.</p>
      }

      @if (orphans().length) {
        <section class="ax-orphans" aria-labelledby="ax-orphans-title">
          <h2 id="ax-orphans-title">Not in a path ({{ orphans().length }})</h2>
          <p>Learners can't find these: the site lists questions only through their path. Edit one to move it into a path, or delete it.</p>
          <ul>
            @for (e of orphans(); track e._id) {
              <li>
                <app-lang-icon [runtime]="e.runtime" />
                <div class="ax-orphans__main">
                  <span class="ac__title">{{ e.title }}</span>
                  <span class="ac__sub">{{ labels[e.runtime] }} · /hands-on/{{ e.slug }}@if (e.stats.learners) { · {{ e.stats.learners }} {{ e.stats.learners === 1 ? 'learner' : 'learners' }} }</span>
                </div>
                <div class="ac__row-actions">
                  <a class="btn btn--secondary btn--sm" [routerLink]="['/admin/exercises/edit', e._id]">Edit</a>
                  <button type="button" class="btn btn--ghost btn--sm" (click)="remove(e)">Delete</button>
                </div>
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: [ADMIN_COURSE_STYLES, `
    .ax__ex { display: flex; align-items: center; gap: .75rem; }
    .ax__link:hover { color: var(--brand); text-decoration: underline; }
    .ax-note { margin: .75rem 0 0; font-size: var(--fs-sm); color: var(--muted); }
    .ax-orphans { margin-top: 2rem; padding: 1.25rem; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
    .ax-orphans h2 { margin: 0 0 .25rem; font-size: var(--fs-md); }
    .ax-orphans > p { margin: 0 0 1rem; font-size: var(--fs-sm); color: var(--muted); }
    .ax-orphans ul { list-style: none; margin: 0; padding: 0; }
    .ax-orphans li { display: flex; align-items: center; gap: .75rem; padding: .65rem 0; border-top: 1px solid var(--line); }
    .ax-orphans__main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  `],
})
export class AdminExercisesComponent implements OnInit {
  private svc = inject(ExerciseService);
  readonly labels = RUNTIME_LABELS;
  readonly levelNames = ['Easy', 'Medium', 'Advanced'];
  folders = signal<AdminFolderRow[]>([]);
  rows = signal<AdminExerciseRow[]>([]);
  loading = signal(true);
  error = signal('');

  /** Exercises left outside every path (older standalone samples). Shown only so they can be moved or deleted. */
  orphans = computed(() => this.rows().filter(r => !r.folderId));
  totalQuestions = computed(() => this.folders().reduce((n, f) => n + this.total(f), 0));
  liveQuestions = computed(() => this.folders().filter(f => f.isPublished).reduce((n, f) => n + f.counts.reduce((m, c) => m + c.published, 0), 0));

  ngOnInit(): void { this.load(); }

  total(f: AdminFolderRow): number { return f.counts.reduce((n, c) => n + c.total, 0); }

  load(): void {
    this.loading.set(true);
    this.svc.adminFolders().subscribe({
      next: r => { this.folders.set(r.data ?? []); this.loading.set(false); },
      error: () => { this.error.set('Could not load paths.'); this.loading.set(false); },
    });
    this.svc.adminList().subscribe({ next: r => this.rows.set(r.data ?? []), error: () => { /* only feeds the orphan list */ } });
  }

  toggleFolder(f: AdminFolderRow): void {
    this.error.set('');
    this.svc.adminUpdateFolder(f._id, { isPublished: !f.isPublished }).subscribe({
      next: () => this.folders.update(list => list.map(x => x._id === f._id ? { ...x, isPublished: !f.isPublished } : x)),
      error: err => this.error.set(err?.error?.message || 'Could not update the path.'),
    });
  }

  remove(e: AdminExerciseRow): void {
    const extra = e.stats.learners ? ` ${e.stats.learners} learner${e.stats.learners === 1 ? '' : 's'}' saved work will be deleted too.` : '';
    if (!confirm(`Delete "${e.title}"? This cannot be undone.${extra}`)) return;
    this.svc.adminDelete(e._id).subscribe({
      next: () => this.rows.update(list => list.filter(r => r._id !== e._id)),
      error: err => this.error.set(err?.error?.message || 'Could not delete the exercise.'),
    });
  }
}
