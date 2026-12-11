/**
 * Loads the Monaco editor (the editor behind VS Code) from the self-hosted AMD
 * build in assets/vendor, only when a hands-on page opens. TypeScript and JSX
 * are compiled with Monaco's built-in TypeScript service, so there is no extra
 * compiler download.
 */
import type * as MonacoNs from 'monaco-editor';
import { ExerciseRuntime } from '../../../../core/models/exercise';
import { VENDOR, absoluteUrl } from './program';
import { registerJsxHelpers } from './jsx-editing';

export type Monaco = typeof MonacoNs;
let loading: Promise<Monaco> | null = null;

export function loadMonaco(): Promise<Monaco> {
  const w = window as any;
  if (w.monaco?.editor) { registerJsxHelpers(w.monaco); return Promise.resolve(w.monaco); }
  if (loading) return loading;
  const base = absoluteUrl(VENDOR.monaco);
  loading = new Promise<Monaco>((resolve, reject) => {
    const boot = () => {
      w.require.config({ paths: { vs: base } });
      w.require(['vs/editor/editor.main'], () => { registerJsxHelpers(w.monaco); resolve(w.monaco); }, (err: unknown) => reject(err));
    };
    if (typeof w.require?.config === 'function') { boot(); return; }
    const s = document.createElement('script');
    s.src = `${base}/loader.js`;
    s.async = true;
    s.onload = boot;
    s.onerror = () => reject(new Error('The code editor could not be loaded.'));
    document.head.appendChild(s);
  });
  loading.catch(() => (loading = null));
  return loading;
}

/** Monaco language id for a file name. */
export function languageFor(name: string): string {
  if (/\.tsx?$/.test(name)) return 'typescript';
  if (/\.jsx?$/.test(name)) return 'javascript';
  if (name.endsWith('.py')) return 'python';
  if (name.endsWith('.html')) return 'html';
  if (name.endsWith('.css')) return 'css';
  if (name.endsWith('.sql')) return 'pgsql';
  return 'plaintext';
}

/** Compiler and diagnostics settings for the exercise's runtime (Monaco's TS defaults are global). */
export function configureLanguages(monaco: Monaco, runtime: ExerciseRuntime): void {
  const ts = monaco.languages.typescript;
  const react = runtime === 'react';
  const options: MonacoNs.languages.typescript.CompilerOptions = {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.React,
    esModuleInterop: true,
    allowJs: true,
    allowNonTsExtensions: true,
    strict: runtime === 'typescript',
    noEmitOnError: false,
  };
  // TypeScript: every file is a module with its own scope (ModuleDetectionKind.Force), so the learner's
  // main.ts doesn't clash with the solution tab's main.ts or with browser globals such as `name`, and files
  // can import from each other. Top-level declarations still compile to plain top-level code, so tests
  // keep calling the learner's functions directly.
  if (runtime === 'typescript') options['moduleDetection'] = 3;
  ts.typescriptDefaults.setCompilerOptions(options);
  ts.javascriptDefaults.setCompilerOptions(options);
  // React has no type declarations here, so type-checking would only report "cannot find module 'react'".
  ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: react, noSyntaxValidation: false });
  ts.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
  ts.typescriptDefaults.setEagerModelSync(true);
  ts.javascriptDefaults.setEagerModelSync(true);
}

/** Compile one TS/JSX model to JavaScript with the TypeScript service. */
export async function compileModel(monaco: Monaco, model: MonacoNs.editor.ITextModel): Promise<string> {
  const ts = monaco.languages.typescript;
  const isTs = model.getLanguageId() === 'typescript';
  const getWorker = isTs ? await ts.getTypeScriptWorker() : await ts.getJavaScriptWorker();
  const client = await getWorker(model.uri);
  const out = await client.getEmitOutput(model.uri.toString());
  const js = out.outputFiles.find(f => f.name.endsWith('.js'))?.text;
  if (js === undefined) throw new Error(`Could not compile ${model.uri.path.split('/').pop()}.`);
  return js;
}

/** Type errors for a TypeScript model, formatted like "main.ts:3:7 message". */
export async function typeErrors(monaco: Monaco, model: MonacoNs.editor.ITextModel): Promise<string[]> {
  if (model.getLanguageId() !== 'typescript') return [];
  const getWorker = await monaco.languages.typescript.getTypeScriptWorker();
  const client = await getWorker(model.uri);
  const uri = model.uri.toString();
  const diags = [...await client.getSyntacticDiagnostics(uri), ...await client.getSemanticDiagnostics(uri)];
  const file = model.uri.path.split('/').pop();
  return diags.map(d => {
    const pos = d.start !== undefined ? model.getPositionAt(d.start) : null;
    const text = typeof d.messageText === 'string' ? d.messageText : d.messageText.messageText;
    return `${file}${pos ? `:${pos.lineNumber}:${pos.column}` : ''} ${text}`;
  });
}

/**
 * Editor text size. Touch screens get 16px: iOS Safari zooms the whole page in when a field
 * smaller than 16px is focused, and Monaco's hidden input uses the editor font size.
 */
export function editorFontOptions(): { fontSize: number; lineHeight: number } {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return touch ? { fontSize: 16, lineHeight: 24 } : { fontSize: 14, lineHeight: 21 };
}
