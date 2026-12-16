/**
 * Memory guards in services/pdfPreview.ts: one build per preview however many people ask,
 * at most two builds at once, and a busy error instead of an unbounded queue.
 * The PDF download is stubbed, so no network or database is needed.
 */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { pdfPreview, PreviewBusyError } from '../services/pdfPreview';

let pdfBytes: Uint8Array;
let downloads = 0;
let active = 0;
let peak = 0;
const realFetch = globalThis.fetch;

beforeEach(async () => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 5; i++) doc.addPage();
  pdfBytes = await doc.save();
  downloads = 0; active = 0; peak = 0;
  globalThis.fetch = (async () => {
    downloads++; active++; peak = Math.max(peak, active);
    await new Promise(r => setTimeout(r, 30));
    active--;
    return new Response(pdfBytes, { status: 200 });
  }) as typeof fetch;
});

afterEach(() => { globalThis.fetch = realFetch; });

test('concurrent requests for the same preview share one build', async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () => pdfPreview('same', 'v1', 'https://files.test/a.pdf', 2)));
  assert.equal(downloads, 1);
  assert.ok(results.every(r => r.pages === 2 && r.totalPages === 5));
  await pdfPreview('same', 'v1', 'https://files.test/a.pdf', 2);
  assert.equal(downloads, 1, 'served from cache afterwards');
});

test('at most two previews build at once and an overfull queue fails fast', async () => {
  const settled = await Promise.allSettled(
    Array.from({ length: 30 }, (_, i) => pdfPreview(`r${i}`, 'v1', 'https://files.test/b.pdf', 1)),
  );
  const ok = settled.filter(s => s.status === 'fulfilled').length;
  const busy = settled.filter(s => s.status === 'rejected' && s.reason instanceof PreviewBusyError).length;
  assert.equal(peak, 2);
  assert.equal(ok, 22, '2 running + 20 queued');
  assert.equal(busy, 8);

  // Once the queue drains, new previews are accepted again.
  const later = await pdfPreview('after', 'v1', 'https://files.test/c.pdf', 1);
  assert.equal(later.pages, 1);
});
