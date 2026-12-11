/** Unit tests for the path-card level preview (no database needed). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelHighlights, plainText, MAX_HIGHLIGHTS, cachedHighlights, storeHighlights, clearHighlightsCache } from '../services/levelHighlights';

test('uses the "What you will learn" bullets and strips markdown', () => {
  const r = levelHighlights([{ content: '## Level overview\nHi\n\n## What you will learn\n\n- Writing functions with `def`\n- **Loops** and [lists](/x)\n  - nested bullet ignored\n\n## Functions\n- not this' }]);
  assert.deepEqual(r.highlights, ['Writing functions with def', 'Loops and lists']);
  assert.equal(r.moreTopics, 0);
});

test('caps the list and reports how many more topics there are', () => {
  const bullets = Array.from({ length: 9 }, (_, i) => `- Topic ${i + 1}`).join('\n');
  const r = levelHighlights([{ content: `## What you will learn\n${bullets}` }]);
  assert.equal(r.highlights.length, MAX_HIGHLIGHTS);
  assert.equal(r.moreTopics, 9 - MAX_HIGHLIGHTS);
});

test('falls back to "Detailed lesson notes" headings across all notes', () => {
  const r = levelHighlights([
    { content: '## Level overview\n## Detailed lesson notes: designing state\n## Common mistakes' },
    { content: '## Detailed lesson notes: forms' },
  ]);
  assert.deepEqual(r.highlights, ['Designing state', 'Forms']);
});

test('then to non-generic headings; empty notes give nothing', () => {
  assert.deepEqual(levelHighlights([{ content: '## Level overview\n## Flexbox\n## Grid\n## Common mistakes\n### Sub' }]).highlights, ['Flexbox', 'Grid']);
  assert.deepEqual(levelHighlights([]), { highlights: [], moreTopics: 0 });
  assert.deepEqual(levelHighlights(undefined), { highlights: [], moreTopics: 0 });
});

test('plainText drops "(in the next note)" and trailing punctuation', () => {
  assert.equal(plainText('Arrays and unions (in the next note).'), 'Arrays and unions');
  assert.equal(plainText('CSS foundations (in the next note): selectors'), 'CSS foundations: selectors');
});

test('cache is keyed by folder and updatedAt', () => {
  clearHighlightsCache();
  const levels = { Beginner: { highlights: ['A'], moreTopics: 0, notes: 1 } };
  storeHighlights('f1', '2026-12-01T00:00:00Z', levels);
  assert.deepEqual(cachedHighlights('f1', new Date('2026-12-01T00:00:00Z')), levels);
  assert.equal(cachedHighlights('f1', '2026-12-02T00:00:00Z'), null);
  assert.equal(cachedHighlights('f2', '2026-12-01T00:00:00Z'), null);
});
