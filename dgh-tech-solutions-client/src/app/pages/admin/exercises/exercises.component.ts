import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExerciseService } from '../../../core/services/exercise.service';
import { CourseService } from '../../../core/services/course.service';
import { AdminExerciseRow, AdminFolderRow, LEVEL_LABELS, RUNTIME_LABELS } from '../../../core/models/exercise';
import { ADMIN_COURSE_STYLES } from '../courses/admin-courses.styles';
import { LangIconComponent } from '../../../shared/components/lang-icon/lang-icon.component';

@Component({
  selector: 'app-admin-exercises',
  standalone: true,
  imports: [RouterLink, DatePipe, LangIconComponent],
  template: `
    <div class="ac">
      <div class="ac__head">
        <div>
          <h1>Hands-on exercises</h1>
          <p>{{ rows().length }} {{ rows().length === 1 ? 'exercise' : 'exercises' }} · {{ publishedCount() }} published · code runs in the learner's browser</p>
        </div>
        <div class="ac__actions">
          <a href="/hands-on" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">View on site</a>
          @if (view() === 'folders') {
            <a routerLink="/admin/exercises/folders/new" class="btn btn--primary btn--sm">+ New folder</a>
          } @else {
            <a routerLink="/admin/exercises/new" class="btn btn--primary btn--sm">+ New exercise</a>
          }
        </div>
      </div>

      <div class="ax-tabs" role="tablist" aria-label="Exercise views">
        <button type="button" role="tab" [attr.aria-selected]="view() === 'folders'" [class.is-active]="view() === 'folders'" (click)="setView('folders')">
          Folders <span>{{ folders().length }}</span>
        </button>
        <button type="button" role="tab" [attr.aria-selected]="view() === 'all'" [class.is-active]="view() === 'all'" (click)="setView('all')">
          Other exercises <span>{{ standalone().length }}</span>
        </button>
      </div>

      @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

      @if (view() === 'folders') {
        @if (loading()) {
          <div class="ac__loading"><span class="spinner"></span></div>
        } @else if (!folders().length) {
          <div class="empty-state">
            <p class="empty-state__title">No folders yet</p>
            <p class="empty-state__text">A folder groups one language's questions into Easy, Medium and Advanced levels, each with its own notes. Learners work through the levels in order.</p>
            <a routerLink="/admin/exercises/folders/new" class="btn btn--primary">Create a folder</a>
          </div>
        } @else {
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Folder</th>
                  @for (l of levelNames; track l) { <th class="num">{{ l }}</th> }
                  <th>Updated</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (f of folders(); track f._id) {
                  <tr>
                    <td>
                      <div class="ax__ex">
                        <app-lang-icon [runtime]="f.runtime" size="lg" />
                        <div>
                          <a class="ac__title ax__link" [routerLink]="['/admin/exercises/folders', f._id]">{{ f.title }}</a>
                          <div class="ac__sub">{{ labels[f.runtime] }} · /hands-on/path/{{ f.slug }}</div>
                        </div>
                      </div>
                    </td>
                    @for (c of f.counts; track c.level) {
                      <td class="num">
                        @if (c.total) { {{ c.total }}@if (c.published !== c.total) { <span class="ac__sub"> ({{ c.published }} live)</span> } }
                        @else { <span class="muted">0</span> }
                      </td>
                    }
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
          <p class="ax-note">Exercises in a draft folder stay hidden from learners even if they are published themselves.</p>
        }
      } @else if (loading()) {
        <div class="ac__loading"><span class="spinner"></span></div>
      } @else if (standalone().length === 0) {
        <div class="empty-state">
          <p class="empty-state__title">No exercises outside a folder</p>
          <p class="empty-state__text">Questions inside a folder are listed on that folder's page. An exercise outside a folder appears in its language's track on the site.</p>
          <a routerLink="/admin/exercises/new" class="btn btn--primary">Create an exercise</a>
        </div>
      } @else {
        <p class="ax-note ax-note--top">Exercises that aren't in a folder. Questions inside a folder are listed on the folder's page.</p>
        <div class="ac__filters">
          <label class="sr-only" for="ax-lang">Language</label>
          <select id="ax-lang" class="form-control" [value]="runtime()" (change)="runtime.set($any($event.target).value)">
            <option value="">All languages</option>
            @for (r of runtimes; track r) { <option [value]="r">{{ labels[r] }}</option> }
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Exercise</th>
                <th>Access</th>
                <th class="num">Learners</th>
                <th class="num">Passed</th>
                <th>Updated</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (e of visible(); track e._id) {
                <tr>
                  <td>
                    <div class="ax__ex">
                      <app-lang-icon [runtime]="e.runtime" size="lg" />
                      <div>
                        <div class="ac__title">{{ e.title }}</div>
                        <div class="ac__sub">{{ labels[e.runtime] }} · {{ levelLabels[e.level] }} · /hands-on/{{ e.slug }}</div>
                        @if (pathRuntimes().has(e.runtime)) {
                          <div class="ax-hint">{{ labels[e.runtime] }} has a path, so this is only on the {{ labels[e.runtime] }} language page, not in "More languages".</div>
                        }
                      </div>
                    </div>
                  </td>
                  <td>
                    @if (e.access === 'free') { <span class="fmt fmt--free">Free</span> }
                    @else { <span class="ac__sub">Course: {{ courseTitle(e.courseId) }}</span> }
                  </td>
                  <td class="num">{{ e.stats.learners }}</td>
                  <td class="num">{{ e.stats.passed }}@if (e.stats.learners) { <span class="ac__sub"> ({{ pct(e) }}%)</span> }</td>
                  <td class="num">{{ e.updatedAt | date:'MMM d' }}</td>
                  <td>
                    <button type="button" class="badge" [class.badge--success]="e.isPublished" [class.badge--muted]="!e.isPublished"
                            (click)="togglePublish(e)" [title]="e.isPublished ? 'Click to unpublish' : 'Click to publish'">
                      {{ e.isPublished ? 'Published' : 'Draft' }}
                    </button>
                  </td>
                  <td>
                    <div class="ac__row-actions">
                      @if (e.isPublished) { <a class="btn btn--ghost btn--sm" [href]="'/hands-on/' + e.slug" target="_blank" rel="noopener">View</a> }
                      <a class="btn btn--secondary btn--sm" [routerLink]="['/admin/exercises/edit', e._id]">Edit</a>
                      <button type="button" class="btn btn--ghost btn--sm" (click)="remove(e)">Delete</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [ADMIN_COURSE_STYLES, `
    .ax__ex { display: flex; align-items: center; gap: .75rem; }
    .ax__link:hover { color: var(--brand); text-decoration: underline; }
    .ax-tabs { display: flex; gap: .25rem; margin-bottom: 1.25rem; border-bottom: 1px solid var(--line); }
    .ax-tabs button {
      display: inline-flex; align-items: center; gap: .4rem; min-height: 42px; padding: 0 .9rem; margin-bottom: -1px;
      background: none; border: 0; border-bottom: 2px solid transparent; cursor: pointer;
      font: inherit; font-size: var(--fs-md); font-weight: 600; color: var(--muted);
    }
    .ax-tabs button:hover { color: var(--ink); }
    .ax-tabs button.is-active { color: var(--ink); border-bottom-color: var(--brand); }
    .ax-tabs button span { font-size: var(--fs-xs); background: var(--surface-2); border-radius: 999px; padding: .05rem .45rem; color: var(--muted); }
    .ax-note { margin: .75rem 0 0; font-size: var(--fs-sm); color: var(--muted); }
    .ax-note--top { margin: 0 0 1rem; }
    .ax-hint { margin-top: .2rem; font-size: var(--fs-xs); color: var(--muted); }
  `],
})
export class AdminExercisesComponent implements OnInit {
  private svc = inject(ExerciseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private courses = inject(CourseService);
  readonly labels = RUNTIME_LABELS;
  readonly levelLabels = LEVEL_LABELS;
  readonly levelNames = ['Easy', 'Medium', 'Advanced'];
  folders = signal<AdminFolderRow[]>([]);
  /** Folders (default) or the exercises outside a folder (?view=all). */
  view = signal<'folders' | 'all'>(this.route.snapshot.queryParamMap.get('view') === 'all' ? 'all' : 'folders');
  readonly runtimes = Object.keys(RUNTIME_LABELS) as (keyof typeof RUNTIME_LABELS)[];
  rows = signal<AdminExerciseRow[]>([]);
  courseTitles = signal(new Map<string, string>());
  loading = signal(true);
  error = signal('');
  runtime = signal('');

  /** Exercises outside a folder: the public language tracks. Folder questions are managed on the folder page. */
  standalone = computed(() => this.rows().filter(r => !r.folderId));
  /** Languages with a published path: the site lists them by their path card, not under "More languages". */
  pathRuntimes = computed(() => new Set<string>(this.folders().filter(f => f.isPublished).map(f => f.runtime)));
  visible = computed(() => this.standalone().filter(r => !this.runtime() || r.runtime === this.runtime()));
  publishedCount = computed(() => this.rows().filter(r => r.isPublished).length);

  ngOnInit(): void {
    this.load();
    this.courses.adminList().subscribe({
      next: r => this.courseTitles.set(new Map((r.data ?? []).map(c => [c._id, c.title]))),
      error: () => { /* titles are a nicety */ },
    });
  }

  setView(v: 'folders' | 'all'): void {
    this.view.set(v);
    this.router.navigate([], { queryParams: { view: v === 'all' ? 'all' : null }, replaceUrl: true });
  }

  toggleFolder(f: AdminFolderRow): void {
    this.error.set('');
    this.svc.adminUpdateFolder(f._id, { isPublished: !f.isPublished }).subscribe({
      next: () => this.folders.update(list => list.map(x => x._id === f._id ? { ...x, isPublished: !f.isPublished } : x)),
      error: err => this.error.set(err?.error?.message || 'Could not update the folder.'),
    });
  }

  load(): void {
    this.loading.set(true);
    this.svc.adminFolders().subscribe({ next: r => this.folders.set(r.data ?? []), error: () => this.error.set('Could not load folders.') });
    this.svc.adminList().subscribe({
      next: r => { this.rows.set(r.data ?? []); this.loading.set(false); },
      error: () => { this.error.set('Could not load exercises.'); this.loading.set(false); },
    });
  }

  courseTitle(id: string | null): string { return (id && this.courseTitles().get(id)) || 'a course'; }
  pct(e: AdminExerciseRow): number { return Math.round((e.stats.passed / e.stats.learners) * 100); }

  togglePublish(e: AdminExerciseRow): void {
    this.error.set('');
    this.svc.adminUpdate(e._id, { isPublished: !e.isPublished }).subscribe({
      next: () => this.rows.update(list => list.map(r => r._id === e._id ? { ...r, isPublished: !e.isPublished } : r)),
      error: err => this.error.set(err?.error?.message || 'Could not update the exercise.'),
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
