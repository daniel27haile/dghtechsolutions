/**
 * "What's inside this level" for the path cards on /hands-on.
 *
 * Learners can't open a later level until they finish the earlier ones, so the card
 * shows a short preview of each level's main topics. The topics come from the level's
 * own notes, so there is nothing extra to write or keep in sync:
 *
 * 1. the bullet list under "## What you will learn" (most levels have one), or else
 * 2. the "## Detailed lesson notes: <topic>" headings, or else
 * 3. the other "##" headings, minus the generic ones (overview, mistakes, …).
 */

export const MAX_HIGHLIGHTS = 6;

export interface LevelHighlights {
  /** Up to MAX_HIGHLIGHTS topics, plain text. */
  highlights: string[];
  /** How many more topics the notes list beyond those shown. */
  moreTopics: number;
}

const GENERIC_HEADING = /^(level overview|overview|what you will learn|common mistakes|worked examples?|before you move on|summary|recap|how (the|this|the preview)\b.*|do it yourself|checklist)$/i;

/** Markdown inline syntax → plain text: `code`, **bold**, _em_, [text](url). */
export function plainText(md: string): string {
  return md
    .replace(/\s*\((?:in )?(?:the )?next note\)/gi, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_]+)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.;:]$/, '');
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Lines of `content` that sit under the "## heading" matching `heading`, up to the next "## ". */
function section(content: string, heading: RegExp): string[] | null {
  const lines = content.split(/\r?\n/);
  const start = lines.findIndex(l => heading.test(l.trim()));
  if (start < 0) return null;
  const out: string[] = [];
  for (let i = start + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) out.push(lines[i]);
  return out;
}

function finish(items: string[]): LevelHighlights {
  const seen = new Set<string>();
  const unique = items.map(plainText).filter(s => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
  return { highlights: unique.slice(0, MAX_HIGHLIGHTS), moreTopics: Math.max(0, unique.length - MAX_HIGHLIGHTS) };
}

export function levelHighlights(notes: { title?: string; content?: string }[] | undefined): LevelHighlights {
  const contents = (notes ?? []).map(n => n.content ?? '').filter(Boolean);

  // 1. "What you will learn" bullets (top-level bullets only).
  for (const c of contents) {
    const lines = section(c, /^##\s+what you(?:'ll| will) learn\b/i);
    const bullets = lines?.filter(l => /^[-*]\s+\S/.test(l)).map(l => l.replace(/^[-*]\s+/, '')) ?? [];
    if (bullets.length) return finish(bullets);
  }

  const headings = contents.flatMap(c => c.split(/\r?\n/).filter(l => /^##\s+\S/.test(l)).map(l => l.replace(/^##\s+/, '').trim()));

  // 2. "Detailed lesson notes: <topic>" headings.
  const lessons = headings.map(h => h.match(/^detailed lesson notes:\s*(.+)$/i)?.[1]).filter((t): t is string => !!t);
  if (lessons.length) return finish(lessons.map(capitalise));

  // 3. Any other non-generic headings.
  return finish(headings.filter(h => !GENERIC_HEADING.test(plainText(h))));
}

/**
 * Highlights are worked out from the notes, which can be long, so they're cached per
 * folder and recomputed only when the folder changes (its updatedAt moves).
 */
export type LevelPreview = LevelHighlights & { notes: number };
const cache = new Map<string, { updatedAt: number; levels: Record<string, LevelPreview> }>();

export function cachedHighlights(folderId: string, updatedAt: Date | string | undefined): Record<string, LevelPreview> | null {
  const hit = cache.get(folderId);
  return hit && hit.updatedAt === new Date(updatedAt ?? 0).getTime() ? hit.levels : null;
}

export function storeHighlights(folderId: string, updatedAt: Date | string | undefined, levels: Record<string, LevelPreview>): void {
  if (cache.size > 200) cache.clear();
  cache.set(folderId, { updatedAt: new Date(updatedAt ?? 0).getTime(), levels });
}

/** Test hook. */
export function clearHighlightsCache(): void { cache.clear(); }
