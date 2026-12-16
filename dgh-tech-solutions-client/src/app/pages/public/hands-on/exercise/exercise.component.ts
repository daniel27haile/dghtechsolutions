import { RunConsoleComponent } from '../run-console/run-console.component';
import { RunErrorComponent } from '../run-error/run-error.component';
import type { CodeLocation } from '../runtime/run-error';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, OnDestroy, ViewChild,
  computed, inject, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { SeoService } from '../../../../core/services/seo.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type * as MonacoNs from 'monaco-editor';
import { ExerciseService } from '../../../../core/services/exercise.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ExerciseDetail, ExerciseFile, ExerciseProgress, ExerciseTest, FREE_PREVIEW, MAX_EARLY_UNLOCKS, PRACTISE_ATTEMPTS, RUNTIME_LABELS,
} from '../../../../core/models/exercise';
import { renderInstructions } from '../runtime/instructions';
import { LogLine, TestResult, mergeFiles } from '../runtime/program';
import { RunOutcome, SqlOutput } from '../runtime/runners';
import { trackPosition } from '../runtime/tracks';
import { ExerciseFolderDetail, ExerciseSummary, LEVEL_LABELS } from '../../../../core/models/exercise';
import { folderPosition, levelKey } from '../runtime/folders';
import { SqlResultsComponent } from '../sql-results/sql-results.component';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { CodeRunner, PythonState, isPreviewRuntime } from '../runtime/code-runner';
import { Monaco, configureLanguages, editorFontOptions, languageFor, loadMonaco } from '../runtime/monaco';
import { DesignDoc, Requirements, analyseDesign, parseDesign } from '../runtime/design/model';
import { serializeDesign } from '../runtime/design/editor';
import { DesignCanvasComponent } from '../design-canvas/design-canvas.component';
import { SplitHandleDirective } from '../split-pane/split-handle.directive';
import { summaryLines } from '../runtime/design/summary';
import { CoachFinding, coachFindings } from '../runtime/design/coach';
import { mergeNotes, writeUpForPreview } from '../runtime/design/notes';
import { renderWriteUp } from '../runtime/design/writeup-render';
import { WriteUpHtmlDirective } from '../split-pane/write-up-html.directive';
import { CoachCardsComponent } from '../design-canvas/coach-cards.component';
import { BriefPanel } from '../split-pane/brief-panel';
import { ShareMenuComponent } from '../../../../shared/components/share-menu/share-menu.component';
import { rememberShare, sharedTokenFor } from '../runtime/share';

type OutputTab = 'preview' | 'console' | 'tests';
type SaveState = 'idle' | 'saving' | 'saved' | 'local' | 'error';

const MAX_LOG_LINES = 1000;
const draftKey = (slug: string) => `dgh_hands_on_${slug}`;

function readDraft(slug: string): ExerciseFile[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(draftKey(slug)) ?? 'null');
    return Array.isArray(v?.files) ? v.files : null;
  } catch { return null; }
}
function writeDraft(slug: string, files: ExerciseFile[]): boolean {
  try { localStorage.setItem(draftKey(slug), JSON.stringify({ files, at: Date.now() })); return true; } catch { return false; }
}
function clearDraft(slug: string): void {
  try { localStorage.removeItem(draftKey(slug)); } catch { /* storage unavailable */ }
}

export { mergeFiles };

/** Whether the design side panel (write-up) is open; remembered in this browser. */
/** System design layout: the write-up only, both side by side, or the canvas only. */
export type DesignView = 'doc' | 'both' | 'canvas';
function readDesignView(): DesignView {
  try {
    const v = localStorage.getItem('dgh_design_view');
    if (v === 'doc' || v === 'both' || v === 'canvas') return v;
    return localStorage.getItem('dgh_design_pane_open') === '0' ? 'canvas' : 'both';
  } catch { return 'both'; }
}

@Component({
  selector: 'app-exercise',
  standalone: true,
  imports: [RunConsoleComponent, RunErrorComponent, RouterLink, SqlResultsComponent, LangIconComponent, IconComponent, DesignCanvasComponent, SplitHandleDirective, CoachCardsComponent, WriteUpHtmlDirective, ShareMenuComponent],
  templateUrl: './exercise.component.html',
  styleUrl: './exercise.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExerciseComponent implements OnDestroy {
  private api = inject(ExerciseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private title = inject(Title);
  private seo = inject(SeoService);
  private toast = inject(ToastService);
  private zone = inject(NgZone);
  private destroyRef = inject(DestroyRef);
  readonly userAuth = inject(UserAuthService);

  /**
   * The editor is created once its host element is rendered (once per exercise), after the browser
   * has painted the page: the editor's script is large, and starting it first would hold back the
   * question text. The code is already on screen as a preview meanwhile (codePreview).
   */
  @ViewChild('editorHost') set editorHostRef(ref: ElementRef<HTMLDivElement> | undefined) {
    this.editorHost = ref;
    if (ref) requestAnimationFrame(() => setTimeout(() => this.initEditor()));
  }
  private editorHost?: ElementRef<HTMLDivElement>;
  @ViewChild('previewHost') previewHost?: ElementRef<HTMLDivElement>;

  readonly labels = RUNTIME_LABELS;
  readonly levelLabels = LEVEL_LABELS;
  readonly levelKey = levelKey;
  readonly exercise = signal<ExerciseDetail | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly loadError = signal('');

  readonly fileNames = signal<string[]>([]);
  readonly activeFile = signal('');
  readonly editorState = signal<'loading' | 'ready' | 'error'>('loading');

  readonly running = signal<'run' | 'check' | null>(null);
  readonly logs = signal<LogLine[]>([]);
  readonly logsTruncated = signal(false);
  readonly results = signal<TestResult[] | null>(null);
  readonly runError = signal<string | null>(null);
  readonly lastDuration = signal<number | null>(null);
  readonly outputTab = signal<OutputTab>('console');
  /** Python or PostgreSQL engine state (the two languages that load an engine first). */
  readonly pythonState = signal<PythonState>('idle');
  readonly sqlOutput = signal<SqlOutput | null>(null);

  readonly leftTab = signal<'instructions' | 'hints'>('instructions');
  readonly hintsShown = signal(0);
  readonly progress = signal<ExerciseProgress | null>(null);
  readonly saveState = signal<SaveState>('idle');
  readonly viewingSolution = signal(false);
  readonly solutionLoading = signal(false);
  /** Where this exercise sits in its language track: "Exercise 2 of 5", previous and next (same language only). */
  readonly position = signal<{ index: number; total: number; prev: ExerciseSummary | null; next: ExerciseSummary | null } | null>(null);
  /** The exercise's folder (Easy → Medium → Advanced path), when it belongs to one. */
  readonly folder = signal<ExerciseFolderDetail | null>(null);
  /** Questions in this question's path: the sign-up invitation says how many an account unlocks. */
  readonly pathTotal = computed(() => this.folder()?.levels.reduce((n, l) => n + l.exercises.length, 0) ?? 0);
  /** Where this question sits in its folder level, counting a pass that just happened. */
  readonly folderPos = computed(() => {
    const f = this.folder(), ex = this.exercise();
    return f && ex ? folderPosition(f, ex.slug, this.isPassed() ? ex.slug : null) : null;
  });
  /** Header navigation: inside the folder level when there is one, else the language track. */
  readonly nav = computed(() => {
    const fp = this.folderPos();
    if (fp) return { label: `${fp.label} · ${fp.index + 1} of ${fp.total}`, unit: 'question', prev: fp.prev, next: fp.next?.locked ? null : fp.next };
    const p = this.position();
    return p ? { label: `Exercise ${p.index + 1} of ${p.total}`, unit: 'exercise', prev: p.prev, next: p.next } : null;
  });

  readonly instructionsHtml = computed(() => renderInstructions(this.exercise()?.instructions));

  /**
   * The first file's code as plain lines, shown in the editor's place while the editor (about 1 MB)
   * loads: the code is on screen at once, and the editor replaces it without anything moving.
   */
  readonly codePreview = computed(() => {
    const ex = this.exercise();
    const first = ex?.starterFiles?.[0];
    if (!ex || ex.locked || ex.runtime === 'design' || !first) return null;
    const saved = ex.progress?.files?.length ? ex.progress.files : readDraft(ex.slug);
    return mergeFiles([first], saved)[0].content.replace(/\n$/, '').split('\n');
  });
  /** The editor's font size and line height, so the preview lines up with it. */
  readonly editorFont = editorFontOptions();
  readonly isPreviewRuntime = computed(() => isPreviewRuntime(this.exercise()?.runtime));
  readonly passedCount = computed(() => this.results()?.filter(r => r.ok).length ?? 0);
  readonly allPassed = computed(() => { const r = this.results(); return !!r && r.length > 0 && r.every(x => x.ok); });
  readonly isPassed = computed(() => this.progress()?.status === 'PASSED' || this.allPassed());
  readonly attemptsLeft = computed(() => {
    const need = this.exercise()?.solutionUnlockAttempts ?? 3;
    return Math.max(0, need - (this.progress()?.attempts ?? 0));
  });
  readonly solutionUnlocked = computed(() => this.progress()?.status === 'PASSED' || this.attemptsLeft() === 0);
  // ── System design ──
  readonly isDesign = computed(() => this.exercise()?.runtime === 'design');
  /** The learner's diagram (parsed from design.json); null until the editor has loaded. */
  readonly designDoc = signal<DesignDoc | null>(null);
  readonly solutionDesign = signal<DesignDoc | null>(null);
  /** design.json edited as text that doesn't parse: the canvas keeps the last good diagram. */
  readonly designError = signal('');
  /** The question's requirements come from the STARTER design.json, so editing your copy can't make it easier. */
  readonly designRequirements = computed<Requirements | undefined>(() => {
    const ex = this.exercise();
    if (ex?.runtime !== 'design') return undefined;
    try { return parseDesign(ex.starterFiles?.find(f => f.name === 'design.json')?.content ?? '').requirements ?? {}; } catch { return {}; }
  });
  readonly shownDesign = computed(() => this.viewingSolution() ? this.solutionDesign() ?? this.designDoc() : this.designDoc());
  /** Live analysis: recalculated on every edit, so blocks show their load as you build. */
  readonly designAnalysis = computed(() => {
    const d = this.shownDesign();
    if (!d) return null;
    try { return analyseDesign(d, this.designRequirements()); } catch { return null; }
  });
  readonly designSummary = computed(() => summaryLines(this.designAnalysis()));
  readonly showCanvas = computed(() => this.isDesign());
  private applyingCanvas = false;
  private canvasRef = viewChild(DesignCanvasComponent);
  /** The coach's cards for the Analysis tab (the same ones the canvas shows). */
  readonly designFindings = computed(() => {
    const d = this.shownDesign();
    return d ? coachFindings(d, this.designAnalysis()) : [];
  });
  showOnDiagram(f: CoachFinding): void { this.canvasRef()?.show(f.targets); }

  /** The brief on the left: resizable, and can be hidden to give the work more room. */
  readonly brief = new BriefPanel();

  // ── Write-up: Preview and "Add diagram notes" ──
  readonly writeUpPreview = signal(false);
  readonly writeUpHtml = signal('');
  toggleWriteUpPreview(): void {
    const on = !this.writeUpPreview();
    if (on) this.refreshPreview();
    this.writeUpPreview.set(on);
  }
  /** Renders the write-up shown in the editor (yours, or the model answer) and its diagrams. */
  private refreshPreview(): void {
    this.writeUpHtml.set(renderWriteUp(writeUpForPreview(this.editor?.getModel()?.getValue() ?? '')));
  }
  /** Copies the reasoning written on the diagram into answer.md (only its "Design notes" section). */
  addDiagramNotes(): void {
    const model = this.models.get('answer.md'), d = this.designDoc();
    if (!model || !d || this.viewingSolution()) return;
    const r = mergeNotes(model.getValue(), d);
    if (!r.count) { this.toast.show('No reasoning yet. Select a block on the diagram and fill in "Your reasoning".', 'info', 4500); return; }
    // An edit (not setValue), so Undo in the write-up brings the old text back.
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: r.text }], () => null);
    this.writeUpPreview.set(false);
    this.showPane('answer.md');
    this.toast.show(`Added the reasoning from ${r.count} ${r.count === 1 ? 'block or connection' : 'blocks and connections'} to your write-up.`, 'success');
  }

  // ── Design side panel (write-up or JSON) beside the canvas ──
  readonly designView = signal<DesignView>(readDesignView());
  readonly paneOpen = computed(() => this.designView() !== 'canvas');
  readonly designViews: { key: DesignView; label: string; title: string }[] = [
    { key: 'doc', label: 'Document', title: 'Only the write-up' },
    { key: 'both', label: 'Both', title: 'The diagram and the write-up side by side' },
    { key: 'canvas', label: 'Canvas', title: 'Only the diagram' },
  ];
  setDesignView(v: DesignView): void {
    this.designView.set(v);
    try { localStorage.setItem('dgh_design_view', v); } catch { /* storage unavailable */ }
    if (v !== 'canvas') queueMicrotask(() => this.editor?.layout?.());
  }
  readonly paneWidth = signal(360);
  /** Height of the output panel under the editor in px, set by dragging its handle; 0 = the layout's default split. */
  readonly outputHeight = signal(0);
  readonly workNoun = computed(() => this.isDesign() ? 'design' : 'code');
  setPaneOpen(open: boolean): void {
    if (open) { if (this.designView() === 'canvas') this.setDesignView('both'); }
    else this.setDesignView('canvas');
  }
  /** Show answer.md or design.json in the side panel (opening it if hidden). */
  showPane(name: string): void {
    if (name !== 'answer.md') this.writeUpPreview.set(false);
    this.setPaneOpen(true);
    this.openFile(name);
    // The model answer is read, not edited: show it formatted.
    if (name === 'answer.md' && this.viewingSolution()) { this.refreshPreview(); this.writeUpPreview.set(true); }
    queueMicrotask(() => this.editor?.focus());
  }

  readonly shortcut = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

  private monaco: Monaco | null = null;
  private editor: MonacoNs.editor.IStandaloneCodeEditor | null = null;
  private models = new Map<string, MonacoNs.editor.ITextModel>();
  private solutionModels = new Map<string, MonacoNs.editor.ITextModel>();
  private viewStates = new Map<string, MonacoNs.editor.ICodeEditorViewState | null>();
  private runner = new CodeRunner();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private logBuffer: LogLine[] = [];
  private logFlush: number | null = null;
  private initSeq = -1;
  private loadSeq = 0;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => this.load(p.get('slug') ?? ''));
  }

  ngOnDestroy(): void {
    this.flushSave();
    this.teardown();
    this.runner.destroy();
  }

  // ── Loading ────────────────────────────────────────────────────────────────
  private load(slug: string): void {
    const seq = ++this.loadSeq;
    this.flushSave();
    this.teardown();
    this.exercise.set(null);
    this.loading.set(true);
    this.notFound.set(false);
    this.loadError.set('');
    this.resetOutput();
    this.hintsShown.set(0);
    this.leftTab.set('instructions');
    this.position.set(null);
    this.folder.set(null);

    // A share link (?share=…) opens this question; it is remembered for the visit so saves still work.
    const share = rememberShare(slug, this.route.snapshot.queryParamMap.get('share'));
    this.api.get(slug, share).subscribe({
      next: res => {
        if (seq !== this.loadSeq) return;
        const ex = res.data!;
        this.exercise.set(ex);
        this.progress.set(ex.progress ?? null);
        this.loading.set(false);
        this.title.setTitle(`${ex.title || 'Locked question'} | Hands-on | DGH Tech Solutions`);
        if (ex.summary) this.seo.setDescription(ex.summary);
        this.outputTab.set(['web', 'react'].includes(ex.runtime) ? 'preview' : 'console');
        if (!ex.locked) this.loadPosition(ex.slug);
      },
      error: err => {
        if (seq !== this.loadSeq) return;
        this.loading.set(false);
        if (err?.status === 404) { this.notFound.set(true); this.seo.markNotFound(); }
        else this.loadError.set('This exercise could not be loaded. Check your connection and try again.');
      },
    });
  }

  retry(): void { this.load(this.route.snapshot.paramMap.get('slug') ?? ''); }

  private loadPosition(slug: string): void {
    const folderSlug = this.exercise()?.folder?.slug;
    if (folderSlug) {
      this.api.folder(folderSlug).subscribe({
        next: res => { if (this.exercise()?.slug === slug) this.folder.set(res.data ?? null); },
        error: () => { /* the level navigation is optional */ },
      });
      return;
    }
    this.api.list().subscribe({
      next: res => { if (this.exercise()?.slug === slug) this.position.set(trackPosition(res.data ?? [], slug)); },
      error: () => { /* the track navigation is optional */ },
    });
  }

  /**
   * Starts the Python or PostgreSQL engine (a few MB, then cached) so the first Run is quick. It
   * starts once the editor has loaded, so the two big downloads don't compete while the page opens;
   * pressing Run before then starts it straight away.
   */
  private warmEngine(runtime: string): void {
    if (runtime === 'python') this.runner.warmPython(st => this.pythonState.set(st)).catch(() => { /* shown via pythonState */ });
    if (runtime === 'sql') this.runner.warmSql(st => this.pythonState.set(st)).catch(() => { /* shown via pythonState */ });
  }

  // ── Editor ─────────────────────────────────────────────────────────────────
  private async initEditor(): Promise<void> {
    const ex = this.exercise();
    const host = this.editorHost?.nativeElement;
    // One initialisation per loaded exercise (initSeq guards against overlapping calls).
    if (!ex || ex.locked || !host || this.initSeq === this.loadSeq) return;
    const seq = this.loadSeq;
    this.initSeq = seq;
    this.editorState.set('loading');
    try {
      const monaco = await loadMonaco();
      if (seq !== this.loadSeq || this.exercise() !== ex) return;
      this.monaco = monaco;
      configureLanguages(monaco, ex.runtime);

      const starter = ex.starterFiles ?? [];
      const saved = ex.progress?.files?.length ? ex.progress.files : readDraft(ex.slug);
      for (const f of mergeFiles(starter, saved)) {
        const uri = monaco.Uri.parse(`file:///exercise/${f.name}`);
        monaco.editor.getModel(uri)?.dispose();
        const model = monaco.editor.createModel(f.content, languageFor(f.name), uri);
        model.updateOptions({ tabSize: ex.runtime === 'python' ? 4 : 2 });
        model.onDidChangeContent(() => this.zone.run(() => {
          if (f.name === 'design.json' && ex.runtime === 'design' && !this.applyingCanvas) this.readDesign(model.getValue());
          this.scheduleSave();
        }));
        if (f.name === 'design.json' && ex.runtime === 'design') this.readDesign(f.content);
        this.models.set(f.name, model);
      }
      this.fileNames.set(starter.map(f => f.name));

      // Monaco runs its own event loop work; keep it outside Angular change detection.
      this.zone.runOutsideAngular(() => {
        {
          this.editor = monaco.editor.create(host, {
            automaticLayout: true,
            minimap: { enabled: false },
            ...editorFontOptions(),
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
            scrollBeyondLastLine: false,
            // The last line number in full color: Monaco's dimmed one is too faint to read (contrast 1.75:1).
            renderFinalNewline: 'on',
            padding: { top: 12, bottom: 12 },
            renderLineHighlight: 'line',
            tabSize: 2,
            fixedOverflowWidgets: true,
            ariaLabel: 'Code editor',
          });
          this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => this.zone.run(() => this.execute(this.isDesign() ? 'check' : 'run')));
          this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => this.zone.run(() => this.execute('check')));
          this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => this.zone.run(() => this.flushSave()));
        }
      });
      this.openFile(ex.runtime === 'design' && starter.some(f => f.name === 'answer.md') ? 'answer.md' : starter[0]?.name ?? '');
      this.editorState.set('ready');
      this.warmEngine(ex.runtime);
    } catch {
      if (seq === this.loadSeq) { this.editorState.set('error'); this.initSeq = -1; this.warmEngine(ex.runtime); }
    }
  }

  /** Moves the editor to a line named in the output (an error's location), opening its file first. */
  goToLine(loc: CodeLocation): void {
    if (this.viewingSolution()) return;
    if (!this.editor || !this.fileNames().includes(loc.file)) return;
    if (loc.file !== this.activeFile()) this.openFile(loc.file);
    const column = loc.column ?? 1;
    this.editor.revealLineInCenter(loc.line);
    this.editor.setSelection({ startLineNumber: loc.line, startColumn: column, endLineNumber: loc.line, endColumn: column });
    this.editor.focus();
  }

  openFile(name: string): void {
    if (!this.editor || !name) return;
    const map = this.viewingSolution() ? this.solutionModels : this.models;
    const model = map.get(name) ?? this.models.get(name);
    if (!model) return;
    const current = this.activeFile();
    if (current && !this.viewingSolution()) this.viewStates.set(current, this.editor.saveViewState());
    this.editor.setModel(model);
    // Prose (the design write-up) wraps; code keeps its lines.
    this.editor.updateOptions({ wordWrap: name.endsWith('.md') ? 'on' : 'off' });
    const vs = this.viewingSolution() ? null : this.viewStates.get(name);
    if (vs) this.editor.restoreViewState(vs);
    this.activeFile.set(name);
    if (!this.showCanvas()) this.editor.focus();
  }

  /** Tab names: design exercises show "Diagram" and "Write-up" instead of file names. */
  fileLabel(name: string): string {
    if (!this.isDesign()) return name;
    return name === 'design.json' ? 'Diagram' : name === 'answer.md' ? 'Write-up' : name;
  }

  private readDesign(text: string): void {
    try { this.designDoc.set(parseDesign(text)); this.designError.set(''); }
    catch (e: any) { this.designError.set(e?.message || 'design.json is not valid.'); }
  }

  /** The canvas changed the diagram: write it back to design.json so saving, reset and tests keep working. */
  onDesignChange(doc: DesignDoc): void {
    if (this.viewingSolution()) return;
    this.designDoc.set(doc);
    this.designError.set('');
    const model = this.models.get('design.json');
    if (!model) return;
    this.applyingCanvas = true;
    try { model.setValue(serializeDesign(doc)); } finally { this.applyingCanvas = false; }
  }


  onTabKey(e: KeyboardEvent, i: number): void {
    const names = this.fileNames();
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = names[(i + step + names.length) % names.length];
    this.openFile(next);
    (document.getElementById(`ex-tab-${next}`) as HTMLElement | null)?.focus();
  }

  private currentFiles(): ExerciseFile[] {
    return this.fileNames().map(name => ({ name, content: this.models.get(name)?.getValue() ?? '' }));
  }

  resetCode(): void {
    const ex = this.exercise();
    if (!ex?.starterFiles || !confirm(`Reset to the starter ${this.workNoun()}? Your changes to this exercise will be lost.`)) return;
    this.closeSolution();
    for (const f of ex.starterFiles) this.models.get(f.name)?.setValue(f.content);
    this.flushSave();
    this.toast.show('Starter code restored.', 'success');
  }

  // ── Saving ─────────────────────────────────────────────────────────────────
  private scheduleSave(): void {
    if (this.viewingSolution()) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), 1500);
  }

  /** Save now if there are unsaved edits (and when a result needs recording). */
  flushSave(result?: { passed: number; total: number }): void {
    const pending = !!this.saveTimer;
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const ex = this.exercise();
    if (!ex || ex.locked || !this.models.size || (!pending && !result)) return;
    const files = this.currentFiles();

    if (!this.userAuth.isLoggedIn()) {
      this.saveState.set(writeDraft(ex.slug, files) ? 'local' : 'error');
      return;
    }
    this.saveState.set('saving');
    const share = ex.shared ? sharedTokenFor(ex.slug) : null;
    this.api.saveProgress(ex.slug, { files, ...(result ? { result } : {}), ...(share ? { share } : {}) }).subscribe({
      next: res => {
        if (this.exercise()?.slug !== ex.slug) return;
        this.progress.set(res.data ?? null);
        this.saveState.set('saved');
        clearDraft(ex.slug);
        // A pass in a folder unlocks the next question: reload the folder to get it.
        if (ex.folder && result && result.total > 0 && result.passed === result.total) this.loadPosition(ex.slug);
      },
      error: () => {
        if (this.exercise()?.slug !== ex.slug) return;
        // Keep the work in this browser so nothing is lost; the next save retries.
        writeDraft(ex.slug, files);
        this.saveState.set('error');
      },
    });
  }

  signInParams(): Record<string, string> { return { returnUrl: this.router.url }; }

  // ── Opening a locked question early (interview prep) ─────────────────────
  readonly maxEarly = MAX_EARLY_UNLOCKS;
  readonly freePreview = FREE_PREVIEW;

  // ── Sharing ───────────────────────────────────────────────────────────────
  /** Link that opens this question for whoever follows it (even if it is still locked for them). */
  shareUrl(ex: ExerciseDetail): string { return `/hands-on/${ex.slug}` + (ex.shareToken ? `?share=${encodeURIComponent(ex.shareToken)}` : ''); }
  /** Message for sharing right after a pass. */
  challengeText(ex: ExerciseDetail): string {
    const what = ex.runtime === 'design' ? 'System design' : this.labels[ex.runtime];
    return `I just solved "${ex.title}" (${what}, ${this.levelLabels[ex.level]}) on DGH Tech Solutions. Can you?`;
  }
  shareText(ex: ExerciseDetail): string {
    const what = ex.runtime === 'design' ? 'design question' : `${this.labels[ex.runtime]} question`;
    return `Try this ${what} on DGH Tech Solutions: ${ex.title}`;
  }
  readonly practiseAttempts = PRACTISE_ATTEMPTS;
  /** When an early-opened question locks again, e.g. "Sat 14:05". */
  practiseByLabel(iso: string): string {
    return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  }
  readonly unlocking = signal(false);

  unlockEarly(slug: string): void {
    if (this.unlocking()) return;
    this.unlocking.set(true);
    this.api.unlock(slug).subscribe({
      next: () => { this.unlocking.set(false); this.toast.show('Question unlocked. Good luck with the practice!', 'success'); this.load(slug); },
      error: err => {
        this.unlocking.set(false);
        const body = err?.error ?? {};
        const open = (body.open ?? []).map((o: { title: string }) => o.title).join(', ');
        this.toast.show((body.message || 'This question could not be opened.') + (open ? ` Opened early: ${open}.` : ''), 'error', 7000);
      },
    });
  }

  // ── Running ────────────────────────────────────────────────────────────────
  private resetOutput(): void {
    this.logBuffer = [];
    this.logs.set([]);
    this.logsTruncated.set(false);
    this.results.set(null);
    this.runError.set(null);
    this.lastDuration.set(null);
    this.sqlOutput.set(null);
  }

  private pushLog = (l: LogLine): void => {
    if (this.logs().length + this.logBuffer.length >= MAX_LOG_LINES) { this.logsTruncated.set(true); return; }
    this.logBuffer.push(l);
    // Batch bursts of output into one update per frame.
    this.logFlush ??= requestAnimationFrame(() => {
      this.logFlush = null;
      const add = this.logBuffer;
      this.logBuffer = [];
      this.zone.run(() => this.logs.update(v => [...v, ...add]));
    });
  };

  async execute(mode: 'run' | 'check'): Promise<void> {
    const ex = this.exercise();
    if (!ex || ex.locked || this.running() || this.editorState() !== 'ready') return;
    if (this.viewingSolution()) this.closeSolution();
    this.running.set(mode);
    this.resetOutput();
    const tests: ExerciseTest[] | null = mode === 'check' ? (ex.tests ?? []) : null;
    if (mode === 'run' && !this.isPreviewRuntime()) this.outputTab.set('console');

    try {
      const outcome = await this.runCode(ex, tests);
      if (this.exercise() !== ex) return;
      this.flushLogsNow();
      this.runError.set(outcome.error);
      this.lastDuration.set(outcome.durationMs);
      this.sqlOutput.set(outcome.sql ?? null);
      if (tests) {
        const results = outcome.tests ?? [];
        this.results.set(results);
        this.outputTab.set('tests');
        this.flushSave({ passed: results.filter(r => r.ok).length, total: results.length });
      } else {
        this.flushSave();
        if (outcome.error && !this.isPreviewRuntime()) this.outputTab.set('console');
      }
    } catch (e: any) {
      this.runError.set(e?.message || 'Something went wrong while running your code.');
      this.outputTab.set('console');
    } finally {
      this.running.set(null);
      this.dropTransientLogs();
    }
  }

  /** "Starting Python…" was only for while it loaded: remove it once the run is over. */
  private dropTransientLogs(): void {
    this.flushLogsNow();
    if (this.logs().some(l => l.transient)) this.logs.update(v => v.filter(l => !l.transient));
  }

  private flushLogsNow(): void {
    if (this.logFlush) { cancelAnimationFrame(this.logFlush); this.logFlush = null; }
    if (this.logBuffer.length) { const add = this.logBuffer; this.logBuffer = []; this.logs.update(v => [...v, ...add]); }
  }

  private runCode(ex: ExerciseDetail, tests: ExerciseTest[] | null): Promise<RunOutcome> {
    return this.runner.run(ex.runtime, {
      monaco: this.monaco!,
      models: this.models,
      previewHost: this.previewHost?.nativeElement,
      onLog: this.pushLog,
      onPythonState: st => this.pythonState.set(st),
      onSqlState: st => this.pythonState.set(st),
      sqlSetup: ex.setupSql ?? '',
      designRequirements: this.designRequirements(),
    }, tests);
  }

  // ── Hints & solution ───────────────────────────────────────────────────────
  showNextHint(): void { this.hintsShown.update(n => Math.min(n + 1, this.exercise()?.hints?.length ?? 0)); }

  openSolution(): void {
    const ex = this.exercise();
    if (!ex || !this.monaco || this.solutionLoading()) return;
    if (this.solutionModels.size) { this.showSolutionModels(); return; }
    this.solutionLoading.set(true);
    this.api.solution(ex.slug).subscribe({
      next: res => {
        this.solutionLoading.set(false);
        if (this.exercise() !== ex || !this.monaco) return;
        for (const f of res.data?.files ?? []) {
          const uri = this.monaco.Uri.parse(`file:///solution/${f.name}`);
          this.monaco.editor.getModel(uri)?.dispose();
          this.solutionModels.set(f.name, this.monaco.editor.createModel(f.content, languageFor(f.name), uri));
          if (f.name === 'design.json') { try { this.solutionDesign.set(parseDesign(f.content)); } catch { /* shown as JSON */ } }
        }
        this.showSolutionModels();
      },
      error: err => {
        this.solutionLoading.set(false);
        this.toast.show(err?.error?.message || 'The solution could not be loaded.', 'error');
      },
    });
  }

  private showSolutionModels(): void {
    if (this.activeFile()) this.viewStates.set(this.activeFile(), this.editor?.saveViewState() ?? null);
    this.viewingSolution.set(true);
    this.editor?.updateOptions({ readOnly: true });
    this.openFile(this.activeFile() || this.fileNames()[0]);
    if (this.activeFile() === 'answer.md') { this.refreshPreview(); this.writeUpPreview.set(true); }
  }

  closeSolution(): void {
    if (!this.viewingSolution()) return;
    this.viewingSolution.set(false);
    this.writeUpPreview.set(false);
    this.editor?.updateOptions({ readOnly: false });
    const name = this.activeFile();
    this.activeFile.set('');
    this.openFile(name || this.fileNames()[0]);
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────
  private teardown(): void {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    this.runner.clearPreview(this.previewHost?.nativeElement);
    // The editor's host element is re-rendered for each exercise, so the editor is recreated too.
    this.editor?.dispose();
    this.editor = null;
    for (const m of [...this.models.values(), ...this.solutionModels.values()]) m.dispose();
    this.models.clear();
    this.solutionModels.clear();
    this.viewStates.clear();
    this.fileNames.set([]);
    this.activeFile.set('');
    this.viewingSolution.set(false);
    this.designDoc.set(null);
    this.solutionDesign.set(null);
    this.designError.set('');
    this.writeUpPreview.set(false);
    this.saveState.set('idle');
    this.editorState.set('loading');
    // Python stays warm across exercises; it is only stopped when the page closes.
  }
}
