/**
 * The reasoning written on a diagram's blocks and connections, as a "Design notes" section of the
 * write-up (answer.md). Only the text between the two markers is ever rewritten, so the learner's
 * own write-up is never touched. Pure TypeScript.
 */
import { CATALOG } from './catalog';
import { DesignDoc, DesignNote } from './model';
import { hasNote } from './editor';

export const NOTES_START = '<!-- design-notes:start -->';
export const NOTES_END = '<!-- design-notes:end -->';

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

function noteLines(n: DesignNote): string[] {
  return [
    n.why ? `- Why: ${oneLine(n.why)}` : '',
    n.supports ? `- Supports: ${oneLine(n.supports)}` : '',
    n.risk ? `- Trade-off / risk: ${oneLine(n.risk)}` : '',
  ].filter(Boolean);
}

/** How many blocks and connections have reasoning. */
export function noteCount(doc: DesignDoc): number {
  return doc.nodes.filter(hasNote).length + doc.edges.filter(hasNote).length;
}

/** The "Design notes" section (without markers), or '' when nothing has reasoning yet. */
export function notesMarkdown(doc: DesignDoc): string {
  const label = (id: string) => {
    const n = doc.nodes.find(x => x.id === id);
    return n ? oneLine(n.label || CATALOG[n.type].label) : id;
  };
  const out: string[] = [];
  for (const n of doc.nodes.filter(hasNote)) {
    const type = CATALOG[n.type].label, name = label(n.id);
    out.push(`**${name}**${name !== type ? ` (${type})` : ''}`, ...noteLines(n.note!), '');
  }
  for (const e of doc.edges.filter(hasNote)) out.push(`**${label(e.from)} → ${label(e.to)}**`, ...noteLines(e.note!), '');
  if (!out.length) return '';
  return ['## Design notes', '', 'Copied from "Your reasoning" on the diagram. Edit it there, then add the notes again: this section is replaced.', '', ...out].join('\n').trimEnd();
}

/**
 * Puts the current notes into the write-up: replaces the marked section, or adds it at the end.
 * With no notes, the write-up is returned unchanged.
 */
export function mergeNotes(writeUp: string, doc: DesignDoc): { text: string; count: number } {
  const count = noteCount(doc);
  if (!count) return { text: writeUp, count };
  const block = `${NOTES_START}\n${notesMarkdown(doc)}\n${NOTES_END}`;
  const a = writeUp.indexOf(NOTES_START), b = writeUp.indexOf(NOTES_END);
  if (a >= 0 && b > a) return { text: writeUp.slice(0, a) + block + writeUp.slice(b + NOTES_END.length), count };
  const base = writeUp.replace(/\s+$/, '');
  return { text: (base ? base + '\n\n' : '') + block + '\n', count };
}

/** The write-up for the Preview: markers and other HTML comments removed. */
export function writeUpForPreview(writeUp: string): string {
  return writeUp.replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n');
}
