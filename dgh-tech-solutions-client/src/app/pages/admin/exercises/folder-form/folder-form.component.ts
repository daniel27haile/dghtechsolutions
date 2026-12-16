import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import {
  AdminExerciseFolder, AdminFolderLevel, ExerciseLevel, ExerciseRuntime, LEVELS, RUNTIME_LABELS, FOLDER_ICONS, FOLDER_ICON_LABELS,
} from '../../../../core/models/exercise';
import { renderInstructions } from '../../../public/hands-on/runtime/instructions';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
type FolderQuestion = NonNullable<AdminExerciseFolder['exercises']>[number];

const blankLevel = (level: ExerciseLevel): AdminFolderLevel => ({ level, intro: '', notes: [], checklist: '', doneMessage: '' });
const blankFolder = (): AdminExerciseFolder => ({
  icon: '',
  title: '', slug: '', runtime: 'sql', summary: '', isPublished: false, sortOrder: 0,
  levels: LEVELS.map(l => blankLevel(l.value)),
});

/**
 * Admin editor for an exercise folder: details, and per level (Easy / Medium / Advanced)
 * its questions (ordered, added from here) and the learner-facing notes, checklist and
 * level-complete message.
 */
@Component({
  selector: 'app-admin-folder-form',
  standalone: true,
  imports: [IconComponent, FormsModule, RouterLink, DatePipe, DecimalPipe],
  templateUrl: './folder-form.component.html',
  styleUrls: ['../exercise-form/exercise-form.component.scss', './folder-form.component.scss'],
})
export class AdminFolderFormComponent implements OnInit, HasUnsavedChanges {
  private svc = inject(ExerciseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly labels = RUNTIME_LABELS;
  readonly icons = FOLDER_ICONS;
  readonly iconLabels = FOLDER_ICON_LABELS;
  readonly runtimes = Object.keys(RUNTIME_LABELS) as ExerciseRuntime[];
  readonly levels = LEVELS;

  id: string | null = null;
  m: AdminExerciseFolder = blankFolder();
  questions = signal<FolderQuestion[]>([]);
  activeLevel = signal<ExerciseLevel>('Beginner');
  /** Index of the note shown as a preview, per level. */
  previewNote = signal<number | null>(null);
  loading = signal(false);
  saving = signal(false);
  saved = signal(false);
  reordering = signal(false);
  error = signal('');
  private savedSnapshot = '';

  readonly levelQuestions = computed(() => this.questions().filter(q => q.level === this.activeLevel()));
  countFor(level: ExerciseLevel): number { return this.questions().filter(q => q.level === level).length; }
  get level(): AdminFolderLevel { return this.m.levels.find(l => l.level === this.activeLevel())!; }
  get levelLabel(): string { return LEVELS.find(l => l.value === this.activeLevel())!.label; }
  previewHtml(content: string): string { return renderInstructions(content, { headings: true }); }

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id');
    const level = this.route.snapshot.queryParamMap.get('level') as ExerciseLevel | null;
    if (level && LEVELS.some(l => l.value === level)) this.activeLevel.set(level);
    if (!this.id || this.id === 'new') {
      this.id = null;
      this.savedSnapshot = JSON.stringify(this.payload());
      return;
    }
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.svc.adminFolder(this.id!).subscribe({
      next: r => {
        const f = r.data!;
        this.m = {
          ...blankFolder(), ...f,
          levels: LEVELS.map(l => {
            const found = f.levels?.find(x => x.level === l.value);
            return found ? { ...blankLevel(l.value), ...found, notes: (found.notes ?? []).map(n => ({ ...n })) } : blankLevel(l.value);
          }),
        };
        this.questions.set(f.exercises ?? []);
        this.savedSnapshot = JSON.stringify(this.payload());
        this.loading.set(false);
      },
      error: () => { this.error.set('Could not load this path.'); this.loading.set(false); },
    });
  }

  hasUnsavedChanges(): boolean {
    return !this.loading() && !this.saving() && JSON.stringify(this.payload()) !== this.savedSnapshot;
  }

  @HostListener('window:beforeunload', ['$event'])
  warnOnUnload(e: BeforeUnloadEvent): void { if (this.hasUnsavedChanges()) e.preventDefault(); }

  // ── Notes ──────────────────────────────────────────────────────────────────
  addNote(): void { this.level.notes.push({ title: '', content: '' }); this.previewNote.set(null); }
  removeNote(i: number): void {
    const n = this.level.notes[i];
    if ((n.title || n.content) && !confirm(`Remove the note "${n.title || 'Untitled'}"?`)) return;
    this.level.notes.splice(i, 1);
    this.previewNote.set(null);
  }
  moveNote(i: number, by: -1 | 1): void {
    const notes = this.level.notes, j = i + by;
    if (j < 0 || j >= notes.length) return;
    [notes[i], notes[j]] = [notes[j], notes[i]];
    this.previewNote.set(null);
  }
  togglePreview(i: number): void { this.previewNote.set(this.previewNote() === i ? null : i); }
  setLevel(level: ExerciseLevel): void { this.activeLevel.set(level); this.previewNote.set(null); }

  // ── Questions ──────────────────────────────────────────────────────────────
  /** Query params for "Add question": this folder, its language and level, placed last. */
  get addQuestionParams(): Record<string, string | number> {
    const last = this.levelQuestions().reduce((n, q) => Math.max(n, q.sortOrder ?? 0), 0);
    return { folder: this.id ?? '', runtime: this.m.runtime, level: this.activeLevel(), order: last + 10 };
  }

  moveQuestion(i: number, by: -1 | 1): void {
    const list = [...this.levelQuestions()], j = i + by;
    if (!this.id || j < 0 || j >= list.length || this.reordering()) return;
    [list[i], list[j]] = [list[j], list[i]];
    const before = this.questions();
    // Optimistic: show the new order now, save it, roll back on failure.
    const others = before.filter(q => q.level !== this.activeLevel());
    this.questions.set([...others, ...list.map((q, k) => ({ ...q, sortOrder: (k + 1) * 10 }))]);
    this.reordering.set(true);
    this.svc.adminReorderFolder(this.id, this.activeLevel(), list.map(q => q._id)).subscribe({
      next: () => this.reordering.set(false),
      error: err => {
        this.questions.set(before);
        this.reordering.set(false);
        this.error.set(err?.error?.message || 'Could not save the new order.');
      },
    });
  }

  togglePublished(q: FolderQuestion): void {
    this.svc.adminUpdate(q._id, { isPublished: !q.isPublished }).subscribe({
      next: () => this.questions.update(list => list.map(x => x._id === q._id ? { ...x, isPublished: !q.isPublished } : x)),
      error: err => this.error.set(err?.error?.message || 'Could not update the question.'),
    });
  }

  // ── Save / delete ──────────────────────────────────────────────────────────
  private payload(): Partial<AdminExerciseFolder> {
    return {
      title: this.m.title.trim(),
      slug: this.m.slug.trim(),
      runtime: this.m.runtime,
      icon: this.m.runtime === 'python' ? (this.m.icon ?? '') : '',
      summary: this.m.summary.trim(),
      isPublished: this.m.isPublished,
      sortOrder: Number(this.m.sortOrder) || 0,
      levels: this.m.levels.map(l => ({
        level: l.level,
        intro: l.intro.trim(),
        notes: l.notes.map(n => ({ title: n.title.trim(), content: n.content })),
        checklist: l.checklist,
        doneMessage: l.doneMessage.trim(),
      })),
    };
  }

  private validate(p: Partial<AdminExerciseFolder>): string {
    if (!p.title) return 'Add a title.';
    for (const l of p.levels ?? []) {
      const name = LEVELS.find(x => x.value === l.level)!.label;
      if (l.notes.some(n => !n.title)) return `Every ${name} note needs a title.`;
      if (l.notes.some(n => n.content.length > 20000)) return `A ${name} note is longer than 20,000 characters. Split it into two notes.`;
    }
    return '';
  }

  save(): void {
    const p = this.payload();
    const invalid = this.validate(p);
    if (invalid) { this.error.set(invalid); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    this.error.set('');
    this.saving.set(true);
    const req = this.id ? this.svc.adminUpdateFolder(this.id, p) : this.svc.adminCreateFolder(p);
    req.subscribe({
      next: r => {
        this.saving.set(false);
        this.m.slug = r.data?.slug ?? this.m.slug;
        this.savedSnapshot = JSON.stringify(this.payload());
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 2500);
        if (!this.id && r.data?._id) {
          this.id = r.data._id;
          this.router.navigate(['/admin/exercises/folders', r.data._id], { replaceUrl: true });
        }
      },
      error: err => {
        this.saving.set(false);
        this.error.set(err?.error?.message || 'Could not save the path.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    });
  }

  remove(): void {
    if (!this.id) return;
    if (this.questions().length) {
      this.error.set(`This path still has ${this.questions().length} questions. Move them to another path (or delete them) first.`);
      return;
    }
    if (!confirm(`Delete the path "${this.m.title}"? This cannot be undone.`)) return;
    this.svc.adminDeleteFolder(this.id).subscribe({
      next: () => { this.savedSnapshot = JSON.stringify(this.payload()); this.router.navigate(['/admin/exercises']); },
      error: err => this.error.set(err?.error?.message || 'Could not delete the path.'),
    });
  }
}
