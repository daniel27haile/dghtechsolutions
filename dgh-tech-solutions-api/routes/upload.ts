import express, { Request, Response, NextFunction } from 'express';
import { protect, requireAdmin, requireAdminOrPublisher } from '../middleware/auth';
import { uploadThumbnail, uploadPdf } from '../middleware/upload';
import { uploadFile, getPresignedUrl, redirectToPublicFile } from '../controllers/uploadController';

const router = express.Router();

const storageConfigured = (): boolean => {
  const { AWS_S3_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY } = process.env;
  return !!(AWS_S3_BUCKET && AWS_REGION && AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY);
};

/** Fail clearly when S3 is not configured instead of surfacing an AWS SDK error. */
const requireStorage = (_req: Request, res: Response, next: NextFunction): void => {
  if (!storageConfigured()) {
    res.status(503).json({ success: false, message: 'File uploads are not configured on the server. Paste a file URL instead.' });
    return;
  }
  next();
};

/** Lets the admin form say up front whether uploads work, instead of failing after a file is picked. */
router.get('/status', protect, requireAdminOrPublisher, (_req: Request, res: Response) => {
  res.json({ success: true, data: { enabled: storageConfigured(), maxPdfMB: 50, maxImageMB: 5 } });
});

router.post('/thumbnail', protect, requireAdminOrPublisher, requireStorage, (req: Request, res: Response) => {
  uploadThumbnail(req, res, (err: any) => {
    if (err) { res.status(400).json({ success: false, message: err.message }); return; }
    uploadFile(req, res);
  });
});

router.post('/pdf', protect, requireAdminOrPublisher, requireStorage, (req: Request, res: Response) => {
  uploadPdf(req, res, (err: any) => {
    if (err) { res.status(400).json({ success: false, message: err.message }); return; }
    uploadFile(req, res);
  });
});

router.get('/presign', protect, requireAdmin, requireStorage, getPresignedUrl);

// Public, stable image URLs for uploaded thumbnails (redirects to a signed URL).
router.get('/files/thumbnails/:name', requireStorage, redirectToPublicFile);

export default router;
