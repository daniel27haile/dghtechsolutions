/**
 * Runs the code in a set of editor models for any runtime. Shared by the exercise
 * page (Run + Check) and the playground (Run only). Holds the warm Python worker
 * and the current preview iframe so callers only manage their own UI state.
 */
import type * as MonacoNs from 'monaco-editor';
import { ExerciseRuntime, ExerciseTest } from '../../../../core/models/exercise';
import {
  LogLine, VENDOR, absoluteUrl, buildModuleProgram, buildReactDocument, buildScriptProgram, buildWebDocument, importsLocalFile,
} from './program';
import { PreviewSession, PythonRunner, RunOutcome, SqlRunner, runJavaScript } from './runners';
import { Monaco, compileModel, typeErrors } from './monaco';
import { DesignAnalysis, Requirements, analyseDesign, parseDesign } from './design/model';
import { designTestSource } from './design/prelude';

export type PythonState = 'idle' | 'loading' | 'ready' | 'error';

export interface RunContext {
  monaco: Monaco;
  /** Editor models by file name, in tab order. */
  models: Map<string, MonacoNs.editor.ITextModel>;
  /** Element the preview iframe is rendered into (HTML / React). */
  previewHost: HTMLElement | undefined;
  onLog: (line: LogLine) => void;
  onPythonState?: (state: PythonState) => void;
  /**
   * Design exercises: the question's requirements, taken from the exercise's STARTER design.json
   * so editing your own copy can't make a question easier. Omitted in the playground.
   */
  designRequirements?: Requirements;
  /** Design exercises: receives the analysis on every Run / Run tests (the canvas colours blocks with it). */
  onDesignAnalysis?: (analysis: DesignAnalysis) => void;
  /** SQL exercises: statements that create the tables before the learner's SQL. */
  sqlSetup?: string;
  onSqlState?: (state: PythonState) => void;
}

export const isPreviewRuntime = (r: ExerciseRuntime | undefined | null) => r === 'web' || r === 'react';

export class CodeRunner {
  private python: PythonRunner | null = null;
  private preview: PreviewSession | null = null;
  private pythonReady = false;
  private sql: SqlRunner | null = null;
  private sqlReady = false;

  /** Start Python early (it takes a few seconds the first time). */
  warmPython(onState?: (s: PythonState) => void): Promise<void> {
    this.python ??= new PythonRunner();
    if (!this.pythonReady) onState?.('loading');
    return this.python.warmUp().then(
      () => { this.pythonReady = true; onState?.('ready'); },
      err => { this.pythonReady = false; onState?.('error'); throw err; },
    );
  }

  /** Start PostgreSQL early (the engine is a one-time ~15 MB download, then cached). */
  warmSql(onState?: (s: PythonState) => void): Promise<void> {
    this.sql ??= new SqlRunner();
    if (!this.sqlReady) onState?.('loading');
    return this.sql.warmUp().then(
      () => { this.sqlReady = true; onState?.('ready'); },
      err => { this.sqlReady = false; onState?.('error'); throw err; },
    );
  }

  async run(runtime: ExerciseRuntime, ctx: RunContext, tests: ExerciseTest[] | null): Promise<RunOutcome> {
    const names = [...ctx.models.keys()];
    const files = names.map(name => ({ name, content: ctx.models.get(name)!.getValue() }));

    switch (runtime) {
      case 'javascript': {
        const sources = files.filter(f => f.name.endsWith('.js')).map(f => `${f.content}\n//# sourceURL=${f.name}`);
        return runJavaScript(buildScriptProgram(sources, tests), tests, { onLog: ctx.onLog });
      }
      case 'typescript': {
        const modules: { name: string; code: string }[] = [];
        const allErrors: string[] = [];
        for (const name of names.filter(n => n.endsWith('.ts'))) {
          const model = ctx.models.get(name)!;
          allErrors.push(...await typeErrors(ctx.monaco, model));
          modules.push({ name, code: await compileModel(ctx.monaco, model) });
        }
        if (allErrors.length) ctx.onLog({ level: 'warn', text: `Type errors (the code still runs):\n${allErrors.join('\n')}` });
        // Files that import each other run as modules; otherwise all files share one scope with the tests.
        const program = modules.some(m => importsLocalFile(m.code))
          ? buildModuleProgram(modules, tests, allErrors)
          : buildScriptProgram(modules.map(m => m.code), tests, allErrors);
        return runJavaScript(program, tests, { onLog: ctx.onLog });
      }
      case 'python': {
        if (!this.pythonReady) ctx.onLog({ level: 'info', text: 'Starting Python… the first run takes a few seconds.', transient: true });
        try {
          await this.warmPython(ctx.onPythonState);
        } catch {
          throw new Error('Python could not start in this browser. Try reloading the page.');
        }
        const outcome = await this.python!.run(files, tests, { onLog: ctx.onLog });
        if (outcome.timedOut) { this.pythonReady = false; ctx.onPythonState?.('idle'); }
        return outcome;
      }
      case 'sql': {
        if (!this.sqlReady) ctx.onLog({ level: 'info', text: 'Starting PostgreSQL… the first run takes a few seconds.', transient: true });
        try {
          await this.warmSql(ctx.onSqlState);
        } catch {
          throw new Error('PostgreSQL could not start in this browser. Try reloading the page.');
        }
        // schema.sql (playground) is setup too: its results stay out of the way, only errors show.
        const schema = files.filter(f => f.name === 'schema.sql').map(f => f.content).join('\n');
        const setup = [ctx.sqlSetup ?? '', schema].filter(s => s.trim()).join('\n');
        const label = ctx.sqlSetup?.trim() ? 'database setup' : 'schema.sql';
        const main = files.filter(f => f.name.endsWith('.sql') && f.name !== 'schema.sql').map(f => f.content).join('\n');
        const outcome = await this.sql!.run(setup, label, main, tests, { onLog: ctx.onLog });
        if (outcome.timedOut) { this.sqlReady = false; ctx.onSqlState?.('idle'); }
        return outcome;
      }
      case 'design': {
        const doc = parseDesign(files.find(f => f.name === 'design.json')?.content ?? '');
        const analysis = analyseDesign(doc, ctx.designRequirements);
        ctx.onDesignAnalysis?.(analysis);
        for (const issue of analysis.issues) ctx.onLog({ level: 'warn', text: issue });
        return runJavaScript(buildScriptProgram([designTestSource(doc, analysis)], tests), tests, { onLog: ctx.onLog });
      }
      case 'web':
        return this.runPreview(ctx, nonce => buildWebDocument(files, tests, nonce), tests);
      case 'react': {
        const modules: { name: string; code: string }[] = [];
        for (const name of names.filter(n => /\.(jsx|tsx)$/.test(n))) {
          modules.push({ name, code: await compileModel(ctx.monaco, ctx.models.get(name)!) });
        }
        const css = files.filter(f => f.name.endsWith('.css')).map(f => f.content).join('\n');
        const vendor = { react: absoluteUrl(VENDOR.react), reactDom: absoluteUrl(VENDOR.reactDom) };
        return this.runPreview(ctx, nonce => buildReactDocument(modules, css, tests, nonce, vendor), tests);
      }
    }
  }

  /** Render a fresh sandboxed iframe (no allow-same-origin: it can't reach this page or the session). */
  private runPreview(ctx: RunContext, build: (nonce: string) => string, tests: ExerciseTest[] | null): Promise<RunOutcome> {
    const host = ctx.previewHost;
    if (!host) throw new Error('Preview is not available.');
    this.preview?.close();
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-modals allow-forms');
    frame.setAttribute('title', 'Preview of your page');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    const session = new PreviewSession(() => frame.contentWindow, ctx.onLog);
    this.preview = session;
    frame.srcdoc = build(session.nonce);
    host.replaceChildren(frame);
    return session.wait(tests);
  }

  /** Stop listening to the current preview and clear its frame. */
  clearPreview(host?: HTMLElement): void {
    this.preview?.close();
    this.preview = null;
    host?.replaceChildren();
  }

  destroy(): void {
    this.clearPreview();
    this.python?.destroy();
    this.python = null;
    this.pythonReady = false;
    this.sql?.destroy();
    this.sql = null;
    this.sqlReady = false;
  }
}
