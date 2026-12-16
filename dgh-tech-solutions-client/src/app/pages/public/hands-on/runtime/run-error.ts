/** Reading the error a run stopped with: its type, message and where it happened, plus a plain explanation. */

export interface CodeLocation { file: string; line: number; column?: number; fn?: string }
export interface ParsedError {
  type: string;
  message: string;
  explain: string;
  where: CodeLocation | null;
  /** The line of code the error points at, as the traceback shows it. */
  code: string | null;
  /** The whole traceback, when there is one worth opening. */
  trace: string | null;
}

const FRAME = /^\s*File "(.+?)", line (\d+)(?:, in (.+?))?\s*$/;
const TYPE_LINE = /^([A-Za-z_][\w.]*?(?:Error|Exception|Exit|Interrupt|Iteration|Warning))(?::\s?(.*))?$/;
const CARETS = /^\s*[~^]+\s*$/;

/** A location at the start of a console line: "main.ts:3:7 message" or "main.py:3: message". */
export const LOCATION_LINE = /^([\w./-]+\.[A-Za-z]{1,5}):(\d+)(?::(\d+))?:?\s+(.*)$/s;

export function parseRunError(text: string, language = 'your code', files: readonly string[] = []): ParsedError {
  const lines = text.replace(/\s+$/, '').split('\n');
  let at = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (TYPE_LINE.test(lines[i])) { at = i; break; }
  }
  if (at < 0) return { type: '', message: text.trim(), explain: '', where: null, code: null, trace: null };

  const m = TYPE_LINE.exec(lines[at])!;
  const type = m[1];
  const message = [m[2] ?? '', ...lines.slice(at + 1)].join('\n').trim();
  const shortType = type.split('.').pop()!;

  const frames: { loc: CodeLocation; index: number }[] = [];
  lines.slice(0, at).forEach((l, index) => {
    const f = FRAME.exec(l);
    if (f) frames.push({ loc: { file: f[1], line: +f[2], fn: f[3] }, index });
  });
  const isUserFile = (file: string) => files.length ? files.includes(file) : !file.startsWith('/') && !file.startsWith('<');
  const frame = [...frames].reverse().find(f => isUserFile(f.loc.file)) ?? null;

  let code: string | null = null;
  if (frame) {
    for (let i = frame.index + 1; i < at && !FRAME.test(lines[i]); i++) {
      if (lines[i].trim() && !CARETS.test(lines[i])) { code = lines[i].trim(); break; }
    }
  }

  return {
    type,
    message,
    explain: explain(shortType, language),
    where: frame?.loc ?? null,
    code,
    trace: frames.length > 1 || /During handling|direct cause/.test(text) ? text.trimEnd() : null,
  };
}

function explain(type: string, language: string): string {
  switch (type) {
    case 'NameError': return 'Python does not know this name. Check the spelling, and that it is defined before this line runs.';
    case 'ReferenceError': return 'This name is not defined. Check the spelling, and that it is declared before this line runs.';
    case 'TypeError': return 'A value has the wrong type for what the code does with it, like adding a number to text or calling something that is not a function.';
    case 'SyntaxError': return `This is not valid ${language}. Look for a missing bracket, quote, colon or comma on this line or the one before it.`;
    case 'IndentationError':
    case 'TabError': return 'The lines are not indented consistently. Python uses indentation to group code, so lines in the same block need the same spaces.';
    case 'KeyError': return 'There is no such key in the dictionary or DataFrame. Check the spelling and the case of the name.';
    case 'IndexError': return 'The position is outside the list. Positions start at 0, so the last one is len(...) - 1.';
    case 'AttributeError': return 'This value has no attribute or method with that name. Check the spelling, and what type the value really is.';
    case 'ValueError': return 'The value has the right type, but it is not one this operation accepts.';
    case 'ZeroDivisionError': return 'The code divides by zero.';
    case 'ModuleNotFoundError':
    case 'ImportError': return 'This module cannot be imported here. Check the spelling of its name.';
    case 'RecursionError': return 'A function kept calling itself without reaching a case that stops it.';
    case 'RangeError': return 'A value is out of the allowed range. "Maximum call stack size exceeded" means a function kept calling itself without stopping.';
    case 'UnboundLocalError': return 'A variable is used in a function before it is given a value there.';
    case 'AssertionError': return 'An assert in the code found something false.';
    case 'StopIteration': return 'next() was called on an iterator that has no items left.';
    case 'FileNotFoundError': return 'There is no file with that name. Check the name against the files in the editor.';
    default: return '';
  }
}
