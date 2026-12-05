import { GetObjectCommand } from '@aws-sdk/client-s3';
import { PDFDocument } from 'pdf-lib';
import { getS3 } from '../middleware/upload';
import { isStorageKey } from './storage';

/**
 * Free PDF previews: a new PDF holding only the first N pages of the real file.
 * The full file never leaves the server for someone who hasn't bought it.
 */

const MAX_BYTES = 50 * 1024 * 1024;   // same limit as uploads
const FETCH_TIMEOUT_MS = 20_000;
const CACHE_LIMIT = 20;

export interface PdfPreview { bytes: Uint8Array; pages: number; totalPages: number }

const cache = new Map<string, PdfPreview>();

/** Reads the stored PDF: an uploaded file from the bucket, or a hosted https link. */
async function loadPdf(pdfUrl: string): Promise<Uint8Array> {
  if (isStorageKey(pdfUrl)) {
    const obj = await getS3().send(new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET as string, Key: pdfUrl }));
    if (!obj.Body) throw new Error('The PDF file is empty.');
    if ((obj.ContentLength ?? 0) > MAX_BYTES) throw new Error('The PDF is too large to preview.');
    return obj.Body.transformToByteArray();
  }
  const okScheme = /^https:\/\//i.test(pdfUrl) || (process.env.NODE_ENV !== 'production' && /^http:\/\//i.test(pdfUrl));
  if (!okScheme) throw new Error('The PDF link is not a secure address.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(pdfUrl, { signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`The PDF could not be downloaded (${res.status}).`);
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('The PDF is too large to preview.');
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new Error('The PDF is too large to preview.');
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

/** First `pages` pages of `source` as a new PDF (fewer if the document is shorter). */
export async function firstPages(source: Uint8Array, pages: number): Promise<PdfPreview> {
  const src = await PDFDocument.load(source, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const n = Math.max(1, Math.min(pages, totalPages));
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, Array.from({ length: n }, (_, i) => i));
  copied.forEach(p => out.addPage(p));
  out.setTitle(`${src.getTitle() ?? 'Preview'} (preview)`);
  return { bytes: await out.save(), pages: n, totalPages };
}

/**
 * Cached per resource version: `version` should change whenever the file or the page count
 * changes (the resource's updatedAt works), so a re-upload is picked up straight away.
 */
export async function pdfPreview(resourceId: string, version: string, pdfUrl: string, pages: number): Promise<PdfPreview> {
  const key = `${resourceId}:${version}:${pages}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const preview = await firstPages(await loadPdf(pdfUrl), pages);
  cache.set(key, preview);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return preview;
}
