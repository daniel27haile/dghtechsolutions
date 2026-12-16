import { RunConsoleComponent } from '../run-console/run-console.component';
import { RunErrorComponent } from '../run-error/run-error.component';
import type { CodeLocation } from '../runtime/run-error';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, NgZone, OnDestroy, ViewChild, computed, inject, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import type * as MonacoNs from 'monaco-editor';
import { PlaygroundService, QuestionInput } from '../../../../core/services/playground.service';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ExerciseFile, ExerciseRuntime, Playground, PlaygroundQuestion, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LogLine, mergeFiles } from '../runtime/program';
import { SqlOutput } from '../runtime/runners';
import { SqlResultsComponent } from '../sql-results/sql-results.component';
import { LangPickerComponent } from '../lang-picker/lang-picker.component';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';
import { CodeRunner, PythonState, isPreviewRuntime } from '../runtime/code-runner';
import { Monaco, configureLanguages, editorFontOptions, languageFor, loadMonaco } from '../runtime/monaco';
import { PLAYGROUND_TEMPLATES } from '../runtime/templates';
import { DesignDoc, analyseDesign, parseDesign } from '../runtime/design/model';
import { serializeDesign } from '../runtime/design/editor';
import { summaryLines } from '../runtime/design/summary';
import { CoachFinding, coachFindings } from '../runtime/design/coach';
import { mergeNotes, writeUpForPreview } from '../runtime/design/notes';
import { renderWriteUp } from '../runtime/design/writeup-render';
import { WriteUpHtmlDirective } from '../split-pane/write-up-html.directive';
import { CoachCardsComponent } from '../design-canvas/coach-cards.component';
import { BriefPanel } from '../split-pane/brief-panel';
import { DesignCanvasComponent } from '../design-canvas/design-canvas.component';
import { SplitHandleDirective } from '../split-pane/split-handle.directive';
import { PlaygroundPickerComponent } from './playground-picker.component';
import { QuestionListComponent, QuestionMove, QuestionRename } from './question-list.component';

type SaveState = 'idle' | 'saving' | 'saved' | 'local' | 'error';
interface Draft { files: ExerciseFile[]; notes: string; }

const RUNTIMES: ExerciseRuntime[] = ['javascript', 'typescript', 'python', 'web', 'react', 'sql', 'design'];
const MAX_LOG_LINES = 1000;
const LAST_KEY = 'dgh_playground_last';
const draftKey = (r: ExerciseRuntime) => `dgh_playground_${r}`;

function readDraft(r: ExerciseRuntime): Draft | null {
  try {
    const v = JSON.parse(localStorage.getItem(draftKey(r)) ?? 'null');
    return v && Array.isArray(v.files) ? { files: v.files, notes: typeof v.notes === 'string' ? v.notes : '' } : null;
  } catch { return null; }
}
function writeDraft(r: ExerciseRuntime, d: Draft): boolean {
  try { localStorage.setItem(draftKey(r), JSON.stringify({ ...d, at: Date.now() })); localStorage.setItem(LAST_KEY, r); return true; } catch { return false; }
}
function clearDraft(r: ExerciseRuntime): void {
  try { localStorage.removeItem(draftKey(r)); } catch { /* storage unavailable */ }
}
/** The question a learner last had open in each saved playground (this browser only). */
const lastQuestionKey = (id: string) => `dgh_playground_q_${id}`;
function readLastQuestion(id: string): string | null {
  try { return localStorage.getItem(lastQuestionKey(id)); } catch { return null; }
}
function rememberQuestion(id: string, qid: string): void {
  try { localStorage.setItem(lastQuestionKey(id), qid); } catch { /* storage unavailable */ }
}
function lastRuntime(): ExerciseRuntime {
  try { const v = localStorage.getItem(LAST_KEY); return RUNTIMES.includes(v as ExerciseRuntime) ? v as ExerciseRuntime : 'javascript'; } catch { return 'javascript'; }
}

/**
 * Free-form code playground. Without an id it's a scratch pad kept in this browser
 * (one per language); signed-in learners can save it to "Your playgrounds", after
 * which it lives at /hands-on/playground/:id and autosaves to their account.
 * A saved playground holds several questions, each with its own notes and code;
 * the editor shows the open question.
 */
/** Example text for the notes and the save-name field, per language. */
const PLAYGROUND_COPY: Record<ExerciseRuntime, { notes: string; notesHint: string; saveName: string }> = {
  javascript: { notes: 'e.g. Write a function that reverses a string without using reverse().', notesHint: 'Write the question or task you\'re practicing. It\'s saved with your code.', saveName: 'e.g. string-practice' },
  typescript: { notes: 'e.g. Write a typed function that groups users by role and returns Record<Role, User[]>.', notesHint: 'Write the question or task you\'re practicing. It\'s saved with your code.', saveName: 'e.g. typescript-generics' },
  python: { notes: 'e.g. Read numbers from input and print their average, rounded to 2 places.', notesHint: 'Write the question or task you\'re practicing. It\'s saved with your code.', saveName: 'e.g. python-basics' },
  web: { notes: 'e.g. Build a pricing card that stacks on phones and has a hover state.', notesHint: 'Write the page or component you\'re building. It\'s saved with your code.', saveName: 'e.g. pricing-card' },
  react: { notes: 'e.g. Build a counter with + and − buttons, a reset, and no negative numbers.', notesHint: 'Write the component you\'re building. It\'s saved with your code.', saveName: 'e.g. react-counter' },
  sql: { notes: 'e.g. List each department with its average salary, highest first.', notesHint: 'Write the question you\'re answering with SQL. It\'s saved with your queries.', saveName: 'e.g. sql-joins' },
  design: { notes: 'e.g. Design a URL shortener: 1,000 new links/s, 50,000 redirects/s, p99 under 100 ms, 99.9% available.', notesHint: 'Write the system you\'re designing. It\'s saved with your diagram and write-up. Set the numbers in "Your targets" on the canvas.', saveName: 'e.g. url-shortener' },
};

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
  selector: 'app-playground',
  standalone: true,
  imports: [RunConsoleComponent, RunErrorComponent, RouterLink, SqlResultsComponent, LangIconComponent, LangPickerComponent, PlaygroundPickerComponent, QuestionListComponent, DesignCanvasComponent, SplitHandleDirective, CoachCardsComponent, WriteUpHtmlDirective],
  templateUrl: './playground.component.html',
  styleUrl: './playground.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaygroundComponent implements OnDestroy {
  private api = inject(PlaygroundService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private titleSvc = inject(Title);
  private toast = inject(ToastService);
  private zone = inject(NgZone);
  private destroyRef = inject(DestroyRef);
  readonly userAuth = inject(UserAuthService);

  @ViewChild('editorHost') set editorHostRef(ref: ElementRef<HTMLDivElement> | undefined) {
    this.editorHost = ref;
    if (ref) queueMicrotask(() => this.applyPending());
  }
  private editorHost?: ElementRef<HTMLDivElement>;
  @ViewChild('previewHost') previewHost?: ElementRef<HTMLDivElement>;
  @ViewChild('actionsMenu') actionsMenu?: ElementRef<HTMLElement>;
  /** Focus the name field as soon as a rename or save-name form opens. */
  @ViewChild('nameField') set nameFieldRef(ref: ElementRef<HTMLInputElement> | undefined) {
    if (ref) queueMicrotask(() => { ref.nativeElement.focus(); ref.nativeElement.select(); });
  }

  readonly labels = RUNTIME_LABELS;
  readonly runtimes = RUNTIMES;
  readonly runtime = signal<ExerciseRuntime>('javascript');
  readonly playgroundId = signal<string | null>(null);
  readonly title = signal('Untitled playground');
  readonly notes = signal('');
  readonly loading = signal(false);
  readonly notFound = signal(false);
  readonly saving = signal(false);
  readonly mine = signal<Playground[]>([]);
  readonly questions = signal<PlaygroundQuestion[]>([]);
  readonly activeQ = signal<string | null>(null);
  readonly qBusy = signal(false);
  readonly editingTitle = signal(false);
  readonly naming = signal(false);
  readonly menuOpen = signal(false);
  readonly activeQuestion = computed(() => this.questions().find(q => q._id === this.activeQ()) ?? null);

  readonly fileNames = signal<string[]>([]);
  readonly activeFile = signal('');
  readonly editorState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly running = signal(false);
  readonly logs = signal<LogLine[]>([]);
  readonly logsTruncated = signal(false);
  readonly runError = signal<string | null>(null);
  readonly lastDuration = signal<number | null>(null);
  readonly outputTab = signal<'preview' | 'console'>('console');
  /** Python or PostgreSQL engine state. */
  readonly pythonState = signal<PythonState>('idle');
  readonly sqlOutput = signal<SqlOutput | null>(null);
  readonly saveState = signal<SaveState>('idle');

  readonly isPreview = computed(() => isPreviewRuntime(this.runtime()));
  readonly isSaved = computed(() => !!this.playgroundId());
  // ── System design: design.json is edited on the canvas ──
  readonly isDesign = computed(() => this.runtime() === 'design');
  readonly designDoc = signal<DesignDoc | null>(null);
  readonly designError = signal('');
  /** Live analysis against the requirements written in the playground's own design.json. */
  readonly designAnalysis = computed(() => {
    const d = this.designDoc();
    if (!d) return null;
    try { return analyseDesign(d); } catch { return null; }
  });
  readonly designSummary = computed(() => summaryLines(this.designAnalysis()));
  readonly showCanvas = computed(() => this.isDesign());
  private applyingCanvas = false;
  private canvasRef = viewChild(DesignCanvasComponent);
  readonly designFindings = computed(() => {
    const d = this.designDoc();
    return d ? coachFindings(d, this.designAnalysis()) : [];
  });
  showOnDiagram(f: CoachFinding): void { this.canvasRef()?.show(f.targets); }

  /** Questions and notes on the left: resizable, and can be hidden to give the work more room. */
  readonly brief = new BriefPanel();

  // ── Write-up: Preview and "Add diagram notes" ──
  readonly writeUpPreview = signal(false);
  readonly writeUpHtml = signal('');
  toggleWriteUpPreview(): void {
    const on = !this.writeUpPreview();
    if (on) this.writeUpHtml.set(renderWriteUp(writeUpForPreview(this.models.get('answer.md')?.getValue() ?? '')));
    this.writeUpPreview.set(on);
  }
  /** Copies the reasoning written on the diagram into answer.md (only its "Design notes" section). */
  addDiagramNotes(): void {
    const model = this.models.get('answer.md'), d = this.designDoc();
    if (!model || !d) return;
    const r = mergeNotes(model.getValue(), d);
    if (!r.count) { this.toast.show('No reasoning yet. Select a block on the diagram and fill in "Your reasoning".', 'info', 4500); return; }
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
  /** Placeholders and hints that match the chosen language. */
  readonly copy = computed(() => PLAYGROUND_COPY[this.runtime()]);
  setPaneOpen(open: boolean): void {
    if (open) { if (this.designView() === 'canvas') this.setDesignView('both'); }
    else this.setDesignView('canvas');
  }
  /** Show answer.md or design.json in the side panel (opening it if hidden). */
  showPane(name: string): void {
    if (name !== 'answer.md') this.writeUpPreview.set(false);
    this.setPaneOpen(true);
    this.openFile(name);
    queueMicrotask(() => this.editor?.focus());
  }

  readonly shortcut = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

  private monaco: Monaco | null = null;
  private editor: MonacoNs.editor.IStandaloneCodeEditor | null = null;
  private models = new Map<string, MonacoNs.editor.ITextModel>();
  private viewStates = new Map<string, MonacoNs.editor.ICodeEditorViewState | null>();
  private runner = new CodeRunner();
  private pending: { runtime: ExerciseRuntime; files: ExerciseFile[] } | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private dirty = { files: false, notes: false };
  private logBuffer: LogLine[] = [];
  private logFlush: number | null = null;
  private seq = 0;

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([p, q]) => this.open(p.get('id'), q.get('lang')));
    if (this.userAuth.isLoggedIn()) this.loadMine();
  }

  ngOnDestroy(): void {
    this.flushSave();
    this.runner.destroy();
    this.editor?.dispose();
    for (const m of this.models.values()) m.dispose();
  }

  // ── Opening ────────────────────────────────────────────────────────────────
  private open(id: string | null, lang: string | null): void {
    if (id && id === this.playgroundId()) return;
    const seq = ++this.seq;
    this.flushSave();
    this.resetOutput();
    this.notFound.set(false);

    if (!id) {
      const runtime = RUNTIMES.includes(lang as ExerciseRuntime) ? lang as ExerciseRuntime : lastRuntime();
      if (this.playgroundId() === null && runtime === this.runtime() && this.models.size) return; // same scratch pad
      this.playgroundId.set(null);
      this.title.set('Untitled playground');
      this.questions.set([]);
      this.activeQ.set(null);
      this.editingTitle.set(false);
      this.menuOpen.set(false);
      const draft = readDraft(runtime);
      this.notes.set(draft?.notes ?? '');
      this.titleSvc.setTitle(`${RUNTIME_LABELS[runtime]} playground | DGH Tech Solutions`);
      this.setFiles(runtime, mergeFiles(PLAYGROUND_TEMPLATES[runtime], draft?.files));
      return;
    }

    this.loading.set(true);
    this.api.get(id).subscribe({
      next: res => {
        if (seq !== this.seq) return;
        const p = res.data!;
        this.loading.set(false);
        this.playgroundId.set(p._id);
        this.title.set(p.title);
        this.naming.set(false);
        this.editingTitle.set(false);
        this.menuOpen.set(false);
        this.titleSvc.setTitle(`${p.title} | Playground | DGH Tech Solutions`);
        const qs = p.questions ?? [];
        this.questions.set(qs);
        const last = readLastQuestion(p._id);
        const q = qs.find(x => x._id === last) ?? qs[0];
        this.activeQ.set(q?._id ?? null);
        this.notes.set(q?.notes ?? '');
        this.setFiles(p.runtime, mergeFiles(PLAYGROUND_TEMPLATES[p.runtime], q?.files));
        this.saveState.set('saved');
      },
      error: err => {
        if (seq !== this.seq) return;
        this.loading.set(false);
        if (err?.status === 404) this.notFound.set(true);
        else this.toast.show('This playground could not be loaded.', 'error');
      },
    });
  }

  private loadMine(): void {
    this.api.list().subscribe({ next: res => this.mine.set(res.data ?? []), error: () => { /* the picker is optional */ } });
  }

  /** Swap the editor's files (and language settings) for a runtime. */
  private setFiles(runtime: ExerciseRuntime, files: ExerciseFile[]): void {
    this.runtime.set(runtime);
    this.outputTab.set(isPreviewRuntime(runtime) ? 'preview' : 'console');
    this.runner.clearPreview(this.previewHost?.nativeElement);
    if (runtime === 'python') this.runner.warmPython(s => this.pythonState.set(s)).catch(() => { /* shown via pythonState */ });
    if (runtime === 'sql') this.runner.warmSql(s => this.pythonState.set(s)).catch(() => { /* shown via pythonState */ });
    this.pending = { runtime, files };
    this.applyPending();
  }

  private async applyPending(): Promise<void> {
    const host = this.editorHost?.nativeElement;
    const next = this.pending;
    if (!host || !next) return;
    this.pending = null;
    try {
      const monaco = this.monaco ?? await loadMonaco();
      this.monaco = monaco;
      configureLanguages(monaco, next.runtime);
      this.editor?.setModel(null);
      for (const m of this.models.values()) m.dispose();
      this.models.clear();
      this.viewStates.clear();
      this.designDoc.set(null);
      this.designError.set('');
      this.writeUpPreview.set(false);
      for (const f of next.files) {
        const uri = monaco.Uri.parse(`file:///playground/${f.name}`);
        monaco.editor.getModel(uri)?.dispose();
        const model = monaco.editor.createModel(f.content, languageFor(f.name), uri);
        model.updateOptions({ tabSize: next.runtime === 'python' ? 4 : 2 });
        const design = next.runtime === 'design' && f.name === 'design.json';
        model.onDidChangeContent(() => this.zone.run(() => {
          if (design && !this.applyingCanvas) this.readDesign(model.getValue());
          this.markDirty('files');
        }));
        if (design) this.readDesign(f.content);
        this.models.set(f.name, model);
      }
      this.fileNames.set(next.files.map(f => f.name));
      if (!this.editor) {
        this.zone.runOutsideAngular(() => {
          this.editor = monaco.editor.create(host, {
            automaticLayout: true, minimap: { enabled: false }, ...editorFontOptions(),
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
            scrollBeyondLastLine: false, renderFinalNewline: 'on', padding: { top: 12, bottom: 12 }, tabSize: 2, fixedOverflowWidgets: true,
            ariaLabel: 'Code editor',
          });
          this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => this.zone.run(() => this.run()));
          this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => this.zone.run(() => this.flushSave()));
        });
      }
      this.activeFile.set('');
      this.openFile(next.runtime === 'design' && next.files.some(f => f.name === 'answer.md') ? 'answer.md' : next.files[0]?.name ?? '');
      this.editorState.set('ready');
    } catch {
      this.editorState.set('error');
    }
  }

  retryEditor(): void {
    this.editorState.set('loading');
    this.pending = { runtime: this.runtime(), files: mergeFiles(PLAYGROUND_TEMPLATES[this.runtime()], this.activeQuestion()?.files) };
    this.applyPending();
  }

  /** Moves the editor to a line named in the output (an error's location), opening its file first. */
  goToLine(loc: CodeLocation): void {
    if (!this.editor || !this.fileNames().includes(loc.file)) return;
    if (loc.file !== this.activeFile()) this.openFile(loc.file);
    const column = loc.column ?? 1;
    this.editor.revealLineInCenter(loc.line);
    this.editor.setSelection({ startLineNumber: loc.line, startColumn: column, endLineNumber: loc.line, endColumn: column });
    this.editor.focus();
  }

  openFile(name: string): void {
    const model = this.models.get(name);
    if (!this.editor || !model) return;
    if (this.activeFile()) this.viewStates.set(this.activeFile(), this.editor.saveViewState());
    this.editor.setModel(model);
    // Prose (the design write-up) wraps; code keeps its lines.
    this.editor.updateOptions({ wordWrap: name.endsWith('.md') ? 'on' : 'off' });
    const vs = this.viewStates.get(name);
    if (vs) this.editor.restoreViewState(vs);
    this.activeFile.set(name);
    if (!this.showCanvas()) this.editor.focus();
  }

  fileLabel(name: string): string {
    if (!this.isDesign()) return name;
    return name === 'design.json' ? 'Diagram' : name === 'answer.md' ? 'Write-up' : name;
  }

  private readDesign(text: string): void {
    try { this.designDoc.set(parseDesign(text)); this.designError.set(''); }
    catch (e: any) { this.designError.set(e?.message || 'design.json is not valid.'); }
  }

  /** The canvas changed the diagram: write it back to design.json (saving and Reset work on the file). */
  onDesignChange(doc: DesignDoc): void {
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
    (document.getElementById(`pg-tab-${next}`) as HTMLElement | null)?.focus();
  }

  /** Scratch pads only: switch language (each language keeps its own draft). */
  chooseRuntime(r: ExerciseRuntime): void {
    if (this.isSaved() || r === this.runtime()) return;
    this.flushSave();
    this.router.navigate([], { relativeTo: this.route, queryParams: { lang: r }, replaceUrl: true });
  }

  openMine(id: string): void {
    if (id) this.router.navigate(['/hands-on/playground', id]);
  }

  private currentFiles(): ExerciseFile[] {
    return this.fileNames().map(name => ({ name, content: this.models.get(name)?.getValue() ?? '' }));
  }

  resetCode(): void {
    const q = this.activeQuestion();
    const message = q
      ? `Replace the ${this.workNoun()} for "${q.title}" with the ${RUNTIME_LABELS[this.runtime()]} starter ${this.workNoun()}? Its notes stay.`
      : `Replace your ${this.workNoun()} with the ${RUNTIME_LABELS[this.runtime()]} starter ${this.workNoun()}?`;
    if (!confirm(message)) return;
    for (const f of PLAYGROUND_TEMPLATES[this.runtime()]) this.models.get(f.name)?.setValue(f.content);
    this.flushSave();
  }

  // ── Notes ──────────────────────────────────────────────────────────────────
  onNotes(value: string): void { this.notes.set(value); this.markDirty('notes'); }

  // ── Questions ──────────────────────────────────────────────────────────────
  /** Open another question: save the current one first, then load its notes and code. */
  selectQuestion(qid: string): void {
    const id = this.playgroundId();
    if (!id || qid === this.activeQ()) return;
    const q = this.questions().find(x => x._id === qid);
    if (!q) return;
    this.flushSave();
    this.activeQ.set(qid);
    rememberQuestion(id, qid);
    this.notes.set(q.notes);
    this.resetOutput();
    this.setFiles(this.runtime(), mergeFiles(PLAYGROUND_TEMPLATES[this.runtime()], q.files));
  }

  addQuestion(): void {
    const id = this.playgroundId();
    if (!id || this.qBusy()) return;
    this.flushSave();
    this.qBusy.set(true);
    this.api.addQuestion(id, { files: PLAYGROUND_TEMPLATES[this.runtime()] }).subscribe({
      next: res => {
        this.qBusy.set(false);
        if (this.playgroundId() !== id || !res.data) return;
        this.questions.update(list => [...list, res.data!]);
        this.syncMine();
        this.selectQuestion(res.data._id);
      },
      error: err => { this.qBusy.set(false); this.toast.show(err?.error?.message || 'The question could not be added.', 'error'); },
    });
  }

  renameQuestion({ id: qid, title }: QuestionRename): void {
    const id = this.playgroundId();
    const before = this.questions();
    if (!id) return;
    this.questions.update(list => list.map(q => q._id === qid ? { ...q, title } : q));
    this.api.updateQuestion(id, qid, { title }).subscribe({
      next: res => this.questions.update(list => list.map(q => q._id === qid ? { ...q, title: res.data?.title ?? title } : q)),
      error: () => { this.questions.set(before); this.toast.show('The question could not be renamed.', 'error'); },
    });
  }

  toggleDone(qid: string): void {
    const id = this.playgroundId();
    const q = this.questions().find(x => x._id === qid);
    if (!id || !q) return;
    const done = !q.done;
    this.questions.update(list => list.map(x => x._id === qid ? { ...x, done } : x));
    this.syncMine();
    this.api.updateQuestion(id, qid, { done }).subscribe({
      error: () => {
        this.questions.update(list => list.map(x => x._id === qid ? { ...x, done: !done } : x));
        this.syncMine();
        this.toast.show('That change could not be saved.', 'error');
      },
    });
  }

  removeQuestion(qid: string): void {
    const id = this.playgroundId();
    const list = this.questions();
    const i = list.findIndex(q => q._id === qid);
    if (!id || i < 0 || list.length < 2) return;
    if (!confirm(`Delete "${list[i].title}" with its notes and code? This can't be undone.`)) return;
    this.qBusy.set(true);
    this.api.deleteQuestion(id, qid).subscribe({
      next: () => {
        this.qBusy.set(false);
        if (this.playgroundId() !== id) return;
        const wasActive = this.activeQ() === qid;
        if (wasActive) { this.dirty = { files: false, notes: false }; if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; } }
        this.questions.update(l => l.filter(q => q._id !== qid));
        this.syncMine();
        if (wasActive) {
          const next = this.questions()[Math.min(i, this.questions().length - 1)];
          this.activeQ.set(null);
          this.selectQuestion(next._id);
        }
      },
      error: err => { this.qBusy.set(false); this.toast.show(err?.error?.message || 'The question could not be deleted.', 'error'); },
    });
  }

  moveQuestion({ id: qid, by }: QuestionMove): void {
    const id = this.playgroundId();
    const before = this.questions();
    const i = before.findIndex(q => q._id === qid);
    const j = i + by;
    if (!id || i < 0 || j < 0 || j >= before.length) return;
    const next = [...before];
    [next[i], next[j]] = [next[j], next[i]];
    this.questions.set(next);
    this.api.reorderQuestions(id, next.map(q => q._id)).subscribe({
      error: () => { this.questions.set(before); this.toast.show('The new order could not be saved.', 'error'); },
    });
  }

  /** Keep the "Your playgrounds" list in step with this playground's name and progress. */
  private syncMine(): void {
    const id = this.playgroundId();
    const qs = this.questions();
    this.mine.update(list => list.map(p => p._id === id
      ? { ...p, title: this.title(), questionCount: qs.length, doneCount: qs.filter(q => q.done).length }
      : p));
  }

  // ── Name, menu, duplicate ──────────────────────────────────────────────────
  startRename(): void { this.menuOpen.set(false); this.editingTitle.set(true); }

  saveTitle(value: string, e?: Event): void {
    e?.preventDefault();
    const id = this.playgroundId();
    const title = value.trim() || 'Untitled playground';
    this.editingTitle.set(false);
    if (!id || title === this.title()) return;
    const before = this.title();
    this.title.set(title);
    this.syncMine();
    this.api.rename(id, title).subscribe({
      next: res => {
        const saved = res.data?.title ?? title;
        this.title.set(saved);
        this.titleSvc.setTitle(`${saved} | Playground | DGH Tech Solutions`);
        this.syncMine();
        this.toast.show('Playground renamed.', 'success');
      },
      error: () => { this.title.set(before); this.syncMine(); this.toast.show('The playground could not be renamed.', 'error'); },
    });
  }

  duplicate(): void {
    const id = this.playgroundId();
    this.menuOpen.set(false);
    if (!id) return;
    this.flushSave();
    this.api.duplicate(id).subscribe({
      next: res => {
        const copy = res.data!;
        this.mine.update(list => [copy, ...list]);
        this.toast.show(`Copied as "${copy.title}".`, 'success');
        this.router.navigate(['/hands-on/playground', copy._id]);
      },
      error: err => this.toast.show(err?.error?.message || 'The playground could not be copied.', 'error'),
    });
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    if (this.menuOpen() && !this.actionsMenu?.nativeElement.contains(e.target as Node)) this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.menuOpen.set(false); }

  // ── Saving ─────────────────────────────────────────────────────────────────
  private markDirty(what: keyof PlaygroundComponent['dirty']): void {
    this.dirty[what] = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), this.isSaved() ? 1500 : 600);
  }

  flushSave(): void {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const { files, notes } = this.dirty;
    if (!files && !notes) return;
    this.dirty = { files: false, notes: false };
    const runtime = this.runtime();
    const id = this.playgroundId();

    if (!id) {
      this.saveState.set(writeDraft(runtime, { files: this.currentFiles(), notes: this.notes() }) ? 'local' : 'error');
      return;
    }
    const qid = this.activeQ();
    if (!qid) return;
    const body: QuestionInput = {};
    if (files) body.files = this.currentFiles();
    if (notes) body.notes = this.notes();
    // Keep the local copy current, so switching back to this question shows the latest code.
    this.questions.update(list => list.map(q => q._id === qid ? { ...q, ...body } : q));
    this.saveState.set('saving');
    this.api.updateQuestion(id, qid, body).subscribe({
      next: () => {
        if (this.playgroundId() === id && this.activeQ() === qid) this.saveState.set('saved');
      },
      error: () => {
        if (this.playgroundId() !== id) return;
        if (this.activeQ() === qid) {
          Object.assign(this.dirty, { files: this.dirty.files || files, notes: this.dirty.notes || notes });
          this.saveState.set('error');
        } else {
          const title = this.questions().find(q => q._id === qid)?.title ?? 'a question';
          this.toast.show(`Your latest changes to "${title}" could not be saved. Open it and try again.`, 'error');
        }
      },
    });
  }

  /** Save the scratch pad to the learner's account under the name they chose. */
  saveToAccount(name: string, e?: Event): void {
    e?.preventDefault();
    if (this.saving() || this.isSaved()) return;
    const runtime = this.runtime();
    this.saving.set(true);
    const title = name.trim() || 'Untitled playground';
    this.api.create({ title, runtime, questions: [{ title: 'Question 1', notes: this.notes(), files: this.currentFiles() }] }).subscribe({
      next: res => {
        this.saving.set(false);
        this.naming.set(false);
        const p = res.data!;
        clearDraft(runtime);
        this.dirty = { files: false, notes: false };
        if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
        const qs = p.questions ?? [];
        this.mine.update(list => [{ _id: p._id, title: p.title, runtime: p.runtime, createdAt: p.createdAt, updatedAt: p.updatedAt, questionCount: qs.length, doneCount: 0 }, ...list]);
        this.title.set(p.title);
        this.questions.set(qs);
        this.activeQ.set(qs[0]?._id ?? null);
        this.titleSvc.setTitle(`${p.title} | Playground | DGH Tech Solutions`);
        this.playgroundId.set(p._id); // keeps the editor as is when the route changes
        this.saveState.set('saved');
        this.router.navigate(['/hands-on/playground', p._id], { replaceUrl: true });
        this.toast.show('Saved to your playgrounds.', 'success');
      },
      error: err => {
        this.saving.set(false);
        this.toast.show(err?.error?.message || 'Your playground could not be saved.', 'error');
      },
    });
  }

  deletePlayground(): void {
    const id = this.playgroundId();
    this.menuOpen.set(false);
    const count = this.questions().length;
    const what = count > 1 ? ` and all ${count} questions in it` : '';
    if (!id || !confirm(`Delete "${this.title()}"${what}? This can't be undone.`)) return;
    this.api.remove(id).subscribe({
      next: () => {
        this.dirty = { files: false, notes: false };
        this.mine.update(list => list.filter(p => p._id !== id));
        this.toast.show('Playground deleted.', 'success');
        this.playgroundId.set(null);
        this.models.clear(); // force the scratch pad to reload
        this.router.navigate(['/hands-on/playground'], { queryParams: { lang: this.runtime() } });
      },
      error: () => this.toast.show('The playground could not be deleted.', 'error'),
    });
  }

  signInParams(): Record<string, string> { return { returnUrl: this.router.url }; }

  // ── Running ────────────────────────────────────────────────────────────────
  private resetOutput(): void {
    this.logBuffer = [];
    this.logs.set([]);
    this.logsTruncated.set(false);
    this.runError.set(null);
    this.lastDuration.set(null);
    this.sqlOutput.set(null);
  }

  private pushLog = (l: LogLine): void => {
    if (this.logs().length + this.logBuffer.length >= MAX_LOG_LINES) { this.logsTruncated.set(true); return; }
    this.logBuffer.push(l);
    this.logFlush ??= requestAnimationFrame(() => {
      this.logFlush = null;
      const add = this.logBuffer;
      this.logBuffer = [];
      this.zone.run(() => this.logs.update(v => [...v, ...add]));
    });
  };

  private flushLogsNow(): void {
    if (this.logFlush) { cancelAnimationFrame(this.logFlush); this.logFlush = null; }
    if (this.logBuffer.length) { const add = this.logBuffer; this.logBuffer = []; this.logs.update(v => [...v, ...add]); }
  }

  async run(): Promise<void> {
    if (this.running() || this.editorState() !== 'ready' || !this.monaco) return;
    this.running.set(true);
    this.resetOutput();
    if (!this.isPreview()) this.outputTab.set('console');
    const runtime = this.runtime();
    try {
      const outcome = await this.runner.run(runtime, {
        monaco: this.monaco,
        models: this.models,
        previewHost: this.previewHost?.nativeElement,
        onLog: this.pushLog,
        onPythonState: s => this.pythonState.set(s),
        onSqlState: s => this.pythonState.set(s),
      }, null);
      this.flushLogsNow();
      this.runError.set(outcome.error);
      this.lastDuration.set(outcome.durationMs);
      this.sqlOutput.set(outcome.sql ?? null);
      if (outcome.error && !this.isPreview()) this.outputTab.set('console');
    } catch (e: any) {
      this.runError.set(e?.message || 'Something went wrong while running your code.');
      this.outputTab.set('console');
    } finally {
      this.running.set(false);
      this.flushSave();
      // "Starting Python…" was only for while it loaded: remove it once the run is over.
      this.flushLogsNow();
      if (this.logs().some(l => l.transient)) this.logs.update(v => v.filter(l => !l.transient));
    }
  }
}
