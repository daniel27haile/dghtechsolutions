import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { CourseService } from '../../../../core/services/course.service';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { AdminExercise, AdminFolderRow, ExerciseFile, ExerciseRuntime, ExerciseTest, LEVEL_LABELS, RUNTIME_LABELS, folderAcceptsRuntime } from '../../../../core/models/exercise';
import { PLAYGROUND_TEMPLATES } from '../../../public/hands-on/runtime/templates';
import { renderInstructions } from '../../../public/hands-on/runtime/instructions';
import { LogLine, TestResult, mergeFiles } from '../../../public/hands-on/runtime/program';
import { SqlOutput } from '../../../public/hands-on/runtime/runners';
import { SqlResultsComponent } from '../../../public/hands-on/sql-results/sql-results.component';
import { CodeRunner, isPreviewRuntime } from '../../../public/hands-on/runtime/code-runner';
import { configureLanguages, languageFor, loadMonaco } from '../../../public/hands-on/runtime/monaco';
import { DesignAnalysis, DesignDoc, Requirements, analyseDesign, parseDesign } from '../../../public/hands-on/runtime/design/model';
import { serializeDesign } from '../../../public/hands-on/runtime/design/editor';
import { DesignCanvasComponent } from '../../../public/hands-on/design-canvas/design-canvas.component';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
/** File names each runtime accepts (mirrors RUNTIME_FILE_PATTERN on the API). */
const FILE_PATTERNS: Record<ExerciseRuntime, { re: RegExp; hint: string }> = {
  javascript: { re: /^[\w-]+\.js$/, hint: '.js files, e.g. main.js' },
  typescript: { re: /^[\w-]+\.ts$/, hint: '.ts files, e.g. main.ts' },
  python:     { re: /^(?:[\w-]+\.(?:py|csv)|input\.txt)$/, hint: '.py files (main.py runs first), .csv data files, and input.txt for the lines input() reads' },
  web:        { re: /^[\w-]+\.(html|css|js)$/, hint: 'one .html file plus .css and .js files' },
  react:      { re: /^[\w-]+\.(jsx|tsx|css)$/, hint: 'App.jsx (default export App) plus .jsx/.tsx/.css files' },
  sql:        { re: /^[\w-]+\.sql$/, hint: '.sql files, e.g. query.sql' },
  design:     { re: /^(?:design\.json|answer\.md)$/, hint: 'design.json (the diagram) and answer.md (the write-up)' },
};

const TEST_HELP: Record<'js' | 'dom' | 'python' | 'sql', string> = {
  sql: 'JavaScript given rows (the last result that returned rows, as objects) and await query(sql) to inspect the database afterwards. Numbers come back as numbers and dates as \'YYYY-MM-DD\'. Example: assertEqual(rows.map(r => r.name), [\'Grace\', \'Ada\']);',
  js: 'JavaScript that runs after the learner\'s code and can call their functions. Helpers: assert(condition, message), assertEqual(actual, expected), await tick(ms).',
  dom: 'JavaScript that runs against the rendered page (document, window). Helpers: assert(condition, message), assertEqual(actual, expected), await tick(ms) after clicks.',
  python: 'Python that runs after the learner\'s code, in the same namespace. Use assert statements, e.g. assert add(2, 3) == 5, "add(2, 3) should be 5".',
};

interface CheckRun { label: string; results: TestResult[]; error: string | null; logs: LogLine[]; sql: SqlOutput | null; }

function blank(runtime: ExerciseRuntime = 'javascript'): AdminExercise {
  return {
    title: '', slug: '', summary: '', instructions: '', runtime, level: 'Beginner', estimatedMinutes: 10, tags: [],
    starterFiles: PLAYGROUND_TEMPLATES[runtime].map(f => ({ name: f.name, content: '' })),
    solutionFiles: [], tests: [{ name: '', code: '' }], hints: [], setupSql: '', access: 'free', courseId: null, folderId: null, isPublished: false, sortOrder: 0,
  };
}

@Component({
  selector: 'app-admin-exercise-form',
  standalone: true,
  imports: [IconComponent, FormsModule, RouterLink, SqlResultsComponent, DesignCanvasComponent],
  templateUrl: './exercise-form.component.html',
  styleUrl: './exercise-form.component.scss',
})
export class AdminExerciseFormComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  private svc = inject(ExerciseService);
  private courseSvc = inject(CourseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  @ViewChild('checkPreview') checkPreview?: ElementRef<HTMLDivElement>;

  readonly labels = RUNTIME_LABELS;
  readonly runtimes = Object.keys(RUNTIME_LABELS) as ExerciseRuntime[];
  readonly levels: AdminExercise['level'][] = ['Beginner', 'Intermediate', 'Advanced'];
  readonly levelLabels = LEVEL_LABELS;
  folders = signal<AdminFolderRow[]>([]);
  /** Folders that accept this exercise's language (its own; a JavaScript folder also takes web exercises). */
  get folderOptions(): AdminFolderRow[] { return this.folders().filter(f => folderAcceptsRuntime(f.runtime, this.m.runtime)); }

  id: string | null = null;
  m: AdminExercise = blank();
  tagsText = '';
  solutionEnabled = false;
  courses = signal<{ _id: string; title: string }[]>([]);
  loading = signal(false);
  saving = signal(false);
  saved = signal(false);
  error = signal('');
  showPreview = signal(false);
  checking = signal<'solution' | 'starter' | null>(null);
  check = signal<CheckRun | null>(null);
  readonly passed = computed(() => this.check()?.results.filter(r => r.ok).length ?? 0);

  private runner = new CodeRunner();
  private savedSnapshot = '';

  get filePattern() { return FILE_PATTERNS[this.m.runtime]; }
  get testHelp(): string {
    if (this.m.runtime === 'sql') return TEST_HELP.sql;
    return this.m.runtime === 'python' ? TEST_HELP.python : isPreviewRuntime(this.m.runtime) ? TEST_HELP.dom : TEST_HELP.js;
  }
  get instructionsHtml(): string { return renderInstructions(this.m.instructions); }
  get isPreviewRuntime(): boolean { return isPreviewRuntime(this.m.runtime); }

  ngOnInit(): void {
    this.courseSvc.adminList().subscribe({ next: r => this.courses.set((r.data ?? []).map(c => ({ _id: c._id, title: c.title }))), error: () => {} });
    this.svc.adminFolders().subscribe({ next: r => this.folders.set(r.data ?? []), error: () => {} });
    this.id = this.route.snapshot.paramMap.get('id');
    if (!this.id) {
      // "Add question" from a folder: /admin/exercises/new?folder=…&runtime=…&level=…&order=…
      const q = this.route.snapshot.queryParamMap;
      const runtime = q.get('runtime') as ExerciseRuntime | null;
      if (runtime && this.runtimes.includes(runtime)) this.m = blank(runtime);
      if (q.get('folder')) this.m.folderId = q.get('folder');
      const level = q.get('level') as AdminExercise['level'] | null;
      if (level && this.levels.includes(level)) this.m.level = level;
      if (q.get('order')) this.m.sortOrder = Number(q.get('order')) || 0;
      this.applyStarterTemplate();
      this.savedSnapshot = JSON.stringify(this.payload());
      return;
    }
    this.loading.set(true);
    this.svc.adminGet(this.id).subscribe({
      next: r => {
        const e = r.data!;
        this.m = {
          ...blank(e.runtime), ...e,
          courseId: e.courseId ? String(e.courseId) : null,
          folderId: e.folderId ? String(e.folderId) : null,
          tests: e.tests?.length ? e.tests.map(t => ({ ...t })) : [{ name: '', code: '' }],
          hints: [...(e.hints ?? [])],
          setupSql: e.setupSql ?? '',
          starterFiles: e.starterFiles.map(f => ({ ...f })),
          solutionFiles: (e.solutionFiles ?? []).map(f => ({ ...f })),
        };
        this.solutionEnabled = this.m.solutionFiles.length > 0;
        this.tagsText = (e.tags ?? []).join(', ');
        this.savedSnapshot = JSON.stringify(this.payload());
        this.loading.set(false);
      },
      error: () => { this.error.set('Could not load this exercise.'); this.loading.set(false); },
    });
  }

  ngOnDestroy(): void { this.runner.destroy(); }

  hasUnsavedChanges(): boolean {
    return !this.loading() && !this.saving() && JSON.stringify(this.payload()) !== this.savedSnapshot;
  }

  @HostListener('window:beforeunload', ['$event'])
  warnOnUnload(e: BeforeUnloadEvent): void { if (this.hasUnsavedChanges()) e.preventDefault(); }

  // ── Runtime & files ────────────────────────────────────────────────────────
  /** New exercises start with the language's template files (names + example content). */
  private applyStarterTemplate(): void {
    const template = PLAYGROUND_TEMPLATES[this.m.runtime].map(f => ({ ...f }));
    // SQL exercises keep the tables in "Database setup"; learners only edit query.sql.
    this.m.setupSql = this.m.runtime === 'sql' ? (template.find(f => f.name === 'schema.sql')?.content ?? '') : '';
    this.m.starterFiles = this.m.runtime === 'sql' ? template.filter(f => f.name !== 'schema.sql') : template;
    this.m.solutionFiles = [];
    this.solutionEnabled = false;
  }

  onRuntimeChange(r: ExerciseRuntime): void {
    const edited = this.m.starterFiles.some(f => f.content.trim() && !PLAYGROUND_TEMPLATES[this.m.runtime].some(t => t.content === f.content));
    if (edited && !confirm('Changing the language replaces the starter files with that language\'s template. Continue?')) {
      const prev = this.m.runtime;
      this.m.runtime = r; // let ngModel settle, then revert
      queueMicrotask(() => (this.m.runtime = prev));
      return;
    }
    this.m.runtime = r;
    if (this.m.folderId && !this.folderOptions.some(f => f._id === this.m.folderId)) this.m.folderId = null;
    this.applyStarterTemplate();
    this.check.set(null);
  }

  addFile(list: ExerciseFile[]): void { list.push({ name: '', content: '' }); }
  removeFile(list: ExerciseFile[], i: number): void { list.splice(i, 1); }
  fileNameInvalid(name: string): boolean { return !!name && !this.filePattern.re.test(name); }

  toggleSolution(on: boolean): void {
    this.solutionEnabled = on;
    // Start the solution from the starter code so the author only fills in the answer.
    if (on && !this.m.solutionFiles.length) this.m.solutionFiles = this.m.starterFiles.map(f => ({ ...f }));
  }

  addTest(): void { this.m.tests.push({ name: '', code: '' }); }
  removeTest(i: number): void { this.m.tests.splice(i, 1); }
  addHint(): void { this.m.hints.push(''); }
  removeHint(i: number): void { this.m.hints.splice(i, 1); }
  move<T>(list: T[], i: number, by: number): void {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
  }
  trackIndex = (i: number) => i;

  // ── System design: draw design.json on the canvas ──────────────────────────
  /** The design.json whose canvas is open (starter or solution), if any. */
  drawing: ExerciseFile | null = null;
  /** Parsed diagrams by file, reused while the text is unchanged so the canvas keeps its undo history. */
  private parsed = new WeakMap<ExerciseFile, { text: string; doc: DesignDoc | null; error: string; analysis?: DesignAnalysis | null; reqKey?: string }>();

  isDesignFile(f: ExerciseFile): boolean { return this.m.runtime === 'design' && f.name === 'design.json'; }
  private parse(f: ExerciseFile) {
    let p = this.parsed.get(f);
    if (!p || p.text !== f.content) {
      try { p = { text: f.content, doc: parseDesign(f.content), error: '' }; }
      catch (e: any) { p = { text: f.content, doc: null, error: e?.message || 'design.json is not valid.' }; }
      this.parsed.set(f, p);
    }
    return p;
  }
  designDocFor(f: ExerciseFile): DesignDoc | null { return this.parse(f).doc; }
  designErrorFor(f: ExerciseFile): string { return f.content.trim() ? this.parse(f).error : ''; }
  designAnalysisFor(f: ExerciseFile): DesignAnalysis | null {
    const p = this.parse(f), req = this.designRequirements(), key = JSON.stringify(req);
    if (p.analysis === undefined || p.reqKey !== key) {
      p.reqKey = key;
      try { p.analysis = p.doc ? analyseDesign(p.doc, req) : null; } catch { p.analysis = null; }
    }
    return p.analysis;
  }
  /** The question's requirements always come from the STARTER design.json (as on the exercise page). */
  designRequirements(): Requirements {
    const starter = this.m.starterFiles.find(f => f.name === 'design.json');
    return (starter && this.parse(starter).doc?.requirements) || {};
  }
  toggleDraw(f: ExerciseFile): void {
    if (this.drawing !== f && !f.content.trim()) f.content = serializeDesign({ version: 1, requirements: {}, nodes: [], edges: [] });
    this.drawing = this.drawing === f ? null : f;
  }
  onDraw(f: ExerciseFile, doc: DesignDoc): void {
    f.content = serializeDesign(doc);
    this.parsed.set(f, { text: f.content, doc, error: '' });
  }

  // ── Checking ───────────────────────────────────────────────────────────────
  /** Run the tests in this browser against the solution (should pass) or the starter (should fail). */
  async runChecks(which: 'solution' | 'starter'): Promise<void> {
    if (this.checking()) return;
    const tests = this.cleanTests();
    if (!tests.length) { this.error.set('Add at least one test with a name and code first.'); return; }
    this.error.set('');
    this.checking.set(which);
    this.check.set(null);
    const runtime = this.m.runtime;
    const files = which === 'solution' ? mergeFiles(this.m.starterFiles, this.m.solutionFiles) : this.m.starterFiles;
    const logs: LogLine[] = [];
    const models = new Map();
    try {
      const monaco = await loadMonaco();
      configureLanguages(monaco, runtime);
      for (const f of files.filter(x => x.name)) {
        const uri = monaco.Uri.parse(`file:///admin-check/${f.name}`);
        monaco.editor.getModel(uri)?.dispose();
        models.set(f.name, monaco.editor.createModel(f.content, languageFor(f.name), uri));
      }
      const out = await this.runner.run(runtime, {
        monaco, models, previewHost: this.checkPreview?.nativeElement, onLog: l => logs.push(l), sqlSetup: this.m.setupSql,
        ...(runtime === 'design' ? { designRequirements: this.designRequirements() } : {}),
      }, tests);
      this.check.set({ label: which === 'solution' ? 'Solution' : 'Starter code', results: out.tests ?? [], error: out.error, logs, sql: out.sql ?? null });
    } catch (e: any) {
      this.check.set({ label: which === 'solution' ? 'Solution' : 'Starter code', results: [], error: e?.message || 'The checks could not run.', logs, sql: null });
    } finally {
      for (const m of models.values()) m.dispose();
      this.checking.set(null);
    }
  }

  private cleanTests(): ExerciseTest[] {
    return this.m.tests.filter(t => t.name.trim() && t.code.trim()).map(t => ({ name: t.name.trim(), code: t.code }));
  }

  // ── Saving ─────────────────────────────────────────────────────────────────
  private payload(): Partial<AdminExercise> {
    return {
      title: this.m.title.trim(),
      slug: this.m.slug.trim(),
      summary: this.m.summary.trim(),
      instructions: this.m.instructions,
      runtime: this.m.runtime,
      level: this.m.level,
      estimatedMinutes: Number(this.m.estimatedMinutes) || 10,
      tags: this.tagsText.split(',').map(t => t.trim()).filter(Boolean),
      starterFiles: this.m.starterFiles.map(f => ({ name: f.name.trim(), content: f.content })),
      solutionFiles: this.solutionEnabled ? this.m.solutionFiles.map(f => ({ name: f.name.trim(), content: f.content })) : [],
      tests: this.cleanTests(),
      hints: this.m.hints.map(h => h.trim()).filter(Boolean),
      setupSql: this.m.runtime === 'sql' ? this.m.setupSql : '',
      access: this.m.access,
      courseId: this.m.access === 'enrolled' ? this.m.courseId : null,
      folderId: this.m.folderId || null,
      isPublished: this.m.isPublished,
      sortOrder: Number(this.m.sortOrder) || 0,
    };
  }

  private validate(p: Partial<AdminExercise>): string {
    if (!p.title) return 'Add a title.';
    if (!p.starterFiles?.length) return 'Add at least one starter file.';
    const names = p.starterFiles.map(f => f.name);
    if (names.some(n => !n)) return 'Every starter file needs a name.';
    if (new Set(names).size !== names.length) return 'Starter file names must be unique.';
    const bad = [...names, ...(p.solutionFiles ?? []).map(f => f.name)].find(n => !this.filePattern.re.test(n));
    if (bad) return `"${bad}" isn't a valid file name for ${RUNTIME_LABELS[this.m.runtime]}: use ${this.filePattern.hint}.`;
    if (!p.folderId) return 'Choose the path this question belongs to.';
    if (p.access === 'enrolled' && !p.courseId) return 'Choose the course this exercise belongs to.';
    if (p.isPublished && !p.tests?.length) return 'Add at least one test before publishing, so learners can test their code.';
    return '';
  }

  save(): void {
    const p = this.payload();
    const invalid = this.validate(p);
    if (invalid) { this.error.set(invalid); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    this.error.set('');
    this.saving.set(true);
    const req = this.id ? this.svc.adminUpdate(this.id, p) : this.svc.adminCreate(p);
    req.subscribe({
      next: r => {
        this.saving.set(false);
        this.m.slug = r.data?.slug ?? this.m.slug;
        this.savedSnapshot = JSON.stringify(this.payload());
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 2500);
        if (!this.id && r.data?._id) {
          this.id = r.data._id;
          this.router.navigate(['/admin/exercises/edit', r.data._id], { replaceUrl: true });
        }
      },
      error: err => {
        this.saving.set(false);
        this.error.set(err?.error?.message || 'Could not save the question.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    });
  }
}
