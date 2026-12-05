import { Request, Response, NextFunction } from 'express';
import { isStorageKey, isThumbnailKey, publicFileUrl, signedUrl } from '../services/storage';

/**
 * Upload response: `key` is the stored S3 object key; `url` is what the record
 * should store — a stable public URL for images, the key itself for PDFs (PDFs
 * are private and are issued as signed URLs only to readers with access).
 */
export const uploadFile = (req: Request, res: Response): void => {
  const file = (req as any).file;
  if (!file) {
    res.status(400).json({ success: false, message: 'No file uploaded.' });
    return;
  }
  const key: string = file.key;
  res.json({ success: true, data: { key, url: isThumbnailKey(key) ? publicFileUrl(key) : key } });
};

/** Admin-only: signed URL for one uploaded object (e.g. to preview a private PDF). */
export const getPresignedUrl = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { key } = req.query;
    if (!isStorageKey(key)) {
      res.status(400).json({ success: false, message: 'A valid uploaded file key is required.' });
      return;
    }
    res.json({ success: true, data: { url: await signedUrl(key) } });
  } catch (err) { next(err); }
};

/** Public: stable image URL that redirects to a short-lived signed S3 URL. Thumbnails only. */
export const redirectToPublicFile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const key = `thumbnails/${req.params.name}`;
    if (!isThumbnailKey(key)) { res.status(404).json({ success: false, message: 'Not found.' }); return; }
    const url = await signedUrl(key, 3600);
    // The signed target is valid for an hour; let browsers reuse the redirect for a few minutes.
    res.set('Cache-Control', 'public, max-age=300');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.redirect(302, url);
  } catch (err) { next(err); }
};
