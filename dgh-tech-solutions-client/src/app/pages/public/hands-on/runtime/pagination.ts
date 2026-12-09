/** Splitting a long question list into pages. Pages are numbered from 1. */

export const QUESTIONS_PER_PAGE = 10;

export const pageCount = (total: number, size = QUESTIONS_PER_PAGE) => Math.max(1, Math.ceil(total / size));

/** The page that holds item `index` (0-based); page 1 when there is no such item. */
export const pageOf = (index: number, size = QUESTIONS_PER_PAGE) => (index >= 0 ? Math.floor(index / size) + 1 : 1);

/**
 * Page buttons to show: every page when there are up to 7, otherwise the first, the last and the
 * pages around the current one, with 'gap' where pages are skipped: 1 … 4 5 6 … 12.
 */
export function pageItems(count: number, current: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const keep = new Set([1, count, current - 1, current, current + 1].filter(p => p >= 1 && p <= count));
  if (current <= 3) [2, 3, 4].forEach(p => keep.add(p));
  if (current >= count - 2) [count - 1, count - 2, count - 3].forEach(p => keep.add(p));
  const pages = [...keep].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  pages.forEach((p, i) => {
    if (i && p - pages[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}
