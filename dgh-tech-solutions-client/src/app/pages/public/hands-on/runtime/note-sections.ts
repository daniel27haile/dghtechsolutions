/**
 * Splits a level's notes into short sections at their "## " headings, so the notes tab can show
 * one section at a time with a contents list instead of one long page.
 *
 * - A "## " line inside a ``` fence is code, not a heading.
 * - Text before a note's first heading becomes a section titled with the note's title.
 * - A note without any "## " heading is a single section.
 */
export interface NoteSection {
  /** Index of the note this section belongs to. */
  note: number;
  noteTitle: string;
  /** The "## " heading text (or the note title for text before the first heading). */
  title: string;
  /** The section's Markdown, without its heading line. */
  body: string;
}

export function splitNoteSections(notes: { title: string; content: string }[]): NoteSection[] {
  const out: NoteSection[] = [];
  notes.forEach((n, note) => {
    const lines = (n.content ?? '').replace(/\r\n?/g, '\n').split('\n');
    let title = n.title;
    let body: string[] = [];
    let inFence = false;
    let sawHeading = false;
    const push = () => out.push({ note, noteTitle: n.title, title, body: body.join('\n').trim() });
    for (const line of lines) {
      if (/^\s*```/.test(line)) inFence = !inFence;
      const heading = inFence ? null : /^##\s+(\S.*)$/.exec(line);
      if (!heading) { body.push(line); continue; }
      // Close the previous section; text before the first heading only counts when there is some.
      if (sawHeading || body.join('').trim()) push();
      sawHeading = true;
      title = heading[1].trim();
      body = [];
    }
    push(); // the last section, or the whole note when it has no headings
  });
  return out;
}

/** The sections grouped by note, for the contents list. */
export function groupSections(sections: NoteSection[]): { note: number; title: string; items: { index: number; title: string }[] }[] {
  const groups: { note: number; title: string; items: { index: number; title: string }[] }[] = [];
  sections.forEach((s, index) => {
    let g = groups[groups.length - 1];
    if (!g || g.note !== s.note) groups.push(g = { note: s.note, title: s.noteTitle, items: [] });
    g.items.push({ index, title: s.title });
  });
  return groups;
}
