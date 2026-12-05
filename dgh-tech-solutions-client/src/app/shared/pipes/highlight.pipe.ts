import { Pipe, PipeTransform } from '@angular/core';

export interface TextSegment {
  text:  string;
  match: boolean;
}

/**
 * Splits a string into an array of segments where matching substrings are
 * flagged so the template can render them inside a <mark> element.
 *
 * Usage:  app.company | highlight : searchQuery()
 *
 * Returns a single non-match segment when the query is empty or blank,
 * so the template renders the original text unchanged.
 */
@Pipe({ name: 'highlight', standalone: true, pure: true })
export class HighlightPipe implements PipeTransform {
  transform(text: string, query: string): TextSegment[] {
    if (!text) return [];
    if (!query?.trim()) return [{ text, match: false }];

    // Escape regex meta-characters so the query is treated as a literal string.
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex   = new RegExp(escaped, 'gi');

    const segments: TextSegment[] = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;

    while ((m = regex.exec(text)) !== null) {
      if (m.index > lastIndex) {
        segments.push({ text: text.slice(lastIndex, m.index), match: false });
      }
      segments.push({ text: m[0], match: true });
      lastIndex = m.index + m[0].length;
    }

    if (lastIndex < text.length) {
      segments.push({ text: text.slice(lastIndex), match: false });
    }

    return segments.length > 0 ? segments : [{ text, match: false }];
  }
}
