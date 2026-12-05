import multer from 'multer';
import multerS3 from 'multer-s3';
import { S3Client } from '@aws-sdk/client-s3';
import path from 'path';
import { Request, Response, NextFunction } from 'express';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_PDF_TYPES   = ['application/pdf'];

let _s3: S3Client | undefined;

/**
 * S3 client for the private uploads bucket. AWS_S3_ENDPOINT is optional and only needed for
 * S3-compatible storage (e.g. DigitalOcean Spaces: https://nyc3.digitaloceanspaces.com).
 */
export function getS3(): S3Client {
  if (!_s3) {
    const endpoint = process.env.AWS_S3_ENDPOINT?.trim();
    _s3 = new S3Client({
      region: process.env.AWS_REGION,
      ...(endpoint ? { endpoint, forcePathStyle: process.env.AWS_S3_FORCE_PATH_STYLE === 'true' } : {}),
      credentials: {
        accessKeyId:     process.env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY as string,
      },
    });
  }
  return _s3;
}

interface UploadOptions {
  folder: string;
  allowedTypes: string[];
  maxSizeMB: number;
}

function buildUpload({ folder, allowedTypes, maxSizeMB }: UploadOptions) {
  return function (req: Request, res: Response, next: NextFunction): void {
    const upload = multer({
      storage: multerS3({
        s3:     getS3() as any,
        bucket: process.env.AWS_S3_BUCKET as string,
        // Store the real MIME type so signed URLs serve images inline and PDFs open in the viewer
        // (the default, application/octet-stream, makes browsers download PDFs instead).
        contentType: multerS3.AUTO_CONTENT_TYPE,
        // Uploaded files never change (keys are unique), so browsers may cache them for a long time.
        cacheControl: 'private, max-age=31536000, immutable',
        key(_req: any, file: any, cb: any) {
          const ext  = path.extname(file.originalname).toLowerCase();
          const name = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
          cb(null, `${folder}/${name}`);
        },
      }) as any,
      limits:    { fileSize: maxSizeMB * 1024 * 1024 },
      fileFilter(_req: any, file: any, cb: any) {
        if (allowedTypes.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new Error(`Invalid file type. Allowed: ${allowedTypes.join(', ')}`));
        }
      },
    });
    upload.single(folder === 'thumbnails' ? 'thumbnail' : 'pdf')(req, res, next);
  };
}

export const uploadThumbnail = buildUpload({
  folder:       'thumbnails',
  allowedTypes: ALLOWED_IMAGE_TYPES,
  maxSizeMB:    5,
});

export const uploadPdf = buildUpload({
  folder:       'pdfs',
  allowedTypes: ALLOWED_PDF_TYPES,
  maxSizeMB:    50,
});
