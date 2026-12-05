import express from 'express';
import { body, param } from 'express-validator';
import { protect, requireAdmin } from '../middleware/auth';
import { listQrCodes, getQrCode, createQrCode, updateQrCode, deleteQrCode, getAnalytics } from '../controllers/qrCodeController';

const router = express.Router();

router.use(protect, requireAdmin);

const nameVal = body('name')
  .trim()
  .notEmpty().withMessage('Name is required')
  .isLength({ max: 100 }).withMessage('Name must be 100 characters or fewer');

const slugVal = body('slug')
  .trim()
  .notEmpty().withMessage('Slug is required')
  .isLength({ max: 80 }).withMessage('Slug must be 80 characters or fewer')
  .matches(/^[a-z0-9-]+$/).withMessage('Slug may only contain lowercase letters, numbers, and hyphens');

const urlVal = body('destinationUrl')
  .trim()
  .notEmpty().withMessage('Destination URL is required')
  .isLength({ max: 2000 }).withMessage('URL must be 2000 characters or fewer');

const idParam = param('id').isMongoId().withMessage('Invalid QR code ID');

router.get('/',    listQrCodes);
router.post('/',   [nameVal, slugVal, urlVal], createQrCode);

// Analytics must come before /:id to avoid param collision
router.get('/:id/analytics', idParam, getAnalytics);
router.get('/:id',    idParam, getQrCode);
router.put('/:id',    [idParam, nameVal, slugVal, urlVal], updateQrCode);
router.delete('/:id', idParam, deleteQrCode);

export default router;
