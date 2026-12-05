import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getS3 } from '../middleware/upload';

/**
 * Uploads are stored in a private S3 bucket and saved on records as object keys
 * ("thumbnails/…", "pdfs/…"). These helpers turn a key into something a browser
 * can load: thumbnails through a stable public redirect URL, PDFs through a
 * short-lived signed URL issued only to users with access.
 */
const KEY_RE = /^(thumbnails|pdfs)\/[A-Za-z0-9._-]+$/;

export const isStorageKey = (v: unknown): v is string => typeof v === 'string' && KEY_RE.test(v);
export const isThumbnailKey = (v: unknown): v is string => isStorageKey(v) && v.startsWith('thumbnails/');

/**
 * Stable URL for a public image; the API redirects it to a fresh signed URL.
 * Same-origin by default ("/api/upload/files/…", served through nginx). Set PUBLIC_API_URL
 * only if the API is reachable on a different origin than the website.
 */
export function publicFileUrl(key: string): string {
  const base = (process.env.PUBLIC_API_URL || '').replace(/\/$/, '');
  return `${base}/api/upload/files/${key}`;
}

export function signedUrl(key: string, expiresIn = 3600): Promise<string> {
  return getSignedUrl(
    getS3(),
    new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET as string, Key: key }),
    { expiresIn },
  );
}

/** Thumbnail fields may hold a raw key (older uploads) — expose a loadable URL instead. */
export const displayImageUrl = (v: string | undefined | null): string =>
  isThumbnailKey(v) ? publicFileUrl(v) : (v ?? '');

/**
 * Image URL suitable for third parties (Stripe Checkout): absolute https URL, else undefined.
 * Same-origin paths are made absolute with FRONTEND_URL (the site serves /api through nginx).
 */
export function absoluteImageUrl(v: string | undefined | null): string | undefined {
  let url = displayImageUrl(v);
  if (url.startsWith('/') && process.env.FRONTEND_URL) url = process.env.FRONTEND_URL.replace(/\/$/, '') + url;
  return /^https:\/\//i.test(url) || (process.env.NODE_ENV !== 'production' && /^http:\/\//i.test(url)) ? url : undefined;
}
